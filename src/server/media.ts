// Uploaded images. The browser compresses before upload (src/lib/image.ts); the server
// trusts nothing it is told: the type comes from the file's own bytes, and only raster
// formats are accepted (no SVG, which can carry scripts).
import { and, count, desc, eq, sum } from "drizzle-orm";
import { getDb, schema } from "./db";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_IMAGES_PER_USER = 300;
export const MAX_BYTES_PER_USER = 150 * 1024 * 1024;

export function sniffImage(buf: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...buf.subarray(from, to));
  if (buf.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export type UploadResult = { ok: true; id: string } | { ok: false; error: string };

export async function saveImage(userId: string, b64: string, size?: { width: number; height: number }): Promise<UploadResult> {
  const buf = Buffer.from(b64, "base64");
  if (!buf.length) return { ok: false, error: "Filen er tom." };
  if (buf.length > MAX_IMAGE_BYTES) return { ok: false, error: "Billedet er for stort (maks 3 MB efter komprimering)." };
  const mime = sniffImage(buf);
  if (!mime) return { ok: false, error: "Filtypen understøttes ikke. Brug JPG, PNG eller WebP." };
  const db = await getDb();
  const [used] = await db.select({ n: count(), bytes: sum(schema.media.bytes) }).from(schema.media).where(eq(schema.media.userId, userId));
  if ((used?.n ?? 0) >= MAX_IMAGES_PER_USER || Number(used?.bytes ?? 0) + buf.length > MAX_BYTES_PER_USER)
    return { ok: false, error: "Du har nået grænsen for billeder. Kontakt os, hvis du har brug for mere plads." };
  const [row] = await db
    .insert(schema.media)
    .values({ userId, mime, dataB64: buf.toString("base64"), bytes: buf.length, width: size?.width ?? null, height: size?.height ?? null })
    .returning({ id: schema.media.id });
  return { ok: true, id: row!.id };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function loadImage(id: string): Promise<{ mime: string; body: Buffer } | null> {
  if (!UUID.test(id)) return null;
  const db = await getDb();
  const [row] = await db.select({ mime: schema.media.mime, dataB64: schema.media.dataB64 }).from(schema.media).where(eq(schema.media.id, id));
  return row ? { mime: row.mime, body: Buffer.from(row.dataB64, "base64") } : null;
}

export async function deleteImage(userId: string, id: string) {
  if (!UUID.test(id)) return;
  const db = await getDb();
  await db.delete(schema.media).where(and(eq(schema.media.id, id), eq(schema.media.userId, userId)));
}

// The customer's media library: newest first, with what each is used on, and the quota.
export async function listImages(userId: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.media.id, bytes: schema.media.bytes, width: schema.media.width, height: schema.media.height, createdAt: schema.media.createdAt })
    .from(schema.media)
    .where(eq(schema.media.userId, userId))
    .orderBy(desc(schema.media.createdAt));
  const sites = await db.select({ data: schema.sites.data }).from(schema.sites).where(eq(schema.sites.userId, userId));
  const docs = sites.map((s) => JSON.stringify(s.data));
  const usedBy = (id: string) => sites.filter((_, i) => docs[i]!.includes(`/media/${id}`)).map((s) => (s.data as { business?: { name?: string } }).business?.name ?? "");
  return {
    images: rows.map((r) => ({ ...r, url: `/media/${r.id}`, createdAt: r.createdAt.toISOString(), usedOn: usedBy(r.id) })),
    count: rows.length,
    bytes: rows.reduce((a, r) => a + r.bytes, 0),
    maxCount: MAX_IMAGES_PER_USER,
    maxBytes: MAX_BYTES_PER_USER,
  };
}

// Only images no site uses can be deleted, so a page never ends up with a broken picture.
export async function deleteUnusedImage(userId: string, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Billedet findes ikke." };
  const db = await getDb();
  const sites = await db.select({ data: schema.sites.data }).from(schema.sites).where(eq(schema.sites.userId, userId));
  if (sites.some((s) => JSON.stringify(s.data).includes(`/media/${id}`))) return { ok: false, error: "Billedet bruges på din side. Skift det ud i editoren først." };
  await deleteImage(userId, id);
  return { ok: true };
}

// GET /media/<id>: images are public (they are shown on public websites); ids are
// random UUIDs and never change, so they can be cached forever.
export async function serveMedia(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const m = /^\/media\/([0-9a-f-]{36})$/.exec(url.pathname);
  if (!m || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const img = await loadImage(m[1]!);
  if (!img) return new Response("Ikke fundet", { status: 404 });
  return new Response(request.method === "HEAD" ? null : new Uint8Array(img.body), {
    headers: {
      "content-type": img.mime,
      "content-length": String(img.body.length),
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

const AI_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type AiImageSource = { type: "url"; url: string } | { type: "base64"; media_type: (typeof AI_IMAGE_TYPES)[number]; data: string };

// Pictures for the AI to look at (descriptions for Google): uploaded ones by their bytes, public
// https ones by their URL. Others (and unsupported formats) are left out.
export async function imagesForAi(urls: string[]): Promise<{ url: string; source: AiImageSource }[]> {
  const out = await Promise.all(
    urls.map(async (url) => {
      const own = /^\/media\/([0-9a-f-]{36})$/.exec(url);
      if (own) {
        const img = await loadImage(own[1]!);
        const mime = AI_IMAGE_TYPES.find((t) => t === img?.mime);
        return img && mime ? { url, source: { type: "base64" as const, media_type: mime, data: img.body.toString("base64") } } : null;
      }
      return /^https:\/\//.test(url) ? { url, source: { type: "url" as const, url } } : null;
    }),
  );
  return out.filter((x) => !!x);
}
