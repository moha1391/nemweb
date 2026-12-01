import { ImageIcon, Quote, Sparkles } from "lucide-react";
import { MarketingShell, CtaPill, useImageAlt } from "@/components/marketing-shell";
import { GalleryGrid, ServiceCards } from "@/components/marketing-blocks";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Block, E, Editing, ICONS, Tag, Two, type HomeEditing } from "@/components/marketing-edit";
import type { MarketingPage, PageBlock } from "@/lib/marketing-pages";

/*
 * One of NemWeb's own extra pages (e.g. /om-os), drawn from its blocks in the front page's
 * style. Empty texts are left out on the live page and shown as hints in the editor's preview.
 */
export function MarketingPageView({ page, editing = null }: { page: MarketingPage; editing?: HomeEditing | null }) {
  return (
    <Editing.Provider value={editing}>
      <MarketingShell>
        {page.blocks.map((b, i) => (
          <BlockView key={b.id} b={b} i={i} first={i === 0} editing={!!editing} />
        ))}
        {!page.blocks.length && editing && <p className="container-page py-24 text-center text-muted-foreground">Siden er tom. Tilføj en blok i editoren.</p>}
      </MarketingShell>
    </Editing.Provider>
  );
}

// A picture with its description for Google (set in Admin → Forside → Google → Billeder).
function ImageAlt({ src, className }: { src: string; className: string }) {
  const alt = useImageAlt();
  return <img src={src} alt={alt(src)} className={className} />;
}

function BlockView({ b, i, first, editing }: { b: PageBlock; i: number; first: boolean; editing: boolean }) {
  const p = (field: string) => `blocks.${i}.${field}`;
  const show = (v: string) => !!v || editing;
  switch (b.type) {
    case "hero":
      return (
        <Block id={b.id} className={`relative overflow-hidden ${first ? `-mt-20 pt-36 ${show(b.text) ? "pb-20" : "pb-6"}` : "py-20"}`} style={{ background: "radial-gradient(ellipse at 15% 0%, var(--glow-1, oklch(0.88 0.11 62 / 0.5)), transparent 55%), radial-gradient(ellipse at 90% 30%, var(--glow-2, oklch(0.92 0.07 70 / 0.5)), transparent 50%)" }}>
          <div className="container-page max-w-4xl text-center">
            {show(b.tag) && <Tag><E path={p("tag")} value={b.tag} placeholder="Mærke" /></Tag>}
            <h1 className="display-xl mt-4"><Two title={b.title} highlight={b.highlight} path={`blocks.${i}`} /></h1>
            {show(b.text) && <p className="lede mx-auto mt-6 max-w-2xl"><E path={p("text")} value={b.text} multiline placeholder="Kort tekst under overskriften" /></p>}
          </div>
        </Block>
      );
    case "text":
      if (!editing && !b.heading && !b.body) return null;
      return (
        <Block id={b.id} className="py-16">
          <div className="container-page max-w-3xl">
            {show(b.heading) && <h2 className="display-lg"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}
            {show(b.body) && <p className="mt-5 whitespace-pre-line text-[17px] leading-relaxed text-muted-foreground"><E path={p("body")} value={b.body} multiline placeholder="Skriv teksten her. Tryk Enter for nyt afsnit." /></p>}
          </div>
        </Block>
      );
    case "imageText":
      if (!editing && !b.image && !b.heading && !b.body) return null;
      return (
        <Block id={b.id} className="py-16">
          <div className={`container-page grid items-center gap-10 ${b.image || editing ? "md:grid-cols-2" : "max-w-3xl"}`}>
            {(b.image || editing) && (
              <div className={b.imageRight ? "md:order-2" : ""}>
                {b.image ? (
                  <ImageAlt src={b.image} className="aspect-[4/3] w-full rounded-[26px] object-cover shadow-card" />
                ) : (
                  <div className="grid aspect-[4/3] w-full place-items-center rounded-[26px] border border-dashed border-border bg-secondary text-muted-foreground"><span className="flex items-center gap-2 text-[14px]"><ImageIcon className="h-5 w-5" /> Vælg et billede i panelet</span></div>
                )}
              </div>
            )}
            <div>
              {show(b.heading) && <h2 className="display-lg"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}
              {show(b.body) && <p className="mt-5 whitespace-pre-line text-[17px] leading-relaxed text-muted-foreground"><E path={p("body")} value={b.body} multiline placeholder="Tekst" /></p>}
            </div>
          </div>
        </Block>
      );
    case "cards":
      return (
        <Block id={b.id} className="container-page py-12">
          <div className="rounded-[32px] bg-secondary px-6 py-14 md:px-14 md:py-20">
            <div className="text-center">
              {show(b.tag) && <Tag><E path={p("tag")} value={b.tag} placeholder="Mærke" /></Tag>}
              {show(b.heading) && <h2 className="display-lg mt-4"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}
            </div>
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              {b.items.map((it, j) => {
                const Icon = ICONS[it.icon] ?? Sparkles;
                return (
                  <div key={j} className="flex gap-4 rounded-2xl border border-border bg-card p-5 shadow-card">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/35 text-primary"><Icon className="h-5 w-5" /></span>
                    <div>
                      <h3 className="font-display text-[16px]"><E path={p(`items.${j}.title`)} value={it.title} placeholder="Titel" /></h3>
                      <p className="mt-1 text-[14px] text-muted-foreground"><E path={p(`items.${j}.text`)} value={it.text} multiline placeholder="Tekst" /></p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Block>
      );
    case "services":
      if (!b.items.length && !editing) return null;
      return (
        <Block id={b.id} className="py-16">
          <div className="container-page text-center">
            {show(b.tag) && <Tag><E path={p("tag")} value={b.tag} placeholder="Mærke" /></Tag>}
            {show(b.heading) && <h2 className="display-lg mt-4"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}
          </div>
          <div className="container-page mt-10"><ServiceCards items={b.items} base={`blocks.${i}`} editing={editing} /></div>
        </Block>
      );
    case "gallery":
      if (!b.images.length && !editing) return null;
      return (
        <Block id={b.id} className="py-16">
          {show(b.heading) && <div className="container-page text-center"><h2 className="display-lg"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2></div>}
          <div className="container-page mt-10"><GalleryGrid images={b.images} editing={editing} /></div>
        </Block>
      );
    case "quotes":
      // Real quotes only: without any, nothing on the live page.
      if (!b.items.length && !editing) return null;
      return (
        <Block id={b.id} className="py-20">
          <div className="container-page text-center">{show(b.heading) && <h2 className="display-lg"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}</div>
          <div className="container-page mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {b.items.map((q, j) => (
              <figure key={j} className="flex flex-col rounded-[26px] border border-border bg-card p-7 shadow-card">
                <Quote className="h-7 w-7 text-primary" />
                <blockquote className="mt-4 flex-1 text-[16px] leading-relaxed"><E path={p(`items.${j}.quote`)} value={q.quote} multiline placeholder="Udtalelse" /></blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  {q.image ? <img src={q.image} alt="" className="h-11 w-11 rounded-full object-cover" /> : <span className="grid h-11 w-11 place-items-center rounded-full bg-accent/40 font-display font-bold text-primary">{(q.name || "?").slice(0, 1).toUpperCase()}</span>}
                  <span className="text-left">
                    <span className="block font-display text-[15px]"><E path={p(`items.${j}.name`)} value={q.name} placeholder="Navn" /></span>
                    {show(q.role) && <span className="block text-[13px] text-muted-foreground"><E path={p(`items.${j}.role`)} value={q.role} placeholder="Virksomhed" /></span>}
                  </span>
                </figcaption>
              </figure>
            ))}
            {!b.items.length && <p className="col-span-full rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">Tilføj rigtige udtalelser i panelet. Blokken vises først, når der er mindst én.</p>}
          </div>
        </Block>
      );
    case "faq":
      return (
        <Block id={b.id} className="container-page max-w-3xl py-16">
          {show(b.heading) && <h2 className="display-lg mb-8 text-center"><E path={p("heading")} value={b.heading} placeholder="Overskrift" /></h2>}
          <Accordion type="single" collapsible className="space-y-3">
            {b.items.map((f, j) => (
              <AccordionItem key={j} value={`q${j}`} className="rounded-2xl border border-border bg-card px-5 shadow-card">
                <AccordionTrigger className="text-left font-display text-[16px] hover:no-underline"><E path={p(`items.${j}.q`)} value={f.q} placeholder="Spørgsmål" /></AccordionTrigger>
                <AccordionContent className="text-[15px] text-muted-foreground"><E path={p(`items.${j}.a`)} value={f.a} multiline placeholder="Svar" /></AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Block>
      );
    case "cta":
      return (
        <Block id={b.id} className="container-page py-12">
          <div className="rounded-[32px] px-6 py-16 text-center md:py-20" style={{ background: "radial-gradient(ellipse at 50% 0%, var(--glow-1, oklch(0.88 0.11 62 / 0.55)), transparent 70%), var(--color-secondary)" }}>
            <h2 className="display-xl mx-auto max-w-2xl"><Two title={b.title} highlight={b.highlight} path={`blocks.${i}`} /></h2>
            {show(b.text) && <p className="lede mx-auto mt-4 max-w-md"><E path={p("text")} value={b.text} placeholder="Tekst" /></p>}
            <CtaPill className="mt-8">{editing ? <E path={p("button")} value={b.button} /> : b.button}</CtaPill>
          </div>
        </Block>
      );
  }
}
