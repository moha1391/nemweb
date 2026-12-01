// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import {
  adminOnline,
  adminReply,
  adminUnread,
  createTicket,
  customerReply,
  customerUnread,
  getThread,
  listAdminTickets,
  listCustomerTickets,
  markAdminSeen,
  markCustomerSeen,
  resetPresenceForTests,
  setTicketStatus,
} from "@/server/support";

async function users() {
  const db = await getDb();
  const hash = await hashPassword("kundens-kodeord-123");
  const [a] = await db.insert(schema.users).values({ email: "ejer@salon.dk", name: "Mette Lyng", passwordHash: hash, role: "customer" }).returning();
  const [b] = await db.insert(schema.users).values({ email: "anden@firma.dk", passwordHash: hash, role: "customer" }).returning();
  return { a: a!, b: b! };
}
const mails = async () => (await getDb()).select().from(schema.emailOutbox);

beforeEach(async () => {
  await resetDbForTests();
  resetPresenceForTests();
});

describe("support", () => {
  it("is online only while an available admin has been seen within the last minute", () => {
    expect(adminOnline()).toBe(false);
    markAdminSeen("admin-1");
    expect(adminOnline()).toBe(true);
    expect(adminOnline(Date.now() + 61_000)).toBe(false);
    markAdminSeen("admin-1", false);
    expect(adminOnline()).toBe(false);
  });

  it("mails NemWeb about a new ticket when no admin is online, and not during a chat", async () => {
    const { a } = await users();
    await createTicket(a.id, "Domæne", "Hvordan forbinder jeg mit domæne?");
    expect((await mails()).filter((m) => m.template === "support_admin")).toHaveLength(1);
    markAdminSeen("admin-1");
    await createTicket(a.id, "Billeder", "Kan I hjælpe med billeder?");
    expect((await mails()).filter((m) => m.template === "support_admin")).toHaveLength(1);
  });

  it("keeps each customer to their own conversations", async () => {
    const { a, b } = await users();
    const t = await createTicket(a.id, "", "Hej, jeg har et spørgsmål");
    expect(t.subject).toBe("Hej, jeg har et spørgsmål");
    expect(await listCustomerTickets(b.id)).toHaveLength(0);
    await expect(getThread(t.id, { customer: b.id })).rejects.toThrow("findes ikke");
    await expect(customerReply(b.id, t.id, "Snyd")).rejects.toThrow("findes ikke");
    await expect(setTicketStatus(t.id, "closed", b.id)).rejects.toThrow("findes ikke");
  });

  it("tracks who is waiting: the admin's unread, the answer, and the customer's unread", async () => {
    const { a } = await users();
    const t = await createTicket(a.id, "Hjælp", "Hvor retter jeg telefonnummeret?");
    expect(await adminUnread()).toBe(1);
    expect((await listAdminTickets("aabne"))[0]).toMatchObject({ id: t.id, unread: true, customer: { email: "ejer@salon.dk" } });
    await getThread(t.id, "admin");
    expect(await adminUnread()).toBe(0);

    // The customer is not in the portal: the answer goes by mail too.
    await adminReply(t.id, "Under Logo og firma i editoren.");
    expect((await mails()).filter((m) => m.template === "support_reply")).toHaveLength(1);
    expect(await customerUnread(a.id)).toBe(1);
    expect((await listAdminTickets("besvarede"))[0]?.id).toBe(t.id);
    const thread = await getThread(t.id, { customer: a.id });
    expect(thread.messages.map((m) => m.author)).toEqual(["customer", "admin"]);
    expect(await customerUnread(a.id)).toBe(0);

    // While the customer is looking, no mail; a reply reopens it.
    markCustomerSeen(a.id);
    await adminReply(t.id, "Sig til, hvis det driller.");
    expect((await mails()).filter((m) => m.template === "support_reply")).toHaveLength(1);
    await setTicketStatus(t.id, "closed", a.id);
    await customerReply(a.id, t.id, "Tak, det virker!");
    const [row] = await (await getDb()).select().from(schema.supportTickets).where(eq(schema.supportTickets.id, t.id));
    expect(row?.status).toBe("open");
  });

  it("refuses empty and over-long messages, and floods", async () => {
    const { a } = await users();
    await expect(createTicket(a.id, "", "   ")).rejects.toThrow("Skriv en besked");
    await expect(createTicket(a.id, "", "x".repeat(4001))).rejects.toThrow("for lang");
    const t = await createTicket(a.id, "", "Første");
    for (let i = 0; i < 19; i++) await customerReply(a.id, t.id, `Besked ${i}`);
    await expect(customerReply(a.id, t.id, "En for meget")).rejects.toThrow("mange beskeder");
  });
});
