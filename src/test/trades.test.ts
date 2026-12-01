// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CATEGORIES, TRADES, searchTrades, tradesIn } from "@/lib/trades";
import { INDUSTRIES } from "@/lib/site";
import { cardQuery, ALL_CARD_KEYS } from "@/server/card-photos";

describe("trades", () => {
  it("has many trades, each with a known base industry, a photo search and services", () => {
    expect(TRADES.length).toBeGreaterThan(120);
    expect(new Set(TRADES.map((t) => t.id)).size).toBe(TRADES.length);
    for (const t of TRADES) {
      expect(INDUSTRIES.some((i) => i.id === t.base)).toBe(true);
      expect(t.q.length).toBeGreaterThan(2);
      expect(t.services.length).toBeGreaterThanOrEqual(3);
    }
    for (const c of CATEGORIES.filter((c) => c.id !== "andet")) expect(tradesIn(c.id).length).toBeGreaterThan(5);
  });

  it("finds trades by name and by the words people use", () => {
    expect(searchTrades("frisør")[0]?.label).toBe("Frisør");
    expect(searchTrades("barber").map((t) => t.label)).toContain("Barber");
    expect(searchTrades("barber").map((t) => t.label)).not.toContain("Bar & vinbar");
    expect(searchTrades("frisøren").map((t) => t.label)).toContain("Frisør");
    expect(searchTrades("blikkenslager")[0]?.id).toBe("vvs");
    expect(searchTrades("tand")[0]?.label).toBe("Tandlæge");
    expect(searchTrades("parterapi").map((t) => t.label)).toContain("Psykolog");
    expect(searchTrades("x")).toEqual([]);
  });

  it("has a photo search for every card", () => {
    for (const k of ALL_CARD_KEYS) expect(cardQuery(k)).toBeTruthy();
    expect(cardQuery("trade:findesikke")).toBeUndefined();
  });
});
