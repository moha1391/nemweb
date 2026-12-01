// NemWeb's own look on its own pages, as admin sets it in Admin → Forside (Design and Farver).
// Empty values keep NemWeb's built-in look from src/styles.css.
import { FONTS, type FontId } from "@/lib/design/fonts";
import type { HomeContent } from "@/lib/home-content";

export type Brand = HomeContent["brand"];

// Ready colour sets: a main colour (buttons, links), an accent (the menu button, tags, glow)
// and a dark colour (the footer).
export const BRAND_PRESETS: { name: string; primary: string; accent: string; ink: string }[] = [
  { name: "NemWeb", primary: "", accent: "", ink: "" },
  { name: "Skov", primary: "#2f7d4f", accent: "#9fd27a", ink: "#17301f" },
  { name: "Hav", primary: "#1f5fbf", accent: "#7cc3f0", ink: "#0f2140" },
  { name: "Bær", primary: "#b0285a", accent: "#f39bb8", ink: "#3a1222" },
  { name: "Lavendel", primary: "#6a4fc9", accent: "#c3b3f5", ink: "#231a45" },
  { name: "Grafit", primary: "#2f3437", accent: "#f2c14e", ink: "#15181a" },
  { name: "Petrol", primary: "#0f6e6e", accent: "#f0a35e", ink: "#0d2a2a" },
];

export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

// Dark text on light colours, light text on dark ones.
function onColor(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l > 0.4 ? "oklch(0.22 0.03 45)" : "oklch(0.99 0.008 75)";
}

export const brandFont = (b: Brand): FontId | null => (b.font && b.font in FONTS ? (b.font as FontId) : null);

// CSS variables for the page's root element: they override the design tokens below it.
export function brandVars(b: Brand): Record<string, string> {
  const v: Record<string, string> = {};
  if (isHex(b.primary)) Object.assign(v, { "--primary": b.primary, "--primary-foreground": onColor(b.primary), "--ring": b.primary, "--leaf": b.primary });
  if (isHex(b.accent))
    Object.assign(v, {
      "--accent": b.accent,
      "--accent-foreground": onColor(b.accent),
      "--glow-1": `color-mix(in oklch, ${b.accent} 45%, transparent)`,
      "--glow-2": `color-mix(in oklch, ${b.accent} 25%, transparent)`,
    });
  if (isHex(b.ink)) Object.assign(v, { "--ink": b.ink, "--ink-foreground": onColor(b.ink) });
  return v;
}

// Headings and text in the chosen font pair (the class marks the page's root element).
export function brandCss(b: Brand, root: string): string {
  const f = brandFont(b);
  if (!f) return "";
  const p = FONTS[f];
  return `.${root}{font-family:"${p.body}",system-ui,sans-serif}.${root} :is(h1,h2,h3,h4,.font-display,.display-xl,.display-lg){font-family:"${p.head}",system-ui,sans-serif}`;
}
