/*
 * NemWeb's logo: a round mark with an N drawn in one stroke, and the word NemWeb in Comfortaa
 * ("Web" in the brand orange). Its colours are fixed, so the logo stays the same when admin
 * changes the colours of NemWeb's own pages. One version for light and one for dark backgrounds.
 */
const ACCENT = "#EE9A4A";
const RUST = "#B4441A";
const INK = "#3B1F14";
const CREAM = "#FFF4E8";

// The mark alone: round (logo, avatars) or a rounded square (app icon).
export function BrandMark({ size = 32, dark = false, square = false, className = "" }: { size?: number; dark?: boolean | undefined; square?: boolean; className?: string }) {
  // Small marks get a slightly larger, bolder N so it stays legible.
  const small = size <= 24;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 ${className}`}>
      {square ? <rect width="64" height="64" rx="16" fill={ACCENT} /> : <circle cx="32" cy="32" r="32" fill={ACCENT} />}
      <path d={small ? "M21 44 V20 L43 44 V20" : "M22 43 V21 L42 43 V21"} fill="none" stroke={dark ? INK : "#FFFFFF"} strokeWidth={small ? 8 : 6.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Mark and word. `size` is the mark's size; the word follows it, always in Comfortaa (also when
// admin picks another font for NemWeb's pages).
export function BrandLogo({ size = 32, dark = false, className = "" }: { size?: number; dark?: boolean | undefined; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label="NemWeb">
      <BrandMark size={size} dark={dark} />
      <span aria-hidden="true" className="font-bold" style={{ fontFamily: '"Comfortaa", ui-rounded, system-ui, sans-serif', fontSize: size * 0.68, letterSpacing: "-0.02em", color: dark ? CREAM : INK }}>
        Nem<span style={{ color: dark ? ACCENT : RUST }}>Web</span>
      </span>
    </span>
  );
}
