import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { ExternalLink, Images, X } from "lucide-react";
import { toast } from "sonner";
import { Badge, PageHeader, Panel } from "@/components/admin/ui";
import { FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminGetSettings, adminTestAi, adminTestStock, adminWarmCardPhotos, adminUpdateSetting } from "@/functions/admin";
import { getPublicConfig } from "@/functions/public";
import { StockContext, StockPicker } from "@/components/stock-picker";
import { TEMPLATES, type TemplateOverrides } from "@/lib/site";
import { GENES, HERO_LABELS, SERVICES_LABELS } from "@/lib/design/dna";

export const Route = createFileRoute("/admin/_app/skabeloner")({
  head: () => ({ meta: [{ title: "Skabeloner – NemWeb admin" }] }),
  loader: async () => {
    const [settings, config] = await Promise.all([adminGetSettings(), getPublicConfig()]);
    return { overrides: settings.values["templates.overrides"], stock: config.stockPhotos };
  },
  component: TemplatesAdmin,
});

const SECTION_LABELS = ["Topsektion", "Ydelser", "Om os", "Galleri", "Anmeldelser", "Priser", "Opfordring", "Kontakt"];

// Services are edited as "Titel | tekst", one per line.
const servicesToText = (s: { title: string; text: string }[]) => s.map((x) => `${x.title} | ${x.text}`).join("\n");
const textToServices = (t: string) =>
  t
    .split("\n")
    .map((l) => l.split("|").map((p) => p.trim()))
    .filter(([title]) => !!title)
    .map(([title, text]) => ({ title: title!, text: text ?? "" }));

function TemplatesAdmin() {
  const { overrides: saved, stock } = Route.useLoaderData();
  const router = useRouter();
  const [overrides, setOverrides] = useState<TemplateOverrides>(saved);
  const [error, setError] = useState<string | null>(null);
  const edit = (id: string, patch: Partial<TemplateOverrides[string]>) => setOverrides((o) => ({ ...o, [id]: { enabled: o[id]?.enabled ?? true, ...o[id], ...patch } }));

  const save = async () => {
    const res = await adminUpdateSetting({ data: { key: "templates.overrides", value: overrides } });
    if (!res.ok) return setError(res.error);
    setError(null);
    toast.success("Skabelonerne er gemt.");
    router.invalidate();
  };

  return (
    <>
      <PageHeader
        title="Skabeloner"
        description="Hver branche har en skabelon med standardtekster. Selve designet sammensættes af designmotoren for hver kunde. Ændringer gælder for nye sites."
        actions={
          <>
            <Button variant="outline" size="sm" asChild><a href="/skabeloner" target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Se skabelonsiden</a></Button>
            <Button size="sm" onClick={save}>Gem ændringer</Button>
          </>
        }
      />
      {error && <div className="mb-4"><FormError>{error}</FormError></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <StockCheck />
        <AiCheck />
      </div>
      <Panel title="Sektioner og designvarianter" className="mb-4">
        <div className="grid gap-4 p-4 text-[14px] md:grid-cols-3">
          <div><div className="mb-1 font-medium">Sektioner</div><p className="text-muted-foreground">{SECTION_LABELS.join(", ")}</p></div>
          <div><div className="mb-1 font-medium">Topsektioner ({Object.keys(HERO_LABELS).length})</div><p className="text-muted-foreground">{Object.values(HERO_LABELS).join(", ")}</p></div>
          <div><div className="mb-1 font-medium">Ydelses-layouts ({Object.keys(SERVICES_LABELS).length})</div><p className="text-muted-foreground">{Object.values(SERVICES_LABELS).join(", ")}</p></div>
          <p className="text-muted-foreground md:col-span-3">Designmotoren har {Object.keys(GENES).length} designvalg (gener). Varianterne vedligeholdes i koden (src/lib/design og src/components/site-renderer.tsx), så de altid er testet.</p>
        </div>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        {TEMPLATES.map((t) => {
          const o = overrides[t.id];
          const enabled = o?.enabled !== false;
          return (
            <Panel key={t.id} title={`${t.name} · ${t.industry}`} actions={enabled ? <Badge tone="good">Synlig</Badge> : <Badge>Skjult</Badge>}>
              <div className="space-y-3 p-4">
                <label className="flex items-center justify-between gap-3 text-[14px]">Vis på skabelonsiden <Switch aria-label={`Vis ${t.name} på skabelonsiden`} checked={enabled} onCheckedChange={(v) => edit(t.id, { enabled: v })} /></label>
                <div className="space-y-1">
                  <Label htmlFor={`tl-${t.id}`}>Overskrifter til topsektionen (én pr. linje)</Label>
                  <Textarea id={`tl-${t.id}`} rows={3} value={(o?.taglines ?? t.taglines).join("\n")} onChange={(e) => edit(t.id, { taglines: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
                </div>
                <TemplatePhotos industry={t.id} stock={stock} photos={o?.photos ?? []} onChange={(photos) => edit(t.id, { photos })} />
                <div className="space-y-1">
                  <Label htmlFor={`sv-${t.id}`}>Standardydelser ("Titel | tekst", én pr. linje)</Label>
                  <Textarea id={`sv-${t.id}`} rows={4} className="font-mono text-[13px]" value={servicesToText(o?.services ?? t.services)} onChange={(e) => edit(t.id, { services: textToServices(e.target.value) })} />
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

type Photo = NonNullable<TemplateOverrides[string]["photos"]>[number];

// Stock photos for the industry: used in the template gallery and in new sites until the
// customer adds their own.
// Asks Unsplash once and shows its own answer, so a wrong or missing key is easy to spot.
function StockCheck() {
  const [res, setRes] = useState<Awaited<ReturnType<typeof adminTestStock>> | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setRes(await adminTestStock().catch(() => ({ configured: false, message: "Testen kunne ikke køres." })));
    setBusy(false);
  };
  return (
    <Panel title="Fotobank (Unsplash)" className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 text-[14px]">
        <div className="min-w-0 flex-1 space-y-1">
          {!res && <p className="text-muted-foreground">Test om serveren kan hente billeder fra Unsplash.</p>}
          {res && (
            <>
              <p className={res.ok ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}>{res.message}</p>
              <p className="text-muted-foreground">
                {res.configured ? `Nøgle: ${res.keyHint}` : "Ingen nøgle."}
                {res.status !== undefined && ` · Svar: ${res.status}`}
                {res.remaining != null && ` · ${res.remaining} af ${res.limit} forespørgsler tilbage denne time`}
              </p>
            </>
          )}
        </div>
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? "Tester…" : "Test fotobanken"}</Button>
      </div>
      <CardPhotos />
    </Panel>
  );
}

// The photos on the wizard's area and trade cards: fetched once, then kept.
function CardPhotos() {
  const [res, setRes] = useState<{ have: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setRes(await adminWarmCardPhotos().catch(() => null));
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border p-4 text-[14px]">
      <p className="min-w-0 flex-1 text-muted-foreground">
        {res ? `${res.have} af ${res.total} brancher og fag i opstartsguiden har billede.${res.have < res.total ? " Der hentes højst 20 i timen; tryk igen senere for flere." : ""}` : "Billeder til brancher og fag i opstartsguiden hentes, første gang nogen ser dem. Hent dem på forhånd her."}
      </p>
      <Button size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? "Henter…" : "Hent branchebilleder"}</Button>
    </div>
  );
}

function AiCheck() {
  const [res, setRes] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setRes(await adminTestAi().catch(() => ({ ok: false, message: "Testen kunne ikke køres." })));
    setBusy(false);
  };
  return (
    <Panel title="AI-tekster (Claude)" className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-4 p-4 text-[14px]">
        <p className={`min-w-0 flex-1 ${!res ? "text-muted-foreground" : res.ok ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}`}>{res ? res.message : "Test om serveren kan skrive tekster med Claude. Koster under en øre."}</p>
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>{busy ? "Tester…" : "Test AI"}</Button>
      </div>
    </Panel>
  );
}

function TemplatePhotos({ industry, stock, photos, onChange }: { industry: string; stock: boolean; photos: Photo[]; onChange: (p: Photo[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label>Billeder (bruges i skabelonerne og i nye sider uden egne billeder)</Label>
      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <figure key={p.url} className="relative overflow-hidden rounded-md">
              <img src={p.url.replace("w=1600", "w=400")} alt="" className="aspect-[4/3] w-full object-cover" />
              <figcaption className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1.5 py-0.5 text-[10px] text-white">{i === 0 ? "Top · " : i === 1 ? "Om os · " : ""}{p.credit.name}</figcaption>
              <button type="button" aria-label="Fjern billede" onClick={() => onChange(photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white"><X className="h-3 w-3" /></button>
            </figure>
          ))}
        </div>
      )}
      {stock ? (
        <>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} disabled={photos.length >= 6}><Images className="h-4 w-4" /> Vælg fra fotobank ({photos.length}/6)</Button>
          <StockContext.Provider value={{ enabled: true, industry, onPicked: () => {} }}>
            <StockPicker open={open} onOpenChange={setOpen} multiple suggest={photos.length ? 0 : 4} max={6 - photos.length} onPick={(p) => onChange([...photos, ...p].slice(0, 6))} />
          </StockContext.Provider>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">Sæt UNSPLASH_ACCESS_KEY for at bruge fotobanken.</p>
      )}
    </div>
  );
}
