import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePoll } from "@/components/support-thread";
import { Conversation, NewTicket, OnlineBanner } from "@/components/support-portal";
import { supportList } from "@/functions/support";

// Support: the customer's conversations with NemWeb. While NemWeb is online they work as a chat.
export const Route = createFileRoute("/portal/_app/support")({
  validateSearch: z.object({ id: z.string().uuid().optional().catch(undefined), ny: z.boolean().optional().catch(undefined) }),
  loader: () => supportList(),
  head: () => ({ meta: [{ title: "Support – NemWeb" }] }),
  component: Support,
});

const STATUS = { open: "Venter på svar", answered: "Besvaret", closed: "Afsluttet" } as const;

function Support() {
  const initial = Route.useLoaderData();
  const { id, ny } = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const [list, setList] = useState(initial);
  usePoll(() => void supportList().then(setList).catch(() => {}), 20_000, []);
  const open = (next: string | undefined, isNew = false) => nav({ search: { id: next, ny: isNew || undefined } });
  const showDetail = !!id || !!ny;

  return (
    <div className="container-page py-10">
      <h1 className="font-display text-3xl">Support</h1>
      <p className="mt-2 text-muted-foreground">Skriv til NemWeb om alt, der har med din side at gøre.</p>
      <div className="mt-6"><OnlineBanner online={list.online} /></div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className={`space-y-2 ${showDetail ? "hidden lg:block" : ""}`}>
          <Button className="w-full" onClick={() => open(undefined, true)}><MessageSquarePlus className="h-4 w-4" /> Ny henvendelse</Button>
          {list.tickets.map((t) => (
            <button key={t.id} type="button" onClick={() => open(t.id)} className={`w-full rounded-2xl border p-3 text-left transition ${id === t.id ? "border-primary bg-primary/5" : "border-border bg-card hover:border-foreground/30"}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{t.subject}</span>
                {t.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-label="Nyt svar" />}
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">{STATUS[t.status]} · {new Date(t.lastMessageAt).toLocaleDateString("da-DK")}</span>
            </button>
          ))}
          {!list.tickets.length && <p className="rounded-2xl bg-secondary p-4 text-[14px] text-muted-foreground">Ingen samtaler endnu.</p>}
        </aside>

        <section className={`min-w-0 ${showDetail ? "" : "hidden lg:block"}`}>
          {id ? (
            <Conversation key={id} id={id} onBack={() => open(undefined)} onChanged={() => void supportList().then(setList)} />
          ) : (
            <NewTicket
              online={list.online}
              onBack={() => open(undefined)}
              onCreated={(tid) => {
                void supportList().then(setList);
                open(tid);
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}

