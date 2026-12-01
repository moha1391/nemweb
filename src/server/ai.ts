// Website copy written by Claude from what the customer told us in the wizard.
// The key stays on the server; without ANTHROPIC_API_KEY the wizard uses the standard copy.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { env } from "./env";

export const aiEnabled = () => !!env("ANTHROPIC_API_KEY")?.trim();
export const AI_MODEL = "claude-opus-5-5";

const item = z.object({ title: z.string(), text: z.string() });
// A service with the texts for its own page.
const service = z.object({ title: z.string(), text: z.string(), intro: z.string(), points: z.array(z.string()), details: z.string(), faq: z.array(item) });
export const SiteTextsSchema = z.object({
  hero: z.object({ heading: z.string(), body: z.string() }),
  // Same titles and order as the services we were given; only the descriptions are written.
  services: z.array(service),
  servicesIntro: z.string(),
  why: z.object({ heading: z.string(), items: z.array(item) }),
  about: z.object({ heading: z.string(), body: z.string() }),
  help: z.object({ heading: z.string(), body: z.string(), items: z.array(item) }),
  faq: z.array(item),
  cta: z.object({ heading: z.string(), body: z.string() }),
  seo: z.object({ title: z.string(), description: z.string() }),
});
export type SiteTexts = z.infer<typeof SiteTextsSchema>;

export interface CopyBrief {
  name: string;
  trade: string;
  location: string;
  description: string;
  difference: string;
  audience: string;
  services: { title: string; text: string }[];
  visit: "address" | "comes-out";
  address: string;
  hours: string;
  cta: "contact" | "booking" | "quote";
  ownerFirstName: string;
}

// Fixed, so it caches across requests. The brief goes in the user message.
const SYSTEM = `Du skriver tekster til hjemmesider for små danske virksomheder. Teksterne skal lyde som virksomheden selv: varme, konkrete og troværdige, skrevet til kunden i du-form, på naturligt dansk uden reklamesprog og uden udråbstegn.

Brug kun det, virksomheden har fortalt i briefen, og det, der almindeligvis gælder for faget. Det er afgørende, fordi teksterne offentliggøres i virksomhedens navn (markedsføringsloven):
- Find ikke på tal, priser, årstal, antal kunder, år i branchen, certificeringer, autorisationer, priser/awards, garantier, svartider eller anmeldelser. Står det ikke i briefen, så skriv det ikke.
- Nævn kun ydelser, der står i briefen.
- Brug byen/området fra briefen, så siden kan findes lokalt, men gentag det ikke i hver sætning.

Længder: overskrifter 3–8 ord. Topsektionens tekst 1–2 sætninger. Ydelsesbeskrivelser 1–2 sætninger hver. Hver ydelse har også sin egen underside: en indledning på 1–2 sætninger, 3–4 korte punkter om, hvad kunden får (2–5 ord hver), en uddybende tekst på 4–6 sætninger om, hvordan det foregår, og 2–3 spørgsmål og svar om netop den ydelse. "Derfor os": præcis 3 punkter med en titel på 2–4 ord og én sætning. "Om os": 3–5 sætninger. "Brug for hjælp": en overskrift formet som et spørgsmål, én sætning og præcis 3 typiske situationer (titel og én sætning). Spørgsmål og svar: 4–5 spørgsmål, som kunder i faget typisk stiller, med korte svar; svar på pris med at det afhænger af opgaven, og at man kan få et tilbud. Afslutning: en kort overskrift og én sætning, der opfordrer til at tage kontakt. SEO-titel højst 60 tegn med fag og by; SEO-beskrivelse højst 155 tegn.`;

function briefText(b: CopyBrief): string {
  const lines = [
    `Virksomhed: ${b.name}`,
    `Fag: ${b.trade}`,
    `By/område: ${b.location}`,
    b.description && `Beskrivelse med deres egne ord: ${b.description}`,
    b.difference && `Det gør dem anderledes: ${b.difference}`,
    b.audience && `Typiske kunder: ${b.audience}`,
    b.visit === "address" ? `Kunderne kommer til dem${b.address ? ` på ${b.address}` : ""}.${b.hours ? ` Åbningstider: ${b.hours}.` : ""}` : "De kommer ud til kunderne.",
    `Det vigtigste, besøgende skal gøre: ${b.cta === "booking" ? "booke en tid" : b.cta === "quote" ? "bede om et tilbud" : "kontakte dem"}`,
    b.ownerFirstName && `Indehaverens fornavn: ${b.ownerFirstName}`,
    "Ydelser (behold titler og rækkefølge, skriv kun beskrivelserne):",
    ...b.services.map((s) => `- ${s.title}${s.text ? `: ${s.text}` : ""}`),
  ];
  return lines.filter(Boolean).join("\n");
}

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ apiKey: env("ANTHROPIC_API_KEY")!.trim(), timeout: 150_000, maxRetries: 1 }));

export async function writeSiteTexts(brief: CopyBrief): Promise<SiteTexts> {
  const response = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    // Copy writing: medium effort is plenty; it keeps the wait in the wizard short.
    output_config: { effort: "medium", format: betaZodOutputFormat(SiteTextsSchema) },
    // If the model declines for policy reasons, Anthropic retries on its recommended fallback.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: `Skriv teksterne til hjemmesiden ud fra denne brief.\n\n${briefText(brief)}` }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI'en ville ikke skrive teksterne.");
  if (response.stop_reason === "max_tokens") throw new Error("Teksterne blev for lange.");
  const out = response.parsed_output;
  if (!out) throw new Error("AI'en svarede ikke i det forventede format.");
  return sanitize(out, brief);
}

// Keeps the result inside the rules even if the model strays: service titles exactly as given,
// three reasons and situations, and short SEO fields.
export function sanitize(t: SiteTexts, brief: CopyBrief): SiteTexts {
  const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  return {
    ...t,
    services: brief.services.map((s, i) => {
      const w = t.services.find((x) => x.title === s.title) ?? t.services[i];
      return { title: s.title, text: w?.text || s.text, intro: w?.intro ?? "", points: (w?.points ?? []).slice(0, 4), details: w?.details ?? "", faq: (w?.faq ?? []).slice(0, 3) };
    }),
    why: { ...t.why, items: t.why.items.slice(0, 3) },
    help: { ...t.help, items: t.help.items.slice(0, 3) },
    faq: t.faq.slice(0, 6),
    seo: { title: clip(t.seo.title, 60), description: clip(t.seo.description, 155) },
  };
}

const SectionTextSchema = z.object({ heading: z.string(), body: z.string() });
export type SectionText = z.infer<typeof SectionTextSchema>;

// "Skriv ny tekst" in the editor: a new heading and text for one section, different from the current.
export async function rewriteSection(brief: CopyBrief, section: { label: string; heading: string; body: string }): Promise<SectionText> {
  const response = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 8000,
    output_config: { effort: "low", format: betaZodOutputFormat(SectionTextSchema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: `Skriv en ny overskrift og tekst til sektionen "${section.label}" på hjemmesiden. Den skal sige det samme som før, men med andre ord, og passe til virksomheden. Hold samme længde som den nuværende tekst (er den tom, så skriv en kort tekst eller lad den være tom, hvis sektionen ikke behøver en).\n\nNuværende overskrift: ${section.heading}\nNuværende tekst: ${section.body || "(ingen)"}\n\n${briefText(brief)}`,
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("AI'en ville ikke skrive teksten.");
  const out = response.parsed_output;
  if (!out?.heading.trim()) throw new Error("AI'en svarede ikke i det forventede format.");
  return { heading: out.heading.trim(), body: out.body.trim() };
}

// For the admin: one tiny request that shows whether the key and the model work.
export async function diagnoseAi(): Promise<{ ok: boolean; message: string }> {
  if (!aiEnabled()) return { ok: false, message: "ANTHROPIC_API_KEY er ikke sat på serveren. Tilføj den i Vercel → Settings → Environment Variables og deploy igen." };
  try {
    const r = await anthropic().messages.create({ model: AI_MODEL, max_tokens: 2000, output_config: { effort: "low" }, messages: [{ role: "user", content: "Svar kun med ordet: klar" }] });
    const text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return { ok: true, message: `AI virker (${AI_MODEL}). Svar: "${text.slice(0, 40)}"` };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, message: "Nøglen afvises. Tjek, at det er en API-nøgle fra console.anthropic.com (ikke en admin-nøgle)." };
    if (e instanceof Anthropic.PermissionDeniedError) return { ok: false, message: "Nøglen har ikke adgang til modellen. Tjek workspace og rettigheder." };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, message: "Grænsen er nået, eller der mangler kredit. Tjek Billing og Limits i Anthropic Console." };
    if (e instanceof Anthropic.BadRequestError) return { ok: false, message: `Anthropic afviste forespørgslen: ${e.message}` };
    if (e instanceof Anthropic.APIError) return { ok: false, message: `Anthropic svarede med fejl ${e.status}: ${e.message}` };
    return { ok: false, message: `Serveren kunne ikke nå Anthropic: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/* ---------- The Google module's "Skriv det for mig" ---------- */

const qa = z.object({ q: z.string(), a: z.string() });
const SEO_SCHEMAS = {
  meta: z.object({ title: z.string(), description: z.string() }),
  top: z.object({ heading: z.string(), body: z.string() }),
  headings: z.object({ headings: z.array(z.object({ id: z.string(), heading: z.string() })) }),
  about: z.object({ heading: z.string(), body: z.string() }),
  faq: z.object({ items: z.array(qa) }),
  services: z.object({ services: z.array(z.object({ title: z.string(), intro: z.string(), points: z.array(z.string()), details: z.string(), faq: z.array(qa) })) }),
  alts: z.object({ alts: z.array(z.object({ index: z.number(), alt: z.string() })) }),
};

export interface SeoBrief {
  brief: CopyBrief;
  keyword: string;
  title: string;
  description: string;
  hero: { heading: string; body: string };
  sections: { id: string; label: string; heading: string }[];
  about: { heading: string; body: string } | null;
  faq: { q: string; a: string }[];
  services: { title: string; text: string; intro: string; details: string }[];
  // Pictures to describe: a public URL, or an uploaded one's bytes.
  images: { url: string; source: { type: "url"; url: string } | { type: "base64"; media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; data: string } }[];
}

const keywordLine = (k: string) => (k ? `Søgeord, som kunderne bruger i Google: "${k}". Brug det naturligt, aldrig tvunget, og højst én gang pr. tekst.` : "Der er intet søgeord valgt: brug fag og by.");

// The instruction for each job; the output format is fixed by its schema.
function seoTask(kind: keyof typeof SEO_SCHEMAS, s: SeoBrief): string {
  switch (kind) {
    case "meta":
      return `Skriv sidens titel og beskrivelse til Googles søgeresultat. Titel: 30–60 tegn, søgeordet tidligt, og virksomhedens navn til sidst efter " | ". Beskrivelse: 120–155 tegn, med søgeordet, hvad de tilbyder, og en opfordring til at tage kontakt.\n\nNuværende titel: ${s.title || "(ingen)"}\nNuværende beskrivelse: ${s.description || "(ingen)"}`;
    case "top":
      return `Skriv overskriften og teksten øverst på forsiden, så søgeordet (eller dets vigtigste ord) står i en af dem. Overskrift 3–8 ord, tekst 1–2 sætninger. Bevar tonen fra den nuværende.\n\nNuværende overskrift: ${s.hero.heading}\nNuværende tekst: ${s.hero.body || "(ingen)"}`;
    case "headings":
      return `Skriv nye overskrifter til sektionerne herunder (3–8 ord hver), så søgeordet eller dets vigtigste ord står naturligt i én eller to af dem. De andre må gerne være som før. Svar med samme id'er.\n\n${s.sections.map((x) => `- id ${x.id} (${x.label}): ${x.heading}`).join("\n")}`;
    case "about":
      return `Skriv sektionen "Om os": en kort overskrift og en tekst på 6–9 sætninger om virksomheden, hvad de laver, for hvem, og hvor. Brug kun det, briefen fortæller, og det der gælder for faget. Ingen tal, årstal eller påstande, briefen ikke nævner.\n\nNuværende: ${s.about ? `${s.about.heading}: ${s.about.body || "(ingen tekst)"}` : "(ingen)"}`;
    case "faq":
      return `Skriv 4–5 nye spørgsmål og svar, som kunder i faget typisk stiller (fx hvordan det foregår, hvor hurtigt, hvad man skal forberede). Svar kort, 1–3 sætninger. Svar på pris med, at det afhænger af opgaven, og at man kan få et tilbud. Gentag ikke spørgsmålene, siden allerede har.\n\nEksisterende spørgsmål:\n${s.faq.map((x) => `- ${x.q}`).join("\n") || "(ingen)"}`;
    case "services":
      return `Skriv teksterne til hver ydelses egen underside: en indledning på 1–2 sætninger, 3–4 korte punkter om, hvad kunden får (2–5 ord hver), en uddybende tekst på 4–6 sætninger om, hvordan det foregår, og 2–3 spørgsmål og svar om netop den ydelse. Behold titlerne præcis som de er.\n\n${s.services.map((x) => `- ${x.title}${x.text ? `: ${x.text}` : ""}`).join("\n")}`;
    case "alts":
      return `Beskriv hvert billede kort til Google og til blinde, der får siden læst op: hvad billedet viser, højst 125 tegn, uden "billede af". Skriv kun det, der faktisk ses. Nævn fag eller by, hvis det passer naturligt, men påstå ikke, at det er virksomhedens egne lokaler eller medarbejdere. Svar med billedets nummer (index, fra 0).`;
  }
}

export async function writeSeoFix<K extends keyof typeof SEO_SCHEMAS>(kind: K, s: SeoBrief): Promise<z.infer<(typeof SEO_SCHEMAS)[K]>> {
  const intro = `${seoTask(kind, s)}\n\n${keywordLine(s.keyword)}\n\n${briefText(s.brief)}`;
  const content: Anthropic.Beta.BetaContentBlockParam[] =
    kind === "alts" ? [...s.images.map((img) => ({ type: "image" as const, source: img.source })), { type: "text", text: intro }] : [{ type: "text", text: intro }];
  const response = await anthropic().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    output_config: { effort: kind === "services" || kind === "alts" ? "medium" : "low", format: betaZodOutputFormat(SEO_SCHEMAS[kind]) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI'en ville ikke skrive teksten.");
  if (response.stop_reason === "max_tokens") throw new Error("Teksten blev for lang.");
  const out = response.parsed_output;
  if (!out) throw new Error("AI'en svarede ikke i det forventede format.");
  return out as z.infer<(typeof SEO_SCHEMAS)[K]>;
}
