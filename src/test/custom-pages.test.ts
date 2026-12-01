// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildSite, findCustomPage, findService, newCustomPage, serviceSlug, type WizardData } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const data: WizardData = {
  business: { name: "Café Lyng", industry: "restaurant", description: "", location: "Aarhus", phone: "12345678", email: "" },
  goals: [],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: ["Forside", "Ydelser", "Kontakt"],
};

describe("the customer's own pages", () => {
  it("start with a top named after the page and end with the front page's contact section", () => {
    const site = buildSite(data);
    const page = newCustomPage(site, "Menukort");
    expect(page.slug).toBe("menukort");
    expect(page.sections[0]).toMatchObject({ type: "hero", heading: "Menukort" });
    expect(page.sections.at(-1)?.type).toBe("contact");
    // Copies, not the front page's own sections.
    expect(page.sections.map((s) => s.id)).not.toContain(site.sections.find((s) => s.type === "contact")?.id);
  });

  it("never take the address of a service or another page", () => {
    const site = buildSite(data);
    const service = site.sections.find((s) => s.type === "services")!.items![0]!;
    const clash = newCustomPage(site, service.title);
    expect(clash.slug).not.toBe(serviceSlug(service.title));
    const first = newCustomPage(site, "Om os");
    const second = newCustomPage({ ...site, customPages: [first] }, "Om os");
    expect(second.slug).toBe("om-os-2");
  });

  it("are found by their address before a service", () => {
    const site = buildSite(data);
    const page = newCustomPage(site, "Menukort");
    const withPage = { ...site, customPages: [page] };
    expect(findCustomPage(withPage, "menukort")?.id).toBe(page.id);
    expect(findService(withPage, "menukort")).toBeUndefined();
  });
});
