// Public configuration read by the marketing pages and the wizard. Contains no secrets.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getAllSettings, getSetting } from "@/server/settings";
import { logConsent } from "@/server/consent";
import { submitContact } from "@/server/contact";
import { bookingOpen } from "@/server/booking";
import { cardPhotos, showcasePhotos } from "@/server/card-photos";
import { tradeById } from "@/lib/trades";
import { withHomeDefaults } from "@/lib/home-content";
import { marketingMenu } from "@/lib/marketing-pages";
import { requestInfo } from "@/server/request";
import { recordHit, recordNemwebHit } from "@/server/analytics";
import { publicBaseUrl } from "@/server/email";
import { cachedSite } from "@/server/site-cache";
import { getPublishedSite } from "@/server/sites";
import { listSiteReviews } from "@/server/reviews";
import { STOCK_QUERIES, searchStock, stockEnabled, trackDownload } from "@/server/stock";
import { anonymizeIp } from "@/server/consent";
import { aiEnabled } from "@/server/ai";

export const getPublicConfig = createServerFn({ method: "GET" }).handler(async () => {
  const s = await getAllSettings();
  return {
    plans: s["pricing.plans"],
    templateOverrides: s["templates.overrides"],
    home: withHomeDefaults(s["content.home"]),
    features: { signup: s["features.signup"], reviews: s["features.reviews"] },
    cookiePolicyVersion: s["cookies.policyVersion"],
    stockPhotos: stockEnabled(),
    aiTexts: aiEnabled(),
    // Photos for the example sites, where the admin has not chosen any (one new search per visit at most).
    showcasePhotos: await showcasePhotos(Object.keys(STOCK_QUERIES), 1).catch(() => ({})),
  };
});

// Stock photo search for the wizard and the editor. Public (the wizard runs before
// login), so each network gets a modest number of searches; results are cached.
// Unsplash allows 50 requests an hour on a demo key, so one network may not use them all.
const searches = new Map<string, number[]>();
const SEARCHES_PER_HOUR = 20;

function allowStockCall(): boolean {
  const ip = anonymizeIp(requestInfo().ip ?? "ukendt");
  const now = Date.now();
  if (searches.size > 5000) for (const [k, v] of searches) if (!v.some((t) => now - t < 3600_000)) searches.delete(k);
  const recent = (searches.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= SEARCHES_PER_HOUR) return false;
  searches.set(ip, [...recent, now]);
  return true;
}

export const searchStockPhotos = createServerFn({ method: "GET" })
  .validator(z.object({ query: z.string().trim().max(80).optional(), industry: z.string().max(40).optional(), page: z.number().int().min(1).max(10).optional() }))
  .handler(async ({ data }) => {
    if (!stockEnabled()) return { ok: false as const, error: "Fotobanken er ikke slået til." };
    if (!allowStockCall()) return { ok: false as const, error: "Du har søgt mange gange. Prøv igen om lidt." };
    // "industry" may also be a trade (src/lib/trades.ts), which has a more precise search.
    const query = data.query || tradeById(data.industry)?.q || STOCK_QUERIES[data.industry ?? ""] || "small business";
    try {
      return { ok: true as const, query, photos: await searchStock(query, data.page ?? 1) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Fotobanken svarede ikke." };
    }
  });

// One of NemWeb's own extra pages (e.g. /om-os), as published.
export const getMarketingPage = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().min(1).max(60) }))
  .handler(async ({ data }) => (await getSetting("content.pages")).find((p) => p.slug === data.slug) ?? null);

// Links to those pages for NemWeb's menu (the ones marked for it) and footer (all of them).
export const getMarketingMenu = createServerFn({ method: "GET" }).handler(async () => {
  const [pages, home] = await Promise.all([getSetting("content.pages"), getSetting("content.home")]);
  const h = withHomeDefaults(home);
  return { ...marketingMenu(pages), shell: h.shell, brand: h.brand, imageAlts: h.imageAlts ?? {} };
});

// Photos for the wizard's area and trade cards (kept once fetched; missing ones show an icon).
export const getCardPhotos = createServerFn({ method: "POST" })
  .validator(z.object({ keys: z.array(z.string().max(40)).max(40) }))
  .handler(async ({ data }) => cardPhotos(data.keys));

// Called when a customer picks a photo (Unsplash's "download" event for the photographer).
export const trackStockDownload = createServerFn({ method: "POST" })
  .validator(z.object({ downloadLocation: z.string().url().max(500) }))
  .handler(async ({ data }) => ({ ok: allowStockCall() && (await trackDownload(data.downloadLocation).catch(() => false)) }));

export const recordConsent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      siteId: z.string().min(4).max(64).nullable(),
      consentId: z.string().uuid(),
      categories: z.object({ statistics: z.boolean(), marketing: z.boolean() }),
      policyVersion: z.string().min(1).max(40),
    }),
  )
  .handler(async ({ data }) => {
    await logConsent(data);
    return { ok: true };
  });

// A published customer site, for /site/<slug>. Drafts and sites awaiting approval are not public.
export const getPublicSite = createServerFn({ method: "GET" })
  .validator(z.object({ slug: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    // Kept a minute in memory (cleared on every change), see src/server/site-cache.ts.
    return cachedSite(data.slug, async () => {
      const found = await getPublishedSite(data.slug);
      if (!found) return null;
      const [reviews, settings, booking] = await Promise.all([listSiteReviews(found.id, { includeHidden: false }), getAllSettings(), bookingOpen(data.slug)]);
      const site = { ...found, business: { ...found.business, onlineBooking: booking } };
      return { site, reviews: reviews.map(({ hidden: _h, sortOrder: _s, ...r }) => r), cookiePolicyVersion: settings["cookies.policyVersion"], baseUrl: publicBaseUrl() };
    });
  });

export const sendContactMessage = createServerFn({ method: "POST" })
  .validator(
    z.object({
      siteId: z.string().min(4).max(64),
      name: z.string().trim().min(1, "Skriv dit navn.").max(120),
      contact: z.string().trim().min(5, "Skriv din telefon eller e-mail, så vi kan svare.").max(200),
      message: z.string().trim().min(2, "Skriv en besked.").max(5000),
      website: z.string().max(200),
      elapsedMs: z.number().int().min(0),
    }),
  )
  .handler(async ({ data }) => submitContact(data, requestInfo().ip));

// A crash in the browser, written to the server log so it can be found (no database, short text only).
export const reportClientError = createServerFn({ method: "POST" })
  .validator(z.object({ where: z.string().max(60), message: z.string().max(500), stack: z.string().max(2000).optional(), path: z.string().max(200) }))
  .handler(async ({ data }) => {
    console.error(`[client-error] ${data.where} ${data.path}: ${data.message}\n${data.stack ?? ""}`);
    return { ok: true };
  });

// A page view or contact (call, booking, form …) on a published site, for the Google module's
// statistics. No cookies; see src/server/analytics.ts.
export const trackHit = createServerFn({ method: "POST" })
  .validator(z.object({ slug: z.string().min(1).max(80), kind: z.enum(["view", "call", "booking", "form", "email", "directions"]), path: z.string().max(300), referrer: z.string().max(500).optional() }))
  .handler(async ({ data }) => {
    const { ip, userAgent } = requestInfo();
    await recordHit(data, ip, userAgent ?? "").catch(() => false);
    return { ok: true };
  });

// The same for NemWeb's own pages: a view, the guide opened (start), an account made (signup).
export const trackNemweb = createServerFn({ method: "POST" })
  .validator(z.object({ kind: z.enum(["view", "start", "signup", "email"]), path: z.string().max(300), referrer: z.string().max(500).optional() }))
  .handler(async ({ data }) => {
    const { ip, userAgent } = requestInfo();
    await recordNemwebHit(data, ip, userAgent ?? "").catch(() => false);
    return { ok: true };
  });
