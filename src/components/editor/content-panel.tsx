import { useState, type ReactNode } from "react";
import { BadgeCheck, CircleHelp, LifeBuoy, ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Copy, LayoutTemplate, Image as ImageIcon, MessageSquareQuote, Megaphone, Phone, Plus, RefreshCw, Tag, Trash2, Users, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { GalleryPicker, ImagePicker, type UploadImage } from "@/components/image-picker";
import { safeUrl, serviceSlug, type Review, type Section, type SectionItem, type SectionType, type Site } from "@/lib/site";
import { HERO_LABELS, REVIEWS_LABELS, SERVICES_LABELS } from "@/lib/design/dna";
import { HERO_THUMBS, REVIEWS_THUMBS, SERVICES_THUMBS, ThumbPicker } from "./layout-thumbs";
import { Field, IconBtn, ItemList } from "./fields";

type Update = (fn: (s: Site) => Site) => void;

export const SECTION_INFO: Record<SectionType, { label: string; text: string; icon: typeof Plus }> = {
  hero: { label: "Topsektion", text: "Stor overskrift og knap øverst", icon: LayoutTemplate },
  services: { label: "Ydelser", text: "Hvad I tilbyder", icon: Wrench },
  about: { label: "Om os", text: "Hvem I er, med billede", icon: Users },
  gallery: { label: "Galleri", text: "Jeres egne billeder", icon: ImageIcon },
  testimonials: { label: "Anmeldelser", text: "Hvad kunderne siger", icon: MessageSquareQuote },
  pricing: { label: "Priser", text: "Pakker eller prisliste", icon: Tag },
  cta: { label: "Opfordring", text: "Kort budskab med en knap", icon: Megaphone },
  contact: { label: "Kontakt", text: "Formular og kontaktoplysninger", icon: Phone },
  why: { label: "Derfor os", text: "Grunde til at vælge jer, med ikoner", icon: BadgeCheck },
  help: { label: "Brug for hjælp", text: "Typiske situationer og en direkte vej til jer", icon: LifeBuoy },
  faq: { label: "Spørgsmål og svar", text: "Ofte stillede spørgsmål", icon: CircleHelp },
};

// The menu entry that belongs to a section ("Vis i menuen").
export const SECTION_PAGE: Partial<Record<SectionType, string>> = { about: "Om os", services: "Ydelser", gallery: "Galleri", testimonials: "Udtalelser", pricing: "Priser", faq: "Spørgsmål", contact: "Kontakt" };

export function SectionList({ site, onOpen, onMove, onAdd }: { site: Site; onOpen: (id: string) => void; onMove: (id: string, dir: -1 | 1) => void; onAdd: (t: SectionType) => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Klik på en sektion her eller direkte på siden for at redigere den.</p>
      <ul className="space-y-1.5">
        {site.sections.map((s, i) => {
          const info = SECTION_INFO[s.type];
          return (
            <li key={s.id} className="group flex items-center gap-2 rounded-xl border border-border bg-card pr-1 transition hover:border-foreground/30">
              <button type="button" onClick={() => onOpen(s.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                <info.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{info.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{s.heading || info.text}</span>
                </span>
              </button>
              <span className="flex opacity-60 transition group-hover:opacity-100">
                <IconBtn label="Flyt op" disabled={i === 0} onClick={() => onMove(s.id, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
                <IconBtn label="Flyt ned" disabled={i === site.sections.length - 1} onClick={() => onMove(s.id, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </li>
          );
        })}
      </ul>
      {adding ? (
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="mb-2 flex items-center justify-between text-sm font-semibold">Tilføj en sektion <IconBtn label="Luk" onClick={() => setAdding(false)}><X className="h-4 w-4" /></IconBtn></div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(SECTION_INFO) as SectionType[]).map((t) => {
              const info = SECTION_INFO[t];
              return (
                <button key={t} type="button" onClick={() => { onAdd(t); setAdding(false); }} className="rounded-lg border border-border p-2.5 text-left transition hover:border-primary hover:bg-primary/5">
                  <info.icon className="h-4 w-4 text-primary" />
                  <div className="mt-1.5 text-sm font-semibold">{info.label}</div>
                  <div className="text-[11px] leading-snug text-muted-foreground">{info.text}</div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <Button variant="outline" className="w-full border-dashed" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Tilføj sektion</Button>
      )}
    </div>
  );
}

interface EditorProps {
  site: Site;
  section: Section;
  update: Update;
  patch: (p: Partial<Section>) => void;
  upload: UploadImage;
  reviews?: Review[] | undefined;
  reviewsLink?: ReactNode;
  onBack: () => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRewrite: () => void;
  onOpenPage?: ((slug: string) => void) | undefined;
  rewriting?: boolean;
  onOpenSettings: () => void;
  // Services: opens the panel with the services and their own pages.
  onEditServices?: (() => void) | undefined;
}

export function SectionEditor({ site, section, update, patch, upload, reviews, reviewsLink, onBack, onMove, onDuplicate, onDelete, onRewrite, rewriting, onOpenPage, onOpenSettings, onEditServices }: EditorProps) {
  const info = SECTION_INFO[section.type];
  const pageTitle = SECTION_PAGE[section.type];
  const page = pageTitle ? site.pages.find((p) => p.title === pageTitle) : undefined;
  const index = site.sections.findIndex((s) => s.id === section.id);
  const theme = (p: Partial<Site["theme"]>) => update((s) => ({ ...s, theme: { ...s.theme, ...p } }));
  const setInMenu = (on: boolean) =>
    update((s) => {
      const exists = s.pages.some((p) => p.title === pageTitle);
      return { ...s, pages: exists ? s.pages.map((p) => (p.title === pageTitle ? { ...p, enabled: on } : p)) : [...s.pages, { id: crypto.randomUUID().slice(0, 8), title: pageTitle!, enabled: on }] };
    });
  const items = section.items;
  // Which picture fields the chosen services layout shows.
  const sideImage = site.theme.servicesLayout === "numbered" || site.theme.servicesLayout === "bento";
  const itemImages = section.type === "services" && site.theme.servicesLayout === "zigzag";
  const isReviews = section.type === "testimonials";
  const booking = safeUrl(site.business.bookingUrl);

  return (
    <div className="space-y-5">
      {/* The panel around it shows the section's name; here only where it is and how to move it. */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground" aria-label={`Tilbage til alle afsnit. ${info.label} er afsnit ${index + 1} af ${site.sections.length}`}>
          <ArrowLeft className="h-4 w-4" /> Alle afsnit · {index + 1} af {site.sections.length}
        </button>
        <IconBtn label="Flyt op" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></IconBtn>
        <IconBtn label="Flyt ned" disabled={index === site.sections.length - 1} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></IconBtn>
      </div>

      <Field label="Overskrift"><Input value={section.heading} onChange={(e) => patch({ heading: e.target.value })} /></Field>
      <Field label="Tekst"><Textarea rows={4} value={section.body} onChange={(e) => patch({ body: e.target.value })} /></Field>
      {section.ctaLabel !== undefined && (
        <Field label="Tekst på knappen">
          <Input value={section.ctaLabel} onChange={(e) => patch({ ctaLabel: e.target.value })} />
          <p className="text-xs text-muted-foreground">
            Knappen fører til {booking ? "jeres booking-link" : site.sections.some((s) => s.type === "contact") ? "kontaktformularen" : "jeres telefon"}.{" "}
            <button type="button" className="font-semibold text-primary hover:underline" onClick={onOpenSettings}>{booking ? "Skift link" : "Tilføj booking-link"}</button>
          </p>
        </Field>
      )}

      {section.type === "gallery" ? (
        <Field label="Billeder">
          <GalleryPicker images={section.images ?? (section.image ? [section.image] : [])} onChange={(images) => patch({ images, image: "" })} upload={upload} />
        </Field>
      ) : section.image !== undefined && (section.type !== "services" || sideImage) && (
        <Field label={section.type === "services" ? "Billede ved siden af ydelserne" : "Billede"}>
          <ImagePicker value={section.image} photo emptyHint="Uden foto vises grafik i sidens stil." onChange={(image) => patch({ image })} upload={upload} />
        </Field>
      )}
      {section.type === "hero" && (site.theme.heroLayout === "collage" || site.theme.heroLayout === "mosaic") && (
        <Field label={site.theme.heroLayout === "collage" ? "Flere billeder i collagen" : "Flere billeder i mosaikken"}>
          <GalleryPicker images={section.images ?? []} max={3} onChange={(images) => patch({ images })} upload={upload} />
        </Field>
      )}

      {section.type === "services" && onEditServices ? (
        // The services themselves, each with its own page, have their own panel.
        <div className="space-y-2 rounded-xl bg-secondary p-3 text-sm">
          <p>{items?.length ?? 0} ydelser. Hver har sin egen side.</p>
          <Button size="sm" variant="outline" onClick={onEditServices}>Rediger ydelserne</Button>
        </div>
      ) : isReviews && reviews ? (
        <div className="space-y-2 rounded-xl bg-secondary p-3 text-sm">
          <p>{reviews.length ? `${reviews.length} anmeldelser vises på siden.` : "Ingen anmeldelser endnu."} Du tilføjer, retter og skjuler dem under Anmeldelser.</p>
          {reviewsLink}
        </div>
      ) : items && (
        <Field label={isReviews ? "Anmeldelser" : section.type === "pricing" ? "Priser" : section.type === "faq" ? "Spørgsmål" : "Punkter"}>
          <ItemList<SectionItem>
            items={items}
            onChange={(next) => patch({ items: next })}
            fresh={() => (isReviews ? { title: "", text: "" } : { title: "Nyt punkt", text: "Beskrivelse" })}
            addLabel={isReviews ? "Tilføj anmeldelse" : section.type === "faq" ? "Tilføj spørgsmål" : "Tilføj punkt"}
            summary={(it) => ({ title: it.title, text: it.text, image: itemImages ? it.image : undefined })}
            render={(it, up) => (
              <>
                <Field label={isReviews ? "Navn" : section.type === "faq" ? "Spørgsmål" : "Titel"}><Input value={it.title} onChange={(e) => up({ title: e.target.value })} /></Field>
                <Field label={isReviews ? "Hvad skrev kunden?" : section.type === "faq" ? "Svar" : "Beskrivelse"}><Textarea rows={3} value={it.text} onChange={(e) => up({ text: e.target.value })} /></Field>
                {itemImages && <ImagePicker value={it.image ?? ""} photo onChange={(image) => up({ image })} upload={upload} />}
                {section.type === "services" && (
                  // Each service has its own page; its texts are edited here.
                  <details className="rounded-lg bg-secondary/60 px-3 py-2 text-sm">
                    <summary className="cursor-pointer font-semibold">Underside</summary>
                    <div className="mt-2 space-y-2">
                      <Textarea rows={2} value={it.intro ?? ""} placeholder="Indledning øverst på undersiden" onChange={(e) => up({ intro: e.target.value })} />
                      <Textarea rows={3} value={(it.points ?? []).join("\n")} placeholder="Det får du (én pr. linje)" onChange={(e) => up({ points: e.target.value.split("\n") })} />
                      <Textarea rows={4} value={it.details ?? ""} placeholder="Mere om ydelsen" onChange={(e) => up({ details: e.target.value })} />
                      {onOpenPage && <Button size="sm" variant="outline" onClick={() => onOpenPage(serviceSlug(it.title))}>Vis undersiden</Button>}
                    </div>
                  </details>
                )}
              </>
            )}
          />
        </Field>
      )}

      {section.type === "hero" && (
        <Field label="Udseende"><ThumbPicker value={site.theme.heroLayout} options={HERO_THUMBS} labels={HERO_LABELS} onChange={(v) => theme({ heroLayout: v })} /></Field>
      )}
      {section.type === "services" && (
        <Field label="Udseende"><ThumbPicker value={site.theme.servicesLayout} options={SERVICES_THUMBS} labels={SERVICES_LABELS} onChange={(v) => theme({ servicesLayout: v })} /></Field>
      )}
      {isReviews && (
        <Field label="Udseende"><ThumbPicker value={site.theme.reviewsLayout} options={REVIEWS_THUMBS} labels={REVIEWS_LABELS} onChange={(v) => theme({ reviewsLayout: v })} /></Field>
      )}

      {pageTitle && (
        <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
          <span><span className="font-semibold">Vis i menuen</span><br /><span className="text-xs text-muted-foreground">Et link til sektionen i sidens topmenu.</span></span>
          <Switch checked={page?.enabled ?? false} onCheckedChange={setInMenu} />
        </label>
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
        <Button variant="outline" size="sm" onClick={onRewrite} disabled={rewriting}><RefreshCw className={`h-3.5 w-3.5 ${rewriting ? "animate-spin" : ""}`} /> {rewriting ? "Skriver…" : "Skriv ny tekst"}</Button>
        <Button variant="outline" size="sm" onClick={onDuplicate}><Copy className="h-3.5 w-3.5" /> Kopiér</Button>
        <Button variant="ghost" size="sm" className="col-span-2 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /> Slet sektionen</Button>
      </div>
    </div>
  );
}

export { Field, IconBtn } from "./fields";
