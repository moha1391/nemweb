// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSite, INDUSTRIES, type WizardData } from "@/lib/site";
import { faqJsonLd } from "@/lib/structured-data";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const data = (industry: string): WizardData => ({
  business: { name: "Firma", industry: industry as never, description: "", location: "Horsens", phone: "12345678", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Kontakt"],
});

describe("why, help and FAQ sections", () => {
  it("are on every new site, in a sensible order, with copy for the industry", () => {
    for (const { id } of INDUSTRIES) {
      const types = buildSite(data(id)).sections.map((s) => s.type);
      expect(types, id).toEqual(["hero", "services", "why", "about", "help", "faq", "cta", "contact"]);
      const site = buildSite(data(id));
      for (const s of site.sections.filter((x) => ["why", "help", "faq"].includes(x.type))) {
        expect(s.items?.length, `${id} ${s.type}`).toBeGreaterThanOrEqual(3);
        // No invented facts: no prices, years or counts in the standard copy.
        for (const it of s.items!) expect(`${it.title} ${it.text}`, `${id}: ${it.title}`).not.toMatch(/\d|kr\.|procent|%/);
      }
    }
  });

  it("marks the questions up for Google", () => {
    const site = buildSite(data("elektriker"));
    const ld = JSON.parse(faqJsonLd(site)!);
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity[0]).toMatchObject({ "@type": "Question", acceptedAnswer: { "@type": "Answer" } });
    expect(faqJsonLd({ ...site, sections: site.sections.filter((s) => s.type !== "faq") })).toBeNull();
  });
});

describe("Skriv ny tekst", () => {
  it("gives every section a new heading on each click and comes back around", async () => {
    const { rewriteText } = await import("@/lib/site");
    const site = buildSite({ ...data("skoenhed"), pages: ["Forside", "Galleri", "Udtalelser", "Priser", "Kontakt"] });
    for (const sec of site.sections) {
      const seen = new Set([sec.heading]);
      let cur = sec;
      for (let i = 0; i < 2; i++) {
        const next = rewriteText(cur, site);
        expect(next.heading, `${sec.type} click ${i + 1}`).not.toBe(cur.heading);
        seen.add(next.heading);
        cur = { ...cur, ...next };
      }
      expect(seen.size, sec.type).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("service pages", () => {
  it("has a page per service, made from the site's own sections", async () => {
    const { findService, servicePageSections, serviceSlug } = await import("@/lib/site");
    const site = buildSite({ ...data("skoenhed"), pages: ["Forside", "Galleri", "Kontakt"], images: ["https://images.unsplash.com/photo-a"] });
    const items = site.sections.find((s) => s.type === "services")!.items!;
    const first = { ...items[0]!, intro: "Kort intro.", points: ["Rådgivning", "", "  Skånsomme produkter "], details: "Mere tekst." };
    const withPage = { ...site, sections: site.sections.map((s) => (s.type === "services" ? { ...s, items: [first, ...items.slice(1)] } : s)) };
    expect(findService(withPage, serviceSlug(first.title))?.title).toBe(first.title);
    expect(findService(withPage, "findes-ikke")).toBeUndefined();
    const page = servicePageSections(withPage, first);
    expect(page.map((s) => s.type)).toEqual(["hero", "why", "about", "services", "faq", "cta", "contact"]);
    expect(page[0]).toMatchObject({ heading: first.title, body: "Kort intro.", image: "https://images.unsplash.com/photo-a" });
    expect(page[1]!.items!.map((i) => i.title)).toEqual(["Rådgivning", "Skånsomme produkter"]);
    // Other services link on; the page's own service is not among them.
    expect(page[3]!.items!.some((i) => i.title === first.title)).toBe(false);
  });
});

describe("slugs", () => {
  it("keeps accented letters and still finds services by their old links", async () => {
    const { slugify, findService, buildSite } = await import("@/lib/site");
    expect(slugify("Café Øster")).toBe("cafe-oester");
    expect(slugify("Crème brûlée")).toBe("creme-brulee");
    const site = buildSite({ business: { name: "Café Lyng", industry: "restaurant", description: "", location: "Aarhus", phone: "", email: "" }, goals: [], mode: "any", primary: "", audience: "", pages: [], specialties: [{ title: "Café-menu", text: "" }] } as never);
    expect(findService(site, "cafe-menu")?.title).toBe("Café-menu");
    expect(findService(site, "caf-menu")?.title).toBe("Café-menu");
  });
});
