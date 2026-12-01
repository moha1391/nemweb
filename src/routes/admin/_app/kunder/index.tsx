import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Search } from "lucide-react";
import { Badge, PageHeader, Panel, Pager, Table, Td, date, dateTime } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { adminListCustomers } from "@/functions/admin";

const STATUS = { alle: "Alle", aktive: "Aktive", deaktiverede: "Deaktiverede", ubekraeftede: "Ubekræftede" } as const;

export const Route = createFileRoute("/admin/_app/kunder/")({
  head: () => ({ meta: [{ title: "Kunder – NemWeb admin" }] }),
  validateSearch: z.object({ q: z.string().catch(""), page: z.number().int().min(1).catch(1), status: z.enum(["alle", "aktive", "deaktiverede", "ubekraeftede"]).catch("alle"), test: z.boolean().catch(false) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminListCustomers({ data: deps }),
  component: Customers,
});

function Customers() {
  const data = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q);
  return (
    <>
      <PageHeader title="Kunder" description="Søg, se detaljer, deaktivér konti og log ind som en kunde." />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
          <form
            className="relative min-w-0 flex-1 basis-full sm:basis-auto"
            onSubmit={(e) => {
              e.preventDefault();
              nav({ search: { ...search, q, page: 1 } });
            }}
          >
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg på navn, e-mail eller firma" className="pl-9" aria-label="Søg kunder" />
          </form>
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-secondary p-1 text-[13px]">
            {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((s) => (
              <button key={s} type="button" onClick={() => nav({ search: { ...search, status: s, page: 1 } })} className={`rounded-md px-2.5 py-1 ${search.status === s ? "bg-card shadow-card" : "text-muted-foreground"}`}>
                {STATUS[s]}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-[13px] text-muted-foreground" title="Konti på @example.com, .test og lignende testdomæner">
            <Switch aria-label="Vis testkonti" checked={search.test} onCheckedChange={(test) => nav({ search: { ...search, test, page: 1 } })} /> Vis testkonti
          </label>
        </div>
        <Table head={["Kunde", "Firma", "Sites", "Oprettet", "Sidst logget ind", "Status"]} empty={!data.rows.length && "Ingen kunder matcher."}>
          {data.rows.map((c) => (
            <tr key={c.id} className="hover:bg-secondary/50">
              <Td>
                <Link to="/admin/kunder/$id" params={{ id: c.id }} className="font-medium hover:underline">{c.name ?? c.email}</Link>
                {c.name && <div className="text-[12px] text-muted-foreground">{c.email}</div>}
              </Td>
              <Td className="text-muted-foreground">{c.company ?? "–"}</Td>
              <Td className="tabular-nums">{c.sites}</Td>
              <Td className="text-muted-foreground">{date(c.createdAt)}</Td>
              <Td className="text-muted-foreground">{dateTime(c.lastLoginAt)}</Td>
              <Td>{c.disabled ? <Badge tone="bad">Deaktiveret</Badge> : c.verified ? <Badge tone="good">Aktiv</Badge> : <Badge tone="warn">Ubekræftet</Badge>}</Td>
            </tr>
          ))}
        </Table>
        <Pager page={search.page} total={data.total} pageSize={data.pageSize} onPage={(page) => nav({ search: { ...search, page } })} />
      </Panel>
    </>
  );
}
