import { createContext, useContext, useEffect, useState, type FormEvent } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { searchStockPhotos, trackStockDownload } from "@/functions/public";
import type { PhotoCredit } from "@/lib/site";

export interface PickedPhoto {
  url: string;
  credit: PhotoCredit;
}

// Set by the editor and the wizard: whether the photo bank is on, which industry to
// start from, and where to remember the photographer credits.
export interface StockSettings {
  enabled: boolean;
  industry: string;
  onPicked: (photos: PickedPhoto[]) => void;
}
export const StockContext = createContext<StockSettings>({ enabled: false, industry: "", onPicked: () => {} });
export const useStock = () => useContext(StockContext);

type Photo = Extract<Awaited<ReturnType<typeof searchStockPhotos>>, { ok: true }>["photos"][number];

// `suggest`: tick the first N results as a suggestion; the customer still confirms.
export function StockPicker({ open, onOpenChange, multiple, max = 12, suggest = 0, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; multiple?: boolean | undefined; max?: number | undefined; suggest?: number | undefined; onPick: (photos: PickedPhoto[]) => void }) {
  const { industry, onPicked } = useStock();
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Photo[]>([]);

  const run = async (q: string, p: number) => {
    setBusy(true);
    setError(null);
    const res = await searchStockPhotos({ data: { query: q || undefined, industry, page: p } }).catch(() => ({ ok: false as const, error: "Fotobanken svarede ikke." }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setShown(res.query);
    setPhotos((cur) => (p === 1 ? res.photos : [...cur, ...res.photos]));
    if (p === 1 && suggest && !q) setChosen(res.photos.slice(0, Math.min(suggest, max)));
    setPage(p);
  };
  useEffect(() => {
    if (open && (!photos.length || suggest)) void run("", 1);
    if (!open) setChosen([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const finish = (list: Photo[]) => {
    const picked = list.map((p) => ({ url: p.url, credit: p.credit }));
    // Tells Unsplash the photo was used; never blocks the customer.
    for (const p of list) void trackStockDownload({ data: { downloadLocation: p.downloadLocation } }).catch(() => {});
    onPicked(picked);
    onPick(picked);
    onOpenChange(false);
  };
  const toggle = (p: Photo) => {
    if (!multiple) return finish([p]);
    setChosen((c) => (c.some((x) => x.id === p.id) ? c.filter((x) => x.id !== p.id) : c.length >= max ? c : [...c, p]));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(query, 1);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle>Vælg billeder fra fotobanken</DialogTitle>
          <DialogDescription>{suggest ? "Vi har sat kryds ved nogle forslag til jeres branche. Ret valget, og tryk Tilføj." : "Gratis billeder fra Unsplash."} Fotografens navn vises diskret nederst på jeres side.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={shown ? `Søger nu på "${shown}". Engelske ord giver flest resultater.` : "Søg, fx hair salon, coffee, carpenter"} className="pl-9" aria-label="Søg i fotobanken" />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>Søg</Button>
        </form>
        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {photos.map((p) => {
              const on = chosen.some((x) => x.id === p.id);
              return (
                <button key={p.id} type="button" onClick={() => toggle(p)} aria-pressed={on} className={`group relative overflow-hidden rounded-lg text-left ${on ? "ring-4 ring-primary" : ""}`} style={{ background: p.color }}>
                  <img src={p.thumb} alt={p.alt} loading="lazy" className="aspect-[4/3] w-full object-cover transition group-hover:scale-[1.03]" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-1.5 pt-5 text-[11px] text-white">Foto: {p.credit.name}</span>
                  {on && <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="h-4 w-4" /></span>}
                </button>
              );
            })}
          </div>
          {busy && <div className="grid place-items-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
          {!busy && photos.length > 0 && <div className="py-4 text-center"><Button variant="ghost" onClick={() => run(query, page + 1)}>Vis flere</Button></div>}
          {!busy && !photos.length && !error && <p className="py-8 text-center text-sm text-muted-foreground">Ingen billeder fundet. Prøv et andet ord, gerne på engelsk.</p>}
        </div>
        {multiple && (
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="text-sm text-muted-foreground">{chosen.length} valgt{max ? ` (højst ${max})` : ""}</span>
            <Button onClick={() => finish(chosen)} disabled={!chosen.length}>Tilføj {chosen.length || ""} billeder</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
