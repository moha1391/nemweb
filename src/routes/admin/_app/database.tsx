import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { ArrowDown, ArrowUp, EyeOff, Search } from "lucide-react";
import { PageHeader, Panel, Pager } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { adminDbQuery, adminDbTables } from "@/functions/admin";

const searchSchema = z.object({
  table: z.string().catch("users"),
  page: z.number().int().min(1).catch(1),
  sort: z.string().optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).catch("desc"),
  q: z.string().catch(""),
});

export const Route = createFileRoute("/admin/_app/database")({
  head: () => ({ meta: [{ title: "Database – NemWeb admin" }] }),
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const tables = await adminDbTables();
    const table = tables.some((t) => t.name === deps.table) ? deps.table : "users";
    const result = await adminDbQuery({ data: { ...deps, table: table as never, ...(deps.sort ? { sort: deps.sort } : {}) } });
    return { tables, table, result };
  },
  component: DatabaseViewer,
});

const fmt = (v: string | number | boolean | null) => (v === null ? "NULL" : typeof v === "boolean" ? (v ? "true" : "false") : String(v));

function DatabaseViewer() {
  const { tables, table, result } = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const [q, setQ] = useState(search.q);
  return (
    <>
      <PageHeader title="Database" description="Skrivebeskyttet visning af databasens tabeller. Kodeord, hemmeligheder og tokens vises aldrig. Visninger logges." />
      <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        <Panel className="h-fit">
          <ul className="max-h-[70vh] overflow-y-auto p-1.5 text-[13px]">
            {tables.map((t) => (
              <li key={t.name}>
                <button type="button" onClick={() => { setQ(""); nav({ search: { table: t.name, page: 1, dir: "desc", q: "" } }); }} className={`flex w-full justify-between rounded-md px-2.5 py-1.5 font-mono ${t.name === table ? "bg-secondary font-semibold" : "hover:bg-secondary/60"}`}>
                  <span className="truncate">{t.name}</span>
                  <span className="tabular-nums text-muted-foreground">{t.rows}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-3">
            <form className="relative min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); nav({ search: { ...search, q, page: 1 } }); }}>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Søg i ${table}`} className="pl-9 font-mono text-[13px]" aria-label="Søg i tabellen" />
            </form>
            {result.hidden.length > 0 && (
              <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><EyeOff className="h-3.5 w-3.5" /> Skjult: {result.hidden.join(", ")}</span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[12px]">
              <thead className="border-b border-border bg-secondary/40 text-muted-foreground">
                <tr>
                  {result.columns.map((c) => {
                    const active = search.sort === c.key;
                    return (
                      <th key={c.key} className="whitespace-nowrap px-3 py-2 font-medium">
                        <button type="button" className="flex items-center gap-1 hover:text-foreground" onClick={() => nav({ search: { ...search, sort: c.key, dir: active && search.dir === "desc" ? "asc" : "desc", page: 1 } })}>
                          {c.name}
                          {active && (search.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-secondary/40">
                    {result.columns.map((c) => {
                      const v = fmt(r[c.key] ?? null);
                      return (
                        <td key={c.key} className={`max-w-[260px] truncate whitespace-nowrap px-3 py-1.5 ${r[c.key] === null ? "text-muted-foreground/60" : ""}`} title={v}>{v}</td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {!result.rows.length && <p className="px-4 py-10 text-center text-[14px] text-muted-foreground">Ingen rækker.</p>}
          </div>
          <Pager page={search.page} total={result.total} pageSize={result.pageSize} onPage={(page) => nav({ search: { ...search, page } })} />
        </Panel>
      </div>
    </>
  );
}
