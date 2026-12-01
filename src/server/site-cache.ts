// Published customer sites, kept in memory for a minute: a visit then needs no database at all,
// and if the database has a hiccup the last known version is shown instead of an error page.
// Every change to a site, its reviews or its booking clears this instance's cache, so customers
// usually see their changes at once. On Vercel another running instance may still show the old
// version until its minute is up; the minute bounds anything missed.
const TTL = 60_000;
const MAX = 2000;
// Changes clear the cache as they begin; what is read while a change is being written (the
// next few seconds) is shown but not kept, so an old version can never stick.
const SETTLE = 5_000;
const entries = new Map<string, { at: number; value: unknown }>();
let lastForget = 0;

export async function cachedSite<T>(slug: string, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(slug);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const started = Date.now();
  try {
    const value = await load();
    if (started - lastForget > SETTLE) {
      if (entries.size >= MAX) entries.delete(entries.keys().next().value!);
      entries.set(slug, { at: Date.now(), value });
    }
    return value;
  } catch (e) {
    if (hit) {
      console.error(`[site-cache] viser den gemte udgave af ${slug}:`, e instanceof Error ? e.message : e);
      return hit.value as T;
    }
    throw e;
  }
}

export function forgetSites() {
  entries.clear();
  lastForget = Date.now();
}
