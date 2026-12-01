// The NemWeb front page as data, so admin can change texts, order and which sections show.
// The defaults are the page as written; admin's version is stored in the content.home setting.
import { z } from "zod";

export const HOME_SECTIONS = ["steps", "examples", "editor", "services", "facts", "gallery", "testimonials", "pricing", "compare", "faq", "cta"] as const;
export type HomeSectionId = (typeof HOME_SECTIONS)[number];

export const HOME_SECTION_LABELS: Record<HomeSectionId | "hero" | "seo", string> = {
  hero: "Topsektion",
  steps: "Sådan virker det",
  examples: "Eksempler",
  editor: "Ret selv",
  services: "Ydelser",
  gallery: "Galleri",
  facts: "Fakta",
  testimonials: "Udtalelser",
  pricing: "Priser",
  compare: "Sammenligning",
  faq: "Spørgsmål",
  cta: "Afslutning",
  seo: "Google",
};

// Icons the facts can use (see src/components/home-page.tsx).
export const FACT_ICONS = ["palette", "layers", "dices", "image", "shield", "phone", "zap", "clock", "heart", "star", "search", "sparkles"] as const;

const text = (max = 200) => z.string().max(max);
// A heading in two lines: the second in the brand colour.
const heading = z.object({ title: text(120), highlight: text(120) });

export const homeContentSchema = z.object({
  order: z.array(z.enum(HOME_SECTIONS)).max(HOME_SECTIONS.length),
  hidden: z.array(z.enum(HOME_SECTIONS)).max(HOME_SECTIONS.length),
  // Sections shown on a dark band, for rhythm down the page.
  dark: z.array(z.enum(HOME_SECTIONS)).max(HOME_SECTIONS.length),
  // keyword: what people search for to find NemWeb (the Google check in the editor uses it).
  seo: z.object({ title: text(70), description: text(170), keyword: text(60).optional() }),
  // Short descriptions of NemWeb's own pictures for Google (alt text), by image URL; shared by all pages.
  imageAlts: z.record(z.string().max(300), text(125)).optional(),
  hero: heading.extend({
    bullets: z.array(text(100)).max(5),
    formTag: text(60),
    formTitle: text(60),
    formHighlight: text(60),
    formLabel: text(80),
    formButton: text(30),
    formSteps: z.array(text(60)).max(2),
    showPrice: z.boolean(),
  }),
  // Three short steps from idea to a published page.
  steps: heading.extend({ tag: text(40), items: z.array(z.object({ title: text(60), text: text(200) })).max(4) }),
  examples: heading.extend({ tag: text(40), text: text(300) }),
  // How easy the site is to change, with a small moving demo of the editor.
  editor: heading.extend({ tag: text(40), text: text(300), bullets: z.array(text(100)).max(4) }),
  facts: z.object({ tag: text(40), title: text(120), items: z.array(z.object({ icon: z.enum(FACT_ICONS), title: text(60), text: text(240) })).max(9) }),
  // What NemWeb offers, as cards; each can lead to one of NemWeb's own pages (its slug).
  services: heading.extend({
    tag: text(40),
    text: text(300),
    items: z.array(z.object({ icon: z.enum(FACT_ICONS), title: text(60), text: text(240), image: text(300), link: text(60) })).max(9),
  }),
  // Photos (uploaded by admin); the section shows nothing until there is one.
  gallery: heading.extend({ tag: text(40), text: text(300), images: z.array(text(300)).max(12) }),
  // Real quotes from real customers only; the section shows nothing until there is one.
  testimonials: heading.extend({
    tag: text(40),
    items: z.array(z.object({ quote: text(600), name: text(80), role: text(100), image: text(300) })).max(12),
  }),
  pricing: heading.extend({ tag: text(40) }),
  compare: z.object({
    title: text(120),
    ours: z.object({ title: text(40), rows: z.array(z.tuple([text(40), text(60)])).max(8) }),
    theirs: z.object({ title: text(40), rows: z.array(z.tuple([text(40), text(60)])).max(8) }),
    note: text(200),
  }),
  faq: heading.extend({ tag: text(40), text: text(300), items: z.array(z.object({ q: text(150), a: text(800) })).max(12) }),
  cta: heading.extend({ text: text(200), button: text(30) }),
  // NemWeb's own look on its own pages: a font pair (or NemWeb's own) and colours ("" = NemWeb's own).
  brand: z.object({
    font: z.string().max(40),
    primary: z.string().max(9),
    accent: z.string().max(9),
    ink: z.string().max(9),
  }),
  // The menu and footer on all of NemWeb's own pages.
  shell: z.object({
    showTemplates: z.boolean(),
    showPricing: z.boolean(),
    button: text(30),
    about: text(300),
    email: text(120),
    hours: text(60),
    cvr: text(20),
    address: text(160),
  }),
});
export type HomeContent = z.infer<typeof homeContentSchema>;

export const DEFAULT_HOME: HomeContent = {
  order: [...HOME_SECTIONS],
  // Hidden until admin has added real quotes, photos and services.
  hidden: ["testimonials", "gallery", "services"],
  dark: ["editor"],
  seo: {
    title: "NemWeb – en hjemmeside, der ligner jer",
    description: "NemWeb designer en hjemmeside til din virksomhed ud fra jeres personlighed. Én gennemarbejdet side med tekster skrevet til jer. Hosting, SEO og ændringer inkluderet.",
  },
  hero: {
    title: "Din egen hjemmeside",
    highlight: "designet på få minutter",
    bullets: ["Unikt design, der ikke ligner konkurrentens", "Hosting, SSL og SEO er inkluderet", "Ingen opstartspris. Ingen binding."],
    formTag: "Hjemmesider til alle brancher",
    formTitle: "Lad os designe",
    formHighlight: "jeres hjemmeside",
    formLabel: "Hvad hedder virksomheden?",
    formButton: "Prøv gratis",
    formSteps: ["Svar på få spørgsmål (2 min.)", "Se din side, før du beslutter dig"],
    showPrice: true,
  },
  steps: {
    tag: "Sådan virker det",
    title: "Fra idé til hjemmeside",
    highlight: "i tre trin",
    items: [
      { title: "Fortæl om virksomheden", text: "Svar på få spørgsmål om branche, stil og kontakt. Det tager et par minutter." },
      { title: "Se jeres side med det samme", text: "Vi designer siden og skriver teksterne ud fra jeres svar. Gratis og uden kreditkort." },
      { title: "Ret og gå live", text: "Ret tekster, billeder og farver med klik. Når I er klar, kommer siden på nettet." },
    ],
  },
  examples: { tag: "Eksempler", title: "Find din branche.", highlight: "Se hvad din side kan blive.", text: "Hver hjemmeside får sit eget design ud fra virksomhedens personlighed. Vælg din branche, og se eksempler lavet af NemWeb." },
  facts: {
    tag: "Derfor NemWeb",
    title: "Fakta om jeres nye hjemmeside",
    items: [
      { icon: "palette", title: "Unikt design", text: "Layout, skrift og farver sammensættes ud fra jeres personlighed. Ingen fast skabelon." },
      { icon: "layers", title: "Tekster skrevet til jer", text: "Teksterne skrives ud fra jeres svar, så siden lyder som jer. Ingen standardfraser." },
      { icon: "dices", title: "Ret én ting ad gangen", text: "Ny topsektion, skrift eller farver med ét klik. Resten bliver, hvor det er." },
      { icon: "image", title: "Billeder fra start", text: "Gratis fotos fra vores fotobank eller jeres egne billeder. Ikoner til jeres ydelser følger med." },
      { icon: "shield", title: "Ærligt indhold", text: "Vi opdigter aldrig anmeldelser, priser eller tal. Det, der mangler, beder vi jer om." },
      { icon: "phone", title: "Mobilvenlig", text: "Siden ser skarp ud på telefon, tablet og computer." },
    ],
  },
  editor: {
    tag: "Ret selv",
    title: "Ret din side",
    highlight: "med et klik",
    text: "Klik på en tekst og skriv. Skift farver, billeder og design, når du vil. Alt gemmes automatisk, og du kan altid fortryde.",
    bullets: ["Ret tekster direkte på siden", "Nye farver og nyt design med ét klik", "Gemmes automatisk, og du kan fortryde"],
  },
  services: { tag: "Ydelser", title: "Det kan NemWeb", highlight: "hjælpe med", text: "", items: [] },
  gallery: { tag: "Galleri", title: "Udvalgte sider", highlight: "", text: "", images: [] },
  testimonials: { tag: "Udtalelser", title: "Det siger vores kunder", highlight: "", items: [] },
  pricing: { tag: "Priser", title: "Enkle priser.", highlight: "Alt er med." },
  compare: {
    title: "NemWeb sammenlignet med et traditionelt webbureau",
    ours: { title: "NemWeb", rows: [["Opbygning", "Designmotor + dig"], ["Første udkast", "Få minutter"], ["Ændringer", "Selv, når som helst"], ["Hosting & SSL", "Inkluderet"], ["Opstartspris", "0,-"]] },
    theirs: { title: "Traditionelt webbureau", rows: [["Opbygning", "Manuelt arbejde"], ["Første udkast", "2–6 uger"], ["Ændringer", "Timepris"], ["Hosting & SSL", "Ofte tilkøb"], ["Opstartspris", "15.000–40.000,-"]] },
    note: "Bureaupriser er typiske markedspriser for en lille virksomhedsside.",
  },
  faq: {
    tag: "Spørgsmål",
    title: "Har du spørgsmål?",
    highlight: "Vi har svarene.",
    text: "Kan du ikke finde svaret? Skriv til hej@nemweb.dk.",
    items: [
      { q: "Skal jeg kunne kode?", a: "Nej. Du svarer på nogle få spørgsmål om din virksomhed, og så laver vi en færdig hjemmeside med tekster skrevet til jer. Alt kan redigeres med klik." },
      { q: "Kommer min side til at ligne konkurrentens?", a: "Nej. Designet sammensættes ud fra jeres personlighed og sammenlignes med de sider, vi allerede har lavet i jeres branche, så det skiller sig ud." },
      { q: "Hvad koster det?", a: "Der er ingen oprettelsesgebyr. Du betaler et fast månedligt beløb, som dækker hosting, SSL og løbende ændringer." },
      { q: "Kan jeg bruge mit eget domæne?", a: "Ja. På Pro og Business kan du forbinde dit eget domæne eller bruge et gratis NemWeb-subdomæne." },
      { q: "Hvem ejer indholdet?", a: "Det gør du. Tekster og billeder er dine, og du kan altid eksportere dem." },
      { q: "Kan jeg opsige?", a: "Ja, månedlige abonnementer kan opsiges til udgangen af måneden." },
    ],
  },
  cta: { title: "Klar til at komme i gang?", highlight: "Det tager kun få minutter.", text: "Gratis at prøve. Intet kreditkort. Ingen binding.", button: "Lav min hjemmeside" },
  brand: { font: "", primary: "", accent: "", ink: "" },
  shell: {
    showTemplates: true,
    showPricing: true,
    button: "Prøv gratis",
    about: "NemWeb bygger hjemmesider til danske små virksomheder. Hver side får sit eget design ud fra virksomhedens personlighed.",
    email: "hej@nemweb.dk",
    hours: "Hverdage 9–16",
    cvr: "",
    address: "",
  },
};

// A saved version, filled up with defaults for anything added since it was saved.
export function withHomeDefaults(saved: Partial<HomeContent> | null | undefined): HomeContent {
  if (!saved) return DEFAULT_HOME;
  const merged = { ...DEFAULT_HOME, ...saved } as HomeContent;
  for (const k of ["seo", "hero", "steps", "examples", "facts", "testimonials", "pricing", "compare", "faq", "cta", "brand", "shell", "services", "gallery", "editor"] as const) merged[k] = { ...DEFAULT_HOME[k], ...(saved[k] ?? {}) } as never;
  // The first wording of the examples ("Seks elektrikere.") went with only electricians; with a
  // choice of trades it gives way to the new one, unless admin has changed it.
  if (merged.examples.title === "Seks elektrikere." && merged.examples.highlight === "Seks forskellige hjemmesider.")
    merged.examples = { ...merged.examples, title: DEFAULT_HOME.examples.title, highlight: DEFAULT_HOME.examples.highlight, text: DEFAULT_HOME.examples.text };
  // Sections added since the version was saved come in their default place, hidden as by default.
  const added = HOME_SECTIONS.filter((s) => !merged.order.includes(s));
  merged.order = [...merged.order.filter((s) => HOME_SECTIONS.includes(s))];
  for (const s of added) merged.order.splice(Math.min(HOME_SECTIONS.indexOf(s), merged.order.length), 0, s);
  merged.hidden = [...merged.hidden, ...added.filter((s) => DEFAULT_HOME.hidden.includes(s))];
  // New sections that are dark by default come dark.
  if (saved.dark) merged.dark = [...saved.dark, ...added.filter((s) => DEFAULT_HOME.dark.includes(s))];
  return merged;
}

// Messages between Admin → Forside and the front page shown in its preview frame.
export const PREVIEW_READY = "nemweb-home-ready";
export const PREVIEW_DRAFT = "nemweb-home-draft";
export const PREVIEW_SCROLL = "nemweb-home-scroll";
// From the preview: a section was clicked, or a text was edited right on the page.
export const PREVIEW_SELECT = "nemweb-home-select";
export const PREVIEW_EDIT = "nemweb-home-edit";
// To the preview: which section is open, for its outline.
export const PREVIEW_SELECTED = "nemweb-home-selected";
// To the preview: the menu and footer as they are being edited (see MarketingShell).
export const PREVIEW_SHELL = "nemweb-home-shell";

// "facts.items.2.title" → a copy of the content with that one value changed.
export function setAtPath(c: HomeContent, path: string, value: string): HomeContent {
  const next = structuredClone(c) as unknown as Record<string, unknown>;
  const keys = path.split(".");
  let at: Record<string, unknown> = next;
  for (const k of keys.slice(0, -1)) {
    const v = at[k];
    if (v == null || typeof v !== "object") return c;
    at = v as Record<string, unknown>;
  }
  const last = keys.at(-1)!;
  if (typeof at[last] !== "string") return c;
  at[last] = value;
  const parsed = homeContentSchema.safeParse(next);
  return parsed.success ? parsed.data : c;
}
