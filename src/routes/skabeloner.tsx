import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { MarketingShell } from "@/components/marketing-shell";
import { SiteRenderer } from "@/components/site-renderer";
import { DesignDialog } from "@/components/design-dialog";
import { ScaledPreview } from "@/components/scaled-preview";
import { TEMPLATES, WIZARD_KEY, buildSite, designInput, recommendPages, type Template, type WizardData } from "@/lib/site";
import { getPublicConfig } from "@/functions/public";
import { applyOverride, isTemplateEnabled } from "@/lib/site";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { PRESETS, PRESET_FILTERS, presetDesign, type PresetTag } from "@/lib/design/presets";
import { DEMO_BUSINESS, TRY_COLORS, withShowcasePhotos } from "@/lib/showcase";
import { INDUSTRY_PROFILES, scoreFit } from "@/lib/design/dna";
import { Monitor, Smartphone, Sparkles, Star } from "lucide-react";

export const Route = createFileRoute("/skabeloner")({
  head: () => ({
    meta: [
      { title: "Designs til små virksomheder – NemWeb" },
      { name: "description", content: "Se 13 hjemmesidedesigns til elektrikere, rengøring, restauranter, saloner, konsulenter og byggefirmaer." },
      { property: "og:title", content: "Designs – NemWeb" },
      { property: "og:description", content: "13 designs, der tilpasses hver virksomhed." },
    ],
  }),
  loader: () => getPublicConfig(),
  component: Templates,
});

const demoData = (t: Template): WizardData => ({
  business: { name: DEMO_BUSINESS[t.id].name, industry: t.id, description: "", location: DEMO_BUSINESS[t.id].location, phone: "12 34 56 78", email: "hej@eksempel.dk" },
  goals: ["Modtage tilbudsforespørgsler"],
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: [...recommendPages(t.id, ["Modtage tilbudsforespørgsler"]), "Galleri"],
});

// How many columns the grid has at each width, per view (for the last card that fills the row).
const COLS = { desktop: { sm: 2, lg: 3 }, mobile: { sm: 3, lg: 4 } } as const;
const SPAN: Record<number, string> = { 1: "col-span-1", 2: "col-span-2", 3: "col-span-3", 4: "col-span-4" };
const SM_SPAN: Record<number, string> = { 1: "sm:col-span-1", 2: "sm:col-span-2", 3: "sm:col-span-3", 4: "sm:col-span-4" };
const LG_SPAN: Record<number, string> = { 1: "lg:col-span-1", 2: "lg:col-span-2", 3: "lg:col-span-3", 4: "lg:col-span-4" };

function Templates() {
  const { templateOverrides, showcasePhotos } = Route.useLoaderData();
  const overrides = useMemo(() => withShowcasePhotos(templateOverrides, showcasePhotos), [templateOverrides, showcasePhotos]);
  const industries = TEMPLATES.filter((t) => isTemplateEnabled(t.id, overrides)).map((t) => applyOverride(t, overrides[t.id]));
  const [industry, setIndustry] = useState(industries[0]?.id ?? "skoenhed");
  const [filter, setFilter] = useState<PresetTag | "alle">("alle");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  // A colour pair to try, per design (none: the design's own colours).
  const [colors, setColors] = useState<Record<string, number>>({});
  const [full, setFull] = useState<string | null>(null);
  const nav = useNavigate();
  const t = industries.find((x) => x.id === industry) ?? industries[0]!;
  // Fixed seeds keep server and browser renders identical.
  const base = useMemo(() => {
    const data = demoData(t);
    return Object.fromEntries(PRESETS.map((p) => [p.id, buildSite(data, presetDesign(p, designInput(data), `skabelon-${t.id}`).design, overrides)]));
  }, [t, overrides]);
  const siteOf = (id: string) => {
    const s = base[id]!;
    const c = colors[id];
    return c === undefined ? s : { ...s, theme: { ...s.theme, primary: TRY_COLORS[c]![0], accent2: TRY_COLORS[c]![1] } };
  };
  // The three designs that fit the industry best, as the design engine scores them.
  const recommended = useMemo(() => {
    const persona = INDUSTRY_PROFILES[t.id]?.persona;
    if (!persona) return new Set<string>();
    return new Set(PRESETS.map((p) => ({ id: p.id, fit: scoreFit(base[p.id]!.theme, persona) })).sort((a, b) => b.fit - a.fit).slice(0, 3).map((x) => x.id));
  }, [t, base]);
  // The recommended ones first.
  const shown = PRESETS.filter((p) => filter === "alle" || p.tags.includes(filter)).sort((a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id)));
  const use = (presetId: string) => {
    let prev: { data?: Partial<WizardData> } = {};
    try {
      prev = JSON.parse(localStorage.getItem(WIZARD_KEY) || "{}");
    } catch {}
    const c = colors[presetId];
    // A colour tried here comes along into the guide.
    localStorage.setItem(WIZARD_KEY, JSON.stringify({ ...prev, step: 0, data: { ...(prev.data ?? {}), preset: presetId, ...(c !== undefined ? { primary: TRY_COLORS[c]![0] } : {}), business: { ...(prev.data?.business ?? {}), industry: t.id } } }));
    nav({ to: "/opret" });
  };
  const chip = (on: boolean) => `shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold transition ${on ? "bg-foreground text-background" : "bg-card text-muted-foreground hover:text-foreground"}`;
  const cols = COLS[device];
  // The last card fills what is left of the last row (or a whole row).
  const left = (n: number) => (n - (shown.length % n)) % n || n;
  const mobile = device === "mobile";

  return (
    <MarketingShell>
      <section className="pb-10 pt-16 text-center md:pt-20">
        <div className="container-page">
          <span className="tag">Designs</span>
          <h1 className="display-xl mx-auto mt-4 max-w-4xl">
            {PRESETS.length} designs
            <br />
            <span className="text-leaf">tilpasset jeres virksomhed</span>
          </h1>
          <p className="lede mx-auto mt-6 max-w-2xl">Vælg en branche og se designsene med dens tekster og billeder. I guiden ser du dem med jeres egen virksomhed, og hvert design tilpasses jeres farver, så ingen sider bliver ens.</p>
        </div>
      </section>
      <section className="container-page">
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Branche">
          {industries.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={x.id === t.id} onClick={() => setIndustry(x.id)} className={chip(x.id === t.id)}>{x.industry}</button>
          ))}
        </div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filtrér designs">
            {PRESET_FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium ${filter === f.id ? "border-primary bg-primary/10" : "border-border text-muted-foreground hover:text-foreground"}`}>{f.label}</button>
            ))}
          </div>
          <div className="flex rounded-full border border-border bg-card p-1" role="radiogroup" aria-label="Vis som">
            {([["desktop", Monitor, "Computer"], ["mobile", Smartphone, "Mobil"]] as const).map(([k, Icon, l]) => (
              <button key={k} type="button" role="radio" aria-checked={device === k} onClick={() => setDevice(k)} className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${device === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon className="h-4 w-4" /> {l}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-4 hidden text-[13px] text-muted-foreground md:block">Hold musen over et design for at se hele siden. Prøv det i andre farver med prikkerne.</p>
        <div className={`grid gap-6 rounded-[32px] bg-secondary p-4 md:p-8 ${mobile ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
          {shown.map((p) => {
            const site = siteOf(p.id);
            const own = base[p.id]!.theme;
            return (
              <div key={p.id} className="group flex flex-col overflow-hidden rounded-[26px] border border-border bg-card shadow-card">
                {/* The click target lies over the preview: a site has buttons of its own, and buttons must not nest. */}
                <div className={`relative ${mobile ? "mx-auto mt-4 w-[78%] overflow-hidden rounded-[22px] border-4 border-foreground/85" : ""}`}>
                  <ScaledPreview width={mobile ? 390 : 1280} height={mobile ? 760 : 860} scroll>
                    <SiteRenderer site={site} compact={mobile} />
                  </ScaledPreview>
                  <button type="button" onClick={() => setFull(p.id)} aria-label={`Se ${p.name} i fuld størrelse`} className="absolute inset-0" />
                  {recommended.has(p.id) && (
                    <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background shadow-card"><Star className="h-3 w-3 fill-current" /> Anbefalet til branchen</span>
                  )}
                </div>
                <div className={`flex flex-1 flex-col gap-3 p-5 ${mobile ? "" : "sm:flex-row sm:items-center sm:justify-between"}`}>
                  <div className="min-w-0">
                    <h3 className="font-display text-xl">{p.name}</h3>
                    <p className="text-[14px] text-muted-foreground">{p.text}</p>
                    <div className="mt-2.5 flex items-center gap-1.5" role="radiogroup" aria-label={`Farver til ${p.name}`}>
                      {[undefined, 0, 1, 2].map((c) => {
                        const on = colors[p.id] === c;
                        const [a, b] = c === undefined ? [own.primary, own.accent2] : TRY_COLORS[c]!;
                        return (
                          <button key={c ?? "own"} type="button" role="radio" aria-checked={on} onClick={() => setColors((x) => ({ ...x, [p.id]: c as number }))} aria-label={c === undefined ? "Designets egne farver" : `Prøv farverne ${a} og ${b}`} title={c === undefined ? "Designets egne farver" : "Prøv disse farver"} className={`h-6 w-6 rounded-full border-2 transition hover:scale-110 ${on ? "border-foreground" : "border-card shadow-[0_0_0_1px_var(--border)]"}`} style={{ background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }} />
                        );
                      })}
                    </div>
                  </div>
                  <button type="button" onClick={() => use(p.id)} className="shrink-0 self-start rounded-full bg-accent px-4 py-2 font-display text-[14px] font-bold text-accent-foreground transition hover:brightness-105 sm:self-auto">Brug design</button>
                </div>
              </div>
            );
          })}
          {/* The last card fills the row, so no design stands alone. */}
          <div className={`flex flex-col items-center justify-center gap-3 rounded-[26px] border-2 border-dashed border-primary/30 bg-card/60 p-8 text-center ${SPAN[Math.min(left(mobile ? 2 : 1), mobile ? 2 : 1)]} ${SM_SPAN[left(cols.sm)]} ${LG_SPAN[left(cols.lg)]}`}>
            <Sparkles className="h-7 w-7 text-primary" />
            <p className="font-display text-xl">Ikke sikker på, hvad du skal vælge?</p>
            <p className="max-w-md text-[14px] text-muted-foreground">Svar på få spørgsmål, så foreslår vi designs ud fra jeres virksomhed. Du kan altid skifte bagefter.</p>
            <button type="button" onClick={() => nav({ to: "/opret" })} className="rounded-full bg-primary px-5 py-2.5 font-display text-[14px] font-bold text-primary-foreground transition hover:brightness-110">Start guiden</button>
          </div>
        </div>
      </section>
      <DesignDialog site={full ? siteOf(full) : null} title={`${PRESETS.find((p) => p.id === full)?.name ?? ""} · ${t.industry}`} onClose={() => setFull(null)}>
        <button type="button" onClick={() => full && use(full)} className="rounded-full bg-accent px-4 py-2 font-display text-[14px] font-bold text-accent-foreground">Brug design</button>
      </DesignDialog>
    </MarketingShell>
  );
}
