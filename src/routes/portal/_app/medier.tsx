import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropZone } from "@/components/image-picker";
import { portalDeleteMedia, portalMedia, portalUploadImage } from "@/functions/portal";
import { blobToBase64, compressImage } from "@/lib/image";

export const Route = createFileRoute("/portal/_app/medier")({
  loader: () => portalMedia(),
  head: () => ({ meta: [{ title: "Mediebibliotek – NemWeb" }] }),
  component: Media,
});

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

function Media() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const upload = async (files: File[]) => {
    setBusy(true);
    for (const file of files) {
      try {
        const { blob, width, height } = await compressImage(file);
        const res = await portalUploadImage({ data: { data: await blobToBase64(blob), width, height } });
        if (!res.ok) toast.error(res.error);
      } catch {
        toast.error(`${file.name} kunne ikke uploades.`);
      }
    }
    setBusy(false);
    router.invalidate();
  };
  const remove = async (id: string) => {
    const res = await portalDeleteMedia({ data: { id } });
    if (!res.ok) return void toast.error(res.error);
    toast.success("Billedet er slettet.");
    router.invalidate();
  };
  return (
    <div className="container-page py-10">
      <h1 className="font-display text-3xl">Mediebibliotek</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Billeder, du har uploadet til din hjemmeside. Du sætter dem på siden i Redigér side. Billeder fra fotobanken ligger hos Unsplash og vises ikke her.</p>
      <div className="mt-6 max-w-xl"><DropZone busy={busy} label="Upload billeder" multiple onFiles={(f) => void upload(f)} /></div>
      <p className="mt-3 text-[13px] text-muted-foreground">{d.count} af {d.maxCount} billeder · {mb(d.bytes)} af {mb(d.maxBytes)} brugt</p>
      {d.images.length ? (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {d.images.map((img) => (
            <figure key={img.id} className="overflow-hidden rounded-2xl border border-border bg-card">
              <img src={img.url} alt="" loading="lazy" className="aspect-[4/3] w-full bg-secondary object-cover" />
              <figcaption className="space-y-2 p-3 text-[13px]">
                <p className="text-muted-foreground">{img.usedOn.length ? `Bruges på ${img.usedOn.join(", ")}` : "Bruges ikke"}{img.width ? ` · ${img.width}×${img.height}` : ""}</p>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(new URL(img.url, location.href).href); toast.success("Linket er kopieret."); }}><Copy className="h-3.5 w-3.5" /> Kopiér link</Button>
                  {!img.usedOn.length && <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void remove(img.id)}><Trash2 className="h-3.5 w-3.5" /> Slet</Button>}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <p className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">Du har ikke uploadet billeder endnu.</p>
      )}
    </div>
  );
}
