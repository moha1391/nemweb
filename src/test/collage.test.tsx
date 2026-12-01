// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { SiteRenderer } from "@/components/site-renderer";
import { presetById, presetDesign } from "@/lib/design/presets";
import { buildSite, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const data = (images: string[]): WizardData => ({
  business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "1", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Galleri"],
  images,
});
const heroSources = (images: string[]) => {
  const d = data(images);
  const site = buildSite(d, presetDesign(presetById("lumo")!, { industry: "skoenhed" }, "x").design, {});
  const html = renderToString(<SiteRenderer site={site} />);
  const hero = html.slice(0, html.indexOf('id="s-services"') > 0 ? html.indexOf('id="s-services"') : undefined);
  return [...hero.matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1]!).filter((src) => !src.startsWith("data:") && !src.includes("/media/logo"));
};

describe("collage hero", () => {
  it("shows three different photos", () => {
    const urls = ["a", "b", "c", "d"].map((x) => `https://images.unsplash.com/photo-${x}?w=1600`);
    const srcs = heroSources(urls);
    expect(srcs.length).toBe(3);
    expect(new Set(srcs).size).toBe(3);
  });

  it("never repeats the one photo it has", () => {
    expect(heroSources(["https://images.unsplash.com/photo-a?w=1600"])).toHaveLength(1);
  });
});

describe("front page examples", () => {
  it("use the industry photos chosen in admin", async () => {
    const { heroSites, electricians } = await import("@/lib/showcase");
    const photo = (n: number) => ({ url: `https://images.unsplash.com/photo-${n}?w=1600`, credit: { name: `F${n}`, url: `https://unsplash.com/@f${n}` } });
    const overrides = { skoenhed: { enabled: true, photos: [photo(1), photo(2), photo(3)] }, elektriker: { enabled: true, photos: [photo(4)] } };
    expect(heroSites()[0]!.sections[0]!.image).toBe("");
    expect(heroSites(overrides)[0]!.sections[0]!.image).toBe(photo(1).url);
    expect(electricians(overrides).every((s) => s.sections[0]!.image === photo(4).url)).toBe(true);
    // Same designs either way, only the photos change.
    expect(heroSites(overrides).map((s) => s.theme)).toEqual(heroSites().map((s) => s.theme));
  });
});

describe("photos before graphics", () => {
  it("uses the site's photos in every picture slot of every design once it has a few", async () => {
    const { PRESETS } = await import("@/lib/design/presets");
    const urls = ["a", "b", "c", "d"].map((x) => `https://images.unsplash.com/photo-${x}?w=1600`);
    for (const p of PRESETS) {
      const d = data(urls);
      const html = renderToString(<SiteRenderer site={buildSite(d, presetDesign(p, { industry: "skoenhed" }, "x").design, {})} />);
      expect(html, p.id).not.toContain("data:image/svg");
    }
  });
});

describe("each picture slot has its own photo", () => {
  const imgs = (html: string) => [...html.matchAll(/<img[^>]*src="(https:[^"]+)"/g)].map((m) => m[1]!);
  it("changing one section's photo changes only that section", async () => {
    const { PRESETS } = await import("@/lib/design/presets");
    const urls = ["a", "b", "c", "d"].map((x) => `https://images.unsplash.com/photo-${x}?w=1600`);
    const fresh = "https://images.unsplash.com/photo-NY?w=1600";
    for (const p of PRESETS) {
      const site = buildSite(data(urls), presetDesign(p, { industry: "skoenhed" }, "x").design, {});
      const before = imgs(renderToString(<SiteRenderer site={site} />));
      const about = site.sections.find((s) => s.type === "about")!;
      const edited = { ...site, sections: site.sections.map((s) => (s.id === about.id ? { ...s, image: fresh } : s)) };
      const after = imgs(renderToString(<SiteRenderer site={edited} />));
      expect(after.filter((u) => u === fresh), p.id).toHaveLength(1);
    }
  });

  it("keeps the look of a site saved before, then lets its slots change on their own", async () => {
    const { fixPhotoSlots } = await import("@/lib/site");
    const { PRESETS } = await import("@/lib/design/presets");
    const site = buildSite(data(["https://images.unsplash.com/photo-a?w=1600", "https://images.unsplash.com/photo-b?w=1600"]), presetDesign(PRESETS[0]!, { industry: "skoenhed" }, "x").design, {});
    // As saved before: no own fields for the extra slots.
    const legacy = { ...site, photoSlots: undefined, sections: site.sections.map((s) => ({ ...s, ...(s.type === "hero" ? { images: undefined } : {}), ...(s.type === "services" ? { image: undefined, items: s.items?.map(({ image: _, ...it }) => it) } : {}) })) };
    const fixed = fixPhotoSlots(legacy);
    expect(fixed.photoSlots).toBe(1);
    expect(fixed.sections.find((s) => s.type === "hero")!.images!.length).toBeGreaterThan(0);
    expect(fixPhotoSlots(fixed)).toBe(fixed);
  });
});
