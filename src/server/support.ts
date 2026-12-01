// Support between customers and NemWeb. A conversation is a ticket; while an admin is online
// (has the admin open and is marked available) the customer sees it as a live chat, and both
// sides see new messages within seconds. Otherwise the other side gets an e-mail.
import { and, count, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { getDb, schema } from "./db";
import { adminUrl, layout, portalUrl, sendEmail } from "./email";
import { getSetting } from "./settings";
import { HttpError } from "./request";

export const MAX_BODY = 4000;
const ONLINE_MS = 60_000;
const CUSTOMER_AWAY_MS = 2 * 60_000;

/* ---------- Presence (kept in memory: it only matters for the next minute) ---------- */

const adminSeen = new Map<string, { at: number; available: boolean }>();
const customerSeen = new Map<string, number>();

export function markAdminSeen(adminId: string, available?: boolean) {
  const prev = adminSeen.get(adminId);
  adminSeen.set(adminId, { at: Date.now(), available: available ?? prev?.available ?? true });
}
export const adminAvailable = (adminId: string) => adminSeen.get(adminId)?.available ?? true;

// An admin is online when one has had the admin open within the last minute and is available.
export function adminOnline(now = Date.now()): boolean {
  for (const s of adminSeen.values()) if (s.available && now - s.at < ONLINE_MS) return true;
  return false;
}

export const markCustomerSeen = (userId: string) => customerSeen.set(userId, Date.now());
const customerAway = (userId: string) => Date.now() - (customerSeen.get(userId) ?? 0) > CUSTOMER_AWAY_MS;

// For tests.
export function resetPresenceForTests() {
  adminSeen.clear();
  customerSeen.clear();
}

/* ---------- Tickets ---------- */

type Ticket = typeof schema.supportTickets.$inferSelect;
type Message = typeof schema.supportMessages.$inferSelect;

const iso = (d: Date | null) => (d ? d.toISOString() : null);
const toTicket = (t: Ticket) => ({ id: t.id, subject: t.subject, status: t.status, lastMessageAt: iso(t.lastMessageAt)!, createdAt: iso(t.createdAt)! });
const toMessage = (m: Message) => ({ id: m.id, author: m.author, body: m.body, createdAt: iso(m.createdAt)! });
export type SupportTicket = ReturnType<typeof toTicket>;
export type SupportMessage = ReturnType<typeof toMessage>;

function clean(body: string) {
  const text = body.replace(/\r\n/g, "\n").trim();
  if (!text) throw new HttpError(400, "Skriv en besked.");
  if (text.length > MAX_BODY) throw new HttpError(400, `Beskeden er for lang (højst ${MAX_BODY} tegn).`);
  return text;
}

// A customer may not flood the support: 20 messages per 10 minutes, 10 new conversations a day.
async function checkRate(userId: string, newTicket: boolean) {
  const db = await getDb();
  const since = new Date(Date.now() - 10 * 60_000);
  const [msgs] = await db
    .select({ n: count() })
    .from(schema.supportMessages)
    .innerJoin(schema.supportTickets, eq(schema.supportTickets.id, schema.supportMessages.ticketId))
    .where(and(eq(schema.supportTickets.userId, userId), eq(schema.supportMessages.author, "customer"), gte(schema.supportMessages.createdAt, since)));
  if ((msgs?.n ?? 0) >= 20) throw new HttpError(429, "Du har skrevet mange beskeder på kort tid. Vent lidt, og prøv igen.");
  if (newTicket) {
    const [tickets] = await db.select({ n: count() }).from(schema.supportTickets).where(and(eq(schema.supportTickets.userId, userId), gte(schema.supportTickets.createdAt, new Date(Date.now() - 24 * 3600_000))));
    if ((tickets?.n ?? 0) >= 10) throw new HttpError(429, "Du har startet mange samtaler i dag. Skriv gerne videre i en af dem.");
  }
}

// The customer's own conversations, newest first, with whether NemWeb has written since they looked.
export async function listCustomerTickets(userId: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.supportTickets).where(eq(schema.supportTickets.userId, userId)).orderBy(desc(schema.supportTickets.lastMessageAt)).limit(50);
  return rows.map((t) => ({ ...toTicket(t), unread: t.status === "answered" && (!t.customerReadAt || t.customerReadAt < t.lastMessageAt) }));
}

export async function customerUnread(userId: string): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(schema.supportTickets)
    .where(and(eq(schema.supportTickets.userId, userId), eq(schema.supportTickets.status, "answered"), or(isNull(schema.supportTickets.customerReadAt), lt(schema.supportTickets.customerReadAt, schema.supportTickets.lastMessageAt))));
  return r?.n ?? 0;
}

// One conversation. `userId` limits it to that customer's own; null is the admin.
async function loadTicket(id: string, userId: string | null) {
  const db = await getDb();
  const [t] = await db.select().from(schema.supportTickets).where(userId ? and(eq(schema.supportTickets.id, id), eq(schema.supportTickets.userId, userId)) : eq(schema.supportTickets.id, id));
  if (!t) throw new HttpError(404, "Samtalen findes ikke.");
  return t;
}

export async function getThread(id: string, viewer: { customer: string } | "admin") {
  const db = await getDb();
  const t = await loadTicket(id, viewer === "admin" ? null : viewer.customer);
  const messages = await db.select().from(schema.supportMessages).where(eq(schema.supportMessages.ticketId, t.id)).orderBy(schema.supportMessages.createdAt);
  // Reading marks it read for that side.
  await db.update(schema.supportTickets).set(viewer === "admin" ? { adminReadAt: new Date() } : { customerReadAt: new Date() }).where(eq(schema.supportTickets.id, t.id));
  return { ticket: toTicket(t), messages: messages.map(toMessage), customerId: viewer === "admin" ? t.userId : null, customer: viewer === "admin" ? await customerCard(t.userId) : null };
}

// Who wrote, for the admin: the customer's details and their latest site.
async function customerCard(userId: string) {
  const db = await getDb();
  const [u] = await db.select({ name: schema.users.name, email: schema.users.email, company: schema.users.company, phone: schema.users.phone }).from(schema.users).where(eq(schema.users.id, userId));
  const [site] = await db.select({ slug: schema.sites.slug, status: schema.sites.status, data: schema.sites.data }).from(schema.sites).where(eq(schema.sites.userId, userId)).orderBy(desc(schema.sites.updatedAt)).limit(1);
  return {
    name: u?.name ?? null,
    email: u?.email ?? "",
    company: u?.company ?? null,
    phone: u?.phone ?? null,
    site: site ? { name: (site.data as { business?: { name?: string } }).business?.name ?? site.slug, slug: site.slug, status: site.status } : null,
  };
}

export async function createTicket(userId: string, subject: string, body: string) {
  const text = clean(body);
  await checkRate(userId, true);
  const db = await getDb();
  const title = subject.trim().slice(0, 120) || text.split("\n")[0]!.slice(0, 80);
  const now = new Date();
  const [t] = await db.insert(schema.supportTickets).values({ userId, subject: title, status: "open", lastMessageAt: now, customerReadAt: now }).returning();
  await db.insert(schema.supportMessages).values({ ticketId: t!.id, author: "customer", body: text, createdAt: now });
  await notifyAdmin(t!, userId, text, true);
  return toTicket(t!);
}

export async function customerReply(userId: string, id: string, body: string) {
  const text = clean(body);
  await checkRate(userId, false);
  const db = await getDb();
  const t = await loadTicket(id, userId);
  const now = new Date();
  // Whether NemWeb wrote last: then this starts a new turn worth a mail.
  const [last] = await db.select().from(schema.supportMessages).where(eq(schema.supportMessages.ticketId, t.id)).orderBy(desc(schema.supportMessages.createdAt)).limit(1);
  await db.insert(schema.supportMessages).values({ ticketId: t.id, author: "customer", body: text, createdAt: now });
  await db.update(schema.supportTickets).set({ status: "open", lastMessageAt: now, customerReadAt: now }).where(eq(schema.supportTickets.id, t.id));
  if (!last || last.author === "admin" || t.status === "closed") await notifyAdmin(t, userId, text, false);
  return { ok: true as const };
}

export async function adminReply(id: string, body: string) {
  const text = clean(body);
  const db = await getDb();
  const t = await loadTicket(id, null);
  const now = new Date();
  await db.insert(schema.supportMessages).values({ ticketId: t.id, author: "admin", body: text, createdAt: now });
  await db.update(schema.supportTickets).set({ status: "answered", lastMessageAt: now, adminReadAt: now }).where(eq(schema.supportTickets.id, t.id));
  // The customer gets a mail unless they are looking at the portal right now.
  if (customerAway(t.userId)) {
    const [u] = await db.select({ email: schema.users.email, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, t.userId));
    if (u)
      await sendEmail({
        to: u.email,
        subject: `NemWeb har svaret: ${t.subject}`,
        text: `Hej${u.name ? ` ${u.name.split(" ")[0]}` : ""}\n\nVi har svaret på din henvendelse "${t.subject}":\n\n${text}\n\nSvar i kundeportalen: ${portalUrl("/support")}`,
        html: layout("Vi har svaret dig", [`Vi har svaret på din henvendelse "${t.subject}":`, text], { label: "Se svaret og skriv videre", url: portalUrl(`/support?id=${t.id}`) }),
        template: "support_reply",
      });
  }
  return { ok: true as const };
}

export async function setTicketStatus(id: string, status: "open" | "closed", userId: string | null) {
  const db = await getDb();
  const t = await loadTicket(id, userId);
  await db.update(schema.supportTickets).set({ status }).where(eq(schema.supportTickets.id, t.id));
  return { ok: true as const };
}

// New messages from a customer reach NemWeb by mail when no admin is online to see them.
async function notifyAdmin(t: Ticket, userId: string, text: string, isNew: boolean) {
  if (adminOnline()) return;
  const db = await getDb();
  const [u] = await db.select({ email: schema.users.email, name: schema.users.name, company: schema.users.company }).from(schema.users).where(eq(schema.users.id, userId));
  const who = [u?.name, u?.company].filter(Boolean).join(", ") || u?.email || "En kunde";
  await sendEmail({
    to: await getSetting("texts.supportEmail"),
    subject: `${isNew ? "Ny supportsag" : "Nyt svar i supportsag"}: ${t.subject}`,
    text: `${who} (${u?.email ?? ""}) skriver:\n\n${text}\n\nSvar i admin: ${adminUrl(`/support?id=${t.id}`)}`,
    html: layout(isNew ? "Ny supportsag" : "Nyt svar i en supportsag", [`${who} (${u?.email ?? ""}) skriver om "${t.subject}":`, text], { label: "Svar i admin", url: adminUrl(`/support?id=${t.id}`) }),
    template: "support_admin",
  });
}

/* ---------- Admin overview ---------- */

export async function listAdminTickets(filter: "aabne" | "besvarede" | "lukkede" | "alle") {
  const db = await getDb();
  const status = { aabne: ["open"], besvarede: ["answered"], lukkede: ["closed"], alle: ["open", "answered", "closed"] }[filter] as ("open" | "answered" | "closed")[];
  const rows = await db
    .select({ t: schema.supportTickets, email: schema.users.email, name: schema.users.name, company: schema.users.company })
    .from(schema.supportTickets)
    .innerJoin(schema.users, eq(schema.users.id, schema.supportTickets.userId))
    .where(inArray(schema.supportTickets.status, status))
    .orderBy(desc(schema.supportTickets.lastMessageAt))
    .limit(100);
  return rows.map(({ t, email, name, company }) => ({
    ...toTicket(t),
    userId: t.userId,
    customer: { email, name, company },
    unread: t.status === "open" && (!t.adminReadAt || t.adminReadAt < t.lastMessageAt),
  }));
}

// Conversations waiting for NemWeb that no admin has read since the customer wrote.
export async function adminUnread(): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(schema.supportTickets)
    .where(and(eq(schema.supportTickets.status, "open"), or(isNull(schema.supportTickets.adminReadAt), lt(schema.supportTickets.adminReadAt, schema.supportTickets.lastMessageAt))));
  return r?.n ?? 0;
}
