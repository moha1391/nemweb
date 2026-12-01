// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import { createOwnedSite } from "@/server/sites";
import { cancelAsOwner, cancelByToken, getBookingConfig, listOwnerBookings, makeBooking, publicAvailability, publicBookingInfo, saveBookingConfig, sendReminders, unseenBookings, type BookingConfig } from "@/server/booking";
import { addDays, freeStarts, localDay, localToUtc, weekday } from "@/lib/booking-time";
import { buildSite, DEFAULT_HOURS, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const wizard: WizardData = {
  business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "12345678", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Kontakt"],
};

const NOW = Date.parse("2026-11-02T07:00:00Z"); // a Monday morning in Denmark
// The Monday a week later: Mon–Fri 09:00–17:30 in the default hours.
const DAY = (() => { let d = addDays(localDay(new Date(NOW)), 7); while (weekday(d) !== 0) d = addDays(d, 1); return d; })();
const at = (hhmm: string) => localToUtc(DAY, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))).getTime();

const SVC = "11111111-1111-4111-8111-111111111111";
const ANNA = "22222222-2222-4222-8222-222222222222";
const BO = "33333333-3333-4333-8333-333333333333";

async function setup(plan: string | null = "pro") {
  const db = await getDb();
  const [owner] = await db.insert(schema.users).values({ email: "ejer@salon.dk", passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer" }).returning();
  if (plan) await db.insert(schema.subscriptions).values({ userId: owner!.id, planId: plan, status: "active" });
  const row = await createOwnedSite(owner!.id, buildSite(wizard));
  await db.update(schema.sites).set({ status: "published" }).where(eq(schema.sites.id, row.id));
  const config: BookingConfig = {
    enabled: true,
    noticeMinutes: 120,
    horizonDays: 60,
    bufferMinutes: 0,
    cancelHours: 24,
    services: [{ id: SVC, name: "Klip", durationMinutes: 60, priceOre: 45000 }],
    staff: [
      { id: ANNA, name: "Anna", hours: null, serviceIds: [SVC], timeOff: [] },
      { id: BO, name: "Bo", hours: null, serviceIds: [SVC], timeOff: [] },
    ],
  };
  expect(await saveBookingConfig(row.id, config)).toEqual({ ok: true });
  return { owner: owner!, siteId: row.id, slug: row.slug, config };
}
const visitor = (slug: string, start: number, staffId: string | null = null, email = "mette@eksempel.dk") => ({ slug, serviceId: SVC, staffId, start, name: "Mette", email, phone: "", note: "", website: "" });

beforeEach(async () => {
  await resetDbForTests();
});

describe("booking times", () => {
  it("turns Danish times into the right instant in summer and winter", () => {
    expect(localToUtc("2026-07-01", 9 * 60 + 30).toISOString()).toBe("2026-07-01T07:30:00.000Z");
    expect(localToUtc("2026-12-01", 9 * 60 + 30).toISOString()).toBe("2026-12-01T08:30:00.000Z");
    expect(localDay(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("offers times inside the hours, clear of bookings and the pause after them", () => {
    const busy = [{ start: at("10:00"), end: at("11:00") }];
    const starts = freeStarts({ day: DAY, hours: DEFAULT_HOURS, durationMin: 60, busy, earliest: 0, bufferMin: 15 }).map((t) => new Date(t).toISOString());
    // 09:00–10:00 would leave no pause before the booking at 10:00; 11:00 is inside the pause after it.
    expect(starts).not.toContain(new Date(at("09:00")).toISOString());
    expect(starts[0]).toBe(new Date(at("11:15")).toISOString());
    expect(starts).not.toContain(new Date(at("11:00")).toISOString());
    expect(starts).toContain(new Date(at("11:15")).toISOString());
    // The last start leaves room for the whole hour before 17:30.
    expect(starts.at(-1)).toBe(new Date(at("16:30")).toISOString());
    // Without bookings the day starts at opening time.
    expect(freeStarts({ day: DAY, hours: DEFAULT_HOURS, durationMin: 60, busy: [], earliest: 0, bufferMin: 0 })[0]).toBe(at("09:00"));
  });
});

describe("booking", () => {
  it("is only open when the plan has it and it is switched on", async () => {
    const { slug } = await setup(null);
    expect(await publicBookingInfo(slug)).toBeNull();
    expect((await makeBooking(visitor(slug, at("10:00")), "203.0.113.5", NOW)).ok).toBe(false);
  });

  it("never gives the same person the same time twice; 'first free' takes the other one", async () => {
    const { slug } = await setup();
    expect((await publicBookingInfo(slug))?.services).toHaveLength(1);
    expect(await publicAvailability(slug, SVC, null, DAY, NOW)).toContain(at("10:00"));
    const first = await makeBooking(visitor(slug, at("10:00"), ANNA), "203.0.113.5", NOW);
    expect(first).toMatchObject({ ok: true, booking: { staff: "Anna" } });
    expect(await makeBooking(visitor(slug, at("10:00"), ANNA, "b@eksempel.dk"), "203.0.113.6", NOW)).toMatchObject({ ok: false, taken: true });
    expect(await makeBooking(visitor(slug, at("10:00"), null, "c@eksempel.dk"), "203.0.113.7", NOW)).toMatchObject({ ok: true, booking: { staff: "Bo" } });
    // Both are busy now: the time is gone for everyone.
    expect(await publicAvailability(slug, SVC, null, DAY, NOW)).not.toContain(at("10:00"));
    expect(await makeBooking(visitor(slug, at("10:00"), null, "d@eksempel.dk"), "203.0.113.8", NOW)).toMatchObject({ ok: false, taken: true });
  });

  it("holds when many visitors try the same time at once", async () => {
    const { slug } = await setup();
    const tries = await Promise.all(Array.from({ length: 6 }, (_, i) => makeBooking(visitor(slug, at("13:00"), null, `p${i}@eksempel.dk`), `198.51.100.${i}`, NOW)));
    expect(tries.filter((r) => r.ok)).toHaveLength(2);
  });

  it("respects notice, horizon and time off", async () => {
    const { siteId, slug, config } = await setup();
    // Too soon: today within two hours.
    const today = localDay(new Date(NOW));
    expect(await publicAvailability(slug, SVC, null, today, NOW)).not.toContain(localToUtc(today, 9 * 60).getTime());
    expect(await publicAvailability(slug, SVC, null, addDays(today, 90), NOW)).toEqual([]);
    await saveBookingConfig(siteId, { ...config, staff: config.staff.map((s) => (s.id === ANNA ? { ...s, timeOff: [{ start: new Date(at("00:00")).toISOString(), end: new Date(at("23:59")).toISOString() }] } : s)) });
    expect(await publicAvailability(slug, SVC, ANNA, DAY, NOW)).toEqual([]);
    expect((await publicAvailability(slug, SVC, BO, DAY, NOW))?.length).toBeGreaterThan(0);
  });

  it("lets the visitor cancel in time, and the owner any time; both free the time again", async () => {
    const { owner, slug } = await setup();
    const a = await makeBooking(visitor(slug, at("10:00"), ANNA), "203.0.113.5", NOW);
    if (!a.ok) throw new Error(a.error);
    expect(await cancelByToken(a.cancelToken, at("10:00") - 23 * 3600_000)).toMatchObject({ ok: false });
    expect(await cancelByToken(a.cancelToken, NOW)).toEqual({ ok: true });
    expect(await publicAvailability(slug, SVC, ANNA, DAY, NOW)).toContain(at("10:00"));
    const b = await makeBooking(visitor(slug, at("11:00"), ANNA), "203.0.113.5", NOW);
    if (!b.ok) throw new Error(b.error);
    expect(await cancelAsOwner(owner.id, b.booking.id, "Syg")).toBe(true);
    const db = await getDb();
    const mails = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "mette@eksempel.dk"));
    expect(mails.map((m) => m.template)).toEqual(expect.arrayContaining(["booking_confirmed", "booking_cancelled"]));
  });

  it("shows new bookings to the owner and only to the owner", async () => {
    const { owner, slug } = await setup();
    await makeBooking(visitor(slug, at("10:00")), "203.0.113.5", NOW);
    expect(await unseenBookings(owner.id)).toBe(1);
    const list = await listOwnerBookings(owner.id, { from: new Date(NOW), to: new Date(NOW + 30 * 86400_000) });
    expect(list).toMatchObject([{ service: "Klip", name: "Mette", isNew: true }]);
    const db = await getDb();
    const [other] = await db.insert(schema.users).values({ email: "anden@eksempel.dk", passwordHash: "x", role: "customer" }).returning();
    expect(await listOwnerBookings(other!.id, { from: new Date(NOW), to: new Date(NOW + 30 * 86400_000) })).toEqual([]);
    expect(await cancelAsOwner(other!.id, list[0]!.id, "")).toBe(false);
  });

  it("reminds once, the day before", async () => {
    const { slug } = await setup();
    await makeBooking(visitor(slug, at("10:00")), "203.0.113.5", NOW);
    expect(await sendReminders(NOW)).toBe(0);
    const dayBefore = at("10:00") - 20 * 3600_000;
    expect(await sendReminders(dayBefore)).toBe(1);
    expect(await sendReminders(dayBefore + 600_000)).toBe(0);
  });

  it("keeps old services and people for past bookings but hides them", async () => {
    const { siteId, config } = await setup();
    await saveBookingConfig(siteId, { ...config, staff: config.staff.filter((s) => s.id !== BO) });
    expect((await getBookingConfig(siteId)).staff.map((s) => s.name)).toEqual(["Anna"]);
  });
});

describe("the owner's test version", () => {
  it("books without taking times, before publishing, and is cleared when the site goes live", async () => {
    const { owner, siteId, slug } = await setup();
    const db = await getDb();
    await db.update(schema.sites).set({ status: "draft" }).where(eq(schema.sites.id, siteId));
    const { makeBooking: book, deleteTestData, testBookingSite } = await import("@/server/booking");
    expect(await testBookingSite(owner.id, siteId)).not.toBeNull();
    const test = { userId: owner.id, siteId };
    const a = await book(visitor(slug, at("10:00"), ANNA), "203.0.113.5", NOW, test);
    const b = await book(visitor(slug, at("10:00"), ANNA, "igen@eksempel.dk"), "203.0.113.5", NOW, test);
    expect(a.ok && b.ok).toBe(true);
    const mails = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.template, "booking_confirmed"));
    expect(mails.every((m) => m.subject.startsWith("[Test]"))).toBe(true);
    // Published, the time is free for real visitors.
    await db.update(schema.sites).set({ status: "published" }).where(eq(schema.sites.id, siteId));
    expect(await publicAvailability(slug, SVC, ANNA, DAY, NOW)).toContain(at("10:00"));
    expect((await listOwnerBookings(owner.id, { from: new Date(NOW), to: new Date(NOW + 30 * 86400_000) })).every((x) => x.isTest)).toBe(true);
    await deleteTestData(siteId);
    expect(await listOwnerBookings(owner.id, { from: new Date(NOW), to: new Date(NOW + 30 * 86400_000) })).toEqual([]);
  });

  it("is only for paying owners, and only their own site", async () => {
    const { siteId, slug } = await setup(null);
    const db = await getDb();
    const [owner] = await db.select().from(schema.users).where(eq(schema.users.email, "ejer@salon.dk"));
    const { testBookingSite, makeBooking: book } = await import("@/server/booking");
    expect(await testBookingSite(owner!.id, siteId)).toBeNull();
    const [other] = await db.insert(schema.users).values({ email: "anden@eksempel.dk", passwordHash: "x", role: "customer" }).returning();
    await db.insert(schema.subscriptions).values({ userId: other!.id, planId: "business", status: "active" });
    expect(await testBookingSite(other!.id, siteId)).toBeNull();
    expect((await book(visitor(slug, at("10:00")), null, NOW, { userId: other!.id, siteId })).ok).toBe(false);
  });

  it("takes test messages on an unpublished site from its owner", async () => {
    const { owner, siteId } = await setup();
    const db = await getDb();
    await db.update(schema.sites).set({ status: "draft" }).where(eq(schema.sites.id, siteId));
    const { submitContact } = await import("@/server/contact");
    const msg = { siteId, name: "Mig", contact: "mig@eksempel.dk", message: "Virker formularen?", website: "", elapsedMs: 8000 };
    expect(await submitContact(msg, "203.0.113.5")).toMatchObject({ ok: false });
    expect(await submitContact(msg, "203.0.113.5", owner.id)).toEqual({ ok: true });
    const [m] = await db.select().from(schema.contactMessages).where(eq(schema.contactMessages.siteId, siteId));
    expect(m?.isTest).toBe(true);
  });
});
