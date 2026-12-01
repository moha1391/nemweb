// Booking: the public booking page (anyone) and the owner's setup and overview (portal).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { audit } from "@/server/audit";
import { HttpError, requestInfo, requireCustomer } from "@/server/request";
import { customerModules, getOwnedSite, hasPlan, rowToSite } from "@/server/sites";
import { submitContact } from "@/server/contact";
import { listSiteReviews } from "@/server/reviews";
import {
  availability,
  bookingByToken,
  bookingInfo,
  testBookingSite,
  bookingConfigSchema,
  cancelAsOwner,
  cancelByToken,
  getBookingConfig,
  listOwnerBookings,
  makeBooking,
  markBookingsSeen,
  publicAvailability,
  publicBookingInfo,
  saveBookingConfig,
  unseenBookings,
} from "@/server/booking";

const slug = z.string().min(1).max(80);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().uuid();

/* ---------- Public ---------- */

export const getBookingPage = createServerFn({ method: "GET" })
  .validator(z.object({ slug }))
  .handler(async ({ data }) => publicBookingInfo(data.slug));

export const getBookingTimes = createServerFn({ method: "GET" })
  .validator(z.object({ slug, serviceId: id, staffId: id.nullable(), day }))
  .handler(async ({ data }) => publicAvailability(data.slug, data.serviceId, data.staffId, data.day));

export const bookTime = createServerFn({ method: "POST" })
  .validator(
    z.object({
      slug,
      serviceId: id,
      staffId: id.nullable(),
      start: z.number().int(),
      name: z.string().max(120),
      email: z.string().max(200),
      phone: z.string().max(30),
      note: z.string().max(1000),
      website: z.string().max(200),
    }),
  )
  .handler(async ({ data }) => makeBooking(data, requestInfo().ip));

const token = z.string().min(10).max(200);

export const getBookingByToken = createServerFn({ method: "GET" })
  .validator(z.object({ token }))
  .handler(async ({ data }) => bookingByToken(data.token));

export const cancelBooking = createServerFn({ method: "POST" })
  .validator(z.object({ token }))
  .handler(async ({ data }) => cancelByToken(data.token));

/* ---------- Portal ---------- */

async function ownSite(siteId: string) {
  const session = await requireCustomer();
  const row = await getOwnedSite(session.user.id, siteId);
  if (!row) throw new HttpError(404, "Hjemmesiden findes ikke.");
  return { session, row };
}

export const portalBookingConfig = createServerFn({ method: "GET" })
  .validator(z.object({ siteId: z.string().min(4).max(64) }))
  .handler(async ({ data }) => {
    const { session, row } = await ownSite(data.siteId);
    const [config, modules] = await Promise.all([getBookingConfig(row.id), customerModules(session.user.id)]);
    return { config, unlocked: modules.includes("booking") };
  });

export const portalSaveBookingConfig = createServerFn({ method: "POST" })
  .validator(z.object({ siteId: z.string().min(4).max(64), config: bookingConfigSchema }))
  .handler(async ({ data }) => {
    const { session, row } = await ownSite(data.siteId);
    // Setting up is allowed without the plan; switching booking on for visitors is not.
    const unlocked = (await customerModules(session.user.id)).includes("booking");
    const res = await saveBookingConfig(row.id, { ...data.config, enabled: unlocked && data.config.enabled });
    return res;
  });

export const portalBookings = createServerFn({ method: "GET" })
  .validator(z.object({ past: z.boolean().default(false) }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const now = Date.now();
    const list = await listOwnerBookings(user.id, data.past ? { from: new Date(now - 90 * 86400_000), to: new Date(now) } : { from: new Date(now - 2 * 3600_000), to: new Date(now + 366 * 86400_000) });
    // Opening the page counts as seeing the new ones; the list still marks them this time.
    await markBookingsSeen(user.id);
    return { bookings: data.past ? list.reverse() : list };
  });

export const portalUnseenBookings = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  return unseenBookings(user.id);
});

export const portalCancelBooking = createServerFn({ method: "POST" })
  .validator(z.object({ id, reason: z.string().max(500) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    if (!(await cancelAsOwner(session.user.id, data.id, data.reason.trim()))) throw new HttpError(404, "Bookingen findes ikke.");
    await audit({ actorId: session.user.id, actorRole: "customer", action: "booking.cancelled", targetType: "booking", targetId: data.id, ip: requestInfo().ip });
    return { ok: true };
  });

/* ---------- The owner's test version (paying customers) ---------- */

const siteId = z.string().min(4).max(64);

// The whole site, working, for its owner only: null when it is not theirs, or they have no plan.
export const portalTestSite = createServerFn({ method: "GET" })
  .validator(z.object({ siteId }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const row = await getOwnedSite(user.id, data.siteId);
    if (!row) return { state: "missing" as const };
    if (!(await hasPlan(user.id))) return { state: "no-plan" as const, siteId: row.id, name: rowToSite(row).business.name };
    const [reviews, booking] = await Promise.all([listSiteReviews(row.id, { includeHidden: false }), testBookingSite(user.id, row.id)]);
    const site = rowToSite(row);
    return {
      state: "ok" as const,
      site: { ...site, business: { ...site.business, onlineBooking: !!booking } },
      reviews: reviews.map(({ hidden: _h, sortOrder: _s, ...r }) => r),
    };
  });

export const portalTestContact = createServerFn({ method: "POST" })
  .validator(
    z.object({
      siteId,
      name: z.string().trim().min(1, "Skriv dit navn.").max(120),
      contact: z.string().trim().min(5, "Skriv din telefon eller e-mail, så vi kan svare.").max(200),
      message: z.string().trim().min(2, "Skriv en besked.").max(5000),
      website: z.string().max(200),
      elapsedMs: z.number().int().min(0),
    }),
  )
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    return submitContact(data, requestInfo().ip, user.id);
  });

export const portalTestBookingPage = createServerFn({ method: "GET" })
  .validator(z.object({ siteId }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    return bookingInfo(await testBookingSite(user.id, data.siteId));
  });

export const portalTestBookingTimes = createServerFn({ method: "GET" })
  .validator(z.object({ siteId, serviceId: id, staffId: id.nullable(), day }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    return availability(await testBookingSite(user.id, data.siteId), data.serviceId, data.staffId, data.day);
  });

export const portalTestBook = createServerFn({ method: "POST" })
  .validator(
    z.object({
      siteId,
      slug,
      serviceId: id,
      staffId: id.nullable(),
      start: z.number().int(),
      name: z.string().max(120),
      email: z.string().max(200),
      phone: z.string().max(30),
      note: z.string().max(1000),
      website: z.string().max(200),
    }),
  )
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const { siteId: site, ...input } = data;
    return makeBooking(input, requestInfo().ip, Date.now(), { userId: user.id, siteId: site });
  });
