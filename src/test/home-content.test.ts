// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/server/db";
import { DEFAULT_HOME, homeContentSchema, withHomeDefaults } from "@/lib/home-content";
import { getAllSettings, SETTING_SCHEMAS } from "@/server/settings";

beforeEach(async () => {
  await resetDbForTests();
});

describe("front page content", () => {
  it("defaults are valid and are what the page shows before admin saves anything", async () => {
    expect(homeContentSchema.safeParse(DEFAULT_HOME).success).toBe(true);
    expect(SETTING_SCHEMAS["content.home"].safeParse(DEFAULT_HOME).success).toBe(true);
    expect((await getAllSettings())["content.home"]).toEqual(DEFAULT_HOME);
  });

  it("fills an older saved version with what has been added since", () => {
    const old = { ...DEFAULT_HOME, order: ["faq", "examples"] as never, hero: { title: "Egen titel" } as never };
    const merged = withHomeDefaults(old);
    expect(merged.hero.title).toBe("Egen titel");
    expect(merged.hero.bullets).toEqual(DEFAULT_HOME.hero.bullets);
    // The saved order is kept; sections added since come in at their usual place.
    expect(merged.order.indexOf("faq")).toBeLessThan(merged.order.indexOf("examples"));
    expect(merged.order).toHaveLength(DEFAULT_HOME.order.length);
    // A section added later starts hidden when it does by default (testimonials need real quotes).
    expect(withHomeDefaults({ ...DEFAULT_HOME, order: ["examples", "facts", "pricing", "compare", "faq", "cta"] as never, hidden: [] }).hidden).toContain("testimonials");
  });

  it("refuses content that would break the page", () => {
    expect(homeContentSchema.safeParse({ ...DEFAULT_HOME, order: ["nope"] }).success).toBe(false);
    expect(homeContentSchema.safeParse({ ...DEFAULT_HOME, facts: { ...DEFAULT_HOME.facts, items: [{ icon: "unknown", title: "", text: "" }] } }).success).toBe(false);
  });
});

describe("front page draft", () => {
  it("is kept as a draft and gone again once published", async () => {
    const { setSetting } = await import("@/server/settings");
    const draft = { ...DEFAULT_HOME, hero: { ...DEFAULT_HOME.hero, title: "Ny titel" } };
    await setSetting("content.homeDraft", draft);
    expect((await getAllSettings())["content.homeDraft"]?.hero.title).toBe("Ny titel");
    expect((await getAllSettings())["content.home"].hero.title).toBe(DEFAULT_HOME.hero.title);
    await setSetting("content.home", draft);
    await setSetting("content.homeDraft", null);
    const after = await getAllSettings();
    expect(after["content.homeDraft"]).toBeNull();
    expect(after["content.home"].hero.title).toBe("Ny titel");
  });

  it("changes one text by its path, and refuses paths that are not texts", async () => {
    const { setAtPath } = await import("@/lib/home-content");
    expect(setAtPath(DEFAULT_HOME, "facts.items.1.title", "Nyt").facts.items[1]?.title).toBe("Nyt");
    expect(setAtPath(DEFAULT_HOME, "compare.ours.rows.0.1", "X").compare.ours.rows[0]?.[1]).toBe("X");
    expect(setAtPath(DEFAULT_HOME, "order", "x")).toBe(DEFAULT_HOME);
    expect(setAtPath(DEFAULT_HOME, "facts.items.99.title", "x")).toBe(DEFAULT_HOME);
  });
});

describe("extra pages", () => {
  it("get a free, valid address and never one the app uses", async () => {
    const { newPage, pagesSchema, pageSlug } = await import("@/lib/marketing-pages");
    expect(pageSlug("Om os")).toBe("om-os");
    expect(pageSlug("Kontakt & åbningstider")).toBe("kontakt-aabningstider");
    const a = newPage("Om os", []);
    const b = newPage("Om os", [a.slug]);
    expect(b.slug).toBe("om-os-2");
    expect(newPage("Priser", []).slug).toBe("priser-side");
    expect(pagesSchema.safeParse([a, b]).success).toBe(true);
    expect(pagesSchema.safeParse([a, { ...b, slug: a.slug }]).success).toBe(false);
    expect(pagesSchema.safeParse([{ ...a, slug: "admin" }]).success).toBe(false);
  });

  it("change one text by its path on the page", async () => {
    const { newPage, setPageAtPath } = await import("@/lib/marketing-pages");
    const page = newPage("Om os", []);
    expect((setPageAtPath(page, "blocks.1.body", "Hej").blocks[1] as { body: string }).body).toBe("Hej");
    expect(setPageAtPath(page, "slug", "admin")).toBe(page);
    expect(setPageAtPath(page, "blocks.0.type", "text")).toBe(page);
  });

  it("are published together with the front page", async () => {
    const { setSetting } = await import("@/server/settings");
    const { newPage } = await import("@/lib/marketing-pages");
    await setSetting("content.pagesDraft", [newPage("Om os", [])]);
    expect((await getAllSettings())["content.pages"]).toEqual([]);
    const s = await getAllSettings();
    await setSetting("content.pages", s["content.pagesDraft"]!);
    await setSetting("content.pagesDraft", null);
    expect((await getAllSettings())["content.pages"].map((p) => p.slug)).toEqual(["om-os"]);
  });
});
