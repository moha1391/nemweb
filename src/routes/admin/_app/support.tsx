import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/admin/ui";
import { useSupportPresence } from "@/components/admin/shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { OnlineDot, SupportComposer, SupportThread, usePoll, type ThreadMessage } from "@/components/support-thread";
import { adminSupportList, adminSupportReply, adminSupportStatus, adminSupportThread } from "@/functions/support";

// Support: the customers' conversations with NemWeb. While an admin is here (or anywhere in the
// admin) and available, customers see NemWeb as online and chat; otherwise they get answers by mail.
const SITE_STATUS = { draft: "kladde", "published-pending": "venter på udgivelse", published: "udgivet" } as const;
const FILTERS = { aabne: "Venter på svar", besvarede: "Besvarede", lukkede: "Afsluttede", alle: "Alle" } as const;

export const Route = createFileRoute("/admin/_app/support")({
  head: () => ({ meta: [{ title: "Support – NemWeb admin" }] }),
  validateSearch: z.object({ filter: z.enum(["aabne", "besvarede", "lukkede", "alle"]).catch("aabne"), id: z.string().uuid().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ filter: search.filter }),
  loader: ({ deps }) => adminSupportList({ data: deps }),
  component: Support,
});

function Support() {
  const initial = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const presence = useSupportPresence();
  const [list, setList] = useState(initial.tickets);
  const reload = () => void adminSupportList({ data: { filter: search.filter } }).then((r) => setList(r.tickets)).catch(() => {});
  usePoll(reload, 10_000, [search.filter]);
  return (
    <>
      <PageHeader
        title="Support"
        description="Kundernes henvendelser. Når du er tilgængelig, ser kunderne NemWeb som online og kan chatte med dig."
        actions={
          <label className="flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-[14px]">
            <OnlineDot online={presence.available} />
            <span className="font-medium">{presence.available ? "Tilgængelig for chat" : "Ikke tilgængelig"}</span>
            <Switch checked={presence.available} onCheckedChange={presence.setAvailable} aria-label="Tilgængelig for chat" />
          </label>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Panel className={search.id ? "hidden lg:block" : ""}>
          <div className="flex flex-wrap gap-1 border-b border-border p-2 text-[13px]">
            {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((f) => (
              <button key={f} type="button" onClick={() => nav({ search: { filter: f, id: undefined } })} className={`rounded-md px-2.5 py-1 ${search.filter === f ? "bg-secondary font-medium" : "text-muted-foreground"}`}>{FILTERS[f]}</button>
            ))}
          </div>
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto">
            {list.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => nav({ search: { ...search, id: t.id } })} className={`w-full px-4 py-3 text-left hover:bg-secondary/60 ${search.id === t.id ? "bg-secondary" : ""}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{t.subject}</span>
                    {t.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Ulæst" />}
                  </span>
                  <span className="block truncate text-[12px] text-muted-foreground">{t.customer.name ?? t.customer.email}{t.customer.company ? ` · ${t.customer.company}` : ""} · {new Date(t.lastMessageAt).toLocaleString("da-DK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="p-6 text-center text-[14px] text-muted-foreground">Ingen samtaler her.</li>}
          </ul>
        </Panel>
        <div className={search.id ? "" : "hidden lg:block"}>
          {search.id ? (
            <Thread key={search.id} id={search.id} onBack={() => nav({ search: { ...search, id: undefined } })} onChanged={() => { reload(); presence.refresh(); }} />
          ) : (
            <Panel><p className="p-10 text-center text-muted-foreground">Vælg en samtale til venstre.</p></Panel>
          )}
        </div>
      </div>
    </>
  );
}

type ThreadData = Awaited<ReturnType<typeof adminSupportThread>>;

function Thread({ id, onBack, onChanged }: { id: string; onBack: () => void; onChanged: () => void }) {
  const [data, setData] = useState<ThreadData | null>(null);
  const load = () =>
    void adminSupportThread({ data: { id } })
      .then((d) => {
        setData(d);
        onChanged();
      })
      .catch(() => {});
  usePoll(load, 4_000, [id]);
  if (!data) return <Panel><div className="h-64 animate-pulse" /></Panel>;
  const closed = data.ticket.status === "closed";
  const who = data.customer?.name || data.customer?.company || data.customer?.email || "Kunden";
  return (
    <section className="flex h-[75vh] flex-col rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <button type="button" onClick={onBack} className="text-[13px] text-muted-foreground lg:hidden">Tilbage</button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{data.ticket.subject}</p>
          {data.customer && <p className="truncate text-[13px] text-muted-foreground">Fra <b className="font-semibold text-foreground">{who}</b>{data.customer.company && data.customer.name ? ` · ${data.customer.company}` : ""}</p>}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await adminSupportStatus({ data: { id, status: closed ? "open" : "closed" } });
            load();
            toast.success(closed ? "Samtalen er åbnet igen." : "Samtalen er afsluttet.");
          }}
        >
          {closed ? <><RotateCcw className="h-4 w-4" /> Åbn igen</> : <><CheckCircle2 className="h-4 w-4" /> Afslut</>}
        </Button>
      </div>
      {/* Who it is: contact details and their site, so the answer can be to the point. */}
      {data.customer && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border bg-secondary/40 px-4 py-2.5 text-[13px]">
          <span className="flex items-center gap-2 font-semibold"><span className="grid h-7 w-7 place-items-center rounded-full bg-accent font-display text-[12px] font-bold text-accent-foreground">{who.slice(0, 1).toUpperCase()}</span>{who}</span>
          <a href={`mailto:${data.customer.email}`} className="text-muted-foreground hover:text-foreground">{data.customer.email}</a>
          {data.customer.phone && <a href={`tel:${data.customer.phone}`} className="text-muted-foreground hover:text-foreground">{data.customer.phone}</a>}
          {data.customer.site && <span className="text-muted-foreground">Side: <a href={`/site/${data.customer.site.slug}`} target="_blank" rel="noreferrer" className="font-medium text-foreground hover:underline">{data.customer.site.name}</a> ({SITE_STATUS[data.customer.site.status]})</span>}
          {data.customerId && <Link to="/admin/kunder/$id" params={{ id: data.customerId }} className="ml-auto font-semibold text-primary hover:underline">Se kunden</Link>}
        </div>
      )}
      <SupportThread messages={data.messages as ThreadMessage[]} me="admin" names={{ customer: who, admin: "NemWeb" }} className="min-h-0 flex-1 p-4" />
      <div className="border-t border-border p-3">
        <SupportComposer
          autoFocus
          placeholder="Skriv et svar (kunden får det på mail, hvis de ikke er i portalen)"
          onSend={async (body) => {
            const ok = await adminSupportReply({ data: { id, body } }).then(() => true).catch((e: unknown) => {
              toast.error(e instanceof Error ? e.message : "Svaret kunne ikke sendes.");
              return false;
            });
            if (ok) load();
            return ok;
          }}
        />
      </div>
    </section>
  );
}
