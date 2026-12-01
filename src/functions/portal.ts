// Server functions for the customer portal. Each handler checks the session itself
// (requireCustomer) and only reads or writes the logged-in customer's own data.
import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { claimImpersonation } from "@/server/auth/service";
import { sendEmail } from "@/server/email";
import { HttpError, requestInfo, requireCustomer, setSessionCookie } from "@/server/request";
import { customerUnread } from "@/server/support";
import { deleteUnusedImage, imagesForAi, listImages, saveImage } from "@/server/media";
import { withLock } from "@/server/lock";
import { aiEnabled, rewriteSection, writeSeoFix, writeSiteTexts, type CopyBrief, type SeoBrief } from "@/server/ai";
import { headingSections, thinServices, undescribedImages, type SeoAiResult } from "@/lib/seo-ai";
import { deleteMessage, listMessages, markMessagesRead, unreadCount } from "@/server/contact";
import { deleteReview, googleImportEnabled, importGoogleReviews, listSiteReviews, moveReview, saveReview } from "@/server/reviews";
import { getAllSettings } from "@/server/settings";
import { unseenBookings } from "@/server/booking";
import { scanSite, siteStats } from "@/server/analytics";
import { createSiteWithinAllowance, deleteOwnedDraft, LIVE_FULL, siteAllowance, getOwnedSite, listOwnedSites, rowToSite, saveOwnedSite, siteDocSchema, uniqueSlug, customerModules, hasPlan } from "@/server/sites";
import { INDUSTRIES, slugify, type Site } from "@/lib/site";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const siteId = z.string().min(4).max(64);

// Who did it: the customer, or an admin acting as the customer.
const actor = (s: Awaited<ReturnType<typeof requireCustomer>>) =>
  s.impersonator
    ? { actorId: s.impersonator.id, actorRole: "superadmin" as const, impersonatedUserId: s.user.id }
    : { actorId: s.user.id, actorRole: "customer" as const };

// For the portal's menu: unread messages and the site "Redigér side" / "Se din side" open.
export const portalNavInfo = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  const [site] = await listOwnedSites(user.id);
  const [unread, newBookings, modules, paying, supportUnread] = await Promise.all([unreadCount(user.id).catch(() => 0), unseenBookings(user.id).catch(() => 0), customerModules(user.id), hasPlan(user.id), customerUnread(user.id).catch(() => 0)]);
  return {
    unread,
    supportUnread,
    paying,
    // Bookinger shows when the plan has booking (or old bookings are still there to see).
    bookings: modules.includes("booking") || newBookings > 0,
    newBookings,
    site: site ? { id: site.id, slug: site.slug, status: site.status } : null,
  };
});

export const portalSupport = createServerFn({ method: "GET" }).handler(async () => {
  await requireCustomer();
  return { supportEmail: (await getAllSettings())["texts.supportEmail"] };
});

/* ---------- Media library ---------- */

export const portalMedia = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  return listImages(user.id);
});

export const portalDeleteMedia = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const res = await deleteUnusedImage(session.user.id, data.id);
    if (res.ok && session.impersonator) await audit({ ...actor(session), action: "media.deleted", targetType: "media", targetId: data.id });
    return res;
  });

/* ---------- AI copy ---------- */

export const AI_TEXTS_PER_HOUR = 8;
const text = (n: number) => z.string().trim().max(n);
export const portalWriteSiteTexts = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: text(120).min(1),
      trade: text(120),
      location: text(200),
      description: text(1500),
      difference: text(800),
      audience: text(300),
      services: z.array(z.object({ title: text(120), text: text(400) })).max(12),
      visit: z.enum(["address", "comes-out"]),
      address: text(200),
      hours: text(300),
      cta: z.enum(["contact", "booking", "quote"]),
      ownerFirstName: text(60),
    }),
  )
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    if (!aiEnabled()) return { ok: false as const, error: "AI er ikke slået til." };
    // Each call costs money: a few per hour per customer is plenty.
    const allowed = await reserveAiCall(session.user.id, "ai.site_texts", AI_TEXTS_PER_HOUR);
    if (!allowed.ok) return allowed;
    try {
      return { ok: true as const, texts: await writeSiteTexts(data) };
    } catch (e) {
      console.error("[ai] teksterne kunne ikke skrives:", e instanceof Error ? e.message : e);
      return { ok: false as const, error: "Teksterne kunne ikke skrives lige nu." };
    }
  });

// AI calls for all customers together per day: a ceiling on the bill, whatever happens.
const AI_CALLS_PER_DAY = () => Number(process.env["AI_DAILY_LIMIT"]) || 400;

async function countAudit(action: string, sinceMs: number, userId?: string) {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.auditLog)
    .where(and(sql`${schema.auditLog.action} like ${action}`, userId ? eq(schema.auditLog.actorId, userId) : undefined, gt(schema.auditLog.createdAt, new Date(Date.now() - sinceMs))));
  return row?.n ?? 0;
}

// Checks the limits and counts the call in one go (each call costs money), one at a time per customer.
async function reserveAiCall(userId: string, action: string, perHour: number): Promise<{ ok: true } | { ok: false; error: string }> {
  return withLock(`ai:${userId}`, async () => {
    if ((await countAudit(action, 3600_000, userId)) >= perHour) return { ok: false as const, error: "Du har fået skrevet mange tekster den seneste time. Prøv igen lidt senere." };
    if ((await countAudit("ai.%", 24 * 3600_000)) >= AI_CALLS_PER_DAY()) {
      console.error("[ai] dagens loft for AI-kald er nået (AI_DAILY_LIMIT)");
      return { ok: false as const, error: "Tekstskrivningen holder pause lige nu. Prøv igen i morgen." };
    }
    await audit({ actorId: userId, actorRole: "customer", action });
    return { ok: true as const };
  });
}

export const AI_REWRITES_PER_HOUR = 30;
// "Skriv ny tekst": the business comes from the saved site, the section text from the editor
// (it may have changes that are not saved yet).
export const portalRewriteSection = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, label: text(60).min(1), heading: text(300), body: text(3000) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    if (!aiEnabled()) return { ok: false as const, error: "AI er ikke slået til." };
    const row = await getOwnedSite(session.user.id, data.siteId);
    if (!row) throw new HttpError(404, "Hjemmesiden findes ikke.");
    const allowed = await reserveAiCall(session.user.id, "ai.rewrite", AI_REWRITES_PER_HOUR);
    if (!allowed.ok) return allowed;
    const site = rowToSite(row);
    const b = site.business;
    const brief: CopyBrief = {
      name: b.name, trade: b.trade || INDUSTRIES.find((i) => i.id === b.industry)?.label || "", location: b.location, description: b.description, difference: "", audience: site.audience ?? "",
      services: (site.sections.find((x) => x.type === "services")?.items ?? []).map((i) => ({ title: i.title, text: i.text })),
      visit: b.address ? "address" : "comes-out", address: b.address ?? "", hours: "", cta: "contact", ownerFirstName: "",
    };
    try {
      return { ok: true as const, text: await rewriteSection(brief, data) };
    } catch (e) {
      console.error("[ai] ny tekst kunne ikke skrives:", e instanceof Error ? e.message : e);
      return { ok: false as const, error: "Teksten kunne ikke skrives lige nu." };
    }
  });

// Second half of "log ind som kunde": turns the one-minute link from the admin into a
// portal session on the portal's own host.
export const portalClaimImpersonation = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(10).max(200) }))
  .handler(async ({ data }) => {
    const token = await claimImpersonation(data.token, requestInfo());
    if (!token) return { ok: false as const };
    setSessionCookie("portal", token);
    return { ok: true as const };
  });

/* ---------- Overview ---------- */

export const portalOverview = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  const db = await getDb();
  const settings = await getAllSettings();
  const [sites, subs, addons, owned] = await Promise.all([
    listOwnedSites(user.id),
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)).orderBy(desc(schema.subscriptions.createdAt)).limit(1),
    db.select().from(schema.addons).where(eq(schema.addons.active, true)),
    db.select().from(schema.userAddons).where(eq(schema.userAddons.userId, user.id)),
  ]);
  const sub = subs[0];
  return {
    // A badge count must never take the whole overview down.
    unreadMessages: await unreadCount(user.id).catch(() => 0),
    allowance: await siteAllowance(user.id),
    welcome: settings["texts.portalWelcome"],
    supportEmail: settings["texts.supportEmail"],
    // The site the home page is about: the one worked on most recently.
    primary: sites[0] ? rowToSite(sites[0]) : null,
    fromPrice: Math.min(...settings["pricing.plans"].map((p) => p.monthly)),
    sites: sites.map((s) => ({ id: s.id, name: (s.data as Site).business.name, slug: s.slug, status: s.status, updatedAt: iso(s.updatedAt)!, customDomain: s.customDomain })),
    subscription: sub ? { planId: sub.planId, planName: settings["pricing.plans"].find((p) => p.id === sub.planId)?.name ?? sub.planId, status: sub.status, interval: sub.interval, currentPeriodEnd: iso(sub.currentPeriodEnd) } : null,
    addons: addons.map((a) => ({ id: a.id, name: a.name, description: a.description, monthlyPriceOre: a.monthlyPriceOre, active: owned.some((o) => o.addonId === a.id && o.status === "active") })),
  };
});

/* ---------- Sites ---------- */

// null when the site does not exist or is someone else's; the page then shows "not found".
export const portalGetSite = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().max(200) }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const row = data.id.length >= 4 && data.id.length <= 64 ? await getOwnedSite(user.id, data.id) : null;
    if (!row) return null;
    const site = rowToSite(row);
    const others = (await listOwnedSites(user.id)).filter((s) => s.id !== row.id && (s.data as Site).business.industry === site.business.industry).map((s) => rowToSite(s).theme);
    const [reviews, modules, unread] = await Promise.all([listSiteReviews(row.id, { includeHidden: false }), customerModules(user.id), unreadCount(user.id)]);
    return { site, others, reviews: reviews.map(({ hidden: _h, sortOrder: _s, ...r }) => r), modules, unread };
  });

export const portalSaveSite = createServerFn({ method: "POST" })
  .validator(z.object({ site: siteDocSchema }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const before = await getOwnedSite(session.user.id, data.site.id);
    const row = await saveOwnedSite(session.user.id, data.site as unknown as Site);
    if (!row) throw new HttpError(404, "Hjemmesiden findes ikke.");
    if (before && before.status !== row.status) await audit({ ...actor(session), action: "site.publish_requested", targetType: "site", targetId: row.id });
    else if (session.impersonator) await audit({ ...actor(session), action: "site.edited", targetType: "site", targetId: row.id });
    return { ok: true, status: row.status };
  });

// The editor's address field: is the address free, and which one would the site get instead?
export const portalCheckSlug = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, slug: z.string().max(80) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    if (!(await getOwnedSite(session.user.id, data.siteId))) throw new HttpError(404, "Hjemmesiden findes ikke.");
    const wanted = slugify(data.slug).slice(0, 50);
    const got = await uniqueSlug(data.slug, data.siteId);
    return { wanted, got, free: got === wanted };
  });

export const portalDeleteSite = createServerFn({ method: "POST" })
  .validator(z.object({ id: siteId }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const res = await deleteOwnedDraft(session.user.id, data.id);
    if (res.ok) await audit({ ...actor(session), action: "site.deleted", targetType: "site", targetId: data.id });
    return res;
  });

export const portalCreateSite = createServerFn({ method: "POST" })
  .validator(z.object({ site: siteDocSchema }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const res = await createSiteWithinAllowance(session.user.id, data.site as unknown as Site);
    if (!res.ok) return res;
    await audit({ ...actor(session), action: "site.created", targetType: "site", targetId: res.row.id });
    return { ok: true as const, id: res.row.id };
  });

// "Send til udgivelse": checked against the plan before the customer is told it went through.
export const portalRequestPublish = createServerFn({ method: "POST" })
  .validator(z.object({ id: siteId }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const row = await getOwnedSite(session.user.id, data.id);
    if (!row) throw new HttpError(404, "Hjemmesiden findes ikke.");
    if (row.status !== "draft") return { ok: true as const };
    // Only an address the owner has proved can put a site on the net.
    if (!session.user.emailVerifiedAt) return { ok: false as const, reason: "verify" as const, error: "Bekræft først din e-mail: vælg et kodeord via linket i din mail. Så kan siden udgives." };
    const a = await siteAllowance(session.user.id);
    if (a.live.used >= a.live.allowed) return { ok: false as const, reason: "limit" as const, error: LIVE_FULL };
    const saved = await saveOwnedSite(session.user.id, { ...rowToSite(row), status: "published-pending" });
    if (saved?.status !== "published-pending") return { ok: false as const, reason: "limit" as const, error: LIVE_FULL };
    await audit({ ...actor(session), action: "site.publish_requested", targetType: "site", targetId: row.id });
    return { ok: true as const };
  });

export const portalSiteAllowance = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  return siteAllowance(user.id);
});

// Drafts made in this browser before the customer had an account.
export const portalImportDrafts = createServerFn({ method: "POST" })
  .validator(z.object({ sites: z.array(siteDocSchema).max(10) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const ids: string[] = [];
    // Only as many as the plan allows; the rest stay in the browser.
    for (const s of data.sites) {
      const res = await createSiteWithinAllowance(session.user.id, s as unknown as Site);
      if (!res.ok) break;
      ids.push(res.row.id);
    }
    await audit({ ...actor(session), action: "site.drafts_imported", metadata: { count: ids.length } });
    return { ids, skipped: data.sites.length - ids.length };
  });

/* ---------- Contact form messages ---------- */

export const portalMessages = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  return listMessages(user.id);
});

export const portalMarkMessagesRead = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(z.string().uuid()).max(200) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    // An admin looking in as the customer should not hide new messages from them.
    if (!session.impersonator) await markMessagesRead(session.user.id, data.ids);
    return { ok: true };
  });

export const portalDeleteMessage = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    return { ok: await deleteMessage(user.id, data.id) };
  });

/* ---------- Reviews ---------- */

export const portalListReviews = createServerFn({ method: "GET" })
  .validator(z.object({ siteId: siteId.optional() }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const sites = (await listOwnedSites(user.id)).map((r) => ({ id: r.id, name: (r.data as Site).business.name, googlePlaceId: (r.data as Site).business.googlePlaceId ?? "" }));
    const current = sites.find((s) => s.id === data.siteId) ?? sites[0] ?? null;
    return { sites, current, reviews: current ? await listSiteReviews(current.id, { includeHidden: true }) : [], googleEnabled: googleImportEnabled() };
  });

const reviewInput = z.object({
  id: z.string().uuid().optional(),
  author: z.string().trim().min(1, "Skriv et navn.").max(120),
  text: z.string().trim().min(1, "Skriv selve anmeldelsen.").max(2000),
  rating: z.number().int().min(1).max(5),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  hidden: z.boolean(),
});

export const portalSaveReview = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, review: reviewInput }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const saved = await saveReview(session.user.id, data.siteId, data.review);
    if (!saved) throw new HttpError(404, "Anmeldelsen findes ikke.");
    if (session.impersonator) await audit({ ...actor(session), action: "review.saved", targetType: "site", targetId: data.siteId });
    return saved;
  });

export const portalDeleteReview = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const ok = await deleteReview(session.user.id, data.siteId, data.id);
    if (ok && session.impersonator) await audit({ ...actor(session), action: "review.deleted", targetType: "site", targetId: data.siteId });
    return { ok };
  });

export const portalMoveReview = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, id: z.string().uuid(), dir: z.union([z.literal(-1), z.literal(1)]) }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    return { ok: await moveReview(user.id, data.siteId, data.id, data.dir) };
  });

// Google's Place ID is kept on the site so the import can be repeated.
export const portalImportGoogleReviews = createServerFn({ method: "POST" })
  .validator(z.object({ siteId, placeId: z.string().trim().min(10).max(300).regex(/^[A-Za-z0-9_-]+$/, "Place ID ser forkert ud.") }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const row = await getOwnedSite(session.user.id, data.siteId);
    if (!row) throw new HttpError(404, "Hjemmesiden findes ikke.");
    const doc = rowToSite(row);
    await saveOwnedSite(session.user.id, { ...doc, business: { ...doc.business, googlePlaceId: data.placeId } });
    try {
      const count = await importGoogleReviews(session.user.id, data.siteId, data.placeId);
      await audit({ ...actor(session), action: "review.google_import", targetType: "site", targetId: data.siteId, metadata: { count } });
      return { ok: true as const, count: count ?? 0 };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Importen fejlede." };
    }
  });

/* ---------- Images ---------- */

// The browser has already compressed the image (src/lib/image.ts); base64 keeps the
// request plain JSON. 3 MB of image is ~4 MB of base64.
export const portalUploadImage = createServerFn({ method: "POST" })
  .validator(z.object({ data: z.string().min(1).max(4_200_000), width: z.number().int().min(1).max(10000), height: z.number().int().min(1).max(10000) }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const res = await saveImage(user.id, data.data, { width: data.width, height: data.height });
    return res.ok ? { ok: true as const, url: `/media/${res.id}` } : res;
  });

/* ---------- Profile ---------- */

export const portalUpdateProfile = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().trim().max(120), company: z.string().trim().max(120), phone: z.string().trim().max(30) }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const db = await getDb();
    await db
      .update(schema.users)
      .set({ name: data.name || null, company: data.company || null, phone: data.phone || null, updatedAt: new Date() })
      .where(eq(schema.users.id, session.user.id));
    if (session.impersonator) await audit({ ...actor(session), action: "customer.profile_updated", targetType: "user", targetId: session.user.id });
    return { ok: true };
  });

/* ---------- Billing and add-ons ---------- */

export const portalBilling = createServerFn({ method: "GET" }).handler(async () => {
  const { user } = await requireCustomer();
  const db = await getDb();
  const [settings, subs, invoices] = await Promise.all([
    getAllSettings(),
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, user.id)).orderBy(desc(schema.subscriptions.createdAt)),
    db.select().from(schema.invoices).where(eq(schema.invoices.userId, user.id)).orderBy(desc(schema.invoices.issuedAt)),
  ]);
  return {
    plans: settings["pricing.plans"],
    supportEmail: settings["texts.supportEmail"],
    subscriptions: subs.map((s) => ({ id: s.id, planId: s.planId, status: s.status, interval: s.interval, currentPeriodEnd: iso(s.currentPeriodEnd) })),
    invoices: invoices.map((i) => ({ id: i.id, number: i.number, amountOre: i.amountOre, status: i.status, issuedAt: iso(i.issuedAt)!, pdfUrl: i.pdfUrl })),
  };
});

// Until online payment (Stripe) is connected, buying an add-on or a plan sends a request
// to NemWeb instead of activating anything for free.
export const portalRequestPurchase = createServerFn({ method: "POST" })
  .validator(z.object({ kind: z.enum(["addon", "plan"]), id: z.string().max(40), interval: z.enum(["monthly", "yearly"]).optional() }))
  .handler(async ({ data }) => {
    const session = await requireCustomer();
    const db = await getDb();
    const settings = await getAllSettings();
    let label: string;
    if (data.kind === "addon") {
      const [addon] = await db.select().from(schema.addons).where(and(eq(schema.addons.id, data.id), eq(schema.addons.active, true)));
      if (!addon) throw new HttpError(404, "Modulet findes ikke.");
      label = `tilkøbsmodulet "${addon.name}"`;
    } else {
      const plan = settings["pricing.plans"].find((p) => p.id === data.id);
      if (!plan) throw new HttpError(404, "Planen findes ikke.");
      label = `planen "${plan.name}" (${data.interval === "yearly" ? "årlig" : "månedlig"} betaling)`;
    }
    const u = session.user;
    await sendEmail({
      to: settings["texts.supportEmail"],
      subject: `Bestilling: ${label} – ${u.email}`,
      template: "purchase_request",
      text: `${u.name ?? u.email} (${u.email}${u.company ? `, ${u.company}` : ""}) vil gerne have ${label}.\n\nAktivér det under Abonnementer & tilkøb i admin, når betalingen er på plads.`,
    });
    await audit({ ...actor(session), action: "purchase.requested", targetType: data.kind, targetId: data.id, metadata: { interval: data.interval ?? null } });
    return { ok: true };
  });

/* ---------- Google module: SEO scan and statistics ---------- */

// The report for one of the customer's sites: the SEO check (kept in the history) and, with the
// module in the plan, the visitor statistics. Without it the customer sees the score as a taste.
export const portalGoogle = createServerFn({ method: "GET" })
  .validator(z.object({ siteId: siteId.optional(), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30) }))
  .handler(async ({ data }) => {
    const { user } = await requireCustomer();
    const owned = await listOwnedSites(user.id);
    const row = data.siteId ? owned.find((s) => s.id === data.siteId) : owned[0];
    if (!row) return null;
    const site = rowToSite(row);
    const [reviews, modules] = await Promise.all([listSiteReviews(row.id, { includeHidden: false }), customerModules(user.id)]);
    const unlocked = modules.includes("google");
    const { report, history } = await scanSite(site, { reviews: reviews.length, published: row.status === "published" });
    return {
      site: { id: site.id, name: site.business.name, slug: site.seo.slug, status: row.status },
      sites: owned.map((s) => ({ id: s.id, name: (s.data as Site).business.name, slug: s.slug })),
      unlocked,
      report,
      history: unlocked ? history : [],
      stats: unlocked ? await siteStats(row.id, data.days) : null,
    };
  });

export const AI_SEO_PER_HOUR = 30;
// At most this many "Skriv det for mig" per customer in 30 days, so the cost per customer has a ceiling.
export const AI_SEO_PER_MONTH = 20;
const MAX_ALT_IMAGES = 10;

// "Skriv det for mig" in the Google module: the AI fixes one SEO check. It reads the site as it
// is in the editor (unsaved changes too), and the answer is put in by the editor, where it can be
// undone. Only the owner, with the module in their plan, within the hourly limit.
export const portalSeoAi = createServerFn({ method: "POST" })
  .validator(z.object({ site: siteDocSchema, kind: z.enum(["meta", "top", "headings", "about", "faq", "services", "alts"]) }))
  .handler(async ({ data }): Promise<{ ok: true; result: SeoAiResult; left: number } | { ok: false; error: string }> => {
    const session = await requireCustomer();
    if (!aiEnabled()) return { ok: false, error: "AI er ikke slået til." };
    const site = data.site as unknown as Site;
    if (!(await getOwnedSite(session.user.id, site.id))) throw new HttpError(404, "Hjemmesiden findes ikke.");
    if (!(await customerModules(session.user.id)).includes("google")) return { ok: false, error: "Google-modulet er ikke med i din plan." };
    const used = await countAudit("ai.seo", 30 * 24 * 3600_000, session.user.id);
    // Left after this one, shown to the customer.
    const left = Math.max(0, AI_SEO_PER_MONTH - used - 1);
    if (used >= AI_SEO_PER_MONTH) return { ok: false, error: `Du har brugt dine ${AI_SEO_PER_MONTH} AI-tekster for denne måned. Du kan stadig rette alt selv.` };
    const allowed = await reserveAiCall(session.user.id, "ai.seo", AI_SEO_PER_HOUR);
    if (!allowed.ok) return allowed;
    const b = site.business;
    const hero = site.sections.find((x) => x.type === "hero");
    const about = site.sections.find((x) => x.type === "about");
    const services = site.sections.find((x) => x.type === "services")?.items ?? [];
    const toDescribe = data.kind === "alts" ? undescribedImages(site).slice(0, MAX_ALT_IMAGES) : [];
    const images = await imagesForAi(toDescribe);
    if (data.kind === "alts" && !images.length) return { ok: false, error: "Der er ingen billeder uden beskrivelse." };
    const brief: SeoBrief = {
      brief: {
        name: b.name, trade: b.trade || INDUSTRIES.find((i) => i.id === b.industry)?.label || "", location: b.location, description: b.description, difference: "", audience: site.audience ?? "",
        services: services.map((i) => ({ title: i.title, text: i.text })),
        visit: b.address ? "address" : "comes-out", address: b.address ?? "", hours: "", cta: "contact", ownerFirstName: "",
      },
      keyword: site.seo.keyword ?? "",
      title: site.seo.title,
      description: site.seo.description,
      hero: { heading: hero?.heading ?? "", body: hero?.body ?? "" },
      sections: headingSections(site).map((x) => ({ id: x.id, label: x.type, heading: x.heading })),
      about: about ? { heading: about.heading, body: about.body } : null,
      faq: (site.sections.find((x) => x.type === "faq")?.items ?? []).map((q) => ({ q: q.title, a: q.text })),
      services: (data.kind === "services" ? thinServices(site) : services).map((i) => ({ title: i.title, text: i.text, intro: i.intro ?? "", details: i.details ?? "" })),
      images,
    };
    const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s.trim());
    try {
      switch (data.kind) {
        case "meta": {
          const r = await writeSeoFix("meta", brief);
          return { ok: true, left, result: { kind: "meta", title: clip(r.title, 60), description: clip(r.description, 155) } };
        }
        case "top": {
          const r = await writeSeoFix("top", brief);
          return { ok: true, left, result: { kind: "top", heading: clip(r.heading, 120), body: clip(r.body, 400) } };
        }
        case "headings": {
          const r = await writeSeoFix("headings", brief);
          const ids = new Set(brief.sections.map((x) => x.id));
          return { ok: true, left, result: { kind: "headings", headings: r.headings.filter((h) => ids.has(h.id) && h.heading.trim()).map((h) => ({ id: h.id, heading: clip(h.heading, 120) })) } };
        }
        case "about": {
          const r = await writeSeoFix("about", brief);
          return { ok: true, left, result: { kind: "about", heading: clip(r.heading, 120), body: clip(r.body, 2000) } };
        }
        case "faq": {
          const r = await writeSeoFix("faq", brief);
          return { ok: true, left, result: { kind: "faq", items: r.items.filter((i) => i.q.trim() && i.a.trim()).slice(0, 5).map((i) => ({ q: clip(i.q, 200), a: clip(i.a, 800) })) } };
        }
        case "services": {
          if (!brief.services.length) return { ok: false, error: "Alle ydelser har allerede tekst nok." };
          const r = await writeSeoFix("services", brief);
          const titles = new Set(brief.services.map((x) => x.title));
          return {
            ok: true,
            left,
            result: {
              kind: "services",
              services: r.services.filter((x) => titles.has(x.title)).map((x) => ({ title: x.title, intro: clip(x.intro, 400), points: x.points.slice(0, 4).map((p) => clip(p, 80)), details: clip(x.details, 2000), faq: x.faq.slice(0, 3).map((q) => ({ q: clip(q.q, 200), a: clip(q.a, 800) })) })),
            },
          };
        }
        case "alts": {
          const r = await writeSeoFix("alts", brief);
          return { ok: true, left, result: { kind: "alts", alts: r.alts.flatMap((a) => { const img = images[a.index]; return img && a.alt.trim() ? [{ url: img.url, alt: clip(a.alt, 125) }] : []; }) } };
        }
      }
    } catch (e) {
      console.error("[ai] SEO-tekst kunne ikke skrives:", e instanceof Error ? e.message : e);
      return { ok: false, error: "Teksten kunne ikke skrives lige nu. Prøv igen om lidt." };
    }
  });
