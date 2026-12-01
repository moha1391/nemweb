// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BatteryCharging, Brush, Handshake, Calculator, Dumbbell, Footprints, HardHat, Hammer, Plug, Scissors, Sparkles, Star, Users, Utensils, Wrench } from "lucide-react";
import { iconFor } from "@/lib/design/icons";
import { SPECIALTIES } from "@/lib/specialties";

describe("service icons", () => {
  it("picks an icon from the service's own words", () => {
    expect(iconFor("Herreklip", "skoenhed")).toBe(Scissors);
    expect(iconFor("Elbil-ladere", "elektriker")).toBe(BatteryCharging);
    expect(iconFor("El-installationer", "elektriker")).toBe(Plug);
    expect(iconFor("Personlig træning", "fitness")).toBe(Dumbbell);
    expect(iconFor("Holdtræning", "fitness")).toBe(Users);
    expect(iconFor("Trappevask", "rengoering")).toBe(Footprints);
    expect(iconFor("Privat rengøring", "rengoering")).toBe(Sparkles);
    expect(iconFor("Tømrerarbejde", "byggeri")).toBe(Hammer);
    expect(iconFor("Nybyg & tilbygning", "byggeri")).toBe(HardHat);
    expect(iconFor("Økonomi & regnskab", "konsulent")).toBe(Calculator);
    expect(iconFor("Aftenmenu", "restaurant")).toBe(Utensils);
    expect(iconFor("Service og vedligehold", "vvs")).toBe(Wrench);
    expect(iconFor("Ledelsessparring", "konsulent")).toBe(Handshake);
    expect(iconFor("Opsætning", "skoenhed")).toBe(Brush);
  });

  it("falls back to the industry, then a star", () => {
    expect(iconFor("Noget helt andet", "byggeri")).toBe(Hammer);
    expect(iconFor("Noget helt andet", "andet")).toBe(Star);
  });

  it("gives every known specialty a specific icon", () => {
    for (const [industry, list] of Object.entries(SPECIALTIES))
      for (const sp of list as { title: string }[]) expect(iconFor(sp.title, "andet"), `${industry}: ${sp.title}`).not.toBe(Star);
  });
});
