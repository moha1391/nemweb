// "Check the limit, then act" must not run twice at once for the same key, or parallel
// requests all pass the check before any of them is counted. Requests with the same key
// wait for each other here. This holds within one server process, which is how NemWeb runs
// (WEB_CONCURRENCY=1 on Render); with several instances, use a database lock instead.
const tails = new Map<string, Promise<unknown>>();

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const before = tails.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const tail = before.then(() => mine);
  tails.set(key, tail);
  await before.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (tails.get(key) === tail) tails.delete(key);
  }
}
