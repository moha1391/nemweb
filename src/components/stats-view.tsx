import type { ReactNode } from "react";
import { CalendarCheck, Mail, MapPin, MessageSquare, Monitor, Phone, PlayCircle, Smartphone, Tablet, TrendingDown, TrendingUp, UserPlus } from "lucide-react";
import type { SiteStats } from "@/server/analytics";
import type { ScanEntry } from "@/server/analytics";

/*
 * The Google module's statistics and score history, shared by the customers' Google page and
 * Admin → Google og statistik (NemWeb's own pages): tiles, visitors per day, sources, contacts,
 * pages and devices. One series per chart, the number on hover and in a table for screen readers.
 */
type Stats = SiteStats;
const nf = (n: number) => n.toLocaleString("da-DK");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export function ScoreHistory({ history }: { history: ScanEntry[] }) {
  const list = [...history].reverse();
  const first = list[0]!;
  const last = list.at(-1)!;
  const diff = last.score - first.score;
  return (
    <div className="rounded-2xl bg-secondary/60 p-4">
      <div className="flex items-center justify-between text-[13px]">
        <span className="font-semibold">Udvikling</span>
        <span className={diff > 0 ? "text-emerald-700 dark:text-emerald-300" : diff < 0 ? "text-red-700 dark:text-red-300" : "text-muted-foreground"}>
          {diff > 0 ? `+${diff} point` : diff < 0 ? `${diff} point` : "Uændret"} siden {new Date(first.createdAt).toLocaleDateString("da-DK", { day: "numeric", month: "short" })}
        </span>
      </div>
      <div className="mt-3 flex h-16 items-end gap-[2px]" role="img" aria-label={`Scoren gik fra ${first.score} til ${last.score}`}>
        {list.map((h) => (
          <div key={h.id} className="group relative flex-1" style={{ height: `${Math.max(4, h.score)}%` }}>
            <div className="h-full rounded-t-[4px] bg-primary/70 group-hover:bg-primary" />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[11px] text-background group-hover:block">{new Date(h.createdAt).toLocaleDateString("da-DK", { day: "numeric", month: "short" })}: {h.score}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

type Action = { id: keyof Stats["actions"]; label: string; icon: typeof Phone };
// What counts as taking contact: on a customer's site, and on NemWeb's own pages.
export const SITE_ACTIONS: Action[] = [
  { id: "call", label: "Opkald", icon: Phone },
  { id: "booking", label: "Bookinger", icon: CalendarCheck },
  { id: "form", label: "Beskeder", icon: MessageSquare },
  { id: "email", label: "Mails", icon: Mail },
  { id: "directions", label: "Find vej", icon: MapPin },
];
export const NEMWEB_ACTIONS: Action[] = [
  { id: "start", label: "Startede guiden", icon: PlayCircle },
  { id: "signup", label: "Oprettede konto", icon: UserPlus },
  { id: "email", label: "Mails", icon: Mail },
];
const SOURCES = [
  { id: "search", label: "Søgemaskiner (Google m.fl.)" },
  { id: "social", label: "Sociale medier" },
  { id: "direct", label: "Direkte (link, bogmærke, QR-kode)" },
  { id: "other", label: "Andre hjemmesider" },
] as const;

export function StatsView({ stats, base, days, actions = SITE_ACTIONS, contactLabel = "Tog kontakt" }: { stats: Stats; base: string; days: number; actions?: Action[]; contactLabel?: string }) {
  const contacts = actions.reduce((a, x) => a + stats.actions[x.id], 0);
  const change = stats.previousVisitors ? Math.round(((stats.visitors - stats.previousVisitors) / stats.previousVisitors) * 100) : null;
  const pageName = (p: string) => {
    const rest = (base ? p.replace(base, "") : p).replace(/^\//, "");
    return rest ? decodeURIComponent(rest).replace(/-/g, " ") : "Forside";
  };
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Besøgende" value={nf(stats.visitors)} note={change === null ? `Seneste ${days} dage` : <span className={`inline-flex items-center gap-1 ${change >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>{change >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{change >= 0 ? "+" : ""}{change}% mod før</span>} />
        <Tile label="Sidevisninger" value={nf(stats.views)} note={stats.visitors ? `${(stats.views / stats.visitors).toLocaleString("da-DK", { maximumFractionDigits: 1 })} pr. besøgende` : "–"} />
        <Tile label={contactLabel} value={nf(contacts)} note={stats.visitors ? `${pct(contacts, stats.visitors)}% af de besøgende` : "–"} />
        <Tile label="Fra Google m.fl." value={nf(stats.sources.search)} note={stats.visitors ? `${pct(stats.sources.search, stats.visitors)}% af de besøgende` : "–"} />
      </div>

      <DayChart days={stats.days} />

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="text-[14px] font-semibold">Hvor de kommer fra</h3>
          <ul className="mt-3 space-y-3">
            {SOURCES.map((s) => <Bar key={s.id} label={s.label} value={stats.sources[s.id]} total={stats.visitors} />)}
          </ul>
          {stats.referrers.length > 0 && (
            <p className="mt-3 text-[13px] text-muted-foreground">Mest fra: {stats.referrers.map((r) => `${r.host} (${r.visitors})`).join(", ")}</p>
          )}
        </div>
        <div>
          <h3 className="text-[14px] font-semibold">{contactLabel}</h3>
          <ul className="mt-3 space-y-2">
            {actions.map((a) => (
              <li key={a.id} className="flex items-center gap-3 text-[14px]">
                <a.icon className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">{a.label}</span>
                <span className="font-semibold tabular-nums">{nf(stats.actions[a.id])}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[14px] font-semibold">Mest sete sider</h3>
          {stats.pages.length ? (
            <ul className="mt-3 space-y-3">
              {stats.pages.map((p) => <Bar key={p.path} label={pageName(p.path)} value={p.views} total={stats.views} />)}
            </ul>
          ) : (
            <p className="mt-3 text-[14px] text-muted-foreground">Ingen besøg endnu.</p>
          )}
        </div>
        <div>
          <h3 className="text-[14px] font-semibold">Enheder</h3>
          <ul className="mt-3 space-y-2">
            {([["mobile", "Mobil", Smartphone], ["desktop", "Computer", Monitor], ["tablet", "Tablet", Tablet]] as const).map(([id, label, Icon]) => (
              <li key={id} className="flex items-center gap-3 text-[14px]">
                <Icon className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1">{label}</span>
                <span className="tabular-nums text-muted-foreground">{pct(stats.devices[id], stats.visitors)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p>
    </div>
  );
}

function Bar({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <li>
      <div className="flex justify-between gap-3 text-[14px]"><span className="truncate">{label}</span><span className="shrink-0 tabular-nums font-semibold">{nf(value)}</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${total ? Math.max(value ? 2 : 0, (value / total) * 100) : 0}%` }} /></div>
    </li>
  );
}

// Visitors per day: one bar a day, the number on hover (and in the table for screen readers).
function DayChart({ days }: { days: Stats["days"] }) {
  const max = Math.max(1, ...days.map((d) => d.visitors));
  const label = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("da-DK", { day: "numeric", month: "short" });
  return (
    <figure>
      <figcaption className="mb-2 flex items-baseline justify-between text-[13px]"><span className="font-semibold">Besøgende pr. dag</span><span className="text-muted-foreground">Højst {nf(max)}</span></figcaption>
      <div className="relative h-40 border-b border-border" aria-hidden="true">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
        <div className="flex h-full items-end gap-[2px]">
          {days.map((d) => (
            <div key={d.day} className="group relative flex h-full flex-1 items-end">
              <div className="w-full rounded-t-[4px] bg-primary/80 transition group-hover:bg-primary" style={{ height: `${(d.visitors / max) * 100}%`, minHeight: d.visitors ? 3 : 0 }} />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[11px] text-background group-hover:block">{label(d.day)}: {nf(d.visitors)} besøgende, {nf(d.views)} visninger</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-muted-foreground"><span>{label(days[0]!.day)}</span><span>{label(days.at(-1)!.day)}</span></div>
      <table className="sr-only">
        <caption>Besøgende pr. dag</caption>
        <tbody>{days.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.visitors}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
