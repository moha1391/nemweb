import { useState, type ReactNode } from "react";
import { ArrowRight, BarChart3, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckList, LengthBar, ScoreSummary, SearchPreview } from "@/components/seo-ui";
import { NEMWEB_KEYWORDS, suggestNemwebMeta } from "@/lib/seo-nemweb";
import type { SeoCheck, SeoReport } from "@/lib/seo";
import { jobFor, type SeoAiResult } from "@/lib/seo-ai";
import { AiButton, useSeoAi, type SeoAi } from "./google-panel";
import { Field, Group } from "./fields";

type Seo = { title: string; description: string; keyword?: string | undefined };
type Tab = "analyse" | "soegeord" | "billeder";

/*
 * The Google module in Admin → Forside, for NemWeb's own pages: the same SEO check, keyword,
 * Google preview and picture descriptions as in the customers' editor (src/components/editor/
 * google-panel.tsx), for the front page or the extra page being edited.
 */
// The AI jobs that fit NemWeb's own pages (the front page's two-line heading is written by hand).
const ADMIN_JOBS = new Set(["meta", "faq", "alts"]);

export function NemwebGooglePanel({ report, seo, onSeo, url, lead, images, alts, onAlt, onFix, ai, onAi }: {
  report: SeoReport;
  seo: Seo;
  onSeo: (v: Seo) => void;
  url: string;
  lead: string;
  images: string[];
  alts: Record<string, string>;
  onAlt: (url: string, text: string) => void;
  onFix: (panel: string) => void;
  // "Skriv det for mig": the AI writes, onAi puts it into the page.
  ai?: SeoAi | undefined;
  onAi: (r: SeoAiResult) => void;
}) {
  const [tab, setTab] = useState<Tab>("analyse");
  const keyword = seo.keyword ?? "";
  const { busy, run } = useSeoAi(ai, onAi);
  const fixButton = (c: SeoCheck): ReactNode => {
    const found = ai ? jobFor(c.id, c.status) : null;
    const job = found && ADMIN_JOBS.has(found.kind) ? found : null;
    const manual = c.fix && (c.fix.kind === "google" || c.fix.kind === "admin") ? (
      <Button size="sm" variant="outline" onClick={() => (c.fix!.kind === "google" ? setTab(c.fix!.tab) : c.fix!.kind === "admin" && onFix(c.fix!.panel))}>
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
          {!keyword && (
            <button type="button" onClick={() => setTab("soegeord")} className="flex w-full items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-left">
              <Sparkles className="h-5 w-5 shrink-0 text-primary" />
              <span className="flex-1 text-[14px]"><b>Start med et søgeord.</b> Hvad skriver folk i Google, når de leder efter det, NemWeb tilbyder?</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <CheckList checks={report.checks} fixButton={fixButton} />
          <a href="/admin/google" className="flex items-center gap-3 rounded-2xl border border-border p-4 hover:border-foreground/30">
            <BarChart3 className="h-5 w-5 text-primary" />
            <span className="flex-1 text-[14px]"><b>Statistik og historik</b><br /><span className="text-muted-foreground">Besøgende på nemweb.dk, hvor mange der starter guiden, og kundernes sider.</span></span>
            <ArrowRight className="h-4 w-4" />
          </a>
        </>
      )}
      {tab === "soegeord" && (
        <div className="space-y-6">
          <Group title="Søgeord" hint="Det, folk skriver i Google, når de leder efter det, siden handler om. Vælg ét, og brug det i titel, beskrivelse og tekster.">
            <Input value={keyword} onChange={(e) => onSeo({ ...seo, keyword: e.target.value.slice(0, 60) })} placeholder="Fx hjemmeside til små virksomheder" aria-label="Søgeord" />
            <div className="flex flex-wrap gap-1.5">
              <span className="text-[12px] text-muted-foreground">Forslag:</span>
              {NEMWEB_KEYWORDS.filter((k) => k !== keyword).map((k) => <button key={k} type="button" onClick={() => onSeo({ ...seo, keyword: k })} className="rounded-full border border-border px-2.5 py-0.5 text-[12px] font-semibold hover:border-primary/50 hover:bg-primary/5">{k}</button>)}
            </div>
          </Group>
          <SearchPreview title={seo.title} description={seo.description} url={url} name="NemWeb" keyword={keyword} />
          <Group title="Titel og beskrivelse i Google">
            <Field label="Titel">
              <Input value={seo.title} onChange={(e) => onSeo({ ...seo, title: e.target.value })} />
              <LengthBar n={seo.title.length} min={30} max={60} />
            </Field>
            <Field label="Beskrivelse">
              <Textarea rows={3} value={seo.description} onChange={(e) => onSeo({ ...seo, description: e.target.value })} />
              <LengthBar n={seo.description.length} min={120} max={155} />
            </Field>
            <div className="flex flex-wrap gap-2">
              {ai && <AiButton kind="meta" busy={busy} onRun={run} />}
              <Button size="sm" variant="outline" onClick={() => onSeo({ ...seo, ...suggestNemwebMeta(keyword, lead) })}>
                <Wand2 className="h-4 w-4" /> {ai ? "Hurtigt forslag" : keyword ? "Skriv forslag med søgeordet" : "Skriv et forslag"}
              </Button>
            </div>
          </Group>
        </div>
      )}
      {tab === "billeder" && (
        images.length ? (
          <div className="space-y-3">
            <p className="text-[14px] text-muted-foreground">Google kan ikke se billeder. Skriv kort, hvad hvert billede viser. Beskrivelsen følger billedet på alle NemWebs sider.</p>
            {ai && images.some((u) => !alts[u]?.trim()) && <AiButton kind="alts" busy={busy} onRun={run} />}
            <ul className="space-y-3">
              {images.map((u) => (
                <li key={u} className="flex gap-3 rounded-2xl border border-border p-2.5">
                  <img src={u} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" loading="lazy" />
                  <Input value={alts[u] ?? ""} onChange={(e) => onAlt(u, e.target.value.slice(0, 125))} placeholder="Fx Frisør retter sin hjemmeside på mobilen" aria-label="Beskrivelse af billedet" className="self-center" />
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rounded-2xl bg-secondary p-4 text-[14px] text-muted-foreground">Siden har ingen billeder endnu.</p>
        )
      )}
    </div>
  );
}
