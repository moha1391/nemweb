// Generative SVG graphics. Replaces the shared stock photo that made every site in an
// industry look the same: each site gets its own imagery from its style, colors and seed.
import { createRng, type Rng } from "./random";

export type ArtStyle = "geometric" | "blobs" | "lines" | "grain" | "grid" | "arches";

export const ART_STYLES: Record<ArtStyle, string> = {
  geometric: "Geometrisk",
  blobs: "Organiske former",
  lines: "Linjer",
  grain: "Kornet gradient",
  grid: "Gitter",
  arches: "Buer",
};

interface ArtColors {
  primary: string;
  accent2: string;
  surface: string;
  foreground: string;
  background: string;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

function blobPath(rng: Rng, cx: number, cy: number, radius: number, points: number): string {
  const pts = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const rr = radius * rng.range(0.7, 1.15);
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr] as const;
  });
  const at = (i: number) => pts[(i + points) % points]!;
  let d = `M${r1(at(0)[0])},${r1(at(0)[1])}`;
  for (let i = 0; i < points; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)},${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)},${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])},${r1(p2[1])}`;
  }
  return d + "Z";
}

const int = (rng: Rng, min: number, max: number) => Math.floor(rng.range(min, max + 1));

const STYLES: Record<
  ArtStyle,
  (rng: Rng, c: ArtColors, w: number, h: number, id: number) => string
> = {
  geometric(rng, c, w, h) {
    const cols = int(rng, 3, 5);
    const rows = Math.max(2, Math.round((cols * h) / w));
    const cw = w / cols;
    const ch = h / rows;
    const fills = [c.primary, c.accent2, c.surface, c.foreground];
    let out = `<rect width="${w}" height="${h}" fill="${c.background}"/>`;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const f = rng.pick(fills);
        const [X, Y] = [x * cw, y * ch];
        const t = int(rng, 0, 4);
        if (t === 0)
          out += `<rect x="${r1(X)}" y="${r1(Y)}" width="${r1(cw)}" height="${r1(ch)}" fill="${f}"/>`;
        else if (t === 1)
          out += `<circle cx="${r1(X + cw / 2)}" cy="${r1(Y + ch / 2)}" r="${r1(Math.min(cw, ch) / 2)}" fill="${f}"/>`;
        else if (t === 2)
          out += `<path d="M${r1(X)},${r1(Y + ch)} L${r1(X + cw)},${r1(Y + ch)} L${r1(X + cw)},${r1(Y)}Z" fill="${f}"/>`;
        else if (t === 3)
          out += `<path d="M${r1(X)},${r1(Y + ch)} A${r1(cw)},${r1(ch)} 0 0 1 ${r1(X + cw)},${r1(Y)} L${r1(X + cw)},${r1(Y + ch)}Z" fill="${f}"/>`;
      }
    return out;
  },
  blobs(rng, c, w, h) {
    const fills = [c.primary, c.accent2, c.background];
    let out = `<rect width="${w}" height="${h}" fill="${c.surface}"/>`;
    const n = int(rng, 3, 5);
    for (let i = 0; i < n; i++)
      out += `<path d="${blobPath(rng, rng.range(0.15, 0.85) * w, rng.range(0.15, 0.85) * h, rng.range(0.25, 0.5) * Math.min(w, h), int(rng, 5, 9))}" fill="${fills[i % fills.length]}" opacity="${r1(rng.range(0.75, 1))}"/>`;
    return out;
  },
  lines(rng, c, w, h) {
    const n = int(rng, 14, 26);
    const amp = rng.range(10, 40);
    const freq = rng.range(1, 3);
    let out = `<rect width="${w}" height="${h}" fill="${c.surface}"/>`;
    for (let i = 0; i < n; i++) {
      const y0 = (i / n) * h * 1.1;
      let d = `M0,${r1(y0)}`;
      for (let x = 0; x <= w; x += w / 24)
        d += ` L${r1(x)},${r1(y0 + Math.sin((x / w) * Math.PI * freq + i * 0.3) * amp)}`;
      const strong = i % 5 === 0;
      out += `<path d="${d}" fill="none" stroke="${strong ? c.primary : c.foreground}" stroke-width="${strong ? 3 : 1}" opacity="${strong ? 1 : 0.3}"/>`;
    }
    return out;
  },
  grain(rng, c, w, h, id) {
    return `<defs><radialGradient id="g${id}" cx="${r1(rng.range(0.2, 0.8))}" cy="${r1(rng.range(0.2, 0.8))}" r="0.9"><stop offset="0" stop-color="${c.accent2}"/><stop offset="0.55" stop-color="${c.primary}"/><stop offset="1" stop-color="${c.foreground}"/></radialGradient><filter id="n${id}"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs><rect width="${w}" height="${h}" fill="url(#g${id})"/><rect width="${w}" height="${h}" filter="url(#n${id})"/><circle cx="${r1(rng.range(0.3, 0.7) * w)}" cy="${r1(rng.range(0.3, 0.6) * h)}" r="${r1(Math.min(w, h) * 0.16)}" fill="${c.background}" opacity="0.85"/>`;
  },
  grid(rng, c, w, h) {
    const step = int(rng, 28, 48);
    let out = `<rect width="${w}" height="${h}" fill="${c.surface}"/>`;
    for (let x = 0; x <= w; x += step)
      out += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="${c.foreground}" stroke-opacity="0.12"/>`;
    for (let y = 0; y <= h; y += step)
      out += `<line x1="0" y1="${y}" x2="${w}" y2="${y}" stroke="${c.foreground}" stroke-opacity="0.12"/>`;
    const k = int(rng, 5, 9);
    for (let i = 0; i < k; i++) {
      const s = step * int(rng, 1, 3);
      out += `<rect x="${int(rng, 0, Math.floor(w / step) - 2) * step}" y="${int(rng, 0, Math.floor(h / step) - 2) * step}" width="${s}" height="${s}" fill="${i % 2 ? c.primary : c.accent2}"/>`;
    }
    return out;
  },
  arches(rng, c, w, h) {
    const n = int(rng, 3, 4);
    const aw = w / n;
    const fills = [c.primary, c.accent2, c.surface, c.foreground];
    let out = `<rect width="${w}" height="${h}" fill="${c.surface}"/>`;
    for (let i = 0; i < n; i++) {
      const top = rng.range(0.15, 0.45) * h;
      const x = i * aw + aw * 0.08;
      const ww = aw * 0.84;
      out += `<path d="M${r1(x)},${h} L${r1(x)},${r1(top + ww / 2)} A${r1(ww / 2)},${r1(ww / 2)} 0 0 1 ${r1(x + ww)},${r1(top + ww / 2)} L${r1(x + ww)},${h}Z" fill="${fills[(i + int(rng, 0, 3)) % fills.length]}"/>`;
    }
    return out;
  },
};

export function renderArt(
  style: ArtStyle,
  colors: ArtColors,
  seed: string,
  w = 800,
  h = 600,
): string {
  const rng = createRng(`${seed}|${style}|${w}x${h}`);
  const id = Math.floor(rng.next() * 1e6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${STYLES[style](rng, colors, w, h, id)}</svg>`;
}

export const artDataUri = (...args: Parameters<typeof renderArt>) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(renderArt(...args))}`;
