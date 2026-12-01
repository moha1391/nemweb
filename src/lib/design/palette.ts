import { contrastRatio, hexToOklch, oklchToHex, type Oklch } from "./color";
import type { Rng } from "./random";
import type { Persona } from "./persona";

// Each strategy builds a whole palette from one brand hue.
export type PaletteId =
  | "papir"
  | "monokrom"
  | "komplementaer"
  | "jordnaer"
  | "terrakotta"
  | "pastel"
  | "natten"
  | "dybde"
  | "signal";

export const PALETTES: Record<PaletteId, { label: string; dark: boolean; fit: Persona }> = {
  papir: {
    label: "Papir & blæk",
    dark: false,
    fit: { modern: 0.3, playful: 0.3, expressive: 0.3, premium: 0.7 },
  },
  monokrom: {
    label: "Tone-i-tone",
    dark: false,
    fit: { modern: 0.7, playful: 0.3, expressive: 0.4, premium: 0.6 },
  },
  komplementaer: {
    label: "Komplementær kontrast",
    dark: false,
    fit: { modern: 0.6, playful: 0.8, expressive: 0.8, premium: 0.3 },
  },
  jordnaer: {
    label: "Jordnær & dæmpet",
    dark: false,
    fit: { modern: 0.3, playful: 0.3, expressive: 0.3, premium: 0.5 },
  },
  terrakotta: {
    label: "Varm terrakotta",
    dark: false,
    fit: { modern: 0.35, playful: 0.5, expressive: 0.6, premium: 0.65 },
  },
  pastel: {
    label: "Pastel",
    dark: false,
    fit: { modern: 0.6, playful: 0.9, expressive: 0.5, premium: 0.3 },
  },
  natten: {
    label: "Mørk med neonaccent",
    dark: true,
    fit: { modern: 0.9, playful: 0.5, expressive: 0.8, premium: 0.6 },
  },
  dybde: {
    label: "Dyb mørk luksus",
    dark: true,
    fit: { modern: 0.5, playful: 0.1, expressive: 0.4, premium: 0.95 },
  },
  signal: {
    label: "Signalfarver",
    dark: false,
    fit: { modern: 0.8, playful: 0.7, expressive: 0.95, premium: 0.2 },
  },
};

export interface Palette {
  primary: string;
  background: string;
  foreground: string;
  surface: string;
  accent2: string;
}

const mod = (h: number) => ((h % 360) + 360) % 360;

export function brandHue(hex: string | undefined, fallbackHue: number): { h: number; c: number } {
  const o = hex ? hexToOklch(hex) : null;
  if (!o || o.c < 0.03) return { h: fallbackHue, c: 0.14 };
  return { h: o.h, c: o.c };
}

function ensureContrast(start: Oklch, bg: string, min: number, direction: 1 | -1): string {
  let l = start.l;
  for (let i = 0; i < 50; i++) {
    const hex = oklchToHex({ ...start, l });
    if (contrastRatio(hex, bg) >= min) return hex;
    l += direction * 0.015;
    if (l < 0 || l > 1) break;
  }
  return direction < 0 ? "#111111" : "#ffffff";
}

export function buildPalette(id: PaletteId, hue: { h: number; c: number }, rng: Rng): Palette {
  const H = mod(hue.h + rng.range(-8, 8));
  const C = Math.max(0.09, Math.min(0.2, hue.c));
  const k = (l: number, c: number, h: number) => oklchToHex({ l, c, h: mod(h) });
  const p: Record<PaletteId, [bg: string, surface: string, primary: string, accent2: string]> = {
    papir: [k(0.965, 0.012, 85), k(0.935, 0.016, 85), k(0.52, C + 0.03, H), k(0.3, 0.03, H)],
    monokrom: [k(0.975, 0.012, H), k(0.93, 0.03, H), k(0.46, C, H), k(0.75, C * 0.6, H)],
    komplementaer: [
      k(0.985, 0.005, H),
      k(0.95, 0.025, H + 180),
      k(0.52, C + 0.04, H),
      k(0.72, 0.15, H + 180),
    ],
    jordnaer: [
      k(0.95, 0.02, 70),
      k(0.9, 0.035, H * 0.3 + 60),
      k(0.48, Math.min(0.1, C), H),
      k(0.62, 0.07, H + 40),
    ],
    // Cream, beige and a burnt accent: warm and editorial, like a bakery or a wine bar.
    terrakotta: [
      k(0.975, 0.016, 78),
      k(0.93, 0.03, 72),
      k(0.5, Math.max(0.12, C), H),
      k(0.32, 0.05, 50),
    ],
    pastel: [
      k(0.97, 0.025, H + 30),
      k(0.9, 0.06, H - 40),
      k(0.55, 0.15, H),
      k(0.85, 0.09, H + 120),
    ],
    natten: [k(0.17, 0.02, H + 200), k(0.23, 0.03, H + 200), k(0.82, 0.2, H), k(0.7, 0.18, H + 90)],
    dybde: [k(0.2, 0.04, H), k(0.26, 0.05, H), k(0.8, 0.1, 80), k(0.55, 0.08, H)],
    signal: [k(0.98, 0.004, H), k(0.88, 0.17, H + 60), k(0.55, 0.22, H), k(0.9, 0.18, H + 100)],
  };
  const [background, surface, primaryRaw, accent2] = p[id];
  const dark = PALETTES[id].dark;
  const foreground = dark
    ? ensureContrast({ l: 0.95, c: 0.01, h: H }, background, 10, 1)
    : ensureContrast(id === "terrakotta" || id === "jordnaer" || id === "papir" ? { l: 0.27, c: 0.045, h: 50 } : { l: 0.2, c: 0.02, h: H }, background, 10, -1);
  // Primary is also used for links and accents on the background: at least 3:1.
  const primary =
    contrastRatio(primaryRaw, background) >= 3
      ? primaryRaw
      : ensureContrast(hexToOklch(primaryRaw)!, background, 3, dark ? 1 : -1);
  return { primary, background, foreground, surface, accent2 };
}
