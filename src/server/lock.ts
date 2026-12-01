// "Check the limit, then act" must not run twice at once for the same key, or parallel
// requests all pass the check before any of them is counted. Requests with the same key
// wait for each other here.
//
// Two layers: within one process, requests queue up in memory (no database round trips);
// across processes (Vercel runs several instances), the first in the queue also holds a row
// in the `locks` table. A row whose holder died expires after LEASE_MS, so a crash never
// blocks a key for good. Works with every driver (postgres.js, neon-http, PGlite).
import { and, eq, lt } from "drizzle-orm";
import { getDb, schema } from "./db";

const LEASE_MS = 30_000;
const WAIT_MS = 15_000;
const tails = new Map<string, Promise<unknown>>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function acquire(key: string): Promise<string> {
  const db = await getDb();
  const holder = crypto.randomUUID();
  const deadline = Date.now() + WAIT_MS;
  for (let attempt = 0; ; attempt++) {
    const expiresAt = new Date(Date.now() + LEASE_MS);
    // Take the key if it is free, or if the one holding it has run out of time.
    const [got] = await db
      .insert(schema.locks)
      .values({ key, holder, expiresAt })
      .onConflictDoUpdate({ target: schema.locks.key, set: { holder, expiresAt }, where: lt(schema.locks.expiresAt, new Date()) })
      .returning({ holder: schema.locks.holder });
    if (got?.holder === holder) return holder;
    if (Date.now() > deadline) throw new Error(`Låsen ${key} blev ikke ledig.`);
    await sleep(Math.min(25 * 2 ** attempt, 250) + Math.random() * 25);
  }
}

async function release(key: string, holder: string) {
  const db = await getDb();
  await db.delete(schema.locks).where(and(eq(schema.locks.key, key), eq(schema.locks.holder, holder)));
}

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const before = tails.get(key) ?? Promise.resolve();
  let done!: () => void;
  const mine = new Promise<void>((r) => (done = r));
  const tail = before.then(() => mine);
  tails.set(key, tail);
  await before.catch(() => {});
  try {
    const holder = await acquire(key);
    try {
      return await fn();
    } finally {
      await release(key, holder).catch((e: unknown) => console.error(`[lock] ${key} kunne ikke frigives:`, e));
    }
  } finally {
    done();
    if (tails.get(key) === tail) tails.delete(key);
  }
}
