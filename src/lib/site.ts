import elImg from "@/assets/t-el.jpg";
import cleanImg from "@/assets/t-clean.jpg";
import restImg from "@/assets/t-rest.jpg";
import beautyImg from "@/assets/t-beauty.jpg";
import consultImg from "@/assets/t-consult.jpg";
import buildImg from "@/assets/t-build.jpg";

import { normalizeDesign, pickDiverseDesigns, type Candidate, type Design, type DesignInput } from "@/lib/design/dna";
import { NEUTRAL_PERSONA, type Persona } from "@/lib/design/persona";
import { createRng } from "@/lib/design/random";
import { industryCopy } from "@/lib/content";

/* ---------- Structured website data model ---------- */

export type SectionType =
  | "hero"
  | "services"
  | "about"
  | "gallery"
  | "testimonials"
  | "pricing"
  | "cta"
  | "contact"
  // "Derfor os": a few reasons to choose the business, with icons.
  | "why"
  // "Brug for hjælp nu?": common situations and a direct way to get help.
  | "help"
  // Ofte stillede spørgsmål: items are question (title) and answer (text).
  | "faq";

export interface SectionItem {
  title: string;
  text: string;
  // Ydelser shown side by side with a photo (zigzag): each item's own photo.
  image?: string | undefined;
  // Ydelser: the service's own page (/site/<slug>/<service>).
  intro?: string | undefined;
  points?: string[] | undefined;
  details?: string | undefined;
  faq?: SectionItem[] | undefined;
}

export interface Section {
  id: string;
  type: SectionType;
  heading: string;
  body: string;
  image?: string | undefined;
  // Galleri: the customer's own photos, in order.
  images?: string[] | undefined;
  ctaLabel?: string | undefined;
  items?: SectionItem[] | undefined;
}

// A customer review shown in the "Udtalelser" section. In the portal they live in the
// reviews table; drafts in the browser keep them as the section's items.
export interface Review {
  id: string;
  author: string;
  text: string;
  rating: number;
  date?: string | null | undefined;
  source: "manual" | "google";
}

/* ---------- Opening hours ---------- */

// Monday first, as Danes read a week.
export const WEEKDAYS = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];
export interface DayHours {
  closed: boolean;
  open: string;
  close: string;
}
export type OpeningHours = DayHours[];

export const DEFAULT_HOURS: OpeningHours = WEEKDAYS.map((_, i) =>
  i < 5 ? { closed: false, open: "09:00", close: "17:30" } : i === 5 ? { closed: false, open: "10:00", close: "14:00" } : { closed: true, open: "10:00", close: "14:00" },
);

// "Man–fre 09:00–17:30 · Lør 10:00–14:00 · Søn lukket": consecutive days with the same hours are grouped.
export function hoursSummary(h: OpeningHours): { days: string; time: string }[] {
  const short = WEEKDAYS.map((d) => d.slice(0, 3).toLowerCase());
  const key = (d: DayHours) => (d.closed ? "lukket" : `${d.open}–${d.close}`);
  const out: { days: string; time: string }[] = [];
  let start = 0;
  for (let i = 1; i <= 7; i++) {
    if (i === 7 || key(h[i]!) !== key(h[start]!)) {
      const days = i - 1 === start ? short[start]! : `${short[start]}–${short[i - 1]}`;
      out.push({ days: days.charAt(0).toUpperCase() + days.slice(1), time: key(h[start]!) });
      start = i;
    }
  }
  return out;
}

export function reviewsFromItems(s: Section | undefined): Review[] {
  return (s?.items ?? []).map((it, i) => ({ id: `item-${i}`, author: it.title, text: it.text, rating: 5, source: "manual" }));
}

// A site's theme is its design DNA (layout, type, colors, shape, imagery); see src/lib/design/dna.ts.
export type Theme = Design;

export interface PageEntry {
  id: string;
  title: string;
  enabled: boolean;
  // A menu item for one of the customer's own pages (see CustomPage), by its id.
  pageId?: string | undefined;
}

// A page the customer made themselves (e.g. "Menukort"), built from the same sections as the
// front page and shown at /site/<slug>/<page slug>.
export interface CustomPage {
  id: string;
  title: string;
  slug: string;
  sections: Section[];
}

export interface Business {
  name: string;
  industry: IndustryId;
  description: string;
  location: string;
  phone: string;
  email: string;
  website?: string | undefined;
  // For importing Google reviews (Places API).
  googlePlaceId?: string | undefined;
  // Link to the business's own booking system (Planway, Fresha, DinnerBooking …).
  bookingUrl?: string | undefined;
  // The trade chosen in the wizard (see src/lib/trades.ts); `trade` holds its name.
  tradeId?: string | undefined;
  // Set by the server when the site's own booking is on (never stored): buttons go to /book/<slug>.
  onlineBooking?: boolean | undefined;
  // The customer's own logo (uploaded image URL); without it the name is shown.
  logo?: string | undefined;
  // A place customers can visit (shop, salon, restaurant), with opening hours.
  address?: string | undefined;
  hours?: OpeningHours | undefined;
  // "Anden virksomhed": what they actually do, in their own words.
  trade?: string | undefined;
}

// Who took a stock photo (Unsplash requires crediting the photographer and Unsplash).
export interface PhotoCredit {
  name: string;
  url: string;
}

export interface Site {
  id: string;
  templateId: IndustryId;
  business: Business;
  goals: string[];
  audience: string;
  theme: Theme;
  pages: PageEntry[];
  sections: Section[];
  customPages?: CustomPage[] | undefined;
  // keyword: what customers search for (the Google module's SEO check uses it).
  seo: { title: string; description: string; slug: string; keyword?: string | undefined };
  // Short descriptions of the pictures for Google (alt text), by image URL.
  imageAlts?: Record<string, string> | undefined;
  // Credits for stock photos, by image URL; only photos still in use are shown.
  credits?: Record<string, PhotoCredit> | undefined;
  status: "draft" | "published-pending" | "published";
  // 1: every picture slot has its own photo field (see fixPhotoSlots).
  photoSlots?: 1 | undefined;
  createdAt: number;
  updatedAt: number;
}

/* ---------- Industries & templates ---------- */

export type IndustryId =
  | "elektriker"
  | "rengoering"
  | "restaurant"
  | "skoenhed"
  | "konsulent"
  | "byggeri"
  | "vvs"
  | "fitness"
  | "andet";

export const INDUSTRIES: { id: IndustryId; label: string }[] = [
  { id: "elektriker", label: "Elektriker" },
  { id: "vvs", label: "VVS / blikkenslager" },
  { id: "restaurant", label: "Restaurant / café" },
  { id: "rengoering", label: "Rengøringsfirma" },
  { id: "skoenhed", label: "Frisør / skønhedssalon" },
  { id: "fitness", label: "Fitness / træning" },
  { id: "konsulent", label: "Konsulent / rådgiver" },
  { id: "byggeri", label: "Håndværker / byggefirma" },
  { id: "andet", label: "Anden virksomhed" },
];

export interface Template {
  id: IndustryId;
  name: string;
  industry: string;
  style: string;
  image: string;
  theme: LegacyTheme;
  services: SectionItem[];
  tagline: string;
  taglines: string[];
  // Stock photos chosen by the admin for this industry (admin → Skabeloner).
  photos?: { url: string; credit: PhotoCredit }[] | undefined;
}

// The original six-template theme shape; still used as the template gallery's look.
interface LegacyTheme {
  primary: string;
  background: string;
  foreground: string;
  surface: string;
  font: "grotesk" | "serif" | "rounded";
  heroLayout: "split" | "full" | "centered";
  radius: number;
}

export const TEMPLATES: Template[] = [
  {
    id: "elektriker",
    name: "Volt",
    industry: "Elektriker",
    style: "Skarp & tillidsvækkende",
    image: elImg,
    taglines: ["Autoriseret el-arbejde – udført rigtigt første gang", "Strøm, lys og ladestandere uden bøvl", "Din lokale elektriker – også når det haster"],
    tagline: "Autoriseret el-arbejde – udført rigtigt første gang",
    theme: { primary: "#1f4fd1", background: "#ffffff", foreground: "#0f172a", surface: "#f1f5fb", font: "grotesk", heroLayout: "split", radius: 6 },
    services: [
      { title: "El-installationer", text: "Nye installationer i hus, lejlighed og erhverv." },
      { title: "Fejlfinding & døgnvagt", text: "Hurtig hjælp når strømmen svigter – også om natten." },
      { title: "Elbil-ladere", text: "Installation af ladestandere med fuld dokumentation." },
    ],
  },
  {
    id: "rengoering",
    name: "Frisk",
    industry: "Rengøring",
    style: "Lyst & venligt",
    image: cleanImg,
    taglines: ["Et rent hjem uden besvær", "Rengøring du ikke skal tænke på", "Rent hver gang – ellers kommer vi igen"],
    tagline: "Et rent hjem uden besvær",
    theme: { primary: "#2f8f6b", background: "#fbfdfb", foreground: "#173127", surface: "#eaf5ef", font: "rounded", heroLayout: "centered", radius: 20 },
    services: [
      { title: "Privat rengøring", text: "Fast ugentlig eller hver 14. dag." },
      { title: "Erhvervsrengøring", text: "Kontorer, klinikker og butikker." },
      { title: "Flytterengøring", text: "Godkendt af udlejer – ellers kommer vi igen." },
    ],
  },
  {
    id: "restaurant",
    name: "Bord",
    industry: "Restaurant",
    style: "Mørkt & stemningsfuldt",
    image: restImg,
    taglines: ["Årstidens råvarer, serveret med omhu", "Mad lavet fra bunden hver dag", "Et bord til dig – fra frokost til sen aften"],
    tagline: "Årstidens råvarer, serveret med omhu",
    theme: { primary: "#c8a25a", background: "#15120f", foreground: "#f3ebdd", surface: "#221d18", font: "serif", heroLayout: "full", radius: 2 },
    services: [
      { title: "Frokost", text: "Smørrebrød og små retter tirsdag–lørdag." },
      { title: "Aftenmenu", text: "Fire eller seks retter med vinmenu." },
      { title: "Selskaber", text: "Lukkede arrangementer op til 40 gæster." },
    ],
  },
  {
    id: "skoenhed",
    name: "Blush",
    industry: "Skønhedssalon",
    style: "Blødt & elegant",
    image: beautyImg,
    taglines: ["Tid til dig selv", "Personlig behandling i rolige rammer", "Hår, hud og velvære med omtanke"],
    tagline: "Tid til dig selv",
    theme: { primary: "#b5615a", background: "#fdf7f4", foreground: "#3b2522", surface: "#f6e7e1", font: "serif", heroLayout: "split", radius: 28 },
    services: [
      { title: "Klip & farve", text: "Personlig rådgivning og skånsomme produkter." },
      { title: "Bryn & vipper", text: "Farvning, laminering og forming." },
      { title: "Ansigtsbehandling", text: "Rens, peeling og massage." },
    ],
  },
  {
    id: "konsulent",
    name: "Klarhed",
    industry: "Konsulent",
    style: "Minimalistisk & professionelt",
    image: consultImg,
    taglines: ["Strategisk rådgivning for små og mellemstore virksomheder", "Klarere beslutninger, bedre drift", "Sparring der gør en forskel på bundlinjen"],
    tagline: "Strategisk rådgivning for små og mellemstore virksomheder",
    theme: { primary: "#111111", background: "#f7f6f2", foreground: "#111111", surface: "#ecebe5", font: "grotesk", heroLayout: "centered", radius: 0 },
    services: [
      { title: "Strategi", text: "Klare prioriteter og en plan, der kan eksekveres." },
      { title: "Økonomi & drift", text: "Overblik over tal, processer og nøgletal." },
      { title: "Ledelsessparring", text: "Fortrolig sparring for ejere og ledere." },
    ],
  },
  {
    id: "byggeri",
    name: "Tømrer",
    industry: "Byggefirma",
    style: "Robust & jordnært",
    image: buildImg,
    taglines: ["Byggeri med håndværk og overholdte deadlines", "Fra fundament til tag – med én kontakt", "Solidt håndværk til aftalt tid og pris"],
    tagline: "Byggeri med håndværk og overholdte deadlines",
    theme: { primary: "#d4651c", background: "#faf8f4", foreground: "#22201c", surface: "#efe9df", font: "grotesk", heroLayout: "full", radius: 4 },
    services: [
      { title: "Nybyg", text: "Træhuse og tilbygninger fra fundament til tag." },
      { title: "Renovering", text: "Køkken, bad, vinduer og tag." },
      { title: "Totalentreprise", text: "Én kontakt – vi koordinerer alle fag." },
    ],
  },
];

// Admin edits to a template (from settings "templates.overrides").
export interface TemplateOverride {
  enabled: boolean;
  taglines?: string[] | undefined;
  services?: SectionItem[] | undefined;
  photos?: { url: string; credit: PhotoCredit }[] | undefined;
}
export type TemplateOverrides = Record<string, TemplateOverride>;

export function applyOverride(t: Template, o: TemplateOverride | undefined): Template {
  if (!o) return t;
  return { ...t, taglines: o.taglines?.length ? o.taglines : t.taglines, services: o.services?.length ? o.services : t.services, photos: o.photos?.length ? o.photos : t.photos };
}

export const isTemplateEnabled = (id: string, overrides: TemplateOverrides = {}) => overrides[id]?.enabled !== false;

export const templateFor = (industry: IndustryId, overrides: TemplateOverrides = {}): Template => {
  const map: Partial<Record<IndustryId, IndustryId>> = { vvs: "elektriker", fitness: "skoenhed", andet: "konsulent" };
  const t = TEMPLATES.find((x) => x.id === (map[industry] ?? industry)) ?? TEMPLATES[4]!;
  return applyOverride(t, overrides[t.id]);
};

export const GOALS = [
  "Få flere henvendelser",
  "Modtage tilbudsforespørgsler",
  "Online booking",
  "Vise ydelser",
  "Vise portfolio",
  "Sælge produkter",
  "Give praktisk information",
];

export const PAGE_OPTIONS = ["Forside", "Om os", "Ydelser", "Galleri", "Udtalelser", "Priser", "Kontakt", "Blog"];

export function recommendPages(industry: IndustryId, goals: string[]): string[] {
  const p = new Set(["Forside", "Om os", "Ydelser", "Kontakt"]);
  if (goals.includes("Vise portfolio") || ["byggeri", "skoenhed", "restaurant"].includes(industry)) p.add("Galleri");
  if (goals.includes("Få flere henvendelser") || goals.includes("Modtage tilbudsforespørgsler")) p.add("Udtalelser");
  if (goals.includes("Online booking") || goals.includes("Sælge produkter") || industry === "rengoering") p.add("Priser");
  return PAGE_OPTIONS.filter((x) => p.has(x));
}

/* ---------- Generation (template-based, deterministic) ---------- */

export const uid = () => Math.random().toString(36).slice(2, 10);

// Danish letters are spelled out; other accents are dropped from the letter (é → e), not the word.
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "min-side";

// How slugify wrote accented letters before (it dropped them), so old links still work.
const oldSlug = (s: string) =>
  s.toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "min-side";

export interface WizardData {
  business: Business;
  goals: string[];
  // What the business offers, picked in the wizard (becomes the services section).
  specialties?: SectionItem[] | undefined;
  // The customer's own photos: first is the top image, second "Om os", the rest the gallery.
  images?: string[] | undefined;
  // What visitors should do: get in touch, book, or ask for a quote.
  cta?: "contact" | "booking" | "quote" | undefined;
  credits?: Record<string, PhotoCredit> | undefined;
  // A named design picked in the wizard (src/lib/design/presets.ts).
  preset?: string | undefined;
  // In their own words: what sets them apart (used for the AI-written copy).
  difference?: string | undefined;
  // Copy written by AI from the answers above; without it the standard copy is used.
  texts?: SiteCopy | undefined;
  persona: Persona;
  mode: "any" | "light" | "dark";
  primary: string;
  audience: string;
  pages: string[];
}

export const designInput = (d: Pick<WizardData, "business" | "persona" | "mode" | "primary">): DesignInput => ({
  industry: d.business.industry,
  primary: d.primary || undefined,
  persona: d.persona ?? NEUTRAL_PERSONA,
  mode: d.mode ?? "any",
});

// The shape of the AI-written copy (src/server/ai.ts writes it).
export interface SiteCopy {
  hero: { heading: string; body: string };
  services: (SectionItem & { intro: string; points: string[]; details: string; faq: SectionItem[] })[];
  servicesIntro: string;
  why: { heading: string; items: SectionItem[] };
  about: { heading: string; body: string };
  help: { heading: string; body: string; items: SectionItem[] };
  faq: SectionItem[];
  cta: { heading: string; body: string };
  seo: { title: string; description: string };
}

// Puts the AI-written copy into freshly generated sections; photos and layout stay as they are.
function withCopy(sections: Section[], c: SiteCopy): Section[] {
  return sections.map((s): Section => {
    switch (s.type) {
      case "hero":
        return { ...s, heading: c.hero.heading, body: c.hero.body };
      case "services":
        return {
          ...s,
          body: c.servicesIntro || s.body,
          items: s.items?.map((it) => {
            const w = c.services.find((x) => x.title === it.title);
            return w ? { ...it, text: w.text || it.text, intro: w.intro, points: w.points, details: w.details, faq: w.faq } : it;
          }),
        };
      case "why":
        return c.why.items.length ? { ...s, heading: c.why.heading, items: c.why.items.map((x) => ({ ...x })) } : s;
      case "about":
        return { ...s, heading: c.about.heading, body: c.about.body };
      case "help":
        return c.help.items.length ? { ...s, heading: c.help.heading, body: c.help.body, items: c.help.items.map((x) => ({ ...x })) } : s;
      case "faq":
        return c.faq.length ? { ...s, items: c.faq.map((x) => ({ ...x })) } : s;
      case "cta":
        return { ...s, heading: c.cta.heading, body: c.cta.body };
      default:
        return s;
    }
  });
}

export function generateSections(d: WizardData, seed = d.business.name, overrides: TemplateOverrides = {}): Section[] {
  const t = templateFor(d.business.industry, overrides);
  const tagline = createRng(`${seed}|tagline`).pick(t.taglines);
  const b = d.business;
  const loc = b.location || "dit område";
  const wantsQuote = d.cta ? d.cta === "quote" : d.goals.includes("Modtage tilbudsforespørgsler");
  const wantsBooking = d.cta ? d.cta === "booking" : d.goals.includes("Online booking");
  // The customer's own photos win; otherwise the industry's stock photos (if the admin chose some).
  const images = d.images?.length ? d.images : (t.photos ?? []).map((p) => p.url);
  const cta = wantsBooking ? "Book tid" : wantsQuote ? "Få et uforpligtende tilbud" : "Kontakt os";
  const copy = industryCopy(b.industry, b.location);
  // Each picture slot gets its own photo now, so changing one never changes another.
  const pick = (i: number) => (images.length ? images[i % images.length]! : "");
  const s: Section[] = [
    {
      id: uid(),
      type: "hero",
      heading: tagline,
      body: b.description || `Vi hjælper ${d.audience || "kunder"} i ${loc} med kvalitet, ærlige priser og personlig service.`,
      // Empty image = generated graphics in the site's own style; the customer can upload a photo.
      image: images[0] ?? "",
      // The extra photos of the collage and mosaic layouts.
      images: images.slice(1, 4),
      ctaLabel: cta,
    },
    {
      id: uid(),
      type: "services",
      heading: "Det hjælper vi med",
      body: `Udvalgte ydelser fra ${b.name}.`,
      image: pick(2),
      items: (d.specialties?.length ? d.specialties : t.services).map((x, i) => ({ ...x, image: pick(i + 1) })),
    },
    { id: uid(), type: "why", heading: `Derfor vælger kunderne ${b.name}`, body: "", items: copy.why.map((x) => ({ ...x })) },
    {
      id: uid(),
      type: "about",
      heading: `Om ${b.name}`,
      body: `${b.name} er en lokal virksomhed med base i ${loc}. Vi går op i ordentligt arbejde, klar kommunikation og at overholde aftaler. ${d.audience ? `Vores kunder er typisk ${d.audience.toLowerCase()}.` : ""}`.trim(),
      image: images[1] ?? "",
    },
  ];
  if (d.pages.includes("Galleri")) s.push({ id: uid(), type: "gallery", heading: "Udvalgte projekter", body: "Et lille udsnit af vores arbejde.", image: "", images: images.slice(2) });
  if (d.pages.includes("Udtalelser"))
    s.push({
      id: uid(),
      type: "testimonials",
      heading: "Det siger vores kunder",
      body: "",
      // Never invented: reviews must come from real customers (markedsføringsloven).
      items: [],
    });
  s.push({ id: uid(), type: "help", heading: copy.help.heading, body: copy.help.body, ctaLabel: cta, items: copy.help.items.map((x) => ({ ...x })) });
  if (d.pages.includes("Priser"))
    s.push({
      id: uid(),
      type: "pricing",
      heading: "Priser",
      body: "Vejledende priser inkl. moms.",
      items: [
        // Prices are left for the customer to fill in; a made-up price is a promise they never gave.
        { title: "Basis", text: "" },
        { title: "Standard", text: "" },
        { title: "Udvidet", text: "Efter aftale" },
      ],
    });
  s.push({ id: uid(), type: "faq", heading: "Ofte stillede spørgsmål", body: "Finder du ikke svaret, er du altid velkommen til at spørge.", items: copy.faq.map((x) => ({ ...x })) });
  s.push({ id: uid(), type: "cta", heading: wantsBooking ? "Klar til at booke?" : "Skal vi tage en snak?", body: `Ring på ${b.phone || "telefon"} eller skriv til os – vi svarer inden for én hverdag.`, ctaLabel: cta });
  if (d.pages.includes("Kontakt")) s.push({ id: uid(), type: "contact", heading: "Kontakt", body: `${b.name} · ${loc}` });
  return d.texts ? withCopy(s, d.texts) : s;
}

// Three designs that fit the customer and differ from each other and from the
// customer's other sites (same industry first, since that is what people compare).
export function proposeDesigns(d: WizardData, seed: string, count = 3, avoid: Design[] = []): Candidate[] {
  const others = loadSites();
  const same = others.filter((x) => x.business.industry === d.business.industry).map((x) => x.theme);
  return pickDiverseDesigns(designInput(d), { count, seed, existing: same.length ? same : others.map((x) => x.theme), avoid });
}

export function buildSite(d: WizardData, design?: Design, overrides: TemplateOverrides = {}): Site {
  const t = templateFor(d.business.industry, overrides);
  const theme = design ?? proposeDesigns(d, `${d.business.name}|${d.business.industry}`, 1)[0]!.design;
  const now = Date.now();
  return {
    id: uid(),
    templateId: t.id,
    business: d.business,
    goals: d.goals,
    audience: d.audience,
    theme,
    pages: d.pages.map((title) => ({ id: uid(), title, enabled: true })),
    sections: generateSections(d, theme.seed, overrides),
    photoSlots: 1,
    credits: { ...Object.fromEntries((t.photos ?? []).map((p) => [p.url, p.credit])), ...d.credits },
    seo: {
      title: d.texts?.seo.title || `${d.business.name} | ${INDUSTRIES.find((i) => i.id === d.business.industry)?.label ?? ""} i ${d.business.location || "Danmark"}`,
      description: (d.texts?.seo.description || d.business.description || t.tagline).slice(0, 155),
      slug: slugify(d.business.name),
    },
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}

// Alternative wordings for "Skriv ny tekst". Like the standard copy they describe, never claim.
function textVariants(sec: Section, site: Site): { headings: string[]; bodies: string[] } {
  const b = site.business;
  const name = b.name;
  const loc = b.location || "dit område";
  const t = templateFor(b.industry);
  const copy = industryCopy(b.industry, b.location);
  const phone = b.phone ? `Ring på ${b.phone}` : "Ring";
  switch (sec.type) {
    case "hero":
      return {
        headings: t.taglines,
        bodies: [
          ...(b.description ? [b.description] : []),
          `Vi hjælper kunder i ${loc} med kvalitet, ærlige priser og personlig service.`,
          `${name} har base i ${loc}. Ring eller skriv, så hjælper vi dig videre.`,
          `Ordentligt arbejde og personlig service i ${loc} og omegn.`,
        ],
      };
    case "services":
      return { headings: ["Det hjælper vi med", "Vores ydelser", "Sådan kan vi hjælpe", "Det er vi gode til"], bodies: [`Udvalgte ydelser fra ${name}.`, "Finder du ikke det, du leder efter, så spørg endelig.", "Her er det, vi oftest hjælper med."] };
    case "why":
      return { headings: [`Derfor vælger kunderne ${name}`, "Derfor os", `Det får du hos ${name}`], bodies: ["", "Det sætter vores kunder pris på."] };
    case "about":
      return {
        headings: [`Om ${name}`, "Hvem er vi?", `Mød ${name}`],
        bodies: [
          `${name} er en lokal virksomhed med base i ${loc}. Vi går op i ordentligt arbejde, klar kommunikation og at overholde aftaler.`,
          `Hos ${name} får du fat i os direkte. Vi tager os tid til at forstå, hvad du har brug for, og siger det, som det er.`,
          `Vi holder til i ${loc} og kender området. For os handler det om godt arbejde og kunder, der kommer igen.`,
        ],
      };
    case "gallery":
      return { headings: ["Udvalgte projekter", "Fra vores hverdag", "Se vores arbejde"], bodies: ["Et lille udsnit af vores arbejde.", "Billeder fra opgaver og hverdag hos os.", "Få et indtryk af, hvad vi laver."] };
    case "testimonials":
      return { headings: ["Det siger vores kunder", "Kundernes ord", "Anmeldelser"], bodies: [""] };
    case "help":
      return { headings: [copy.help.heading, "Har du brug for hjælp?", "Skal vi hjælpe dig?"], bodies: [copy.help.body, "Ring eller skriv, så finder vi en løsning sammen."] };
    case "pricing":
      return { headings: ["Priser", "Vores priser", "Hvad koster det?"], bodies: ["Vejledende priser inkl. moms.", "Alle priser er inkl. moms. Kontakt os for et præcist tilbud."] };
    case "faq":
      return { headings: ["Ofte stillede spørgsmål", "Spørgsmål og svar", "Godt at vide"], bodies: ["Finder du ikke svaret, er du altid velkommen til at spørge.", "Svar på det, vi oftest bliver spurgt om."] };
    case "cta":
      return { headings: ["Skal vi tage en snak?", "Klar til at komme i gang?", "Lad os høre fra dig"], bodies: [`${phone} eller skriv til os – vi svarer inden for én hverdag.`, "Fortæl kort, hvad du har brug for, så vender vi tilbage."] };
    case "contact":
      return { headings: ["Kontakt", "Kontakt os", "Skriv eller ring"], bodies: [`${name} · ${loc}`, "Vi glæder os til at høre fra dig."] };
  }
}

// The next wording after the current one, so every click gives a different text. Items
// (the customer's own services, questions and reviews) are left as they are.
export function rewriteText(sec: Section, site: Site): { heading: string; body: string } {
  const { headings, bodies } = textVariants(sec, site);
  const next = (list: string[], cur: string) => {
    const options = list.filter(Boolean).length ? list : [cur];
    const i = options.indexOf(cur);
    return options[(i + 1) % options.length]!;
  };
  return { heading: next(headings, sec.heading), body: bodies.every((x) => !x) ? sec.body : next(bodies, sec.body) };
}

/*
 * Sites made before every picture slot had its own field borrowed photos from each other when
 * shown, so one upload could change several places. This writes down, once, what such a site
 * showed, so it keeps its look and each slot can then be changed on its own.
 */
export function fixPhotoSlots(site: Site): Site {
  if (site.photoSlots) return site;
  const of = (type: SectionType) => site.sections.filter((x) => x.type === type);
  const gallery = of("gallery").flatMap((x) => (x.images?.length ? x.images : x.image ? [x.image] : []));
  const heroOwn = of("hero")[0]?.image ?? "";
  const pool = [...new Set([...gallery, ...of("about").map((x) => x.image), heroOwn].filter((x): x is string => !!x))];
  const heroImg = heroOwn || pool[0] || "";
  const sections = site.sections.map((x): Section => {
    if (x.type === "hero") return { ...x, image: heroImg, images: x.images ?? pool.filter((p) => p !== heroImg).slice(0, 3) };
    if (x.type === "about") return { ...x, image: x.image || pool.find((p) => p !== heroImg) || "" };
    if (x.type === "services")
      return { ...x, image: x.image ?? pool[0] ?? "", items: x.items?.map((it, i) => ({ ...it, image: it.image ?? (pool.length ? pool[i % pool.length] : "") })) };
    return x;
  });
  return { ...site, sections, photoSlots: 1 };
}

/* ---------- The customer's own pages ---------- */

export const findCustomPage = (site: Site, slug: string): CustomPage | undefined => site.customPages?.find((p) => p.slug === slug);

/*
 * A new page of the customer's own: a top with its name and a text to fill in, in the site's
 * own look, and the contact section from the front page so it ends the same way. Its address
 * may not be taken by another page or a service.
 */
export function newCustomPage(site: Site, title: string): CustomPage {
  const name = title.trim() || "Ny side";
  const taken = new Set([...(site.customPages ?? []).map((p) => p.slug), ...(site.sections.find((x) => x.type === "services")?.items ?? []).map((it) => serviceSlug(it.title))]);
  const base = slugify(name) || "side";
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  const hero = site.sections.find((x) => x.type === "hero");
  const contact = site.sections.find((x) => x.type === "contact");
  const sections: Section[] = [
    { id: uid(), type: "hero", heading: name, body: "", image: hero?.image ?? "", images: [], ctaLabel: hero?.ctaLabel ?? "Kontakt os" },
    { id: uid(), type: "about", heading: name, body: "", image: "" },
  ];
  if (contact) sections.push({ ...structuredClone(contact), id: uid() });
  return { id: uid(), title: name, slug, sections };
}

/* ---------- Service pages ---------- */

export const serviceSlug = (title: string) => slugify(title);

export function findService(site: Site, slug: string): SectionItem | undefined {
  const items = site.sections.find((s) => s.type === "services")?.items ?? [];
  return items.find((it) => serviceSlug(it.title) === slug) ?? items.find((it) => oldSlug(it.title) === slug);
}

/*
 * A service's own page, built from the same sections as the front page so it has the same
 * look: top with the service, what you get, more about it, other services, questions,
 * a closing call to action and contact. Never stored; made when shown.
 */
export function servicePageSections(site: Site, item: SectionItem): Section[] {
  const of = (t: SectionType) => site.sections.find((s) => s.type === t);
  const b = site.business;
  const hero = of("hero");
  const about = of("about");
  const services = of("services");
  const others = (services?.items ?? []).filter((it) => it.title !== item.title);
  const faq = item.faq?.length ? item.faq : (of("faq")?.items ?? []);
  const out: Section[] = [
    { id: `svc-hero`, type: "hero", heading: item.title, body: item.intro || item.text, image: item.image || hero?.image || "", images: hero?.images ?? [], ctaLabel: hero?.ctaLabel ?? "Kontakt os" },
  ];
  const points = (item.points ?? []).map((p) => p.trim()).filter(Boolean);
  if (points.length) out.push({ id: "svc-points", type: "why", heading: "Det får du", body: "", items: points.map((p) => ({ title: p, text: "" })) });
  out.push({ id: "svc-details", type: "about", heading: `Om ${item.title.toLowerCase()}`, body: item.details || `${item.text} Hos ${b.name} tager vi udgangspunkt i det, du har brug for. Kontakt os, så hører du mere.`, image: about?.image || "" });
  if (others.length) out.push({ id: "svc-others", type: "services", heading: "Andre ydelser", body: `Det hjælper ${b.name} også med.`, image: services?.image ?? "", items: others.map((x) => ({ ...x })) });
  if (faq.length) out.push({ id: "svc-faq", type: "faq", heading: `Spørgsmål om ${item.title.toLowerCase()}`, body: "Finder du ikke svaret, er du altid velkommen til at spørge.", items: faq.map((x) => ({ ...x })) });
  const cta = of("cta");
  if (cta) out.push({ ...cta, id: "svc-cta" });
  const contact = of("contact");
  if (contact) out.push({ ...contact, id: "svc-contact" });
  return out;
}

// Content the customer still has to supply before the site should go live.
// `reviews`: how many reviews the portal has for the site (drafts keep them as items).
// `accountEmail`: the portal falls back to the login e-mail for contact messages.
export function missingContent(site: Site, opts: { reviews?: number | undefined; accountEmail?: boolean } = {}): string[] {
  const out: string[] = [];
  for (const s of site.sections) {
    const reviews = opts.reviews ?? s.items?.length ?? 0;
    if (s.type === "testimonials" && !reviews) out.push("Anmeldelser: tilføj rigtige anmeldelser, ellers skjules sektionen.");
    if (s.type === "pricing" && s.items?.some((i) => !i.text.trim())) out.push("Priser: udfyld priserne, ellers vises \"Pris efter aftale\".");
    if (s.type === "gallery" && !(s.images?.length || s.image)) out.push("Galleri: tilføj billeder, ellers skjules sektionen.");
    if (s.type === "hero" && !s.image) out.push("Topsektion: et foto af jer eller jeres arbejde gør siden mere personlig.");
  }
  if (!site.business.email && !opts.accountEmail) out.push("Kontakt: tilføj en e-mail under Indstillinger, så beskeder fra kontaktformularen kan nå jer.");
  return out;
}

/* ---------- Local persistence (prototype; swap for Cloud later) ---------- */

const KEY = "nemweb.sites.v1";
export const WIZARD_KEY = "nemweb.wizard.v1";

// Drafts saved under the old brand name are moved over once.
const LEGACY_KEYS = { sites: "websmed.sites.v1", wizard: "websmed.wizard.v1" };
function migrateLegacyKeys() {
  for (const [old, next] of [[LEGACY_KEYS.sites, KEY], [LEGACY_KEYS.wizard, WIZARD_KEY]] as const) {
    const v = localStorage.getItem(old);
    if (v !== null && localStorage.getItem(next) === null) localStorage.setItem(next, v);
    localStorage.removeItem(old);
  }
}

export function loadSites(): Site[] {
  if (typeof window === "undefined") return [];
  try {
    migrateLegacyKeys();
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as Site[];
    // Drafts saved before design DNA get the missing genes filled in.
    return raw.map((s) => ({ ...s, theme: normalizeDesign(s.theme, s.id) }));
  } catch {
    return [];
  }
}
export function loadSite(id: string) {
  return loadSites().find((s) => s.id === id);
}
export function saveSite(site: Site) {
  const all = loadSites().filter((s) => s.id !== site.id);
  localStorage.setItem(KEY, JSON.stringify([site, ...all]));
}
// After the drafts have been saved to the customer's account.
export function clearDrafts() {
  localStorage.removeItem(KEY);
}
export function deleteSite(id: string) {
  localStorage.setItem(KEY, JSON.stringify(loadSites().filter((s) => s.id !== id)));
}

/* ---------- Demo assistant: supported natural-language edits ---------- */

export function applyInstruction(site: Site, text: string): { site: Site; applied: string[] } {
  const q = text.toLowerCase();
  const applied: string[] = [];
  let next: Site = structuredClone(site);
  if (/mørk|dark/.test(q)) {
    next.theme = { ...next.theme, background: "#121417", foreground: "#eef0f2", surface: "#1d2126" };
    applied.push("Skiftede til et mørkt farvetema");
  }
  if (/lys|light/.test(q)) {
    next.theme = { ...next.theme, background: "#ffffff", foreground: "#14171a", surface: "#f2f4f6" };
    applied.push("Skiftede til et lyst farvetema");
  }
  if (/moderne|modern/.test(q)) {
    next.theme = { ...next.theme, font: "spacegrotesk_plex", radius: 14, heroLayout: "split" };
    applied.push("Gjorde designet mere moderne (skrift, hjørner, layout)");
  }
  if (/klassisk|elegant/.test(q)) {
    next.theme = { ...next.theme, font: "fraunces_inter" };
    applied.push("Skiftede til en elegant serif-skrift");
  }
  const colors: Record<string, string> = { blå: "#1f4fd1", grøn: "#2f8f6b", rød: "#c2372f", orange: "#d4651c", sort: "#111111", lilla: "#6d3fc4", guld: "#c8a25a" };
  for (const [k, v] of Object.entries(colors))
    if (q.includes(k)) {
      next.theme.primary = v;
      applied.push(`Ændrede hovedfarven til ${k}`);
      break;
    }
  const emph = q.match(/fremhæv(?:e)?\s+(?:vores\s+)?(.+?)(?:[.,]|$)/);
  if (emph) {
    const topic = (emph[1] ?? "").trim();
    const hero = next.sections.find((s) => s.type === "hero");
    if (hero) hero.body = `${topic.charAt(0).toUpperCase() + topic.slice(1)} – vi står klar, når du har brug for os. ${hero.body}`;
    const svc = next.sections.find((s) => s.type === "services");
    if (svc?.items) svc.items = [{ title: topic.charAt(0).toUpperCase() + topic.slice(1), text: "Vores vigtigste ydelse – kontakt os i dag." }, ...svc.items];
    applied.push(`Fremhævede "${topic}" i toppen og under ydelser`);
  }
  if (/kortere|kort/.test(q)) {
    next.sections = next.sections.map((s) => ({ ...s, body: (s.body.split(". ")[0] ?? "").replace(/\.?$/, ".") }));
    applied.push("Forkortede teksterne");
  }
  if (!applied.length) next = site;
  return { site: next, applied };
}

// A way to answer someone: an e-mail address or a phone number with at least eight digits.
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
export const isPhone = (v: string) => /^\+?[\d\s()-]+$/.test(v.trim()) && v.replace(/\D/g, "").length >= 8 && v.replace(/\D/g, "").length <= 15;
export const isReachable = (v: string) => isEmail(v) || isPhone(v);

// Only plain web links may become hrefs on a site (no javascript:, data: …).
export function safeUrl(u: string | undefined | null): string | undefined {
  if (!u) return undefined;
  try {
    const url = new URL(u.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

// Every image URL a site actually shows (for crediting stock photos).
export function imagesInUse(site: Site): Set<string> {
  const out = new Set<string>();
  for (const s of site.sections) {
    if (s.image) out.add(s.image);
    for (const i of s.images ?? []) out.add(i);
    for (const it of s.items ?? []) if (it.image) out.add(it.image);
  }
  return out;
}
