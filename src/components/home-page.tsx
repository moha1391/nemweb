import { useNavigate } from "@tanstack/react-router";
import { useContext, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Check, ClipboardList, Eye, Layers, Sparkles } from "lucide-react";
import { Block, E, Editing, ICONS, Tag, Two, type HomeEditing } from "@/components/marketing-edit";
import { MarketingShell, CtaPill } from "@/components/marketing-shell";
import { GalleryGrid, ServiceCards } from "@/components/marketing-blocks";
import { PricingTable } from "@/components/pricing-table";
import { SiteRenderer } from "@/components/site-renderer";
import { ScaledPreview } from "@/components/scaled-preview";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { INDUSTRIES, WIZARD_KEY, type Site, type TemplateOverrides } from "@/lib/site";
import { SHOWCASE, beauty } from "@/lib/showcase";
import { EditorDemo } from "@/components/editor-demo";
import { HERO_LABELS } from "@/lib/design/dna";
import { FONTS } from "@/lib/design/fonts";
import { PALETTES } from "@/lib/design/palette";
import type { HomeContent, HomeSectionId } from "@/lib/home-content";
import { Quote } from "lucide-react";
export type { HomeEditing };
import type { Plan } from "@/lib/plans";

function SiteCard({ site }: { site: Site }) {
  const industry = INDUSTRIES.find((i) => i.id === site.business.industry)?.label ?? "";
  return (
    <article className="overflow-hidden rounded-[26px] border border-border bg-card shadow-card">
      <div className="relative">
        <ScaledPreview height={760}>
          <SiteRenderer site={site} />
        </ScaledPreview>
        <span className="absolute bottom-3 left-3 rounded-full bg-card px-3 py-1 text-[12px] font-semibold shadow-card">
          {industry} <span className="mx-1 opacity-40">|</span> {site.business.location}
        </span>
      </div>
      <div className="p-6">
        <h3 className="font-display text-lg">{site.business.name}</h3>
        <p className="mt-1 text-[14px] text-muted-foreground">
          {HERO_LABELS[site.theme.heroLayout]} · {FONTS[site.theme.font].label} · {PALETTES[site.theme.palette].label}
        </p>
      </div>
    </article>
  );
}

/*
 * The NemWeb front page, from its content (src/lib/home-content.ts). Used by "/" and, with
 * a draft, by the preview in Admin → Forside (`preview` keeps the start form from leaving).
 */
export function HomePage({ content: c, plans, templateOverrides, preview = false, editing = null }: { content: HomeContent; plans: Plan[]; templateOverrides: TemplateOverrides; preview?: boolean; editing?: HomeEditing | null }) {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const start = (e: React.FormEvent) => {
    e.preventDefault();
    if (preview) return;
    if (name.trim()) {
      const prev = JSON.parse(localStorage.getItem(WIZARD_KEY) || "{}");
      localStorage.setItem(WIZARD_KEY, JSON.stringify({ ...prev, step: 0, data: { ...(prev.data ?? {}), business: { ...(prev.data?.business ?? {}), name: name.trim() } } }));
    }
    nav({ to: "/opret" });
  };
  // Examples by trade: the visitor picks theirs.
  const [trade, setTrade] = useState<(typeof SHOWCASE)[number]["id"]>("el");
  const examples = useMemo(() => SHOWCASE.find((x) => x.id === trade)!.sites(templateOverrides), [trade, templateOverrides]);
  const demoSite = useMemo(() => beauty(templateOverrides)[1]!, [templateOverrides]);
  const fromPrice = Math.min(...plans.map((p) => p.monthly));
  const h = c.hero;

  const sections: Record<HomeSectionId, ReactNode> = {
    steps: (
      <Block key="steps" id="steps" className="container-page pb-8 pt-4">
        <div className="text-center">
          {(c.steps.tag || editing) && <Tag><E path="steps.tag" value={c.steps.tag} placeholder="Mærke" /></Tag>}
          <h2 className="display-lg mx-auto mt-4 max-w-3xl"><Two {...c.steps} path="steps" /></h2>
        </div>
        <ol className="mt-12 grid gap-5 md:grid-cols-3">
          {c.steps.items.map((st, i) => (
            <li key={i} className="relative rounded-[26px] border border-border bg-card p-7 shadow-card">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-primary font-display text-[18px] font-bold text-primary-foreground">{i + 1}</span>
              <h3 className="mt-5 font-display text-[19px]"><E path={`steps.items.${i}.title`} value={st.title} placeholder="Trin" /></h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground"><E path={`steps.items.${i}.text`} value={st.text} multiline placeholder="Tekst" /></p>
            </li>
          ))}
        </ol>
      </Block>
    ),
    examples: (
      <Block key="examples" id="examples" className="py-24">
        <div className="container-page text-center">
          {(c.examples.tag || editing) && <Tag><E path="examples.tag" value={c.examples.tag} placeholder="Mærke" /></Tag>}
          <h2 className="display-xl mx-auto mt-4 max-w-3xl"><Two {...c.examples} path="examples" /></h2>
          {(c.examples.text || editing) && <p className="lede mx-auto mt-4 max-w-xl"><E path="examples.text" value={c.examples.text} multiline placeholder="Tekst" /></p>}
        </div>
        <div className="container-page mt-10 flex justify-center">
          <div role="tablist" aria-label="Branche" className="no-scrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-border bg-card p-1.5 shadow-card">
            {SHOWCASE.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={trade === x.id} onClick={() => setTrade(x.id)} className={`shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold transition ${trade === x.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="container-page mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {examples.map((s) => <SiteCard key={s.business.name} site={s} />)}
        </div>
      </Block>
    ),
    editor: (
      <Block key="editor" id="editor" className="py-24">
        <div className="container-page grid items-center gap-12 lg:grid-cols-[1fr_1.3fr]">
          <div>
            {(c.editor.tag || editing) && <Tag><E path="editor.tag" value={c.editor.tag} placeholder="Mærke" /></Tag>}
            <h2 className="display-lg mt-4"><Two {...c.editor} path="editor" /></h2>
            {(c.editor.text || editing) && <p className="lede mt-4"><E path="editor.text" value={c.editor.text} multiline placeholder="Tekst" /></p>}
            <ul className="mt-6 space-y-3 text-[16px]">
              {c.editor.bullets.map((t, i) => (!t && !editing ? null : (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground"><Check className="h-3.5 w-3.5" /></span>
                  <E path={`editor.bullets.${i}`} value={t} placeholder="Punkt" />
                </li>
              )))}
            </ul>
          </div>
          <EditorDemo site={demoSite} />
        </div>
      </Block>
    ),
    facts: (
      <Block key="facts" id="facts" className="container-page">
        <div className="rounded-[32px] bg-secondary px-6 py-14 md:px-14 md:py-20">
          <div className="text-center">
            {(c.facts.tag || editing) && <Tag><E path="facts.tag" value={c.facts.tag} placeholder="Mærke" /></Tag>}
            <h2 className="display-lg mt-4"><E path="facts.title" value={c.facts.title} /></h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {c.facts.items.map((f, i) => {
              const Icon = ICONS[f.icon] ?? Sparkles;
              return (
                <div key={i} className="flex gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/35 text-primary"><Icon className="h-5 w-5" /></span>
                  <div>
                    <h3 className="font-display text-[16px]"><E path={`facts.items.${i}.title`} value={f.title} /></h3>
                    <p className="mt-1 text-[14px] text-muted-foreground"><E path={`facts.items.${i}.text`} value={f.text} multiline /></p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Block>
    ),
    services: c.services.items.length || editing ? (
      <Block key="services" id="services" className="py-24">
        <div className="container-page text-center">
          {(c.services.tag || editing) && <Tag><E path="services.tag" value={c.services.tag} placeholder="Mærke" /></Tag>}
          <h2 className="display-lg mx-auto mt-4 max-w-3xl"><Two {...c.services} path="services" /></h2>
          {(c.services.text || editing) && <p className="lede mx-auto mt-4 max-w-xl"><E path="services.text" value={c.services.text} multiline placeholder="Tekst" /></p>}
        </div>
        <div className="container-page mt-12"><ServiceCards items={c.services.items} base="services" editing={!!editing} /></div>
      </Block>
    ) : null,
    gallery: c.gallery.images.length || editing ? (
      <Block key="gallery" id="gallery" className="py-24">
        <div className="container-page text-center">
          {(c.gallery.tag || editing) && <Tag><E path="gallery.tag" value={c.gallery.tag} placeholder="Mærke" /></Tag>}
          <h2 className="display-lg mx-auto mt-4 max-w-3xl"><Two {...c.gallery} path="gallery" /></h2>
          {(c.gallery.text || editing) && <p className="lede mx-auto mt-4 max-w-xl"><E path="gallery.text" value={c.gallery.text} multiline placeholder="Tekst" /></p>}
        </div>
        <div className="container-page mt-12"><GalleryGrid images={c.gallery.images} editing={!!editing} /></div>
      </Block>
    ) : null,
    testimonials: <Testimonials key="testimonials" c={c} />,
    pricing: (
      <Block key="pricing" id="pricing" className="py-24">
        <div className="container-page">
          <div className="text-center">
            {(c.pricing.tag || editing) && <Tag><E path="pricing.tag" value={c.pricing.tag} placeholder="Mærke" /></Tag>}
            <h2 className="display-xl mt-4"><Two {...c.pricing} path="pricing" /></h2>
          </div>
          <div id="priser" className="mt-12 scroll-mt-24"><PricingTable plans={plans} /></div>
        </div>
      </Block>
    ),
    compare: (
      <Block key="compare" id="compare" className="container-page pb-24">
        <h2 className="display-lg mx-auto max-w-2xl text-center"><E path="compare.title" value={c.compare.title} /></h2>
        <div className="relative mx-auto mt-12 grid max-w-4xl gap-5 md:grid-cols-2">
          {[{ ...c.compare.ours, side: "ours", dark: true }, { ...c.compare.theirs, side: "theirs", dark: false }].map((col) => (
            <div key={col.side} className={`rounded-[26px] p-8 shadow-card ${col.dark ? "bg-ink text-ink-foreground" : "border border-border bg-card"}`}>
              <h3 className="font-display text-xl"><E path={`compare.${col.side}.title`} value={col.title} /></h3>
              <dl className="mt-6">
                {col.rows.map(([k, v], i) => (
                  <div key={i} className={`flex justify-between gap-4 border-t py-3.5 text-[15px] ${col.dark ? "border-ink-foreground/15" : "border-border"}`}>
                    <dt className="opacity-75"><E path={`compare.${col.side}.rows.${i}.0`} value={k} /></dt>
                    <dd className={`font-semibold ${col.dark ? "text-accent" : ""}`}><E path={`compare.${col.side}.rows.${i}.1`} value={v} /></dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <span className="absolute left-1/2 top-1/2 hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-background bg-primary font-display text-sm font-bold text-primary-foreground md:grid">VS</span>
        </div>
        {(c.compare.note || editing) && <p className="mt-4 text-center text-[13px] text-muted-foreground"><E path="compare.note" value={c.compare.note} placeholder="Note" /></p>}
      </Block>
    ),
    faq: (
      <Block key="faq" id="faq" className="container-page grid gap-12 pb-24 lg:grid-cols-[1fr_1.4fr]">
        <div>
          {(c.faq.tag || editing) && <Tag><E path="faq.tag" value={c.faq.tag} placeholder="Mærke" /></Tag>}
          <h2 className="display-lg mt-4"><Two {...c.faq} path="faq" /></h2>
          {(c.faq.text || editing) && <p className="lede mt-4"><E path="faq.text" value={c.faq.text} multiline placeholder="Tekst" /></p>}
        </div>
        <Accordion type="single" collapsible className="space-y-3">
          {c.faq.items.map((f, i) => (
            <AccordionItem key={i} value={`q${i}`} className="rounded-2xl border border-border bg-card px-5 shadow-card">
              <AccordionTrigger className="text-left font-display text-[16px] hover:no-underline"><E path={`faq.items.${i}.q`} value={f.q} /></AccordionTrigger>
              <AccordionContent className="text-[15px] text-muted-foreground"><E path={`faq.items.${i}.a`} value={f.a} multiline /></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Block>
    ),
    cta: (
      <Block key="cta" id="cta" className="container-page">
        <div className="rounded-[32px] px-6 py-16 text-center md:py-20" style={{ background: "radial-gradient(ellipse at 50% 0%, var(--glow-1, oklch(0.88 0.11 62 / 0.55)), transparent 70%), var(--color-secondary)" }}>
          <h2 className="display-xl mx-auto max-w-2xl"><Two {...c.cta} path="cta" /></h2>
          {(c.cta.text || editing) && <p className="lede mx-auto mt-4 max-w-md"><E path="cta.text" value={c.cta.text} placeholder="Tekst" /></p>}
          <CtaPill className="mt-8">{editing ? <E path="cta.button" value={c.cta.button} /> : c.cta.button}</CtaPill>
        </div>
      </Block>
    ),
  };

  return (
    <Editing.Provider value={editing}>
    <MarketingShell>
      {/* Hero: promise and checklist on the left, the start form on the right. */}
      <Block id="hero" className="relative -mt-20 overflow-hidden pb-20 pt-36" style={{ background: "radial-gradient(ellipse at 15% 0%, var(--glow-1, oklch(0.88 0.11 62 / 0.5)), transparent 55%), radial-gradient(ellipse at 90% 30%, var(--glow-2, oklch(0.92 0.07 70 / 0.5)), transparent 50%)" }}>
        <div className="container-page grid grid-cols-1 items-center gap-14 lg:grid-cols-[1.3fr_1fr]">
          <div className="fade-up min-w-0">
            <h1 className="display-xl"><Two {...h} path="hero" /></h1>
            <ul className="mt-8 space-y-3 text-[16px]">
              {h.bullets.map((t, i) => (!t && !editing ? null : (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-3.5 w-3.5" /></span>
                  <E path={`hero.bullets.${i}`} value={t} placeholder="Punkt" />
                </li>
              )))}
            </ul>
          </div>

          <div className="relative min-w-0 fade-up [animation-delay:120ms]">
            {h.showPrice && (
              <div className="absolute -top-7 right-1 z-10 grid h-24 w-24 rotate-12 place-items-center rounded-full bg-ink text-center font-display text-ink-foreground shadow-float sm:-right-3">
                <div className="leading-tight">
                  <div className="text-[11px] opacity-80">fra</div>
                  <div className="text-2xl font-bold text-accent">{fromPrice},-</div>
                  <div className="text-[10px] opacity-80">pr. md.</div>
                  <div className="text-[9px] opacity-70">ekskl. moms</div>
                </div>
              </div>
            )}
            <form onSubmit={start} className="rounded-[28px] border border-border bg-card p-8 text-center shadow-float md:p-10">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/40 text-primary"><Layers className="h-6 w-6" /></div>
              {(h.formTag || editing) && <div className="mt-4"><Tag><E path="hero.formTag" value={h.formTag} placeholder="Mærke" /></Tag></div>}
              <h2 className="mt-4 font-display text-3xl">{editing ? <><E path="hero.formTitle" value={h.formTitle} /><br /><span className="text-leaf"><E path="hero.formHighlight" value={h.formHighlight} /></span></> : <Two title={h.formTitle} highlight={h.formHighlight} />}</h2>
              <label htmlFor="hero-name" className="mt-7 block text-left text-[14px] font-semibold"><E path="hero.formLabel" value={h.formLabel} /></label>
              <div className="mt-2 flex items-center gap-1 rounded-full border border-border bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/30">
                <input id="hero-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Indtast navn" className="min-w-0 flex-1 bg-transparent px-4 text-[15px] outline-none placeholder:text-muted-foreground" />
                <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-5 py-2.5 font-display text-[14px] font-bold text-primary-foreground transition hover:brightness-110">{editing ? <E path="hero.formButton" value={h.formButton} /> : h.formButton} <ArrowRight className="h-4 w-4" /></button>
              </div>
              {h.formSteps.some(Boolean) && (
                <div className="mt-7 grid grid-cols-2 gap-4 border-t border-border pt-6 text-left text-[13px]">
                  {h.formSteps[0] && <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary"><ClipboardList className="h-4 w-4" /></span><E path="hero.formSteps.0" value={h.formSteps[0]} /></div>}
                  {h.formSteps[1] && <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary"><Eye className="h-4 w-4" /></span><E path="hero.formSteps.1" value={h.formSteps[1]} /></div>}
                </div>
              )}
            </form>
          </div>
        </div>
      </Block>

      {c.order
        .filter((id) => !c.hidden.includes(id) && sections[id])
        .map((id) => (c.dark.includes(id) ? <div key={id} className="band-dark py-4">{sections[id]}</div> : sections[id]))}
    </MarketingShell>
    </Editing.Provider>
  );
}

// Quotes from real customers (added by admin). Without any, the section shows nothing on the
// live page, and an invitation to add some in the editor's preview.
function Testimonials({ c }: { c: HomeContent }) {
  const ed = useContext(Editing);
  const t = c.testimonials;
  if (!t.items.length && !ed) return null;
  return (
    <Block id="testimonials" className="py-24">
      <div className="container-page text-center">
        {(t.tag || ed) && <Tag><E path="testimonials.tag" value={t.tag} placeholder="Mærke" /></Tag>}
        <h2 className="display-lg mx-auto mt-4 max-w-3xl"><Two {...t} path="testimonials" /></h2>
      </div>
      <div className="container-page mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {t.items.map((q, i) => (
          <figure key={i} className="flex flex-col rounded-[26px] border border-border bg-card p-7 shadow-card">
            <Quote className="h-7 w-7 text-primary" />
            <blockquote className="mt-4 flex-1 text-[16px] leading-relaxed"><E path={`testimonials.items.${i}.quote`} value={q.quote} multiline placeholder="Udtalelse" /></blockquote>
            <figcaption className="mt-6 flex items-center gap-3">
              {q.image ? (
                <img src={q.image} alt="" className="h-11 w-11 rounded-full object-cover" />
              ) : (
                <span className="grid h-11 w-11 place-items-center rounded-full bg-accent/40 font-display font-bold text-primary">{(q.name || "?").slice(0, 1).toUpperCase()}</span>
              )}
              <span className="text-left">
                <span className="block font-display text-[15px]"><E path={`testimonials.items.${i}.name`} value={q.name} placeholder="Navn" /></span>
                {(q.role || ed) && <span className="block text-[13px] text-muted-foreground"><E path={`testimonials.items.${i}.role`} value={q.role} placeholder="Virksomhed" /></span>}
              </span>
            </figcaption>
          </figure>
        ))}
        {!t.items.length && <p className="col-span-full rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">Tilføj rigtige udtalelser fra kunder i panelet. Sektionen vises først, når der er mindst én.</p>}
      </div>
    </Block>
  );
}
