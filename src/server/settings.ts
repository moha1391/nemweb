// Global configuration stored in the `settings` table and editable from the admin.
// Every key has a default and a schema, so the portal works before anything is saved
// and a bad edit can never be stored.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { DEFAULT_HOME, homeContentSchema, type HomeContent } from "@/lib/home-content";
import { pagesSchema, type MarketingPage } from "@/lib/marketing-pages";
import { getDb, schema } from "./db";
import { PLANS, type Plan } from "@/lib/plans";
import { SETTING_KEYS } from "@/lib/admin-shared";

export interface EmailTemplate {
  subject: string;
  body: string;
}

export interface TemplateOverride {
  enabled: boolean;
  taglines?: string[];
  services?: { title: string; text: string }[];
}

export interface Settings {
  "pricing.plans": Plan[];
  "features.signup": boolean;
  "features.reviews": boolean;
  "features.chatSupport": boolean;
  "texts.portalWelcome": string;
  "texts.supportEmail": string;
  "cookies.policyVersion": string;
  "email.templates": Record<"verify_email" | "reset_password", EmailTemplate>;
  "templates.overrides": Record<string, TemplateOverride>;
  // The NemWeb front page (texts, order, hidden sections), edited under Admin → Forside.
  "content.home": HomeContent;
  // Admin's unpublished changes to it (saved as they type); null when there are none.
  "content.homeDraft": HomeContent | null;
  // NemWeb's extra pages (e.g. /om-os), and admin's unpublished changes to them.
  "content.pages": MarketingPage[];
  "content.pagesDraft": MarketingPage[] | null;
}

export const DEFAULT_SETTINGS: Settings = {
  "pricing.plans": PLANS,
  "features.signup": true,
  "features.reviews": true,
  "features.chatSupport": false,
  "texts.portalWelcome": "Velkommen til din kundeportal. Her kan du redigere din hjemmeside og se dit abonnement.",
  "texts.supportEmail": "hej@nemweb.dk",
  "cookies.policyVersion": "2026-10-01",
  "email.templates": {
    verify_email: {
      subject: "Bekræft din e-mail hos NemWeb",
      body: "Hej {{navn}}\n\nBekræft din e-mail for at logge ind i NemWebs kundeportal. Linket virker i 48 timer.",
    },
    reset_password: {
      subject: "Nulstil dit kodeord hos NemWeb",
      body: "Du (eller nogen anden) har bedt om at nulstille kodeordet til din NemWeb-konto.\n\nLinket virker i en time. Har du ikke bedt om det, kan du se bort fra denne mail.",
    },
  },
  "templates.overrides": {},
  "content.home": DEFAULT_HOME,
  "content.homeDraft": null,
  "content.pages": [],
  "content.pagesDraft": null,
};

const plan = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,30}$/, "Plan-id må kun indeholde små bogstaver, tal og bindestreg."),
  name: z.string().min(1, "Planen skal have et navn.").max(40),
  monthly: z.number().int().min(0),
  yearlyPerMonth: z.number().int().min(0),
  liveSites: z.number().int().min(1).max(50),
  drafts: z.number().int().min(1).max(50),
  features: z.array(z.string().max(80)).max(20),
  highlight: z.boolean().optional(),
  modules: z.array(z.enum(["henvendelser", "booking", "google", "kunder", "funktioner"])).max(10).optional(),
});
const template = z.object({ subject: z.string().min(1).max(150), body: z.string().min(1).max(4000) });

export const SETTING_SCHEMAS: { [K in keyof Settings]: z.ZodType<Settings[K]> } = {
  "pricing.plans": z.array(plan).min(1, "Der skal være mindst én plan.").max(6) as z.ZodType<Plan[]>,
  "features.signup": z.boolean(),
  "features.reviews": z.boolean(),
  "features.chatSupport": z.boolean(),
  "texts.portalWelcome": z.string().max(500),
  "texts.supportEmail": z.string().email("Skriv en gyldig e-mail."),
  "cookies.policyVersion": z.string().min(1).max(40),
  "email.templates": z.object({ verify_email: template, reset_password: template }),
  "templates.overrides": z.record(
    z.string(),
    z.object({
      enabled: z.boolean(),
      taglines: z.array(z.string().max(120)).max(10).optional(),
      services: z.array(z.object({ title: z.string().max(80), text: z.string().max(300) })).max(8).optional(),
      // Only hotlinked Unsplash photos, with their photographer credit.
      photos: z
        .array(
          z.object({
            url: z.string().url().max(600).refine((u) => u.startsWith("https://images.unsplash.com/"), "Kun billeder fra fotobanken."),
            credit: z.object({ name: z.string().max(120), url: z.string().url().max(300).refine((u) => u.startsWith("https://unsplash.com/"), "Ugyldigt kreditlink.") }),
          }),
        )
        .max(6)
        .optional(),
    }),
  ) as z.ZodType<Record<string, TemplateOverride>>,
  "content.home": homeContentSchema as z.ZodType<HomeContent>,
  "content.homeDraft": homeContentSchema.nullable() as z.ZodType<HomeContent | null>,
  "content.pages": pagesSchema as z.ZodType<MarketingPage[]>,
  "content.pagesDraft": pagesSchema.nullable() as z.ZodType<MarketingPage[] | null>,
};

export type SettingKey = keyof Settings;
// The browser-safe list of keys must match the Settings interface exactly.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const _keysMatch: Same<(typeof SETTING_KEYS)[number], SettingKey> = true;
void _keysMatch;
export type SettingValue<K extends SettingKey> = Settings[K];

// Saved values from before a change in the product, brought up to date when read.
const OLD_FEATURES: Record<string, string> = { "Booking-knap til jeres bookingsystem": "Online booking med bekræftelse på mail" };
function upgrade(key: string, value: unknown): unknown {
  if (key === "pricing.plans" && Array.isArray(value)) return (value as Plan[]).map((p) => ({ ...p, features: p.features.map((f) => OLD_FEATURES[f] ?? f) }));
  return value;
}

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const db = await getDb();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, key));
  return row ? (upgrade(key, row.value) as SettingValue<K>) : DEFAULT_SETTINGS[key];
}

export async function getAllSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select().from(schema.settings);
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const r of rows) if (r.key in out) out[r.key] = upgrade(r.key, r.value);
  return out as unknown as Settings;
}

export async function setSetting<K extends SettingKey>(key: K, value: SettingValue<K>, userId?: string) {
  const db = await getDb();
  // null means "nothing stored" (e.g. no front-page draft): the row goes and the default applies.
  if (value === null) {
    await db.delete(schema.settings).where(eq(schema.settings.key, key));
    return;
  }
  await db
    .insert(schema.settings)
    .values({ key, value, updatedBy: userId ?? null })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedBy: userId ?? null, updatedAt: new Date() } });
}

// Fills {{placeholders}} in an e-mail template.
export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}
