import { createContext, Suspense, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, Loader2, MapPin, User } from "lucide-react";
import { siteThemeVars } from "@/components/site-renderer";
import { googleFontsHref } from "@/lib/design/fonts";
import { addDays, formatDate, formatDuration, formatPrice, formatTime, formatWhen, icsFile, localDay, weekday } from "@/lib/booking-time";
import { isEmail, isPhone } from "@/lib/site";
import type { BookResult, bookingInfo } from "@/server/booking";

/*
 * The booking flow in the site's own look: pick a service (and a person), a day and a time,
 * fill in name and e-mail, and the time is yours. Used on the public booking page and in the
 * owner's test version, which only differ in where the times come from and where they go.
 */
export type BookingInfo = NonNullable<Awaited<ReturnType<typeof bookingInfo>>>;
export interface BookingApi {
  times: (serviceId: string, staffId: string | null, day: string) => Promise<number[] | null>;
  book: (input: { serviceId: string; staffId: string | null; start: number; name: string; email: string; phone: string; note: string; website: string }) => Promise<BookResult>;
  // The site's front page.
  home: string;
}
const Api = createContext<BookingApi | null>(null);
const useApi = () => useContext(Api)!;

export function BookingFlow({ info, api, banner }: { info: BookingInfo; api: BookingApi; banner?: ReactNode }) {
  return (
    <Api.Provider value={api}>
      {banner}
      <BookingPage info={info} />
    </Api.Provider>
  );
}

type Info = BookingInfo;
type Done = Extract<BookResult, { ok: true }>["booking"];

const DAYS_SHOWN = 7;
const SHORT = ["man", "tir", "ons", "tor", "fre", "lør", "søn"];

function BookingPage({ info }: { info: Info }) {
  const api = useApi();
  const t = info.site.theme;
  const [serviceId, setServiceId] = useState<string | null>(info.services.length === 1 ? info.services[0]!.id : null);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  // Someone else took the chosen time while the form was being filled in.
  const [notice, setNotice] = useState<string | null>(null);
  const service = info.services.find((s) => s.id === serviceId);
  const staffFor = info.staff.filter((s) => serviceId && s.serviceIds.includes(serviceId));
  const step = done ? 3 : slot ? 2 : service ? 1 : 0;

  return (
    <div style={siteThemeVars(t)} className="site-root min-h-screen">
      <Suspense fallback={null}>
        <link rel="stylesheet" href={googleFontsHref(t.font)} precedence="default" />
      </Suspense>
      <header className="border-b" style={{ borderColor: "color-mix(in srgb, var(--s-fg) 10%, transparent)" }}>
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <a href={api.home} className="flex items-center gap-2 text-sm opacity-70 hover:opacity-100"><ArrowLeft className="h-4 w-4" /> Til forsiden</a>
          {info.site.logo ? <img src={info.site.logo} alt={info.site.name} className="h-9 w-auto max-w-[160px] object-contain" /> : <span className="s-head text-lg">{info.site.name}</span>}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-8">
        <h1 className="s-head text-3xl sm:text-4xl">{done ? "Din tid er booket" : `Book tid hos ${info.site.name}`}</h1>
        {!done && (
          <ol className="mt-5 flex gap-2 text-[13px]" aria-label="Trin">
            {["Ydelse", "Tidspunkt", "Dine oplysninger"].map((l, i) => (
              <li key={l} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
                <span className="grid h-6 w-6 place-items-center rounded-full text-[12px] font-semibold" style={i <= step ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : { border: "1px solid color-mix(in srgb, var(--s-fg) 25%, transparent)" }}>{i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
                <span className={i === step ? "font-semibold" : "opacity-60"}>{l}</span>
                {i < 2 && <span className="mx-1 opacity-30">—</span>}
              </li>
            ))}
          </ol>
        )}

        {done ? (
          <Confirmation info={info} done={done} />
        ) : !service ? (
          <Services info={info} onPick={(id) => { setServiceId(id); setStaffId(null); setSlot(null); }} />
        ) : slot === null ? (
          <>
            <Chosen onChange={info.services.length > 1 ? () => setServiceId(null) : undefined}>
              <b>{service.name}</b> · {formatDuration(service.durationMinutes)}{service.priceOre != null && ` · ${formatPrice(service.priceOre)}`}
            </Chosen>
            {staffFor.length > 1 && (
              <div className="mt-6">
                <h2 className="text-[15px] font-semibold">Hvem vil du booke hos?</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Pill on={staffId === null} onClick={() => setStaffId(null)}>Første ledige</Pill>
                  {staffFor.map((s) => <Pill key={s.id} on={staffId === s.id} onClick={() => setStaffId(s.id)}>{s.name}</Pill>)}
                </div>
              </div>
            )}
            {notice && <p className="mt-6 px-4 py-3 text-[14px]" role="alert" style={{ ...card, color: "#b42318" }}>{notice}</p>}
            <Times info={info} serviceId={service.id} staffId={staffId} onPick={(x) => { setNotice(null); setSlot(x); }} />
          </>
        ) : (
          <>
            <Chosen onChange={() => setSlot(null)}>
              <b>{service.name}</b> · {formatWhen(slot)}
              {staffId && ` hos ${info.staff.find((s) => s.id === staffId)?.name}`}
            </Chosen>
            <Details info={info} serviceId={service.id} staffId={staffId} start={slot} onDone={setDone} onTaken={() => { setSlot(null); setNotice("Tiden er lige blevet taget af en anden. Vælg en anden tid."); }} />
          </>
        )}
      </main>
    </div>
  );
}

const card: CSSProperties = { background: "var(--s-surface)", color: "var(--s-on-surface)", borderRadius: "min(var(--s-radius), 18px)" };
const line = "color-mix(in srgb, var(--s-fg) 14%, transparent)";

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="rounded-full px-4 py-2 text-[14px] font-medium transition" style={on ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : { border: `1px solid ${line}` }}>
      {children}
    </button>
  );
}

function Chosen({ children, onChange }: { children: ReactNode; onChange?: (() => void) | undefined }) {
  return (
    <div className="mt-8 flex items-center justify-between gap-3 px-5 py-4 text-[15px]" style={card}>
      <span>{children}</span>
      {onChange && <button type="button" onClick={onChange} className="shrink-0 text-[14px] font-semibold underline">Skift</button>}
    </div>
  );
}

function Services({ info, onPick }: { info: Info; onPick: (id: string) => void }) {
  return (
    <div className="mt-8 space-y-3">
      <h2 className="text-[15px] font-semibold">Hvad vil du booke?</h2>
      {info.services.map((s) => (
        <button key={s.id} type="button" onClick={() => onPick(s.id)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:brightness-95" style={card}>
          <span>
            <span className="block text-[17px] font-semibold">{s.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[14px] opacity-70"><Clock className="h-3.5 w-3.5" />{formatDuration(s.durationMinutes)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-3 text-[15px] font-semibold">{formatPrice(s.priceOre)}<ChevronRight className="h-5 w-5 opacity-50" /></span>
        </button>
      ))}
    </div>
  );
}

function Times({ info, serviceId, staffId, onPick }: { info: Info; serviceId: string; staffId: string | null; onPick: (t: number) => void }) {
  const api = useApi();
  const today = localDay(new Date());
  const last = addDays(today, info.horizonDays);
  const [from, setFrom] = useState(today);
  const [day, setDay] = useState(today);
  const [times, setTimes] = useState<number[] | null>(null);
  const [looking, setLooking] = useState(false);
  const days = useMemo(() => Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(from, i)).filter((d) => d <= last), [from, last]);

  useEffect(() => {
    let live = true;
    setTimes(null);
    api
      .times(serviceId, staffId, day)
      .then((r) => live && setTimes(r ?? []))
      .catch(() => live && setTimes([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.slug, serviceId, staffId, day]);

  // "Næste ledige dag": looks ahead one day at a time, up to a month.
  const findNext = async () => {
    setLooking(true);
    for (let d = addDays(day, 1), i = 0; d <= last && i < 31; d = addDays(d, 1), i++) {
      const r = await api.times(serviceId, staffId, d).catch(() => null);
      if (r?.length) {
        setFrom(weekStart(d) < today ? today : weekStart(d));
        setDay(d);
        break;
      }
    }
    setLooking(false);
  };

  const morning = (times ?? []).filter((t) => Number(formatTime(t).slice(0, 2)) < 12);
  const afternoon = (times ?? []).filter((t) => Number(formatTime(t).slice(0, 2)) >= 12);
  return (
    <div className="mt-8">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Vælg dag og tid</h2>
        <div className="flex gap-1">
          <button type="button" disabled={from <= today} onClick={() => { const f = addDays(from, -DAYS_SHOWN); setFrom(f < today ? today : f); }} aria-label="Tidligere dage" className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-30" style={{ border: `1px solid ${line}` }}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" disabled={addDays(from, DAYS_SHOWN) > last} onClick={() => setFrom(addDays(from, DAYS_SHOWN))} aria-label="Senere dage" className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-30" style={{ border: `1px solid ${line}` }}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const on = d === day;
          return (
            <button key={d} type="button" onClick={() => setDay(d)} aria-pressed={on} aria-label={formatDate(new Date(`${d}T12:00:00Z`))} className="flex flex-col items-center rounded-xl py-2.5 text-[13px] transition" style={on ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : { border: `1px solid ${line}` }}>
              <span className="opacity-75">{SHORT[weekday(d)]}</span>
              <span className="text-[17px] font-semibold">{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-[14px] font-medium first-letter:uppercase">{formatDate(new Date(`${day}T12:00:00Z`))}</p>
      <div className="mt-3 min-h-[8rem]">
        {times === null ? (
          <p className="flex items-center gap-2 text-[14px] opacity-70"><Loader2 className="h-4 w-4 animate-spin" /> Finder ledige tider…</p>
        ) : times.length ? (
          <div className="space-y-4">
            {[["Formiddag", morning], ["Eftermiddag", afternoon]].map(([label, list]) =>
              (list as number[]).length ? (
                <div key={label as string}>
                  <div className="mb-2 text-[13px] opacity-60">{label as string}</div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {(list as number[]).map((x) => (
                      <button key={x} type="button" onClick={() => onPick(x)} className="rounded-xl py-2.5 text-[15px] font-semibold transition hover:brightness-95" style={{ border: `1px solid ${line}` }}>{formatTime(x)}</button>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
          </div>
        ) : (
          <div className="space-y-3 text-[14px]">
            <p className="opacity-70">Ingen ledige tider denne dag.</p>
            <button type="button" onClick={() => void findNext()} disabled={looking} className="inline-flex items-center gap-2 px-5 py-2.5 font-semibold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)", borderRadius: "var(--s-btn-radius)" }}>
              {looking && <Loader2 className="h-4 w-4 animate-spin" />} Find næste ledige dag
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const weekStart = (d: string) => addDays(d, -weekday(d));

function Details({ info, serviceId, staffId, start, onDone, onTaken }: { info: Info; serviceId: string; staffId: string | null; start: number; onDone: (d: Done) => void; onTaken: () => void }) {
  const api = useApi();
  const [f, setF] = useState({ name: "", email: "", phone: "", note: "", website: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!f.name.trim()) return setError("Skriv dit navn.");
    if (!isEmail(f.email)) return setError("Skriv en gyldig e-mail, så vi kan sende dig en bekræftelse.");
    if (f.phone.trim() && !isPhone(f.phone)) return setError("Telefonnummeret skal have mindst 8 cifre.");
    setBusy(true);
    const res = await api.book({ serviceId, staffId, start, ...f }).catch(() => ({ ok: false as const, error: "Bookingen kunne ikke gennemføres. Prøv igen.", taken: false }));
    setBusy(false);
    if (res.ok) return onDone(res.booking);
    if ("taken" in res && res.taken) {
      onTaken();
      return;
    }
    setError(res.error);
  };
  const field = "w-full px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-[var(--s-primary)]";
  const fieldStyle: CSSProperties = { border: `1px solid ${line}`, background: "var(--s-bg)", color: "var(--s-fg)", borderRadius: "min(var(--s-radius), 12px)" };
  return (
    <form onSubmit={submit} className="mt-8 space-y-3" noValidate>
      <h2 className="text-[15px] font-semibold">Dine oplysninger</h2>
      <input value={f.name} onChange={set("name")} placeholder="Navn" aria-label="Navn" autoComplete="name" className={field} style={fieldStyle} />
      <input value={f.email} onChange={set("email")} placeholder="E-mail" aria-label="E-mail" type="email" autoComplete="email" className={field} style={fieldStyle} />
      <input value={f.phone} onChange={set("phone")} placeholder="Telefon (valgfrit)" aria-label="Telefon" type="tel" autoComplete="tel" className={field} style={fieldStyle} />
      <textarea value={f.note} onChange={set("note")} placeholder="Besked (valgfrit)" aria-label="Besked" rows={3} className={field} style={fieldStyle} />
      <input value={f.website} onChange={set("website")} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
      {error && <p className="text-[14px]" role="alert" style={{ color: "#b42318" }}>{error}</p>}
      <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 py-3.5 text-[16px] font-semibold transition hover:brightness-110 disabled:opacity-60" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)", borderRadius: "var(--s-btn-radius)" }}>
        {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Booker…</> : "Bekræft booking"}
      </button>
      <p className="text-center text-[13px] opacity-60">Du får en bekræftelse på mail. {info.cancelHours ? `Du kan afbestille op til ${info.cancelHours} timer før.` : "Du kan afbestille via linket i mailen."}</p>
    </form>
  );
}

function Confirmation({ info, done }: { info: Info; done: Done }) {
  const api = useApi();
  const download = () => {
    const blob = new Blob([icsFile({ id: done.id, start: done.start, end: done.end, title: `${done.service} – ${done.site}`, location: done.address ?? undefined })], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "booking.ics";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="mt-8 space-y-6">
      <div className="space-y-4 p-6" style={card}>
        <span className="grid h-12 w-12 place-items-center rounded-full" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><Check className="h-6 w-6" /></span>
        <div>
          <p className="text-[20px] font-semibold">{done.service}</p>
          <p className="mt-1 text-[16px] first-letter:uppercase">{formatWhen(done.start)}</p>
        </div>
        <ul className="space-y-1.5 text-[15px] opacity-80">
          {info.staff.length > 1 && <li className="flex items-center gap-2"><User className="h-4 w-4" /> Hos {done.staff}</li>}
          {done.address && <li className="flex items-center gap-2"><MapPin className="h-4 w-4" /> {done.address}</li>}
          {done.price && <li className="flex items-center gap-2"><Clock className="h-4 w-4" /> {done.price}</li>}
        </ul>
      </div>
      <p className="text-[15px]">Vi har sendt en bekræftelse til din e-mail med et link, hvis du skal afbestille.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={download} className="inline-flex items-center gap-2 px-5 py-3 font-semibold" style={{ border: `1px solid ${line}`, borderRadius: "var(--s-btn-radius)" }}><CalendarPlus className="h-4 w-4" /> Tilføj til kalender</button>
        <a href={api.home} className="inline-flex items-center gap-2 px-5 py-3 font-semibold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)", borderRadius: "var(--s-btn-radius)" }}>Til forsiden</a>
      </div>
    </div>
  );
}
