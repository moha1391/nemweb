// Customer sites stored in the database. Every function takes the owner's user id and
// only ever touches that customer's rows.
import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "./db";
import { slugify, type Site } from "@/lib/site";
import { planModules, type ModuleId } from "@/lib/modules";
import { normalizeDesign } from "@/lib/design/dna";
import { importItemsAsReviews } from "./reviews";
import { getSetting } from "./settings";
import { withLock } from "./lock";
import { audit } from "./audit";
import { layout, publicBaseUrl, sendEmail } from "./email";
import { NO_PLAN } from "@/lib/plans";
import { forgetSites } from "./site-cache";

// The site document is rendered by our own components, so a loose structural check is
// enough to keep out garbage; the size cap keeps uploaded images within reason.
const MAX_SITE_BYTES = 8 * 1024 * 1024;
export const siteDocSchema = z
  .object({
    id: z.string().min(4).max(64),
    templateId: z.string().max(40),
    business: z.object({ name: z.string().min(1).max(120), industry: z.string().max(40) }).passthrough(),
    theme: z.object({}).passthrough(),
    sections: z.array(z.object({ id: z.string().max(64), type: z.string().max(40) }).passthrough()).max(40),
    pages: z.array(z.object({}).passthrough()).max(40),
    customPages: z
      .array(
        z
          .object({
            id: z.string().max(64),
            title: z.string().max(60),
            slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
            sections: z.array(z.object({ id: z.string().max(64), type: z.string().max(40) }).passthrough()).max(40),
          })
          .passthrough(),
      )
      .max(20)
      .optional(),
    seo: z.object({ slug: z.string().max(80) }).passthrough(),
  })
  .passthrough()
  .refine((s) => JSON.stringify(s).length <= MAX_SITE_BYTES, "Siden er for stor. Brug mindre billeder.");

type Status = "draft" | "published-pending" | "published";
type Row = typeof schema.sites.$inferSelect;

// The status column is the truth; the copy inside the document follows it.
export function rowToSite(row: Row): Site {
  const site = row.data as Site;
  return { ...site, id: row.id, theme: normalizeDesign(site.theme, row.id), status: row.status, seo: { ...site.seo, slug: row.slug } };
}

export async function uniqueSlug(base: string, exceptId?: string): Promise<string> {
  const db = await getDb();
  const root = slugify(base).slice(0, 50) || "min-side";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const [taken] = await db
      .select({ id: schema.sites.id })
      .from(schema.sites)
      .where(exceptId ? and(eq(schema.sites.slug, candidate), ne(schema.sites.id, exceptId)) : eq(schema.sites.slug, candidate));
    if (!taken) return candidate;
  }
  return `${root}-${crypto.randomUUID().slice(0, 6)}`;
}

export async function listOwnedSites(userId: string) {
  const db = await getDb();
  return db.select().from(schema.sites).where(eq(schema.sites.userId, userId)).orderBy(desc(schema.sites.updatedAt));
}

export async function getOwnedSite(userId: string, id: string): Promise<Row | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.sites).where(and(eq(schema.sites.id, id), eq(schema.sites.userId, userId)));
  return row ?? null;
}

export async function createOwnedSite(userId: string, site: Site): Promise<Row> {
  const db = await getDb();
  // A draft id from the browser is kept when free, so links keep working after import.
  const [clash] = await db.select({ id: schema.sites.id }).from(schema.sites).where(eq(schema.sites.id, site.id));
  const id = clash ? crypto.randomUUID().replace(/-/g, "").slice(0, 12) : site.id;
  const slug = await uniqueSlug(site.seo.slug || site.business.name);
  // Reviews typed into the draft move to the reviews table, which the portal manages.
  const testimonials = site.sections.find((s) => s.type === "testimonials");
  const sections = site.sections.map((s) => (s.type === "testimonials" ? { ...s, items: [] } : s));
  const [row] = await db
    .insert(schema.sites)
    .values({ id, userId, slug, templateId: site.templateId, status: "draft", data: { ...site, id, sections, status: "draft", seo: { ...site.seo, slug } } })
    .returning();
  await importItemsAsReviews(id, testimonials?.items ?? []);
  return row!;
}

// How many sites a customer may have, by status: what their plan includes (admin → Indstillinger
// → Planer), or one draft without a plan. Quality over quantity.
export interface Allowance {
  drafts: { used: number; allowed: number };
  live: { used: number; allowed: number };
  plan: string | null;
}
// The customer's current plan, if they have one that is not cancelled.
async function currentPlan(userId: string) {
  const db = await getDb();
  const [sub] = await db
    .select()
    .from(schema.subscriptions)
    .where(and(eq(schema.subscriptions.userId, userId), ne(schema.subscriptions.status, "canceled")))
    .orderBy(desc(schema.subscriptions.createdAt))
    .limit(1);
  return sub ? (await getSetting("pricing.plans")).find((p) => p.id === sub.planId) : undefined;
}

// A paying customer: one with a current plan.
export async function hasPlan(userId: string): Promise<boolean> {
  return !!(await currentPlan(userId));
}

// The editor modules the customer's plan includes; none without a plan.
export async function customerModules(userId: string): Promise<ModuleId[]> {
  return planModules(await currentPlan(userId));
}

export async function siteAllowance(userId: string): Promise<Allowance> {
  const db = await getDb();
  const plan = await currentPlan(userId);
  const limits = plan ?? NO_PLAN;
  const rows = await db.select({ status: schema.sites.status, n: sql<number>`count(*)::int` }).from(schema.sites).where(eq(schema.sites.userId, userId)).groupBy(schema.sites.status);
  const count = (s: Status) => rows.find((r) => r.status === s)?.n ?? 0;
  return {
    drafts: { used: count("draft"), allowed: Math.max(1, limits.drafts ?? 1) },
    live: { used: count("published") + count("published-pending"), allowed: Math.max(1, limits.liveSites ?? 1) },
    plan: plan?.name ?? null,
  };
}

export const DRAFTS_FULL = "Du har allerede det antal kladder, din plan giver. Ret i en af dem, slet en kladde, eller opgrader til en plan med flere.";
export const LIVE_FULL = "Din plan har ikke plads til flere udgivne hjemmesider. Opgrader til en plan med flere, eller skriv til os.";

export async function createSiteWithinAllowance(userId: string, site: Site): Promise<{ ok: true; row: Row } | { ok: false; error: string }> {
  return withLock(`sites:${userId}`, async () => {
    const a = await siteAllowance(userId);
    if (a.drafts.used >= a.drafts.allowed) return { ok: false as const, error: DRAFTS_FULL };
    return { ok: true as const, row: await createOwnedSite(userId, site) };
  });
}

// Customers may delete their own drafts. A site sent for publishing or live stays: taking it
// down goes through us. Reviews and messages for the site go with it (cascade).
export async function deleteOwnedDraft(userId: string, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const current = await getOwnedSite(userId, id);
  if (!current) return { ok: false, error: "Hjemmesiden findes ikke." };
  if (current.status !== "draft") return { ok: false, error: "Kun kladder kan slettes. Skriv til os, hvis siden skal tages ned." };
  const db = await getDb();
  await db.delete(schema.sites).where(and(eq(schema.sites.id, id), eq(schema.sites.userId, userId), eq(schema.sites.status, "draft")));
  return { ok: true };
}

// Customers may move a draft to "klar til udgivelse"; only an admin publishes.
export function saveOwnedSite(userId: string, site: Site): Promise<Row | null> {
  // The same lock as creating: a draft taking a live slot is counted one at a time.
  return withLock(`sites:${userId}`, () => saveOwnedSiteNow(userId, site));
}

async function saveOwnedSiteNow(userId: string, site: Site): Promise<Row | null> {
  const current = await getOwnedSite(userId, site.id);
  if (!current) return null;
  let status: Status = current.status;
  // Sending for publishing takes a live slot; without one the site stays a draft.
  if (current.status === "draft" && site.status === "published-pending") {
    const a = await siteAllowance(userId);
    if (a.live.used < a.live.allowed) status = "published-pending";
  }
  const slug = site.seo.slug && site.seo.slug !== current.slug ? await uniqueSlug(site.seo.slug, current.id) : current.slug;
  const db = await getDb();
  const [row] = await db
    .update(schema.sites)
    .set({ data: { ...site, seo: { ...site.seo, slug } }, slug, status, templateId: site.templateId, updatedAt: new Date() })
    .where(and(eq(schema.sites.id, site.id), eq(schema.sites.userId, userId)))
    .returning();
  forgetSites();
  // A live site changes straight away; the owner of NemWeb hears about it and can take it down.
  if (row && current.status === "published" && JSON.stringify(current.data) !== JSON.stringify(row.data)) await noteLiveChange(userId, row);
  return row ?? null;
}

// One note and one mail per site and hour, however many small edits are saved.
async function noteLiveChange(userId: string, row: Row) {
  const db = await getDb();
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.action, "site.live_changed"), eq(schema.auditLog.targetId, row.id), gt(schema.auditLog.createdAt, new Date(Date.now() - 3600_000))));
  if (recent?.n) return;
  await audit({ actorId: userId, actorRole: "customer", action: "site.live_changed", targetType: "site", targetId: row.id });
  const [admin] = await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.role, "superadmin")).limit(1);
  if (!admin) return;
  const name = (row.data as Site).business?.name ?? row.slug;
  const url = `${publicBaseUrl()}/site/${row.slug}`;
  await sendEmail({
    to: admin.email,
    subject: `${name} har ændret sin udgivne side`,
    template: "site_live_changed",
    text: `${name} har ændret sin udgivne hjemmeside. Se den her: ${url}\n\nEr der noget galt, kan du tage den offline i admin under Websites.`,
    html: layout(`${name} har ændret sin side`, [`${name} har ændret sin udgivne hjemmeside.`, "Er der noget galt, kan du tage den offline i admin under Websites."], { label: "Se siden", url }),
  });
}

export async function getPublishedSite(slug: string): Promise<Site | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.sites).where(and(eq(schema.sites.slug, slug), eq(schema.sites.status, "published")));
  return row ? rowToSite(row) : null;
}
