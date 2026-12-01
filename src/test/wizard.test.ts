// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { desc, eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/crypto";
import { getSession, LINKS_PER_HOUR, loginCustomer, PASSWORD_LINKS_PER_HOUR, requestPasswordReset, resetPassword, sendSetPasswordLink, signupCustomer, startWizardAccount, WIZARD_SIGNUPS_PER_HOUR } from "@/server/auth/service";
import { buildSite, DEFAULT_HOURS, hoursSummary, type WizardData } from "@/lib/site";
import { siteJsonLd } from "@/lib/structured-data";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const req = { ip: "203.0.113.9", userAgent: "vitest" };
const input = { name: "Lise Lyng", email: "Lise@Salon.dk", phone: "12345678", company: "Salon Lyng" };

beforeEach(async () => {
  await resetDbForTests();
});

describe("account from the wizard", () => {
  it("creates a customer without a password, logs them in and mails a link to choose one", async () => {
    const res = await startWizardAccount(input, req);
    expect(res.ok && res.token).toBeTruthy();
    const s = await getSession(res.ok ? res.token! : "", "portal");
    expect(s?.user).toMatchObject({ email: "lise@salon.dk", name: "Lise Lyng", phone: "12345678", company: "Salon Lyng", role: "customer" });
    // Nobody can log in with a password before one is chosen.
    expect((await loginCustomer("lise@salon.dk", "", req)).ok).toBe(false);
    const db = await getDb();
    const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "lise@salon.dk")).orderBy(desc(schema.emailOutbox.createdAt));
    expect(mail?.subject).toContain("vælg et kodeord");
    const token = decodeURIComponent(/token=([^\s&"]+)/.exec(mail!.text)![1]!);
    expect(await resetPassword(token, "et-godt-kodeord-123")).toMatchObject({ ok: true });
    expect((await loginCustomer("lise@salon.dk", "et-godt-kodeord-123", req)).ok).toBe(true);
  });

  it("lets a wizard account ask for a new link until it has a password", async () => {
    const res = await startWizardAccount(input, req);
    const user = (await getSession(res.ok ? res.token! : "", "portal"))!.user;
    expect(user.passwordSet).toBe(false);
    for (let i = 0; i < PASSWORD_LINKS_PER_HOUR; i++) expect(await sendSetPasswordLink(user)).toMatchObject({ ok: true });
    expect((await sendSetPasswordLink(user)).ok).toBe(false);
    const db = await getDb();
    const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "lise@salon.dk")).orderBy(desc(schema.emailOutbox.createdAt));
    expect(mail?.subject).toBe("Vælg et kodeord til NemWeb");
    const token = decodeURIComponent(/token=([^\s&"]+)/.exec(mail!.text)![1]!);
    expect(await resetPassword(token, "et-godt-kodeord-123")).toMatchObject({ ok: true });
    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(after!.passwordSet).toBe(true);
    expect((await sendSetPasswordLink(after!)).ok).toBe(false);
  });

  it("never logs in to an account that already exists", async () => {
    const db = await getDb();
    await db.insert(schema.users).values({ email: "lise@salon.dk", passwordHash: await hashPassword("hemmeligt-kodeord-1"), role: "customer", emailVerifiedAt: new Date() });
    const res = await startWizardAccount(input, req);
    expect(res).toEqual({ ok: true, token: null });
    const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "lise@salon.dk"));
    expect(mail?.subject).toContain("Log ind");
  });

  it("limits how many accounts one network can create", async () => {
    for (let i = 0; i < WIZARD_SIGNUPS_PER_HOUR; i++) expect((await startWizardAccount({ ...input, email: `k${i}@eksempel.dk` }, req)).ok).toBe(true);
    expect((await startWizardAccount({ ...input, email: "en-til@eksempel.dk" }, req)).ok).toBe(false);
    expect((await startWizardAccount({ ...input, email: "andet@eksempel.dk" }, { ...req, ip: "198.51.100.3" })).ok).toBe(true);
  });
});

describe("what the wizard puts on the site", () => {
  const wizard: WizardData = {
    business: { name: "Salon Lyng", industry: "skoenhed", description: "", location: "Horsens", phone: "12345678", email: "", address: "Søndergade 5, 8700 Horsens", hours: DEFAULT_HOURS, logo: "https://nemweb.dk/media/x.webp" },
    goals: [],
    specialties: [{ title: "Herreklip", text: "Klip, fade og skægtrimning." }, { title: "Bryllupsfrisure", text: "" }],
    images: ["/media/a", "/media/b", "/media/c", "/media/d"],
    cta: "booking",
    persona: NEUTRAL_PERSONA,
    mode: "any",
    primary: "",
    audience: "",
    pages: ["Forside", "Galleri", "Kontakt"],
  };

  it("uses specialties, photos and the booking button", () => {
    const site = buildSite(wizard);
    const by = (t: string) => site.sections.find((s) => s.type === t)!;
    expect(by("services").items!.map((i) => i.title)).toEqual(["Herreklip", "Bryllupsfrisure"]);
    expect(by("hero").image).toBe("/media/a");
    expect(by("hero").ctaLabel).toBe("Book tid");
    expect(by("about").image).toBe("/media/b");
    expect(by("gallery").images).toEqual(["/media/c", "/media/d"]);
  });

  it("summarises opening hours and marks them up for Google", () => {
    expect(hoursSummary(DEFAULT_HOURS)).toEqual([
      { days: "Man–fre", time: "09:00–17:30" },
      { days: "Lør", time: "10:00–14:00" },
      { days: "Søn", time: "lukket" },
    ]);
    const ld = JSON.parse(siteJsonLd(buildSite(wizard), [], "/site/x"));
    expect(ld.openingHoursSpecification).toHaveLength(6);
    expect(ld.address.streetAddress).toBe("Søndergade 5, 8700 Horsens");
    expect(ld.logo).toBe("https://nemweb.dk/media/x.webp");
  });
});

describe("links to choose a password", () => {
  it("closes older links once one is used, and caps how many are sent", async () => {
    const res = await startWizardAccount(input, req);
    const user = (await getSession(res.ok ? res.token! : "", "portal"))!.user;
    const db = await getDb();
    const tokens = async () => (await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "lise@salon.dk")).orderBy(desc(schema.emailOutbox.createdAt))).map((m) => decodeURIComponent(/token=([^\s&"]+)/.exec(m.text)![1]!));
    await sendSetPasswordLink(user);
    const [newest, oldest] = await tokens();
    expect(await resetPassword(newest!, "foerste-kodeord-123")).toMatchObject({ ok: true });
    expect((await resetPassword(oldest!, "andet-kodeord-1234")).ok).toBe(false);
    expect((await loginCustomer("lise@salon.dk", "foerste-kodeord-123", req)).ok).toBe(true);
    // "Glemt kodeord" many times: only a few mails.
    const before = (await tokens()).length;
    for (let i = 0; i < 6; i++) await requestPasswordReset("lise@salon.dk");
    expect((await tokens()).length - before).toBeLessThanOrEqual(LINKS_PER_HOUR);
  });

  it("does not let someone who used the wizard first keep an account the owner later claims", async () => {
    const attacker = await startWizardAccount(input, req);
    const attackerToken = attacker.ok ? attacker.token! : "";
    expect(await getSession(attackerToken, "portal")).not.toBeNull();
    // The owner signs up normally and gets a link to choose a password, not a "confirm" link.
    await signupCustomer({ email: "lise@salon.dk", password: "ejerens-kodeord-123", name: "Lise" });
    const db = await getDb();
    const [mail] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.to, "lise@salon.dk")).orderBy(desc(schema.emailOutbox.createdAt));
    expect(mail!.text).toContain("/nyt-kodeord?token=");
    expect(await resetPassword(decodeURIComponent(/token=([^\s&"]+)/.exec(mail!.text)![1]!), "ejerens-kodeord-123")).toMatchObject({ ok: true });
    expect(await getSession(attackerToken, "portal")).toBeNull();
    expect((await loginCustomer("lise@salon.dk", "ejerens-kodeord-123", req)).ok).toBe(true);
  });
});
