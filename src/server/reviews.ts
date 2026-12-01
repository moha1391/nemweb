// Reviews per site. Every customer function goes through ownedSite(), so a customer can
// only see and change reviews on their own sites.
import { and, asc, desc, eq, max } from "drizzle-orm";
import { getDb, schema } from "./db";
import { getOwnedSite } from "./sites";
import { env } from "./env";
import type { Review } from "@/lib/site";
import { forgetSites } from "./site-cache";

type Row = typeof schema.reviews.$inferSelect;

export const toReview = (r: Row): Review & { hidden: boolean; sortOrder: number } => ({
  id: r.id,
  author: r.author,
  text: r.text,
  rating: r.rating,
  date: r.reviewDate,
  source: r.source,
  hidden: r.hidden,
  sortOrder: r.sortOrder,
});

const order = [asc(schema.reviews.sortOrder), desc(schema.reviews.createdAt)];

export async function listSiteReviews(siteId: string, opts: { includeHidden: boolean }) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.reviews)
    .where(opts.includeHidden ? eq(schema.reviews.siteId, siteId) : and(eq(schema.reviews.siteId, siteId), eq(schema.reviews.hidden, false)))
    .orderBy(...order);
  return rows.map(toReview);
}

async function nextSort(siteId: string) {
  const db = await getDb();
  const [r] = await db.select({ m: max(schema.reviews.sortOrder) }).from(schema.reviews).where(eq(schema.reviews.siteId, siteId));
  return (r?.m ?? -1) + 1;
}

export interface ReviewInput {
  id?: string | undefined;
  author: string;
  text: string;
  rating: number;
  date?: string | null | undefined;
  hidden: boolean;
}

export async function saveReview(userId: string, siteId: string, input: ReviewInput) {
  forgetSites();
  if (!(await getOwnedSite(userId, siteId))) return null;
  const db = await getDb();
  const values = { author: input.author, text: input.text, rating: input.rating, reviewDate: input.date || null, hidden: input.hidden, updatedAt: new Date() };
  if (input.id) {
    const [row] = await db.update(schema.reviews).set(values).where(and(eq(schema.reviews.id, input.id), eq(schema.reviews.siteId, siteId))).returning();
    return row ? toReview(row) : null;
  }
  const [row] = await db.insert(schema.reviews).values({ ...values, siteId, sortOrder: await nextSort(siteId) }).returning();
  return toReview(row!);
}

export async function deleteReview(userId: string, siteId: string, id: string) {
  forgetSites();
  if (!(await getOwnedSite(userId, siteId))) return false;
  const db = await getDb();
  const rows = await db.delete(schema.reviews).where(and(eq(schema.reviews.id, id), eq(schema.reviews.siteId, siteId))).returning({ id: schema.reviews.id });
  return rows.length > 0;
}

// Moves one review up or down by swapping places with its neighbour.
export async function moveReview(userId: string, siteId: string, id: string, dir: -1 | 1) {
  forgetSites();
  if (!(await getOwnedSite(userId, siteId))) return false;
  const list = await listSiteReviews(siteId, { includeHidden: true });
  const i = list.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j]!, list[i]!];
  const db = await getDb();
  for (const [k, r] of list.entries()) if (r.sortOrder !== k) await db.update(schema.reviews).set({ sortOrder: k }).where(eq(schema.reviews.id, r.id));
  return true;
}

// Reviews typed into a browser draft become real rows when the draft is saved to an account.
export async function importItemsAsReviews(siteId: string, items: { title: string; text: string }[]) {
  forgetSites();
  const real = items.filter((it) => it.text.trim() && it.title.trim());
  if (!real.length) return;
  const db = await getDb();
  await db.insert(schema.reviews).values(real.map((it, i) => ({ siteId, author: it.title.slice(0, 120), text: it.text.slice(0, 2000), rating: 5, sortOrder: i })));
}

/* ---------- Google import (prepared) ----------
 * Uses the Places API (New) with GOOGLE_PLACES_API_KEY. Google returns at most the 5 most
 * relevant reviews. Google's terms limit storing Places content, so imported reviews are
 * marked source=google, shown "via Google", left out of schema.org markup, and replaced on
 * every import rather than kept forever. */

export const googleImportEnabled = () => !!env("GOOGLE_PLACES_API_KEY");

interface PlacesReview {
  name?: string;
  rating?: number;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: { displayName?: string };
  publishTime?: string;
}

export async function fetchGoogleReviews(placeId: string, fetcher: typeof fetch = fetch): Promise<PlacesReview[]> {
  const key = env("GOOGLE_PLACES_API_KEY");
  if (!key) throw new Error("Google-import er ikke slået til (GOOGLE_PLACES_API_KEY mangler).");
  const res = await fetcher(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=da`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "reviews" },
  });
  if (!res.ok) throw new Error(res.status === 404 || res.status === 400 ? "Google kender ikke det Place ID." : `Google svarede ${res.status}.`);
  const body = (await res.json()) as { reviews?: PlacesReview[] };
  return body.reviews ?? [];
}

export async function importGoogleReviews(userId: string, siteId: string, placeId: string, fetcher?: typeof fetch) {
  forgetSites();
  if (!(await getOwnedSite(userId, siteId))) return null;
  const found = (await fetchGoogleReviews(placeId, fetcher)).filter((r) => r.rating && (r.text?.text || r.originalText?.text));
  const db = await getDb();
  await db.delete(schema.reviews).where(and(eq(schema.reviews.siteId, siteId), eq(schema.reviews.source, "google")));
  let sort = await nextSort(siteId);
  for (const r of found)
    await db.insert(schema.reviews).values({
      siteId,
      source: "google",
      externalId: r.name ?? null,
      author: (r.authorAttribution?.displayName ?? "Google-bruger").slice(0, 120),
      text: (r.text?.text ?? r.originalText?.text ?? "").slice(0, 2000),
      rating: Math.max(1, Math.min(5, Math.round(r.rating!))),
      reviewDate: r.publishTime ? r.publishTime.slice(0, 10) : null,
      sortOrder: sort++,
    });
  return found.length;
}
