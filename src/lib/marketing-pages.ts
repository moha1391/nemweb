// NemWeb's own extra pages (e.g. /om-os), built from blocks in Admin → Forside's editor.
// Published pages live in the content.pages setting, admin's unpublished changes in content.pagesDraft.
import { z } from "zod";
import { FACT_ICONS } from "@/lib/home-content";

export const BLOCK_TYPES = ["hero", "text", "imageText", "cards", "services", "gallery", "quotes", "faq", "cta"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const BLOCK_INFO: Record<BlockType, { label: string; text: string }> = {
  hero: { label: "Topsektion", text: "Stor overskrift og en kort tekst" },
  text: { label: "Tekst", text: "Overskrift og afsnit" },
  imageText: { label: "Billede og tekst", text: "Et billede ved siden af en tekst" },
  cards: { label: "Kort", text: "Punkter med ikon, titel og tekst" },
  services: { label: "Ydelser", text: "Det, NemWeb tilbyder, med billede og link" },
  gallery: { label: "Galleri", text: "Billeder i et gitter" },
  quotes: { label: "Udtalelser", text: "Citater fra rigtige kunder" },
  faq: { label: "Spørgsmål", text: "Spørgsmål og svar" },
  cta: { label: "Afslutning", text: "Opfordring med knap til at komme i gang" },
};

// Addresses the app already uses, so a page can never hide one of them.
export const RESERVED_SLUGS = ["admin", "portal", "site", "book", "editor", "opret", "priser", "skabeloner", "cookies", "privatliv", "vilkaar", "mine-sider", "media", "api", "_serverfn", "login", "assets", "test"];

const t = (max = 200) => z.string().max(max);
const id = z.string().min(1).max(40);
const icon = z.enum(FACT_ICONS);

export const blockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hero"), id, tag: t(40), title: t(120), highlight: t(120), text: t(400) }),
  z.object({ type: z.literal("text"), id, heading: t(120), body: t(4000) }),
  z.object({ type: z.literal("imageText"), id, heading: t(120), body: t(2000), image: t(300), imageRight: z.boolean() }),
  z.object({ type: z.literal("cards"), id, tag: t(40), heading: t(120), items: z.array(z.object({ icon, title: t(60), text: t(240) })).max(9) }),
  z.object({ type: z.literal("services"), id, tag: t(40), heading: t(120), items: z.array(z.object({ icon, title: t(60), text: t(240), image: t(300), link: t(60) })).max(9) }),
  z.object({ type: z.literal("gallery"), id, heading: t(120), images: z.array(t(300)).max(12) }),
  z.object({ type: z.literal("quotes"), id, heading: t(120), items: z.array(z.object({ quote: t(600), name: t(80), role: t(100), image: t(300) })).max(12) }),
  z.object({ type: z.literal("faq"), id, heading: t(120), items: z.array(z.object({ q: t(150), a: t(800) })).max(12) }),
  z.object({ type: z.literal("cta"), id, title: t(120), highlight: t(120), text: t(200), button: t(30) }),
]);
export type PageBlock = z.infer<typeof blockSchema>;

export const pageSchema = z.object({
  id,
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Adressen må kun have små bogstaver, tal og bindestreg.")
    .min(2)
    .max(40)
    .refine((s) => !RESERVED_SLUGS.includes(s), "Den adresse bruges allerede af NemWeb. Vælg en anden."),
  title: t(60),
  inMenu: z.boolean(),
  seo: z.object({ title: t(70), description: t(170), keyword: t(60).optional() }),
  blocks: z.array(blockSchema).max(30),
});
export type MarketingPage = z.infer<typeof pageSchema>;

export const pagesSchema = z
  .array(pageSchema)
  .max(20)
  .refine((ps) => new Set(ps.map((p) => p.slug)).size === ps.length, "To sider kan ikke have samme adresse.");

const newId = () => Math.random().toString(36).slice(2, 10);

// "Om os" → "om-os"; Danish letters spelled out.
export const pageSlug = (title: string) =>
  title.toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "side";

// A block with empty texts (shown as hints in the editor, left out on the live page).
export function newBlock(type: BlockType): PageBlock {
  const b = { id: newId() };
  switch (type) {
    case "hero":
      return { ...b, type, tag: "", title: "", highlight: "", text: "" };
    case "text":
      return { ...b, type, heading: "", body: "" };
    case "imageText":
      return { ...b, type, heading: "", body: "", image: "", imageRight: false };
    case "cards":
      return { ...b, type, tag: "", heading: "", items: [{ icon: "sparkles", title: "", text: "" }] };
    case "services":
      return { ...b, type, tag: "", heading: "", items: [{ icon: "sparkles", title: "", text: "", image: "", link: "" }] };
    case "gallery":
      return { ...b, type, heading: "", images: [] };
    case "quotes":
      return { ...b, type, heading: "", items: [] };
    case "faq":
      return { ...b, type, heading: "", items: [{ q: "", a: "" }] };
    case "cta":
      return { ...b, type, title: "Klar til at komme i gang?", highlight: "", text: "", button: "Lav min hjemmeside" };
  }
}

// A new page: a top with its name, a text and a closing call to action, ready to fill in.
export function newPage(title: string, taken: string[]): MarketingPage {
  let slug = pageSlug(title);
  if (RESERVED_SLUGS.includes(slug)) slug = `${slug}-side`;
  for (let i = 2; taken.includes(slug); i++) slug = `${pageSlug(title)}-${i}`;
  return {
    id: newId(),
    slug,
    title,
    inMenu: true,
    seo: { title: `${title} – NemWeb`, description: "" },
    blocks: [{ ...newBlock("hero"), title } as PageBlock, newBlock("text"), newBlock("cta")],
  };
}

// "blocks.2.items.0.title" → a copy of the page with that one text changed.
export function setPageAtPath(page: MarketingPage, path: string, value: string): MarketingPage {
  const next = structuredClone(page) as unknown as Record<string, unknown>;
  const keys = path.split(".");
  let at: Record<string, unknown> = next;
  for (const k of keys.slice(0, -1)) {
    const v = at[k];
    if (v == null || typeof v !== "object") return page;
    at = v as Record<string, unknown>;
  }
  const last = keys.at(-1)!;
  if (typeof at[last] !== "string") return page;
  at[last] = value;
  const parsed = pageSchema.safeParse(next);
  return parsed.success ? parsed.data : page;
}

// Links to the pages for NemWeb's menu (the ones marked for it, in order) and footer (all of them).
export const marketingMenu = (pages: MarketingPage[]) => ({
  menu: pages.filter((p) => p.inMenu).map((p) => ({ slug: p.slug, title: p.title })),
  all: pages.map((p) => ({ slug: p.slug, title: p.title })),
});
