// Photos for the wizard's cards (areas and trades). Each is searched once in the photo bank
// and kept in the database, so after the first visitors the cards cost no Unsplash requests.
// New searches are limited per hour, leaving room for customers' own searches.
import { inArray, like } from "drizzle-orm";
import { getDb, schema } from "./db";
import { STOCK_QUERIES, searchStock, stockEnabled, trackDownload } from "./stock";
import { CATEGORIES, TRADES } from "@/lib/trades";

export type CardPhoto = { url: string; credit: { name: string; url: string } };

export const CARD_SEARCHES_PER_HOUR = 20;
let hour = { start: 0, used: 0 };

// "cat:bygge" or "trade:toemrer" → the English search for its photo.
export function cardQuery(key: string): string | undefined {
  const [kind, id] = key.split(":");
  return kind === "cat" ? CATEGORIES.find((c) => c.id === id)?.q : kind === "trade" ? TRADES.find((t) => t.id === id)?.q : undefined;
}

export const ALL_CARD_KEYS = [...CATEGORIES.map((c) => `cat:${c.id}`), ...TRADES.map((t) => `trade:${t.id}`)];

export async function cardPhotos(keys: string[], maxNew = 3): Promise<Record<string, CardPhoto>> {
  const wanted = [...new Set(keys)].filter((k) => cardQuery(k));
  if (!wanted.length) return {};
  const db = await getDb();
  const rows = await db.select().from(schema.stockCache).where(inArray(schema.stockCache.key, wanted));
  const out: Record<string, CardPhoto> = Object.fromEntries(rows.map((r) => [r.key, { url: r.url, credit: r.credit as CardPhoto["credit"] }]));
  if (!stockEnabled()) return out;
  const now = Date.now();
  if (now - hour.start > 3600_000) hour = { start: now, used: 0 };
  for (const key of wanted.filter((k) => !out[k]).slice(0, maxNew)) {
    if (hour.used >= CARD_SEARCHES_PER_HOUR) break;
    hour.used++;
    try {
      const [photo] = await searchStock(cardQuery(key)!);
      if (!photo) continue;
      // Cards are small: a narrower image loads faster.
      const url = photo.url.replace("w=1600", "w=800");
      await db.insert(schema.stockCache).values({ key, url, credit: photo.credit }).onConflictDoNothing();
      out[key] = { url, credit: photo.credit };
      void trackDownload(photo.downloadLocation).catch(() => false);
    } catch {
      break;
    }
  }
  return out;
}

// Admin: how many cards have their photo, and fetch more (within the hour's limit).
export async function warmCardPhotos(): Promise<{ have: number; total: number }> {
  const db = await getDb();
  const have = new Set((await db.select({ key: schema.stockCache.key }).from(schema.stockCache)).map((r) => r.key));
  await cardPhotos(ALL_CARD_KEYS.filter((k) => !have.has(k)), CARD_SEARCHES_PER_HOUR);
  await showcasePhotos(Object.keys(STOCK_QUERIES), Object.keys(STOCK_QUERIES).length);
  const after = await db.select({ key: schema.stockCache.key }).from(schema.stockCache);
  return { have: after.filter((r) => ALL_CARD_KEYS.includes(r.key)).length, total: ALL_CARD_KEYS.length };
}

/* ---------- Photos for the example sites ---------- */

// The example sites on NemWeb's own pages (Skabeloner, the front page) get a few real photos
// per industry when the admin has not chosen any: one search per industry, kept for good.
export const SHOWCASE_COUNT = 6;

export async function showcasePhotos(industries: string[], maxNew = 1): Promise<Record<string, CardPhoto[]>> {
  const db = await getDb();
  const rows = await db.select().from(schema.stockCache).where(like(schema.stockCache.key, "show:%"));
  const out: Record<string, CardPhoto[]> = {};
  for (const r of rows.sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }))) {
    const ind = r.key.split(":")[1]!;
    (out[ind] ??= []).push({ url: r.url, credit: r.credit as CardPhoto["credit"] });
  }
  if (!stockEnabled()) return out;
  const now = Date.now();
  if (now - hour.start > 3600_000) hour = { start: now, used: 0 };
  for (const ind of industries.filter((i) => !out[i]?.length && STOCK_QUERIES[i]).slice(0, maxNew)) {
    if (hour.used >= CARD_SEARCHES_PER_HOUR) break;
    hour.used++;
    try {
      const photos = (await searchStock(STOCK_QUERIES[ind]!)).slice(0, SHOWCASE_COUNT);
      const list = photos.map((p) => ({ url: p.url.replace("w=1600", "w=1200"), credit: p.credit }));
      if (!list.length) continue;
      await db.insert(schema.stockCache).values(list.map((p, i) => ({ key: `show:${ind}:${i}`, url: p.url, credit: p.credit }))).onConflictDoNothing();
      out[ind] = list;
      for (const p of photos) void trackDownload(p.downloadLocation).catch(() => false);
    } catch {
      break;
    }
  }
  return out;
}
