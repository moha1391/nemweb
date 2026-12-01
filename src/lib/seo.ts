// The Google module's SEO check, in the spirit of Yoast, Rank Math and AIOSEO: a score from 0 to
// 100 and a list of checks, each with plain advice and where in the editor to fix it. It reads
// the site document itself (no crawling), so it runs in the editor as the customer types, and
// on the server for the scan history. Things NemWeb already does for every site (https, mobile,
// speed, structured data) are listed as handled, so the customer sees them without worrying.
import { INDUSTRIES, type Site } from "./site";

export type CheckStatus = "good" | "ok" | "bad";
export type SeoCategory = "basis" | "indhold" | "lokal" | "billeder" | "teknisk";

// Where a check is fixed: a panel in the editor (and the Google panel's own tabs), or a portal page.
export type SeoFix =
  | { kind: "google"; tab: "soegeord" | "billeder" }
  | { kind: "panel"; panel: "business" | "services" | "sections" | "gallery" }
  | { kind: "section"; type: "hero" | "about" | "faq" }
  | { kind: "page"; to: "/portal/anmeldelser" }
  // Admin → Forside's editor: one of its panels (a section of the front page, or a block's id).
  | { kind: "admin"; panel: string };

export interface SeoCheck {
  id: string;
  category: SeoCategory;
  status: CheckStatus;
  title: string;
  advice: string;
  // How much the check counts in the score (handled-by-NemWeb checks count a little).
  weight: number;
  fix?: SeoFix | undefined;
}

export interface SeoReport {
  score: number;
  checks: SeoCheck[];
  keyword: string;
  words: number;
}

export const CATEGORY_LABEL: Record<SeoCategory, string> = {
  basis: "Titel, beskrivelse og søgeord",
  indhold: "Indhold",
  lokal: "Lokal synlighed",
  billeder: "Billeder",
  teknisk: "Teknik (klaret af NemWeb)",
};

export interface SeoContext {
  // Reviews shown on the site (from the reviews table in the portal).
  reviews?: number | undefined;
  published?: boolean | undefined;
}

/* ---------- Text helpers ---------- */

const norm = (s: string) => s.toLowerCase().normalize("NFC");
export const words = (s: string) => norm(s).match(/[a-z0-9æøåäöüé]+/g) ?? [];

// The keyword's words, without small filler words ("i", "og", "til" …), which Google ignores too.
const FILLER = new Set(["i", "og", "til", "på", "for", "en", "et", "med", "af", "the", "in"]);
const keyWords = (keyword: string) => words(keyword).filter((w) => w.length > 1 && !FILLER.has(w));

// Danish bends its words ("frisør", "frisøren", "frisører"), so a word counts when a word in the
// text starts with it.
function has(text: string, keyword: string): "all" | "some" | "none" {
  const kw = keyWords(keyword);
  if (!kw.length) return "none";
  const ws = words(text);
  const found = kw.filter((k) => ws.some((w) => w.startsWith(k)));
  return found.length === kw.length ? "all" : found.length ? "some" : "none";
}

const slugWords = (slug: string) => slug.split("-").filter(Boolean).join(" ");

// All the text on the front page and on the services' own pages.
export function siteText(site: Site) {
  const headings: string[] = [];
  const paragraphs: string[] = [];
  const servicePages: { title: string; words: number }[] = [];
  for (const s of site.sections) {
    if (s.heading.trim()) headings.push(s.heading);
    if (s.body.trim()) paragraphs.push(s.body);
    for (const it of s.items ?? []) {
      if (it.title.trim()) headings.push(it.title);
      if (it.text.trim()) paragraphs.push(it.text);
      if (s.type === "services" && it.title.trim()) {
        const own = [it.intro, it.details, ...(it.points ?? []), ...(it.faq ?? []).flatMap((q) => [q.title, q.text])].filter(Boolean).join(" ");
        servicePages.push({ title: it.title, words: words(own).length });
      }
    }
  }
  return { headings, paragraphs, servicePages, all: [...headings, ...paragraphs].join(" ") };
}

// Average words per sentence; long sentences are harder to read, on a phone above all.
export function sentenceLength(text: string): number {
  const sentences = text.split(/[.!?]+(?:\s|$)/).map((s) => words(s).length).filter((n) => n > 0);
  return sentences.length ? sentences.reduce((a, b) => a + b, 0) / sentences.length : 0;
}

/* ---------- Keyword suggestions ---------- */

// What a customer would type into Google: the trade, and the services, with the town.
export function keywordSuggestions(site: Site): string[] {
  const b = site.business;
  const town = b.location.split(",")[0]?.trim() ?? "";
  const trade = (b.trade || INDUSTRIES.find((i) => i.id === b.industry)?.label || "").split("/")[0]!.trim().toLowerCase();
  const services = (site.sections.find((s) => s.type === "services")?.items ?? []).map((i) => i.title.trim().toLowerCase()).filter((t) => t && t.split(" ").length <= 3);
  const base = [trade, ...services].filter(Boolean);
  const out = base.map((t) => (town && !/hele landet/i.test(town) ? `${t} ${town}` : t));
  return [...new Set(out)].slice(0, 5);
}

// A title and description built from the keyword, for the "Foreslå" button.
export function suggestMeta(site: Site, keyword: string): { title: string; description: string } {
  const b = site.business;
  const kw = keyword.trim();
  const cap = kw.charAt(0).toUpperCase() + kw.slice(1);
  // Short titles get the first services after the name, as long as it all fits in 60 characters.
  let title = kw ? `${cap} | ${b.name}` : b.name;
  const services = (site.sections.find((s) => s.type === "services")?.items ?? []).map((i) => i.title.trim()).filter(Boolean);
  for (let n = Math.min(3, services.length); n > 0 && title.length < 30; n--) {
    const list = services.slice(0, n);
    const more = `${title} – ${list.length > 1 ? `${list.slice(0, -1).join(", ")} og ${list.at(-1)!.toLowerCase()}` : list[0]}`;
    if (more.length <= 60) title = more;
  }
  title = title.slice(0, 60);
  const hero = site.sections.find((s) => s.type === "hero");
  const lead = (b.description || hero?.body || "").trim().replace(/\s+/g, " ");
  const contact = b.phone ? ` Ring ${b.phone}.` : "";
  let description = `${kw ? `${cap} hos ${b.name}. ` : ""}${lead}`.trim();
  if (description.length + contact.length <= 155) description += contact;
  if (description.length > 155) description = `${description.slice(0, 152).replace(/\s+\S*$/, "")} …`;
  return { title, description };
}

/* ---------- The check ---------- */

const POINTS: Record<CheckStatus, number> = { good: 1, ok: 0.5, bad: 0 };

// What the check reads, from a customer's site or from one of NemWeb's own pages. Parts that do
// not apply are left out (undefined), and their checks are skipped.
export interface SeoInput {
  name: string;
  title: string;
  description: string;
  keyword: string;
  slug?: string | undefined;
  // The page's top: its big heading and the text under it.
  top: string;
  // The other headings and the texts.
  headings: string[];
  paragraphs: string[];
  servicePages?: { title: string; words: number }[] | undefined;
  faq?: number | undefined;
  town?: string | undefined;
  contact?: { phone: boolean; address: boolean } | undefined;
  hours?: boolean | undefined;
  reviews?: number | undefined;
  googleProfile?: boolean | undefined;
  // The top's photo: whether there is one, and whether it is the business's own.
  heroPhoto?: { own: boolean } | undefined;
  images: { url: string; alt: string }[];
  logo?: boolean | undefined;
  published: boolean;
  // "forsiden" or "siden", in "219 ord på forsiden".
  where: string;
}

export type CheckId =
  | "title-length" | "description-length" | "keyword" | "keyword-title" | "keyword-description" | "keyword-top" | "keyword-headings" | "keyword-density" | "keyword-slug" | "title-name"
  | "words" | "service-pages" | "faq" | "readability" | "town" | "contact" | "hours" | "reviews" | "google-profile" | "own-photos" | "alt-texts" | "logo";

// Where each check is fixed in the customers' editor.
const SITE_FIXES: Partial<Record<CheckId, SeoFix>> = {
  "title-length": { kind: "google", tab: "soegeord" },
  "description-length": { kind: "google", tab: "soegeord" },
  keyword: { kind: "google", tab: "soegeord" },
  "keyword-title": { kind: "google", tab: "soegeord" },
  "keyword-description": { kind: "google", tab: "soegeord" },
  "keyword-slug": { kind: "google", tab: "soegeord" },
  "title-name": { kind: "google", tab: "soegeord" },
  town: { kind: "google", tab: "soegeord" },
  "keyword-top": { kind: "section", type: "hero" },
  "own-photos": { kind: "section", type: "hero" },
  "keyword-headings": { kind: "panel", panel: "sections" },
  "keyword-density": { kind: "panel", panel: "sections" },
  words: { kind: "panel", panel: "sections" },
  readability: { kind: "panel", panel: "sections" },
  "service-pages": { kind: "panel", panel: "services" },
  faq: { kind: "section", type: "faq" },
  contact: { kind: "panel", panel: "business" },
  hours: { kind: "panel", panel: "business" },
  "google-profile": { kind: "panel", panel: "business" },
  logo: { kind: "panel", panel: "business" },
  reviews: { kind: "page", to: "/portal/anmeldelser" },
  "alt-texts": { kind: "google", tab: "billeder" },
};

export function seoReport(site: Site, ctx: SeoContext = {}): SeoReport {
  return runSeo(siteSeoInput(site, ctx), SITE_FIXES);
}

// A customer's site as the check reads it.
export function siteSeoInput(site: Site, ctx: SeoContext = {}): SeoInput {
  const b = site.business;
  const hero = site.sections.find((s) => s.type === "hero");
  const text = siteText(site);
  const town = b.location.split(",")[0]?.trim() ?? "";
  return {
    name: b.name,
    title: site.seo.title,
    description: site.seo.description,
    keyword: site.seo.keyword ?? "",
    slug: site.seo.slug,
    top: `${hero?.heading ?? ""} ${hero?.body ?? ""}`,
    headings: text.headings.slice(1),
    paragraphs: text.paragraphs,
    servicePages: text.servicePages,
    faq: (site.sections.find((s) => s.type === "faq")?.items ?? []).filter((q) => q.title.trim() && q.text.trim()).length,
    town: town && !/hele landet/i.test(town) ? town : undefined,
    contact: { phone: !!b.phone, address: !!(b.address || b.location) },
    hours: b.address ? !!b.hours?.some((d) => !d.closed) : undefined,
    reviews: ctx.reviews ?? 0,
    googleProfile: !!b.googlePlaceId,
    heroPhoto: hero ? { own: !!hero.image && !site.credits?.[hero.image] } : undefined,
    images: siteImages(site).map((url) => ({ url, alt: site.imageAlts?.[url] ?? "" })),
    logo: !!b.logo,
    published: !!ctx.published,
    where: "forsiden",
  };
}

export function runSeo(p: SeoInput, fixes: Partial<Record<CheckId, SeoFix>>): SeoReport {
  const keyword = p.keyword.trim();
  const title = p.title.trim();
  const desc = p.description.trim();
  const all = [p.top, ...p.headings, ...p.paragraphs].join(" ");
  const total = words(all).length;
  const checks: SeoCheck[] = [];
  const add = (c: Omit<SeoCheck, "fix"> & { id: CheckId }) => checks.push({ ...c, fix: fixes[c.id] });

  /* Titel, beskrivelse og søgeord */
  const tl = title.length;
  add({
    id: "title-length", category: "basis", weight: 3,
    status: tl >= 30 && tl <= 60 ? "good" : tl >= 15 && tl <= 70 ? "ok" : "bad",
    title: !tl ? "Siden mangler en titel" : tl > 60 ? `Titlen er for lang (${tl} tegn)` : tl < 30 ? `Titlen er kort (${tl} tegn)` : `Titlen har en god længde (${tl} tegn)`,
    advice: "Titlen er den blå overskrift i Google. Hold den mellem 30 og 60 tegn, så den ikke bliver skåret af.",
  });
  const dl = desc.length;
  add({
    id: "description-length", category: "basis", weight: 3,
    status: dl >= 120 && dl <= 155 ? "good" : dl >= 70 && dl <= 170 ? "ok" : "bad",
    title: !dl ? "Siden mangler en beskrivelse" : dl > 155 ? `Beskrivelsen er for lang (${dl} tegn)` : dl < 120 ? `Beskrivelsen er kort (${dl} tegn)` : `Beskrivelsen har en god længde (${dl} tegn)`,
    advice: "Beskrivelsen er teksten under titlen i Google. 120 til 155 tegn, der fortæller, hvad I tilbyder, og hvorfor man skal klikke.",
  });
  add({
    id: "keyword", category: "basis", weight: 4,
    status: keyword ? "good" : "bad",
    title: keyword ? `Søgeord: "${keyword}"` : "Vælg et søgeord",
    advice: "Søgeordet er det, kunderne skriver i Google, når de leder efter jer, fx \"frisør Horsens\". Alle de andre råd bruger det.",
  });
  if (keyword) {
    const inTitle = has(title, keyword);
    add({
      id: "keyword-title", category: "basis", weight: 4,
      status: inTitle === "all" ? "good" : inTitle === "some" ? "ok" : "bad",
      title: inTitle === "all" ? "Søgeordet står i titlen" : "Søgeordet står ikke i titlen",
      advice: "Google lægger mest vægt på titlen. Sæt søgeordet tidligt i den.",
    });
    const inDesc = has(desc, keyword);
    add({
      id: "keyword-description", category: "basis", weight: 2,
      status: inDesc === "all" ? "good" : inDesc === "some" ? "ok" : "bad",
      title: inDesc === "all" ? "Søgeordet står i beskrivelsen" : "Søgeordet står ikke i beskrivelsen",
      advice: "Google fremhæver søgeordet med fed i beskrivelsen, og det får flere til at klikke.",
    });
    const inTop = has(p.top, keyword);
    add({
      id: "keyword-top", category: "basis", weight: 3,
      status: inTop === "all" ? "good" : inTop === "some" ? "ok" : "bad",
      title: inTop === "all" ? "Søgeordet står øverst på siden" : "Søgeordet står ikke øverst på siden",
      advice: "Skriv søgeordet i overskriften eller teksten i topsektionen. Det fortæller både Google og de besøgende, at de er det rigtige sted.",
    });
    const inHeadings = has(p.headings.join(" "), keyword);
    add({
      id: "keyword-headings", category: "indhold", weight: 2,
      status: inHeadings === "all" ? "good" : inHeadings === "some" ? "ok" : "bad",
      title: inHeadings === "all" ? "Søgeordet står i en mellemoverskrift" : "Søgeordet står ikke i mellemoverskrifterne",
      advice: "Brug søgeordet (eller dele af det) i en af sektionernes overskrifter, fx \"Din frisør i Horsens\".",
    });
    const kw = keyWords(keyword);
    const ws = words(all);
    const hits = ws.filter((w) => w.startsWith(kw[0] ?? "\u0000")).length;
    const density = ws.length ? (hits / ws.length) * 100 : 0;
    add({
      id: "keyword-density", category: "indhold", weight: 2,
      status: density > 4 ? "bad" : hits >= 2 ? "good" : hits === 1 ? "ok" : "bad",
      title: density > 4 ? "Søgeordet står der for mange gange" : hits >= 2 ? `Søgeordet står ${hits} gange i teksten` : hits === 1 ? "Søgeordet står kun én gang i teksten" : "Søgeordet står ikke i teksten",
      advice: density > 4 ? "Skriv naturligt. Gentager man søgeordet for tit, ser Google det som spam." : "Brug søgeordet et par gange i teksterne, der hvor det falder naturligt.",
    });
    if (p.slug !== undefined) {
      const inSlug = has(slugWords(p.slug), keyword);
      add({
        id: "keyword-slug", category: "basis", weight: 1,
        status: inSlug === "none" ? "ok" : "good",
        title: inSlug === "none" ? "Søgeordet står ikke i adressen" : "Søgeordet står i adressen",
        advice: "Et ord fra søgeordet i adressen hjælper lidt. Skift kun adressen, før siden er udgivet, så gamle links ikke går i stykker.",
      });
    }
  }
  add({
    id: "title-name", category: "basis", weight: 1,
    status: has(title, p.name) === "all" ? "good" : "ok",
    title: has(title, p.name) === "all" ? "Firmanavnet står i titlen" : "Firmanavnet står ikke i titlen",
    advice: "Med navnet i titlen kan kunder, der kender jer, nemt finde jer igen, fx \"Dameklip i Horsens | Salon Lyng\".",
  });

  /* Indhold */
  add({
    id: "words", category: "indhold", weight: 3,
    status: total >= 400 ? "good" : total >= 250 ? "ok" : "bad",
    title: `${total} ord på ${p.where}`,
    advice: "Google forstår siden bedre, når der er noget at læse: mindst 400 ord om jeres ydelser, jer selv og området. Tilføj fx Om os eller Spørgsmål og svar.",
  });
  if (p.servicePages?.length) {
    const thin = p.servicePages.filter((x) => x.words < 80);
    add({
      id: "service-pages", category: "indhold", weight: 3,
      status: !thin.length ? "good" : thin.length < p.servicePages.length ? "ok" : "bad",
      title: !thin.length ? "Alle ydelser har deres egen side med tekst" : `${thin.length} af ${p.servicePages.length} ydelser har for lidt tekst på deres egen side`,
      advice: `Hver ydelse har sin egen side, som Google kan vise, når nogen søger på netop den. Skriv mindst 80 ord om den: hvad den indeholder, for hvem, og hvad den koster.${thin.length ? ` Mangler: ${thin.slice(0, 3).map((x) => x.title).join(", ")}.` : ""}`,
    });
  }
  if (p.faq !== undefined)
    add({
      id: "faq", category: "indhold", weight: 2,
      status: p.faq >= 3 ? "good" : p.faq ? "ok" : "bad",
      title: p.faq >= 3 ? `${p.faq} spørgsmål og svar` : p.faq ? `Kun ${p.faq} spørgsmål og svar` : "Ingen spørgsmål og svar",
      advice: "Spørgsmål og svar svarer på det, folk søger på (\"hvad koster …\", \"hvor lang tid tager …\"), og Google kan vise dem direkte i søgeresultatet.",
    });
  const avg = sentenceLength(p.paragraphs.join(". "));
  add({
    id: "readability", category: "indhold", weight: 1,
    status: avg <= 18 ? "good" : avg <= 24 ? "ok" : "bad",
    title: avg <= 18 ? "Teksterne er lette at læse" : `Sætningerne er lange (${Math.round(avg)} ord i gennemsnit)`,
    advice: "Korte sætninger er lettere at læse på en telefon. Sigt efter under 18 ord pr. sætning.",
  });

  /* Lokal synlighed */
  if (p.town) {
    const inTitle = has(title, p.town) === "all";
    const inText = has(all, p.town) === "all";
    add({
      id: "town", category: "lokal", weight: 3,
      status: inTitle ? "good" : inText ? "ok" : "bad",
      title: inTitle ? `${p.town} står i titlen` : inText ? `${p.town} står i teksten, men ikke i titlen` : `${p.town} står ikke på siden`,
      advice: "De fleste søger lokalt (\"elektriker Vejle\"). Nævn byen i titlen og i teksterne, så Google ved, hvor I arbejder.",
    });
  }
  if (p.contact)
    add({
      id: "contact", category: "lokal", weight: 3,
      status: p.contact.phone && p.contact.address ? "good" : p.contact.phone || p.contact.address ? "ok" : "bad",
      title: p.contact.phone && p.contact.address ? "Kontakt og adresse er udfyldt" : "Kontakt eller adresse mangler",
      advice: "Navn, adresse og kontakt skal stå på siden og være de samme som på jeres Google-profil. Det styrker jer i Google Maps.",
    });
  if (p.hours !== undefined)
    add({
      id: "hours", category: "lokal", weight: 1,
      status: p.hours ? "good" : "bad",
      title: p.hours ? "Åbningstiderne er udfyldt" : "Åbningstiderne mangler",
      advice: "Åbningstider bliver vist i Google, og de besøgende leder efter dem.",
    });
  if (p.reviews !== undefined)
    add({
      id: "reviews", category: "lokal", weight: 3,
      status: p.reviews >= 10 ? "good" : p.reviews >= 3 ? "ok" : "bad",
      title: p.reviews ? `${p.reviews} ${p.reviews === 1 ? "anmeldelse" : "anmeldelser"} på siden` : "Ingen anmeldelser på siden",
      advice: "Anmeldelser giver tillid og stjerner i søgeresultatet. Bed jeres tilfredse kunder om en anmeldelse, og læg dem på siden.",
    });
  if (p.googleProfile !== undefined)
    add({
      id: "google-profile", category: "lokal", weight: 2,
      status: p.googleProfile ? "good" : "ok",
      title: p.googleProfile ? "Forbundet med jeres Google-profil" : "Har I en Google Virksomhedsprofil?",
      advice: "En gratis Google Virksomhedsprofil (business.google.com) får jer på Google Maps. Sæt linket til jeres hjemmeside ind i profilen.",
    });

  /* Billeder */
  if (p.heroPhoto)
    add({
      id: "own-photos", category: "billeder", weight: 2,
      status: p.heroPhoto.own ? "good" : "ok",
      title: p.heroPhoto.own ? "Topbilledet er jeres eget" : "Topbilledet er et fotobanksbillede",
      advice: "Egne billeder af jer, jeres arbejde og jeres lokaler giver mere tillid og kan blive vist i Googles billedsøgning.",
    });
  if (p.images.length) {
    const described = p.images.filter((i) => i.alt.trim()).length;
    add({
      id: "alt-texts", category: "billeder", weight: 2,
      status: described === p.images.length ? "good" : described ? "ok" : "bad",
      title: described === p.images.length ? "Alle billeder har en beskrivelse" : `${p.images.length - described} af ${p.images.length} billeder mangler en beskrivelse`,
      advice: `Google kan ikke se billeder, kun læse om dem. Beskriv kort, hvad billedet viser, fx "Frisør klipper dame i salonen i Horsens".`,
    });
  }
  if (p.logo !== undefined)
    add({
      id: "logo", category: "billeder", weight: 1,
      status: p.logo ? "good" : "ok",
      title: p.logo ? "Logoet er sat ind" : "Intet logo",
      advice: "Logoet bliver brugt i Google, når der vises oplysninger om jer.",
    });

  /* Teknik: handled for every site */
  checks.push({
    id: "published", category: "teknisk", weight: 2,
    status: p.published ? "good" : "ok",
    title: p.published ? "Siden er udgivet, og Google kan finde den" : "Siden er ikke udgivet endnu",
    advice: p.published ? "Vi beder Google om at besøge siden, når den bliver udgivet." : "Google kan først finde siden, når den er udgivet.",
  });
  for (const [id, t] of [
    ["https", "Sikker forbindelse (https)"],
    ["mobile", "Tilpasset mobil"],
    ["speed", "Hurtig indlæsning"],
    ["schema", "Strukturerede data til Google"],
  ] as const)
    checks.push({ id, category: "teknisk", weight: 0.5, status: "good", title: t, advice: "Det sørger NemWeb for på alle sider." });

  const sum = checks.reduce((a, c) => a + c.weight, 0);
  const got = checks.reduce((a, c) => a + c.weight * POINTS[c.status], 0);
  return { score: Math.round((got / sum) * 100), checks, keyword, words: total };
}

// The site's pictures (front page and services), each once.
export function siteImages(site: Site): string[] {
  const out: string[] = [];
  const push = (u: string | undefined) => { if (u && !out.includes(u)) out.push(u); };
  for (const s of site.sections) {
    push(s.image);
    for (const u of s.images ?? []) push(u);
    for (const it of s.items ?? []) push(it.image);
  }
  return out;
}

export const scoreTone = (score: number) => (score >= 80 ? "good" : score >= 50 ? "ok" : "bad");
export const scoreLabel = (score: number) => (score >= 80 ? "Godt" : score >= 50 ? "Kan forbedres" : "Trænger til arbejde");
