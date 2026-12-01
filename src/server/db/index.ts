// Database connection. Postgres in production (DATABASE_URL=postgres://…); embedded
// PGlite locally and in tests, so no database server has to be installed.
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { env } from "../env";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const MIGRATIONS = "./drizzle";
let dbPromise: Promise<Db> | undefined;

// Hosted Postgres (Neon, Supabase …) hands out libpq-style URLs. postgres.js forwards
// unknown query parameters to the server as settings, so libpq-only ones such as
// channel_binding would make the connection fail. sslmode is understood and kept.
const LIBPQ_ONLY = ["channel_binding", "gssencmode", "sslcompression", "connect_timeout"];
export function postgresUrl(url: string): string {
  const u = new URL(url);
  for (const k of LIBPQ_ONLY) u.searchParams.delete(k);
  return u.toString();
}

// DATABASE_DRIVER=neon-http talks to Neon over HTTPS (@neondatabase/serverless) instead
// of a TCP connection: for serverless/edge hosts, or networks where port 5432 is closed.
// It has no interactive transactions, which the app uses (bookings, admin), so the default,
// postgres.js over the pooled TCP connection, is the one to use, also on Vercel.
const useNeonHttp = () => env("DATABASE_DRIVER") === "neon-http";

async function connect(url: string): Promise<Db> {
  if (useNeonHttp()) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    return drizzle(neon(url), { schema }) as unknown as Db;
  }
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // prepare:false keeps it compatible with connection poolers (PgBouncer, Supabase, Neon).
    return drizzle(postgres(postgresUrl(url), { prepare: false, max: 5 }), { schema }) as unknown as Db;
  }
  // "memory://" for tests, otherwise a directory on disk (e.g. ./.data/pglite).
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  let client: InstanceType<typeof PGlite>;
  if (url === "memory://") client = new PGlite();
  else {
    const dir = url.replace(/^pglite:\/\//, "");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(dir, { recursive: true });
    client = new PGlite(dir);
  }
  const db = drizzle(client, { schema });
  // The embedded database is local only, so it is always brought up to date on start.
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  dbPromise ??= connect(env("DATABASE_URL") ?? "pglite://./.data/pglite");
  return dbPromise;
}

// Used by scripts/migrate.ts against a real Postgres database.
export async function migrateProduction(url: string) {
  if (useNeonHttp()) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    await migrate(drizzle(neon(url)), { migrationsFolder: MIGRATIONS });
    return;
  }
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  // onnotice: Postgres' "already exists, skipping" notices are expected on every start.
  const client = postgres(postgresUrl(url), { prepare: false, max: 1, onnotice: () => {} });
  await migrate(drizzle(client), { migrationsFolder: MIGRATIONS });
  await client.end();
}

// Tests get a fresh in-memory database each time.
export function resetDbForTests(url = "memory://") {
  dbPromise = connect(url);
  return dbPromise;
}

export { schema };
