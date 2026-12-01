import { ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Plus, Settings2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ImagePicker, type UploadImage } from "@/components/image-picker";
import { iconFor } from "@/lib/design/icons";
import type { Section, SectionItem, Site } from "@/lib/site";
import { Field, ItemList } from "./fields";

/*
 * Ydelser: every service is its own page. The panel lists them (with "Tilføj ydelse"); a
 * service opens its own page in the preview and its fields here: the short text on the
 * front page, the photo, and what its page says.
 */
export function ServicesPanel({
  site,
  section,
  update,
  upload,
  open,
  onOpen,
  onRemove,
  onSectionSettings,
}: {
  site: Site;
  section: Section;
  update: (fn: (s: Site) => Site) => void;
  upload: UploadImage;
  // The service whose page is shown, by position (stays open while it is renamed).
  open: number | null;
  onOpen: (index: number | null) => void;
  onRemove: (title: string) => void;
  onSectionSettings: () => void;
}) {
  const items = section.items ?? [];
  const setItems = (fn: (items: SectionItem[]) => SectionItem[]) =>
    update((s) => ({ ...s, sections: s.sections.map((x) => (x.id === section.id ? { ...x, items: fn(x.items ?? []) } : x)) }));
  const add = () => {
    setItems((list) => [...list, { title: "Ny ydelse", text: "Kort om ydelsen.", intro: "", points: [], details: "", faq: [] }]);
    onOpen(items.length);
  };
  const remove = (i: number) => {
    const title = items[i]?.title ?? "Ydelsen";
    if (open === i) onOpen(null);
    else if (open !== null && open > i) onOpen(open - 1);
    setItems((list) => list.filter((_, j) => j !== i));
    onRemove(title);
  };
  const thumb = (it: SectionItem) => it.image || site.sections.find((x) => x.type === "hero")?.image || "";

  const item = open !== null ? items[open] : undefined;
  if (item && open !== null) return <ServiceEditor site={site} item={item} index={open} count={items.length} upload={upload} setItems={setItems} onBack={() => onOpen(null)} onMove={(to) => { setItems((list) => { const a = [...list]; const [x] = a.splice(open, 1); a.splice(to, 0, x!); return a; }); onOpen(to); }} onRemove={() => remove(open)} />;

  return (
    <div className="space-y-4">
      <p className="text-[14px] text-muted-foreground">Hver ydelse har sin egen side, som menuen og forsiden linker til. Tryk på en ydelse for at rette den.</p>
      <button type="button" onClick={add} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 py-4 text-[16px] font-semibold transition hover:border-primary hover:bg-primary/10">
        <Plus className="h-5 w-5" /> Tilføj ydelse
      </button>
      <ul className="space-y-3">
        {items.map((it, i) => {
          const Icon = iconFor(it.title, site.business.industry);
          const img = thumb(it);
          return (
            <li key={i} className="flex items-stretch gap-2">
              <button type="button" onClick={() => onOpen(i)} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-border bg-card p-2.5 pr-4 text-left transition hover:border-primary/50">
                {img ? (
                  <img src={img} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-6 w-6" /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold">{it.title || "Uden navn"}</span>
                  {it.text && <span className="block truncate text-[13px] text-muted-foreground">{it.text}</span>}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </button>
              <button type="button" onClick={() => remove(i)} aria-label={`Slet ${it.title}`} title="Slet ydelsen" className="grid w-14 shrink-0 place-items-center rounded-2xl border border-destructive/20 bg-destructive/5 text-destructive transition hover:bg-destructive/10">
                <Trash2 className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>
      {!items.length && <p className="rounded-xl bg-secondary p-4 text-[14px] text-muted-foreground">Ingen ydelser endnu. Tilføj den første ovenfor.</p>}
      <button type="button" onClick={onSectionSettings} className="flex w-full items-center gap-3 rounded-2xl border border-border p-4 text-left transition hover:border-foreground/30">
        <Settings2 className="h-5 w-5 text-muted-foreground" />
        <span className="flex-1"><span className="block text-[15px] font-semibold">Ydelser på forsiden</span><span className="block text-[13px] text-muted-foreground">Overskrift, tekst og udseende</span></span>
        <ChevronRight className="h-5 w-5 text-muted-foreground" />
      </button>
    </div>
  );
}

function ServiceEditor({ site, item, index, count, upload, setItems, onBack, onMove, onRemove }: { site: Site; item: SectionItem; index: number; count: number; upload: UploadImage; setItems: (fn: (items: SectionItem[]) => SectionItem[]) => void; onBack: () => void; onMove: (to: number) => void; onRemove: () => void }) {
  const set = (patch: Partial<SectionItem>) => setItems((list) => list.map((x, j) => (j === index ? { ...x, ...patch } : x)));
  const faq = item.faq ?? [];
  const setFaq = (next: SectionItem[]) => set({ faq: next });
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Alle ydelser
        </button>
        <Button variant="ghost" size="icon" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label="Flyt op"><ArrowUp className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label="Flyt ned"><ArrowDown className="h-4 w-4" /></Button>
      </div>

      <Field label="Navn på ydelsen"><Input value={item.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      <Field label="Kort tekst (vises på forsiden)"><Textarea rows={2} value={item.text} onChange={(e) => set({ text: e.target.value })} /></Field>
      <Field label="Billede">
        <ImagePicker value={item.image ?? ""} photo emptyHint="Uden billede bruges topbilledet fra forsiden." onChange={(image) => set({ image })} upload={upload} />
      </Field>

      <div className="space-y-5 border-t border-border pt-5">
        <h3 className="text-[15px] font-semibold">Ydelsens egen side</h3>
        <Field label="Indledning øverst"><Textarea rows={2} value={item.intro ?? ""} placeholder={item.text} onChange={(e) => set({ intro: e.target.value })} /></Field>
        <Field label="Det får du (ét punkt pr. linje)"><Textarea rows={4} value={(item.points ?? []).join("\n")} placeholder={"Fx Gratis første samtale\nFast pris"} onChange={(e) => set({ points: e.target.value.split("\n") })} /></Field>
        <Field label="Mere om ydelsen"><Textarea rows={5} value={item.details ?? ""} onChange={(e) => set({ details: e.target.value })} /></Field>
        <Field label="Spørgsmål og svar">
          <ItemList
            items={faq}
            onChange={setFaq}
            fresh={() => ({ title: "", text: "" })}
            addLabel="Tilføj spørgsmål"
            empty="Uden egne spørgsmål viser siden dem fra forsiden."
            summary={(q) => ({ title: q.title, text: q.text })}
            render={(q, up) => (
              <>
                <Field label="Spørgsmål"><Input value={q.title} onChange={(e) => up({ title: e.target.value })} /></Field>
                <Field label="Svar"><Textarea rows={3} value={q.text} onChange={(e) => up({ text: e.target.value })} /></Field>
              </>
            )}
          />
        </Field>
      </div>

      <Button variant="ghost" className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onRemove}><Trash2 className="h-4 w-4" /> Slet ydelsen</Button>
    </div>
  );
}
