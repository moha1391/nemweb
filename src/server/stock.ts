// Stock photos from Unsplash (https://unsplash.com/developers). Rules we follow:
// - the access key stays on the server (this module is the proxy);
// - images are hotlinked from the URLs Unsplash returns, never copied to our storage;
// - choosing a photo triggers its download_location (counts as a download for the photographer);
// - sites credit the photographer and Unsplash (see PhotoCredit and the site footer).
// Demo apps get 50 requests an hour, so searches are cached for an hour.
import { env } from "./env";

// Trimmed: a key pasted with a trailing space or line break is otherwise rejected as invalid.
const accessKey = () => env("UNSPLASH_ACCESS_KEY")?.trim() || undefined;
export const stockEnabled = () => !!accessKey();

export interface StockPhoto {
  id: string;
  // Hotlinked display URL (Unsplash resizes on the fly).
  url: string;
  thumb: string;
  alt: string;
  color: string;
  width: number;
  height: number;
  credit: { name: string; url: string };
  downloadLocation: string;
}

const UTM = "utm_source=nemweb&utm_medium=referral";
const cache = new Map<string, { at: number; photos: StockPhoto[] }>();
const CACHE_MS = 3600_000;

interface ApiPhoto {
  id: string;
  width: number;
  height: number;
  color: string | null;
  alt_description: string | null;
  description: string | null;
  urls: { raw: string; small: string };
  links: { download_location: string };
  user: { name: string; username: string };
}

const withParams = (raw: string, params: string) => `${raw}${raw.includes("?") ? "&" : "?"}${params}`;

function toPhoto(p: ApiPhoto): StockPhoto {
  return {
    id: p.id,
    url: withParams(p.urls.raw, "w=1600&q=80&fm=jpg&fit=max"),
    thumb: p.urls.small,
    alt: p.alt_description ?? p.description ?? "",
    color: p.color ?? "#cccccc",
    width: p.width,
    height: p.height,
    credit: { name: p.user.name, url: `https://unsplash.com/@${encodeURIComponent(p.user.username)}?${UTM}` },
    downloadLocation: p.links.download_location,
  };
}

export async function searchStock(query: string, page = 1, fetcher: typeof fetch = fetch): Promise<StockPhoto[]> {
  const key = accessKey();
  if (!key) throw new Error("Fotobanken er ikke slået til.");
  const q = query.trim().toLowerCase().slice(0, 80);
  const cacheKey = `${q}|${page}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.photos;
  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&page=${page}&per_page=18&orientation=landscape&content_filter=high`;
  const res = await fetcher(url, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } }).catch((e) => {
    console.error("[fotobank] kunne ikke nå Unsplash:", e instanceof Error ? e.message : e);
    return null;
  });
  if (!res) throw new Error("Fotobanken kunne ikke nås. Prøv igen om lidt.");
  if (!res.ok) console.error(`[fotobank] Unsplash svarede ${res.status}:`, (await res.clone().text().catch(() => "")).slice(0, 300));
  if (res.status === 401) throw new Error("Fotobanken er ikke sat rigtigt op (forkert nøgle).");
  if (res.status === 403 || res.status === 429) throw new Error("Fotobanken har travlt lige nu. Prøv igen om lidt.");
  if (!res.ok) throw new Error("Fotobanken svarede ikke.");
  const body = (await res.json()) as { results?: ApiPhoto[] };
  const photos = (body.results ?? []).map(toPhoto);
  cache.set(cacheKey, { at: Date.now(), photos });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return photos;
}

// Only Unsplash's own download_location URLs are called, so this cannot be used to make
// the server request arbitrary addresses.
export function isDownloadLocation(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname === "api.unsplash.com" && /^\/photos\/[A-Za-z0-9_-]+\/download$/.test(url.pathname);
  } catch {
    return false;
  }
}

export async function trackDownload(downloadLocation: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const key = accessKey();
  if (!key || !isDownloadLocation(downloadLocation)) return false;
  const res = await fetcher(downloadLocation, { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } });
  return res.ok;
}

export interface StockDiagnosis {
  configured: boolean;
  keyHint?: string;
  status?: number;
  ok?: boolean;
  message: string;
  remaining?: string | null;
  limit?: string | null;
}

// For the admin: one real request, with Unsplash's own answer. Never returns the key itself.
export async function diagnoseStock(fetcher: typeof fetch = fetch): Promise<StockDiagnosis> {
  const raw = env("UNSPLASH_ACCESS_KEY");
  const key = accessKey();
  if (!key) return { configured: false, message: "UNSPLASH_ACCESS_KEY er ikke sat på serveren (eller er tom). Tjek navnet i Vercel → Settings → Environment Variables, og at der er deployet igen efter ændringen." };
  const keyHint = `${key.slice(0, 4)}… (${key.length} tegn${raw !== key ? ", mellemrum eller linjeskift fjernet" : ""})`;
  const res = await fetcher("https://api.unsplash.com/search/photos?query=office&per_page=1", { headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } }).catch((e: unknown) => e as Error);
  if (res instanceof Error) return { configured: true, keyHint, message: `Serveren kunne ikke nå api.unsplash.com: ${res.message}` };
  const body = await res.text().catch(() => "");
  let detail = "";
  try {
    detail = ((JSON.parse(body) as { errors?: string[] }).errors ?? []).join(" ");
  } catch {
    detail = body.slice(0, 200);
  }
  const hints: Record<number, string> = {
    401: "Nøglen afvises. Brug Access Key (ikke Secret Key) fra jeres app på unsplash.com/oauth/applications.",
    403: "Adgang nægtet. Oftest er timegrænsen nået (demo: 50 forespørgsler i timen), eller appen er deaktiveret.",
    429: "For mange forespørgsler. Vent til næste hele time.",
  };
  const message = res.ok ? "Fotobanken virker." : `${hints[res.status] ?? "Unsplash svarede med en fejl."}${detail ? ` Unsplash siger: "${detail}"` : ""}`;
  return { configured: true, keyHint, status: res.status, ok: res.ok, message, remaining: res.headers.get("x-ratelimit-remaining"), limit: res.headers.get("x-ratelimit-limit") };
}

// Unsplash search works best in English; Danish industries start from these words.
export const STOCK_QUERIES: Record<string, string> = {
  elektriker: "electrician",
  vvs: "plumber",
  restaurant: "restaurant interior",
  rengoering: "cleaning home",
  skoenhed: "hair salon",
  fitness: "gym training",
  konsulent: "business meeting",
  byggeri: "carpenter construction",
  andet: "small business",
};
