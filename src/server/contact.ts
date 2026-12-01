// The contact form on published customer sites. Each message is stored and e-mailed to
// the account's own e-mail: never to an address typed on the site, so the form cannot be
// used to send mail to strangers. The form is public, so it has a honeypot field, a minimum
// fill time, a per-network and a per-site rate limit.
import { and, count, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "./db";
import { sha256 } from "./auth/crypto";
import { anonymizeIp } from "./consent";
import { layout, portalUrl, sendEmail } from "./email";
import { isReachable } from "@/lib/site";
import { getOwnedSite, hasPlan, listOwnedSites, rowToSite } from "./sites";

export const MAX_MESSAGES_PER_HOUR = 5;
export const MAX_MESSAGES_PER_SITE_PER_HOUR = 20;
export const MIN_FILL_MS = 3000;

export interface ContactInput {
  siteId: string;
  name: string;
  contact: string;
  message: string;
  // Honeypot: hidden from people, filled in by bots.
  website: string;
  // How long the form was open before it was sent.
  elapsedMs: number;
}

export type ContactResult = { ok: true } | { ok: false; error: string };

// `testBy`: sent by the owner from the test version of their own site, which need not be published.
export async function submitContact(input: ContactInput, ip: string | null, testBy?: string): Promise<ContactResult> {
  // Bots get a quiet "ok" so they learn nothing.
  if (input.website || input.elapsedMs < MIN_FILL_MS) return { ok: true };
  if (!isReachable(input.contact)) return { ok: false, error: "Skriv en gyldig e-mail eller et telefonnummer, så vi kan svare dig." };
  const db = await getDb();
  const [row] = testBy
    ? (await hasPlan(testBy)) ? [await getOwnedSite(testBy, input.siteId)].filter((r) => !!r) : []
    : await db.select().from(schema.sites).where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.status, "published")));
  if (!row) return { ok: false, error: "Siden tager ikke imod beskeder lige nu." };
  const isTest = !!testBy;
  const ipHash = ip ? await sha256(`contact|${anonymizeIp(ip)}`) : null;
  if (ipHash) {
    const [recent] = await db
      .select({ n: count() })
      .from(schema.contactMessages)
      .where(and(eq(schema.contactMessages.ipHash, ipHash), gt(schema.contactMessages.createdAt, new Date(Date.now() - 3600_000))));
    if ((recent?.n ?? 0) >= MAX_MESSAGES_PER_HOUR) return { ok: false, error: "Du har sendt mange beskeder. Prøv igen om lidt, eller ring til os." };
  }
  const [siteRecent] = await db
    .select({ n: count() })
    .from(schema.contactMessages)
    .where(and(eq(schema.contactMessages.siteId, row.id), gt(schema.contactMessages.createdAt, new Date(Date.now() - 3600_000))));
  if ((siteRecent?.n ?? 0) >= MAX_MESSAGES_PER_SITE_PER_HOUR) return { ok: false, error: "Vi får mange beskeder lige nu. Prøv igen senere, eller ring til os." };
  await db.insert(schema.contactMessages).values({ siteId: row.id, name: input.name, contact: input.contact, message: input.message, ipHash, isTest });

  const site = rowToSite(row);
  const [owner] = row.userId ? await db.select({ email: schema.users.email }).from(schema.users).where(eq(schema.users.id, row.userId)) : [];
  const to = owner?.email;
  if (to) {
    const subject = `${isTest ? "[Test] " : ""}Ny besked fra ${input.name} via ${site.business.name}`;
    const lines = [`Navn: ${input.name}`, `Kontakt: ${input.contact}`, input.message];
    await sendEmail({
      to,
      subject,
      text: `${lines.join("\n\n")}\n\nSe alle beskeder: ${portalUrl("/henvendelser")}`,
      html: layout(subject, lines, { label: "Se beskeden i NemWeb", url: portalUrl("/henvendelser") }),
      template: "contact_message",
    });
  }
  return { ok: true };
}

export async function listMessages(userId: string) {
  const sites = await listOwnedSites(userId);
  if (!sites.length) return [];
  const names = new Map(sites.map((s) => [s.id, rowToSite(s).business.name]));
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.contactMessages)
    .where(inArray(schema.contactMessages.siteId, [...names.keys()]))
    .orderBy(desc(schema.contactMessages.createdAt))
    .limit(200);
  return rows.map((m) => ({ id: m.id, siteName: names.get(m.siteId) ?? "", name: m.name, contact: m.contact, message: m.message, read: !!m.readAt, isTest: m.isTest, createdAt: m.createdAt.toISOString() }));
}

export async function unreadCount(userId: string) {
  const ids = (await listOwnedSites(userId)).map((s) => s.id);
  if (!ids.length) return 0;
  const db = await getDb();
  const [r] = await db.select({ n: count() }).from(schema.contactMessages).where(and(inArray(schema.contactMessages.siteId, ids), isNull(schema.contactMessages.readAt)));
  return r?.n ?? 0;
}

export async function markMessagesRead(userId: string, ids: string[]) {
  const owned = (await listOwnedSites(userId)).map((s) => s.id);
  if (!owned.length || !ids.length) return;
  const db = await getDb();
  await db
    .update(schema.contactMessages)
    .set({ readAt: new Date() })
    .where(and(inArray(schema.contactMessages.id, ids), inArray(schema.contactMessages.siteId, owned), isNull(schema.contactMessages.readAt)));
}

export async function deleteMessage(userId: string, id: string) {
  const db = await getDb();
  const [m] = await db.select({ siteId: schema.contactMessages.siteId }).from(schema.contactMessages).where(eq(schema.contactMessages.id, id));
  if (!m || !(await getOwnedSite(userId, m.siteId))) return false;
  await db.delete(schema.contactMessages).where(eq(schema.contactMessages.id, id));
  return true;
}
