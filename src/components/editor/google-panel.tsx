import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, BarChart3, Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckList, LengthBar, ScoreSummary, SearchPreview } from "@/components/seo-ui";
import { keywordSuggestions, seoReport, siteImages, suggestMeta, type SeoCheck, type SeoFix } from "@/lib/seo";
import type { Site } from "@/lib/site";
import { applySeoAi, jobFor, JOB_LABEL, undescribedImages, type SeoAiResult, type SeoJob } from "@/lib/seo-ai";
import { Field, Group } from "./fields";
import { SlugStatus, type CheckSlug } from "./settings-panel";

type Update = (fn: (s: Site) => Site) => void;
type Tab = "analyse" | "soegeord" | "billeder";
// "Skriv det for mig": the AI writes the fix on the server (src/functions/portal.ts, portalSeoAi).
export type SeoAi = (kind: SeoJob["kind"]) => Promise<{ ok: true; result: SeoAiResult; left?: number | undefined } | { ok: false; error: string }>;

// Runs one AI job and hands the answer to `apply` (into the site); the editor's Fortryd takes it back.
export function useSeoAi(ai: SeoAi | undefined, apply: (r: SeoAiResult) => void) {
  const [busy, setBusy] = useState<SeoJob["kind"] | null>(null);
  const run = async (kind: SeoJob["kind"]) => {
    if (!ai || busy) return;
    setBusy(kind);
    const res = await ai(kind).catch(() => ({ ok: false as const, error: "Teksten kunne ikke skrives lige nu. Prøv igen om lidt." }));
    setBusy(null);
    if (!res.ok) return void toast.error(res.error);
    apply(res.result);
    toast.success("Skrevet. Læs det igennem, og ret det til. Fortryd tager det tilbage.", res.left === undefined ? undefined : { description: `${res.left} AI-tekster tilbage de næste 30 dage.` });
  };
  return { busy, run };
}

export function AiButton({ kind, busy, onRun }: { kind: SeoJob["kind"]; busy: SeoJob["kind"] | null; onRun: (k: SeoJob["kind"]) => void }) {
  return (
    <Button size="sm" onClick={() => onRun(kind)} disabled={!!busy}>
      {busy === kind ? <><Loader2 className="h-4 w-4 animate-spin" /> Skriver …</> : <><Sparkles className="h-4 w-4" /> {JOB_LABEL[kind]}</>}
    </Button>
  );
}

/*
 * The Google module in the editor: an SEO check that updates as the customer types (score and
 * advice, each with a button to where it is fixed), the keyword with Google's preview, and short
 * descriptions of the pictures. Without the module the customer sees the score and the three
 * most important things, and can still edit title, description and address.
 */
export function GooglePanel({ site, update, checkSlug, reviews, published, locked, onFix, statsHref, ai }: {
  site: Site;
  update: Update;
  checkSlug?: CheckSlug | undefined;
  reviews: number;
  published: boolean;
  locked: boolean;
  onFix: (fix: Exclude<SeoFix, { kind: "google" }>) => void;
  statsHref?: string | undefined;
  ai?: SeoAi | undefined;
}) {
  const [tab, setTab] = useState<Tab>("analyse");
  const report = useMemo(() => seoReport(site, { reviews, published }), [site, reviews, published]);
  const { busy, run } = useSeoAi(ai, (r) => update((s) => applySeoAi(s, r)));
  const fixButton = (c: SeoCheck): ReactNode => {
    const job = ai ? jobFor(c.id, c.status) : null;
    const manual = c.fix ? (
      <Button size="sm" variant="outline" onClick={() => (c.fix!.kind === "google" ? setTab(c.fix!.tab) : onFix(c.fix as Exclude<SeoFix, { kind: "google" }>))}>
        {job ? "Ret selv" : "Ret det nu"} <ArrowRight className="h-4 w-4" />
      </Button>
    ) : null;
    return job || manual ? (
      <div className="flex flex-wrap gap-2">
        {job && <AiButton kind={job.kind} busy={busy} onRun={run} />}
        {manual}
      </div>
    ) : null;
  };

  if (locked)
    return (
      <div className="space-y-6">
        <ScoreSummary score={report.score} checks={report.checks} />
        <CheckList checks={report.checks} limit={3} />
        <KeywordFields site={site} update={update} checkSlug={checkSlug} keyword={report.keyword} />
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex rounded-xl bg-secondary p-1" role="tablist" aria-label="Google">
        {([["analyse", "SEO-tjek"], ["soegeord", "Søgeord"], ["billeder", "Billeder"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex-1 rounded-lg px-2 py-2 text-[13px] font-semibold ${tab === id ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
        ))}
      </div>
      {tab === "analyse" && (
        <>
          <ScoreSummary score={report.score} checks={report.checks} />
          {!report.keyword && (
            <button type="button" onClick={() => setTab("soegeord")} className="flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-left">
              <Sparkles className="h-5 w-5 shrink-0 text-primary" />
              <span className="flex-1 text-[14px]"><b>Start med et søgeord.</b> Hvad skriver kunderne i Google, når de leder efter jer?</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <CheckList checks={report.checks} fixButton={fixButton} />
          {statsHref && (
            <a href={statsHref} className="flex items-center gap-3 rounded-2xl border border-border p-4 hover:border-foreground/30">
              <BarChart3 className="h-5 w-5 text-primary" />
              <span className="flex-1 text-[14px]"><b>Statistik og historik</b><br /><span className="text-muted-foreground">Besøgende, hvor de kommer fra, og hvordan scoren har udviklet sig.</span></span>
              <ArrowRight className="h-4 w-4" />
            </a>
          )}
        </>
      )}
      {tab === "soegeord" && <KeywordFields site={site} update={update} checkSlug={checkSlug} keyword={report.keyword} aiButton={ai && <AiButton kind="meta" busy={busy} onRun={run} />} />}
      {tab === "billeder" && <AltTexts site={site} update={update} aiButton={ai && undescribedImages(site).length > 0 && <AiButton kind="alts" busy={busy} onRun={run} />} />}
    </div>
  );
}

function KeywordFields({ site, update, checkSlug, keyword, aiButton }: { site: Site; update: Update; checkSlug?: CheckSlug | undefined; keyword: string; aiButton?: ReactNode }) {
  const setSeo = (patch: Partial<Site["seo"]>) => update((s) => ({ ...s, seo: { ...s.seo, ...patch } }));
  const ideas = keywordSuggestions(site).filter((k) => k !== keyword);
  return (
    <div className="space-y-6">
      <Group title="Søgeord" hint="Det, kunderne skriver i Google, når de leder efter det, I laver. Vælg ét, og brug det i titel, beskrivelse og tekster.">
        <Input value={site.seo.keyword ?? ""} onChange={(e) => setSeo({ keyword: e.target.value.slice(0, 60) })} placeholder="Fx frisør Horsens" aria-label="Søgeord" />
        {ideas.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <span className="text-[12px] text-muted-foreground">Forslag:</span>
            {ideas.map((k) => <button key={k} type="button" onClick={() => setSeo({ keyword: k })} className="rounded-full border border-border px-2.5 py-0.5 text-[12px] font-semibold hover:border-primary/50 hover:bg-primary/5">{k}</button>)}
          </div>
        )}
      </Group>
      <SearchPreview title={site.seo.title} description={site.seo.description} url={`${site.seo.slug}.nemweb.dk`} name={site.business.name} keyword={keyword} />
      <Group title="Titel og beskrivelse i Google">
        <Field label="Titel">
          <Input value={site.seo.title} onChange={(e) => setSeo({ title: e.target.value })} />
          <LengthBar n={site.seo.title.length} min={30} max={60} />
        </Field>
        <Field label="Beskrivelse">
          <Textarea rows={3} value={site.seo.description} onChange={(e) => setSeo({ description: e.target.value })} />
          <LengthBar n={site.seo.description.length} min={120} max={155} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {aiButton}
          <Button size="sm" variant="outline" onClick={() => setSeo(suggestMeta(site, keyword))}>
            <Wand2 className="h-4 w-4" /> {aiButton ? "Hurtigt forslag" : keyword ? "Skriv forslag med søgeordet" : "Skriv et forslag"}
          </Button>
        </div>
      </Group>
      <Group title="Adresse">
        <div className="flex items-center gap-1 text-sm"><Input value={site.seo.slug} onChange={(e) => setSeo({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} aria-label="Adresse" /><span className="shrink-0 text-muted-foreground">.nemweb.dk</span></div>
        {checkSlug && <SlugStatus slug={site.seo.slug} check={checkSlug} />}
        {site.status === "published" && <p className="text-xs text-muted-foreground">Siden er udgivet: skifter du adresse, virker gamle links ikke længere.</p>}
      </Group>
    </div>
  );
}

// A short description of each picture, which Google reads instead of seeing it.
function AltTexts({ site, update, aiButton }: { site: Site; update: Update; aiButton?: ReactNode }) {
  const images = siteImages(site);
  const set = (url: string, text: string) => update((s) => ({ ...s, imageAlts: { ...(s.imageAlts ?? {}), [url]: text.slice(0, 125) } }));
  if (!images.length) return <p className="rounded-2xl bg-secondary p-4 text-[14px] text-muted-foreground">Siden har ingen billeder endnu.</p>;
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-muted-foreground">Google kan ikke se billeder. Skriv kort, hvad hvert billede viser, gerne med byen eller det, I laver. Det hjælper også blinde, der får siden læst op.</p>
      {aiButton && <div>{aiButton}<p className="mt-1.5 text-[12px] text-muted-foreground">AI'en kigger på billederne og skriver, hvad de viser. Ret til, hvis noget ikke passer.</p></div>}
      <ul className="space-y-3">
        {images.map((u) => (
          <li key={u} className="flex gap-3 rounded-2xl border border-border p-2.5">
            <img src={u} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" loading="lazy" />
            <div className="min-w-0 flex-1 space-y-1">
              <Input value={site.imageAlts?.[u] ?? ""} onChange={(e) => set(u, e.target.value)} placeholder="Fx Frisør klipper dame i salonen" aria-label="Beskrivelse af billedet" />
              {site.credits?.[u] && <p className="text-[11px] text-muted-foreground">Fotobanksbillede. Et eget billede er bedre.</p>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
