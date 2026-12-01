import { describe, expect, it } from "vitest";
import { recommendPages, applyInstruction, buildSite } from "@/lib/site";
import { PLANS } from "@/lib/plans";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const base = buildSite({
  business: { name: "Jensens El", industry: "elektriker", description: "", location: "Aarhus", phone: "12345678", email: "a@b.dk" },
  goals: ["Få flere henvendelser"], persona: NEUTRAL_PERSONA, mode: "any", primary: "", audience: "", pages: ["Forside", "Kontakt"],
});

describe("site rules", () => {
  it("always recommends core pages", () => {
    expect(recommendPages("konsulent", [])).toEqual(["Forside", "Om os", "Ydelser", "Kontakt"]);
  });
  it("adds Galleri for portfolio goal", () => {
    expect(recommendPages("konsulent", ["Vise portfolio"])).toContain("Galleri");
  });
  it("dark instruction changes background", () => {
    expect(applyInstruction(base, "mørkere farver").site.theme.background).toBe("#121417");
  });
  it("annual plans are cheaper than monthly", () => {
    for (const p of PLANS) expect(p.yearlyPerMonth).toBeLessThan(p.monthly);
  });
});
