// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PRESETS, presetDesign } from "@/lib/design/presets";
import { buildSite, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { SETTING_SCHEMAS } from "@/server/settings";

const data: WizardData = {
  business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "1", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Galleri"],
};
const photo = (n: number) => ({ url: `https://images.unsplash.com/photo-${n}?w=1600`, credit: { name: `Fotograf ${n}`, url: `https://unsplash.com/@f${n}?utm_source=nemweb&utm_medium=referral` } });

describe("named designs", () => {
  it("has thirteen distinct designs that keep their character", () => {
    expect(PRESETS).toHaveLength(13);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(13);
    for (const p of PRESETS) {
      const d = presetDesign(p, { industry: "skoenhed" }, "x").design;
      for (const [gene, value] of Object.entries(p.genes)) {
        if (gene === "shape" || gene === "elevation") continue; // adjusted by combination rules
        expect(d[gene as keyof typeof d]).toBe(value);
      }
    }
  });

  it("varies the details between seeds and follows the customer's colour", () => {
    const p = PRESETS[0]!;
    const a = presetDesign(p, { industry: "skoenhed" }, "a").design;
    const b = presetDesign(p, { industry: "skoenhed" }, "b").design;
    expect(a.heroLayout).toBe(b.heroLayout);
    expect(a.primary !== b.primary || a.art !== b.art || a.density !== b.density).toBe(true);
    expect(presetDesign(p, { industry: "skoenhed", primary: "#7c3aed" }, "a").design.primary).toBe("#7c3aed");
  });
});

describe("industry stock photos", () => {
  it("fill new sites until the customer adds their own, with credits", () => {
    const overrides = { skoenhed: { enabled: true, photos: [photo(1), photo(2), photo(3)] } };
    const site = buildSite(data, undefined, overrides);
    expect(site.sections.find((s) => s.type === "hero")!.image).toBe(photo(1).url);
    expect(site.sections.find((s) => s.type === "gallery")!.images).toEqual([photo(3).url]);
    expect(site.credits?.[photo(1).url]?.name).toBe("Fotograf 1");
    const own = buildSite({ ...data, images: ["/media/egen"] }, undefined, overrides);
    expect(own.sections.find((s) => s.type === "hero")!.image).toBe("/media/egen");
  });

  it("only accepts hotlinked Unsplash photos in the admin setting", () => {
    const schema = SETTING_SCHEMAS["templates.overrides"];
    expect(schema.safeParse({ skoenhed: { enabled: true, photos: [photo(1)] } }).success).toBe(true);
    expect(schema.safeParse({ skoenhed: { enabled: true, photos: [{ ...photo(1), url: "https://evil.example/x.jpg" }] } }).success).toBe(false);
    expect(schema.safeParse({ skoenhed: { enabled: true, photos: [{ ...photo(1), credit: { name: "x", url: "javascript:alert(1)" } }] } }).success).toBe(false);
  });
});

describe("named designs are told apart at a glance", () => {
  const MAIN = ["palette", "heroLayout", "font", "servicesLayout", "navLayout", "shape", "elevation", "reviewsLayout"] as const;
  it("no two share their colours and their top section, and every pair differs in most main genes", () => {
    for (let i = 0; i < PRESETS.length; i++)
      for (let j = i + 1; j < PRESETS.length; j++) {
        const a = PRESETS[i]!.genes as Record<string, string | undefined>;
        const b = PRESETS[j]!.genes as Record<string, string | undefined>;
        const pair = `${PRESETS[i]!.id}/${PRESETS[j]!.id}`;
        expect(a["palette"] === b["palette"] && a["heroLayout"] === b["heroLayout"], pair).toBe(false);
        expect(MAIN.filter((g) => a[g] && a[g] === b[g]).length, pair).toBeLessThanOrEqual(3);
      }
  });
});
