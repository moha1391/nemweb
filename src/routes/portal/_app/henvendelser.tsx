import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { Mail, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { portalDeleteMessage, portalMarkMessagesRead, portalMessages } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/henvendelser")({
  loader: () => portalMessages(),
  head: () => ({ meta: [{ title: "Henvendelser – NemWeb" }] }),
  component: Messages,
});

const when = (iso: string) => new Date(iso).toLocaleString("da-DK", { dateStyle: "medium", timeStyle: "short" });
const replyHref = (contact: string) => (contact.includes("@") ? `mailto:${contact}` : `tel:${contact.replace(/[^\d+]/g, "")}`);

function Messages() {
  const messages = Route.useLoaderData();
  const router = useRouter();
  // Opening the page counts as reading the new messages (they stay highlighted until next visit).
  useEffect(() => {
    const unread = messages.filter((m) => !m.read).map((m) => m.id);
    if (unread.length) void portalMarkMessagesRead({ data: { ids: unread } });
  }, [messages]);
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="font-display text-3xl">Henvendelser</h1>
      <p className="mt-2 text-muted-foreground">Beskeder fra kontaktformularen på din hjemmeside. Du får også hver besked på mail.</p>
      <div className="mt-8 space-y-3">
        {messages.map((m) => (
          <article key={m.id} className={`rounded-2xl border bg-card p-5 ${m.read ? "border-border" : "border-accent ring-1 ring-accent"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-semibold">{m.name}{!m.read && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px]">Ny</span>}{m.isTest && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px]" title="Sendt fra testversionen. Slettes, når siden udgives.">Test</span>}</div>
                <div className="text-[13px] text-muted-foreground">{m.contact} · {when(m.createdAt)}{m.siteName && ` · ${m.siteName}`}</div>
              </div>
              <div className="flex gap-1">
                <Button asChild size="sm" variant="outline"><a href={replyHref(m.contact)}><Mail className="h-4 w-4" /> Svar</a></Button>
                <Button size="icon" variant="ghost" aria-label="Slet besked" onClick={async () => { if (confirm("Slet beskeden?")) { await portalDeleteMessage({ data: { id: m.id } }); router.invalidate(); } }}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-[15px]">{m.message}</p>
          </article>
        ))}
        {!messages.length && <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">Ingen beskeder endnu. De dukker op her, når nogen skriver via kontaktformularen på din udgivne side.</p>}
      </div>
    </div>
  );
}
