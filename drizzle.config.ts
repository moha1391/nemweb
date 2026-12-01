import { defineConfig } from "drizzle-kit";

// Generates SQL migrations in /drizzle from src/server/db/schema.ts (`bun run db:generate`).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
});
