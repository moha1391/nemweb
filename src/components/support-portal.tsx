import { useState } from "react";
import { BrandMark } from "@/components/brand-logo";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Loader2, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OnlineDot, SupportComposer, SupportThread, usePoll, type ThreadMessage } from "@/components/support-thread";
import { supportClose, supportCreate, supportList, supportSend, supportStatus, supportThread } from "@/functions/support";

// The customer's side of support, used by the Support page and the chat bubble in the portal.

export function OnlineBanner({ online }: { online: boolean }) {
  return (
    <div className={`flex items-start gap-3 rounded-2xl border p-4 text-[14px] ${online ? "border-emerald-500/30 bg-emerald-500/10" : "border-border bg-secondary"}`}>
      <span className="mt-1.5"><OnlineDot online={online} /></span>
      <p>{online ? <><b>Vi er online nu.</b> Skriv, så svarer vi her i chatten.</> : <><b>Vi er ikke online lige nu.</b> Skriv alligevel, så svarer vi hurtigst muligt her og på mail.</>}</p>
    </div>
  );
}

export function NewTicket({ online, onCreated, onBack, compact }: { online: boolean; onCreated: (id: string) => void; onBack?: () => void; compact?: boolean }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!body.trim()) return;
    setBusy(true);
    const res = await supportCreate({ data: { subject, body } }).catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "Beskeden kunne ikke sendes." }));
    setBusy(false);
    if (!res.ok) {
      toast.error("error" in res ? res.error : "Beskeden kunne ikke sendes.");
      return;
    }
    onCreated(res.ticket.id);
  };
  return (
    <div className={compact ? "space-y-3" : "space-y-4 rounded-3xl border border-border bg-card p-6"}>
      {onBack && <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground lg:hidden"><ArrowLeft className="h-4 w-4" /> Alle samtaler</button>}
      {!compact && <h2 className="font-display text-xl">Ny henvendelse</h2>}
      <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Emne, fx Hjælp til domæne" maxLength={120} aria-label="Emne" />
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={compact ? 4 : 6} maxLength={4000} placeholder="Hvad kan vi hjælpe med?" aria-label="Besked" />
      <Button onClick={() => void submit()} disabled={!body.trim() || busy} className="w-full sm:w-auto">{busy ? "Sender…" : online ? "Start chat" : "Send"}</Button>
    </div>
  );
}

type Thread = Awaited<ReturnType<typeof supportThread>>;

export function Conversation({ id, onBack, onChanged, compact }: { id: string; onBack?: () => void; onChanged?: () => void; compact?: boolean }) {
  const [thread, setThread] = useState<Thread | null>(null);
  const load = () => void supportThread({ data: { id } }).then(setThread).catch(() => {});
  // Every 4 seconds while it is open: a chat while NemWeb is online.
  usePoll(load, 4_000, [id]);
  if (!thread) return <div className="h-64 animate-pulse rounded-3xl bg-secondary" />;
  const closed = thread.ticket.status === "closed";
  return (
    <div className={`flex flex-col ${compact ? "h-full" : "h-[70vh] rounded-3xl border border-border bg-card"}`}>
      {!compact && (
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          {onBack && <button type="button" onClick={onBack} aria-label="Alle samtaler" className="lg:hidden"><ArrowLeft className="h-4 w-4" /></button>}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{thread.ticket.subject}</p>
            <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><OnlineDot online={thread.online} /> {thread.online ? "NemWeb er online" : "NemWeb svarer på mail og her"}</p>
          </div>
          {!closed && (
            <Button variant="ghost" size="sm" onClick={async () => { await supportClose({ data: { id } }); load(); onChanged?.(); }}>
              <CheckCircle2 className="h-4 w-4" /> Afslut
            </Button>
          )}
        </div>
      )}
      <SupportThread messages={thread.messages as ThreadMessage[]} me="customer" names={{ customer: "Dig", admin: "NemWeb" }} className="min-h-0 flex-1 p-5" />
      <div className="border-t border-border p-3">
        {closed && <p className="mb-2 text-center text-[12px] text-muted-foreground">Samtalen er afsluttet. Skriver du igen, åbner den.</p>}
        <SupportComposer
          autoFocus={compact}
          placeholder={thread.online ? "Skriv til NemWeb" : "Skriv en besked, så svarer vi hurtigst muligt"}
          onSend={async (body) => {
            const res = await supportSend({ data: { id, body } }).catch((e: unknown) => {
              toast.error(e instanceof Error ? e.message : "Beskeden kunne ikke sendes.");
              return null;
            });
            if (!res) return false;
            load();
            onChanged?.();
            return true;
          }}
        />
      </div>
    </div>
  );
}

// The chat bubble in the corner of the portal: NemWeb's status, and the latest open
// conversation (or a new one) right there.
export function SupportBubble() {
  const [status, setStatus] = useState({ online: false, unread: 0 });
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null | undefined>(undefined);
  usePoll(() => void supportStatus().then(setStatus).catch(() => {}), 30_000, []);
  const toggle = async () => {
    if (open) return setOpen(false);
    setOpen(true);
    const list = await supportList().catch(() => null);
    setCurrent(list?.tickets.find((t) => t.status !== "closed")?.id ?? null);
  };
  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div role="dialog" aria-label="Support" className="flex h-[min(560px,calc(100dvh-7rem))] w-[min(380px,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-float animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
            <BrandMark size={36} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">NemWeb support</p>
              <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground"><OnlineDot online={status.online} /> {status.online ? "Online nu" : "Svarer på mail og her"}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Luk" className="rounded-full"><X className="h-4 w-4" /></Button>
          </div>
          <div className="min-h-0 flex-1">
            {current === undefined ? (
              <div className="grid h-full place-items-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : current ? (
              <Conversation key={current} id={current} compact />
            ) : (
              <div className="space-y-4 overflow-y-auto p-4">
                <OnlineBanner online={status.online} />
                <NewTicket online={status.online} compact onCreated={(id) => setCurrent(id)} />
              </div>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-border bg-card px-4 py-2.5 text-[13px]">
            {current ? <button type="button" onClick={() => setCurrent(null)} className="font-semibold text-primary hover:underline">Ny samtale</button> : <span />}
            <Link to="/portal/support" onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">Alle samtaler</Link>
          </div>
        </div>
      )}
      <button type="button" onClick={() => void toggle()} aria-expanded={open} aria-label={status.online ? "Chat med os" : "Skriv til os"} className="relative flex items-center gap-2 rounded-full bg-primary p-3.5 font-semibold text-primary-foreground shadow-float transition hover:brightness-110 sm:py-3 sm:pl-4 sm:pr-5">
        <MessageCircle className="h-5 w-5" />
        {/* Only the icon on phones, so it covers less of the page. */}
        <span className="hidden sm:inline">{status.online ? "Chat med os" : "Skriv til os"}</span>
        <span className={`absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-background ${status.online ? "bg-emerald-500" : "bg-muted-foreground/50"}`} />
        {status.unread > 0 && <span className="absolute -left-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] text-white">{status.unread}</span>}
      </button>
    </div>
  );
}
