// Server functions for the superadmin backend. Every handler starts with requireAdmin(),
// which checks the session and the superadmin role on the server.
import { createServerFn } from "@tanstack/react-start";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, isNull, ne, not, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { createSession, destroyAllSessions, IMPERSONATION_HANDOFF_MS, requestPasswordReset } from "@/server/auth/service";
import { requestInfo, requireAdmin, HttpError } from "@/server/request";
import { DEFAULT_SETTINGS, getAllSettings, setSetting, SETTING_SCHEMAS } from "@/server/settings";
import { listTables, queryTable } from "@/server/admin/db-viewer";
import { SETTING_KEYS, TABLE_NAMES } from "@/lib/admin-shared";
import { portalUrl } from "@/server/email";
import { diagnoseStock } from "@/server/stock";
import { warmCardPhotos } from "@/server/card-photos";
import { deleteTestData } from "@/server/booking";
import { keepScan, siteStats, visitorsPerSite } from "@/server/analytics";
import { rowToSite } from "@/server/sites";
import { forgetSites } from "@/server/site-cache";
import { seoReport } from "@/lib/seo";
import { homeImages, homeSeo, pageImages, pageSeo } from "@/lib/seo-nemweb";
import type { SeoAiResult } from "@/lib/seo-ai";
import { aiEnabled, diagnoseAi, writeSeoFix, type SeoBrief } from "@/server/ai";
import { imagesForAi, saveImage } from "@/server/media";
import { pageSchema } from "@/lib/marketing-pages";
import { homeContentSchema, withHomeDefaults } from "@/lib/home-content";

const PAGE_SIZE = 25;
const page = z.number().int().min(1).max(10_000).default(1);
const uuid = z.string().uuid();

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
// JSON columns go to the browser as text, so every value is plainly serializable.
const json = (v: unknown) => (v === null || v === undefined ? null : JSON.stringify(v));

/* ---------- Photo bank ---------- */

export const adminTestStock = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  return diagnoseStock();
});

// Fetches photos for the wizard's area and trade cards ahead of the customers (20 an hour).
export const adminWarmCardPhotos = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  return warmCardPhotos();
});

export const adminTestAi = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  return diagnoseAi();
});

/* ---------- Dashboard ---------- */

// Accounts on domains reserved for testing (RFC 2606), which no real customer can have.
const TEST_DOMAINS = ["%@example.com", "%@example.org", "%@example.net", "%.test", "%.invalid"];
const realAccount = not(or(...TEST_DOMAINS.map((d) => ilike(schema.users.email, d)))!);
// A site of a real customer (sites joined with their owner; a site without an owner counts).
const realSite = or(isNull(schema.users.email), realAccount)!;

const siteName = sql<string>`coalesce(${schema.sites.data}->'business'->>'name', ${schema.sites.slug})`;

export const adminDashboard = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 24 * 3600_000);
  // Test accounts are left out of the numbers.
  const isCustomer = and(eq(schema.users.role, "customer"), realAccount);
  const [[customers], [newSignups], [activeSites], [allSites], [addonsActive], subs, addonRows, plans, latest] = await Promise.all([
    db.select({ n: count() }).from(schema.users).where(and(isCustomer, isNull(schema.users.disabledAt))),
    db.select({ n: count() }).from(schema.users).where(and(isCustomer, gte(schema.users.createdAt, since))),
    db.select({ n: count() }).from(schema.sites).leftJoin(schema.users, eq(schema.users.id, schema.sites.userId)).where(and(eq(schema.sites.status, "published"), realSite)),
    db.select({ n: count() }).from(schema.sites).leftJoin(schema.users, eq(schema.users.id, schema.sites.userId)).where(realSite),
    db.select({ n: count() }).from(schema.userAddons).where(eq(schema.userAddons.status, "active")),
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.status, "active")),
    db
      .select({ price: schema.addons.monthlyPriceOre })
      .from(schema.userAddons)
      .innerJoin(schema.addons, eq(schema.addons.id, schema.userAddons.addonId))
      .where(eq(schema.userAddons.status, "active")),
    (await getAllSettings())["pricing.plans"],
    db.select().from(schema.users).where(isCustomer).orderBy(desc(schema.users.createdAt)).limit(6),
  ]);
  // Model B: customers edit live sites directly, so the admin sees what changed and can take a site down.
  const [pending, changes] = await Promise.all([
    db
      .select({ id: schema.sites.id, name: siteName, slug: schema.sites.slug, updatedAt: schema.sites.updatedAt, ownerEmail: schema.users.email })
      .from(schema.sites)
      .leftJoin(schema.users, eq(schema.users.id, schema.sites.userId))
      .where(and(eq(schema.sites.status, "published-pending"), realSite))
      .orderBy(asc(schema.sites.updatedAt))
      .limit(8),
    db
      .select({ siteId: schema.auditLog.targetId, at: schema.auditLog.createdAt })
      .from(schema.auditLog)
      .where(and(eq(schema.auditLog.action, "site.live_changed"), gte(schema.auditLog.createdAt, new Date(Date.now() - 14 * 24 * 3600_000))))
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(50),
  ]);
  const changedIds = [...new Set(changes.map((c) => c.siteId).filter((x): x is string => !!x))].slice(0, 10);
  const changedSites = changedIds.length
    ? await db
        .select({ id: schema.sites.id, name: siteName, slug: schema.sites.slug, status: schema.sites.status, ownerEmail: schema.users.email })
        .from(schema.sites)
        .leftJoin(schema.users, eq(schema.users.id, schema.sites.userId))
        .where(and(inArray(schema.sites.id, changedIds), realSite))
    : [];
  // MRR: plan price per month (yearly plans counted at their monthly equivalent) + active add-ons.
  const planMrr = subs.reduce((sum, s) => {
    const p = plans.find((x) => x.id === s.planId);
    return sum + (p ? (s.interval === "yearly" ? p.yearlyPerMonth : p.monthly) : 0);
  }, 0);
  const addonMrr = addonRows.reduce((sum, r) => sum + r.price / 100, 0);
  return {
    customers: customers?.n ?? 0,
    newSignups: newSignups?.n ?? 0,
    activeSites: activeSites?.n ?? 0,
    totalSites: allSites?.n ?? 0,
    addonsActive: addonsActive?.n ?? 0,
    mrr: Math.round(planMrr + addonMrr),
    latest: latest.map((u) => ({ id: u.id, email: u.email, name: u.name, createdAt: iso(u.createdAt)!, verified: !!u.emailVerifiedAt })),
    pending: pending.map((p) => ({ ...p, updatedAt: iso(p.updatedAt)! })),
    liveChanges: changedIds.flatMap((id) => {
      const site = changedSites.find((x) => x.id === id);
      const at = changes.find((c) => c.siteId === id)!.at;
      return site ? [{ ...site, changedAt: iso(at)! }] : [];
    }),
  };
});

/* ---------- Customers ---------- */

export const adminListCustomers = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(100).default(""), page, status: z.enum(["alle", "aktive", "deaktiverede", "ubekraeftede"]).default("alle"), test: z.boolean().default(false) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const where: SQL[] = [eq(schema.users.role, "customer")];
    if (!data.test) where.push(realAccount);
    if (data.q) where.push(or(ilike(schema.users.email, `%${data.q}%`), ilike(schema.users.name, `%${data.q}%`), ilike(schema.users.company, `%${data.q}%`))!);
    if (data.status === "aktive") where.push(isNull(schema.users.disabledAt));
    if (data.status === "deaktiverede") where.push(isNotNull(schema.users.disabledAt));
    if (data.status === "ubekraeftede") where.push(isNull(schema.users.emailVerifiedAt));
    const cond = and(...where);
    const sitesCount = db.select({ userId: schema.sites.userId, n: count().as("n") }).from(schema.sites).groupBy(schema.sites.userId).as("sc");
    const [rows, [total]] = await Promise.all([
      db
        .select({ u: schema.users, sites: sitesCount.n })
        .from(schema.users)
        .leftJoin(sitesCount, eq(sitesCount.userId, schema.users.id))
        .where(cond)
        .orderBy(desc(schema.users.createdAt))
        .limit(PAGE_SIZE)
        .offset((data.page - 1) * PAGE_SIZE),
      db.select({ n: count() }).from(schema.users).where(cond),
    ]);
    return {
      total: total?.n ?? 0,
      pageSize: PAGE_SIZE,
      rows: rows.map(({ u, sites }) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        company: u.company,
        sites: Number(sites ?? 0),
        verified: !!u.emailVerifiedAt,
        disabled: !!u.disabledAt,
        createdAt: iso(u.createdAt)!,
        lastLoginAt: iso(u.lastLoginAt),
      })),
    };
  });

export const adminGetCustomer = createServerFn({ method: "GET" })
  .validator(z.object({ id: uuid }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, data.id), eq(schema.users.role, "customer")));
    if (!u) throw new HttpError(404, "Kunden findes ikke.");
    const [sites, subs, addons, log] = await Promise.all([
      db.select().from(schema.sites).where(eq(schema.sites.userId, u.id)).orderBy(desc(schema.sites.updatedAt)),
      db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, u.id)).orderBy(desc(schema.subscriptions.createdAt)),
      db.select({ ua: schema.userAddons, a: schema.addons }).from(schema.userAddons).innerJoin(schema.addons, eq(schema.addons.id, schema.userAddons.addonId)).where(eq(schema.userAddons.userId, u.id)),
      db.select().from(schema.auditLog).where(or(eq(schema.auditLog.actorId, u.id), eq(schema.auditLog.targetId, u.id), eq(schema.auditLog.impersonatedUserId, u.id))).orderBy(desc(schema.auditLog.createdAt)).limit(20),
    ]);
    return {
      user: { id: u.id, email: u.email, name: u.name, company: u.company, phone: u.phone, verified: !!u.emailVerifiedAt, disabled: !!u.disabledAt, locked: !!u.lockedUntil && u.lockedUntil > new Date(), createdAt: iso(u.createdAt)!, lastLoginAt: iso(u.lastLoginAt) },
      sites: sites.map((s) => ({ id: s.id, slug: s.slug, status: s.status, templateId: s.templateId, customDomain: s.customDomain, updatedAt: iso(s.updatedAt)! })),
      subscriptions: subs.map((s) => ({ id: s.id, planId: s.planId, status: s.status, interval: s.interval, currentPeriodEnd: iso(s.currentPeriodEnd), manual: !s.stripeSubscriptionId })),
      plans: (await getAllSettings())["pricing.plans"].map((p) => ({ id: p.id, name: p.name, monthly: p.monthly, yearlyPerMonth: p.yearlyPerMonth })),
      addons: addons.map(({ ua, a }) => ({ id: a.id, name: a.name, status: ua.status, activatedAt: iso(ua.activatedAt)! })),
      log: log.map((l) => ({ id: l.id, action: l.action, createdAt: iso(l.createdAt)!, metadata: json(l.metadata) })),
    };
  });

// Gives a customer a plan by hand (no Stripe): for testing, and for customers who pay another way.
// The current subscription ends and the new one is active at once; "none" just ends it.
export const adminSetSubscription = createServerFn({ method: "POST" })
  .validator(z.object({ id: uuid, planId: z.string().max(30).nullable(), interval: z.enum(["monthly", "yearly"]) }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.id, data.id), eq(schema.users.role, "customer")));
    if (!u) throw new HttpError(404, "Kunden findes ikke.");
    if (data.planId && !(await getAllSettings())["pricing.plans"].some((p) => p.id === data.planId)) throw new HttpError(400, "Planen findes ikke.");
    await db.transaction(async (tx) => {
      await tx.update(schema.subscriptions).set({ status: "canceled", updatedAt: new Date() }).where(and(eq(schema.subscriptions.userId, u.id), ne(schema.subscriptions.status, "canceled")));
      if (data.planId) {
        const end = new Date();
        if (data.interval === "yearly") end.setFullYear(end.getFullYear() + 1);
        else end.setMonth(end.getMonth() + 1);
        await tx.insert(schema.subscriptions).values({ userId: u.id, planId: data.planId, status: "active", interval: data.interval, currentPeriodEnd: end });
      }
    });
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "subscription.set_manually", targetType: "user", targetId: u.id, metadata: { planId: data.planId, interval: data.interval }, ip: requestInfo().ip });
    return { ok: true };
  });

export const adminSetCustomerDisabled = createServerFn({ method: "POST" })
  .validator(z.object({ id: uuid, disabled: z.boolean() }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    await db
      .update(schema.users)
      .set({ disabledAt: data.disabled ? new Date() : null, updatedAt: new Date() })
      .where(and(eq(schema.users.id, data.id), eq(schema.users.role, "customer")));
    // A deactivated customer is logged out everywhere at once.
    if (data.disabled) await destroyAllSessions(data.id);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: data.disabled ? "customer.disabled" : "customer.enabled", targetType: "user", targetId: data.id, ip: requestInfo().ip });
    return { ok: true };
  });

export const adminSendPasswordReset = createServerFn({ method: "POST" })
  .validator(z.object({ id: uuid }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, data.id), eq(schema.users.role, "customer")));
    if (!u) throw new HttpError(404, "Kunden findes ikke.");
    await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, u.id));
    await requestPasswordReset(u.email);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "customer.password_reset_sent", targetType: "user", targetId: u.id, ip: requestInfo().ip });
    return { ok: true, email: u.email };
  });

// "Log ind som kunde". The admin and the portal live on different hosts in production,
// so the admin gets a link with a one-minute handoff token; the portal exchanges it for
// its own session cookie (see portalClaimImpersonation in functions/portal.ts).
export const adminImpersonate = createServerFn({ method: "POST" })
  .validator(z.object({ id: uuid }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    const [u] = await db.select().from(schema.users).where(and(eq(schema.users.id, data.id), eq(schema.users.role, "customer")));
    if (!u || u.disabledAt) throw new HttpError(400, "Kunden findes ikke eller er deaktiveret.");
    const token = await createSession(u.id, "portal", requestInfo(), admin.id, IMPERSONATION_HANDOFF_MS);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "admin.impersonation_started", targetType: "user", targetId: u.id, impersonatedUserId: u.id, ip: requestInfo().ip });
    return { url: portalUrl(`/som-kunde?token=${encodeURIComponent(token)}`) };
  });

/* ---------- Websites ---------- */

export const adminListSites = createServerFn({ method: "GET" })
  .validator(z.object({ q: z.string().max(100).default(""), page, status: z.enum(["alle", "draft", "published-pending", "published"]).default("alle"), test: z.boolean().default(false) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const where: SQL[] = [];
    if (!data.test) where.push(realSite);
    if (data.q) where.push(or(ilike(schema.sites.slug, `%${data.q}%`), ilike(schema.sites.customDomain, `%${data.q}%`), ilike(schema.users.email, `%${data.q}%`))!);
    if (data.status !== "alle") where.push(eq(schema.sites.status, data.status));
    const cond = where.length ? and(...where) : undefined;
    const [rows, [total]] = await Promise.all([
      db
        .select({ s: schema.sites, email: schema.users.email })
        .from(schema.sites)
        .leftJoin(schema.users, eq(schema.users.id, schema.sites.userId))
        .where(cond)
        .orderBy(desc(schema.sites.updatedAt))
        .limit(PAGE_SIZE)
        .offset((data.page - 1) * PAGE_SIZE),
      db.select({ n: count() }).from(schema.sites).leftJoin(schema.users, eq(schema.users.id, schema.sites.userId)).where(cond),
    ]);
    return {
      total: total?.n ?? 0,
      pageSize: PAGE_SIZE,
      rows: rows.map(({ s, email }) => ({
        id: s.id,
        name: (s.data as { business?: { name?: string } }).business?.name ?? s.slug,
        slug: s.slug,
        customDomain: s.customDomain,
        status: s.status,
        templateId: s.templateId,
        ownerId: s.userId,
        ownerEmail: email,
        updatedAt: iso(s.updatedAt)!,
        publishedAt: iso(s.publishedAt),
      })),
    };
  });

export const adminSetSiteStatus = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64), status: z.enum(["draft", "published-pending", "published"]) }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    forgetSites();
    await db
      .update(schema.sites)
      .set({ status: data.status, publishedAt: data.status === "published" ? new Date() : null, updatedAt: new Date() })
      .where(eq(schema.sites.id, data.id));
    // Messages and bookings made while the owner tested the site go when it is published.
    if (data.status === "published") await deleteTestData(data.id);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "site.status_changed", targetType: "site", targetId: data.id, metadata: { status: data.status }, ip: requestInfo().ip });
    return { ok: true };
  });

/* ---------- Subscriptions and add-ons ---------- */

export const adminListAddons = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const db = await getDb();
  const [addons, holders, subs] = await Promise.all([
    db.select().from(schema.addons).orderBy(asc(schema.addons.name)),
    db
      .select({ ua: schema.userAddons, email: schema.users.email, name: schema.users.name })
      .from(schema.userAddons)
      .innerJoin(schema.users, eq(schema.users.id, schema.userAddons.userId))
      .orderBy(desc(schema.userAddons.activatedAt)),
    db
      .select({ s: schema.subscriptions, email: schema.users.email })
      .from(schema.subscriptions)
      .innerJoin(schema.users, eq(schema.users.id, schema.subscriptions.userId))
      .orderBy(desc(schema.subscriptions.createdAt))
      .limit(200),
  ]);
  return {
    addons: addons.map((a) => ({ id: a.id, name: a.name, description: a.description, monthlyPriceOre: a.monthlyPriceOre, active: a.active, stripePriceId: a.stripePriceId })),
    holders: holders.map(({ ua, email, name }) => ({ userId: ua.userId, addonId: ua.addonId, status: ua.status, email, name, activatedAt: iso(ua.activatedAt)! })),
    subscriptions: subs.map(({ s, email }) => ({ id: s.id, userId: s.userId, email, planId: s.planId, status: s.status, interval: s.interval, currentPeriodEnd: iso(s.currentPeriodEnd) })),
  };
});

export const adminUpdateAddon = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().regex(/^[a-z0-9_]{2,40}$/),
      name: z.string().trim().min(1).max(80),
      description: z.string().trim().max(400),
      monthlyPriceOre: z.number().int().min(0).max(10_000_000),
      active: z.boolean(),
      stripePriceId: z.string().trim().max(100).nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    await db
      .insert(schema.addons)
      .values(data)
      .onConflictDoUpdate({ target: schema.addons.id, set: { name: data.name, description: data.description, monthlyPriceOre: data.monthlyPriceOre, active: data.active, stripePriceId: data.stripePriceId } });
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "addon.updated", targetType: "addon", targetId: data.id, metadata: data, ip: requestInfo().ip });
    return { ok: true };
  });

export const adminSetCustomerAddon = createServerFn({ method: "POST" })
  .validator(z.object({ userId: uuid, addonId: z.string().max(40), active: z.boolean() }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const db = await getDb();
    if (data.active) {
      await db
        .insert(schema.userAddons)
        .values({ userId: data.userId, addonId: data.addonId, status: "active" })
        .onConflictDoUpdate({ target: [schema.userAddons.userId, schema.userAddons.addonId], set: { status: "active", activatedAt: new Date(), canceledAt: null } });
    } else {
      await db
        .update(schema.userAddons)
        .set({ status: "canceled", canceledAt: new Date() })
        .where(and(eq(schema.userAddons.userId, data.userId), eq(schema.userAddons.addonId, data.addonId)));
    }
    await audit({ actorId: admin.id, actorRole: "superadmin", action: data.active ? "addon.granted" : "addon.revoked", targetType: "user", targetId: data.userId, metadata: { addonId: data.addonId }, ip: requestInfo().ip });
    return { ok: true };
  });

/* ---------- Settings ---------- */

export const adminGetSettings = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return { values: await getAllSettings(), defaults: DEFAULT_SETTINGS };
});

export const adminUpdateSetting = createServerFn({ method: "POST" })
  .validator(z.object({ key: z.enum(SETTING_KEYS), value: z.unknown() }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    // Each key has its own schema, so a typo in the admin can never break the portal.
    const parsed = SETTING_SCHEMAS[data.key].safeParse(data.value);
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues.map((i) => i.message).join(" ") };
    await setSetting(data.key, parsed.data as never, admin.id);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "settings.updated", targetType: "setting", targetId: data.key, ip: requestInfo().ip });
    return { ok: true as const };
  });

/* ---------- The NemWeb front page ---------- */

// Admin's changes are saved as a draft while they type; publishing makes it the front page.
export const adminPublishHome = createServerFn({ method: "POST" }).handler(async () => {
  const { user: admin } = await requireAdmin();
  const s = await getAllSettings();
  const draft = s["content.homeDraft"];
  if (draft) await setSetting("content.home", draft, admin.id);
  await setSetting("content.homeDraft", null, admin.id);
  // The extra pages are published together with the front page.
  const pages = s["content.pagesDraft"];
  if (pages) await setSetting("content.pages", pages, admin.id);
  await setSetting("content.pagesDraft", null, admin.id);
  await audit({ actorId: admin.id, actorRole: "superadmin", action: "home.published", targetType: "setting", targetId: "content.home", ip: requestInfo().ip });
  return { ok: true as const };
});

// A photo for the front page (e.g. a customer's portrait next to their quote).
export const adminUploadImage = createServerFn({ method: "POST" })
  .validator(z.object({ data: z.string().min(1).max(4_200_000), width: z.number().int().min(1).max(10000), height: z.number().int().min(1).max(10000) }))
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const res = await saveImage(admin.id, data.data, { width: data.width, height: data.height });
    return res.ok ? { ok: true as const, url: `/media/${res.id}` } : res;
  });

/* ---------- Audit log and e-mail outbox ---------- */

export const adminListAudit = createServerFn({ method: "GET" })
  .validator(z.object({ page, q: z.string().max(100).default("") }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const cond = data.q ? or(ilike(schema.auditLog.action, `%${data.q}%`), ilike(schema.users.email, `%${data.q}%`), ilike(schema.auditLog.targetId, `%${data.q}%`)) : undefined;
    const [rows, [total]] = await Promise.all([
      db
        .select({ l: schema.auditLog, actor: schema.users.email, actorName: schema.users.username })
        .from(schema.auditLog)
        .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.actorId))
        .where(cond)
        .orderBy(desc(schema.auditLog.createdAt))
        .limit(50)
        .offset((data.page - 1) * 50),
      db.select({ n: count() }).from(schema.auditLog).leftJoin(schema.users, eq(schema.users.id, schema.auditLog.actorId)).where(cond),
    ]);
    return {
      total: total?.n ?? 0,
      pageSize: 50,
      rows: rows.map(({ l, actor, actorName }) => ({
        id: l.id,
        createdAt: iso(l.createdAt)!,
        actor: actorName ?? actor ?? "System",
        actorRole: l.actorRole,
        action: l.action,
        targetType: l.targetType,
        targetId: l.targetId,
        impersonated: !!l.impersonatedUserId,
        ip: l.ip,
        metadata: json(l.metadata),
      })),
    };
  });

export const adminListEmails = createServerFn({ method: "GET" })
  .validator(z.object({ page }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const rows = await db.select().from(schema.emailOutbox).orderBy(desc(schema.emailOutbox.createdAt)).limit(30).offset((data.page - 1) * 30);
    return rows.map((m) => ({
      id: m.id,
      to: m.to,
      subject: m.subject,
      status: m.status,
      error: m.error,
      createdAt: iso(m.createdAt)!,
      // Sent mails can contain live login links; only mails that were never sent are shown in full.
      text: m.status === "logged" ? m.text : null,
    }));
  });

/* ---------- Database viewer (read-only) ---------- */

export const adminDbTables = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return listTables();
});

export const adminDbQuery = createServerFn({ method: "GET" })
  .validator(
    z.object({
      table: z.enum(TABLE_NAMES),
      page,
      sort: z.string().max(60).optional(),
      dir: z.enum(["asc", "desc"]).default("desc"),
      q: z.string().max(100).default(""),
    }),
  )
  .handler(async ({ data }) => {
    const { user: admin } = await requireAdmin();
    const result = await queryTable(data);
    await audit({ actorId: admin.id, actorRole: "superadmin", action: "database.viewed", targetType: "table", targetId: data.table, ip: requestInfo().ip });
    return result;
  });

/* ---------- Google module for NemWeb's own pages ---------- */

// NemWeb's own SEO check (front page with history, and each extra page), the visitors on
// nemweb.dk, and every real customer site's SEO score and visitors, so admin can help.
export const adminGoogle = createServerFn({ method: "GET" })
  .validator(z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).default(30) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const db = await getDb();
    const settings = await getAllSettings();
    const home = withHomeDefaults(settings["content.home"]);
    const report = homeSeo(home);
    const [history, stats, visits, siteRows, reviewRows] = await Promise.all([
      keepScan(null, report),
      siteStats(null, data.days),
      visitorsPerSite(),
      db
        .select({ s: schema.sites, email: schema.users.email })
        .from(schema.sites)
        .leftJoin(schema.users, eq(schema.users.id, schema.sites.userId))
        .where(and(ne(schema.sites.status, "draft"), realSite)),
      db.select({ siteId: schema.reviews.siteId, n: count() }).from(schema.reviews).where(eq(schema.reviews.hidden, false)).groupBy(schema.reviews.siteId),
    ]);
    const customers = siteRows
      .map(({ s, email }) => {
        const site = rowToSite(s);
        const r = seoReport(site, { reviews: reviewRows.find((x) => x.siteId === s.id)?.n ?? 0, published: s.status === "published" });
        return { id: s.id, name: site.business.name, slug: s.slug, status: s.status, ownerId: s.userId, ownerEmail: email, score: r.score, todo: r.checks.filter((c) => c.status === "bad").length, visitors: visits.get(s.id) ?? 0 };
      })
      .sort((a, b) => a.score - b.score);
    return {
      home: { report, history },
      pages: settings["content.pages"].map((p) => ({ id: p.id, title: p.title, slug: p.slug, score: pageSeo(p, home).score })),
      stats,
      customers,
    };
  });

// "Skriv det for mig" for NemWeb's own pages (Admin → Forside → Google): title and description,
// questions and answers, and descriptions of the pictures. Reads the page as it is in the
// editor (the draft); the editor puts the answer in, where Fortryd takes it back.
const ADMIN_AI_PER_HOUR = 30;
export const adminSeoAi = createServerFn({ method: "POST" })
  .validator(z.object({ kind: z.enum(["meta", "faq", "alts"]), home: homeContentSchema, page: pageSchema.nullable() }))
  .handler(async ({ data }): Promise<{ ok: true; result: SeoAiResult } | { ok: false; error: string }> => {
    const { user } = await requireAdmin();
    if (!aiEnabled()) return { ok: false, error: "AI er ikke slået til. Sæt ANTHROPIC_API_KEY på Render." };
    const db = await getDb();
    const [used] = await db.select({ n: count() }).from(schema.auditLog).where(and(eq(schema.auditLog.action, "ai.seo_admin"), gte(schema.auditLog.createdAt, new Date(Date.now() - 3600_000))));
    if ((used?.n ?? 0) >= ADMIN_AI_PER_HOUR) return { ok: false, error: "Mange AI-tekster den seneste time. Prøv igen lidt senere." };
    await audit({ actorId: user.id, actorRole: "superadmin", action: "ai.seo_admin", metadata: { kind: data.kind, page: data.page?.slug ?? "/" } });
    const { home, page } = data;
    const seo = page ? page.seo : home.seo;
    const faqs = page ? page.blocks.flatMap((b) => (b.type === "faq" ? b.items : [])) : home.faq.items;
    const undescribed = (page ? pageImages(page) : homeImages(home)).filter((u) => !home.imageAlts?.[u]?.trim()).slice(0, 10);
    const images = data.kind === "alts" ? await imagesForAi(undescribed) : [];
    if (data.kind === "alts" && !images.length) return { ok: false, error: "Der er ingen billeder uden beskrivelse." };
    const brief: SeoBrief = {
      brief: {
        name: "NemWeb",
        trade: "hjemmesider til små virksomheder",
        location: "Danmark",
        description: home.shell.about,
        difference: home.hero.bullets.join(". "),
        audience: "små danske virksomheder og selvstændige",
        services: home.steps.items.map((i) => ({ title: i.title, text: i.text })),
        visit: "comes-out", address: "", hours: "", cta: "contact", ownerFirstName: "",
      },
      keyword: seo.keyword ?? "",
      title: seo.title,
      description: seo.description,
      hero: { heading: page ? page.title : `${home.hero.title} ${home.hero.highlight}`, body: "" },
      sections: [],
      about: null,
      faq: faqs.map((i) => ({ q: i.q, a: i.a })),
      services: [],
      images,
    };
    const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s.trim());
    try {
      if (data.kind === "meta") {
        const r = await writeSeoFix("meta", brief);
        return { ok: true, result: { kind: "meta", title: clip(r.title, 60), description: clip(r.description, 155) } };
      }
      if (data.kind === "faq") {
        const r = await writeSeoFix("faq", brief);
        return { ok: true, result: { kind: "faq", items: r.items.filter((i) => i.q.trim() && i.a.trim()).slice(0, 5).map((i) => ({ q: clip(i.q, 150), a: clip(i.a, 800) })) } };
      }
      const r = await writeSeoFix("alts", brief);
      return { ok: true, result: { kind: "alts", alts: r.alts.flatMap((a) => { const img = images[a.index]; return img && a.alt.trim() ? [{ url: img.url, alt: clip(a.alt, 125) }] : []; }) } };
    } catch (e) {
      console.error("[ai] SEO-tekst (admin) kunne ikke skrives:", e instanceof Error ? e.message : e);
      return { ok: false, error: "Teksten kunne ikke skrives lige nu. Prøv igen om lidt." };
    }
  });
