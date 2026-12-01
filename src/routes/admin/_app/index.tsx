import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, PageHeader, Panel, Stat, Table, Td, dateTime, kr } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { adminDashboard, adminSetSiteStatus } from "@/functions/admin";

export const Route = createFileRoute("/admin/_app/")({
  head: () => ({ meta: [{ title: "Dashboard – NemWeb admin" }] }),
  loader: () => adminDashboard(),
  component: Dashboard,
});

function Dashboard() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const setStatus = async (id: string, status: "draft" | "published", done: string) => {
    if (status === "draft" && !window.confirm("Tage siden offline? Den bliver en kladde igen, og kunden kan udgive den på ny.")) return;
    setBusy(id);
    try {
      await adminSetSiteStatus({ data: { id, status } });
      toast.success(done);
      await router.invalidate();
    } catch {
      toast.error("Det lykkedes ikke. Prøv igen.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <PageHeader title="Dashboard" description="Overblik over kunder, sites og omsætning. Testkonti (fx @example.com) er ikke talt med." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Aktive kunder" value={d.customers} />
        <Stat label="Nye tilmeldinger" value={d.newSignups} hint="Seneste 30 dage" />
        <Stat label="Udgivne sites" value={d.activeSites} hint={`${d.totalSites} sites i alt`} />
        <Stat label="MRR" value={kr(d.mrr)} hint="Aktive abonnementer og tilkøb" />
        <Stat label="Aktive tilkøb" value={d.addonsActive} />
      </div>
      {d.pending.length > 0 && (
        <Panel title="Venter på udgivelse" className="mt-6" actions={<Link to="/admin/websites" search={{ q: "", page: 1, status: "published-pending", test: false }} className="text-[13px] text-primary hover:underline">Se alle</Link>}>
          <Table head={["Site", "Kunde", "Sendt", ""]}>
            {d.pending.map((s) => (
              <tr key={s.id} className="hover:bg-secondary/50">
                <Td><div className="font-medium">{s.name}</div><div className="text-[12px] text-muted-foreground">{s.slug}.nemweb.dk</div></Td>
                <Td className="text-muted-foreground">{s.ownerEmail ?? "–"}</Td>
                <Td className="text-muted-foreground">{dateTime(s.updatedAt)}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button asChild size="sm" variant="outline"><a href={`/site/${s.slug}`} target="_blank" rel="noreferrer">Se side</a></Button>
                    <Button size="sm" disabled={busy === s.id} onClick={() => setStatus(s.id, "published", `${s.name} er udgivet.`)}>Udgiv</Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
      <Panel title="Ændringer på udgivne sider" className="mt-6">
        <p className="border-b border-border px-4 py-2.5 text-[13px] text-muted-foreground">Kunder kan rette deres udgivne side direkte. Her ser du de seneste ændringer (14 dage), så du kan gribe ind.</p>
        <Table head={["Site", "Kunde", "Ændret", "Status", ""]} empty={!d.liveChanges.length && "Ingen ændringer de seneste 14 dage."}>
          {d.liveChanges.map((s) => (
            <tr key={s.id} className="hover:bg-secondary/50">
              <Td><div className="font-medium">{s.name}</div><div className="text-[12px] text-muted-foreground">{s.slug}.nemweb.dk</div></Td>
              <Td className="text-muted-foreground">{s.ownerEmail ?? "–"}</Td>
              <Td className="text-muted-foreground">{dateTime(s.changedAt)}</Td>
              <Td>{s.status === "published" ? <Badge tone="good">Udgivet</Badge> : <Badge>{s.status === "published-pending" ? "Venter på udgivelse" : "Taget af nettet"}</Badge>}</Td>
              <Td className="text-right">
                <div className="flex justify-end gap-2">
                  <Button asChild size="sm" variant="outline"><a href={`/site/${s.slug}`} target="_blank" rel="noreferrer">Se side</a></Button>
                  {s.status === "published" && <Button size="sm" variant="destructive" disabled={busy === s.id} onClick={() => setStatus(s.id, "draft", `${s.name} er taget offline.`)}>Tag offline</Button>}
                </div>
              </Td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Seneste tilmeldinger" className="mt-6" actions={<Link to="/admin/kunder" className="text-[13px] text-primary hover:underline">Se alle</Link>}>
        <Table head={["Kunde", "Oprettet", "Status"]} empty={!d.latest.length && "Ingen kunder endnu."}>
          {d.latest.map((u) => (
            <tr key={u.id} className="hover:bg-secondary/50">
              <Td>
                <Link to="/admin/kunder/$id" params={{ id: u.id }} className="font-medium hover:underline">{u.name ?? u.email}</Link>
                {u.name && <div className="text-[12px] text-muted-foreground">{u.email}</div>}
              </Td>
              <Td className="text-muted-foreground">{dateTime(u.createdAt)}</Td>
              <Td>{u.verified ? <Badge tone="good">Bekræftet</Badge> : <Badge tone="warn">Afventer e-mail</Badge>}</Td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
