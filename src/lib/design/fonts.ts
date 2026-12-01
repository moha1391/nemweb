import type { Persona } from "./persona";

// Google Fonts pairs. All support æ, ø and å.
export type FontId =
  | "bricolage_hanken"
  | "fraunces_inter"
  | "playfair_source"
  | "dmserif_dmsans"
  | "spacegrotesk_plex"
  | "syne_manrope"
  | "archivo"
  | "cormorant_lato"
  | "libre_karla"
  | "outfit"
  | "rubik_nunito"
  | "oswald_opensans"
  | "instrument_intertight"
  | "worksans";

interface FontPair {
  label: string;
  head: string;
  headWeights: string;
  body: string;
  headWeight: number;
  serif: boolean;
  fit: Persona;
}

const P = (modern: number, playful: number, expressive: number, premium: number): Persona => ({
  modern,
  playful,
  expressive,
  premium,
});

export const FONTS: Record<FontId, FontPair> = {
  bricolage_hanken: {
    label: "Bricolage / Hanken",
    head: "Bricolage Grotesque",
    headWeights: "600;800",
    body: "Hanken Grotesk",
    headWeight: 700,
    serif: false,
    fit: P(0.8, 0.7, 0.7, 0.3),
  },
  fraunces_inter: {
    label: "Fraunces / Inter",
    head: "Fraunces",
    headWeights: "500;700",
    body: "Inter",
    headWeight: 700,
    serif: true,
    fit: P(0.4, 0.5, 0.6, 0.7),
  },
  playfair_source: {
    label: "Playfair / Source Sans",
    head: "Playfair Display",
    headWeights: "600;800",
    body: "Source Sans 3",
    headWeight: 700,
    serif: true,
    fit: P(0.2, 0.2, 0.5, 0.9),
  },
  dmserif_dmsans: {
    label: "DM Serif / DM Sans",
    head: "DM Serif Display",
    headWeights: "400",
    body: "DM Sans",
    headWeight: 400,
    serif: true,
    fit: P(0.5, 0.4, 0.6, 0.8),
  },
  spacegrotesk_plex: {
    label: "Space Grotesk / Plex",
    head: "Space Grotesk",
    headWeights: "500;700",
    body: "IBM Plex Sans",
    headWeight: 700,
    serif: false,
    fit: P(0.95, 0.4, 0.6, 0.4),
  },
  syne_manrope: {
    label: "Syne / Manrope",
    head: "Syne",
    headWeights: "700;800",
    body: "Manrope",
    headWeight: 800,
    serif: false,
    fit: P(0.9, 0.7, 0.95, 0.4),
  },
  archivo: {
    label: "Archivo Black / Archivo",
    head: "Archivo Black",
    headWeights: "400",
    body: "Archivo",
    headWeight: 400,
    serif: false,
    fit: P(0.8, 0.5, 0.85, 0.2),
  },
  cormorant_lato: {
    label: "Cormorant / Lato",
    head: "Cormorant Garamond",
    headWeights: "500;700",
    body: "Lato",
    headWeight: 600,
    serif: true,
    fit: P(0.1, 0.1, 0.4, 0.95),
  },
  libre_karla: {
    label: "Libre Baskerville / Karla",
    head: "Libre Baskerville",
    headWeights: "400;700",
    body: "Karla",
    headWeight: 700,
    serif: true,
    fit: P(0.2, 0.3, 0.3, 0.7),
  },
  outfit: {
    label: "Outfit",
    head: "Outfit",
    headWeights: "600;800",
    body: "Outfit",
    headWeight: 700,
    serif: false,
    fit: P(0.8, 0.6, 0.4, 0.4),
  },
  rubik_nunito: {
    label: "Rubik / Nunito",
    head: "Rubik",
    headWeights: "600;800",
    body: "Nunito",
    headWeight: 700,
    serif: false,
    fit: P(0.6, 0.95, 0.6, 0.1),
  },
  oswald_opensans: {
    label: "Oswald / Open Sans",
    head: "Oswald",
    headWeights: "500;700",
    body: "Open Sans",
    headWeight: 600,
    serif: false,
    fit: P(0.6, 0.3, 0.7, 0.2),
  },
  instrument_intertight: {
    label: "Instrument Serif / Inter Tight",
    head: "Instrument Serif",
    headWeights: "400",
    body: "Inter Tight",
    headWeight: 400,
    serif: true,
    fit: P(0.75, 0.4, 0.7, 0.8),
  },
  worksans: {
    label: "Work Sans",
    head: "Work Sans",
    headWeights: "600;800",
    body: "Work Sans",
    headWeight: 700,
    serif: false,
    fit: P(0.6, 0.4, 0.2, 0.4),
  },
};

// Maps the three fonts of the original template system onto pairs.
export const LEGACY_FONTS: Record<string, FontId> = {
  grotesk: "bricolage_hanken",
  serif: "fraunces_inter",
  rounded: "rubik_nunito",
};

export function googleFontsHref(id: FontId): string {
  const p = FONTS[id];
  const fam = (name: string, weights: string) =>
    `family=${name.replace(/ /g, "+")}:wght@${weights}`;
  const parts = [fam(p.head, p.headWeights)];
  if (p.body !== p.head) parts.push(fam(p.body, "400;500;700"));
  return `https://fonts.googleapis.com/css2?${parts.join("&")}&display=swap`;
}
