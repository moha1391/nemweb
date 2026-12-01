// Design DNA: a site's look is a set of independent design choices ("genes").
// Template builders look alike because only color and text vary. Here layout, type,
// shape, imagery and rhythm vary separately, and new designs are picked so they land
// far from the sites that already exist.
import { ART_STYLES, type ArtStyle } from "./art";
import { FONTS, LEGACY_FONTS, type FontId } from "./fonts";
import { PALETTES, brandHue, buildPalette, type PaletteId } from "./palette";
import { NEUTRAL_PERSONA, personaFit, type Persona } from "./persona";
import { hexToOklch } from "./color";
import { createRng, type Rng } from "./random";

export type HeroLayout = "split" | "full" | "centered" | "giant" | "editorial" | "collage" | "form" | "blob" | "mosaic";
export type Divider = "none" | "wave" | "curve";
export type ServicesLayout = "cards" | "numbered" | "zigzag" | "bento" | "columns";
export type Shape = "sharp" | "soft" | "round" | "pill";
export type Elevation = "flat" | "shadow" | "outline" | "brutal";
export type Density = "airy" | "balanced" | "compact";
export type Align = "left" | "center";
export type HeadCase = "normal" | "upper";
export type ReviewsLayout = "featured" | "carousel" | "grid";
export type NavLayout = "bar" | "topbar" | "floating" | "centered";

export interface Design {
  primary: string;
  background: string;
  foreground: string;
  surface: string;
  accent2: string;
  palette: PaletteId;
  font: FontId;
  heroLayout: HeroLayout;
  servicesLayout: ServicesLayout;
  radius: number;
  elevation: Elevation;
  density: Density;
  align: Align;
  art: ArtStyle;
  headCase: HeadCase;
  reviewsLayout: ReviewsLayout;
  // Optional: sites saved before menu variants have the classic bar.
  navLayout?: NavLayout | undefined;
  // Optional: the shape where coloured sections meet (sites saved before it have straight edges).
  divider?: Divider | undefined;
  seed: string;
}

export interface DesignInput {
  industry: string;
  primary?: string | undefined;
  persona?: Persona | undefined;
  mode?: "any" | "light" | "dark" | undefined;
}

const P = (modern: number, playful: number, expressive: number, premium: number): Persona => ({
  modern,
  playful,
  expressive,
  premium,
});

export const SHAPE_RADIUS: Record<Shape, number> = { sharp: 0, soft: 8, round: 18, pill: 28 };
export const shapeOf = (radius: number): Shape =>
  radius <= 2 ? "sharp" : radius <= 12 ? "soft" : radius <= 22 ? "round" : "pill";

export const HERO_LABELS: Record<HeroLayout, string> = {
  split: "Delt",
  full: "Fuld bredde",
  centered: "Centreret",
  giant: "Kæmpetypografi",
  editorial: "Editorial",
  collage: "Collage",
  form: "Med formular",
  blob: "Blød form",
  mosaic: "Mosaik",
};
export const DIVIDER_LABELS: Record<Divider, string> = { none: "Lige", wave: "Bølge", curve: "Bue" };
export const REVIEWS_LABELS: Record<ReviewsLayout, string> = {
  featured: "Fremhævet citat",
  carousel: "Karrusel",
  grid: "Gitter",
};
export const NAV_LABELS: Record<NavLayout, string> = {
  bar: "Klassisk",
  topbar: "Med infolinje",
  floating: "Svævende",
  centered: "Centreret logo",
};
export const SERVICES_LABELS: Record<ServicesLayout, string> = {
  cards: "Kort",
  numbered: "Nummereret liste",
  zigzag: "Zigzag",
  bento: "Bento-grid",
  columns: "Kolonner",
};
export const ELEVATION_LABELS: Record<Elevation, string> = {
  flat: "Flad",
  shadow: "Skygge",
  outline: "Streg",
  brutal: "Grafisk",
};

// Each gene: its options with a personality profile, and a weight in the distance measure.
export const GENES = {
  heroLayout: {
    weight: 3,
    options: {
      split: P(0.5, 0.4, 0.4, 0.5),
      full: P(0.6, 0.4, 0.8, 0.6),
      centered: P(0.5, 0.3, 0.2, 0.6),
      giant: P(0.9, 0.6, 0.95, 0.4),
      editorial: P(0.3, 0.2, 0.6, 0.9),
      collage: P(0.7, 0.9, 0.8, 0.3),
      form: P(0.5, 0.3, 0.4, 0.4),
      blob: P(0.6, 0.8, 0.6, 0.5),
      mosaic: P(0.6, 0.6, 0.7, 0.5),
    },
  },
  servicesLayout: {
    weight: 2,
    options: {
      cards: P(0.5, 0.5, 0.3, 0.4),
      numbered: P(0.6, 0.2, 0.5, 0.8),
      zigzag: P(0.4, 0.5, 0.6, 0.5),
      bento: P(0.9, 0.7, 0.8, 0.5),
      columns: P(0.3, 0.2, 0.2, 0.7),
    },
  },
  font: {
    weight: 2.5,
    options: Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, v.fit])) as Record<
      FontId,
      Persona
    >,
  },
  palette: {
    weight: 2.5,
    options: Object.fromEntries(Object.entries(PALETTES).map(([k, v]) => [k, v.fit])) as Record<
      PaletteId,
      Persona
    >,
  },
  shape: {
    weight: 2,
    options: {
      sharp: P(0.7, 0.1, 0.6, 0.7),
      soft: P(0.5, 0.4, 0.3, 0.5),
      round: P(0.6, 0.8, 0.4, 0.3),
      pill: P(0.8, 0.9, 0.6, 0.3),
    },
  },
  elevation: {
    weight: 1.5,
    options: {
      flat: P(0.7, 0.4, 0.3, 0.6),
      shadow: P(0.5, 0.4, 0.3, 0.6),
      outline: P(0.6, 0.3, 0.4, 0.7),
      brutal: P(0.9, 0.9, 0.95, 0.1),
    },
  },
  art: {
    weight: 2,
    options: {
      geometric: P(0.8, 0.6, 0.7, 0.4),
      blobs: P(0.6, 0.9, 0.6, 0.3),
      lines: P(0.6, 0.2, 0.4, 0.8),
      grain: P(0.8, 0.4, 0.7, 0.7),
      grid: P(0.9, 0.3, 0.4, 0.5),
      arches: P(0.4, 0.4, 0.5, 0.8),
    },
  },
  density: {
    weight: 1,
    options: {
      airy: P(0.6, 0.3, 0.4, 0.9),
      balanced: P(0.5, 0.5, 0.5, 0.5),
      compact: P(0.5, 0.6, 0.6, 0.2),
    },
  },
  align: { weight: 1, options: { left: P(0.7, 0.4, 0.6, 0.6), center: P(0.4, 0.5, 0.3, 0.5) } },
  headCase: { weight: 1, options: { normal: P(0.4, 0.5, 0.4, 0.6), upper: P(0.7, 0.3, 0.8, 0.5) } },
  reviewsLayout: {
    weight: 1,
    options: {
      featured: P(0.5, 0.4, 0.8, 0.7),
      carousel: P(0.8, 0.7, 0.6, 0.4),
      grid: P(0.4, 0.4, 0.3, 0.5),
    },
  },
  navLayout: {
    weight: 1,
    options: {
      bar: P(0.5, 0.4, 0.4, 0.5),
      topbar: P(0.4, 0.3, 0.3, 0.4),
      floating: P(0.85, 0.6, 0.6, 0.5),
      centered: P(0.4, 0.4, 0.6, 0.85),
    },
  },
  divider: {
    weight: 0.5,
    options: {
      none: P(0.5, 0.3, 0.3, 0.7),
      wave: P(0.5, 0.8, 0.6, 0.3),
      curve: P(0.6, 0.6, 0.5, 0.5),
    },
  },
} as const;

export type Gene = keyof typeof GENES;
export const GENE_NAMES = Object.keys(GENES) as Gene[];
type GeneValue = string;

// Starting points per industry. The customer's own choices weigh more (see resolvePersona).
export const INDUSTRY_PROFILES: Record<string, { persona: Persona; hue: number; art: ArtStyle[] }> =
  {
    elektriker: { persona: P(0.7, 0.3, 0.5, 0.4), hue: 250, art: ["geometric", "grid", "lines"] },
    vvs: { persona: P(0.6, 0.3, 0.4, 0.3), hue: 220, art: ["lines", "geometric", "grid"] },
    restaurant: { persona: P(0.5, 0.6, 0.8, 0.6), hue: 30, art: ["blobs", "arches", "grain"] },
    rengoering: { persona: P(0.6, 0.6, 0.3, 0.3), hue: 160, art: ["blobs", "arches", "lines"] },
    skoenhed: { persona: P(0.6, 0.6, 0.6, 0.7), hue: 350, art: ["blobs", "arches", "grain"] },
    fitness: { persona: P(0.85, 0.6, 0.9, 0.3), hue: 15, art: ["geometric", "grain", "lines"] },
    konsulent: { persona: P(0.5, 0.1, 0.3, 0.8), hue: 240, art: ["lines", "grid", "arches"] },
    byggeri: { persona: P(0.4, 0.3, 0.5, 0.3), hue: 40, art: ["geometric", "grid", "lines"] },
    andet: { persona: NEUTRAL_PERSONA, hue: 200, art: Object.keys(ART_STYLES) as ArtStyle[] },
  };

const profileFor = (industry: string) => INDUSTRY_PROFILES[industry] ?? INDUSTRY_PROFILES["andet"]!;

// Blends the industry default with the customer's own choices plus a small drift,
// so two customers in the same industry never start from exactly the same point.
export function resolvePersona(input: DesignInput, rng: Rng): Persona {
  const base = profileFor(input.industry).persona;
  const own = input.persona;
  const blend = (k: keyof Persona) =>
    Math.min(
      1,
      Math.max(0, (own ? 0.3 * base[k] + 0.7 * own[k] : base[k]) + rng.range(-0.08, 0.08)),
    );
  return {
    modern: blend("modern"),
    playful: blend("playful"),
    expressive: blend("expressive"),
    premium: blend("premium"),
  };
}

function sampleGene(
  gene: Gene,
  persona: Persona,
  rng: Rng,
  opts: { exclude?: GeneValue[]; allowed?: readonly GeneValue[] } = {},
): GeneValue {
  const all = Object.entries(GENES[gene].options) as [GeneValue, Persona][];
  const usable = all.filter(
    ([k]) => !opts.exclude?.includes(k) && (!opts.allowed || opts.allowed.includes(k)),
  );
  const pool = usable.length ? usable : all;
  // Temperature: personality steers, but every option keeps a chance.
  return rng.weighted(
    pool.map(([k]) => k),
    pool.map(([, fit]) => Math.exp(personaFit(fit, persona) * 6)),
  );
}

export const geneValue = (d: Design, gene: Gene): GeneValue =>
  gene === "shape" ? shapeOf(d.radius) : gene === "navLayout" ? (d.navLayout ?? "bar") : gene === "divider" ? (d.divider ?? "none") : d[gene];

export interface Candidate {
  design: Design;
  persona: Persona;
  fit: number;
  novelty: number;
}

export function sampleDesign(
  input: DesignInput,
  seed: string,
  forced: Partial<Record<Gene, GeneValue>> = {},
): Candidate {
  const rng = createRng(seed);
  const persona = resolvePersona(input, rng);
  const profile = profileFor(input.industry);
  const g = {} as Record<Gene, GeneValue>;
  for (const gene of GENE_NAMES) {
    // Added later: drawn from its own stream below, so existing seeds keep their looks.
    if (gene === "reviewsLayout" || gene === "navLayout" || gene === "divider") continue;
    const f = forced[gene];
    if (f) {
      g[gene] = f;
      continue;
    }
    let allowed: readonly GeneValue[] | undefined;
    if (gene === "art" && rng.next() < 0.75) allowed = profile.art;
    if (gene === "palette" && input.mode && input.mode !== "any")
      allowed = (Object.keys(PALETTES) as PaletteId[]).filter(
        (k) => PALETTES[k].dark === (input.mode === "dark"),
      );
    g[gene] = sampleGene(gene, persona, rng, allowed ? { allowed } : {});
  }
  // Block combinations that look wrong together.
  if (g.elevation === "brutal" && g.shape === "pill") g.shape = "sharp";
  if (g.heroLayout === "giant" && g.headCase === "normal" && !FONTS[g.font as FontId].serif)
    g.headCase = "upper";

  const hue = brandHue(input.primary, profile.hue + rng.range(-25, 25));
  const palette = buildPalette(g.palette as PaletteId, hue, rng);
  // A brand color the customer chose stays the primary color when it is readable.
  if (input.primary && hexToOklch(input.primary)) palette.primary = input.primary;
  const design: Design = {
    ...palette,
    palette: g.palette as PaletteId,
    font: g.font as FontId,
    heroLayout: g.heroLayout as HeroLayout,
    servicesLayout: g.servicesLayout as ServicesLayout,
    radius: SHAPE_RADIUS[g.shape as Shape],
    elevation: g.elevation as Elevation,
    density: g.density as Density,
    align: g.align as Align,
    art: g.art as ArtStyle,
    headCase: g.headCase as HeadCase,
    reviewsLayout: (forced.reviewsLayout ?? sampleGene("reviewsLayout", persona, createRng(`${seed}|reviews`))) as ReviewsLayout,
    navLayout: (forced.navLayout ?? sampleGene("navLayout", persona, createRng(`${seed}|nav`))) as NavLayout,
    divider: (forced.divider ?? sampleGene("divider", persona, createRng(`${seed}|divider`))) as Divider,
    seed,
  };
  return { design, persona, fit: scoreFit(design, persona), novelty: 1 };
}

export function scoreFit(d: Design, persona: Persona): number {
  let s = 0;
  let w = 0;
  for (const gene of GENE_NAMES) {
    const fit = (GENES[gene].options as Record<string, Persona>)[geneValue(d, gene)];
    s += (fit ? personaFit(fit, persona) : 0.5) * GENES[gene].weight;
    w += GENES[gene].weight;
  }
  return s / w;
}

const HUE_WEIGHT = 1.5;
const TOTAL_WEIGHT = GENE_NAMES.reduce((s, g) => s + GENES[g].weight, 0) + HUE_WEIGHT;

// Weighted distance 0..1 between two designs. 0 = identical, 1 = everything differs.
export function designDistance(a: Design, b: Design): number {
  let d = 0;
  for (const g of GENE_NAMES) if (geneValue(a, g) !== geneValue(b, g)) d += GENES[g].weight;
  const ha = hexToOklch(a.primary)?.h ?? 0;
  const hb = hexToOklch(b.primary)?.h ?? 0;
  const diff = Math.min(Math.abs(ha - hb), 360 - Math.abs(ha - hb));
  d += HUE_WEIGHT * Math.min(1, diff / 60);
  return d / TOTAL_WEIGHT;
}

export const minDistance = (d: Design, others: Design[]) =>
  others.length ? Math.min(...others.map((o) => designDistance(d, o))) : 1;

// Picks `count` designs that fit the customer and lie far from each other and from
// existing sites. Greedy farthest-point selection over a pool of samples.
export function pickDiverseDesigns(
  input: DesignInput,
  { count = 3, existing = [] as Design[], seed = "seed", candidates = 60, avoid = [] as Design[] } = {},
): Candidate[] {
  const sampled = Array.from({ length: candidates }, (_, i) => sampleDesign(input, `${seed}#${i}`));
  // "Prøv en anden udgave": designs already shown are ruled out, along with anything that has
  // their top section or lies close to them, so the next one visibly differs.
  const fresh = sampled.filter((c) => !avoid.some((a) => a.heroLayout === c.design.heroLayout) && minDistance(c.design, avoid) >= 0.4);
  const pool = avoid.length && fresh.length ? fresh : sampled;
  const chosen: Candidate[] = [];
  while (chosen.length < count && pool.length) {
    let best = 0;
    let bestScore = -Infinity;
    pool.forEach((c, i) => {
      const score =
        0.45 * c.fit +
        0.3 * minDistance(c.design, existing) +
        0.25 *
          minDistance(
            c.design,
            chosen.map((x) => x.design),
          );
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    const [pick] = pool.splice(best, 1);
    if (!pick) break;
    chosen.push({ ...pick, novelty: minDistance(pick.design, existing) });
  }
  return chosen;
}

export type RemixTarget = Gene | "hue";

// Re-rolls one gene (or the color hue) and keeps everything else.
export function remixDesign(
  input: DesignInput,
  d: Design,
  target: RemixTarget,
  seed: string,
): Design {
  const rng = createRng(seed);
  const persona = resolvePersona(input, createRng(d.seed));
  if (target === "hue" || target === "palette") {
    const current = hexToOklch(d.primary)?.h ?? profileFor(input.industry).hue;
    const palette: PaletteId =
      target === "palette"
        ? (sampleGene("palette", persona, rng, { exclude: [d.palette] }) as PaletteId)
        : d.palette;
    const h = target === "hue" ? (current + rng.range(60, 300)) % 360 : current;
    return { ...d, ...buildPalette(palette, { h, c: 0.14 }, rng), palette };
  }
  const value = sampleGene(target, persona, rng, { exclude: [geneValue(d, target)] });
  if (target === "shape") return { ...d, radius: SHAPE_RADIUS[value as Shape] };
  return { ...d, [target]: value };
}

// Fills in genes for themes saved before design DNA existed (old templates, old drafts).
export function normalizeDesign(
  t: Partial<Omit<Design, "font" | "heroLayout">> & { font?: string; heroLayout?: string },
  fallbackSeed: string,
): Design {
  const font = (t.font && (t.font in FONTS ? t.font : LEGACY_FONTS[t.font])) as FontId | undefined;
  const hero =
    t.heroLayout && t.heroLayout in GENES.heroLayout.options
      ? (t.heroLayout as HeroLayout)
      : "split";
  return {
    primary: t.primary ?? "#1f4fd1",
    background: t.background ?? "#ffffff",
    foreground: t.foreground ?? "#111111",
    surface: t.surface ?? "#f2f4f6",
    accent2: t.accent2 ?? t.surface ?? "#f2f4f6",
    palette: t.palette ?? "monokrom",
    font: font ?? "bricolage_hanken",
    heroLayout: hero,
    servicesLayout: t.servicesLayout ?? "cards",
    radius: t.radius ?? 8,
    elevation: t.elevation ?? "outline",
    density: t.density ?? "balanced",
    align: t.align ?? "left",
    art: t.art ?? "geometric",
    headCase: t.headCase ?? "normal",
    reviewsLayout: t.reviewsLayout ?? "featured",
    navLayout: t.navLayout ?? "bar",
    divider: t.divider ?? "none",
    seed: t.seed ?? fallbackSeed,
  };
}
