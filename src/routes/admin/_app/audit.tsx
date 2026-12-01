import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Search } from "lucide-react";
import { Badge, PageHeader, Panel, Pager, Table, Td, dateTime } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { adminListAudit } from "@/functions/admin";

export const Route = createFileRoute("/admin/_app/audit")({
  head: () => ({ meta: [{ title: "Audit log – NemWeb admin" }] }),
  validateSearch: z.object({ q: z.string().catch(""), page: z.number().int().min(1).catch(1) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminListAudit({ data: deps }),
  component: Audit,
});

function Audit() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q);
  return (
    <>
      <PageHeader title="Audit log" description="Alle admin-handlinger, logins og sikkerhedshændelser. Loggen kan ikke redigeres." />
      <Panel>
        <form className="relative border-b border-border p-3" onSubmit={(e) => { e.preventDefault(); nav({ search: { q, page: 1 } }); }}>
          <Search className="absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg på handling, bruger eller mål-id" className="pl-9" aria-label="Søg i audit log" />
        </form>
        <Table head={["Tidspunkt", "Hvem", "Handling", "Mål", "IP"]} empty={!data.rows.length && "Ingen hændelser."}>
          {data.rows.map((r) => (
            <tr key={r.id} className="align-top">
              <Td className="whitespace-nowrap text-muted-foreground">{dateTime(r.createdAt)}</Td>
              <Td>{r.actor} {r.actorRole === "superadmin" && <Badge>admin</Badge>}</Td>
              <Td>
                <span className="font-mono text-[13px]">{r.action}</span> {r.impersonated && <Badge tone="warn">som kunde</Badge>}
                {r.metadata && <div className="mt-0.5 max-w-md truncate font-mono text-[12px] text-muted-foreground" title={r.metadata}>{r.metadata}</div>}
              </Td>
              <Td className="font-mono text-[12px] text-muted-foreground">{r.targetType ? `${r.targetType}:${r.targetId}` : "–"}</Td>
              <Td className="font-mono text-[12px] text-muted-foreground">{r.ip ?? "–"}</Td>
            </tr>
          ))}
        </Table>
        <Pager page={search.page} total={data.total} pageSize={data.pageSize} onPage={(page) => nav({ search: { ...search, page } })} />
      </Panel>
    </>
  );
}
