// "Skriv det for mig" in the Google module: which SEO checks the AI can fix, what it is asked
// for (a job), and how its answer goes into the site. The writing itself happens on the server
// (src/server/ai.ts, writeSeoFix). Checks that need facts only the customer knows (reviews,
// phone, opening hours, own photos) get no AI button: those must not be made up.
import { siteImages } from "./seo";
import { uid, type Section, type SectionItem, type Site } from "./site";

export type SeoJob =
  | { kind: "meta" }
  | { kind: "top" }
  | { kind: "headings" }
  | { kind: "about" }
  | { kind: "faq" }
  | { kind: "services" }
  | { kind: "alts" };

export type SeoAiResult =
  | { kind: "meta"; title: string; description: string }
  | { kind: "top"; heading: string; body: string }
  | { kind: "headings"; headings: { id: string; heading: string }[] }
  | { kind: "about"; heading: string; body: string }
  | { kind: "faq"; items: { q: string; a: string }[] }
  | { kind: "services"; services: { title: string; intro: string; points: string[]; details: string; faq: { q: string; a: string }[] }[] }
  | { kind: "alts"; alts: { url: string; alt: string }[] };

// The job for a check, if the AI can help with it.
export function jobFor(checkId: string, status: string): SeoJob | null {
  switch (checkId) {
    case "title-length":
    case "description-length":
    case "keyword-title":
    case "keyword-description":
    case "title-name":
    case "town":
      return { kind: "meta" };
    case "keyword-top":
      return { kind: "top" };
    case "keyword-headings":
      return { kind: "headings" };
    case "words":
      return { kind: "about" };
    // Too few times: more text with the keyword; too many is fixed by hand.
    case "keyword-density":
      return status === "bad" ? null : { kind: "about" };
    case "faq":
      return { kind: "faq" };
    case "service-pages":
      return { kind: "services" };
    case "alt-texts":
      return { kind: "alts" };
    default:
      return null;
  }
}

// What the button says, so the customer knows what will change.
export const JOB_LABEL: Record<SeoJob["kind"], string> = {
  meta: "Skriv titel og beskrivelse",
  top: "Skriv toppen med søgeordet",
  headings: "Skriv overskrifterne med søgeordet",
  about: "Skriv mere tekst om jer",
  faq: "Skriv spørgsmål og svar",
  services: "Skriv teksterne til ydelserne",
  alts: "Beskriv billederne",
};

// The services that need more text on their own page (the same limit as the check: 80 words).
export function thinServices(site: Site): SectionItem[] {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  return (site.sections.find((s) => s.type === "services")?.items ?? []).filter((it) => it.title.trim() && words([it.intro, it.details, ...(it.points ?? []), ...(it.faq ?? []).flatMap((q) => [q.title, q.text])].filter(Boolean).join(" ")) < 80);
}

// The pictures that still have no description.
export const undescribedImages = (site: Site) => siteImages(site).filter((u) => !site.imageAlts?.[u]?.trim());

// The sections whose headings the AI may rewrite (not the top, the contact or the reviews).
export const headingSections = (site: Site) => site.sections.filter((s) => ["services", "about", "why", "help", "faq", "gallery", "pricing"].includes(s.type) && s.heading.trim());

// Puts the AI's answer into the site.
export function applySeoAi(site: Site, r: SeoAiResult): Site {
  const sections = (fn: (s: Section) => Section) => ({ ...site, sections: site.sections.map(fn) });
  switch (r.kind) {
    case "meta":
      return { ...site, seo: { ...site.seo, title: r.title, description: r.description } };
    case "top":
      return sections((s) => (s.type === "hero" ? { ...s, heading: r.heading, body: r.body } : s));
    case "headings":
      return sections((s) => ({ ...s, heading: r.headings.find((h) => h.id === s.id)?.heading ?? s.heading }));
    case "about": {
      if (site.sections.some((s) => s.type === "about")) return sections((s) => (s.type === "about" ? { ...s, heading: r.heading, body: r.body } : s));
      // No "Om os" yet: it goes before the contact section, like a section added in the editor.
      const about: Section = { id: uid(), type: "about", heading: r.heading, body: r.body };
      const at = site.sections.findIndex((s) => s.type === "contact");
      const list = [...site.sections];
      list.splice(at < 0 ? list.length : at, 0, about);
      return { ...site, sections: list };
    }
    case "faq": {
      const items = r.items.map((i) => ({ title: i.q, text: i.a }));
      if (site.sections.some((s) => s.type === "faq")) return sections((s) => (s.type === "faq" ? { ...s, items: [...(s.items ?? []).filter((q) => q.title.trim() && q.text.trim()), ...items].slice(0, 8) } : s));
      const faq: Section = { id: uid(), type: "faq", heading: "Spørgsmål og svar", body: "", items };
      const at = site.sections.findIndex((s) => s.type === "contact");
      const list = [...site.sections];
      list.splice(at < 0 ? list.length : at, 0, faq);
      return { ...site, sections: list };
    }
    case "services":
      return sections((s) =>
        s.type === "services"
          ? {
              ...s,
              items: (s.items ?? []).map((it) => {
                const w = r.services.find((x) => x.title === it.title);
                return w ? { ...it, intro: w.intro, points: w.points, details: w.details, faq: w.faq.map((q) => ({ title: q.q, text: q.a })) } : it;
              }),
            }
          : s,
      );
    case "alts":
      return { ...site, imageAlts: { ...(site.imageAlts ?? {}), ...Object.fromEntries(r.alts.filter((a) => a.alt.trim()).map((a) => [a.url, a.alt])) } };
  }
}
