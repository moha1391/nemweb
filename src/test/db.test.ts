// @vitest-environment node
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { resetDbForTests, schema } from "@/server/db";
import { getSetting, setSetting, DEFAULT_SETTINGS } from "@/server/settings";

describe("database", () => {
  it("applies every migration and stores rows", async () => {
    const db = await resetDbForTests();
    const tables = await db.execute<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = 'public'" as never,
    );
    const names = (tables as unknown as { rows: { table_name: string }[] }).rows.map((r) => r.table_name);
    for (const t of ["users", "sessions", "sites", "reviews", "addons", "subscriptions", "user_addons", "chat_conversations", "chat_messages", "site_analyses", "leads", "audit_log", "settings", "cookie_consents"])
      expect(names).toContain(t);

    const [u] = await db.insert(schema.users).values({ email: "Kunde@Eksempel.dk", passwordHash: "x" }).returning();
    expect(u!.role).toBe("customer");
    await expect(db.insert(schema.users).values({ email: "kunde@eksempel.dk", passwordHash: "y" })).rejects.toThrow();
    const found = await db.select().from(schema.users).where(eq(schema.users.id, u!.id));
    expect(found).toHaveLength(1);
  });

  it("returns defaults for settings until they are saved", async () => {
    await resetDbForTests();
    expect(await getSetting("features.signup")).toBe(DEFAULT_SETTINGS["features.signup"]);
    await setSetting("features.signup", false);
    expect(await getSetting("features.signup")).toBe(false);
  });
});
