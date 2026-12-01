// Server functions for logging in and out of the admin and the customer portal.
import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { audit } from "@/server/audit";
import {
  changePassword,
  destroySession,
  getSession,
  loginAdmin,
  loginCustomer,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signupCustomer,
  verifyEmail,
  type User,
  sendSetPasswordLink,
  startWizardAccount,
} from "@/server/auth/service";
import { newTotpSecret, totpUri, verifyTotp } from "@/server/auth/totp";
import { clearSessionCookie, HttpError, requestInfo, requireAdmin, requireCustomer, sessionToken, setSessionCookie } from "@/server/request";
import { getSetting } from "@/server/settings";

// What the browser may know about a user. Never the password hash or TOTP secret.
export interface PublicUser {
  id: string;
  email: string;
  username: string | null;
  name: string | null;
  company: string | null;
  phone: string | null;
  role: "superadmin" | "customer";
  totpEnabled: boolean;
  passwordSet: boolean;
}
const publicUser = (u: User): PublicUser => ({ id: u.id, email: u.email, username: u.username, name: u.name, company: u.company, phone: u.phone, role: u.role, totpEnabled: u.totpEnabled, passwordSet: u.passwordSet });

const email = z.string().trim().email("Skriv en gyldig e-mail.").max(200);
const password = z.string().min(1, "Skriv dit kodeord.").max(200);

/* ---------- Admin ---------- */

export const adminLogin = createServerFn({ method: "POST" })
  .validator(z.object({ username: z.string().trim().min(1).max(100), password, totp: z.string().max(10).optional() }))
  .handler(async ({ data }) => {
    const res = await loginAdmin(data.username, data.password, requestInfo(), data.totp);
    if (!res.ok) return { ok: false as const, error: res.error, needsTotp: !!res.needsTotp };
    setSessionCookie("admin", res.token);
    return { ok: true as const };
  });

export const adminLogout = createServerFn({ method: "POST" }).handler(async () => {
  await destroySession(sessionToken("admin"));
  clearSessionCookie("admin");
  return { ok: true };
});

export const getAdminMe = createServerFn({ method: "GET" }).handler(async () => {
  const s = await getSession(sessionToken("admin"), "admin");
  return s ? publicUser(s.user) : null;
});

// Two-factor setup: start returns a new secret (not active yet); confirm activates it
// once the admin proves the authenticator app produces valid codes.
export const adminStartTotp = createServerFn({ method: "POST" }).handler(async () => {
  const { user } = await requireAdmin();
  // A new secret would switch off working 2FA without a code; turning it off needs one.
  if (user.totpEnabled) throw new HttpError(409, "To-trinsbekræftelse er allerede slået til. Slå den fra med en kode først.");
  const secret = newTotpSecret();
  const db = await getDb();
  await db.update(schema.users).set({ totpSecret: secret, totpEnabled: false }).where(eq(schema.users.id, user.id));
  return { secret, uri: totpUri(secret, user.username ?? user.email) };
});

export const adminConfirmTotp = createServerFn({ method: "POST" })
  .validator(z.object({ code: z.string().max(10) }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    if (!user.totpSecret || !(await verifyTotp(user.totpSecret, data.code))) return { ok: false as const, error: "Koden passer ikke. Prøv den næste kode fra appen." };
    const db = await getDb();
    await db.update(schema.users).set({ totpEnabled: true }).where(eq(schema.users.id, user.id));
    await audit({ actorId: user.id, actorRole: "superadmin", action: "admin.totp_enabled", ip: requestInfo().ip });
    return { ok: true as const };
  });

export const adminDisableTotp = createServerFn({ method: "POST" })
  .validator(z.object({ code: z.string().max(10) }))
  .handler(async ({ data }) => {
    const { user } = await requireAdmin();
    if (!user.totpSecret || !(await verifyTotp(user.totpSecret, data.code))) return { ok: false as const, error: "Koden passer ikke." };
    const db = await getDb();
    await db.update(schema.users).set({ totpEnabled: false, totpSecret: null }).where(eq(schema.users.id, user.id));
    await audit({ actorId: user.id, actorRole: "superadmin", action: "admin.totp_disabled", ip: requestInfo().ip });
    return { ok: true as const };
  });

/* ---------- Customer portal ---------- */

export const customerSignup = createServerFn({ method: "POST" })
  .validator(z.object({ email, password: z.string().max(200), name: z.string().trim().max(120) }))
  .handler(async ({ data }) => {
    if (!(await getSetting("features.signup"))) return { ok: false as const, error: "Oprettelse af nye konti er midlertidigt lukket." };
    return signupCustomer(data);
  });

export const customerLogin = createServerFn({ method: "POST" })
  .validator(z.object({ email, password }))
  .handler(async ({ data }) => {
    const res = await loginCustomer(data.email, data.password, requestInfo());
    if (!res.ok) return { ok: false as const, error: res.error };
    setSessionCookie("portal", res.token);
    return { ok: true as const };
  });

export const customerLogout = createServerFn({ method: "POST" }).handler(async () => {
  const s = await getSession(sessionToken("portal"), "portal");
  if (s?.impersonator) await audit({ actorId: s.impersonator.id, actorRole: "superadmin", action: "admin.impersonation_ended", targetType: "user", targetId: s.user.id, impersonatedUserId: s.user.id });
  await destroySession(sessionToken("portal"));
  clearSessionCookie("portal");
  return { ok: true };
});

export const getCustomerMe = createServerFn({ method: "GET" }).handler(async () => {
  const s = await getSession(sessionToken("portal"), "portal");
  if (!s) return null;
  return { user: publicUser(s.user), impersonatedBy: s.impersonator ? (s.impersonator.name ?? s.impersonator.username ?? "Administrator") : null };
});

export const verifyEmailFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(10).max(200) }))
  .handler(async ({ data }) => ({ ok: await verifyEmail(data.token) }));

export const resendVerificationFn = createServerFn({ method: "POST" })
  .validator(z.object({ email }))
  .handler(async ({ data }) => {
    await resendVerification(data.email);
    return { ok: true };
  });

export const forgotPasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ email }))
  .handler(async ({ data }) => {
    await requestPasswordReset(data.email);
    // Same answer whether or not the account exists.
    return { ok: true };
  });

export const resetPasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ token: z.string().min(10).max(200), password: z.string().max(200) }))
  .handler(async ({ data }) => {
    const res = await resetPassword(data.token, data.password, requestInfo());
    if (!res.ok) return res;
    if (res.session) setSessionCookie("portal", res.session);
    return { ok: true as const, loggedIn: !!res.session };
  });

export const changePasswordFn = createServerFn({ method: "POST" })
  .validator(z.object({ current: password, next: z.string().max(200) }))
  .handler(async ({ data }) => {
    const { user, impersonator } = await requireCustomer();
    if (impersonator) return { ok: false as const, error: "Kodeordet kan ikke ændres, mens du er logget ind som kunden." };
    return changePassword(user, data.current, data.next, sessionToken("portal"));
  });

export const sendPasswordLinkFn = createServerFn({ method: "POST" }).handler(async () => {
  const { user, impersonator } = await requireCustomer();
  if (impersonator) return { ok: false as const, error: "Linket kan ikke sendes, mens du er logget ind som kunden." };
  return sendSetPasswordLink(user);
});

// Last step of the wizard: name and e-mail before any proposals are shown.
export const wizardSignup = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(1, "Skriv dit navn.").max(120),
      email,
      phone: z.string().trim().max(30),
      company: z.string().trim().max(120),
    }),
  )
  .handler(async ({ data }) => {
    const res = await startWizardAccount(data, requestInfo());
    if (!res.ok) return res;
    if (res.token) setSessionCookie("portal", res.token);
    return { ok: true as const };
  });
