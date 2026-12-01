import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { portalDeleteReview, portalImportGoogleReviews, portalListReviews, portalMoveReview, portalSaveReview } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/anmeldelser")({
  validateSearch: z.object({ site: z.string().optional() }),
  loaderDeps: ({ search }) => ({ site: search.site }),
  loader: ({ deps }) => portalListReviews({ data: { siteId: deps.site } }),
  head: () => ({ meta: [{ title: "Anmeldelser – NemWeb" }] }),
  component: Reviews,
});

type Item = Awaited<ReturnType<typeof portalListReviews>>["reviews"][number];

function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Antal stjerner">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} stjerner`} onClick={() => onChange(n)} className="text-amber-500">
          <Star className="h-6 w-6" fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </div>
  );
}

function Reviews() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const nav = useNavigate();
  const [editing, setEditing] = useState<Item | null>(null);
  const [rating, setRating] = useState(5);
  const [placeId, setPlaceId] = useState(d.current?.googlePlaceId ?? "");
  const siteId = d.current?.id;
  const refresh = () => router.invalidate();

  if (!siteId)
    return (
      <div className="container-page py-10">
        <h1 className="font-display text-3xl">Anmeldelser</h1>
        <p className="mt-2 text-muted-foreground">Lav først en hjemmeside, så kan du tilføje anmeldelser til den.</p>
      </div>
    );

  const startEdit = (r: Item | null) => {
    setEditing(r);
    setRating(r?.rating ?? 5);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    try {
      await portalSaveReview({
        data: {
          siteId,
          review: { id: editing?.id, author: String(f.get("author")), text: String(f.get("text")), rating, date: String(f.get("date")) || null, hidden: editing?.hidden ?? false },
        },
      });
      toast.success(editing ? "Anmeldelsen er opdateret." : "Anmeldelsen er tilføjet.");
      form.reset();
      startEdit(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kunne ikke gemme.");
    }
  };

  const toggleHidden = async (r: Item) => {
    await portalSaveReview({ data: { siteId, review: { id: r.id, author: r.author, text: r.text, rating: r.rating, date: r.date ?? null, hidden: !r.hidden } } });
    refresh();
  };
  const remove = async (r: Item) => {
    if (!confirm(`Slet anmeldelsen fra ${r.author}?`)) return;
    await portalDeleteReview({ data: { siteId, id: r.id } });
    refresh();
  };
  const move = async (r: Item, dir: -1 | 1) => {
    await portalMoveReview({ data: { siteId, id: r.id, dir } });
    refresh();
  };
  const importGoogle = async () => {
    const res = await portalImportGoogleReviews({ data: { siteId, placeId } });
    if (res.ok) toast.success(`${res.count} anmeldelser hentet fra Google.`);
    else toast.error(res.error);
    refresh();
  };

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Anmeldelser</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Anmeldelserne vises i sektionen "Anmeldelser" på din hjemmeside. Udseendet (karrusel, gitter eller fremhævet citat) vælger du i editoren under Design.</p>
        </div>
        {d.sites.length > 1 && (
          <select className="rounded-lg border border-border bg-card px-3 py-2 text-sm" value={siteId} onChange={(e) => nav({ to: "/portal/anmeldelser", search: { site: e.target.value } })} aria-label="Vælg hjemmeside">
            {d.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {d.reviews.map((r, i) => (
            <div key={r.id} className={`rounded-2xl border border-border bg-card p-5 ${r.hidden ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex text-amber-500">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className="h-4 w-4" fill={n <= r.rating ? "currentColor" : "none"} />)}</span>
                    <span className="font-semibold">{r.author}</span>
                    {r.source === "google" && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">Google</span>}
                    {r.hidden && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold">Skjult</span>}
                  </div>
                  {r.date && <p className="mt-0.5 text-[12px] text-muted-foreground">{new Date(r.date).toLocaleDateString("da-DK")}</p>}
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="ghost" aria-label="Flyt op" disabled={i === 0} onClick={() => move(r, -1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label="Flyt ned" disabled={i === d.reviews.length - 1} onClick={() => move(r, 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" aria-label={r.hidden ? "Vis på siden" : "Skjul på siden"} onClick={() => toggleHidden(r)}>{r.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
                  {r.source === "manual" && <Button size="icon" variant="ghost" aria-label="Redigér" onClick={() => startEdit(r)}><Pencil className="h-4 w-4" /></Button>}
                  <Button size="icon" variant="ghost" aria-label="Slet" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <p className="mt-3 text-[15px]">“{r.text}”</p>
            </div>
          ))}
          {!d.reviews.length && <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">Ingen anmeldelser endnu. Tilføj den første til højre.</p>}
        </div>

        <div className="space-y-6">
          <form key={editing?.id ?? "new"} onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-display text-lg">{editing ? "Redigér anmeldelse" : "Tilføj anmeldelse"}</h2>
            <div><Label htmlFor="author">Navn</Label><Input id="author" name="author" required maxLength={120} defaultValue={editing?.author ?? ""} placeholder="Fx Sofie, Aarhus" /></div>
            <div><Label>Stjerner</Label><StarInput value={rating} onChange={setRating} /></div>
            <div><Label htmlFor="text">Anmeldelse</Label><Textarea id="text" name="text" required maxLength={2000} rows={4} defaultValue={editing?.text ?? ""} /></div>
            <div><Label htmlFor="date">Dato (valgfri)</Label><Input id="date" name="date" type="date" defaultValue={editing?.date ?? ""} /></div>
            <div className="flex gap-2">
              <Button type="submit">{editing ? "Gem" : "Tilføj"}</Button>
              {editing && <Button type="button" variant="ghost" onClick={() => startEdit(null)}>Annullér</Button>}
            </div>
            <p className="text-xs text-muted-foreground">Brug kun ægte anmeldelser fra rigtige kunder, som har sagt ja til, at de må vises.</p>
          </form>

          <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-display text-lg">Hent fra Google</h2>
            {d.googleEnabled ? (
              <>
                <p className="text-sm text-muted-foreground">Indsæt jeres Google Place ID. Google udleverer op til 5 anmeldelser, som vises med "via Google".</p>
                <Input value={placeId} onChange={(e) => setPlaceId(e.target.value)} placeholder="ChIJ…" aria-label="Google Place ID" />
                <Button variant="outline" disabled={placeId.trim().length < 10} onClick={importGoogle}>Hent anmeldelser</Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Import af jeres Google-anmeldelser kommer snart (med Google-modulet). Indtil da kan du skrive dem ind her.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
