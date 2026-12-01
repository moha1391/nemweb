import { Suspense, useDeferredValue, useMemo, useState } from "react";
import { Check, ChevronDown, FileText } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SiteRenderer } from "@/components/site-renderer";
import { ScaledPreview } from "@/components/scaled-preview";
import { newCustomPage, slugify, uid, type CustomPage, type Review, type Site } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { Field, ItemList } from "./fields";
import { DIVIDER_LABELS, ELEVATION_LABELS, NAV_LABELS, type Divider, SHAPE_RADIUS, type NavLayout, shapeOf, type Design, type DesignInput, type Shape } from "@/lib/design/dna";
import { PRESETS, PRESET_FILTERS, presetDesign, presetOf } from "@/lib/design/presets";
import { FONTS, googleFontsHref, type FontId } from "@/lib/design/fonts";
import { PALETTES, buildPalette, type PaletteId } from "@/lib/design/palette";
import { ART_STYLES, artDataUri, type ArtStyle } from "@/lib/design/art";
import { hexToOklch } from "@/lib/design/color";
import { createRng } from "@/lib/design/random";
import { SECTION_INFO, SECTION_PAGE } from "./content-panel";

type Update = (fn: (s: Site) => Site) => void;

const SHAPES: { id: Shape; label: string }[] = [
  { id: "sharp", label: "Skarpe" },
  { id: "soft", label: "Bløde" },
  { id: "round", label: "Runde" },
  { id: "pill", label: "Piller" },
];

// Loads a font pair for a preview without making the panel wait for it.
function FontCss({ id }: { id: FontId }) {
  return (
    <Suspense fallback={null}>
      <link rel="stylesheet" href={googleFontsHref(id)} precedence="default" />
    </Suspense>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div>
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const pick = (on: boolean) => (on ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-foreground/30");

/* ---------- Design: the whole look at once, shown on the customer's own page ---------- */

export function DesignPicker({ site, update, input, reviews }: { site: Site; update: Update; input: DesignInput; reviews?: Review[] | undefined }) {
  const t = site.theme;
  const [filter, setFilter] = useState<(typeof PRESET_FILTERS)[number]["id"]>("alle");
  const [fine, setFine] = useState(false);
  // The previews follow the page, but never hold up typing in it.
  const page = useDeferredValue(site);
  // The customer's own colour stays; the design changes layout, type and shapes.
  const own = { ...input, primary: t.primary };
  const designs = useMemo(
    () => Object.fromEntries(PRESETS.map((p) => [p.id, presetDesign(p, own, t.seed).design])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t.primary, t.seed, input.industry],
  );
  const current = presetOf(t);
  const shown = PRESETS.filter((p) => filter === "alle" || p.tags.includes(filter));
  const setTheme = (patch: Partial<Design>) => update((s) => ({ ...s, theme: { ...s.theme, ...patch } }));

  return (
    <div className="space-y-7">
      <div>
        <h2 className="font-display text-2xl font-bold">Vælg dit design</h2>
        <p className="mt-1 text-[15px] text-muted-foreground">Tryk på et billede. Hele siden skifter med det samme. Dine tekster, billeder og farver bliver.</p>
      </div>
      <div className="-mx-1 flex gap-1.5 no-scrollbar overflow-x-auto px-1 pb-1">
        {PRESET_FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition ${filter === f.id ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {shown.map((p) => {
          const on = current?.id === p.id;
          return (
            <button key={p.id} type="button" onClick={() => update((s) => ({ ...s, theme: designs[p.id]! }))} aria-pressed={on} aria-label={`Brug designet ${p.name}`} className={`group overflow-hidden rounded-2xl border-2 bg-card text-left transition ${on ? "border-primary" : "border-border hover:border-foreground/30"}`}>
              <div className="relative">
                <ScaledPreview height={820} className="pointer-events-none border-b border-border">
                  <SiteRenderer site={{ ...page, theme: designs[p.id]! }} reviews={reviews} />
                </ScaledPreview>
                {on && <span className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground shadow-card"><Check className="h-5 w-5" /></span>}
              </div>
              <div className="px-4 py-3">
                <div className="font-semibold">{p.name}</div>
                <div className="text-[13px] text-muted-foreground">{p.text}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-border">
        <button type="button" onClick={() => setFine((m) => !m)} className="flex w-full items-center justify-between px-4 py-3 text-[15px] font-semibold" aria-expanded={fine}>
          Finjuster designet <ChevronDown className={`h-4 w-4 transition ${fine ? "rotate-180" : ""}`} />
        </button>
        {fine && (
          <div className="space-y-7 border-t border-border p-4">
            <Group title="Skrifttype">
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(FONTS) as FontId[]).map((id) => {
                  const f = FONTS[id];
                  return (
                    <button key={id} type="button" onClick={() => setTheme({ font: id })} aria-pressed={t.font === id} className={`rounded-lg border px-2.5 py-2 text-left ${pick(t.font === id)}`}>
                      <FontCss id={id} />
                      <div className="truncate text-lg leading-tight" style={{ fontFamily: `"${f.head}"`, fontWeight: 700 }}>Overskrift</div>
                      <div className="truncate text-[11px] text-muted-foreground" style={{ fontFamily: `"${f.body}"` }}>{f.label}</div>
                    </button>
                  );
                })}
              </div>
            </Group>
            <Group title="Former" hint="Hjørner på knapper, billeder og kort.">
              <div className="grid grid-cols-4 gap-2">
                {SHAPES.map((sh) => (
                  <button key={sh.id} type="button" onClick={() => setTheme({ radius: SHAPE_RADIUS[sh.id] })} aria-pressed={shapeOf(t.radius) === sh.id} className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 text-[11px] font-medium ${pick(shapeOf(t.radius) === sh.id)}`}>
                    <span className="h-6 w-9 border-2 border-foreground/70" style={{ borderRadius: Math.min(SHAPE_RADIUS[sh.id], 14) }} />
                    {sh.label}
                  </button>
                ))}
              </div>
            </Group>
            <Group title="Overgange" hint="Hvor farvede sektioner møder sektionen over dem.">
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(DIVIDER_LABELS) as Divider[]).map((d) => {
                  const on = (t.divider ?? "none") === d;
                  return (
                    <button key={d} type="button" onClick={() => setTheme({ divider: d })} aria-pressed={on} className={`flex flex-col items-center gap-1.5 rounded-lg border p-2 text-[11px] font-medium ${pick(on)}`}>
                      <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="h-5 w-full text-foreground/60" aria-hidden="true">
                        <path d={d === "wave" ? "M0,46 C240,86 480,6 720,38 C960,70 1200,22 1440,42 L1440,80 L0,80 Z" : d === "curve" ? "M0,80 Q720,-6 1440,80 Z" : "M0,40 L1440,40 L1440,80 L0,80 Z"} fill="currentColor" />
                      </svg>
                      {DIVIDER_LABELS[d]}
                    </button>
                  );
                })}
              </div>
            </Group>
            <Group title="Grafik" hint="Bruges, hvor I ikke har billeder.">
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(ART_STYLES) as ArtStyle[]).map((a) => (
                  <button key={a} type="button" onClick={() => setTheme({ art: a })} aria-pressed={t.art === a} className={`overflow-hidden rounded-lg border text-left ${pick(t.art === a)}`}>
                    <img src={artDataUri(a, t, `${t.seed}|thumb`, 160, 90)} alt="" className="aspect-video w-full object-cover" />
                    <div className="truncate px-1.5 py-1 text-[11px] font-medium">{ART_STYLES[a]}</div>
                  </button>
                ))}
              </div>
            </Group>
            <Seg label="Luft mellem sektioner" value={t.density} options={{ airy: "Luftig", balanced: "Normal", compact: "Tæt" }} onChange={(v) => setTheme({ density: v })} />
            <Seg label="Overskrifter" value={t.headCase} options={{ normal: "Normal", upper: "VERSALER" }} onChange={(v) => setTheme({ headCase: v })} />
            <Seg label="Kort" value={t.elevation} options={ELEVATION_LABELS} onChange={(v) => setTheme({ elevation: v })} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Farver ---------- */

// Ready colour pairs: a main colour for buttons and a darker one for coloured bands.
const PAIRS: [string, string][] = [
  ["#0f9d6b", "#0d2b2a"],
  ["#1f4fd1", "#111827"],
  ["#e89ab0", "#3b1f2b"],
  ["#c8553d", "#2f3e46"],
  ["#c9a227", "#2a1f3d"],
  ["#2563eb", "#0f172a"],
  ["#c8102e", "#0b1f3a"],
  ["#f29d38", "#141414"],
  ["#2e7d32", "#1f2a22"],
  ["#7c3aed", "#1e1433"],
  ["#0f766e", "#132a2a"],
  ["#b5615a", "#2b2321"],
];

const HEX = /^#[0-9a-f]{6}$/i;

// A colour as a swatch (opens the picker) and its code, which can be typed or pasted.
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value);
  const [was, setWas] = useState(value);
  if (was !== value) {
    setWas(value);
    setText(value);
  }
  return (
    <div className="flex items-center gap-4">
      <span className="w-28 shrink-0 text-[15px] font-semibold">{label}</span>
      <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2">
        <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-black/10" style={{ background: value }}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Vælg ${label.toLowerCase()}`} />
        </span>
        <Input value={text} onChange={(e) => { setText(e.target.value); const v = e.target.value.trim(); if (HEX.test(v)) onChange(v.toLowerCase()); }} className="border-0 px-0 font-mono text-[15px] uppercase shadow-none focus-visible:ring-0" aria-label={`${label} som farvekode`} maxLength={7} />
      </label>
    </div>
  );
}

// Lighter and darker steps of a colour, for picking a nearby shade.
function shades(hex: string): string[] {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mix = (t: number, to: number) => {
    const c = (v: number) => Math.round(v + (to - v) * t).toString(16).padStart(2, "0");
    return `#${c(r)}${c(g)}${c(b)}`;
  };
  return [mix(0.25, 255), mix(0.55, 255), mix(0.85, 255), mix(0.55, 0), mix(0.75, 0)];
}

export function ColorsPanel({ site, update }: { site: Site; update: Update }) {
  const t = site.theme;
  const setTheme = (patch: Partial<Design>) => update((s) => ({ ...s, theme: { ...s.theme, ...patch } }));
  const hue = hexToOklch(t.primary) ?? { l: 0.6, c: 0.14, h: 250 };
  const palettes = useMemo(
    () => (Object.keys(PALETTES) as PaletteId[]).map((id) => ({ id, p: { ...buildPalette(id, { h: hue.h, c: Math.max(0.1, hue.c) }, createRng(`${t.seed}|${id}`)), palette: id } })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t.primary, t.seed],
  );
  const [more, setMore] = useState(false);
  return (
    <div className="space-y-8">
      <Group title="Farvepar" hint="Tryk på et par: hovedfarven bruges på knapper, den mørke på farvede bånd.">
        <div className="flex flex-wrap gap-3">
          {PAIRS.map(([a, b]) => {
            const on = t.primary.toLowerCase() === a && t.accent2.toLowerCase() === b;
            return (
              <button key={a + b} type="button" onClick={() => setTheme({ primary: a, accent2: b })} aria-pressed={on} aria-label={`Farvepar ${a} og ${b}`} className={`h-14 w-14 rounded-full border-2 transition hover:scale-105 ${on ? "border-foreground" : "border-transparent"}`} style={{ background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }} />
            );
          })}
        </div>
      </Group>
      <div className="space-y-3">
        <ColorField label="Hovedfarve" value={t.primary} onChange={(v) => setTheme({ primary: v })} />
        <div className="flex gap-2 pl-32">
          {shades(t.primary).map((c) => <button key={c} type="button" onClick={() => setTheme({ primary: c })} aria-label={`Brug ${c}`} className="h-8 w-8 rounded-lg border border-black/10" style={{ background: c }} />)}
        </div>
        <ColorField label="Mørk farve" value={t.accent2} onChange={(v) => setTheme({ accent2: v })} />
      </div>
      <Group title="Baggrund og stemning">
        <div className="grid grid-cols-3 gap-2">
          {palettes.map(({ id, p }) => (
            <button key={id} type="button" onClick={() => setTheme(p)} aria-pressed={t.palette === id} className={`overflow-hidden rounded-lg border text-left ${pick(t.palette === id)}`}>
              <div className="flex h-9 items-center gap-1 px-2" style={{ background: p.background }}>
                <span className="h-4 w-4 rounded-full" style={{ background: p.primary }} />
                <span className="h-4 w-4 rounded-full" style={{ background: p.accent2 }} />
                <span className="ml-auto h-1.5 w-5 rounded-full" style={{ background: p.foreground, opacity: 0.7 }} />
              </div>
              <div className="truncate bg-card px-2 py-1 text-[11px] font-medium">{PALETTES[id].label}</div>
            </button>
          ))}
        </div>
      </Group>
      <div>
        <button type="button" onClick={() => setMore((m) => !m)} className="flex w-full items-center justify-between text-[15px] font-semibold" aria-expanded={more}>
          Enkelte farver <ChevronDown className={`h-4 w-4 transition ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div className="mt-4 space-y-3">
            <ColorField label="Baggrund" value={t.background} onChange={(v) => setTheme({ background: v })} />
            <ColorField label="Tekst" value={t.foreground} onChange={(v) => setTheme({ foreground: v })} />
            <ColorField label="Flader" value={t.surface} onChange={(v) => setTheme({ surface: v })} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Menu ---------- */

// The customer's own pages, in the order they come in the menu (after the front page's parts).
function syncPages(s: Site, next: CustomPage[]): Site {
  const entries = next.map((cp) => {
    const e = s.pages.find((p) => p.pageId === cp.id);
    return e ? { ...e, title: cp.title } : { id: uid(), title: cp.title, enabled: true, pageId: cp.id };
  });
  return { ...s, customPages: next, pages: [...s.pages.filter((p) => !p.pageId), ...entries] };
}

export function MenuPanel({ site, update, onAddPage, onOpenPage, onRemovePage }: { site: Site; update: Update; onAddPage?: (title: string) => void; onOpenPage?: (id: string) => void; onRemovePage?: (id: string) => void }) {
  const t = site.theme;
  const own = site.customPages ?? [];
  const taken = (slug: string, id: string) => own.some((p) => p.id !== id && p.slug === slug) || !!site.sections.find((x) => x.type === "services")?.items?.some((it) => slugify(it.title) === slug);
  const setOwn = (next: CustomPage[]) => {
    for (const p of own) if (!next.some((x) => x.id === p.id)) onRemovePage?.(p.id);
    update((s) => syncPages(s, next));
  };
  // One menu item per kind of section that can have one, in page order.
  const items = site.sections.filter((s, i, all) => SECTION_PAGE[s.type] && all.findIndex((x) => x.type === s.type) === i);
  const setInMenu = (title: string, on: boolean) =>
    update((s) => {
      const exists = s.pages.some((p) => p.title === title);
      return { ...s, pages: exists ? s.pages.map((p) => (p.title === title ? { ...p, enabled: on } : p)) : [...s.pages, { id: crypto.randomUUID().slice(0, 8), title, enabled: on }] };
    });
  return (
    <div className="space-y-8">
      <Group title="Menuens udseende" hint="Topmenuen på computer. På mobil er der altid en menuknap og en Ring/Kontakt-bjælke.">
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(NAV_LABELS) as NavLayout[]).map((n) => {
            const on = (t.navLayout ?? "bar") === n;
            return (
              <button key={n} type="button" onClick={() => update((s) => ({ ...s, theme: { ...s.theme, navLayout: n } }))} aria-pressed={on} className={`flex flex-col gap-2 rounded-xl border p-3 text-left text-[13px] font-medium ${pick(on)}`}>
                <NavThumb layout={n} />
                {NAV_LABELS[n]}
              </button>
            );
          })}
        </div>
      </Group>
      <Group title="Punkter i menuen" hint="Vælg, hvilke dele af siden menuen fører til.">
        <ul className="divide-y divide-border rounded-xl border border-border">
          {items.map((s) => {
            const title = SECTION_PAGE[s.type]!;
            const on = !!site.pages.find((p) => p.title === title)?.enabled;
            const Icon = SECTION_INFO[s.type].icon;
            return (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-[15px]">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">{title}</span>
                  <Switch checked={on} onCheckedChange={(v) => setInMenu(title, v)} aria-label={`Vis ${title} i menuen`} />
                </label>
              </li>
            );
          })}
        </ul>
      </Group>
      <Group title="Sider" hint="Jeres egne sider, fx Menukort eller Om os. Hver side har sine egne afsnit og kan vises i menuen.">
        <ItemList<CustomPage>
          items={own}
          max={20}
          onChange={setOwn}
          fresh={() => newCustomPage(site, own.some((p) => p.title === "Ny side") ? `Ny side ${own.length + 1}` : "Ny side")}
          addLabel="Opret side"
          empty="Ingen egne sider endnu."
          summary={(p) => ({ title: p.title, text: `/${p.slug}${site.pages.find((e) => e.pageId === p.id)?.enabled ? " · i menuen" : ""}`, icon: <FileText className="h-5 w-5" /> })}
          render={(p, up) => {
            const entry = site.pages.find((e) => e.pageId === p.id);
            return (
              <>
                <Field label="Navn (i menuen)"><Input value={p.title} maxLength={60} onChange={(e) => up({ title: e.target.value })} /></Field>
                <Field label="Adresse" hint={taken(p.slug, p.id) ? "Adressen bruges af en anden side. Vælg en anden." : "Små bogstaver, tal og bindestreg."}>
                  <Input value={p.slug} maxLength={60} onChange={(e) => up({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} onBlur={(e) => { const v = slugify(e.target.value || p.title); up({ slug: taken(v, p.id) ? `${v}-${p.id.slice(0, 4)}` : v }); }} />
                </Field>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-[14px]">
                  <span className="font-semibold">Vis i menuen</span>
                  <Switch checked={entry?.enabled ?? false} onCheckedChange={(on) => update((s) => ({ ...s, pages: s.pages.map((e) => (e.pageId === p.id ? { ...e, enabled: on } : e)) }))} />
                </label>
                {onOpenPage && <Button size="sm" variant="outline" onClick={() => onOpenPage(p.id)}>Ret siden</Button>}
              </>
            );
          }}
        />
        {own.length === 0 && onAddPage && <p className="text-[12px] text-muted-foreground">Du kan også oprette en side under Skift side øverst.</p>}
      </Group>
    </div>
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[13px] font-semibold text-muted-foreground">{label}</div>
      <div className="flex rounded-lg bg-secondary p-0.5">
        {(Object.entries(options) as [T, string][]).map(([k, l]) => (
          <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k} className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium ${value === k ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{l}</button>
        ))}
      </div>
    </div>
  );
}

// A tiny drawing of each menu variant: bars for links, a dot for the logo.
function NavThumb({ layout }: { layout: NavLayout }) {
  const bar = "h-1 w-3 rounded-full bg-foreground/40";
  const logo = "h-1.5 w-4 rounded-full bg-foreground/80";
  return (
    <span className="flex h-12 flex-col justify-start gap-1 rounded-md bg-secondary p-2">
      {layout === "topbar" && <span className="h-1.5 w-full rounded-sm bg-foreground/70" />}
      <span className={`flex items-center justify-between gap-1 ${layout === "floating" ? "rounded-full border border-foreground/30 bg-card px-1.5 py-1" : "py-0.5"}`}>
        {layout === "centered" ? (
          <><span className="flex gap-0.5"><span className={bar} /><span className={bar} /></span><span className={logo} /><span className="flex gap-0.5"><span className={bar} /><span className={bar} /></span></>
        ) : (
          <><span className={logo} /><span className="flex gap-0.5"><span className={bar} /><span className={bar} /><span className={bar} /></span><span className="h-1.5 w-3 rounded-full bg-primary" /></>
        )}
      </span>
    </span>
  );
}
