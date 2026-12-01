// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { classifyReferrer, deviceFrom, isBot, recordHit, scanSite, siteStats, visitorHash } from "@/server/analytics";
import { kindOfLink } from "@/lib/track";
import { buildSite } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36";

async function site(status: "draft" | "published" = "published") {
  const db = await getDb();
  const doc = buildSite({ business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "12345678", email: "" }, goals: [], persona: NEUTRAL_PERSONA, mode: "any", primary: "", audience: "", pages: ["Forside"] });
  await db.insert(schema.sites).values({ id: doc.id, slug: "salon-lyng", status, templateId: "skoenhed", data: doc });
  return doc;
}

beforeEach(async () => {
  await resetDbForTests();
});

describe("visitor statistics", () => {
  it("sorts visitors by where they came from, keeping only the host", () => {
    expect(classifyReferrer("https://www.google.dk/search?q=fris%C3%B8r+horsens")).toEqual({ source: "search", host: "google.dk" });
    expect(classifyReferrer("https://l.facebook.com/l.php?u=x")).toMatchObject({ source: "social" });
    expect(classifyReferrer("https://www.instagram.com/")).toMatchObject({ source: "social" });
    expect(classifyReferrer("https://horsens-guide.dk/frisoerer")).toEqual({ source: "other", host: "horsens-guide.dk" });
    expect(classifyReferrer(undefined)).toEqual({ source: "direct", host: null });
    expect(classifyReferrer("not a url")).toEqual({ source: "direct", host: null });
  });

  it("tells phones from computers, and leaves out bots", () => {
    expect(deviceFrom(PHONE)).toBe("mobile");
    expect(deviceFrom(PC)).toBe("desktop");
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot(PHONE)).toBe(false);
  });

  it("knows a call, a mail, a booking and directions from the link", () => {
    expect(kindOfLink("tel:12345678")).toBe("call");
    expect(kindOfLink("mailto:a@b.dk")).toBe("email");
    expect(kindOfLink("/book/salon-lyng")).toBe("booking");
    expect(kindOfLink("https://www.google.com/maps/search/?api=1&query=x")).toBe("directions");
    expect(kindOfLink("/site/salon-lyng/klip")).toBeNull();
  });

  it("counts a visitor once a day, without storing the IP, and only on published sites", async () => {
    const doc = await site();
    expect(await recordHit({ slug: "salon-lyng", kind: "view", path: "/site/salon-lyng?email=a@b.dk", referrer: "https://www.google.dk/" }, "1.2.3.4", PHONE)).toBe(true);
    await recordHit({ slug: "salon-lyng", kind: "view", path: "/site/salon-lyng/klip" }, "1.2.3.4", PHONE);
    await recordHit({ slug: "salon-lyng", kind: "view", path: "/site/salon-lyng" }, "5.6.7.8", PC);
    await recordHit({ slug: "salon-lyng", kind: "call", path: "/site/salon-lyng" }, "1.2.3.4", PHONE);
    expect(await recordHit({ slug: "salon-lyng", kind: "view", path: "/" }, "9.9.9.9", "Googlebot/2.1")).toBe(false);
    expect(await recordHit({ slug: "findes-ikke", kind: "view", path: "/" }, "1.2.3.4", PHONE)).toBe(false);

    const rows = await (await getDb()).select().from(schema.siteHits);
    expect(JSON.stringify(rows)).not.toContain("1.2.3.4");
    // The query string (which may hold personal data) is never kept.
    expect(rows.map((r) => r.path)).not.toContain("/site/salon-lyng?email=a@b.dk");

    const stats = await siteStats(doc.id, 7);
    expect(stats.visitors).toBe(2);
    expect(stats.views).toBe(3);
    expect(stats.actions.call).toBe(1);
    expect(stats.sources).toMatchObject({ search: 1, direct: 1 });
    expect(stats.devices).toMatchObject({ mobile: 1, desktop: 1 });
    expect(stats.days).toHaveLength(7);
    expect(stats.days.at(-1)?.visitors).toBe(2);
  });

  it("does not count drafts", async () => {
    await site("draft");
    expect(await recordHit({ slug: "salon-lyng", kind: "view", path: "/" }, "1.2.3.4", PHONE)).toBe(false);
  });

  it("uses a new salt every day, and forgets the old one", async () => {
    await site();
    const a = await visitorHash("x", "1.2.3.4", PHONE, "2026-10-01");
    expect(await visitorHash("x", "1.2.3.4", PHONE, "2026-10-01")).toBe(a);
    expect(await visitorHash("x", "1.2.3.4", PHONE, "2026-10-02")).not.toBe(a);
    const salts = await (await getDb()).select().from(schema.analyticsSalts);
    expect(salts.map((s) => s.day)).toEqual(["2026-10-02"]);
  });

  it("keeps an SEO scan when the score changes, not on every visit", async () => {
    const doc = await site();
    await scanSite(doc, { reviews: 0, published: true });
    const { history } = await scanSite(doc, { reviews: 0, published: true });
    expect(history).toHaveLength(1);
    const better = { ...doc, seo: { ...doc.seo, keyword: "frisør Horsens" } };
    const after = await scanSite(better, { reviews: 0, published: true });
    expect(after.history).toHaveLength(2);
    expect(after.history[0]!.keyword).toBe("frisør Horsens");
  });
});

describe("statistics for NemWeb's own pages", () => {
  it("counts views, guide starts and signups apart from the customers' sites", async () => {
    const { recordNemwebHit } = await import("@/server/analytics");
    const doc = await site();
    await recordNemwebHit({ kind: "view", path: "/", referrer: "https://www.google.dk/" }, "1.2.3.4", PHONE);
    await recordNemwebHit({ kind: "start", path: "/opret" }, "1.2.3.4", PHONE);
    await recordNemwebHit({ kind: "signup", path: "/opret" }, "1.2.3.4", PHONE);
    await recordHit({ slug: "salon-lyng", kind: "view", path: "/site/salon-lyng" }, "5.6.7.8", PC);
    const ours = await siteStats(null, 7);
    expect(ours).toMatchObject({ visitors: 1, views: 1 });
    expect(ours.actions).toMatchObject({ start: 1, signup: 1 });
    expect(ours.sources.search).toBe(1);
    expect((await siteStats(doc.id, 7)).visitors).toBe(1);
  });
});
