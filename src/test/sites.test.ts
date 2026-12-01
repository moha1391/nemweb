// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import { changePassword, createSession, getSession } from "@/server/auth/service";
import { createOwnedSite, createSiteWithinAllowance, deleteOwnedDraft, getOwnedSite, siteAllowance, listOwnedSites, saveOwnedSite, siteDocSchema } from "@/server/sites";
import { buildSite, type Site, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const wizard: WizardData = {
  business: { name: "Bager Hansen", industry: "restaurant", description: "Brød og kager", location: "Aarhus", phone: "12345678", email: "bager@eksempel.dk" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: [],
};

async function customer(email: string) {
  const db = await getDb();
  const [u] = await db.insert(schema.users).values({ email, passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer", emailVerifiedAt: new Date() }).returning();
  return u!;
}

beforeEach(async () => {
  await resetDbForTests();
});

describe("customer sites", () => {
  it("validates generated sites and keeps them per owner", async () => {
    const a = await customer("a@eksempel.dk");
    const b = await customer("b@eksempel.dk");
    const site = buildSite(wizard);
    expect(siteDocSchema.safeParse(site).success).toBe(true);
    const row = await createOwnedSite(a.id, site);
    expect(row.status).toBe("draft");
    expect(await getOwnedSite(b.id, row.id)).toBeNull();
    expect(await listOwnedSites(b.id)).toHaveLength(0);
    // B cannot overwrite A's site by sending its id.
    expect(await saveOwnedSite(b.id, { ...site, id: row.id } as Site)).toBeNull();
    expect((await getOwnedSite(a.id, row.id))!.data).toMatchObject({ business: { name: "Bager Hansen" } });
  });

  it("gives every site a unique slug", async () => {
    const a = await customer("a@eksempel.dk");
    const one = await createOwnedSite(a.id, buildSite(wizard));
    const two = await createOwnedSite(a.id, buildSite(wizard));
    expect(one.slug).not.toBe(two.slug);
    const renamed = await saveOwnedSite(a.id, { ...(one.data as Site), seo: { ...(one.data as Site).seo, slug: two.slug } });
    expect(renamed!.slug).not.toBe(two.slug);
  });

  it("lets customers request publishing but never publish", async () => {
    const a = await customer("a@eksempel.dk");
    const row = await createOwnedSite(a.id, buildSite(wizard));
    const doc = row.data as Site;
    expect((await saveOwnedSite(a.id, { ...doc, status: "published" }))!.status).toBe("draft");
    expect((await saveOwnedSite(a.id, { ...doc, status: "published-pending" }))!.status).toBe("published-pending");
    const db = await getDb();
    await db.update(schema.sites).set({ status: "published" }).where(eq(schema.sites.id, row.id));
    // A later save carrying an old status does not take the site offline.
    expect((await saveOwnedSite(a.id, { ...doc, status: "draft" }))!.status).toBe("published");
  });

  it("rejects documents that are not sites", () => {
    expect(siteDocSchema.safeParse({ id: "x" }).success).toBe(false);
    expect(siteDocSchema.safeParse({ ...buildSite(wizard), sections: Array.from({ length: 41 }, (_, i) => ({ id: `s${i}`, type: "text" })) }).success).toBe(false);
  });
});

describe("sites per customer", () => {
  it("counts drafts and published sites against the plan", async () => {
    const a = await customer("a@eksempel.dk");
    expect(await siteAllowance(a.id)).toMatchObject({ drafts: { used: 0, allowed: 1 }, live: { used: 0, allowed: 1 }, plan: null });
    const first = await createSiteWithinAllowance(a.id, buildSite(wizard));
    expect(first.ok).toBe(true);
    // Without a plan: one draft.
    expect((await createSiteWithinAllowance(a.id, buildSite(wizard))).ok).toBe(false);
    const db = await getDb();
    await db.insert(schema.subscriptions).values({ userId: a.id, planId: "pro", status: "active" });
    expect(await siteAllowance(a.id)).toMatchObject({ drafts: { used: 1, allowed: 3 }, live: { allowed: 1 }, plan: "Pro" });
    const second = await createSiteWithinAllowance(a.id, buildSite(wizard));
    expect(second.ok).toBe(true);
    // Pro: one site may be sent for publishing; the second stays a draft.
    const send = async (r: typeof first) => (r.ok ? (await saveOwnedSite(a.id, { ...(r.row.data as Site), status: "published-pending" }))!.status : null);
    expect(await send(first)).toBe("published-pending");
    expect(await send(second)).toBe("draft");
    await db.update(schema.subscriptions).set({ planId: "business" }).where(eq(schema.subscriptions.userId, a.id));
    expect(await siteAllowance(a.id)).toMatchObject({ drafts: { used: 1, allowed: 5 }, live: { used: 1, allowed: 3 } });
    expect(await send(second)).toBe("published-pending");
    // A cancelled plan no longer counts.
    await db.update(schema.subscriptions).set({ status: "canceled" }).where(eq(schema.subscriptions.userId, a.id));
    expect(await siteAllowance(a.id)).toMatchObject({ drafts: { allowed: 1 }, live: { used: 2, allowed: 1 } });
  });
});

describe("deleting drafts", () => {
  it("lets an owner delete only their own drafts", async () => {
    const a = await customer("a@eksempel.dk");
    const b = await customer("b@eksempel.dk");
    const draft = await createOwnedSite(a.id, buildSite(wizard));
    const sent = await createOwnedSite(a.id, buildSite(wizard));
    await saveOwnedSite(a.id, { ...(sent.data as Site), status: "published-pending" });
    // Someone else's draft, a site sent for publishing, and a site that does not exist are refused.
    expect((await deleteOwnedDraft(b.id, draft.id)).ok).toBe(false);
    expect((await deleteOwnedDraft(a.id, sent.id)).ok).toBe(false);
    expect((await deleteOwnedDraft(a.id, "findes-ikke")).ok).toBe(false);
    expect(await getOwnedSite(a.id, draft.id)).not.toBeNull();
    expect(await deleteOwnedDraft(a.id, draft.id)).toEqual({ ok: true });
    expect(await getOwnedSite(a.id, draft.id)).toBeNull();
    expect(await getOwnedSite(a.id, sent.id)).not.toBeNull();
  });
});

describe("password change", () => {
  it("signs out other devices but keeps the current one", async () => {
    const a = await customer("a@eksempel.dk");
    const req = { ip: "203.0.113.7", userAgent: "vitest" };
    const here = await createSession(a.id, "portal", req);
    const there = await createSession(a.id, "portal", req);
    expect(await changePassword(a, "kundens-kodeord-123", "et-helt-nyt-kodeord", here)).toEqual({ ok: true });
    expect(await getSession(here, "portal")).not.toBeNull();
    expect(await getSession(there, "portal")).toBeNull();
  });
});

describe("editor modules", () => {
  it("come with a plan: none without one, all of them on any plan", async () => {
    const { customerModules } = await import("@/server/sites");
    const { planModules } = await import("@/lib/modules");
    const db = await getDb();
    const [u] = await db.insert(schema.users).values({ email: "modul@eksempel.dk", passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer" }).returning();
    expect(await customerModules(u!.id)).toEqual([]);
    await db.insert(schema.subscriptions).values({ userId: u!.id, planId: "pro", status: "active" });
    expect(await customerModules(u!.id)).toEqual(["henvendelser", "booking", "google", "kunder", "funktioner"]);
    // Every plan has every module.
    expect(planModules({ id: "business" })).toHaveLength(5);
    expect(planModules({ id: "pro" })).toHaveLength(5);
    expect(planModules(undefined)).toEqual([]);
  });
});
