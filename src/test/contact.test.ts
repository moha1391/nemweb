// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import { createOwnedSite } from "@/server/sites";
import { deleteMessage, listMessages, markMessagesRead, MAX_MESSAGES_PER_HOUR, MAX_MESSAGES_PER_SITE_PER_HOUR, submitContact, unreadCount } from "@/server/contact";
import { buildSite, missingContent, safeUrl, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const wizard: WizardData = {
  business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "12345678", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Kontakt"],
};

async function setup() {
  const db = await getDb();
  const [owner] = await db.insert(schema.users).values({ email: "ejer@salon.dk", passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer" }).returning();
  const [other] = await db.insert(schema.users).values({ email: "anden@eksempel.dk", passwordHash: await hashPassword("kundens-kodeord-123"), role: "customer" }).returning();
  const row = await createOwnedSite(owner!.id, buildSite(wizard));
  return { owner: owner!, other: other!, siteId: row.id };
}
const msg = (siteId: string, extra: Partial<Parameters<typeof submitContact>[0]> = {}) => ({ siteId, name: "Mette", contact: "mette@eksempel.dk", message: "Har I tid fredag?", website: "", elapsedMs: 8000, ...extra });
const publish = async (id: string) => (await getDb()).update(schema.sites).set({ status: "published" }).where(eq(schema.sites.id, id));

beforeEach(async () => {
  await resetDbForTests();
});

describe("contact form", () => {
  it("only accepts messages for published sites", async () => {
    const { siteId } = await setup();
    expect(await submitContact(msg(siteId), "203.0.113.5")).toMatchObject({ ok: false });
    await publish(siteId);
    expect(await submitContact(msg(siteId), "203.0.113.5")).toEqual({ ok: true });
  });

  it("stores the message and mails the owner when the site has no e-mail", async () => {
    const { owner, siteId } = await setup();
    await publish(siteId);
    await submitContact(msg(siteId), "203.0.113.5");
    const db = await getDb();
    const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "ejer@salon.dk"));
    expect(mail?.subject).toContain("Mette");
    expect(mail?.text).toContain("Har I tid fredag?");
    expect(await listMessages(owner.id)).toMatchObject([{ name: "Mette", siteName: "Salon Lyng", read: false }]);
  });

  it("drops bots quietly: honeypot filled or sent too fast", async () => {
    const { owner, siteId } = await setup();
    await publish(siteId);
    expect(await submitContact(msg(siteId, { website: "http://spam" }), "203.0.113.5")).toEqual({ ok: true });
    expect(await submitContact(msg(siteId, { elapsedMs: 300 }), "203.0.113.5")).toEqual({ ok: true });
    expect(await listMessages(owner.id)).toHaveLength(0);
  });

  it("limits how much one network can send", async () => {
    const { siteId } = await setup();
    await publish(siteId);
    for (let i = 0; i < MAX_MESSAGES_PER_HOUR; i++) expect((await submitContact(msg(siteId), "203.0.113.5")).ok).toBe(true);
    expect((await submitContact(msg(siteId), "203.0.113.77")).ok).toBe(false);
    expect((await submitContact(msg(siteId), "198.51.100.1")).ok).toBe(true);
  });

  it("never mails an address typed on the site, only the account", async () => {
    const { siteId } = await setup();
    const db = await getDb();
    const [row] = await db.select().from(schema.sites).where(eq(schema.sites.id, siteId));
    const data = row!.data as { business: { email?: string } };
    await db.update(schema.sites).set({ status: "published", data: { ...data, business: { ...data.business, email: "offer@fremmed.dk" } } }).where(eq(schema.sites.id, siteId));
    await submitContact(msg(siteId), "203.0.113.5");
    const mails = await db.select().from(schema.emailOutbox);
    expect(mails.map((m) => m.to)).toEqual(["ejer@salon.dk"]);
  });

  it("asks for a real e-mail or phone number", async () => {
    const { siteId } = await setup();
    await publish(siteId);
    expect(await submitContact(msg(siteId, { contact: "hej med dig" }), "203.0.113.5")).toMatchObject({ ok: false });
    expect(await submitContact(msg(siteId, { contact: "+45 12 34 56 78" }), "203.0.113.6")).toEqual({ ok: true });
  });

  it("caps messages per site, across networks", async () => {
    const { siteId } = await setup();
    await publish(siteId);
    for (let i = 0; i < MAX_MESSAGES_PER_SITE_PER_HOUR; i++) expect((await submitContact(msg(siteId), `198.51.${i}.1`)).ok).toBe(true);
    expect((await submitContact(msg(siteId), "192.0.2.200")).ok).toBe(false);
  });

  it("lets only the owner read, mark and delete messages", async () => {
    const { owner, other, siteId } = await setup();
    await publish(siteId);
    await submitContact(msg(siteId), "203.0.113.5");
    const [m] = await listMessages(owner.id);
    expect(await listMessages(other.id)).toHaveLength(0);
    await markMessagesRead(other.id, [m!.id]);
    expect(await unreadCount(owner.id)).toBe(1);
    await markMessagesRead(owner.id, [m!.id]);
    expect(await unreadCount(owner.id)).toBe(0);
    expect(await deleteMessage(other.id, m!.id)).toBe(false);
    expect(await deleteMessage(owner.id, m!.id)).toBe(true);
  });
});

describe("links and checks", () => {
  it("only lets web links become booking links", () => {
    expect(safeUrl("https://salonlyng.planway.com")).toBe("https://salonlyng.planway.com/");
    expect(safeUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeUrl("data:text/html,<script>")).toBeUndefined();
    expect(safeUrl("ikke et link")).toBeUndefined();
  });

  it("does not nag about e-mail or reviews the portal already has", () => {
    const site = buildSite({ ...wizard, pages: ["Forside", "Udtalelser", "Kontakt"], images: ["https://images.unsplash.com/photo-a"] });
    expect(missingContent(site).join(" ")).toMatch(/Anmeldelser.*Kontakt/);
    expect(missingContent(site, { reviews: 3, accountEmail: true })).toEqual([]);
  });
});
