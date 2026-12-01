// Outgoing e-mail. Every message is written to email_outbox; with RESEND_API_KEY set it is
// also sent through Resend. Without a key (local development) it is only logged, and the
// admin can read it in the outbox.
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { env } from "./env";

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template?: string;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Plain, readable layout that works in every mail client.
export function layout(title: string, paragraphs: string[], action?: { label: string; url: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#c2410c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p><p style="margin:0 0 16px;font-size:13px;color:#6b5a4e">Virker knappen ikke, så kopiér dette link: ${escapeHtml(action.url)}</p>`
    : "";
  return `<!doctype html><html lang="da"><body style="margin:0;background:#faf6f0;font:16px/1.5 system-ui,sans-serif;color:#3a2a20"><div style="max-width:520px;margin:0 auto;padding:32px 24px"><p style="font-weight:700;font-size:18px">NemWeb</p><h1 style="font-size:22px">${escapeHtml(title)}</h1>${body}${button}<p style="margin-top:32px;font-size:13px;color:#6b5a4e">NemWeb · hej@nemweb.dk</p></div></body></html>`;
}

export async function sendEmail(mail: Email): Promise<void> {
  const db = await getDb();
  const html = mail.html ?? layout(mail.subject, mail.text.split("\n\n"));
  const [row] = await db
    .insert(schema.emailOutbox)
    .values({ to: mail.to, subject: mail.subject, text: mail.text, html, template: mail.template ?? null })
    .returning();
  const key = env("RESEND_API_KEY");
  if (!key) {
    await db.update(schema.emailOutbox).set({ status: "logged" }).where(eq(schema.emailOutbox.id, row!.id));
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env("EMAIL_FROM") ?? "NemWeb <hej@nemweb.dk>", to: mail.to, subject: mail.subject, html, text: mail.text }),
    });
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    await db
      .update(schema.emailOutbox)
      .set(res.ok ? { status: "sent", providerId: json.id ?? null, sentAt: new Date() } : { status: "failed", error: json.message ?? `HTTP ${res.status}` })
      .where(eq(schema.emailOutbox.id, row!.id));
  } catch (err) {
    await db.update(schema.emailOutbox).set({ status: "failed", error: String(err) }).where(eq(schema.emailOutbox.id, row!.id));
  }
}

export const publicBaseUrl = () => (env("PUBLIC_BASE_URL") ?? "http://localhost:5173").replace(/\/$/, "");

// Link into the portal that works both locally (/portal/…) and on portal.<domain>.
export function portalUrl(path: string): string {
  const base = env("VITE_PUBLIC_BASE_DOMAIN");
  return env("NODE_ENV") === "production" && base ? `https://portal.${base}${path}` : `${publicBaseUrl()}/portal${path}`;
}

// Link into the admin, likewise (/admin/… locally, admin.<domain> in production).
export function adminUrl(path: string): string {
  const base = env("VITE_PUBLIC_BASE_DOMAIN");
  return env("NODE_ENV") === "production" && base ? `https://admin.${base}${path}` : `${publicBaseUrl()}/admin${path}`;
}
