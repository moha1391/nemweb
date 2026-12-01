// Applies migrations to the Postgres database (production/staging).
// The local PGlite database migrates itself on start, so this is only needed for Postgres.
// Migrations use the direct connection when there is one (Neon: DATABASE_URL_UNPOOLED),
// because the pooled one (PgBouncer, transaction mode) does not keep session state.
import { migrateProduction } from "../src/server/db";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url || !/^postgres(ql)?:\/\//.test(url)) {
  console.error("DATABASE_URL skal pege på en Postgres-database (postgres://…).");
  process.exit(1);
}
await migrateProduction(url);
console.log("Migrationer kørt.");
