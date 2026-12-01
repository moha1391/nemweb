// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/auth/crypto";
import { base32Encode, totpCode, verifyTotp } from "@/server/auth/totp";
import {
  getSession,
  loginAdmin,
  loginCustomer,
  MAX_FAILED_LOGINS,
  requestPasswordReset,
  resetPassword,
  signupCustomer,
  verifyEmail,
} from "@/server/auth/service";

const req = { ip: "203.0.113.7", userAgent: "vitest" };
const ADMIN_PW = "korrekt-hest-batteri-hæfteklamme";

async function seedAdmin() {
  const db = await getDb();
  await db.insert(schema.users).values({ username: "chef", email: "chef@nemweb.dk", passwordHash: await hashPassword(ADMIN_PW), role: "superadmin", emailVerifiedAt: new Date() });
}

// Pulls the token out of the newest e-mail sent to `to`, as a customer would click it.
async function tokenFromMail(to: string, param = "token") {
  const db = await getDb();
  const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, to)).orderBy(desc(schema.emailOutbox.createdAt));
  return decodeURIComponent(new RegExp(`${param}=([^\\s&"]+)`).exec(mail!.text)![1]!);
}

async function verifiedCustomer(email = "kunde@eksempel.dk", password = "kundens-kodeord-123") {
  await signupCustomer({ email, password, name: "Kunde" });
  await verifyEmail(await tokenFromMail(email));
  return { email, password };
}

describe("passwords and TOTP", () => {
  it("hashes with argon2id and verifies", async () => {
    const h = await hashPassword("hemmeligt-kodeord");
    expect(h).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword("hemmeligt-kodeord", h)).toBe(true);
    expect(await verifyPassword("forkert", h)).toBe(false);
  });

  it("matches the RFC 6238 test vector", async () => {
    const secret = base32Encode(new TextEncoder().encode("12345678901234567890"));
    expect(await totpCode(secret, 59_000)).toBe("287082");
    expect(await verifyTotp(secret, "287082", 59_000)).toBe(true);
    expect(await verifyTotp(secret, "000000", 59_000)).toBe(false);
  });
});

describe("admin login", () => {
  beforeEach(async () => {
    await resetDbForTests();
    await seedAdmin();
  });

  it("logs in the superadmin and issues an admin session", async () => {
    const res = await loginAdmin("chef", ADMIN_PW, req);
    expect(res.ok).toBe(true);
    if (res.ok) expect((await getSession(res.token, "admin"))?.user.username).toBe("chef");
  });

  it("gives the same answer for a wrong user and a wrong password", async () => {
    const a = await loginAdmin("findes-ikke", ADMIN_PW, req);
    const b = await loginAdmin("chef", "forkert", req);
    expect(a).toEqual(b);
  });

  it("locks the account after repeated failures, even for the right password", async () => {
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) await loginAdmin("chef", "forkert", req);
    const res = await loginAdmin("chef", ADMIN_PW, req);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.locked).toBe(true);
  });

  it("requires the TOTP code once two-factor is enabled", async () => {
    const db = await getDb();
    const secret = base32Encode(new TextEncoder().encode("abcdefghijabcdefghij"));
    await db.update(schema.users).set({ totpSecret: secret, totpEnabled: true }).where(eq(schema.users.username, "chef"));
    const first = await loginAdmin("chef", ADMIN_PW, req);
    expect(first.ok).toBe(false);
    if (!first.ok) expect(first.needsTotp).toBe(true);
    expect((await loginAdmin("chef", ADMIN_PW, req, await totpCode(secret))).ok).toBe(true);
  });
});

describe("role separation", () => {
  beforeEach(async () => {
    await resetDbForTests();
    await seedAdmin();
  });

  it("never lets a customer into the admin", async () => {
    const c = await verifiedCustomer();
    const portal = await loginCustomer(c.email, c.password, req);
    expect(portal.ok).toBe(true);
    if (portal.ok) {
      expect(await getSession(portal.token, "portal")).not.toBeNull();
      expect(await getSession(portal.token, "admin")).toBeNull();
    }
    // A customer's credentials do not work on the admin login either.
    expect((await loginAdmin(c.email, c.password, req)).ok).toBe(false);
  });

  it("does not let the superadmin use the customer portal", async () => {
    expect((await loginCustomer("chef@nemweb.dk", ADMIN_PW, req)).ok).toBe(false);
    const admin = await loginAdmin("chef", ADMIN_PW, req);
    if (admin.ok) expect(await getSession(admin.token, "portal")).toBeNull();
  });

  it("drops the session when the account is deactivated", async () => {
    const c = await verifiedCustomer();
    const res = await loginCustomer(c.email, c.password, req);
    const db = await getDb();
    await db.update(schema.users).set({ disabledAt: new Date() }).where(eq(schema.users.email, c.email));
    if (res.ok) expect(await getSession(res.token, "portal")).toBeNull();
  });
});

describe("customer sign-up and passwords", () => {
  beforeEach(() => resetDbForTests());

  it("requires e-mail verification before login", async () => {
    await signupCustomer({ email: "ny@eksempel.dk", password: "langt-nok-kodeord", name: "Ny" });
    expect((await loginCustomer("ny@eksempel.dk", "langt-nok-kodeord", req)).ok).toBe(false);
    expect(await verifyEmail(await tokenFromMail("ny@eksempel.dk"))).toBe(true);
    expect((await loginCustomer("NY@eksempel.dk", "langt-nok-kodeord", req)).ok).toBe(true);
  });

  it("rejects short passwords", async () => {
    expect(await signupCustomer({ email: "a@b.dk", password: "kort", name: "" })).toMatchObject({ ok: false });
  });

  it("resets the password once and logs out existing sessions", async () => {
    const c = await verifiedCustomer();
    const before = await loginCustomer(c.email, c.password, req);
    await requestPasswordReset(c.email);
    const token = await tokenFromMail(c.email);
    expect(await resetPassword(token, "helt-nyt-kodeord-42")).toMatchObject({ ok: true });
    expect(await resetPassword(token, "endnu-et-kodeord-42")).toMatchObject({ ok: false });
    if (before.ok) expect(await getSession(before.token, "portal")).toBeNull();
    expect((await loginCustomer(c.email, "helt-nyt-kodeord-42", req)).ok).toBe(true);
  });

  it("logs the customer in after a new password, but never the admin", async () => {
    const c = await verifiedCustomer();
    await requestPasswordReset(c.email);
    const res = await resetPassword(await tokenFromMail(c.email), "helt-nyt-kodeord-42", req);
    expect(res.ok && res.session && (await getSession(res.session, "portal"))?.user.email).toBe(c.email);
    await seedAdmin();
    const db = await getDb();
    const [admin] = await db.select().from(schema.users).where(eq(schema.users.role, "superadmin"));
    const { issueToken } = await import("@/server/auth/service");
    const t = await issueToken(admin!.id, "reset_password", 3600_000);
    expect(await resetPassword(t, "admin-nyt-kodeord-42", req)).toMatchObject({ ok: true, session: null });
  });
});

describe("impersonation", () => {
  beforeEach(async () => {
    await resetDbForTests();
    await seedAdmin();
  });

  it("turns the admin's one-minute link into a session once, and marks it as impersonated", async () => {
    const { createSession, claimImpersonation, IMPERSONATION_HANDOFF_MS } = await import("@/server/auth/service");
    const c = await verifiedCustomer();
    const db = await getDb();
    const [customer] = await db.select().from(schema.users).where(eq(schema.users.email, c.email));
    const [admin] = await db.select().from(schema.users).where(eq(schema.users.username, "chef"));
    const handoff = await createSession(customer!.id, "portal", req, admin!.id, IMPERSONATION_HANDOFF_MS);
    // The raw link is not a session on its own.
    expect(await getSession(handoff, "portal")).toBeNull();
    const token = await claimImpersonation(handoff, req);
    expect(token).not.toBeNull();
    const s = await getSession(token!, "portal");
    expect(s?.user.email).toBe(c.email);
    expect(s?.impersonator?.username).toBe("chef");
    // Second use fails.
    expect(await claimImpersonation(handoff, req)).toBeNull();
  });
});

describe("settings validation", () => {
  it("rejects plans without a name and accepts valid ones", async () => {
    const { SETTING_SCHEMAS, DEFAULT_SETTINGS } = await import("@/server/settings");
    expect(SETTING_SCHEMAS["pricing.plans"].safeParse(DEFAULT_SETTINGS["pricing.plans"]).success).toBe(true);
    expect(SETTING_SCHEMAS["pricing.plans"].safeParse([{ ...DEFAULT_SETTINGS["pricing.plans"][0], name: "" }]).success).toBe(false);
    expect(SETTING_SCHEMAS["texts.supportEmail"].safeParse("ikke-en-mail").success).toBe(false);
  });
});

describe("lockout under attack", () => {
  beforeEach(async () => {
    await resetDbForTests();
  });

  it("counts wrong passwords sent all at once", async () => {
    const { email } = await verifiedCustomer();
    await Promise.all(Array.from({ length: 12 }, () => loginCustomer(email, "forkert-kodeord-123", req)));
    const db = await getDb();
    const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email));
    expect(u!.failedLogins).toBe(12);
    expect(u!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it("cannot lock the admin out from the customer login or from another connection", async () => {
    await seedAdmin();
    for (let i = 0; i < 8; i++) await loginCustomer("chef@nemweb.dk", "forkert", req);
    expect((await loginAdmin("chef", ADMIN_PW, req)).ok).toBe(true);
    const attacker = { ip: "198.51.100.66", userAgent: "x" };
    for (let i = 0; i < MAX_FAILED_LOGINS + 2; i++) await loginAdmin("chef", "forkert", attacker);
    expect((await loginAdmin("chef", ADMIN_PW, attacker)).ok).toBe(false);
    // The owner, on their own connection, still gets in.
    expect((await loginAdmin("chef", ADMIN_PW, req)).ok).toBe(true);
  });
});
