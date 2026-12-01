import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, FileText, Trash2, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleCheck, ExternalLink, Eye, EyeOff, LayoutList, Loader2, Monitor, Plus, Redo2, Search, Smartphone, Sparkles, Undo2, X, AlertTriangle, type LucideIcon, LayoutTemplate, Images, ListChecks, MessageSquareQuote, CreditCard, Scale, CircleHelp, Megaphone, AlignLeft, Image as ImageIcon, ListOrdered, MousePointerClick, Moon, Building2, Menu as MenuIcon, Palette, Wrench, GalleryHorizontalEnd as GalleryIcon, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { GalleryPicker, ImagePicker } from "@/components/image-picker";
import { BRAND_PRESETS, isHex } from "@/lib/brand";
import { FONTS, googleFontsHref, type FontId } from "@/lib/design/fonts";
import { Field, Group, IconBtn, IconPicker, ItemList, TwoLineField } from "@/components/editor/fields";
import { NemwebGooglePanel } from "@/components/editor/nemweb-google-panel";
import type { SeoAiResult } from "@/lib/seo-ai";
import { homeImages, homeSeo, pageImages, pageSeo } from "@/lib/seo-nemweb";
import { TaskBar, type Task } from "@/components/editor/task-bar";
import { ICONS } from "@/components/marketing-edit";
import { getAdminMe } from "@/functions/auth";
import { adminGetSettings, adminPublishHome, adminSeoAi, adminUpdateSetting, adminUploadImage } from "@/functions/admin";
import { blobToBase64, compressImage } from "@/lib/image";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { BLOCK_INFO, BLOCK_TYPES, marketingMenu, newBlock, newPage, pagesSchema, RESERVED_SLUGS, setPageAtPath, type BlockType, type MarketingPage, type PageBlock } from "@/lib/marketing-pages";
import { FACT_ICONS, HOME_SECTION_LABELS, PREVIEW_DRAFT, PREVIEW_EDIT, PREVIEW_READY, PREVIEW_SCROLL, PREVIEW_SELECT, PREVIEW_SELECTED, PREVIEW_SHELL, setAtPath, withHomeDefaults, type HomeContent, type HomeSectionId } from "@/lib/home-content";

/*
 * Admin → Forside, built like the customers' editor: the real front page fills the screen
 * (click a text to change it, click a section for its panel), a row of sections over it, one
 * panel at a time on the right. Changes are saved as a draft as you go; "Udgiv" makes them live.
 */
// Its own page, outside the admin menu, so the whole front page fits on screen.
export const Route = createFileRoute("/admin/forside-editor")({
  beforeLoad: async () => {
    const me = await getAdminMe();
    if (!me) throw redirect({ to: "/admin/login" });
  },
  loader: async () => {
    const { values } = await adminGetSettings();
    const published = withHomeDefaults(values["content.home"]);
    return {
      published,
      draft: values["content.homeDraft"] ? withHomeDefaults(values["content.homeDraft"]) : null,
      pagesPublished: values["content.pages"],
      pagesDraft: values["content.pagesDraft"],
    };
  },
  head: () => ({ meta: [{ title: "Forside – NemWeb admin" }] }),
  component: HomeEditor,
});

type Key = "hero" | HomeSectionId | "seo" | "sections";
const KEY_ICON: Record<Key, LucideIcon> = { hero: LayoutTemplate, steps: ListOrdered, examples: Images, editor: MousePointerClick, services: Wrench, gallery: GalleryIcon, facts: ListChecks, testimonials: MessageSquareQuote, pricing: CreditCard, compare: Scale, faq: CircleHelp, cta: Megaphone, seo: Search, sections: LayoutList };
// The icon of each kind of block on an extra page.
const BLOCK_ICON: Record<BlockType, LucideIcon> = { hero: LayoutTemplate, text: AlignLeft, imageText: ImageIcon, cards: ListChecks, services: Wrench, gallery: GalleryIcon, quotes: MessageSquareQuote, faq: CircleHelp, cta: Megaphone };
// The editor's tasks, as in the customers' editor; the same on every page.
const SITE_TASKS: Task[] = [
  { id: "design", label: "Design", icon: LayoutTemplate },
  { id: "colors", label: "Farver", icon: Palette },
  { id: "company", label: "Firma", icon: Building2 },
  { id: "gallery", label: "Galleri", icon: GalleryIcon },
  { id: "services", label: "Ydelser", icon: Wrench },
  { id: "menu", label: "Menu", icon: MenuIcon },
  { id: "sections", label: "Afsnit", icon: LayoutList },
  { id: "seo", label: "Google", icon: Search },
];
const SITE_PANELS = ["design", "colors", "sections", "menu", "company", "seo", "add", "gallery", "services"];
// The menu, footer and look the preview shows while they are being edited.
const shellOf = (d: { home: HomeContent; pages: MarketingPage[] }) => ({ ...marketingMenu(d.pages), shell: d.home.shell, brand: d.home.brand, imageAlts: d.home.imageAlts ?? {} });
const title = (k: Key) => (k === "sections" ? "Afsnit" : HOME_SECTION_LABELS[k]);

const uploadImage = async (file: File) => {
  const { blob, width, height } = await compressImage(file);
  const res = await adminUploadImage({ data: { data: await blobToBase64(blob), width, height } });
  if (!res.ok) throw new Error(res.error);
  return res.url;
};

// Everything the editor changes: the front page and the extra pages, saved and published together.
type Doc = { home: HomeContent; pages: MarketingPage[] };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function HomeEditor() {
  const { published, draft, pagesPublished, pagesDraft } = Route.useLoaderData();
  const router = useRouter();
  const live = useMemo<Doc>(() => ({ home: published, pages: pagesPublished }), [published, pagesPublished]);
  const [doc, setDoc] = useState<Doc>({ home: draft ?? published, pages: pagesDraft ?? pagesPublished });
  const c = doc.home;
  const [past, setPast] = useState<Doc[]>([]);
  const [future, setFuture] = useState<Doc[]>([]);
  // The page being edited: null is the front page.
  const [pageId, setPageId] = useState<string | null>(null);
  const page = doc.pages.find((x) => x.id === pageId) ?? null;
  // The preview's address is fixed while a page is open (the editor sends its content anyway).
  const [frameSrc, setFrameSrc] = useState("/?preview=true");
  const [panel, setPanel] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [problem, setProblem] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(doc);
  latest.current = doc;
  const pageRef = useRef(pageId);
  pageRef.current = pageId;
  const changed = !same(doc, live);

  // The drafts are saved a moment after each change (nothing is kept when it equals the live version).
  const saveDraft = useCallback(async () => {
    timer.current = undefined;
    const cur = latest.current;
    const check = pagesSchema.safeParse(cur.pages);
    if (!check.success) {
      setProblem(check.error.issues[0]?.message ?? "En side er ikke udfyldt rigtigt.");
      setStatus("error");
      return;
    }
    setProblem(null);
    const [a, b] = await Promise.all([
      adminUpdateSetting({ data: { key: "content.homeDraft", value: same(cur.home, live.home) ? null : cur.home } }).catch(() => ({ ok: false as const, error: "" })),
      adminUpdateSetting({ data: { key: "content.pagesDraft", value: same(cur.pages, live.pages) ? null : cur.pages } }).catch(() => ({ ok: false as const, error: "" })),
    ]);
    if (latest.current === cur) setStatus(a.ok && b.ok ? "saved" : "error");
  }, [live]);
  const updateDoc = useCallback(
    (fn: (x: Doc) => Doc) => {
      setDoc((cur) => {
        const next = fn(cur);
        if (same(next, cur)) return cur;
        setPast((p) => [...p.slice(-49), cur]);
        setFuture([]);
        return next;
      });
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveDraft(), 700);
    },
    [saveDraft],
  );
  const update = useCallback((fn: (x: HomeContent) => HomeContent) => updateDoc((d) => ({ ...d, home: fn(d.home) })), [updateDoc]);
  const updatePage = useCallback((id: string, fn: (x: MarketingPage) => MarketingPage) => updateDoc((d) => ({ ...d, pages: d.pages.map((x) => (x.id === id ? fn(x) : x)) })), [updateDoc]);
  const restore = (to: Doc, from: "undo" | "redo") => {
    if (from === "undo") {
      setFuture((f) => [doc, ...f]);
      setPast((p) => p.slice(0, -1));
    } else {
      setPast((p) => [...p, doc]);
      setFuture((f) => f.slice(1));
    }
    setDoc(to);
    setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveDraft(), 300);
  };
  const undo = () => past.length && restore(past[past.length - 1]!, "undo");
  const redo = () => future.length && restore(future[0]!, "redo");

  // Talking to the page in the frame: the front page, or the extra page being edited.
  const current = (d: Doc, id: string | null) => (id ? d.pages.find((x) => x.id === id) ?? null : d.home);
  const send = (msg: object) => frame.current?.contentWindow?.postMessage(msg, window.location.origin);
  const open = (k: string | null) => {
    setPanel(k);
    send({ type: PREVIEW_SELECTED, section: k });
    if (k && (!SITE_PANELS.includes(k) || (!pageRef.current && (k === "gallery" || k === "services")))) send({ type: PREVIEW_SCROLL, section: k });
  };
  const goTo = (id: string | null) => {
    setPageId(id);
    setPanel(null);
    const target = id ? latest.current.pages.find((x) => x.id === id) : null;
    setFrameSrc(target ? `/${target.slug}?preview=true` : "/?preview=true");
  };
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const msg = e.data as { type?: string; section?: string; path?: string; value?: string };
      if (msg.type === PREVIEW_READY) {
        send({ type: PREVIEW_DRAFT, content: current(latest.current, pageRef.current) });
        send({ type: PREVIEW_SHELL, shell: shellOf(latest.current) });
        send({ type: PREVIEW_SELECTED, section: panel });
      }
      if (msg.type === PREVIEW_SELECT && msg.section) {
        setPanel(msg.section);
        send({ type: PREVIEW_SELECTED, section: msg.section });
      }
      if (msg.type === PREVIEW_EDIT && msg.path && typeof msg.value === "string") {
        const id = pageRef.current;
        if (id) updatePage(id, (x) => setPageAtPath(x, msg.path!, msg.value!));
        else update((x) => setAtPath(x, msg.path!, msg.value!));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });
  useEffect(() => {
    const t = setTimeout(() => {
      send({ type: PREVIEW_DRAFT, content: current(doc, pageId) });
      send({ type: PREVIEW_SHELL, shell: shellOf(doc) });
    }, 80);
    return () => clearTimeout(t);
  }, [doc, pageId]);
  // Ctrl/Cmd+Z, as in the customers' editor (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || (e.target as HTMLElement | null)?.closest("input, textarea")) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (status !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const set = <K extends keyof HomeContent>(k: K, v: Partial<HomeContent[K]>) => update((x) => ({ ...x, [k]: { ...(x[k] as object), ...v } }));
  const move = (id: HomeSectionId, dir: -1 | 1) =>
    update((x) => {
      const o = [...x.order];
      const i = o.indexOf(id);
      const j = i + dir;
      if (j < 0 || j >= o.length) return x;
      [o[i], o[j]] = [o[j]!, o[i]!];
      return { ...x, order: o };
    });
  const setHidden = (id: HomeSectionId, hide: boolean) => update((x) => ({ ...x, hidden: hide ? [...new Set([...x.hidden, id])] : x.hidden.filter((h) => h !== id) }));

  const publish = async () => {
    setPublishing(true);
    if (timer.current) {
      clearTimeout(timer.current);
      await saveDraft();
    }
    if (!pagesSchema.safeParse(latest.current.pages).success) {
      setPublishing(false);
      toast.error("Ret fejlen på siden først.");
      return;
    }
    const res = await adminPublishHome().catch(() => null);
    setPublishing(false);
    if (!res?.ok) {
      toast.error("Ændringerne kunne ikke udgives. Prøv igen.");
      return;
    }
    toast.success("Ændringerne er udgivet og vises nu for alle.");
    await router.invalidate();
  };
  const discard = async () => {
    if (!confirm("Kassér alle ændringer, der ikke er udgivet (forsiden og siderne)?")) return;
    clearTimeout(timer.current);
    setPast((p) => [...p, doc]);
    setDoc(live);
    if (pageId && !live.pages.some((x) => x.id === pageId)) goTo(null);
    await Promise.all([adminUpdateSetting({ data: { key: "content.homeDraft", value: null } }), adminUpdateSetting({ data: { key: "content.pagesDraft", value: null } })]).catch(() => null);
    setProblem(null);
    setStatus("saved");
  };
  const addPage = (name: string) => {
    const pg = newPage(name.trim() || "Ny side", [...doc.pages.map((x) => x.slug)]);
    updateDoc((d) => ({ ...d, pages: [...d.pages, pg] }));
    latest.current = { ...latest.current, pages: [...latest.current.pages, pg] };
    goTo(pg.id);
    setPanel("sections");
  };
  // The pages as listed in the Menu panel (their order is the menu's); a removed page that is
  // open sends the editor back to the front page.
  const setPages = (next: MarketingPage[]) => {
    if (pageId && !next.some((x) => x.id === pageId)) goTo(null);
    updateDoc((d) => ({ ...d, pages: next }));
  };

  const factIcon = (k: (typeof FACT_ICONS)[number]) => {
    const Icon = ICONS[k];
    return <Icon className="h-5 w-5" />;
  };
  // "Skriv det for mig": the AI's answer into the front page or the extra page (undoable).
  const applyAi = (pid: string | null, r: SeoAiResult) => {
    if (r.kind === "meta") {
      if (pid) updatePage(pid, (x) => ({ ...x, seo: { ...x.seo, title: r.title, description: r.description } }));
      else update((x) => ({ ...x, seo: { ...x.seo, title: r.title, description: r.description } }));
    } else if (r.kind === "alts") {
      update((x) => ({ ...x, imageAlts: { ...(x.imageAlts ?? {}), ...Object.fromEntries(r.alts.map((a) => [a.url, a.alt])) } }));
    } else if (r.kind === "faq") {
      if (!pid) return update((x) => ({ ...x, faq: { ...x.faq, items: [...x.faq.items.filter((i) => i.q.trim() && i.a.trim()), ...r.items].slice(0, 12) } }));
      updatePage(pid, (x) => {
        const has = x.blocks.find((b) => b.type === "faq");
        if (has) return { ...x, blocks: x.blocks.map((b) => (b.id === has.id && b.type === "faq" ? { ...b, items: [...b.items.filter((i) => i.q.trim() && i.a.trim()), ...r.items].slice(0, 12) } : b)) };
        // No questions on the page yet: a block before the closing call to action.
        const block = { ...newBlock("faq"), items: r.items } as PageBlock;
        const at = x.blocks.at(-1)?.type === "cta" ? x.blocks.length - 1 : x.blocks.length;
        const list = [...x.blocks];
        list.splice(at, 0, block);
        return { ...x, blocks: list };
      });
    }
  };
  // The Google module for the front page or the extra page being edited (as in the customers' editor).
  const googlePanel = (pg: MarketingPage | null) => {
    const hero = pg?.blocks.find((b) => b.type === "hero");
    return (
      <NemwebGooglePanel
        report={pg ? pageSeo(pg, c) : homeSeo(c)}
        seo={pg ? pg.seo : c.seo}
        onSeo={(seo) => (pg ? updatePage(pg.id, (x) => ({ ...x, seo })) : set("seo", seo))}
        url={pg ? `nemweb.dk/${pg.slug}` : "nemweb.dk"}
        lead={pg ? (hero?.type === "hero" ? hero.text : "") : c.hero.bullets.join(". ")}
        images={pg ? pageImages(pg) : homeImages(c)}
        alts={c.imageAlts ?? {}}
        onAlt={(u, text) => update((x) => ({ ...x, imageAlts: { ...(x.imageAlts ?? {}), [u]: text } }))}
        onFix={(k) => open(k)}
        ai={(kind) => adminSeoAi({ data: { kind: kind as "meta" | "faq" | "alts", home: latest.current.home, page: pg ? latest.current.pages.find((x) => x.id === pg.id) ?? null : null } })}
        onAi={(r) => applyAi(pg?.id ?? null, r)}
      />
    );
  };
  const fields: Record<Exclude<Key, "sections">, ReactNode> = {
    hero: (
      <>
        <Group title="Toppen af sektionen" hint="Du kan også skrive direkte på siden til venstre.">
          <TwoLineField value={c.hero} onChange={(v) => set("hero", v)} label="Overskrift" />
        </Group>
        <Group title="Punkter under overskriften" hint="Korte fordele med flueben. Højst 5.">
          <Lines value={c.hero.bullets} max={5} onChange={(bullets) => set("hero", { bullets })} placeholder="Fx Ingen binding" />
        </Group>
        <Group title="Startformularen" hint="Kortet til højre, hvor besøgende skriver firmanavnet og starter guiden.">
          <Field label="Lille mærke"><Input value={c.hero.formTag} onChange={(e) => set("hero", { formTag: e.target.value })} /></Field>
          <TwoLineField value={{ title: c.hero.formTitle, highlight: c.hero.formHighlight }} onChange={(v) => set("hero", { ...(v.title !== undefined ? { formTitle: v.title } : {}), ...(v.highlight !== undefined ? { formHighlight: v.highlight } : {}) })} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Spørgsmål"><Input value={c.hero.formLabel} onChange={(e) => set("hero", { formLabel: e.target.value })} /></Field>
            <Field label="Knap"><Input value={c.hero.formButton} onChange={(e) => set("hero", { formButton: e.target.value })} /></Field>
          </div>
          <Field label="To små trin under formularen">
            <Input value={c.hero.formSteps[0] ?? ""} onChange={(e) => set("hero", { formSteps: [e.target.value, c.hero.formSteps[1] ?? ""] })} />
            <Input value={c.hero.formSteps[1] ?? ""} onChange={(e) => set("hero", { formSteps: [c.hero.formSteps[0] ?? "", e.target.value] })} />
          </Field>
          <Toggle label={`Vis "fra"-prisen`} hint="Den laveste plans pris i et mærke på kortet." checked={c.hero.showPrice} onChange={(showPrice) => set("hero", { showPrice })} />
        </Group>
      </>
    ),
    steps: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.steps.tag} onChange={(e) => set("steps", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.steps} onChange={(v) => set("steps", v)} />
        </Group>
        <Group title={`Trin (${c.steps.items.length})`} hint="Tallene sættes automatisk efter rækkefølgen.">
          <ItemList
            items={c.steps.items}
            max={4}
            onChange={(items) => set("steps", { items })}
            fresh={() => ({ title: "", text: "" })}
            addLabel="Tilføj trin"
            summary={(it) => ({ title: it.title, text: it.text })}
            render={(it, up) => (
              <>
                <Field label="Titel"><Input value={it.title} onChange={(e) => up({ title: e.target.value })} /></Field>
                <Field label="Tekst"><Textarea rows={3} value={it.text} onChange={(e) => up({ text: e.target.value })} /></Field>
              </>
            )}
          />
        </Group>
      </>
    ),
    examples: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.examples.tag} onChange={(e) => set("examples", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.examples} onChange={(v) => set("examples", v)} />
          <Field label="Tekst"><Textarea rows={3} value={c.examples.text} onChange={(e) => set("examples", { text: e.target.value })} /></Field>
        </Group>
        <Note>Eksempelsiderne laves af designmotoren og følger branchebillederne under Skabeloner.</Note>
      </>
    ),
    facts: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.facts.tag} onChange={(e) => set("facts", { tag: e.target.value })} /></Field>
          <Field label="Overskrift"><Input value={c.facts.title} onChange={(e) => set("facts", { title: e.target.value })} /></Field>
        </Group>
        <Group title={`Fakta (${c.facts.items.length})`} hint="Tryk på et punkt for at rette det.">
          <ItemList
            items={c.facts.items}
            max={9}
            onChange={(items) => set("facts", { items })}
            fresh={() => ({ icon: "sparkles" as const, title: "", text: "" })}
            addLabel="Tilføj fakta"
            summary={(it) => ({ title: it.title, text: it.text, icon: factIcon(it.icon) })}
            render={(it, up) => <CardFields item={it} update={up} />}
          />
        </Group>
      </>
    ),
    testimonials: (
      <>
        <Note>Kun rigtige udtalelser fra rigtige kunder, som har sagt ja til at blive citeret. Sektionen vises først, når der er mindst én.</Note>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.testimonials.tag} onChange={(e) => set("testimonials", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.testimonials} onChange={(v) => set("testimonials", v)} />
        </Group>
        <Group title={`Udtalelser (${c.testimonials.items.length})`}>
          <ItemList
            items={c.testimonials.items}
            max={12}
            onChange={(items) => set("testimonials", { items })}
            fresh={() => ({ quote: "", name: "", role: "", image: "" })}
            addLabel="Tilføj udtalelse"
            empty="Ingen udtalelser endnu."
            summary={(it) => ({ title: it.name || "Ny udtalelse", text: it.quote, image: it.image || undefined, icon: <MessageSquareQuote className="h-5 w-5" /> })}
            render={(it, up) => <QuoteFields item={it} update={up} />}
          />
        </Group>
      </>
    ),
    pricing: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.pricing.tag} onChange={(e) => set("pricing", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.pricing} onChange={(v) => set("pricing", v)} />
        </Group>
        <Note>Planer, priser og punkterne under dem rettes under <Link to="/admin/indstillinger" className="font-semibold text-primary hover:underline">Indstillinger → Planer</Link>.</Note>
      </>
    ),
    compare: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Overskrift"><Input value={c.compare.title} onChange={(e) => set("compare", { title: e.target.value })} /></Field>
          <Field label="Note under tabellen"><Input value={c.compare.note} onChange={(e) => set("compare", { note: e.target.value })} /></Field>
        </Group>
        {(["ours", "theirs"] as const).map((side) => (
          <Group key={side} title={side === "ours" ? "Vores kolonne" : "Den anden kolonne"}>
            <Field label="Navn"><Input value={c.compare[side].title} onChange={(e) => set("compare", { [side]: { ...c.compare[side], title: e.target.value } })} /></Field>
            <ItemList
              items={c.compare[side].rows}
              max={8}
              onChange={(rows) => set("compare", { [side]: { ...c.compare[side], rows } })}
              fresh={() => ["", ""] as [string, string]}
              addLabel="Tilføj række"
              summary={(row) => ({ title: row[0], text: row[1] })}
              render={(row, up) => (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Emne"><Input value={row[0]} onChange={(e) => up([e.target.value, row[1]])} placeholder="Fx Opstartspris" /></Field>
                  <Field label="Værdi"><Input value={row[1]} onChange={(e) => up([row[0], e.target.value])} placeholder="Fx 0,-" /></Field>
                </div>
              )}
            />
          </Group>
        ))}
      </>
    ),
    faq: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.faq.tag} onChange={(e) => set("faq", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.faq} onChange={(v) => set("faq", v)} />
          <Field label="Tekst"><Textarea rows={2} value={c.faq.text} onChange={(e) => set("faq", { text: e.target.value })} /></Field>
        </Group>
        <Group title={`Spørgsmål (${c.faq.items.length})`}>
          <ItemList
            items={c.faq.items}
            max={12}
            onChange={(items) => set("faq", { items })}
            fresh={() => ({ q: "", a: "" })}
            addLabel="Tilføj spørgsmål"
            summary={(it) => ({ title: it.q, text: it.a, icon: <CircleHelp className="h-5 w-5" /> })}
            render={(it, up) => <FaqFields item={it} update={up} />}
          />
        </Group>
      </>
    ),
    cta: (
      <Group title="Afslutningen" hint="Knappen fører til guiden, hvor kunden laver sin side.">
        <TwoLineField value={c.cta} onChange={(v) => set("cta", v)} />
        <Field label="Tekst"><Input value={c.cta.text} onChange={(e) => set("cta", { text: e.target.value })} /></Field>
        <Field label="Knap"><Input value={c.cta.button} onChange={(e) => set("cta", { button: e.target.value })} /></Field>
      </Group>
    ),
    seo: googlePanel(null),
    editor: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.editor.tag} onChange={(e) => set("editor", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.editor} onChange={(v) => set("editor", v)} />
          <Field label="Tekst"><Textarea rows={3} value={c.editor.text} onChange={(e) => set("editor", { text: e.target.value })} /></Field>
        </Group>
        <Group title="Punkter" hint="Korte fordele med flueben. Højst 4.">
          <Lines value={c.editor.bullets} max={4} onChange={(bullets) => set("editor", { bullets })} placeholder="Fx Fortryd alt" />
        </Group>
        <Note>Den lille film til højre viser editoren med en af eksempelsiderne: en tekst skrives, farverne og designet skifter.</Note>
      </>
    ),
    services: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.services.tag} onChange={(e) => set("services", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.services} onChange={(v) => set("services", v)} />
          <Field label="Tekst"><Textarea rows={2} value={c.services.text} onChange={(e) => set("services", { text: e.target.value })} /></Field>
        </Group>
        <Group title={`Ydelser (${c.services.items.length})`} hint="Hver ydelse kan føre til en af NemWebs egne sider. Sektionen vises først, når der er mindst én.">
          <ServiceList items={c.services.items} pages={doc.pages} onChange={(items) => set("services", { items })} />
        </Group>
      </>
    ),
    gallery: (
      <>
        <Group title="Toppen af sektionen">
          <Field label="Lille mærke"><Input value={c.gallery.tag} onChange={(e) => set("gallery", { tag: e.target.value })} /></Field>
          <TwoLineField value={c.gallery} onChange={(v) => set("gallery", v)} />
          <Field label="Tekst"><Textarea rows={2} value={c.gallery.text} onChange={(e) => set("gallery", { text: e.target.value })} /></Field>
        </Group>
        <Group title={`Billeder (${c.gallery.images.length})`} hint="Galleriet vises først, når der er mindst ét billede.">
          <GalleryPicker images={c.gallery.images} max={12} onChange={(images) => set("gallery", { images })} upload={uploadImage} />
        </Group>
      </>
    ),
  };

  const sectionTools = (id: HomeSectionId) => {
    const i = c.order.indexOf(id);
    const hidden = c.hidden.includes(id);
    return (
      <>
        {/* As in the customers' editor: where the section is, and a way back to all of them. */}
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => open("sections")} className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Alle afsnit · {i + 2} af {c.order.length + 1}
          </button>
          <IconBtn label="Flyt op" disabled={i === 0} onClick={() => move(id, -1)}><ArrowUp className="h-4 w-4" /></IconBtn>
          <IconBtn label="Flyt ned" disabled={i === c.order.length - 1} onClick={() => move(id, 1)}><ArrowDown className="h-4 w-4" /></IconBtn>
        </div>
        <Toggle label="Mørk baggrund" hint="Giver rytme ned ad siden. Bruger den mørke farve fra Farver." checked={c.dark.includes(id)} onChange={(on) => update((x) => ({ ...x, dark: on ? [...new Set([...x.dark, id])] : x.dark.filter((d) => d !== id) }))} />
        <Toggle label={hidden ? "Skjult på forsiden" : "Vises på forsiden"} hint={hidden ? "Slå til for at vise sektionen igen." : "Slå fra for at skjule sektionen uden at miste teksterne."} checked={!hidden} onChange={(on) => setHidden(id, !on)} />
      </>
    );
  };
  const sectionsList = (
    <div className="space-y-2">
      <p className="text-[13px] text-muted-foreground">Klik på et afsnit her eller direkte på siden for at rette det. Topsektionen er altid øverst.</p>
      <button type="button" onClick={() => open("hero")} className="flex w-full items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left">
        <LayoutTemplate className="h-4 w-4 text-muted-foreground" />
        <span className="font-semibold">{HOME_SECTION_LABELS.hero}</span>
      </button>
      {c.order.map((id, i) => {
        const hidden = c.hidden.includes(id);
        const Icon = KEY_ICON[id];
        return (
          <div key={id} className={`flex items-center gap-1 rounded-xl border border-border bg-card pr-1 ${hidden ? "opacity-60" : ""}`}>
            <button type="button" onClick={() => open(id)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span className="truncate font-semibold">{HOME_SECTION_LABELS[id]}</span>
              {hidden && <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px]">Skjult</span>}
              {c.dark.includes(id) && <span className="flex items-center gap-1 rounded-full bg-foreground px-2 py-0.5 text-[11px] text-background"><Moon className="h-3 w-3" /> Mørk</span>}
            </button>
            <IconBtn label="Flyt op" disabled={i === 0} onClick={() => move(id, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label="Flyt ned" disabled={i === c.order.length - 1} onClick={() => move(id, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label={hidden ? "Vis" : "Skjul"} onClick={() => setHidden(id, !hidden)}>{hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}</IconBtn>
          </div>
        );
      })}
    </div>
  );
  // An extra page's blocks, in order, with a way to add one.
  const blocksList = page && (
    <div className="space-y-2">
      <p className="text-[13px] text-muted-foreground">Klik på en blok her eller direkte på siden for at rette den.</p>
      {page.blocks.map((b, i) => {
        const Icon = BLOCK_ICON[b.type];
        const first = "title" in b ? b.title : "heading" in b ? b.heading : "";
        return (
          <div key={b.id} className="flex items-center gap-1 rounded-xl border border-border bg-card pr-1">
            <button type="button" onClick={() => open(b.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0"><span className="block font-semibold">{BLOCK_INFO[b.type].label}</span>{first && <span className="block truncate text-[12px] text-muted-foreground">{first}</span>}</span>
            </button>
            <IconBtn label="Flyt op" disabled={i === 0} onClick={() => moveBlock(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label="Flyt ned" disabled={i === page.blocks.length - 1} onClick={() => moveBlock(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
          </div>
        );
      })}
      <Button variant="outline" className="w-full border-dashed" onClick={() => open("add")}><Plus className="h-4 w-4" /> Tilføj blok</Button>
    </div>
  );
  const addBlock = (type: BlockType) => {
    if (!page) return;
    const b = newBlock(type);
    // New blocks go before a closing call to action, which normally ends the page.
    updatePage(page.id, (x) => { const at = x.blocks.at(-1)?.type === "cta" && type !== "cta" ? x.blocks.length - 1 : x.blocks.length; const a = [...x.blocks]; a.splice(at, 0, b); return { ...x, blocks: a }; });
    open(b.id);
  };
  const moveBlock = (i: number, d: -1 | 1) =>
    page && updatePage(page.id, (x) => { const a = [...x.blocks]; const j = i + d; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j]!, a[i]!]; return { ...x, blocks: a }; });
  // The site-wide panels: the same on the front page and on every extra page.
  const sitePanels: Record<string, ReactNode> = {
    menu: (
      <MenuPanel
        home={c}
        pages={doc.pages}
        problem={problem}
        onShell={(v) => set("shell", v)}
        onPages={setPages}
        onOpenPage={(id) => { goTo(id); setPanel("sections"); }}
      />
    ),
    company: (
      <Group title="Firma og kontakt" hint="Står i bunden af alle NemWebs egne sider.">
        <Field label="Kort om NemWeb"><Textarea rows={3} value={c.shell.about} onChange={(e) => set("shell", { about: e.target.value })} /></Field>
        <Field label="E-mail"><Input type="email" value={c.shell.email} onChange={(e) => set("shell", { email: e.target.value })} /></Field>
        <Field label="Åbningstider"><Input value={c.shell.hours} onChange={(e) => set("shell", { hours: e.target.value })} placeholder="Fx Hverdage 9–16" /></Field>
        <Field label="Adresse"><Input value={c.shell.address} onChange={(e) => set("shell", { address: e.target.value })} placeholder="Fx Vejnavn 1, 8000 Aarhus C" /></Field>
        <Field label="CVR-nummer"><Input value={c.shell.cvr} inputMode="numeric" maxLength={20} onChange={(e) => set("shell", { cvr: e.target.value })} placeholder="8 cifre" /></Field>
      </Group>
    ),
    seo: googlePanel(page),
    design: <DesignPanel value={c.brand.font} onChange={(font) => set("brand", { font })} />,
    colors: <ColorsPanel value={c.brand} onChange={(v) => set("brand", v)} />,
    // On an extra page without one: a way to add it (with one, its block opens instead).
    ...(page
      ? Object.fromEntries((["gallery", "services"] as const).map((type) => [type, (
          <div key={type} className="space-y-4 text-[15px]">
            <p className="text-muted-foreground">{type === "gallery" ? "Siden har ikke et galleri endnu." : "Siden har ingen ydelser endnu."} Tilføj en blok, så kommer den før afslutningen.</p>
            <Button onClick={() => addBlock(type)}><Plus className="h-4 w-4" /> Tilføj {type === "gallery" ? "galleri" : "ydelser"}</Button>
          </div>
        )]))
      : {}),
  };
  const homeKey = panel as Key | null;
  const block = page && panel ? page.blocks.find((b) => b.id === panel) : undefined;
  const blockIndex = page && block ? page.blocks.indexOf(block) : -1;
  const body = panel && sitePanels[panel] && (page || (panel !== "gallery" && panel !== "services")) ? (
    sitePanels[panel]
  ) : page ? (
    panel === "sections" ? (
      blocksList
    ) : panel === "add" ? (
      <AddBlock onAdd={addBlock} />
    ) : block ? (
      <BlockFields
        block={block}
        pages={doc.pages}
        index={blockIndex}
        count={page.blocks.length}
        onChange={(next) => updatePage(page.id, (x) => ({ ...x, blocks: x.blocks.map((y) => (y.id === block.id ? next : y)) }))}
        onMove={(d) => updatePage(page.id, (x) => { const a = [...x.blocks]; const j = blockIndex + d; if (j < 0 || j >= a.length) return x; [a[blockIndex], a[j]] = [a[j]!, a[blockIndex]!]; return { ...x, blocks: a }; })}
        onDelete={() => { updatePage(page.id, (x) => ({ ...x, blocks: x.blocks.filter((y) => y.id !== block.id) })); open(null); }}
      />
    ) : null
  ) : homeKey === "sections" ? sectionsList : homeKey && fields[homeKey as Exclude<Key, "sections">] ? (
    <div className="space-y-4">
      {homeKey !== "hero" && homeKey !== "seo" && sectionTools(homeKey as HomeSectionId)}
      {fields[homeKey as Exclude<Key, "sections">]}
    </div>
  ) : null;
  // Galleri and Ydelser are parts of the page: their task lights up while one is open.
  const partTask = block && (block.type === "gallery" || block.type === "services") ? block.type : !page && (panel === "gallery" || panel === "services") ? panel : null;
  const siteTask = SITE_TASKS.find((t) => t.id === panel && (page || !partTask));
  const Title = siteTask ? siteTask.icon : page ? (panel === "add" ? Plus : block ? BLOCK_ICON[block.type] : FileText) : homeKey && KEY_ICON[homeKey] ? KEY_ICON[homeKey] : LayoutList;
  const panelTitle = siteTask ? siteTask.label : page ? (panel === "add" ? "Tilføj blok" : block ? BLOCK_INFO[block.type].label : "") : homeKey && homeKey in KEY_ICON ? title(homeKey) : "";
  // A section or block that is open belongs to Afsnit, as in the customers' editor.
  const activeTask = !panel ? null : partTask ?? (siteTask ? siteTask.id : "sections");
  const statusEl = (
    <span role="status" aria-live="polite" className={`flex items-center gap-1.5 text-[13px] font-medium ${status === "error" ? "text-destructive" : "text-primary"}`}>
      {status === "error" ? <><AlertTriangle className="h-4 w-4" />{problem ?? "Kunne ikke gemme"}</> : status === "saving" ? <><Loader2 className="h-4 w-4 animate-spin" />Gemmer…</> : <><CircleCheck className="h-4 w-4" />Gemmes automatisk</>}
    </span>
  );

  return (
    <div className="flex h-[100dvh] flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
        <Button asChild variant="ghost" size="icon" aria-label="Tilbage til admin"><Link to="/admin/forside"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <PageSwitcher pages={doc.pages} current={page} onPick={goTo} onAdd={addPage} />
        <div className="flex rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Vis som">
          {([["desktop", Monitor, "Computer"], ["mobile", Smartphone, "Mobil"]] as const).map(([k, Icon, l]) => (
            <button key={k} type="button" role="radio" aria-checked={device === k} onClick={() => setDevice(k)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold ${device === k ? "bg-card shadow-sm" : "text-muted-foreground"}`}><Icon className="h-4 w-4" />{l}</button>
          ))}
        </div>
        {statusEl}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={undo} disabled={!past.length} title="Fortryd (Ctrl+Z)"><Undo2 className="h-4 w-4" /> Fortryd</Button>
          <Button variant="ghost" size="icon" onClick={redo} disabled={!future.length} aria-label="Gentag"><Redo2 className="h-4 w-4" /></Button>
          <Button asChild variant="ghost" size="sm"><a href={page ? `/${page.slug}` : "/"} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> {page ? "Se siden" : "Se forsiden"}</a></Button>
          {changed && <Button variant="ghost" size="sm" onClick={() => void discard()}>Kassér ændringer</Button>}
          {changed ? (
            <button type="button" onClick={() => void publish()} disabled={publishing} className="ml-1 flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1 pl-4 pr-1 text-[14px] font-semibold transition hover:bg-primary/15 disabled:opacity-60">
              Udgiv ændringer <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground">{publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}</span>
            </button>
          ) : (
            <span className="ml-1 flex items-center gap-2 rounded-full border border-border py-2 pl-4 pr-4 text-[14px] font-semibold text-muted-foreground"><Check className="h-4 w-4" /> Udgivet</span>
          )}
        </div>
      </header>

      <TaskBar groups={[SITE_TASKS]} active={activeTask} onPick={(id) => open(activeTask === id ? null : (id === "gallery" || id === "services") && page ? (page.blocks.find((b) => b.type === id)?.id ?? id) : id)} />

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-hidden bg-muted p-4">
          <Preview key={frameSrc} frame={frame} src={frameSrc} width={device === "desktop" ? 1280 : 390} />
          <p className="pointer-events-none absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-[13px] font-medium text-background shadow-lg sm:flex"><Sparkles className="h-4 w-4" /> Klik på en tekst for at rette den. Klik på en sektion for flere valg.</p>
        </div>
        {panel && body && (
          // Over the page, as in the customers' editor, so the preview keeps its size.
          <aside className="absolute inset-y-0 right-0 z-30 flex w-full flex-col sm:w-[440px] border-l border-border bg-card shadow-float animate-in slide-in-from-right-8 fade-in duration-200">
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Title className="h-5 w-5" /></span>
              <h2 className="min-w-0 flex-1 truncate font-display text-lg font-bold">{panelTitle}</h2>
              <Button variant="ghost" size="icon" onClick={() => open(null)} aria-label="Luk" className="rounded-full bg-secondary"><X className="h-4 w-4" /></Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{body}</div>
            <div className="border-t border-border px-5 py-3">{statusEl}</div>
          </aside>
        )}
      </div>
    </div>
  );
}

// "Du retter: Forside · Skift side": the front page, the extra pages, and a new one.
function PageSwitcher({ pages, current, onPick, onAdd }: { pages: MarketingPage[]; current: MarketingPage | null; onPick: (id: string | null) => void; onAdd: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] hover:bg-secondary";
  const pick = (id: string | null) => {
    onPick(id);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="flex items-center gap-2 rounded-2xl border border-border py-1 pl-3 pr-1 hover:border-foreground/30" aria-label="Skift side">
          <span className="text-left leading-tight">
            <span className="block text-[12px] text-muted-foreground">Du retter</span>
            <span className="block max-w-[12rem] truncate font-display text-[15px] font-bold">{current ? current.title || "Uden navn" : "Forside"}</span>
          </span>
          <span className="flex items-center gap-1 rounded-xl bg-primary/10 px-2.5 py-1.5 text-[13px] font-semibold">Skift side <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sider</div>
        <button type="button" className={`${row} ${!current ? "bg-primary/10 font-semibold" : ""}`} onClick={() => pick(null)}>
          <LayoutTemplate className="h-4 w-4 text-muted-foreground" /> <span className="flex-1">Forside</span> {!current && <Check className="h-4 w-4 text-primary" />}
        </button>
        {pages.map((pg) => (
          <button key={pg.id} type="button" className={`${row} ${current?.id === pg.id ? "bg-primary/10 font-semibold" : ""}`} onClick={() => pick(pg.id)}>
            <FileText className="h-4 w-4 text-muted-foreground" />
            <span className="min-w-0 flex-1"><span className="block truncate">{pg.title || "Uden navn"}</span><span className="block truncate text-[12px] text-muted-foreground">/{pg.slug}{pg.inMenu ? " · i menuen" : ""}</span></span>
            {current?.id === pg.id && <Check className="h-4 w-4 text-primary" />}
          </button>
        ))}
        <form
          className="mt-2 flex gap-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAdd(name);
            setName("");
            setOpen(false);
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ny side, fx Om os" aria-label="Navn på ny side" />
          <Button type="submit" size="sm" disabled={!name.trim()}><Plus className="h-4 w-4" /> Opret</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

// Menu: what NemWeb's menu shows, the pages (their order is the menu's) and the menu's button.
function MenuPanel({ home, pages, problem, onShell, onPages, onOpenPage }: { home: HomeContent; pages: MarketingPage[]; problem: string | null; onShell: (v: Partial<HomeContent["shell"]>) => void; onPages: (p: MarketingPage[]) => void; onOpenPage: (id: string) => void }) {
  const sh = home.shell;
  const clash = (p: MarketingPage) => RESERVED_SLUGS.includes(p.slug) || pages.some((x) => x.id !== p.id && x.slug === p.slug);
  return (
    <div className="space-y-4">
      <Group title="Faste punkter" hint="Sider, som NemWeb altid har. Siderne står altid i bunden af alle sider.">
        <Toggle label="Skabeloner" checked={sh.showTemplates} onChange={(showTemplates) => onShell({ showTemplates })} />
        <Toggle label="Priser" checked={sh.showPricing} onChange={(showPricing) => onShell({ showPricing })} />
      </Group>
      <Group title={`Sider (${pages.length})`} hint="NemWebs egne sider, fx Om os. Rækkefølgen her er rækkefølgen i menuen.">
        <ItemList<MarketingPage>
          items={pages}
          max={20}
          onChange={onPages}
          fresh={() => newPage("Ny side", pages.map((x) => x.slug))}
          addLabel="Opret side"
          empty="Ingen sider endnu."
          summary={(p) => ({ title: p.title, text: `/${p.slug}${p.inMenu ? " · i menuen" : ""}`, icon: <FileText className="h-5 w-5" /> })}
          render={(p, up) => (
            <>
              <Field label="Navn (i menuen)"><Input value={p.title} onChange={(e) => up({ title: e.target.value })} /></Field>
              <Field label="Adresse">
                <div className="flex items-center gap-1 text-[14px]"><span className="text-muted-foreground">nemweb.dk/</span><Input value={p.slug} onChange={(e) => up({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} /></div>
                {clash(p) ? <p className="text-[12px] text-destructive">Den adresse bruges allerede. Vælg en anden.</p> : <p className="text-[12px] text-muted-foreground">Fx om-os. Små bogstaver, tal og bindestreg.</p>}
              </Field>
              <Toggle label="Vis i menuen" checked={p.inMenu} onChange={(inMenu) => up({ inMenu })} />
              <Button size="sm" variant="outline" onClick={() => onOpenPage(p.id)}>Ret siden</Button>
            </>
          )}
        />
        {problem && <p className="text-[12px] text-destructive">{problem}</p>}
      </Group>
      <Group title="Knappen i menuen" hint="Fører til guiden, hvor kunden laver sin side.">
        <Input value={sh.button} onChange={(e) => onShell({ button: e.target.value })} />
      </Group>
    </div>
  );
}

function AddBlock({ onAdd }: { onAdd: (type: BlockType) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {BLOCK_TYPES.map((type) => {
        const Icon = BLOCK_ICON[type];
        return (
          <button key={type} type="button" onClick={() => onAdd(type)} className="rounded-xl border border-border p-3 text-left transition hover:border-primary hover:bg-primary/5">
            <Icon className="h-4 w-4 text-primary" />
            <div className="mt-1.5 text-[14px] font-semibold">{BLOCK_INFO[type].label}</div>
            <div className="text-[12px] leading-snug text-muted-foreground">{BLOCK_INFO[type].text}</div>
          </button>
        );
      })}
    </div>
  );
}

// The fields of one block on an extra page (all of them can also be typed right on the page).
function BlockFields({ block: b, index, count, pages, onChange, onMove, onDelete }: { block: PageBlock; index: number; count: number; pages: MarketingPage[]; onChange: (b: PageBlock) => void; onMove: (d: -1 | 1) => void; onDelete: () => void }) {
  const set = (patch: Record<string, unknown>) => onChange({ ...b, ...patch } as PageBlock);
  const text = (k: string, label: string, rows = 0, placeholder = "") => (
    <Field label={label}>
      {rows ? <Textarea rows={rows} value={(b as Record<string, unknown>)[k] as string} placeholder={placeholder} onChange={(e) => set({ [k]: e.target.value })} /> : <Input value={(b as Record<string, unknown>)[k] as string} placeholder={placeholder} onChange={(e) => set({ [k]: e.target.value })} />}
    </Field>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[13px] font-medium text-muted-foreground">Blok {index + 1} af {count}</span>
        <IconBtn label="Flyt op" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></IconBtn>
        <IconBtn label="Flyt ned" disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></IconBtn>
      </div>
      {b.type === "hero" && (
        <Group title="Toppen af sektionen">
          {text("tag", "Lille mærke")}
          <TwoLineField value={b} onChange={(v) => set(v)} />
          {text("text", "Tekst", 3)}
        </Group>
      )}
      {b.type === "text" && (
        <Group title="Tekst" hint="En tom linje giver nyt afsnit.">
          {text("heading", "Overskrift")}
          {text("body", "Tekst", 10, "Skriv teksten her.")}
        </Group>
      )}
      {b.type === "imageText" && (
        <>
          <Group title="Billede">
            <ImagePicker value={b.image} photo onChange={(image) => set({ image })} upload={uploadImage} />
            <Toggle label="Billedet til højre" checked={b.imageRight} onChange={(imageRight) => set({ imageRight })} />
          </Group>
          <Group title="Tekst">
            {text("heading", "Overskrift")}
            {text("body", "Tekst", 6)}
          </Group>
        </>
      )}
      {b.type === "cards" && (
        <>
          <Group title="Toppen af sektionen">
            {text("tag", "Lille mærke")}
            {text("heading", "Overskrift")}
          </Group>
          <Group title={`Kort (${b.items.length})`}>
            <ItemList
              items={b.items}
              max={9}
              onChange={(items) => set({ items })}
              fresh={() => ({ icon: "sparkles" as const, title: "", text: "" })}
              addLabel="Tilføj kort"
              summary={(it) => { const Icon = ICONS[it.icon]; return { title: it.title, text: it.text, icon: <Icon className="h-5 w-5" /> }; }}
              render={(it, up) => <CardFields item={it} update={up} />}
            />
          </Group>
        </>
      )}
      {b.type === "services" && (
        <>
          <Group title="Toppen af sektionen">
            {text("tag", "Lille mærke")}
            {text("heading", "Overskrift")}
          </Group>
          <Group title={`Ydelser (${b.items.length})`} hint="Hver ydelse kan føre til en af NemWebs egne sider.">
            <ServiceList items={b.items} pages={pages} onChange={(items) => set({ items })} />
          </Group>
        </>
      )}
      {b.type === "gallery" && (
        <>
          <Group title="Toppen af sektionen">{text("heading", "Overskrift")}</Group>
          <Group title={`Billeder (${b.images.length})`} hint="Galleriet vises først, når der er mindst ét billede.">
            <GalleryPicker images={b.images} max={12} onChange={(images) => set({ images })} upload={uploadImage} />
          </Group>
        </>
      )}
      {b.type === "quotes" && (
        <>
          <Note>Kun rigtige udtalelser fra rigtige kunder, som har sagt ja til at blive citeret.</Note>
          <Group title="Toppen af sektionen">{text("heading", "Overskrift")}</Group>
          <Group title={`Udtalelser (${b.items.length})`}>
            <ItemList
              items={b.items}
              max={12}
              onChange={(items) => set({ items })}
              fresh={() => ({ quote: "", name: "", role: "", image: "" })}
              addLabel="Tilføj udtalelse"
              empty="Ingen udtalelser endnu."
              summary={(it) => ({ title: it.name || "Ny udtalelse", text: it.quote, image: it.image || undefined, icon: <MessageSquareQuote className="h-5 w-5" /> })}
              render={(it, up) => <QuoteFields item={it} update={up} />}
            />
          </Group>
        </>
      )}
      {b.type === "faq" && (
        <>
          <Group title="Toppen af sektionen">{text("heading", "Overskrift")}</Group>
          <Group title={`Spørgsmål (${b.items.length})`}>
            <ItemList
              items={b.items}
              max={12}
              onChange={(items) => set({ items })}
              fresh={() => ({ q: "", a: "" })}
              addLabel="Tilføj spørgsmål"
              summary={(it) => ({ title: it.q, text: it.a, icon: <CircleHelp className="h-5 w-5" /> })}
              render={(it, up) => <FaqFields item={it} update={up} />}
            />
          </Group>
        </>
      )}
      {b.type === "cta" && (
        <Group title="Afslutningen" hint="Knappen fører til guiden, hvor kunden laver sin side.">
          <TwoLineField value={b} onChange={(v) => set(v)} />
          {text("text", "Tekst")}
          {text("button", "Knap")}
        </Group>
      )}
      <Button variant="ghost" className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onDelete}><Trash2 className="h-4 w-4" /> Slet blokken</Button>
    </div>
  );
}

// The real front page at a real width, scaled to fit.
function Preview({ frame, src, width }: { frame: React.RefObject<HTMLIFrameElement | null>; src: string; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = size.w ? Math.min(1, size.w / width) : 1;
  return (
    <div ref={box} className="relative h-full w-full">
      <div className="absolute left-1/2 top-0 origin-top overflow-hidden rounded-xl border border-border bg-white shadow-card" style={{ width, height: size.h / scale, transform: `translateX(-50%) scale(${scale})` }}>
        <iframe ref={frame} src={src} title="Forhåndsvisning" className="h-full w-full" />
      </div>
    </div>
  );
}

// The fields of the list items the front page and the extra pages share.
type Up<T> = (patch: Partial<T> | T) => void;
type Card = { icon: (typeof FACT_ICONS)[number]; title: string; text: string };
function CardFields({ item, update }: { item: Card; update: Up<Card> }) {
  return (
    <>
      <Field label="Ikon"><IconPicker value={item.icon} icons={ICONS} onChange={(icon) => update({ icon })} /></Field>
      <Field label="Titel"><Input value={item.title} onChange={(e) => update({ title: e.target.value })} /></Field>
      <Field label="Tekst"><Textarea rows={3} value={item.text} onChange={(e) => update({ text: e.target.value })} /></Field>
    </>
  );
}

type QuoteItem = { quote: string; name: string; role: string; image: string };
function QuoteFields({ item, update }: { item: QuoteItem; update: Up<QuoteItem> }) {
  return (
    <>
      <Field label="Hvad sagde kunden?"><Textarea rows={4} value={item.quote} onChange={(e) => update({ quote: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Navn"><Input value={item.name} onChange={(e) => update({ name: e.target.value })} /></Field>
        <Field label="Virksomhed"><Input value={item.role} onChange={(e) => update({ role: e.target.value })} placeholder="Fx Salon Lyng" /></Field>
      </div>
      <Field label="Portræt (valgfrit)"><ImagePicker value={item.image} photo emptyHint="Uden portræt vises forbogstavet." onChange={(image) => update({ image })} upload={uploadImage} /></Field>
    </>
  );
}

type FaqItem = { q: string; a: string };
function FaqFields({ item, update }: { item: FaqItem; update: Up<FaqItem> }) {
  return (
    <>
      <Field label="Spørgsmål"><Input value={item.q} onChange={(e) => update({ q: e.target.value })} /></Field>
      <Field label="Svar"><Textarea rows={4} value={item.a} onChange={(e) => update({ a: e.target.value })} /></Field>
    </>
  );
}

type ServiceItem = { icon: (typeof FACT_ICONS)[number]; title: string; text: string; image: string; link: string };
// Ydelser, on the front page and on extra pages: the same list as the customers' services.
function ServiceList({ items, pages, onChange }: { items: ServiceItem[]; pages: MarketingPage[]; onChange: (v: ServiceItem[]) => void }) {
  return (
    <ItemList
      items={items}
      max={9}
      onChange={onChange}
      fresh={() => ({ icon: "sparkles" as const, title: "", text: "", image: "", link: "" })}
      addLabel="Tilføj ydelse"
      empty="Ingen ydelser endnu."
      summary={(it) => { const Icon = ICONS[it.icon]; return { title: it.title, text: it.text, image: it.image || undefined, icon: <Icon className="h-5 w-5" /> }; }}
      render={(it, up) => (
        <>
          <Field label="Navn"><Input value={it.title} onChange={(e) => up({ title: e.target.value })} /></Field>
          <Field label="Kort tekst"><Textarea rows={3} value={it.text} onChange={(e) => up({ text: e.target.value })} /></Field>
          <Field label="Billede (valgfrit)"><ImagePicker value={it.image} photo emptyHint="Uden billede vises ikonet." onChange={(image) => up({ image })} upload={uploadImage} /></Field>
          {!it.image && <Field label="Ikon"><IconPicker value={it.icon} icons={ICONS} onChange={(icon) => up({ icon })} /></Field>}
          <Field label="Fører til" hint="En af NemWebs egne sider. Opret sider under Menu.">
            <select value={it.link} onChange={(e) => up({ link: e.target.value })} className="h-10 w-full rounded-full border border-input bg-background px-4 text-[14px]">
              <option value="">Ingen side</option>
              {pages.map((p) => <option key={p.id} value={p.slug}>{p.title || p.slug}</option>)}
            </select>
          </Field>
        </>
      )}
    />
  );
}

// Design: the font pair on NemWeb's own pages, shown in its own letters.
function DesignPanel({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const options: { id: string; label: string; head: string; body: string }[] = [
    { id: "", label: "NemWeb (Comfortaa / Figtree)", head: "Comfortaa", body: "Figtree" },
    ...(Object.keys(FONTS) as FontId[]).map((id) => ({ id, label: FONTS[id].label, head: FONTS[id].head, body: FONTS[id].body })),
  ];
  return (
    <Group title="Skrifttype" hint="Overskrifter og tekst på alle NemWebs egne sider. Portalen og editoren bruger altid NemWebs egen.">
      {(Object.keys(FONTS) as FontId[]).map((id) => <link key={id} rel="stylesheet" href={googleFontsHref(id)} precedence="default" />)}
      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => {
          const on = value === o.id;
          return (
            <button key={o.id || "nemweb"} type="button" onClick={() => onChange(o.id)} aria-pressed={on} className={`rounded-xl border p-3 text-left transition ${on ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border bg-card hover:border-foreground/30"}`}>
              <div className="text-[22px] font-bold leading-tight" style={{ fontFamily: `"${o.head}", system-ui` }}>Aa Hej</div>
              <div className="mt-1 text-[13px]" style={{ fontFamily: `"${o.body}", system-ui` }}>Hjemmesider til alle</div>
              <div className="mt-2 truncate text-[11px] text-muted-foreground">{o.label}</div>
            </button>
          );
        })}
      </div>
    </Group>
  );
}

// Farver: ready colour sets, or each colour by hand. Empty = NemWeb's own.
function ColorsPanel({ value, onChange }: { value: HomeContent["brand"]; onChange: (v: Partial<HomeContent["brand"]>) => void }) {
  const fields: [keyof Omit<HomeContent["brand"], "font">, string, string, string][] = [
    ["primary", "Hovedfarve", "Knapper, links og anden linje i overskrifter", "#c2410c"],
    ["accent", "Accentfarve", "Knappen i menuen, mærker og den bløde glød", "#f59e42"],
    ["ink", "Mørk farve", "Bunden af siden", "#3b2418"],
  ];
  return (
    <div className="space-y-4">
      <Group title="Farvesæt" hint="Tryk på et sæt. NemWeb er de oprindelige farver.">
        <div className="grid grid-cols-2 gap-2">
          {BRAND_PRESETS.map((p) => {
            const on = p.primary === value.primary && p.accent === value.accent && p.ink === value.ink;
            return (
              <button key={p.name} type="button" onClick={() => onChange({ primary: p.primary, accent: p.accent, ink: p.ink })} aria-pressed={on} className={`flex items-center gap-3 rounded-xl border p-3 text-left text-[14px] font-semibold ${on ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border bg-card hover:border-foreground/30"}`}>
                <span className="flex -space-x-1.5">
                  {[p.primary || "#c2410c", p.accent || "#f59e42", p.ink || "#3b2418"].map((c, i) => <span key={i} className="h-6 w-6 rounded-full border-2 border-card" style={{ background: c }} />)}
                </span>
                {p.name}
              </button>
            );
          })}
        </div>
      </Group>
      <Group title="Egne farver">
        {fields.map(([k, label, hint, fallback]) => (
          <Field key={k} label={label} hint={hint}>
            <div className="flex items-center gap-2">
              <label className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full border border-border" style={{ background: isHex(value[k]) ? value[k] : fallback }}>
                <input type="color" value={isHex(value[k]) ? value[k] : fallback} onChange={(e) => onChange({ [k]: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} />
              </label>
              <Input value={value[k]} placeholder="NemWebs egen" maxLength={7} onChange={(e) => onChange({ [k]: e.target.value.trim() })} className="font-mono" />
            </div>
          </Field>
        ))}
        <Button variant="ghost" size="sm" onClick={() => onChange({ primary: "", accent: "", ink: "" })}><RotateCcw className="h-4 w-4" /> Brug NemWebs egne farver</Button>
      </Group>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-[14px]">
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-[12px] text-muted-foreground">{hint}</span>}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-secondary p-3 text-[13px]">{children}</p>;

function Lines({ value, max, onChange, placeholder }: { value: string[]; max: number; onChange: (v: string[]) => void; placeholder: string }) {
  return (
    <div className="space-y-2">
      {value.map((v, i) => (
        <div key={i} className="flex items-center gap-1">
          <Check className="h-4 w-4 shrink-0 text-primary" />
          <Input value={v} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} placeholder={placeholder} />
          <IconBtn label="Fjern" onClick={() => onChange(value.filter((_, j) => j !== i))}><X className="h-4 w-4" /></IconBtn>
        </div>
      ))}
      {value.length < max && <Button size="sm" variant="outline" onClick={() => onChange([...value, ""])}><Plus className="h-3.5 w-3.5" /> Tilføj punkt</Button>}
    </div>
  );
}
