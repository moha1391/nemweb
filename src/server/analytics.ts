// Visitor statistics for published customer sites (the Google module), without cookies: nothing
// is stored in the visitor's browser and no IP address is saved. A visitor is a hash of IP,
// browser and today's random salt; the salt is deleted the day after, so the hashes can never be
// traced back to anyone. That is also why no cookie consent is needed for it.
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm";
import { getDb, schema } from "./db";
import { seoReport, type SeoReport } from "@/lib/seo";
import type { Site } from "@/lib/site";

export type HitKind = (typeof schema.siteHitKindEnum.enumValues)[number];
export type Source = "search" | "social" | "direct" | "other";

const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|startpage|qwant|brave)\./;
const SOCIAL = /(^|\.)(facebook|fb|instagram|linkedin|lnkd|tiktok|pinterest|twitter|x|t|youtube|snapchat|reddit|messenger|threads)\.(com|co|net|me)$/;

// Where the visitor came from: only the referring host is kept, never the full address.
export function classifyReferrer(referrer: string | undefined | null, ownHost?: string): { source: Source; host: string | null } {
  if (!referrer) return { source: "direct", host: null };
  let host: string;
  try {
    host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return { source: "direct", host: null };
  }
  if (!host || (ownHost && host === ownHost.replace(/^www\./, ""))) return { source: "direct", host: null };
  if (SEARCH.test(host)) return { source: "search", host };
  if (SOCIAL.test(host) || host === "l.facebook.com" || host === "lm.facebook.com") return { source: "social", host };
  return { source: "other", host };
}

export function deviceFrom(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|android/i.test(ua)) return "mobile";
  return "desktop";
}

// Search engines, link previews, monitors and headless browsers are not visitors.
export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http/i.test(ua);

const today = () => new Date().toISOString().slice(0, 10);

async function saltFor(day: string): Promise<string> {
  const db = await getDb();
  const [row] = await db.select().from(schema.analyticsSalts).where(eq(schema.analyticsSalts.day, day));
  if (row) return row.salt;
  // A new day: forget yesterday's salt, and delete statistics older than 13 months.
  await db.delete(schema.analyticsSalts).where(lt(schema.analyticsSalts.day, day));
  await pruneHits().catch(() => {});
  await db.insert(schema.analyticsSalts).values({ day, salt: randomBytes(32).toString("hex") }).onConflictDoNothing();
  const [again] = await db.select().from(schema.analyticsSalts).where(eq(schema.analyticsSalts.day, day));
  return again!.salt;
}

export async function visitorHash(siteId: string, ip: string, ua: string, day = today()): Promise<string> {
  return createHash("sha256").update(`${await saltFor(day)}|${siteId}|${ip}|${ua}`).digest("hex").slice(0, 16);
}

// A visitor sends at most this many hits per site per hour; the rest are ignored (no flooding).
const LIMIT = 120;
const recent = new Map<string, { n: number; until: number }>();
function flooding(key: string): boolean {
  const now = Date.now();
  const r = recent.get(key);
  if (!r || r.until < now) {
    if (recent.size > 50_000) recent.clear();
    recent.set(key, { n: 1, until: now + 3600_000 });
    return false;
  }
  r.n += 1;
  return r.n > LIMIT;
}

export interface HitInput {
  slug: string;
  kind: HitKind;
  path: string;
  referrer?: string | undefined;
}

// Records a hit on a published site. Returns false when it is not counted (bot, unknown site, flood).
export async function recordHit(input: HitInput, ip: string | null, ua: string): Promise<boolean> {
  if (isBot(ua) || !ip) return false;
  const db = await getDb();
  const [site] = await db.select({ id: schema.sites.id }).from(schema.sites).where(and(eq(schema.sites.slug, input.slug), eq(schema.sites.status, "published")));
  if (!site) return false;
  const visitor = await visitorHash(site.id, ip, ua);
  if (flooding(`${site.id}:${visitor}`)) return false;
  const { source, host } = classifyReferrer(input.referrer);
  // Only the page's own path on the site, never query strings (they may hold personal data).
  const path = (input.path.split(/[?#]/)[0] || "/").slice(0, 200);
  await db.insert(schema.siteHits).values({ siteId: site.id, kind: input.kind, path, source, referrer: host, device: deviceFrom(ua), visitor });
  return true;
}

// A hit on one of NemWeb's own pages (nemweb.dk): a view, the guide opened, an account made, a mail.
export async function recordNemwebHit(input: Omit<HitInput, "slug">, ip: string | null, ua: string): Promise<boolean> {
  if (isBot(ua) || !ip) return false;
  const db = await getDb();
  const visitor = await visitorHash("nemweb", ip, ua);
  if (flooding(`nemweb:${visitor}`)) return false;
  const { source, host } = classifyReferrer(input.referrer);
  const path = (input.path.split(/[?#]/)[0] || "/").slice(0, 200);
  await db.insert(schema.siteHits).values({ siteId: null, kind: input.kind, path, source, referrer: host, device: deviceFrom(ua), visitor });
  return true;
}

export interface SiteStats {
  days: { day: string; views: number; visitors: number }[];
  visitors: number;
  views: number;
  // The same number of days before, to compare.
  previousVisitors: number;
  actions: Record<Exclude<HitKind, "view">, number>;
  sources: Record<Source, number>;
  referrers: { host: string; visitors: number }[];
  pages: { path: string; views: number }[];
  devices: Record<"mobile" | "tablet" | "desktop", number>;
}

// The numbers for the last `days` days (Danish days), for the module's statistics; a null site
// is NemWeb's own pages.
export async function siteStats(siteId: string | null, days = 30): Promise<SiteStats> {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86400_000);
  const before = new Date(Date.now() - 2 * days * 86400_000);
  const h = schema.siteHits;
  const ofSite = siteId ? eq(h.siteId, siteId) : isNull(h.siteId);
  const where = and(ofSite, gte(h.createdAt, since));
  const views = and(where, eq(h.kind, "view"));
  const dayCol = sql<string>`to_char(${h.createdAt} at time zone 'Europe/Copenhagen', 'YYYY-MM-DD')`;
  const [perDay, [totals], [prev], kinds, entries, pages, devices] = await Promise.all([
    db.select({ day: dayCol, views: sql<number>`count(*)::int`, visitors: sql<number>`count(distinct ${h.visitor})::int` }).from(h).where(views).groupBy(dayCol),
    db.select({ views: sql<number>`count(*)::int`, visitors: sql<number>`count(distinct (${h.visitor}, ${dayCol}))::int` }).from(h).where(views),
    db.select({ visitors: sql<number>`count(distinct (${h.visitor}, ${dayCol}))::int` }).from(h).where(and(ofSite, eq(h.kind, "view"), gte(h.createdAt, before), lt(h.createdAt, since))),
    db.select({ kind: h.kind, n: sql<number>`count(distinct (${h.visitor}, ${dayCol}))::int` }).from(h).where(and(where, ne(h.kind, "view"))).groupBy(h.kind),
    // Where a visit came from is where the visitor came from first that day; the next pages
    // they open on the site have no outside referrer.
    db
      .selectDistinctOn([h.visitor, dayCol], { source: h.source, host: h.referrer })
      .from(h)
      .where(views)
      .orderBy(h.visitor, dayCol, h.createdAt),
    db.select({ path: h.path, n: sql<number>`count(*)::int` }).from(h).where(views).groupBy(h.path).orderBy(desc(sql`2`)).limit(8),
    db.select({ device: h.device, n: sql<number>`count(distinct (${h.visitor}, ${dayCol}))::int` }).from(h).where(views).groupBy(h.device),
  ]);
  // Every day in the period, also the ones without visitors.
  const fmt = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" });
  const list: SiteStats["days"] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = fmt.format(new Date(Date.now() - i * 86400_000));
    const row = perDay.find((r) => r.day === day);
    list.push({ day, views: row?.views ?? 0, visitors: row?.visitors ?? 0 });
  }
  const tally = (keys: string[]) => [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())];
  const sources = tally(entries.map((e) => e.source)).map(([source, n]) => ({ source, n }));
  const refs = tally(entries.flatMap((e) => (e.host ? [e.host] : [])))
    .map(([host, n]) => ({ host, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  const count = <K extends string>(rows: { key: string | null; n: number }[], keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, rows.find((r) => r.key === k)?.n ?? 0])) as Record<K, number>;
  return {
    days: list,
    visitors: totals?.visitors ?? 0,
    views: totals?.views ?? 0,
    previousVisitors: prev?.visitors ?? 0,
    actions: count(kinds.map((k) => ({ key: k.kind, n: k.n })), ["call", "booking", "form", "email", "directions", "start", "signup"] as const),
    sources: count(sources.map((s) => ({ key: s.source, n: s.n })), ["search", "social", "direct", "other"] as const),
    referrers: refs.map((r) => ({ host: r.host, visitors: r.n })),
    pages: pages.map((p) => ({ path: p.path, views: p.n })),
    devices: count(devices.map((d) => ({ key: d.device, n: d.n })), ["mobile", "tablet", "desktop"] as const),
  };
}

// Statistics older than 13 months are deleted (enough to compare with the same month last year).
export async function pruneHits() {
  const db = await getDb();
  await db.delete(schema.siteHits).where(lt(schema.siteHits.createdAt, new Date(Date.now() - 396 * 86400_000)));
}

/* ---------- SEO scans ---------- */

export interface ScanEntry {
  id: string;
  score: number;
  keyword: string | null;
  createdAt: string;
  checks: { id: string; status: string; title: string }[];
}

// Runs the SEO check on the stored site and keeps it in the history when something changed
// (or a day has passed), so the history shows progress without a row for every visit.
export async function scanSite(site: Site, ctx: { reviews: number; published: boolean }): Promise<{ report: SeoReport; history: ScanEntry[] }> {
  const report = seoReport(site, ctx);
  return { report, history: await keepScan(site.id, report) };
}

// The same for NemWeb's own front page (site null).
export async function keepScan(siteId: string | null, report: SeoReport): Promise<ScanEntry[]> {
  const db = await getDb();
  const s = schema.seoScans;
  const ofSite = siteId ? eq(s.siteId, siteId) : isNull(s.siteId);
  const [last] = await db.select().from(s).where(ofSite).orderBy(desc(s.createdAt)).limit(1);
  const checks = report.checks.map((c) => ({ id: c.id, status: c.status, title: c.title }));
  const changed = !last || last.score !== report.score || (last.keyword ?? "") !== report.keyword || Date.now() - last.createdAt.getTime() > 86400_000;
  if (changed) await db.insert(s).values({ siteId, score: report.score, keyword: report.keyword || null, checks });
  const rows = await db.select().from(s).where(ofSite).orderBy(desc(s.createdAt)).limit(30);
  return rows.map((r) => ({ id: r.id, score: r.score, keyword: r.keyword, createdAt: r.createdAt.toISOString(), checks: r.checks as ScanEntry["checks"] }));
}

// Visitors the last 30 days per customer site, for admin's overview.
export async function visitorsPerSite(): Promise<Map<string, number>> {
  const db = await getDb();
  const h = schema.siteHits;
  const dayCol = sql<string>`to_char(${h.createdAt} at time zone 'Europe/Copenhagen', 'YYYY-MM-DD')`;
  const rows = await db
    .select({ siteId: h.siteId, n: sql<number>`count(distinct (${h.visitor}, ${dayCol}))::int` })
    .from(h)
    .where(and(sql`${h.siteId} is not null`, eq(h.kind, "view"), gte(h.createdAt, new Date(Date.now() - 30 * 86400_000))))
    .groupBy(h.siteId);
  return new Map(rows.map((r) => [r.siteId!, r.n]));
}
