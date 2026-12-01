// Authentication rules, independent of the web framework so they can be tested directly.
// The server functions in src/server/functions/auth.ts wrap these with cookies.
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { getDb, schema } from "../db";
import { audit } from "../audit";
import { layout, portalUrl, sendEmail } from "../email";
import { fillTemplate, getSetting } from "../settings";
import { dummyPasswordHash, hashPassword, newToken, passwordProblem, sha256, verifyPassword } from "./crypto";
import { verifyTotp } from "./totp";

export type Area = "admin" | "portal";
export type User = typeof schema.users.$inferSelect;
export type SessionRow = typeof schema.sessions.$inferSelect;

export const SESSION_TTL_MS: Record<Area, number> = { admin: 8 * 3600_000, portal: 30 * 24 * 3600_000 };
// After this many failed logins in a row the account is locked for LOCKOUT_MS.
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60_000;
// Independently of accounts, one IP may fail this many times per window.
export const MAX_FAILED_PER_IP = 30;
// "Log ind som kunde": the admin gets a link that is valid this long and can be used once;
// the portal then issues an impersonation session of IMPERSONATION_TTL_MS.
export const IMPERSONATION_HANDOFF_MS = 60_000;
export const IMPERSONATION_TTL_MS = 3600_000;
const WINDOW_MS = 15 * 60_000;

export interface RequestInfo {
  ip: string | null;
  userAgent: string | null;
}

export type LoginResult =
  | { ok: true; token: string; user: User }
  | { ok: false; error: string; needsTotp?: boolean; locked?: boolean };

const GENERIC_ERROR = "Forkert login eller kodeord.";
const normEmail = (e: string) => e.trim().toLowerCase();

/* ---------- Sessions ---------- */

export async function createSession(userId: string, area: Area, req: RequestInfo, impersonatorId?: string, ttlMs = SESSION_TTL_MS[area]): Promise<string> {
  const db = await getDb();
  const token = newToken();
  await db.insert(schema.sessions).values({
    id: await sha256(token),
    userId,
    area,
    impersonatorId: impersonatorId ?? null,
    ip: req.ip,
    userAgent: req.userAgent?.slice(0, 300) ?? null,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

export interface ActiveSession {
  session: SessionRow;
  user: User;
  impersonator: User | null;
}

// The single place that decides whether a cookie grants access to an area.
// Admin sessions must belong to a superadmin; portal sessions to a customer.
export async function getSession(token: string | undefined, area: Area): Promise<ActiveSession | null> {
  if (!token) return null;
  const db = await getDb();
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(and(eq(schema.sessions.id, await sha256(token)), eq(schema.sessions.area, area), gt(schema.sessions.expiresAt, new Date())));
  if (!session || isHandoff(session)) return null;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, session.userId));
  if (!user || user.disabledAt) return null;
  if (area === "admin" && user.role !== "superadmin") return null;
  if (area === "portal" && user.role !== "customer") return null;
  let impersonator: User | null = null;
  if (session.impersonatorId) {
    const [admin] = await db.select().from(schema.users).where(eq(schema.users.id, session.impersonatorId));
    if (!admin || admin.role !== "superadmin" || admin.disabledAt) return null;
    impersonator = admin;
  }
  return { session, user, impersonator };
}

// An unclaimed impersonation link: short-lived and only usable through claimImpersonation.
const isHandoff = (s: SessionRow) => !!s.impersonatorId && s.expiresAt.getTime() - s.createdAt.getTime() <= IMPERSONATION_HANDOFF_MS + 5_000;

// Exchanges the one-minute link from the admin for a real (one-hour) impersonation session.
// The link stops working the moment it is used.
export async function claimImpersonation(token: string, req: RequestInfo): Promise<string | null> {
  const db = await getDb();
  const [handoff] = await db
    .delete(schema.sessions)
    .where(and(eq(schema.sessions.id, await sha256(token)), eq(schema.sessions.area, "portal"), gt(schema.sessions.expiresAt, new Date())))
    .returning();
  if (!handoff || !isHandoff(handoff) || !handoff.impersonatorId) return null;
  return createSession(handoff.userId, "portal", req, handoff.impersonatorId, IMPERSONATION_TTL_MS);
}

export async function destroySession(token: string | undefined) {
  if (!token) return;
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.id, await sha256(token)));
}

export async function destroyAllSessions(userId: string) {
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

/* ---------- Rate limiting and lockout ---------- */

// Every attempt is written down before the password is checked, and the limits count what is
// written. So attempts sent at the same moment cannot all slip through before any is counted.
async function reserveAttempt(area: Area, identifier: string, req: RequestInfo): Promise<string> {
  const db = await getDb();
  const [row] = await db.insert(schema.loginAttempts).values({ area, identifier, ip: req.ip, success: false }).returning({ id: schema.loginAttempts.id });
  return row!.id;
}

// Attempts that turned out not to be wrong passwords do not count against anyone.
async function clearAttempt(id: string) {
  const db = await getDb();
  await db.update(schema.loginAttempts).set({ success: true }).where(eq(schema.loginAttempts.id, id));
}

async function failedCount(area: Area, by: { ip?: string | null; identifier?: string }): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.loginAttempts)
    .where(
      and(
        eq(schema.loginAttempts.area, area),
        eq(schema.loginAttempts.success, false),
        gt(schema.loginAttempts.createdAt, new Date(Date.now() - WINDOW_MS)),
        by.ip !== undefined ? (by.ip === null ? sql`${schema.loginAttempts.ip} is null` : eq(schema.loginAttempts.ip, by.ip)) : undefined,
        by.identifier !== undefined ? eq(schema.loginAttempts.identifier, by.identifier) : undefined,
      ),
    );
  return row?.n ?? 0;
}

// Customer accounts: a counter in the row, raised in the database itself so parallel
// failures all count, and the lock set by the same statement.
async function registerFailure(userId: string) {
  const db = await getDb();
  await db
    .update(schema.users)
    .set({
      failedLogins: sql`${schema.users.failedLogins} + 1`,
      lockedUntil: sql`case when ${schema.users.failedLogins} + 1 >= ${MAX_FAILED_LOGINS} then now() + interval '15 minutes' else ${schema.users.lockedUntil} end`,
    })
    .where(eq(schema.users.id, userId));
}

const isLocked = (user: User | undefined) => !!user?.lockedUntil && user.lockedUntil > new Date();

/* ---------- Login ---------- */

async function attemptLogin(
  area: Area,
  identifier: string,
  user: User | undefined,
  password: string,
  req: RequestInfo,
  totp?: string,
): Promise<LoginResult> {
  const attempt = await reserveAttempt(area, identifier, req);
  // This attempt is already counted, hence "more than".
  if ((await failedCount(area, { ip: req.ip })) > MAX_FAILED_PER_IP) return { ok: false, error: "For mange forsøg fra din forbindelse. Prøv igen om lidt.", locked: true };
  // The admin is locked per connection, so nobody elsewhere can lock the owner out; customers per account.
  const locked = area === "admin" ? (await failedCount(area, { identifier, ip: req.ip })) > MAX_FAILED_LOGINS : isLocked(user);
  if (locked) return { ok: false, error: "Kontoen er midlertidigt låst efter for mange forkerte forsøg. Prøv igen om 15 minutter.", locked: true };
  // Always verify against some hash so unknown accounts take as long as wrong passwords.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyPasswordHash()));
  const roleOk = !!user && (area === "admin" ? user.role === "superadmin" : user.role === "customer");
  if (!valid || !user || !roleOk || user.disabledAt) {
    if (valid && user?.disabledAt) return { ok: false, error: "Kontoen er deaktiveret. Kontakt NemWeb." };
    // Only failures in the account's own area count against it: the customer login cannot lock the admin.
    if (user && roleOk && area === "portal") await registerFailure(user.id);
    if (user && roleOk) await audit({ actorId: user.id, actorRole: user.role, action: `${area}.login_failed`, ip: req.ip });
    return { ok: false, error: GENERIC_ERROR };
  }
  if (user.totpEnabled && user.totpSecret) {
    if (!totp) {
      await clearAttempt(attempt);
      return { ok: false, error: "Indtast koden fra din godkendelsesapp.", needsTotp: true };
    }
    if (!(await verifyTotp(user.totpSecret, totp))) return { ok: false, error: "Koden fra godkendelsesappen er forkert.", needsTotp: true };
  }
  await clearAttempt(attempt);
  if (area === "portal" && !user.emailVerifiedAt) {
    return { ok: false, error: "Bekræft din e-mail først. Vi har sendt dig et link." };
  }
  const db = await getDb();
  await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  await audit({ actorId: user.id, actorRole: user.role, action: `${area}.login`, ip: req.ip });
  return { ok: true, token: await createSession(user.id, area, req), user };
}

export async function loginAdmin(username: string, password: string, req: RequestInfo, totp?: string): Promise<LoginResult> {
  const db = await getDb();
  const id = username.trim().toLowerCase();
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.username}) = ${id}`);
  return attemptLogin("admin", id, user, password, req, totp);
}

export async function loginCustomer(email: string, password: string, req: RequestInfo): Promise<LoginResult> {
  const db = await getDb();
  const id = normEmail(email);
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${id}`);
  return attemptLogin("portal", id, user, password, req);
}

/* ---------- Customer sign-up, e-mail verification and password reset ---------- */

// At most this many links of one kind per account and hour, so nobody can flood an inbox.
export const LINKS_PER_HOUR = 3;

async function linksLastHour(userId: string, purpose: "verify_email" | "reset_password") {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.authTokens)
    .where(and(eq(schema.authTokens.userId, userId), eq(schema.authTokens.purpose, purpose), gt(schema.authTokens.createdAt, new Date(Date.now() - 3600_000))));
  return row?.n ?? 0;
}

export async function issueToken(userId: string, purpose: "verify_email" | "reset_password", ttlMs: number): Promise<string> {
  const db = await getDb();
  const token = newToken();
  await db.insert(schema.authTokens).values({ userId, purpose, tokenHash: await sha256(token), expiresAt: new Date(Date.now() + ttlMs) });
  return token;
}

async function consumeToken(token: string, purpose: "verify_email" | "reset_password") {
  const db = await getDb();
  const [row] = await db
    .update(schema.authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.authTokens.tokenHash, await sha256(token)), eq(schema.authTokens.purpose, purpose), isNull(schema.authTokens.usedAt), gt(schema.authTokens.expiresAt, new Date())))
    .returning();
  // One link used closes the others of the same kind: an old mail can no longer change the password.
  if (row) await db.update(schema.authTokens).set({ usedAt: new Date() }).where(and(eq(schema.authTokens.userId, row.userId), eq(schema.authTokens.purpose, purpose), isNull(schema.authTokens.usedAt)));
  return row ?? null;
}

async function sendTemplate(user: User, key: "verify_email" | "reset_password", label: string, url: string) {
  const t = (await getSetting("email.templates"))[key];
  const vars = { navn: user.name ?? "", email: user.email, link: url };
  const body = fillTemplate(t.body, vars).replace(/^Hej \n/, "Hej\n");
  const paragraphs = body.split("\n\n");
  await sendEmail({ to: user.email, subject: fillTemplate(t.subject, vars), template: key, text: `${body}\n\n${label}: ${url}`, html: layout(fillTemplate(t.subject, vars), paragraphs, { label, url }) });
}

async function sendVerification(user: User) {
  if ((await linksLastHour(user.id, "verify_email")) >= LINKS_PER_HOUR) return;
  const token = await issueToken(user.id, "verify_email", 48 * 3600_000);
  await sendTemplate(user, "verify_email", "Bekræft e-mail", portalUrl(`/bekraeft?token=${encodeURIComponent(token)}`));
}

export async function signupCustomer(input: { email: string; password: string; name: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const problem = passwordProblem(input.password);
  if (problem) return { ok: false, error: problem };
  const db = await getDb();
  const email = normEmail(input.email);
  const [existing] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  if (existing) {
    // Same answer as a new account, so the form cannot be used to find out who is a customer.
    // An account nobody has proved yet gets a link to choose a password, never a "confirm" link:
    // otherwise someone who signed up first with this address would keep their password and
    // sessions on the owner's account. Choosing the password signs every other device out.
    if (!existing.emailVerifiedAt && existing.role === "customer") await sendPasswordLink(existing, "Vælg kodeord");
    return { ok: true };
  }
  const [user] = await db
    .insert(schema.users)
    .values({ email, name: input.name.trim() || null, passwordHash: await hashPassword(input.password), role: "customer" })
    .returning();
  await sendVerification(user!);
  await audit({ actorId: user!.id, actorRole: "customer", action: "portal.signup" });
  return { ok: true };
}

/* ---------- Account from the wizard ----------
 * The wizard asks for name and e-mail before it shows any proposals. A new e-mail gets
 * a customer account without a password and is logged in straight away, so the site is
 * saved on the account; the mail holds a link to choose a password (which also proves
 * the address). An e-mail that already has an account is never logged in: that would
 * let anyone take over an account by typing its address. Both cases look the same to
 * the visitor, so the form cannot be used to find out who is a customer. */

export const WIZARD_SIGNUPS_PER_HOUR = 5;
const WIZARD_LINK_TTL_MS = 3 * 24 * 3600_000;

export async function startWizardAccount(
  input: { name: string; email: string; phone: string; company: string },
  req: RequestInfo,
): Promise<{ ok: true; token: string | null } | { ok: false; error: string }> {
  const db = await getDb();
  const email = normEmail(input.email);
  if (req.ip) {
    const [recent] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.auditLog)
      .where(and(eq(schema.auditLog.action, "portal.wizard_signup"), eq(schema.auditLog.ip, req.ip), gt(schema.auditLog.createdAt, new Date(Date.now() - 3600_000))));
    if ((recent?.n ?? 0) >= WIZARD_SIGNUPS_PER_HOUR) return { ok: false, error: "Der er oprettet mange sider herfra. Prøv igen om lidt." };
  }
  const [existing] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  if (existing) {
    // One such mail per address and hour, however often the wizard is run with it.
    const [recentMail] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.emailOutbox)
      .where(and(eq(schema.emailOutbox.to, existing.email), eq(schema.emailOutbox.template, "wizard_existing"), gt(schema.emailOutbox.createdAt, new Date(Date.now() - 3600_000))));
    if (existing.role === "customer" && !existing.disabledAt && !(recentMail?.n ?? 0)) {
      const url = portalUrl("/login");
      await sendEmail({
        to: existing.email,
        subject: "Log ind for at gemme din nye hjemmeside",
        template: "wizard_existing",
        text: `Hej${existing.name ? ` ${existing.name}` : ""}\n\nDu har allerede en konto hos NemWeb. Log ind, så gemmer vi din nye hjemmeside på kontoen: ${url}`,
        html: layout("Log ind for at gemme din nye hjemmeside", [`Hej${existing.name ? ` ${existing.name}` : ""}`, "Du har allerede en konto hos NemWeb. Log ind, så gemmer vi din nye hjemmeside på kontoen."], { label: "Log ind", url }),
      });
    }
    await audit({ actorId: null, actorRole: null, action: "portal.wizard_signup", ip: req.ip, metadata: { existing: true } });
    return { ok: true, token: null };
  }
  const [user] = await db
    .insert(schema.users)
    .values({
      email,
      name: input.name.trim() || null,
      phone: input.phone.trim() || null,
      company: input.company.trim() || null,
      // No password yet: nobody can log in with it until one is chosen via the mail.
      passwordHash: await hashPassword(newToken()),
      passwordSet: false,
      role: "customer",
    })
    .returning();
  const link = await issueToken(user!.id, "reset_password", WIZARD_LINK_TTL_MS);
  const url = portalUrl(`/nyt-kodeord?token=${encodeURIComponent(link)}`);
  const first = input.name.trim().split(" ")[0] ?? "";
  await sendEmail({
    to: email,
    subject: "Din hjemmeside er gemt – vælg et kodeord",
    template: "wizard_welcome",
    text: `Hej ${first}\n\nDin nye hjemmeside er gemt på din NemWeb-konto. Vælg et kodeord, så du altid kan komme tilbage og rette den: ${url}\n\nLinket virker i 3 dage.`,
    html: layout("Din hjemmeside er gemt", [`Hej ${first}`, "Din nye hjemmeside er gemt på din NemWeb-konto. Vælg et kodeord, så du altid kan komme tilbage og rette den.", "Linket virker i 3 dage."], { label: "Vælg kodeord", url }),
  });
  await audit({ actorId: user!.id, actorRole: "customer", action: "portal.wizard_signup", ip: req.ip });
  return { ok: true, token: await createSession(user!.id, "portal", req) };
}

export async function resendVerification(email: string) {
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${normEmail(email)}`);
  if (user && !user.emailVerifiedAt && user.role === "customer") await sendVerification(user);
}

export async function verifyEmail(token: string): Promise<boolean> {
  const row = await consumeToken(token, "verify_email");
  if (!row) return false;
  const db = await getDb();
  await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.id, row.userId));
  return true;
}

async function sendPasswordLink(user: User, label: string) {
  if ((await linksLastHour(user.id, "reset_password")) >= LINKS_PER_HOUR) return;
  const token = await issueToken(user.id, "reset_password", 3600_000);
  await sendTemplate(user, "reset_password", label, portalUrl(`/nyt-kodeord?token=${encodeURIComponent(token)}`));
}

export async function requestPasswordReset(email: string): Promise<void> {
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${normEmail(email)}`);
  // Only customers reset through the portal; the superadmin resets via the seed script.
  if (!user || user.role !== "customer" || user.disabledAt) return;
  await sendPasswordLink(user, "Vælg nyt kodeord");
}

// On success the customer is logged in straight away (a fresh session after all old ones are
// ended); a superadmin is not, so the admin login and its 2FA are never skipped.
export async function resetPassword(token: string, password: string, req?: RequestInfo): Promise<{ ok: true; session: string | null } | { ok: false; error: string }> {
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem };
  const row = await consumeToken(token, "reset_password");
  if (!row) return { ok: false, error: "Linket er udløbet eller allerede brugt. Bed om et nyt." };
  const db = await getDb();
  // A working reset link also proves the e-mail address.
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), passwordSet: true, failedLogins: 0, lockedUntil: null, emailVerifiedAt: sql`coalesce(${schema.users.emailVerifiedAt}, now())`, updatedAt: new Date() })
    .where(eq(schema.users.id, row.userId));
  await destroyAllSessions(row.userId);
  await audit({ actorId: row.userId, actorRole: "customer", action: "portal.password_reset" });
  const [user] = await db.select({ role: schema.users.role, disabledAt: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.id, row.userId));
  const session = req && user?.role === "customer" && !user.disabledAt ? await createSession(row.userId, "portal", req) : null;
  return { ok: true, session };
}

// A wizard account picks its first password through a mailed link, which also proves the address.
export const PASSWORD_LINKS_PER_HOUR = 3;
export async function sendSetPasswordLink(user: User): Promise<{ ok: true } | { ok: false; error: string }> {
  if (user.passwordSet) return { ok: false, error: "Du har allerede et kodeord." };
  const db = await getDb();
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.action, "portal.password_link_sent"), eq(schema.auditLog.actorId, user.id), gt(schema.auditLog.createdAt, new Date(Date.now() - 3600_000))));
  if ((recent?.n ?? 0) >= PASSWORD_LINKS_PER_HOUR) return { ok: false, error: "Vi har lige sendt linket. Tjek din indbakke og spam, eller prøv igen om en time." };
  const link = await issueToken(user.id, "reset_password", WIZARD_LINK_TTL_MS);
  const url = portalUrl(`/nyt-kodeord?token=${encodeURIComponent(link)}`);
  const first = user.name?.split(" ")[0] ?? "";
  await sendEmail({
    to: user.email,
    subject: "Vælg et kodeord til NemWeb",
    template: "wizard_welcome",
    text: `Hej ${first}\n\nVælg et kodeord, så du altid kan komme tilbage og rette din hjemmeside: ${url}\n\nLinket virker i 3 dage.`,
    html: layout("Vælg et kodeord", [`Hej ${first}`, "Vælg et kodeord, så du altid kan komme tilbage og rette din hjemmeside.", "Linket virker i 3 dage."], { label: "Vælg kodeord", url }),
  });
  await audit({ actorId: user.id, actorRole: "customer", action: "portal.password_link_sent" });
  return { ok: true };
}

// Changing the password signs out every other device; the current session (keepToken) stays.
export async function changePassword(user: User, current: string, next: string, keepToken?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await verifyPassword(current, user.passwordHash))) return { ok: false, error: "Det nuværende kodeord er forkert." };
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  const db = await getDb();
  await db.update(schema.users).set({ passwordHash: await hashPassword(next), passwordSet: true, updatedAt: new Date() }).where(eq(schema.users.id, user.id));
  const keep = keepToken ? await sha256(keepToken) : null;
  await db.delete(schema.sessions).where(keep ? and(eq(schema.sessions.userId, user.id), ne(schema.sessions.id, keep)) : eq(schema.sessions.userId, user.id));
  return { ok: true };
}
