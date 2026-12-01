import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { CalendarCheck, Mail, MessageSquare, Phone, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { portalBookings, portalCancelBooking } from "@/functions/booking";
import { formatDate, formatTime, localDay } from "@/lib/booking-time";

// The owner's bookings: the coming ones by day (new ones marked), or the past three months.
export const Route = createFileRoute("/portal/_app/bookinger")({
  validateSearch: z.object({ vis: z.enum(["kommende", "tidligere"]).catch("kommende") }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => portalBookings({ data: { past: deps.vis === "tidligere" } }),
  head: () => ({ meta: [{ title: "Bookinger – NemWeb" }] }),
  component: Bookings,
});

type Booking = Awaited<ReturnType<typeof portalBookings>>["bookings"][number];

function Bookings() {
  const { bookings } = Route.useLoaderData();
  const { vis } = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const [staff, setStaff] = useState<string | null>(null);
  const people = [...new Set(bookings.map((b) => b.staff))];
  const shown = bookings.filter((b) => !staff || b.staff === staff);
  const days = shown.reduce<Map<string, Booking[]>>((m, b) => {
    const d = localDay(new Date(b.start));
    m.set(d, [...(m.get(d) ?? []), b]);
    return m;
  }, new Map());
  const today = localDay(new Date());
  const tab = (id: "kommende" | "tidligere", label: string) => (
    <button type="button" onClick={() => nav({ search: { vis: id } })} aria-pressed={vis === id} className={`rounded-lg px-3 py-1.5 text-[14px] font-semibold ${vis === id ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{label}</button>
  );
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="font-display text-3xl">Bookinger</h1>
      <p className="mt-2 text-muted-foreground">Tider, kunderne har booket på din hjemmeside. Du får også hver booking på mail.</p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-xl bg-secondary p-1">{tab("kommende", "Kommende")}{tab("tidligere", "Tidligere")}</div>
        {people.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <Chip on={!staff} onClick={() => setStaff(null)}>Alle</Chip>
            {people.map((p) => <Chip key={p} on={staff === p} onClick={() => setStaff(p)}>{p}</Chip>)}
          </div>
        )}
      </div>
      <div className="mt-8 space-y-8">
        {[...days.entries()].map(([d, list]) => (
          <section key={d}>
            <h2 className="mb-3 text-[15px] font-semibold first-letter:uppercase">{d === today ? "I dag" : formatDate(new Date(`${d}T12:00:00Z`))}<span className="ml-2 font-normal text-muted-foreground">{list.filter((b) => b.status === "confirmed").length} {list.length === 1 ? "booking" : "bookinger"}</span></h2>
            <div className="space-y-3">{list.map((b) => <BookingCard key={b.id} b={b} />)}</div>
          </section>
        ))}
        {!shown.length && (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <CalendarCheck className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">{vis === "kommende" ? "Ingen kommende bookinger" : "Ingen bookinger de seneste 3 måneder"}</p>
            <p className="mt-1 text-[14px] text-muted-foreground">Online booking sættes op i editoren under Booking.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} aria-pressed={on} className={`rounded-full border px-3 py-1 text-[13px] font-medium ${on ? "border-primary bg-primary/10" : "border-border text-muted-foreground"}`}>{children}</button>;
}

function BookingCard({ b }: { b: Booking }) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const cancelled = b.status === "cancelled";
  const future = new Date(b.start).getTime() > Date.now();
  const cancel = async () => {
    setBusy(true);
    try {
      await portalCancelBooking({ data: { id: b.id, reason } });
      toast.success(`${b.name} har fået besked om aflysningen.`);
      await router.invalidate();
    } catch {
      toast.error("Bookingen kunne ikke aflyses. Prøv igen.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className={`rounded-2xl border bg-card p-5 ${cancelled ? "border-border opacity-60" : b.isNew ? "border-accent ring-1 ring-accent" : "border-border"}`}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="w-20 shrink-0">
          <div className="text-[20px] font-semibold leading-tight">{formatTime(new Date(b.start))}</div>
          <div className="text-[13px] text-muted-foreground">til {formatTime(new Date(b.end))}</div>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            {b.service}
            {b.isNew && !cancelled && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px]">Ny</span>}
            {b.isTest && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px]" title="Lavet i testversionen. Slettes, når siden udgives.">Test</span>}
            {cancelled && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px]">Aflyst {b.cancelledBy === "kunde" ? "af kunden" : "af jer"}</span>}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><UserRound className="h-3.5 w-3.5" />{b.name}</span>
            <a href={`mailto:${b.email}`} className="flex items-center gap-1.5 hover:text-foreground"><Mail className="h-3.5 w-3.5" />{b.email}</a>
            {b.phone && <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 hover:text-foreground"><Phone className="h-3.5 w-3.5" />{b.phone}</a>}
          </div>
          <div className="text-[13px] text-muted-foreground">Hos {b.staff}{b.price && ` · ${b.price}`}</div>
          {b.note && <p className="flex gap-1.5 pt-1 text-[14px]"><MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />{b.note}</p>}
        </div>
        {!cancelled && future && !cancelling && <Button size="sm" variant="outline" onClick={() => setCancelling(true)}>Aflys</Button>}
      </div>
      {cancelling && (
        <div className="mt-4 space-y-2 border-t border-border pt-4">
          <p className="text-[14px]">{b.name} får en mail om, at tiden er aflyst. Skriv evt. hvorfor:</p>
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Fx Vi er desværre syge. Book gerne en ny tid." />
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => void cancel()}>Aflys og giv besked</Button>
            <Button size="sm" variant="ghost" onClick={() => setCancelling(false)}>Fortryd</Button>
          </div>
        </div>
      )}
    </article>
  );
}
