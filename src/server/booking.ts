// The sites' own booking. A booking is final when it is made: the time is checked again
// under a lock, so two visitors can never get the same person at the same time.
import { and, asc, count, eq, gt, gte, inArray, isNull, lt, lte, ne, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import { newToken, sha256 } from "./auth/crypto";
import { anonymizeIp } from "./consent";
import { layout, portalUrl, publicBaseUrl, sendEmail } from "./email";
import { withLock } from "./lock";
import { customerModules, getOwnedSite, hasPlan, rowToSite } from "./sites";
import { DEFAULT_HOURS, isEmail, isPhone, type OpeningHours } from "@/lib/site";
import { addDays, freeStarts, formatDuration, formatPrice, formatWhen, localDay, localToUtc, type Busy } from "@/lib/booking-time";
import { forgetSites } from "./site-cache";

/* ---------- Setup ---------- */

const uuid = z.string().uuid();
const hhmm = z.string().regex(/^\d{2}:\d{2}$/);
const hoursSchema = z.array(z.object({ closed: z.boolean(), open: hhmm, close: hhmm })).length(7);

export const bookingConfigSchema = z.object({
  enabled: z.boolean(),
  noticeMinutes: z.number().int().min(0).max(14 * 24 * 60),
  horizonDays: z.number().int().min(1).max(365),
  bufferMinutes: z.number().int().min(0).max(240),
  cancelHours: z.number().int().min(0).max(14 * 24),
  services: z
    .array(z.object({ id: uuid, name: z.string().trim().min(1, "Hver ydelse skal have et navn.").max(80), durationMinutes: z.number().int().min(5).max(600), priceOre: z.number().int().min(0).max(100_000_000).nullable() }))
    .max(50),
  staff: z
    .array(
      z.object({
        id: uuid,
        name: z.string().trim().min(1, "Hver medarbejder skal have et navn.").max(60),
        hours: hoursSchema.nullable(),
        serviceIds: z.array(uuid).max(50),
        timeOff: z.array(z.object({ start: z.string().datetime(), end: z.string().datetime(), note: z.string().max(80).optional() })).max(100),
      }),
    )
    .max(20),
});
export type BookingConfig = z.infer<typeof bookingConfigSchema>;

export const DEFAULT_RULES = { enabled: false, noticeMinutes: 120, horizonDays: 60, bufferMinutes: 0, cancelHours: 24 };

export async function getBookingConfig(siteId: string): Promise<BookingConfig> {
  const db = await getDb();
  const [settings, services, staff] = await Promise.all([
    db.select().from(schema.bookingSettings).where(eq(schema.bookingSettings.siteId, siteId)),
    db.select().from(schema.bookingServices).where(and(eq(schema.bookingServices.siteId, siteId), eq(schema.bookingServices.active, true))).orderBy(asc(schema.bookingServices.sortOrder)),
    db.select().from(schema.bookingStaff).where(and(eq(schema.bookingStaff.siteId, siteId), eq(schema.bookingStaff.active, true))).orderBy(asc(schema.bookingStaff.sortOrder)),
  ]);
  const off = staff.length
    ? await db.select().from(schema.bookingTimeOff).where(and(inArray(schema.bookingTimeOff.staffId, staff.map((s) => s.id)), gt(schema.bookingTimeOff.endsAt, new Date()))).orderBy(asc(schema.bookingTimeOff.startsAt))
    : [];
  const s = settings[0];
  return {
    enabled: s?.enabled ?? DEFAULT_RULES.enabled,
    noticeMinutes: s?.noticeMinutes ?? DEFAULT_RULES.noticeMinutes,
    horizonDays: s?.horizonDays ?? DEFAULT_RULES.horizonDays,
    bufferMinutes: s?.bufferMinutes ?? DEFAULT_RULES.bufferMinutes,
    cancelHours: s?.cancelHours ?? DEFAULT_RULES.cancelHours,
    services: services.map((x) => ({ id: x.id, name: x.name, durationMinutes: x.durationMinutes, priceOre: x.priceOre })),
    staff: staff.map((x) => ({
      id: x.id,
      name: x.name,
      hours: (x.hours as OpeningHours | null) ?? null,
      serviceIds: (x.serviceIds as string[]).filter((id) => services.some((sv) => sv.id === id)),
      timeOff: off.filter((o) => o.staffId === x.id).map((o) => ({ start: o.startsAt.toISOString(), end: o.endsAt.toISOString(), ...(o.note ? { note: o.note } : {}) })),
    })),
  };
}

// Saves the whole setup. Services and people that disappear are hidden, not deleted,
// because past bookings point at them.
export async function saveBookingConfig(siteId: string, c: BookingConfig): Promise<{ ok: true } | { ok: false; error: string }> {
  forgetSites();
  const db = await getDb();
  const ids = { services: c.services.map((x) => x.id), staff: c.staff.map((x) => x.id) };
  // Ids come from the browser: they may only be new, or this site's own.
  const foreign = async (table: typeof schema.bookingServices | typeof schema.bookingStaff, list: string[]) =>
    list.length ? (await db.select({ n: count() }).from(table).where(and(inArray(table.id, list), ne(table.siteId, siteId))))[0]?.n ?? 0 : 0;
  if ((await foreign(schema.bookingServices, ids.services)) || (await foreign(schema.bookingStaff, ids.staff))) return { ok: false, error: "Opsætningen kunne ikke gemmes. Genindlæs siden og prøv igen." };
  for (const st of c.staff) for (const o of st.timeOff) if (new Date(o.end) <= new Date(o.start)) return { ok: false, error: `Fridagen for ${st.name} slutter, før den starter.` };

  await db.transaction(async (tx) => {
    const rules = { enabled: c.enabled, noticeMinutes: c.noticeMinutes, horizonDays: c.horizonDays, bufferMinutes: c.bufferMinutes, cancelHours: c.cancelHours, updatedAt: new Date() };
    await tx.insert(schema.bookingSettings).values({ siteId, ...rules }).onConflictDoUpdate({ target: schema.bookingSettings.siteId, set: rules });
    for (const [i, sv] of c.services.entries()) {
      const row = { name: sv.name, durationMinutes: sv.durationMinutes, priceOre: sv.priceOre, sortOrder: i, active: true };
      await tx.insert(schema.bookingServices).values({ id: sv.id, siteId, ...row }).onConflictDoUpdate({ target: schema.bookingServices.id, set: row });
    }
    await tx
      .update(schema.bookingServices)
      .set({ active: false })
      .where(and(eq(schema.bookingServices.siteId, siteId), ids.services.length ? notInArray(schema.bookingServices.id, ids.services) : undefined));
    for (const [i, st] of c.staff.entries()) {
      const row = { name: st.name, hours: st.hours, serviceIds: st.serviceIds.filter((id) => ids.services.includes(id)), sortOrder: i, active: true };
      await tx.insert(schema.bookingStaff).values({ id: st.id, siteId, ...row }).onConflictDoUpdate({ target: schema.bookingStaff.id, set: row });
      await tx.delete(schema.bookingTimeOff).where(eq(schema.bookingTimeOff.staffId, st.id));
      if (st.timeOff.length) await tx.insert(schema.bookingTimeOff).values(st.timeOff.map((o) => ({ staffId: st.id, startsAt: new Date(o.start), endsAt: new Date(o.end), note: o.note ?? null })));
    }
    await tx
      .update(schema.bookingStaff)
      .set({ active: false })
      .where(and(eq(schema.bookingStaff.siteId, siteId), ids.staff.length ? notInArray(schema.bookingStaff.id, ids.staff) : undefined));
  });
  return { ok: true };
}

/* ---------- The public side ---------- */

type SiteRow = typeof schema.sites.$inferSelect;

type Found = { row: SiteRow; config: BookingConfig; test: boolean };

// A site whose owner's plan has booking, with booking switched on and something to book.
async function bookingFor(row: SiteRow | undefined | null, test: boolean): Promise<Found | null> {
  if (!row?.userId) return null;
  if (!(await customerModules(row.userId)).includes("booking")) return null;
  const config = await getBookingConfig(row.id);
  return config.enabled && config.services.length && config.staff.length ? { row, config, test } : null;
}

// For visitors: published sites only.
async function bookableSite(slug: string): Promise<Found | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.sites).where(and(eq(schema.sites.slug, slug), eq(schema.sites.status, "published")));
  return bookingFor(row, false);
}

// The owner's test version: their own site, published or not, if they are a paying customer.
export async function testBookingSite(userId: string, siteId: string): Promise<Found | null> {
  if (!(await hasPlan(userId))) return null;
  return bookingFor(await getOwnedSite(userId, siteId), true);
}

// Whether visitors to this published site can book (the site's buttons then go to the booking page).
export async function bookingOpen(slug: string): Promise<boolean> {
  return !!(await bookableSite(slug));
}

export async function bookingEnabledFor(siteId: string, userId: string | null): Promise<boolean> {
  if (!userId || !(await customerModules(userId)).includes("booking")) return false;
  const c = await getBookingConfig(siteId);
  return c.enabled && c.services.length > 0 && c.staff.length > 0;
}

export async function publicBookingInfo(slug: string) {
  return bookingInfo(await bookableSite(slug));
}

export async function bookingInfo(found: Found | null) {
  if (!found) return null;
  const { row, config } = found;
  const site = rowToSite(row);
  const staff = config.staff.filter((st) => st.serviceIds.length);
  return {
    slug: row.slug,
    site: { name: site.business.name, logo: site.business.logo ?? null, phone: site.business.phone, address: site.business.address ?? null, theme: site.theme },
    services: config.services.filter((sv) => staff.some((st) => st.serviceIds.includes(sv.id))),
    staff: staff.map((st) => ({ id: st.id, name: st.name, serviceIds: st.serviceIds })),
    horizonDays: config.horizonDays,
    cancelHours: config.cancelHours,
  };
}

// Everyone's busy periods for the day (with a margin, as bookings may cross midnight).
async function busyFor(staffIds: string[], day: string): Promise<Map<string, Busy[]>> {
  const db = await getDb();
  const from = localToUtc(addDays(day, -1), 0);
  const to = localToUtc(addDays(day, 2), 0);
  const [booked, off] = await Promise.all([
    db
      .select({ staffId: schema.bookings.staffId, start: schema.bookings.startsAt, end: schema.bookings.endsAt })
      .from(schema.bookings)
      // Test bookings never take a time, neither for visitors nor in the test itself.
      .where(and(inArray(schema.bookings.staffId, staffIds), eq(schema.bookings.status, "confirmed"), eq(schema.bookings.isTest, false), lt(schema.bookings.startsAt, to), gt(schema.bookings.endsAt, from))),
    db
      .select({ staffId: schema.bookingTimeOff.staffId, start: schema.bookingTimeOff.startsAt, end: schema.bookingTimeOff.endsAt })
      .from(schema.bookingTimeOff)
      .where(and(inArray(schema.bookingTimeOff.staffId, staffIds), lt(schema.bookingTimeOff.startsAt, to), gt(schema.bookingTimeOff.endsAt, from))),
  ]);
  const map = new Map<string, Busy[]>(staffIds.map((id) => [id, []]));
  for (const b of [...booked, ...off]) map.get(b.staffId)?.push({ start: b.start.getTime(), end: b.end.getTime() });
  return map;
}

// Free start times on a day: for each time, who is free. `staffId` null means anyone.
async function freeTimes(row: SiteRow, config: BookingConfig, serviceId: string, staffId: string | null, day: string, now = Date.now()): Promise<{ start: number; staffIds: string[] }[]> {
  const service = config.services.find((s) => s.id === serviceId);
  if (!service) return [];
  const today = localDay(new Date(now));
  if (day < today || day > addDays(today, config.horizonDays)) return [];
  const people = config.staff.filter((st) => st.serviceIds.includes(serviceId) && (!staffId || st.id === staffId));
  if (!people.length) return [];
  const siteHours = rowToSite(row).business.hours ?? DEFAULT_HOURS;
  const busy = await busyFor(people.map((p) => p.id), day);
  const byTime = new Map<number, string[]>();
  for (const p of people) {
    const starts = freeStarts({ day, hours: p.hours ?? siteHours, durationMin: service.durationMinutes, busy: busy.get(p.id) ?? [], earliest: now + config.noticeMinutes * 60000, bufferMin: config.bufferMinutes });
    for (const t of starts) byTime.set(t, [...(byTime.get(t) ?? []), p.id]);
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([start, staffIds]) => ({ start, staffIds }));
}

export async function publicAvailability(slug: string, serviceId: string, staffId: string | null, day: string, now = Date.now()) {
  return availability(await bookableSite(slug), serviceId, staffId, day, now);
}

export async function availability(found: Found | null, serviceId: string, staffId: string | null, day: string, now = Date.now()) {
  if (!found) return null;
  return (await freeTimes(found.row, found.config, serviceId, staffId, day, now)).map((t) => t.start);
}

export const BOOKINGS_PER_IP_PER_HOUR = 5;

export interface BookingInput {
  slug: string;
  serviceId: string;
  staffId: string | null;
  start: number;
  name: string;
  email: string;
  phone: string;
  note: string;
  website: string;
}

export type BookResult =
  | { ok: true; booking: { id: string; start: number; end: number; service: string; staff: string; price: string; site: string; address: string | null; cancelUntil: number }; cancelToken: string }
  | { ok: false; error: string; taken?: boolean };

// `test`: made in the owner's test version (see testBookingSite) instead of on the published site.
export async function makeBooking(input: BookingInput, ip: string | null, now = Date.now(), test?: { userId: string; siteId: string }): Promise<BookResult> {
  if (input.website) return { ok: false, error: "Bookingen kunne ikke gennemføres." };
  if (!input.name.trim()) return { ok: false, error: "Skriv dit navn." };
  if (!isEmail(input.email)) return { ok: false, error: "Skriv en gyldig e-mail, så vi kan sende dig en bekræftelse." };
  if (input.phone.trim() && !isPhone(input.phone)) return { ok: false, error: "Telefonnummeret skal have mindst 8 cifre." };
  const found = test ? await testBookingSite(test.userId, test.siteId) : await bookableSite(input.slug);
  if (!found) return { ok: false, error: test ? "Slå online booking til i editoren for at teste den." : "Der kan ikke bookes online hos denne virksomhed lige nu." };
  const { row, config } = found;
  const db = await getDb();
  const ipHash = ip ? await sha256(`booking|${anonymizeIp(ip)}`) : null;
  if (ipHash) {
    const [recent] = await db.select({ n: count() }).from(schema.bookings).where(and(eq(schema.bookings.ipHash, ipHash), gt(schema.bookings.createdAt, new Date(now - 3600_000))));
    if ((recent?.n ?? 0) >= BOOKINGS_PER_IP_PER_HOUR) return { ok: false, error: "Der er booket mange tider herfra. Prøv igen om lidt, eller ring til os." };
  }
  const service = config.services.find((s) => s.id === input.serviceId);
  if (!service) return { ok: false, error: "Ydelsen findes ikke længere. Vælg en anden." };
  const day = localDay(new Date(input.start));

  // One booking at a time per site: the time is checked and taken in one go.
  const made = await withLock(`booking:${row.id}`, async () => {
    const free = (await freeTimes(row, config, service.id, input.staffId, day, now)).find((t) => t.start === input.start);
    if (!free) return null;
    // "Første ledige": the free person with the fewest bookings that day, so work is shared.
    let staffId = free.staffIds[0]!;
    if (!input.staffId && free.staffIds.length > 1) {
      const counts = await db
        .select({ staffId: schema.bookings.staffId, n: count() })
        .from(schema.bookings)
        .where(and(inArray(schema.bookings.staffId, free.staffIds), eq(schema.bookings.status, "confirmed"), eq(schema.bookings.isTest, false), gte(schema.bookings.startsAt, localToUtc(day, 0)), lt(schema.bookings.startsAt, localToUtc(addDays(day, 1), 0))))
        .groupBy(schema.bookings.staffId);
      staffId = [...free.staffIds].sort((a, b) => (counts.find((c) => c.staffId === a)?.n ?? 0) - (counts.find((c) => c.staffId === b)?.n ?? 0))[0]!;
    }
    const person = config.staff.find((s) => s.id === staffId)!;
    const token = newToken();
    const [b] = await db
      .insert(schema.bookings)
      .values({
        siteId: row.id,
        staffId,
        serviceId: service.id,
        startsAt: new Date(input.start),
        endsAt: new Date(input.start + service.durationMinutes * 60000),
        serviceName: service.name,
        staffName: person.name,
        priceOre: service.priceOre,
        customerName: input.name.trim().slice(0, 120),
        customerEmail: input.email.trim().slice(0, 200),
        customerPhone: input.phone.trim().slice(0, 30) || null,
        note: input.note.trim().slice(0, 1000) || null,
        cancelTokenHash: await sha256(token),
        isTest: found.test,
        ipHash,
      })
      .returning();
    return { b: b!, token };
  });
  if (!made) return { ok: false, taken: true, error: "Tiden er lige blevet taget. Vælg en anden tid." };

  const { b, token } = made;
  const site = rowToSite(row);
  const summary = {
    id: b.id,
    start: b.startsAt.getTime(),
    end: b.endsAt.getTime(),
    service: b.serviceName,
    staff: b.staffName,
    price: formatPrice(b.priceOre),
    site: site.business.name,
    address: site.business.address ?? null,
    cancelUntil: b.startsAt.getTime() - config.cancelHours * 3600_000,
  };
  await mailBooked(row, b, token, config.cancelHours, config.staff.length > 1);
  return { ok: true, booking: summary, cancelToken: token };
}

type BookingRow = typeof schema.bookings.$inferSelect;

const cancelUrl = (slug: string, token: string) => `${publicBaseUrl()}/book/${slug}/afbestil?token=${encodeURIComponent(token)}`;

function lines(b: BookingRow, withStaff: boolean): string[] {
  return [
    `${b.serviceName}${b.priceOre != null ? ` · ${formatPrice(b.priceOre)}` : ""} · ${formatDuration(Math.round((b.endsAt.getTime() - b.startsAt.getTime()) / 60000))}`,
    `${formatWhen(b.startsAt)}${withStaff ? ` hos ${b.staffName}` : ""}`,
  ];
}

async function ownerEmail(row: SiteRow): Promise<string | null> {
  if (!row.userId) return null;
  const db = await getDb();
  const [u] = await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, row.userId));
  return u?.email ?? null;
}

async function mailBooked(row: SiteRow, b: BookingRow, token: string, cancelHours: number, withStaff: boolean) {
  const site = rowToSite(row);
  const name = site.business.name;
  const where = site.business.address ? [`Adresse: ${site.business.address}`] : [];
  const cancel = cancelHours ? `Kan du ikke komme? Afbestil senest ${cancelHours} timer før via linket.` : "Kan du ikke komme? Afbestil via linket.";
  await sendEmail({
    to: b.customerEmail,
    subject: `${b.isTest ? "[Test] " : ""}Din tid hos ${name} er booket`,
    template: "booking_confirmed",
    text: [`Hej ${b.customerName}`, `Din tid hos ${name} er booket:`, ...lines(b, withStaff), ...where, `${cancel} ${cancelUrl(row.slug, token)}`].join("\n\n"),
    html: layout(`Din tid hos ${name} er booket`, [`Hej ${b.customerName}`, ...lines(b, withStaff), ...where, cancel], { label: "Se eller afbestil", url: cancelUrl(row.slug, token) }),
  });
  const owner = await ownerEmail(row);
  if (owner) {
    const who = [b.customerName, b.customerEmail, b.customerPhone].filter(Boolean).join(" · ");
    await sendEmail({
      to: owner,
      subject: `${b.isTest ? "[Test] " : ""}Ny booking: ${b.serviceName} ${formatWhen(b.startsAt)}`,
      template: "booking_new",
      text: [...lines(b, true), `Kunde: ${who}`, ...(b.note ? [`Besked: ${b.note}`] : []), `Se alle bookinger: ${portalUrl("/bookinger")}`].join("\n\n"),
      html: layout("Ny booking", [...lines(b, true), `Kunde: ${who}`, ...(b.note ? [`Besked: ${b.note}`] : [])], { label: "Se bookinger", url: portalUrl("/bookinger") }),
    });
  }
}

/* ---------- Cancelling ---------- */

async function byToken(token: string) {
  if (!token || token.length > 200) return null;
  const db = await getDb();
  const [b] = await db.select().from(schema.bookings).where(eq(schema.bookings.cancelTokenHash, await sha256(token)));
  return b ?? null;
}

export async function bookingByToken(token: string) {
  const b = await byToken(token);
  if (!b) return null;
  const db = await getDb();
  const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, b.siteId));
  const [s] = await db.select().from(schema.bookingSettings).where(eq(schema.bookingSettings.siteId, b.siteId));
  const cancelHours = s?.cancelHours ?? DEFAULT_RULES.cancelHours;
  return {
    site: row ? rowToSite(row).business.name : "",
    phone: row ? rowToSite(row).business.phone : "",
    service: b.serviceName,
    staff: b.staffName,
    start: b.startsAt.getTime(),
    status: b.status,
    cancelUntil: b.startsAt.getTime() - cancelHours * 3600_000,
  };
}

export async function cancelByToken(token: string, now = Date.now()): Promise<{ ok: true } | { ok: false; error: string }> {
  const info = await bookingByToken(token);
  const b = await byToken(token);
  if (!info || !b) return { ok: false, error: "Bookingen findes ikke." };
  if (b.status === "cancelled") return { ok: true };
  if (now > info.cancelUntil) return { ok: false, error: `Det er for sent at afbestille online. Ring til ${info.site}${info.phone ? ` på ${info.phone}` : ""}.` };
  await cancel(b, "kunde");
  return { ok: true };
}

export async function cancelAsOwner(userId: string, bookingId: string, reason: string): Promise<boolean> {
  const db = await getDb();
  const [b] = await db
    .select({ b: schema.bookings })
    .from(schema.bookings)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.bookings.siteId))
    .where(and(eq(schema.bookings.id, bookingId), eq(schema.sites.userId, userId)));
  if (!b) return false;
  if (b.b.status === "confirmed") await cancel(b.b, "virksomhed", reason);
  return true;
}

async function cancel(b: BookingRow, by: "kunde" | "virksomhed", reason = "") {
  const db = await getDb();
  await db.update(schema.bookings).set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: by, seenAt: by === "virksomhed" ? new Date() : null }).where(eq(schema.bookings.id, b.id));
  const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, b.siteId));
  if (!row) return;
  const name = rowToSite(row).business.name;
  if (by === "kunde") {
    const owner = await ownerEmail(row);
    if (owner)
      await sendEmail({
        to: owner,
        subject: `Afbestilt: ${b.serviceName} ${formatWhen(b.startsAt)}`,
        template: "booking_cancelled_owner",
        text: [`${b.customerName} har afbestilt:`, ...lines(b, true), `Tiden er ledig igen. ${portalUrl("/bookinger")}`].join("\n\n"),
        html: layout("En booking er afbestilt", [`${b.customerName} har afbestilt:`, ...lines(b, true), "Tiden er ledig igen."], { label: "Se bookinger", url: portalUrl("/bookinger") }),
      });
    await sendEmail({
      to: b.customerEmail,
      subject: `Din tid hos ${name} er afbestilt`,
      template: "booking_cancelled",
      text: [`Hej ${b.customerName}`, "Din tid er afbestilt:", ...lines(b, true)].join("\n\n"),
      html: layout(`Din tid hos ${name} er afbestilt`, [`Hej ${b.customerName}`, ...lines(b, true)]),
    });
  } else {
    await sendEmail({
      to: b.customerEmail,
      subject: `${name} har aflyst din tid`,
      template: "booking_cancelled",
      text: [`Hej ${b.customerName}`, `${name} har desværre aflyst din tid:`, ...lines(b, true), ...(reason ? [`Besked: ${reason}`] : []), "Book gerne en ny tid."].join("\n\n"),
      html: layout(`${name} har aflyst din tid`, [`Hej ${b.customerName}`, `${name} har desværre aflyst din tid:`, ...lines(b, true), ...(reason ? [`Besked: ${reason}`] : [])], { label: "Book en ny tid", url: `${publicBaseUrl()}/book/${row.slug}` }),
    });
  }
}

/* ---------- The owner's overview ---------- */

export async function listOwnerBookings(userId: string, opts: { from: Date; to: Date }) {
  const db = await getDb();
  const rows = await db
    .select({ b: schema.bookings, siteName: sql<string>`coalesce(${schema.sites.data}->'business'->>'name', ${schema.sites.slug})` })
    .from(schema.bookings)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.bookings.siteId))
    .where(and(eq(schema.sites.userId, userId), gte(schema.bookings.startsAt, opts.from), lt(schema.bookings.startsAt, opts.to)))
    .orderBy(asc(schema.bookings.startsAt))
    .limit(500);
  return rows.map(({ b, siteName }) => ({
    id: b.id,
    siteName,
    start: b.startsAt.toISOString(),
    end: b.endsAt.toISOString(),
    service: b.serviceName,
    staff: b.staffName,
    price: formatPrice(b.priceOre),
    name: b.customerName,
    email: b.customerEmail,
    phone: b.customerPhone,
    note: b.note,
    status: b.status,
    cancelledBy: b.cancelledBy,
    isTest: b.isTest,
    isNew: !b.seenAt,
  }));
}

export async function unseenBookings(userId: string): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(schema.bookings)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.bookings.siteId))
    .where(and(eq(schema.sites.userId, userId), isNull(schema.bookings.seenAt)));
  return r?.n ?? 0;
}

export async function markBookingsSeen(userId: string) {
  const db = await getDb();
  const mine = db.select({ id: schema.sites.id }).from(schema.sites).where(eq(schema.sites.userId, userId));
  await db.update(schema.bookings).set({ seenAt: new Date() }).where(and(isNull(schema.bookings.seenAt), inArray(schema.bookings.siteId, mine)));
}

/* ---------- Reminders ---------- */

// The day before: a reminder to everyone who booked well ahead (a booking made for
// tomorrow does not need one). Run every few minutes; each booking gets at most one.
export async function sendReminders(now = Date.now()): Promise<number> {
  const db = await getDb();
  const due = await db
    .select({ b: schema.bookings, s: schema.sites })
    .from(schema.bookings)
    .innerJoin(schema.sites, eq(schema.sites.id, schema.bookings.siteId))
    .where(
      and(
        eq(schema.bookings.status, "confirmed"),
        isNull(schema.bookings.reminderSentAt),
        gt(schema.bookings.startsAt, new Date(now)),
        lte(schema.bookings.startsAt, new Date(now + 24 * 3600_000)),
        lt(schema.bookings.createdAt, sql`${schema.bookings.startsAt} - interval '20 hours'`),
      ),
    )
    .limit(200);
  for (const { b, s } of due) {
    // Marked first, so a crash never sends the same reminder twice.
    const [claimed] = await db.update(schema.bookings).set({ reminderSentAt: new Date() }).where(and(eq(schema.bookings.id, b.id), isNull(schema.bookings.reminderSentAt))).returning({ id: schema.bookings.id });
    if (!claimed) continue;
    const site = rowToSite(s);
    await sendEmail({
      to: b.customerEmail,
      subject: `Påmindelse: ${b.serviceName} hos ${site.business.name} i morgen`,
      template: "booking_reminder",
      text: [`Hej ${b.customerName}`, "Vi glæder os til at se dig:", ...lines(b, true), ...(site.business.address ? [`Adresse: ${site.business.address}`] : [])].join("\n\n"),
      html: layout(`Vi ses ${formatWhen(b.startsAt)}`, [`Hej ${b.customerName}`, ...lines(b, true), ...(site.business.address ? [`Adresse: ${site.business.address}`] : [])]),
    });
  }
  return due.length;
}

/* ---------- The test version ---------- */

// When a site is published, what was made while testing it goes.
export async function deleteTestData(siteId: string) {
  const db = await getDb();
  await db.delete(schema.bookings).where(and(eq(schema.bookings.siteId, siteId), eq(schema.bookings.isTest, true)));
  await db.delete(schema.contactMessages).where(and(eq(schema.contactMessages.siteId, siteId), eq(schema.contactMessages.isTest, true)));
}
