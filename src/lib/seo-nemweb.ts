// The Google check for NemWeb's own pages (Admin → Forside): the front page and the extra pages
// read as the same SeoInput as a customer's site, with fixes that open Admin's own panels.
import type { HomeContent } from "./home-content";
import type { MarketingPage, PageBlock } from "./marketing-pages";
import { runSeo, type CheckId, type SeoFix, type SeoReport } from "./seo";

const kw: SeoFix = { kind: "google", tab: "soegeord" };
const GOOGLE: Partial<Record<CheckId, SeoFix>> = {
  "title-length": kw,
  "description-length": kw,
  keyword: kw,
  "keyword-title": kw,
  "keyword-description": kw,
  "title-name": kw,
  "alt-texts": { kind: "google", tab: "billeder" },
  "keyword-headings": { kind: "admin", panel: "sections" },
  "keyword-density": { kind: "admin", panel: "sections" },
  words: { kind: "admin", panel: "sections" },
  readability: { kind: "admin", panel: "sections" },
  contact: { kind: "admin", panel: "company" },
};

const filled = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x?.trim());

// The front page's pictures (the visible sections'), each once.
export function homeImages(c: HomeContent): string[] {
  const shown = (id: (typeof c.order)[number]) => !c.hidden.includes(id);
  const all = [...(shown("gallery") ? c.gallery.images : []), ...(shown("services") ? c.services.items.map((i) => i.image) : []), ...(shown("testimonials") ? c.testimonials.items.map((i) => i.image) : [])];
  return [...new Set(filled(all))];
}

export function pageImages(p: MarketingPage): string[] {
  const all = p.blocks.flatMap((b) => (b.type === "imageText" ? [b.image] : b.type === "gallery" ? b.images : b.type === "services" || b.type === "quotes" ? b.items.map((i) => i.image) : []));
  return [...new Set(filled(all))];
}

export function homeSeo(c: HomeContent, published = true): SeoReport {
  const shown = c.order.filter((id) => !c.hidden.includes(id));
  const headings: string[] = [];
  const paragraphs: string[] = [];
  const put = (h: string[], t: string[] = []) => {
    headings.push(...h);
    paragraphs.push(...t);
  };
  for (const id of shown) {
    if (id === "steps") put([`${c.steps.title} ${c.steps.highlight}`, ...c.steps.items.map((i) => i.title)], [...c.steps.items.map((i) => i.text)]);
    if (id === "examples") put([`${c.examples.title} ${c.examples.highlight}`], [c.examples.text]);
    if (id === "editor") put([`${c.editor.title} ${c.editor.highlight}`], [c.editor.text, ...c.editor.bullets]);
    if (id === "services") put([`${c.services.title} ${c.services.highlight}`, ...c.services.items.map((i) => i.title)], [c.services.text, ...c.services.items.map((i) => i.text)]);
    if (id === "facts") put([c.facts.title, ...c.facts.items.map((i) => i.title)], [...c.facts.items.map((i) => i.text)]);
    if (id === "gallery") put([`${c.gallery.title} ${c.gallery.highlight}`], [c.gallery.text]);
    if (id === "testimonials") put([`${c.testimonials.title} ${c.testimonials.highlight}`], [...c.testimonials.items.map((i) => i.quote)]);
    if (id === "pricing") put([`${c.pricing.title} ${c.pricing.highlight}`]);
    if (id === "compare") put([c.compare.title], [c.compare.note]);
    if (id === "faq") put([`${c.faq.title} ${c.faq.highlight}`, ...c.faq.items.map((i) => i.q)], [c.faq.text, ...c.faq.items.map((i) => i.a)]);
    if (id === "cta") put([`${c.cta.title} ${c.cta.highlight}`], [c.cta.text]);
  }
  return runSeo(
    {
      name: "NemWeb",
      title: c.seo.title,
      description: c.seo.description,
      keyword: c.seo.keyword ?? "",
      top: [c.hero.title, c.hero.highlight, ...c.hero.bullets].join(" "),
      headings: filled(headings),
      paragraphs: filled(paragraphs),
      faq: shown.includes("faq") ? c.faq.items.filter((i) => i.q.trim() && i.a.trim()).length : 0,
      contact: { phone: !!c.shell.email.trim(), address: !!c.shell.address.trim() },
      reviews: shown.includes("testimonials") ? c.testimonials.items.filter((i) => i.quote.trim()).length : 0,
      images: homeImages(c).map((url) => ({ url, alt: c.imageAlts?.[url] ?? "" })),
      published,
      where: "forsiden",
    },
    { ...GOOGLE, "keyword-top": { kind: "admin", panel: "hero" }, faq: { kind: "admin", panel: "faq" }, reviews: { kind: "admin", panel: "testimonials" } },
  );
}

const blockTexts = (b: PageBlock): { headings: string[]; paragraphs: string[] } => {
  switch (b.type) {
    case "hero": return { headings: [], paragraphs: [] };
    case "text": return { headings: [b.heading], paragraphs: [b.body] };
    case "imageText": return { headings: [b.heading], paragraphs: [b.body] };
    case "cards": return { headings: [b.heading, ...b.items.map((i) => i.title)], paragraphs: b.items.map((i) => i.text) };
    case "services": return { headings: [b.heading, ...b.items.map((i) => i.title)], paragraphs: b.items.map((i) => i.text) };
    case "gallery": return { headings: [b.heading], paragraphs: [] };
    case "quotes": return { headings: [b.heading], paragraphs: b.items.map((i) => i.quote) };
    case "faq": return { headings: [b.heading, ...b.items.map((i) => i.q)], paragraphs: b.items.map((i) => i.a) };
    case "cta": return { headings: [`${b.title} ${b.highlight}`], paragraphs: [b.text] };
  }
};

export function pageSeo(p: MarketingPage, home: HomeContent, published = true): SeoReport {
  const hero = p.blocks.find((b): b is Extract<PageBlock, { type: "hero" }> => b.type === "hero");
  const parts = p.blocks.map(blockTexts);
  const faqs = p.blocks.filter((b): b is Extract<PageBlock, { type: "faq" }> => b.type === "faq");
  const quotes = p.blocks.filter((b): b is Extract<PageBlock, { type: "quotes" }> => b.type === "quotes");
  return runSeo(
    {
      name: "NemWeb",
      title: p.seo.title,
      description: p.seo.description,
      keyword: p.seo.keyword ?? "",
      slug: p.slug,
      top: hero ? `${hero.title} ${hero.highlight} ${hero.text}` : p.title,
      headings: filled(parts.flatMap((x) => x.headings)),
      paragraphs: filled(parts.flatMap((x) => x.paragraphs)),
      faq: faqs.length ? faqs.flatMap((b) => b.items).filter((i) => i.q.trim() && i.a.trim()).length : undefined,
      contact: { phone: !!home.shell.email.trim(), address: !!home.shell.address.trim() },
      reviews: quotes.length ? quotes.flatMap((b) => b.items).filter((i) => i.quote.trim()).length : undefined,
      images: pageImages(p).map((url) => ({ url, alt: home.imageAlts?.[url] ?? "" })),
      published,
      where: "siden",
    },
    {
      ...GOOGLE,
      "keyword-slug": { kind: "admin", panel: "menu" },
      "keyword-top": { kind: "admin", panel: hero?.id ?? "sections" },
      faq: { kind: "admin", panel: faqs[0]?.id ?? "add" },
      reviews: { kind: "admin", panel: quotes[0]?.id ?? "add" },
    },
  );
}

// What people search for when they need what NemWeb offers.
export const NEMWEB_KEYWORDS = ["hjemmeside til små virksomheder", "billig hjemmeside", "lav en hjemmeside", "hjemmeside til håndværkere", "hjemmeside med booking"];

// A title and description from the keyword, like the customers' "Skriv forslag".
export function suggestNemwebMeta(keyword: string, lead: string): { title: string; description: string } {
  const kw = keyword.trim();
  const cap = kw.charAt(0).toUpperCase() + kw.slice(1);
  const title = (kw ? `${cap} | NemWeb` : "NemWeb – en hjemmeside, der ligner jer").slice(0, 60);
  let description = `${kw ? `${cap} med NemWeb. ` : ""}${lead.trim().replace(/\s+/g, " ")}`.trim();
  if (description.length > 155) description = `${description.slice(0, 152).replace(/\s+\S*$/, "")} …`;
  return { title, description };
}
