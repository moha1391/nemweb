import { useEffect, useRef, useState } from "react";
import { CalendarOff, Check, ChevronDown, Download, ExternalLink, Loader2, Plus, Trash2, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { HoursEditor } from "@/components/hours-editor";
import { portalBookingConfig, portalSaveBookingConfig } from "@/functions/booking";
import { addDays, formatDuration, localDay, localToUtc } from "@/lib/booking-time";
import { DEFAULT_HOURS, type OpeningHours, type Site } from "@/lib/site";
import type { BookingConfig } from "@/server/booking";

type Status = "loading" | "saved" | "saving" | { error: string };

const DURATIONS = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const NOTICE = [[0, "Med det samme"], [60, "1 time før"], [120, "2 timer før"], [240, "4 timer før"], [1440, "Dagen før"], [2880, "2 dage før"]] as const;
const HORIZON = [[14, "2 uger"], [30, "1 måned"], [60, "2 måneder"], [90, "3 måneder"], [180, "6 måneder"]] as const;
const BUFFER = [[0, "Ingen"], [5, "5 min."], [10, "10 min."], [15, "15 min."], [30, "30 min."]] as const;
const CANCEL = [[0, "Indtil tiden starter"], [2, "2 timer før"], [12, "12 timer før"], [24, "24 timer før"], [48, "48 timer før"]] as const;

const newId = () => crypto.randomUUID();

/*
 * Booking set-up for one site: on/off, what can be booked (duration and price), who can be
 * booked (their services, hours and days off) and the rules. Saved on its own a moment after
 * each change, like the rest of the editor.
 */
export function BookingSetup({ site, onEnabled }: { site: Site; onEnabled: () => void }) {
  const [c, setC] = useState<BookingConfig | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [open, setOpen] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef<BookingConfig | null>(null);
  const siteHours = site.business.hours ?? DEFAULT_HOURS;
  const siteServices = (site.sections.find((s) => s.type === "services")?.items ?? []).map((it) => it.title.trim()).filter(Boolean);

  useEffect(() => {
    portalBookingConfig({ data: { siteId: site.id } })
      .then(({ config }) => {
        // A first set-up starts from the site's own services and one calendar named after the business.
        if (!config.services.length && !config.staff.length) {
          const services = siteServices.slice(0, 20).map((name) => ({ id: newId(), name, durationMinutes: 60, priceOre: null }));
          config = { ...config, services, staff: [{ id: newId(), name: site.business.name, hours: null, serviceIds: services.map((s) => s.id), timeOff: [] }] };
        }
        setC(config);
        setStatus("saved");
      })
      .catch(() => setStatus({ error: "Bookingopsætningen kunne ikke hentes. Genindlæs siden." }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.id]);
  // A change still waiting is saved when the panel closes.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        void save();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const save = async () => {
    const cfg = latest.current;
    if (!cfg) return;
    const res = await portalSaveBookingConfig({ data: { siteId: site.id, config: cfg } }).catch(() => ({ ok: false as const, error: "Ændringen kunne ikke gemmes. Prøv igen." }));
    if (latest.current === cfg) setStatus(res.ok ? "saved" : { error: res.error });
  };
  const change = (fn: (c: BookingConfig) => BookingConfig) => {
    setC((cur) => {
      if (!cur) return cur;
      const next = fn(cur);
      latest.current = next;
      return next;
    });
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void save();
    }, 700);
  };

  if (!c) return <p className="flex items-center gap-2 text-[14px] text-muted-foreground">{typeof status === "object" ? status.error : <><Loader2 className="h-4 w-4 animate-spin" /> Henter opsætningen…</>}</p>;

  const ready = c.services.length > 0 && c.staff.some((s) => s.serviceIds.length > 0);
  const live = site.status === "published";
  const setService = (id: string, patch: Partial<BookingConfig["services"][number]>) => change((x) => ({ ...x, services: x.services.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const setStaff = (id: string, patch: Partial<BookingConfig["staff"][number]>) => change((x) => ({ ...x, staff: x.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const missing = siteServices.filter((n) => !c.services.some((s) => s.name.toLowerCase() === n.toLowerCase()));

  return (
    <div className="space-y-8">
      {/* On or off for visitors. */}
      <div className={`rounded-2xl border p-5 ${c.enabled ? "border-primary/40 bg-primary/5" : "border-border"}`}>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-[16px] font-semibold">Online booking på siden</span>
            <span className="block text-[13px] text-muted-foreground">{c.enabled ? "Knapperne på siden fører til jeres bookingside." : "Når den er slået til, kan kunderne booke tid selv."}</span>
          </span>
          <Switch
            checked={c.enabled}
            disabled={!ready && !c.enabled}
            onCheckedChange={(on) => {
              change((x) => ({ ...x, enabled: on }));
              if (on) onEnabled();
            }}
            aria-label="Online booking på siden"
          />
        </label>
        {!ready && <p className="mt-3 text-[13px] text-muted-foreground">Tilføj mindst én ydelse og én medarbejder, der kan udføre den.</p>}
        {c.enabled && (
          <p className="mt-3 text-[13px]">
            {live ? <a href={`/book/${site.seo.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">Se bookingsiden <ExternalLink className="h-3.5 w-3.5" /></a> : "Bookingsiden åbner, når hjemmesiden er udgivet."}
          </p>
        )}
        <p className="mt-3 text-[12px]" aria-live="polite">{status === "saving" ? "Gemmer…" : status === "saved" ? <span className="inline-flex items-center gap-1 text-primary"><Check className="h-3.5 w-3.5" /> Gemt</span> : typeof status === "object" ? <span className="text-destructive">{status.error}</span> : null}</p>
      </div>

      {/* What can be booked. */}
      <section className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">Det kan bookes</h3>
          <p className="text-[13px] text-muted-foreground">Varighed bestemmer, hvor lang tid der blokeres i kalenderen.</p>
        </div>
        {c.services.map((s) => (
          <div key={s.id} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex gap-2">
              <Input value={s.name} onChange={(e) => setService(s.id, { name: e.target.value })} placeholder="Fx Herreklip" aria-label="Navn på ydelsen" />
              <Button variant="ghost" size="icon" aria-label={`Fjern ${s.name}`} onClick={() => change((x) => ({ ...x, services: x.services.filter((y) => y.id !== s.id), staff: x.staff.map((st) => ({ ...st, serviceIds: st.serviceIds.filter((id) => id !== s.id) })) }))}><X className="h-4 w-4" /></Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={s.durationMinutes} onChange={(e) => setService(s.id, { durationMinutes: Number(e.target.value) })} className="h-10 rounded-md border border-input bg-background px-2 text-[14px]" aria-label="Varighed">
                {[...new Set([...DURATIONS, s.durationMinutes])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
              </select>
              <div className="relative">
                <Input inputMode="decimal" value={s.priceOre == null ? "" : String(s.priceOre / 100)} onChange={(e) => { const v = e.target.value.replace(",", ".").trim(); setService(s.id, { priceOre: v === "" || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) }); }} placeholder="Pris" aria-label="Pris i kroner" className="pr-10" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-muted-foreground">kr.</span>
              </div>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => change((x) => ({ ...x, services: [...x.services, { id: newId(), name: "", durationMinutes: 60, priceOre: null }] }))}><Plus className="h-3.5 w-3.5" /> Tilføj ydelse</Button>
          {missing.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => change((x) => { const added = missing.map((name) => ({ id: newId(), name, durationMinutes: 60, priceOre: null })); return { ...x, services: [...x.services, ...added], staff: x.staff.map((st) => ({ ...st, serviceIds: [...st.serviceIds, ...added.map((a) => a.id)] })) }; })}>
              <Download className="h-3.5 w-3.5" /> Hent fra jeres ydelser ({missing.length})
            </Button>
          )}
        </div>
      </section>

      {/* Who can be booked. */}
      <section className="space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold">Medarbejdere</h3>
          <p className="text-[13px] text-muted-foreground">Hver har sin egen kalender. Er I flere, kan kunden vælge, hvem de vil booke hos.</p>
        </div>
        {c.staff.map((st) => {
          const expanded = open === st.id;
          return (
            <div key={st.id} className="rounded-xl border border-border">
              <button type="button" onClick={() => setOpen(expanded ? null : st.id)} className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={expanded}>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{st.name || "Uden navn"}</span>
                  <span className="block truncate text-[12px] text-muted-foreground">{st.serviceIds.length} {st.serviceIds.length === 1 ? "ydelse" : "ydelser"} · {st.hours ? "egne tider" : "åbningstider"}{st.timeOff.length ? ` · ${st.timeOff.length} fri` : ""}</span>
                </span>
                <ChevronDown className={`h-4 w-4 transition ${expanded ? "rotate-180" : ""}`} />
              </button>
              {expanded && (
                <div className="space-y-5 border-t border-border p-3">
                  <Input value={st.name} onChange={(e) => setStaff(st.id, { name: e.target.value })} placeholder="Navn" aria-label="Navn" />
                  <div className="space-y-1.5">
                    <div className="text-[13px] font-medium">Kan bookes til</div>
                    {c.services.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-[14px]">
                        <input type="checkbox" checked={st.serviceIds.includes(s.id)} onChange={(e) => setStaff(st.id, { serviceIds: e.target.checked ? [...st.serviceIds, s.id] : st.serviceIds.filter((id) => id !== s.id) })} />
                        {s.name || "Uden navn"}
                      </label>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <div className="text-[13px] font-medium">Arbejdstider</div>
                    <label className="flex items-center justify-between gap-3 text-[14px]">
                      Samme som åbningstiderne
                      <Switch checked={!st.hours} onCheckedChange={(same) => setStaff(st.id, { hours: same ? null : (structuredClone(siteHours) as OpeningHours) })} />
                    </label>
                    {st.hours && <HoursEditor value={st.hours as OpeningHours} onChange={(h) => setStaff(st.id, { hours: h })} />}
                  </div>
                  <TimeOff value={st.timeOff} onChange={(timeOff) => setStaff(st.id, { timeOff })} />
                  {c.staff.length > 1 && (
                    <Button variant="ghost" size="sm" className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => change((x) => ({ ...x, staff: x.staff.filter((y) => y.id !== st.id) }))}><Trash2 className="h-3.5 w-3.5" /> Fjern {st.name || "medarbejderen"}</Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <Button size="sm" variant="outline" onClick={() => { const id = newId(); change((x) => ({ ...x, staff: [...x.staff, { id, name: "", hours: null, serviceIds: x.services.map((s) => s.id), timeOff: [] }] })); setOpen(id); }}><Plus className="h-3.5 w-3.5" /> Tilføj medarbejder</Button>
      </section>

      {/* The rules. */}
      <section className="space-y-3">
        <h3 className="text-[15px] font-semibold">Regler</h3>
        <Rule label="Tidligst booking" value={c.noticeMinutes} options={NOTICE} onChange={(v) => change((x) => ({ ...x, noticeMinutes: v }))} />
        <Rule label="Hvor langt frem" value={c.horizonDays} options={HORIZON} onChange={(v) => change((x) => ({ ...x, horizonDays: v }))} />
        <Rule label="Pause efter hver booking" value={c.bufferMinutes} options={BUFFER} onChange={(v) => change((x) => ({ ...x, bufferMinutes: v }))} />
        <Rule label="Afbestilling online" value={c.cancelHours} options={CANCEL} onChange={(v) => change((x) => ({ ...x, cancelHours: v }))} />
      </section>
    </div>
  );
}

function Rule({ label, value, options, onChange }: { label: string; value: number; options: readonly (readonly [number, string])[]; onChange: (v: number) => void }) {
  const list = options.some(([v]) => v === value) ? options : [...options, [value, String(value)] as const];
  return (
    <label className="flex items-center justify-between gap-3 text-[14px]">
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-9 rounded-md border border-input bg-background px-2 text-[14px]">
        {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

// Days off, as whole days in Danish time ("1.–14. juli").
function TimeOff({ value, onChange }: { value: BookingConfig["staff"][number]["timeOff"]; onChange: (v: BookingConfig["staff"][number]["timeOff"]) => void }) {
  const today = localDay(new Date());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const fmt = (iso: string, end = false) => {
    const d = localDay(new Date(new Date(iso).getTime() - (end ? 1 : 0)));
    return new Date(`${d}T12:00:00Z`).toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" });
  };
  return (
    <div className="space-y-2">
      <div className="text-[13px] font-medium">Fri og ferie</div>
      {value.map((o, i) => (
        <div key={i} className="flex items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-[13px]">
          <CalendarOff className="h-4 w-4 text-muted-foreground" />
          <span className="flex-1">{fmt(o.start) === fmt(o.end, true) ? fmt(o.start) : `${fmt(o.start)} – ${fmt(o.end, true)}`}</span>
          <button type="button" aria-label="Fjern" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded p-1 hover:bg-background"><X className="h-3.5 w-3.5" /></button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <input type="date" value={from} min={today} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} className="h-9 rounded-md border border-input bg-background px-2" aria-label="Fri fra" />
        –
        <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2" aria-label="Fri til og med" />
        <Button size="sm" variant="outline" disabled={!from || !to} onClick={() => onChange([...value, { start: localToUtc(from, 0).toISOString(), end: localToUtc(addDays(to, 1), 0).toISOString() }])}>Tilføj</Button>
      </div>
    </div>
  );
}
