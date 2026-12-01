// Documents cookie consent (GDPR art. 7(1)): which choice, which policy version, when.
// The IP is shortened before hashing (IPv4 /24, IPv6 /48), so the log proves consent
// without identifying the visitor.
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "./db";
import { sha256 } from "./auth/crypto";
import { requestInfo } from "./request";

export function anonymizeIp(ip: string): string {
  if (ip.includes(":")) return ip.split(":").slice(0, 3).join(":") + "::";
  const parts = ip.split(".");
  return parts.length === 4 ? `${parts.slice(0, 3).join(".")}.0` : ip;
}

const MAX_PER_IP_PER_HOUR = 30;

export async function logConsent(c: { siteId: string | null; consentId: string; categories: Record<string, boolean>; policyVersion: string }) {
  const info = requestInfo();
  const ipHash = info.ip ? await sha256(`consent|${anonymizeIp(info.ip)}`) : null;
  const db = await getDb();
  if (ipHash) {
    // A public endpoint: cap what one network can write.
    const [recent] = await db.select({ n: count() }).from(schema.cookieConsents).where(and(eq(schema.cookieConsents.ipHash, ipHash), gt(schema.cookieConsents.createdAt, new Date(Date.now() - 3600_000))));
    if ((recent?.n ?? 0) >= MAX_PER_IP_PER_HOUR) return;
  }
  if (c.siteId) {
    const [site] = await db.select({ id: schema.sites.id }).from(schema.sites).where(eq(schema.sites.id, c.siteId));
    if (!site) return;
  }
  await db.insert(schema.cookieConsents).values({
    siteId: c.siteId,
    consentId: c.consentId,
    categories: { necessary: true, ...c.categories },
    policyVersion: c.policyVersion,
    ipHash,
    userAgent: info.userAgent?.slice(0, 300) ?? null,
  });
}
