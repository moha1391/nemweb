// Booking times. Businesses and their customers live in Danish time, the database keeps UTC;
// these helpers turn "Tuesday 09:30" into an instant (summer and winter time included) and
// work out which start times are free.
import type { OpeningHours } from "@/lib/site";

export const TZ = "Europe/Copenhagen";
// Start times are offered every quarter of an hour.
export const STEP_MINUTES = 15;

const parts = (at: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;

// Minutes Danish time is ahead of UTC at this instant (60 in winter, 120 in summer).
function offsetMinutes(at: Date): number {
  const p = parts(at);
  return (Date.UTC(+p["year"]!, +p["month"]! - 1, +p["day"]!, +p["hour"]!, +p["minute"]!, +p["second"]!) - Math.floor(at.getTime() / 1000) * 1000) / 60000;
}

// "2026-10-22" and 570 (09:30) in Danish time, as an instant.
export function localToUtc(day: string, minutes: number): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const naive = Date.UTC(y, m - 1, d, 0, minutes);
  let t = naive - offsetMinutes(new Date(naive)) * 60000;
  t = naive - offsetMinutes(new Date(t)) * 60000;
  return new Date(t);
}

// The Danish calendar day of an instant, as "YYYY-MM-DD".
export function localDay(at: Date): string {
  const p = parts(at);
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// 0 = Monday … 6 = Sunday, like WEEKDAYS and OpeningHours.
export function weekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export interface Busy {
  start: number;
  end: number;
}

// Start times (ms) on `day` where a booking of `durationMin` fits inside the opening hours,
// after `earliest`, and clear of every busy period plus the pause after each booking.
export function freeStarts(opts: { day: string; hours: OpeningHours; durationMin: number; busy: Busy[]; earliest: number; bufferMin: number; stepMin?: number }): number[] {
  const h = opts.hours[weekday(opts.day)];
  if (!h || h.closed) return [];
  const open = localToUtc(opts.day, toMinutes(h.open)).getTime();
  const close = localToUtc(opts.day, toMinutes(h.close)).getTime();
  const dur = opts.durationMin * 60000;
  const buffer = opts.bufferMin * 60000;
  const step = (opts.stepMin ?? STEP_MINUTES) * 60000;
  const out: number[] = [];
  for (let t = open; t + dur <= close; t += step) {
    if (t < opts.earliest) continue;
    const end = t + dur;
    if (opts.busy.some((b) => t < b.end + buffer && end + buffer > b.start)) continue;
    out.push(t);
  }
  return out;
}

// "tirsdag 22. oktober kl. 09:30" and friends, always in Danish time.
export const formatDate = (at: Date | number) => new Intl.DateTimeFormat("da-DK", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(at);
export const formatTime = (at: Date | number) => new Intl.DateTimeFormat("da-DK", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(at).replace(".", ":");
export const formatWhen = (at: Date | number) => `${formatDate(at)} kl. ${formatTime(at)}`;
export const formatPrice = (ore: number | null | undefined) => (ore == null ? "" : `${(ore / 100).toLocaleString("da-DK", { maximumFractionDigits: 2 })} kr.`);
export const formatDuration = (min: number) => (min < 60 ? `${min} min.` : min % 60 ? `${Math.floor(min / 60)} t. ${min % 60} min.` : `${min / 60} t.`);

// A calendar file for the booking, so the visitor can add it to their own calendar.
export function icsFile(b: { id: string; start: number; end: number; title: string; location?: string | undefined; description?: string | undefined }): string {
  const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NemWeb//Booking//DA",
    "BEGIN:VEVENT",
    `UID:${b.id}@nemweb.dk`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(b.start)}`,
    `DTEND:${stamp(b.end)}`,
    `SUMMARY:${esc(b.title)}`,
    ...(b.location ? [`LOCATION:${esc(b.location)}`] : []),
    ...(b.description ? [`DESCRIPTION:${esc(b.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
