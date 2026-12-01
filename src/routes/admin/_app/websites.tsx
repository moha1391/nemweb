import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Badge, PageHeader, Panel, Pager, Table, Td, dateTime } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { adminListSites, adminSetSiteStatus } from "@/functions/admin";

const STATUS = { draft: "Kladde", "published-pending": "Venter på udgivelse", published: "Udgivet" } as const;
type Status = keyof typeof STATUS;

export const Route = createFileRoute("/admin/_app/websites")({
  head: () => ({ meta: [{ title: "Websites – NemWeb admin" }] }),
  validateSearch: z.object({ q: z.string().catch(""), page: z.number().int().min(1).catch(1), status: z.enum(["alle", "draft", "published-pending", "published"]).catch("alle"), test: z.boolean().catch(false) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminListSites({ data: deps }),
  component: Websites,
});

function Websites() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const [q, setQ] = useState(search.q);
  const setStatus = async (id: string, name: string, status: Status) => {
    // Publishing or taking a customer's site down is not something to do by a slip of the mouse.
    const what = status === "published" ? `Udgiv ${name}? Siden bliver offentlig med det samme.` : status === "draft" ? `Gør ${name} til kladde? Er siden live, bliver den taget af nettet.` : `Sæt ${name} til "Venter på udgivelse"?`;
    if (!window.confirm(what)) return;
    await adminSetSiteStatus({ data: { id, status } });
    toast.success(`Status ændret til "${STATUS[status]}".`);
    router.invalidate();
  };
  return (
    <>
      <PageHeader title="Websites" description="Alle kundesites med status, skabelon og domæne." />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
          <form className="relative min-w-0 flex-1 basis-full sm:basis-auto" onSubmit={(e) => { e.preventDefault(); nav({ search: { ...search, q, page: 1 } }); }}>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg på adresse, domæne eller kundens e-mail" className="pl-9" aria-label="Søg websites" />
          </form>
          <select value={search.status} onChange={(e) => nav({ search: { ...search, status: e.target.value as typeof search.status, page: 1 } })} className="h-9 rounded-md border border-input bg-background px-2 text-[14px]" aria-label="Filtrér på status">
            <option value="alle">Alle statusser</option>
            {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
          </select>
          <label className="flex items-center gap-2 text-[14px] text-muted-foreground">
            <Switch aria-label="Vis testkonti" checked={search.test} onCheckedChange={(test) => nav({ search: { ...search, test, page: 1 } })} /> Vis testkonti
          </label>
        </div>
        <Table head={["Site", "Kunde", "Skabelon", "Domæne", "Opdateret", "Status"]} empty={!data.rows.length && "Ingen sites endnu. Sites gemmes i databasen, når kunderne har oprettet konto."}>
          {data.rows.map((s) => (
            <tr key={s.id} className="hover:bg-secondary/50">
              <Td><div className="font-medium">{s.name}</div><div className="text-[12px] text-muted-foreground">{s.slug}.nemweb.dk</div></Td>
              <Td>{s.ownerId ? <Link to="/admin/kunder/$id" params={{ id: s.ownerId }} className="hover:underline">{s.ownerEmail}</Link> : <span className="text-muted-foreground">Ingen</span>}</Td>
              <Td>{s.templateId}</Td>
              <Td className="text-muted-foreground">{s.customDomain ?? "–"}</Td>
              <Td className="text-muted-foreground">{dateTime(s.updatedAt)}</Td>
              <Td>
                <select value={s.status} onChange={(e) => void setStatus(s.id, s.name, e.target.value as Status)} className="rounded-md border border-input bg-background px-1.5 py-1 text-[13px]" aria-label={`Status for ${s.name}`}>
                  {(Object.keys(STATUS) as Status[]).map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}
                </select>
                {s.status === "published" && <a href={`/site/${s.slug}`} target="_blank" rel="noreferrer" className="ml-2"><Badge tone="good">Live ↗</Badge></a>}
              </Td>
            </tr>
          ))}
        </Table>
        <Pager page={search.page} total={data.total} pageSize={data.pageSize} onPage={(page) => nav({ search: { ...search, page } })} />
      </Panel>
    </>
  );
}
