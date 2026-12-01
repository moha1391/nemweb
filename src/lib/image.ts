// Shrinks a photo in the browser before it is uploaded or stored: phone pictures of
// 5–10 MB become ~150–400 KB WebP (JPEG where WebP encoding is missing), max 1600 px.
export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
}

export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<CompressedImage> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") throw new Error("Vælg et billede (JPG, PNG, WebP eller HEIC).");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Billedet kunne ikke læses. Gem det som JPG og prøv igen.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, quality));
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  if (!blob) throw new Error("Billedet kunne ikke komprimeres.");
  return { blob, width, height };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// Logos keep their transparency (WebP with alpha, PNG as fallback) and SVG logos are
// drawn to a bitmap first, so no script-capable SVG is ever stored or served.
export async function compressLogo(file: File, maxSide = 800): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Vælg en billedfil (PNG, JPG, WebP eller SVG).");
  const src = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Logoet kunne ikke læses. Prøv en PNG-fil."));
      i.src = src;
    });
    const w0 = img.naturalWidth || 800;
    const h0 = img.naturalHeight || 400;
    const scale = Math.min(1, maxSide / Math.max(w0, h0)) || 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const encode = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.9));
    let blob = await encode("image/webp");
    if (!blob || blob.type !== "image/webp") blob = await encode("image/png");
    if (!blob) throw new Error("Logoet kunne ikke gemmes.");
    return { blob, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(src);
  }
}

// The logo's main colour (most common clearly coloured pixel), to suggest as brand colour.
export async function dominantColor(url: string): Promise<string | null> {
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = url;
  });
  if (!img) return null;
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 48, 48);
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, 48, 48).data;
  } catch {
    return null;
  }
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i]!, data[i + 1]!, data[i + 2]!, data[i + 3]!];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Skip transparent, near-white, near-black and grey pixels.
    if (a < 200 || max < 40 || min > 225 || max - min < 40) continue;
    const k = `${r >> 5}${g >> 5}${b >> 5}`;
    const e = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    buckets.set(k, { n: e.n + 1, r: e.r + r, g: e.g + g, b: e.b + b });
  }
  const best = [...buckets.values()].sort((a, b) => b.n - a.n)[0];
  if (!best || best.n < 8) return null;
  const hex = (v: number) => Math.round(v / best.n).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}
