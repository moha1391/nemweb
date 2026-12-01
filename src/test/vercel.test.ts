// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetDbForTests, schema } from "@/server/db";
import { withLock } from "@/server/lock";

describe("locks shared by several server instances", () => {
  it("waits for a key another instance holds, and takes over one whose holder died", async () => {
    const db = await resetDbForTests();
    // Another instance holds the key for a moment.
    await db.insert(schema.locks).values({ key: "k", holder: "other", expiresAt: new Date(Date.now() + 30_000) });
    let ran = false;
    const waiting = withLock("k", async () => (ran = true));
    await new Promise((r) => setTimeout(r, 150));
    expect(ran).toBe(false);
    const { eq } = await import("drizzle-orm");
    await db.delete(schema.locks).where(eq(schema.locks.key, "k"));
    await waiting;
    expect(ran).toBe(true);
    // Released afterwards.
    expect(await db.select().from(schema.locks)).toHaveLength(0);

    // A holder that crashed leaves an expired row; the next one takes the key at once.
    await db.insert(schema.locks).values({ key: "k", holder: "dead", expiresAt: new Date(Date.now() - 1) });
    expect(await withLock("k", async () => "ok")).toBe("ok");
  });

  it("runs work on the same key one at a time and frees the key after an error", async () => {
    await resetDbForTests();
    let inside = 0;
    let most = 0;
    const work = () =>
      withLock("same", async () => {
        most = Math.max(most, ++inside);
        await new Promise((r) => setTimeout(r, 10));
        inside--;
      });
    await Promise.all([work(), work(), work()]);
    expect(most).toBe(1);
    await expect(withLock("same", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await withLock("same", async () => 1)).toBe(1);
  });
});

describe("Vercel Cron", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sends reminders only when called with the cron secret", async () => {
    await resetDbForTests();
    const { cronReminders } = await import("@/server");
    const call = (auth?: string) => cronReminders(new Request("https://nemweb.dk/cron/reminders", { headers: auth ? { authorization: auth } : {} }));
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "hemmelig");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer forkert")).status).toBe(401);
    const ok = await call("Bearer hemmelig");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, sent: 0 });
  });
});
