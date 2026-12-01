import { useEffect, useRef, useState } from "react";
import { Loader2, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/*
 * A support conversation: the messages as chat bubbles and a box to write in. The same in the
 * customer portal (chat bubble and Support page) and in the admin, seen from either side.
 */
export type ThreadMessage = { id: string; author: "customer" | "admin"; body: string; createdAt: string };

const time = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return d.toLocaleString("da-DK", today ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

const initial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

export function SupportThread({ messages, me, names, className = "" }: { messages: ThreadMessage[]; me: "customer" | "admin"; names: { customer: string; admin: string }; className?: string }) {
  const end = useRef<HTMLDivElement>(null);
  // Braces: scrollIntoView returns a promise in newer browsers, which React would take for a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);
  return (
    <div className={`space-y-3 overflow-y-auto ${className}`}>
      {messages.map((m) => {
        const mine = m.author === me;
        return (
          <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
            <div className={`flex max-w-[85%] items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
              {/* The other side's initial, so it is clear who wrote. */}
              {!mine && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent font-display text-[13px] font-bold text-accent-foreground">{initial(names[m.author])}</span>}
              <div className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card"}`}>{m.body}</div>
            </div>
            <span className={`mt-1 text-[12px] text-muted-foreground ${mine ? "px-1" : "pl-11"}`}><b className="font-semibold text-foreground">{mine ? "Dig" : names[m.author]}</b> · {time(m.createdAt)}</span>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}

// The box to write in: Enter sends, Shift+Enter makes a new line.
export function SupportComposer({ onSend, placeholder = "Skriv en besked", autoFocus }: { onSend: (text: string) => Promise<boolean>; placeholder?: string; autoFocus?: boolean | undefined }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const ok = await onSend(t);
    setBusy(false);
    if (ok) setText("");
  };
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        rows={2}
        maxLength={4000}
        placeholder={placeholder}
        aria-label="Besked"
        autoFocus={autoFocus}
        className="min-h-[44px] resize-none"
      />
      <Button type="submit" size="icon" disabled={!text.trim() || busy} aria-label="Send" className="h-11 w-11 shrink-0 rounded-full">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
      </Button>
    </form>
  );
}

// Runs `fn` now and every `ms` while the tab is visible (new messages show up without reloading).
export function usePoll(fn: () => void, ms: number, deps: unknown[]) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    ref.current();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") ref.current();
    }, ms);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps]);
}

export function OnlineDot({ online }: { online: boolean }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${online ? "bg-emerald-500 shadow-[0_0_0_3px_rgb(16_185_129/0.2)]" : "bg-muted-foreground/40"}`} />;
}
