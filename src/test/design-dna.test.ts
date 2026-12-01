import { describe, expect, it } from "vitest";
import {
  designDistance,
  minDistance,
  normalizeDesign,
  pickDiverseDesigns,
  remixDesign,
  sampleDesign,
  GENE_NAMES,
  shapeOf,
  type Design,
} from "@/lib/design/dna";
import { PALETTES, buildPalette, type PaletteId } from "@/lib/design/palette";
import { contrastRatio } from "@/lib/design/color";
import { createRng } from "@/lib/design/random";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { buildSite, designInput, missingContent, type WizardData } from "@/lib/site";

const wizard = (
  name: string,
  industry: WizardData["business"]["industry"] = "elektriker",
): WizardData => ({
  business: {
    name,
    industry,
    description: "",
    location: "Aarhus",
    phone: "12345678",
    email: "a@b.dk",
  },
  goals: ["Få flere henvendelser"],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Ydelser", "Udtalelser", "Priser", "Kontakt"],
});

describe("design DNA", () => {
  it("gives the same design for the same seed", () => {
    expect(sampleDesign({ industry: "vvs" }, "abc")).toEqual(
      sampleDesign({ industry: "vvs" }, "abc"),
    );
  });

  it("builds readable palettes for every strategy and hue", () => {
    for (const id of Object.keys(PALETTES) as PaletteId[])
      for (let h = 0; h < 360; h += 30) {
        const p = buildPalette(id, { h, c: 0.14 }, createRng(`${id}${h}`));
        expect(contrastRatio(p.foreground, p.background), `${id}@${h} text`).toBeGreaterThanOrEqual(
          7,
        );
        expect(contrastRatio(p.primary, p.background), `${id}@${h} primary`).toBeGreaterThanOrEqual(
          3,
        );
      }
  });

  it("makes three clearly different proposals for one customer", () => {
    const [a, b, c] = pickDiverseDesigns(designInput(wizard("Jensens El")), { seed: "x" }).map(
      (x) => x.design,
    );
    for (const [p, q] of [
      [a!, b!],
      [a!, c!],
      [b!, c!],
    ] as const)
      expect(designDistance(p, q)).toBeGreaterThan(0.4);
  });

  it("keeps 20 sites in one industry from looking alike", () => {
    const existing: Design[] = [];
    for (let i = 0; i < 20; i++)
      existing.push(
        pickDiverseDesigns(designInput(wizard(`El ${i}`)), {
          count: 1,
          existing,
          seed: `k${i}`,
        })[0]!.design,
      );
    let sum = 0;
    let n = 0;
    for (let i = 0; i < existing.length; i++)
      for (let j = i + 1; j < existing.length; j++) {
        sum += designDistance(existing[i]!, existing[j]!);
        n++;
      }
    expect(sum / n).toBeGreaterThan(0.6);
  });

  it("remix changes only the chosen gene", () => {
    const d = sampleDesign({ industry: "restaurant" }, "r").design;
    const next = remixDesign({ industry: "restaurant" }, d, "heroLayout", "other");
    expect(next.heroLayout).not.toBe(d.heroLayout);
    for (const g of GENE_NAMES.filter((g) => g !== "heroLayout"))
      expect(g === "shape" ? shapeOf(next.radius) : next[g]).toEqual(
        g === "shape" ? shapeOf(d.radius) : d[g],
      );
    expect(next.primary).toBe(d.primary);
  });

  it("upgrades themes saved by the old template system", () => {
    const old = {
      primary: "#1f4fd1",
      background: "#fff",
      foreground: "#0f172a",
      surface: "#f1f5fb",
      font: "serif",
      heroLayout: "full",
      radius: 6,
    };
    const d = normalizeDesign(old, "site1");
    expect(d.font).toBe("fraunces_inter");
    expect(d.heroLayout).toBe("full");
    expect(d.servicesLayout).toBeDefined();
  });
});

describe("generated content", () => {
  const site = buildSite(wizard("Jensens El"));

  it("never invents customer reviews", () => {
    expect(site.sections.find((s) => s.type === "testimonials")?.items).toEqual([]);
  });

  it("never invents prices", () => {
    const prices = site.sections.find((s) => s.type === "pricing")?.items ?? [];
    expect(prices.some((p) => /\d/.test(p.text))).toBe(false);
  });

  it("lists what the customer must fill in before publishing", () => {
    expect(missingContent(site).join(" ")).toMatch(/Anmeldelser/);
  });

  it("uses generated graphics instead of a shared stock photo", () => {
    expect(site.sections.find((s) => s.type === "hero")?.image).toBe("");
  });
});

describe("another version", () => {
  it("never repeats the top section and stays far from earlier versions", () => {
    const shown: Design[] = [];
    for (let i = 0; i < 4; i++) {
      const [c] = pickDiverseDesigns({ industry: "skoenhed" }, { count: 1, seed: `v${i}`, avoid: shown });
      if (shown.length) {
        expect(shown.map((d) => d.heroLayout)).not.toContain(c!.design.heroLayout);
        expect(minDistance(c!.design, shown)).toBeGreaterThanOrEqual(0.4);
      }
      shown.push(c!.design);
    }
  });
});
