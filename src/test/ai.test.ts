// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { diagnoseAi, sanitize, type CopyBrief, type SiteTexts } from "@/server/ai";
import { buildSite, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const brief: CopyBrief = {
  name: "MH psych", trade: "Psykolog", location: "Hovedstaden", description: "", difference: "", audience: "par",
  services: [{ title: "Parterapi", text: "" }, { title: "Samtaler ved stress", text: "" }],
  visit: "address", address: "", hours: "", cta: "contact", ownerFirstName: "Mohamid",
};
const texts: SiteTexts = {
  hero: { heading: "Parterapi og hjælp ved stress", body: "Samtaler i rolige rammer." },
  services: [
    { title: "Samtaler ved stress", text: "Ro og overblik.", intro: "Når stress fylder.", points: ["Ro", "Overblik", "Redskaber", "Dit tempo", "For mange"], details: "Forløbet tilpasses dig.", faq: [{ title: "Hvor længe?", text: "Det aftaler vi." }] },
    { title: "Parterapi", text: "Redskaber til dialog.", intro: "For par.", points: ["Dialog"], details: "Sammen.", faq: [] },
    { title: "Opfundet ydelse", text: "Skal væk.", intro: "", points: [], details: "", faq: [] },
  ],
  servicesIntro: "Det får du i samtalerne.",
  why: { heading: "Derfor vælger kunderne os", items: [1, 2, 3, 4].map((i) => ({ title: `Punkt ${i}`, text: "Tekst." })) },
  about: { heading: "Om MH psych", body: "Vi tager udgangspunkt i jeres situation." },
  help: { heading: "Fylder stress for meget?", body: "Ring, så tager vi en snak.", items: [1, 2, 3].map((i) => ({ title: `Situation ${i}`, text: "Tekst." })) },
  faq: [{ title: "Hvad koster det?", text: "Det afhænger af forløbet." }],
  cta: { heading: "Lad os tage en snak", body: "Skriv eller ring." },
  seo: { title: "Psykolog i Hovedstaden – parterapi og hjælp ved stress og angst | MH psych", description: "x".repeat(200) },
};

afterEach(() => {
  delete process.env["ANTHROPIC_API_KEY"];
});

describe("AI-written copy", () => {
  it("keeps the customer's own services and trims what goes over the limits", () => {
    const t = sanitize(texts, brief);
    expect(t.services.map((s) => s.title)).toEqual(["Parterapi", "Samtaler ved stress"]);
    expect(t.services[0]!.text).toBe("Redskaber til dialog.");
    expect(t.services[1]!.points).toHaveLength(4);
    expect(t.why.items).toHaveLength(3);
    expect(t.seo.title.length).toBeLessThanOrEqual(60);
    expect(t.seo.description.length).toBeLessThanOrEqual(155);
  });

  it("goes into the site's sections and SEO, without touching photos or layout", () => {
    const data: WizardData = {
      business: { name: "MH psych", industry: "andet", trade: "Psykolog", description: "", location: "Hovedstaden", phone: "1", email: "" },
      goals: [], persona: NEUTRAL_PERSONA, mode: "any", primary: "", audience: "", pages: ["Forside", "Kontakt"],
      specialties: brief.services, images: ["https://images.unsplash.com/photo-a"],
    };
    const site = buildSite({ ...data, texts: sanitize(texts, brief) });
    const sec = (t: string) => site.sections.find((s) => s.type === t)!;
    expect(sec("hero")).toMatchObject({ heading: "Parterapi og hjælp ved stress", image: "https://images.unsplash.com/photo-a" });
    expect(sec("services").items!.map((i) => i.text)).toEqual(["Redskaber til dialog.", "Ro og overblik."]);
    expect(sec("services").items![1]).toMatchObject({ intro: "Når stress fylder.", details: "Forløbet tilpasses dig." });
    expect(sec("why").items).toHaveLength(3);
    expect(sec("faq").items![0]!.title).toBe("Hvad koster det?");
    expect(site.seo.title).toMatch(/^Psykolog i Hovedstaden/);
    // Without AI copy the standard copy is used.
    expect(buildSite(data).sections.find((s) => s.type === "hero")!.heading).not.toBe("Parterapi og hjælp ved stress");
  });

  it("explains a missing key in the admin test", async () => {
    expect(await diagnoseAi()).toMatchObject({ ok: false });
  });
});
