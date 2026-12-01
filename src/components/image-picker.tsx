import { useRef, useState, type DragEvent } from "react";
import { ArrowLeft, Images, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { StockPicker, useStock } from "@/components/stock-picker";

export type UploadImage = (file: File) => Promise<string>;

function useUploader(upload: UploadImage) {
  const [busy, setBusy] = useState(0);
  const run = async (files: File[], onDone: (url: string) => void) => {
    for (const f of files) {
      setBusy((n) => n + 1);
      try {
        onDone(await upload(f));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Billedet kunne ikke uploades.");
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };
  return { busy: busy > 0, run };
}

export function DropZone({ multiple, busy, onFiles, label }: { multiple?: boolean; busy: boolean; onFiles: (f: File[]) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFiles(Array.from(e.dataTransfer.files));
  };
  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      disabled={busy}
      className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-3 py-5 text-center text-sm transition ${over ? "border-primary bg-primary/5" : "border-border hover:border-foreground/30"}`}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <ImagePlus className="h-5 w-5 text-muted-foreground" />}
      <span className="font-semibold">{busy ? "Uploader…" : label}</span>
      <span className="text-xs text-muted-foreground">Træk billeder hertil eller klik. JPG, PNG, WebP eller HEIC.</span>
      <input ref={input} type="file" accept="image/*" multiple={multiple} className="hidden" onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    </button>
  );
}

// One photo for a section (hero, om os …). Empty = the site's generated graphics.
function StockButton({ multiple, max, onPick }: { multiple?: boolean; max?: number; onPick: (urls: string[]) => void }) {
  const stock = useStock();
  const [open, setOpen] = useState(false);
  if (!stock.enabled) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm font-semibold transition hover:border-foreground/30">
        <Images className="h-4 w-4" /> Vælg fra fotobank
      </button>
      <StockPicker open={open} onOpenChange={setOpen} multiple={multiple} max={max} onPick={(p) => onPick(p.map((x) => x.url))} />
    </>
  );
}

// photo: a section photo (fotobank allowed; without one the site shows icons). Otherwise a logo.
export function ImagePicker({ value, photo, emptyHint, onChange, upload }: { value: string; photo?: boolean; emptyHint?: string; onChange: (url: string) => void; upload: UploadImage }) {
  const { busy, run } = useUploader(upload);
  return (
    <div className="space-y-2">
      {value && <img src={value} alt="" className={`aspect-video w-full rounded-md ${photo ? "object-cover" : "bg-secondary object-contain p-4"}`} />}
      {photo && !value && emptyHint && <p className="text-xs text-muted-foreground">{emptyHint}</p>}
      <DropZone busy={busy} label={value ? "Skift billede" : "Upload billede"} onFiles={(f) => f[0] && run([f[0]], onChange)} />
      {photo && <StockButton onPick={(u) => u[0] && onChange(u[0])} />}
      {value && <button type="button" className="text-xs font-semibold text-muted-foreground hover:text-foreground" onClick={() => onChange("")}>{photo ? "Fjern billedet" : "Fjern"}</button>}
    </div>
  );
}

// Several photos (galleri). Order is the order on the site; the arrow moves one forward.
export function GalleryPicker({ images, onChange, upload, max = 24 }: { images: string[]; onChange: (images: string[]) => void; upload: UploadImage; max?: number }) {
  const { busy, run } = useUploader(upload);
  // Collect uploads into the latest list, also when several finish one after another.
  const latest = useRef(images);
  latest.current = images;
  const add = (files: File[]) => {
    const room = max - latest.current.length;
    if (room <= 0) return toast.error(`Galleriet kan have op til ${max} billeder.`);
    if (files.length > room) toast.message(`Kun de første ${room} billeder blev tilføjet.`);
    return run(files.slice(0, room), (url) => {
      latest.current = [...latest.current, url];
      onChange(latest.current);
    });
  };
  const move = (i: number) => onChange(images.map((x, j) => (j === i - 1 ? images[i]! : j === i ? images[i - 1]! : x)));
  return (
    <div className="space-y-3">
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((src, i) => (
            <div key={`${src.slice(-24)}-${i}`} className="group relative">
              <img src={src} alt="" className="aspect-square w-full rounded-md object-cover" />
              <div className="absolute right-1 top-1 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                {i > 0 && <button type="button" aria-label="Flyt frem" onClick={() => move(i)} className="grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><ArrowLeft className="h-3.5 w-3.5" /></button>}
                <button type="button" aria-label="Fjern billede" onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"><X className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <DropZone multiple busy={busy} label="Tilføj billeder" onFiles={add} />
      <StockButton multiple max={Math.max(1, max - images.length)} onPick={(urls) => { latest.current = [...latest.current, ...urls].slice(0, max); onChange(latest.current); }} />
      {!images.length && <p className="text-xs text-muted-foreground">Galleriet vises først på siden, når der er billeder i det.</p>}
    </div>
  );
}
