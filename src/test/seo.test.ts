// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSite, type Site, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { keywordSuggestions, seoReport, siteImages, suggestMeta } from "@/lib/seo";

const data: WizardData = {
  business: { name: "Salon Lyng", industry: "skoenhed", description: "Dameklip, herreklip og farve i hjertet af Horsens.", location: "Horsens", phone: "12345678", email: "", address: "Storegade 10, 8700 Horsens" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Ydelser", "Kontakt"],
};
const check = (site: Site, id: string, ctx = {}) => seoReport(site, ctx).checks.find((c) => c.id === id);

describe("the SEO check", () => {
  it("asks for a keyword first, and then checks it in title, description and top", () => {
    const site = buildSite(data);
    expect(check(site, "keyword")?.status).toBe("bad");
    expect(check(site, "keyword-title")).toBeUndefined();
    const withKw = { ...site, seo: { ...site.seo, keyword: "frisør Horsens", title: "Frisør i Horsens | Salon Lyng", description: "Din frisøren i Horsens." } };
    expect(check(withKw, "keyword-title")?.status).toBe("good");
    // Danish endings count: "frisøren" has "frisør" in it.
    expect(check(withKw, "keyword-description")?.status).toBe("good");
    const other = { ...withKw, seo: { ...withKw.seo, title: "Salon Lyng" } };
    expect(check(other, "keyword-title")?.status).toBe("bad");
  });

  it("scores higher as the advice is followed", () => {
    const site = buildSite(data);
    const before = seoReport(site, { reviews: 0 }).score;
    const better: Site = {
      ...site,
      seo: { ...site.seo, keyword: "frisør Horsens", ...suggestMeta(site, "frisør Horsens") },
      imageAlts: Object.fromEntries(siteImages(site).map((u) => [u, "Frisør klipper i salonen"])),
    };
    const after = seoReport(better, { reviews: 12, published: true }).score;
    expect(after).toBeGreaterThan(before);
    expect(after).toBeLessThanOrEqual(100);
    expect(before).toBeGreaterThanOrEqual(0);
  });

  it("warns about too many repeats of the keyword", () => {
    const site = buildSite(data);
    const stuffed = { ...site, seo: { ...site.seo, keyword: "frisør" }, sections: site.sections.map((s) => (s.type === "about" || s.type === "hero" ? { ...s, body: "frisør ".repeat(80) } : s)) };
    expect(check(stuffed, "keyword-density")?.status).toBe("bad");
  });

  it("suggests keywords from the trade and the town, and a title that fits Google", () => {
    const site = buildSite(data);
    const ideas = keywordSuggestions(site);
    expect(ideas[0]).toMatch(/horsens$/i);
    const meta = suggestMeta(site, "frisør Horsens");
    expect(meta.title).toMatch(/^Frisør Horsens \| Salon Lyng/);
    expect(meta.title.length).toBeLessThanOrEqual(60);
    expect(meta.description.length).toBeLessThanOrEqual(155);
  });

  it("lists what NemWeb handles as passed", () => {
    const r = seoReport(buildSite(data));
    expect(r.checks.filter((c) => c.category === "teknisk" && c.id !== "published").every((c) => c.status === "good")).toBe(true);
  });
});

describe("the SEO check of NemWeb's own pages", () => {
  it("reads the front page and opens Admin's panels to fix things", async () => {
    const { DEFAULT_HOME } = await import("@/lib/home-content");
    const { homeSeo, pageSeo, suggestNemwebMeta } = await import("@/lib/seo-nemweb");
    const r = homeSeo(DEFAULT_HOME);
    expect(r.score).toBeGreaterThan(0);
    expect(r.checks.find((c) => c.id === "keyword")?.status).toBe("bad");
    expect(r.checks.find((c) => c.id === "faq")?.fix).toEqual({ kind: "admin", panel: "faq" });
    const withKw = { ...DEFAULT_HOME, seo: { ...DEFAULT_HOME.seo, keyword: "hjemmeside", ...suggestNemwebMeta("hjemmeside til små virksomheder", "Få en hjemmeside") } };
    expect(homeSeo(withKw).checks.find((c) => c.id === "keyword-title")?.status).toBe("good");
    // An extra page without a hero: the top fix opens the page's blocks.
    const page = { id: "p1", slug: "om-os", title: "Om os", inMenu: true, seo: { title: "", description: "" }, blocks: [{ type: "text" as const, id: "b1", heading: "Om NemWeb", body: "Vi laver hjemmesider." }] };
    const pr = pageSeo(page, DEFAULT_HOME);
    expect(pr.checks.find((c) => c.id === "title-length")?.status).toBe("bad");
    expect(pr.checks.find((c) => c.id === "words")?.title).toMatch(/på siden$/);
  });
});

describe("Skriv det for mig (AI fixes for SEO checks)", () => {
  it("offers the AI only for texts, never for facts the customer must give", async () => {
    const { jobFor } = await import("@/lib/seo-ai");
    expect(jobFor("description-length", "bad")).toEqual({ kind: "meta" });
    expect(jobFor("service-pages", "ok")).toEqual({ kind: "services" });
    expect(jobFor("alt-texts", "bad")).toEqual({ kind: "alts" });
    for (const id of ["reviews", "contact", "hours", "logo", "own-photos", "google-profile"]) expect(jobFor(id, "bad")).toBeNull();
    // Too many repeats of the keyword is fixed by hand, not with more text.
    expect(jobFor("keyword-density", "bad")).toBeNull();
  });

  it("puts the answer into the site: new sections before the contact, alt texts by picture", async () => {
    const { applySeoAi } = await import("@/lib/seo-ai");
    const site = buildSite(data);
    const noFaq = { ...site, sections: site.sections.filter((s) => s.type !== "faq" && s.type !== "about") };
    const withFaq = applySeoAi(noFaq, { kind: "faq", items: [{ q: "Hvor lang tid tager en klipning?", a: "Omkring en halv time." }] });
    const types = withFaq.sections.map((s) => s.type);
    expect(types.indexOf("faq")).toBe(types.indexOf("contact") - 1);
    const withAbout = applySeoAi(noFaq, { kind: "about", heading: "Om os", body: "Vi klipper i Horsens." });
    expect(withAbout.sections.find((s) => s.type === "about")?.body).toBe("Vi klipper i Horsens.");
    const meta = applySeoAi(site, { kind: "meta", title: "Frisør Horsens | Salon Lyng", description: "D" });
    expect(meta.seo).toMatchObject({ title: "Frisør Horsens | Salon Lyng", slug: site.seo.slug });
    const alts = applySeoAi(site, { kind: "alts", alts: [{ url: "/media/x", alt: "Saksen i salonen" }, { url: "/media/y", alt: " " }] });
    expect(alts.imageAlts).toEqual({ "/media/x": "Saksen i salonen" });
  });
});
