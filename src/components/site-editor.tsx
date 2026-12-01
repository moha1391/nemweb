// The site editor. The page fills the screen; a top bar says which page is being edited
// (and switches to a service's own page), saves on its own and publishes. Under it a row of
// tasks (Design, Farver, Logo og firma …) each opens one panel on the right, or a sheet from
// the bottom on phones. Used for browser drafts (/editor) and for saved sites in the portal.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Building2, CalendarCheck, Check, ChevronDown, CircleCheck, CircleHelp, Copy, ExternalLink, FileText, FlaskConical, House, Blocks, Images, Inbox, LayoutList, Lock, Megaphone, LayoutTemplate, Loader2, Menu as MenuIcon, Monitor, Palette, Plus, Redo2, Search, Smartphone, Sparkles, Tablet, Trash2, Undo2, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { SiteRenderer } from "@/components/site-renderer";
import { type UploadImage } from "@/components/image-picker";
import { StockContext, type PickedPhoto } from "@/components/stock-picker";
import { ScaledCanvas } from "@/components/editor/scaled-canvas";
import { ColorsPanel, DesignPicker, MenuPanel } from "@/components/editor/design-panel";
import { SECTION_INFO, SectionEditor, SectionList } from "@/components/editor/content-panel";
import { ServicesPanel } from "@/components/editor/services-panel";
import { TaskBar } from "@/components/editor/task-bar";
import { BookingFields, BusinessFields, type CheckSlug } from "@/components/editor/settings-panel";
import { GooglePanel, type SeoAi } from "@/components/editor/google-panel";
import type { SeoAiResult, SeoJob } from "@/lib/seo-ai";
import type { SeoFix } from "@/lib/seo";
import { blobToDataUrl, compressImage } from "@/lib/image";
import { areaHref } from "@/lib/areas";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PLANS, type Plan } from "@/lib/plans";
import { MODULES, moduleInfo, planModules, type ModuleId } from "@/lib/modules";
import { type Review, applyInstruction, designInput, findCustomPage, findService, newCustomPage, fixPhotoSlots, serviceSlug, generateSections, rewriteText, missingContent, recommendPages, uid, type Section, type SectionType, type Site, type WizardData } from "@/lib/site";
import type { Design } from "@/lib/design/dna";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";

const DEVICES = {
  desktop: { width: 1280, icon: Monitor, label: "Computer" },
  tablet: { width: 820, icon: Tablet, label: "Tablet" },
  mobile: { width: 390, icon: Smartphone, label: "Mobil" },
} as const;
type Device = keyof typeof DEVICES;
// The editor's tasks, each a button in the row under the top bar that opens its own panel.
type PanelId = "design" | "colors" | "business" | "gallery" | "services" | "menu" | "sections" | "section" | "assistant" | ModuleId;
const TASKS: { id: Exclude<PanelId, "section" | ModuleId>; label: string; icon: typeof LayoutList }[] = [
  { id: "design", label: "Design", icon: LayoutTemplate },
  { id: "colors", label: "Farver", icon: Palette },
  { id: "business", label: "Logo og firma", icon: Building2 },
  { id: "gallery", label: "Galleri", icon: Images },
  { id: "services", label: "Ydelser", icon: Wrench },
  { id: "menu", label: "Menu", icon: MenuIcon },
  { id: "sections", label: "Afsnit", icon: LayoutList },
  { id: "assistant", label: "Assistent", icon: Sparkles },
];
// The modules that come with a plan (see src/lib/modules.ts).
const MODULE_ICON: Record<ModuleId, typeof LayoutList> = { henvendelser: Inbox, booking: CalendarCheck, google: Search, kunder: Megaphone, funktioner: Blocks };
const PANEL_TITLE: Record<Exclude<PanelId, "section">, string> = { ...Object.fromEntries(TASKS.map((t) => [t.id, t.label])), ...Object.fromEntries(MODULES.map((m) => [m.id, m.label])) } as never;

export interface SiteEditorProps {
  initial: Site;
  // Called (debounced) with every change.
  save: (site: Site) => void | Promise<void>;
  // Portal: asks the server to send the site for publishing (checks the plan first).
  requestPublish?: (() => Promise<{ ok: true } | { ok: false; error: string; reason?: "verify" | "limit" | undefined }>) | undefined;
  // Where to start: a panel, and a section (by type) to open, e.g. from the portal's home page.
  initialPanel?: "content" | "design" | "settings" | "google" | undefined;
  initialSection?: string | undefined;
  // Portal with AI on: writes a new heading and text for a section.
  aiRewrite?: ((s: Section) => Promise<{ ok: true; text: { heading: string; body: string } } | { ok: false; error: string }>) | undefined;
  checkSlug?: CheckSlug | undefined;
  // Designs of the customer's other sites in the same industry; new styles avoid them.
  others: Design[];
  back: ReactNode;
  // Stores a picked photo and returns its URL. Defaults to a compressed data URL kept
  // inside the site (drafts in the browser); the portal uploads to the server instead.
  uploadImage?: UploadImage;
  // Portal: reviews come from the database and are managed on their own page.
  reviews?: Review[];
  reviewsLink?: ReactNode;
  // Prices as configured by the admin.
  plans?: Plan[];
  // "draft": a browser draft, publishing starts with creating an account.
  mode?: "draft" | "portal";
  // The Unsplash photo bank is configured on the server.
  stock?: boolean;
  // Portal: the modules the customer's plan includes, and unread messages.
  modules?: ModuleId[] | undefined;
  // Google module: the AI writes a fix for an SEO check from the site as it is in the editor.
  seoAi?: ((kind: SeoJob["kind"], site: Site) => Promise<{ ok: true; result: SeoAiResult; left: number } | { ok: false; error: string }>) | undefined;
  unread?: number | undefined;
  // Portal: the booking set-up (it talks to the server itself). `onEnabled` runs when booking is switched on.
  bookingSetup?: ((site: Site, onEnabled: () => void) => ReactNode) | undefined;
}

const draftUpload: UploadImage = async (file) => {
  const { blob } = await compressImage(file, 1200, 0.78);
  return blobToDataUrl(blob);
};

const isDesktopScreen = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

export function SiteEditor({ initial, save, requestPublish, aiRewrite, checkSlug, initialPanel, initialSection, others, back, uploadImage = draftUpload, reviews, reviewsLink, plans = PLANS, mode = "portal", stock = false, modules = [], unread = 0, bookingSetup, seoAi }: SiteEditorProps) {
  // Older sites get one photo field per picture slot before the first edit (see fixPhotoSlots).
  // The whole site as saved. `site` below is the page being edited: the front page, or one of
  // the customer's own pages with its sections in place of the front page's.
  const [doc, setDoc] = useState<Site>(() => fixPhotoSlots(initial));
  const [pageId, setPageId] = useState<string | null>(null);
  const [past, setPast] = useState<Site[]>([]);
  const [future, setFuture] = useState<Site[]>([]);
  // "images" opens the gallery, or the top section's image when there is no gallery.
  const [sel, setSel] = useState<string | undefined>(() => {
    if (!initialSection) return undefined;
    const all = fixPhotoSlots(initial).sections;
    const types = initialSection === "images" ? ["gallery", "hero"] : [initialSection];
    return types.map((t) => all.find((x) => x.type === t)?.id).find(Boolean);
  });
  // Which panel is open on the right (or in the sheet on phones); none shows the page alone.
  const [panel, setPanel] = useState<PanelId | null>(() => (sel ? "section" : initialPanel === "design" ? "design" : initialPanel === "settings" ? "business" : initialPanel === "content" ? "sections" : initialPanel === "google" ? "google" : null));
  const [device, setDevice] = useState<Device>("desktop");
  const [sheet, setSheet] = useState(false);
  // A panel opened from a link (?panel=google) opens as the sheet on phones too.
  useEffect(() => {
    if (panel && !isDesktopScreen()) setSheet(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [saved, setSaved] = useState<"saved" | "saving" | "error">("saved");
  const [publish, setPublish] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Phones use the mobile view (the device switch is hidden there); a 1280 px page
  // would be unreadably small. Follows the window if it is resized.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 768px)");
    const sync = () => { if (!wide.matches) setDevice("mobile"); };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);

  // Saves run one at a time, in order, so an older save can never land after a newer one.
  // Typing is saved 600 ms after the last change; undo, redo and leaving the editor save at once.
  const saveRef = useRef(save);
  saveRef.current = save;
  const chain = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<Site | null>(null);
  const store = useCallback((s: Site) => {
    chain.current = chain.current.then(async () => {
      try {
        await saveRef.current(s);
        if (!pending.current) setSaved("saved");
      } catch {
        setSaved("error");
      }
    });
  }, []);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const s = pending.current;
    pending.current = null;
    if (s) store(s);
  }, [store]);

  const updateDoc = useCallback((fn: (s: Site) => Site) => {
    setDoc((cur) => {
      const next = { ...fn(structuredClone(cur)), updatedAt: Date.now() };
      setPast((p) => [...p.slice(-49), cur]);
      setFuture([]);
      setSaved("saving");
      pending.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
      return next;
    });
  }, [flush]);
  const custom = pageId ? doc.customPages?.find((p) => p.id === pageId) : undefined;
  const site = useMemo<Site>(() => (custom ? { ...doc, sections: custom.sections } : doc), [doc, custom]);
  // Changes to the page being edited: on one of the customer's own pages, its sections are
  // that page's; everything else (theme, business, menu …) is the site's either way.
  const update = useCallback(
    (fn: (s: Site) => Site) =>
      updateDoc((d) => {
        const cp = pageId ? d.customPages?.find((p) => p.id === pageId) : undefined;
        if (!cp) return fn(d);
        const v = fn({ ...d, sections: cp.sections });
        return { ...v, sections: d.sections, customPages: (v.customPages ?? []).map((p) => (p.id === cp.id ? { ...p, sections: v.sections } : p)) };
      }),
    [updateDoc, pageId],
  );
  const persist = (s: Site) => {
    clearTimeout(timer.current);
    pending.current = null;
    setSaved("saving");
    store(s);
  };
  // Save what is waiting when the editor closes, and warn before closing the tab mid-save.
  useEffect(() => flush, [flush]);
  useEffect(() => {
    if (saved !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => {
      flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved, flush]);
  const undo = () => { if (!past.length) return; const prev = past[past.length - 1]!; setFuture((f) => [doc, ...f]); setPast((p) => p.slice(0, -1)); setDoc(prev); persist(prev); };
  const redo = () => { if (!future.length) return; const nx = future[0]!; setPast((p) => [...p, doc]); setFuture((f) => f.slice(1)); setDoc(nx); persist(nx); };
  // Toasts offer "Fortryd" after anything that removes or replaces content.
  const undoRef = useRef(undo);
  undoRef.current = undo;
  const undoable = (message: string) => toast(message, { action: { label: "Fortryd", onClick: () => undoRef.current() } });

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z, except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      if ((e.target as HTMLElement | null)?.closest("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const section = site.sections.find((s) => s.id === sel);
  const asWizard = (pages: string[]): WizardData => ({ business: site.business, goals: site.goals, persona: NEUTRAL_PERSONA, mode: "any", primary: "", audience: site.audience, pages });
  const input = useMemo(() => designInput({ ...asWizard([]), primary: "" }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [site.business.industry]);
  const missing = missingContent(doc, { reviews: reviews?.length, accountEmail: mode === "portal" });

  const patchSection = (id: string, patch: Partial<Section>) => update((s) => ({ ...s, sections: s.sections.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const move = (id: string, dir: -1 | 1) => update((s) => { const i = s.sections.findIndex((x) => x.id === id); const j = i + dir; if (i < 0 || j < 0 || j >= s.sections.length) return s; const a = [...s.sections]; [a[i], a[j]] = [a[j]!, a[i]!]; return { ...s, sections: a }; });
  const duplicate = (id: string) => {
    const copyId = uid();
    update((s) => { const i = s.sections.findIndex((x) => x.id === id); const a = [...s.sections]; a.splice(i + 1, 0, { ...structuredClone(s.sections[i]!), id: copyId }); return { ...s, sections: a }; });
    setSel(copyId);
    toast("Sektionen er kopieret.");
  };
  const remove = (id: string) => {
    const label = SECTION_INFO[site.sections.find((x) => x.id === id)?.type ?? "hero"].label;
    update((s) => ({ ...s, sections: s.sections.filter((x) => x.id !== id) }));
    if (sel === id) setSel(undefined);
    undoable(`${label} er slettet.`);
  };
  const add = (type: SectionType) => {
    const pages = Array.from(new Set([...recommendPages(site.business.industry, site.goals), "Galleri", "Udtalelser", "Priser", "Kontakt"]));
    const fresh = generateSections(asWizard(pages), site.theme.seed).find((x) => x.type === type);
    const ns: Section = fresh ? { ...fresh, id: uid() } : { id: uid(), type, heading: SECTION_INFO[type].label, body: "" };
    // New sections go before the contact section, which normally ends the page.
    update((s) => {
      const at = s.sections.findIndex((x) => x.type === "contact");
      const a = [...s.sections];
      a.splice(at < 0 || type === "contact" ? a.length : at, 0, ns);
      return { ...s, sections: a };
    });
    setSel(ns.id);
  };
  const [rewriting, setRewriting] = useState(false);
  // A service's own page shown in the canvas, or the front page. Kept by position, not by
  // slug, so the page stays open while the service is renamed.
  const [serviceIdx, setServiceIdx] = useState<number | null>(null);
  const serviceItems = doc.sections.find((x) => x.type === "services")?.items ?? [];
  const openService = serviceIdx !== null ? serviceItems[serviceIdx] : undefined;
  const servicePage = openService ? serviceSlug(openService.title) : null;
  const setServicePage = (slug: string | null) => {
    const found = slug ? findService(doc, slug) : undefined;
    setServiceIdx(found ? serviceItems.indexOf(found) : null);
    if (found || slug === null) setPageId(null);
  };
  // A link in the page: one of the customer's own pages, a service's page, or the front page.
  const openPage = (slug: string | null) => {
    const cp = slug ? findCustomPage(doc, slug) : undefined;
    if (cp) goToPage(cp.id);
    else setServicePage(slug);
  };
  const goToPage = (id: string | null) => {
    setPageId(id);
    setServiceIdx(null);
    setSel(undefined);
    if (panel === "section" || panel === "services") setPanel(id ? "sections" : null);
    mainRef.current?.scrollTo({ top: 0 });
  };
  const addPage = (title: string) => {
    const cp = newCustomPage(doc, title);
    updateDoc((d) => ({ ...d, customPages: [...(d.customPages ?? []), cp], pages: [...d.pages, { id: uid(), title: cp.title, enabled: true, pageId: cp.id }] }));
    goToPage(cp.id);
    setPanel("sections");
    if (!isDesktopScreen()) setSheet(true);
    toast.success(`${cp.title} er oprettet og vises i menuen.`);
  };
  const rewrite = async (id: string) => {
    const cur = site.sections.find((x) => x.id === id);
    if (!cur) return;
    if (aiRewrite) {
      setRewriting(true);
      const res = await aiRewrite(cur).catch(() => ({ ok: false as const, error: "Teksten kunne ikke skrives lige nu." }));
      setRewriting(false);
      if (res.ok) {
        patchSection(id, res.text);
        undoable("Sektionen har fået ny tekst.");
        return;
      }
      // Without AI the fixed wordings still give a new text.
      toast.error(res.error);
    }
    patchSection(id, rewriteText(cur, site));
    undoable("Sektionen har fået ny tekst.");
  };

  // Shows a section in the page: scrolls the canvas to it.
  const reveal = (id: string) => requestAnimationFrame(() => document.querySelector(`[data-sid="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const mainRef = useRef<HTMLElement>(null);
  const svcSection = doc.sections.find((x) => x.type === "services");
  // Opens a service's own page in the preview (or the front page again with null).
  const openService_ = (i: number | null) => {
    setServiceIdx(i);
    setPageId(null);
    if (i === null && svcSection) reveal(svcSection.id);
    else mainRef.current?.scrollTo({ top: 0 });
  };
  const select = (id: string | undefined) => {
    setSel(id);
    // The services section is edited as a list of services, each with its own page.
    if (id && id === svcSection?.id) {
      setPanel("services");
      if (!isDesktopScreen()) setSheet(true);
      return;
    }
    if (id) {
      setPanel("section");
      if (!isDesktopScreen()) setSheet(true);
    } else if (panel === "section") setPanel(null);
  };
  // The Google module's "Ret det nu": to the panel, section or portal page where it is fixed.
  const fixSeo = (fix: Exclude<SeoFix, { kind: "google" }>) => {
    if (fix.kind === "page") {
      window.open(areaHref("portal", fix.to.replace(/^\/portal/, "")), "_blank", "noopener");
      return;
    }
    if (fix.kind === "admin") return;
    goToPage(null);
    if (fix.kind === "panel") return openPanel(fix.panel);
    const found = doc.sections.find((x) => x.type === fix.type);
    if (found) {
      select(found.id);
      reveal(found.id);
    } else {
      add(fix.type);
      setPanel("section");
    }
  };
  const googlePanel = (locked: boolean) => (
    <GooglePanel
      site={doc}
      update={updateDoc}
      checkSlug={checkSlug}
      reviews={reviews?.length ?? doc.sections.find((x) => x.type === "testimonials")?.items?.length ?? 0}
      published={doc.status === "published"}
      locked={locked}
      onFix={fixSeo}
      statsHref={mode === "portal" ? areaHref("portal", `/google?site=${doc.id}`) : undefined}
      ai={!locked && seoAi ? ((kind) => seoAi(kind, doc)) satisfies SeoAi : undefined}
    />
  );
  const openPanel = (id: PanelId) => {
    // Galleri and Ydelser are sections of the page: open the section itself, if the page has one.
    const type = id === "gallery" ? "gallery" : null;
    // The page's own gallery, or else the front page's.
    const here = type ? site.sections.find((x) => x.type === type) : undefined;
    const front = type && !here ? doc.sections.find((x) => x.type === type) : undefined;
    const target = here ?? front;
    if (front || id === "services") setPageId(null);
    if (target) {
      setServiceIdx(null);
      setSel(target.id);
      setPanel("section");
      reveal(target.id);
    } else {
      setPanel(id);
      if (id === "services" && serviceIdx === null && svcSection) reveal(svcSection.id);
    }
    if (!isDesktopScreen()) setSheet(true);
  };
  const close = () => {
    setPanel(null);
    setSel(undefined);
    setSheet(false);
  };

  const tools = (s: Section, i: number) => (
    <div className="flex items-center gap-0.5 rounded-full border border-border bg-card p-1 font-sans text-foreground shadow-card">
      <span className="px-2 text-xs font-semibold">{SECTION_INFO[s.type].label}</span>
      <ToolBtn label="Flyt op" disabled={i === 0} onClick={() => move(s.id, -1)}><ArrowUp className="h-3.5 w-3.5" /></ToolBtn>
      <ToolBtn label="Flyt ned" disabled={i === site.sections.length - 1} onClick={() => move(s.id, 1)}><ArrowDown className="h-3.5 w-3.5" /></ToolBtn>
      <ToolBtn label="Kopiér" onClick={() => duplicate(s.id)}><Copy className="h-3.5 w-3.5" /></ToolBtn>
      <ToolBtn label="Slet" onClick={() => remove(s.id)}><Trash2 className="h-3.5 w-3.5" /></ToolBtn>
    </div>
  );

  // Booking switched on: the main buttons say "Book tid", unless the owner already chose booking words.
  const bookingSwitchedOn = () => {
    const isBooking = (l: string | undefined) => !!l && /book|bestil tid/i.test(l);
    const touched = doc.sections.some((x) => x.ctaLabel !== undefined && !isBooking(x.ctaLabel) && (x.type === "hero" || x.type === "cta"));
    if (!touched) return;
    updateDoc((s) => ({ ...s, sections: s.sections.map((x) => ((x.type === "hero" || x.type === "cta") && x.ctaLabel !== undefined && !isBooking(x.ctaLabel) ? { ...x, ctaLabel: "Book tid" } : x)) }));
    undoable("Knapperne siger nu “Book tid”.");
  };
  const missingSection = (type: SectionType, text: string) => (
    <div className="space-y-4 text-[15px]">
      <p className="text-muted-foreground">{text}</p>
      <Button onClick={() => { add(type); setPanel("section"); }}><Plus className="h-4 w-4" /> Tilføj {SECTION_INFO[type].label.toLowerCase()}</Button>
    </div>
  );

  const body =
    panel === "section" && section ? (
      <SectionEditor
        site={site}
        section={section}
        update={update}
        patch={(p) => patchSection(section.id, p)}
        upload={uploadImage}
        reviews={reviews}
        reviewsLink={reviewsLink}
        onBack={() => { setSel(undefined); setPanel("sections"); }}
        onMove={(d) => move(section.id, d)}
        onDuplicate={() => duplicate(section.id)}
        onDelete={() => remove(section.id)}
        onRewrite={() => void rewrite(section.id)}
        onOpenPage={(slug) => setServicePage(slug)}
        rewriting={rewriting}
        onOpenSettings={() => setPanel("business")}
        onEditServices={() => setPanel("services")}
      />
    ) : panel === "sections" || panel === "section" ? (
      <SectionList site={site} onOpen={(id) => { select(id); reveal(id); }} onMove={move} onAdd={(t) => { add(t); setPanel("section"); }} />
    ) : panel === "design" ? (
      <DesignPicker site={doc} update={updateDoc} input={input} reviews={reviews} />
    ) : panel === "colors" ? (
      <ColorsPanel site={doc} update={updateDoc} />
    ) : panel === "business" ? (
      <BusinessFields site={doc} update={updateDoc} upload={uploadImage} />
    ) : panel === "gallery" ? (
      missingSection("gallery", "Siden har ikke et galleri endnu. Et galleri viser jeres arbejde, lokaler eller produkter.")
    ) : panel === "services" ? (
      svcSection ? (
        <ServicesPanel
          site={doc}
          section={svcSection}
          update={updateDoc}
          upload={uploadImage}
          open={serviceIdx}
          onOpen={openService_}
          onRemove={(title) => undoable(`${title || "Ydelsen"} er slettet.`)}
          onSectionSettings={() => { setServiceIdx(null); setSel(svcSection.id); setPanel("section"); reveal(svcSection.id); }}
        />
      ) : (
        missingSection("services", "Siden har ikke en sektion med ydelser endnu.")
      )
    ) : panel === "menu" ? (
      <MenuPanel site={doc} update={updateDoc} onAddPage={addPage} onOpenPage={goToPage} onRemovePage={(id) => { if (pageId === id) goToPage(null); }} />
    ) : panel && isModule(panel) ? (
      panel === "booking" && modules.includes("booking") && bookingSetup ? (
        <div className="space-y-8">
          {bookingSetup(doc, bookingSwitchedOn)}
          <details className="rounded-xl border border-border p-4 text-[14px]">
            <summary className="cursor-pointer font-semibold">Bruger I et andet bookingsystem?</summary>
            <div className="mt-4"><BookingFields site={doc} update={updateDoc} /></div>
          </details>
        </div>
      ) : (
        panel === "google" && modules.includes("google") ? (
          googlePanel(false)
        ) : (
          <ModulePanel id={panel} unlocked={modules.includes(panel)} plans={plans} mode={mode} unread={unread}>
            {panel === "booking" ? <BookingFields site={doc} update={updateDoc} /> : panel === "google" ? googlePanel(true) : null}
          </ModulePanel>
        )
      )
    ) : panel === "assistant" ? (
      <Assistant onApply={(text) => { let res: string[] = []; updateDoc((s) => { const r = applyInstruction(s, text); res = r.applied; return r.site; }); return res; }} />
    ) : null;
  const title = panel === "section" && section ? SECTION_INFO[section.type].label : panel && panel !== "section" ? PANEL_TITLE[panel] : "";
  const TitleIcon = panel === "section" && section ? SECTION_INFO[section.type].icon : panel && isModule(panel) ? MODULE_ICON[panel] : TASKS.find((t) => t.id === panel)?.icon ?? LayoutList;
  const activeTask: PanelId | null = panel === "section" && section ? (section.type === "gallery" ? "gallery" : section.type === "services" ? "services" : "sections") : panel;

  const status = (
    <span role="status" aria-live="polite" className={`flex shrink-0 items-center gap-1.5 text-[14px] font-medium ${saved === "error" ? "text-destructive" : "text-primary"}`}>
      {saved === "error" ? <><AlertTriangle className="h-4 w-4" />Kunne ikke gemme</> : saved === "saving" ? <><Loader2 className="h-4 w-4 animate-spin" /><span className="sr-only lg:not-sr-only">Gemmer…</span></> : <><CircleCheck className="h-4 w-4" /><span className="sr-only lg:not-sr-only">Gemmes automatisk</span></>}
    </span>
  );

  const stockSettings = useMemo(
    () => ({ enabled: stock, industry: site.business.tradeId ?? site.business.industry, onPicked: (photos: PickedPhoto[]) => updateDoc((s) => ({ ...s, credits: { ...s.credits, ...Object.fromEntries(photos.map((p) => [p.url, p.credit])) } })) }),
    [stock, site.business.industry, site.business.tradeId, updateDoc],
  );
  const cheapest = Math.min(...plans.map((p) => p.monthly));
  // A customer with a plan has the modules; they are not asked to pay again.
  const paying = mode === "portal" && modules.length > 0;
  const live = site.status === "published";
  const awaiting = site.status === "published-pending";
  const wideDesign = panel === "design";

  return (
    <StockContext.Provider value={stockSettings}>
    <div className="flex h-[100dvh] flex-col bg-muted">
      {/* Top bar: which page, how it is shown, saving, undo and publishing. */}
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-card px-2 py-2 sm:gap-3 sm:px-4">
        {back}
        <PageSwitcher site={doc} current={custom?.title ?? openService?.title ?? null} currentPage={custom?.id ?? null} onHome={() => goToPage(null)} onService={(slug) => { setServicePage(slug); }} onPage={goToPage} onAddPage={addPage} onSection={(id) => { goToPage(null); select(id); reveal(id); }} />
        <div className="hidden rounded-xl bg-secondary p-1 md:flex" role="radiogroup" aria-label="Vis siden som">
          {(["desktop", "mobile"] as const).map((k) => { const D = DEVICES[k]; return (
            <button key={k} type="button" role="radio" aria-checked={device === k} onClick={() => setDevice(k)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[14px] font-semibold ${device === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
              <D.icon className="h-4 w-4" />{D.label}
            </button>
          ); })}
        </div>
        {status}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="sm" onClick={undo} disabled={!past.length} title="Fortryd (Ctrl+Z)"><Undo2 className="h-4 w-4" /><span className="hidden xl:inline">Fortryd</span></Button>
          <Button variant="ghost" size="icon" onClick={redo} disabled={!future.length} aria-label="Gentag" title="Gentag" className="hidden sm:inline-flex"><Redo2 className="h-4 w-4" /></Button>
          {mode === "portal" && !live && (
            // The working site (form, booking) before it is published; asks for a plan if there is none.
            <a href={areaHref("portal", `/test/${site.id}`)} target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-[14px] font-semibold hover:border-foreground/30 md:flex" title="Prøv siden, som den virker for dine kunder">
              <FlaskConical className="h-4 w-4" /> Test siden
            </a>
          )}
          {live ? (
            <a href={`/site/${site.seo.slug}`} target="_blank" rel="noreferrer" onClick={(e) => { if (mode !== "portal") e.preventDefault(); }} className="ml-1 flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1 pl-4 pr-1 text-[14px] font-semibold">
              <span className="h-2 w-2 rounded-full bg-primary" /> Live <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground"><ExternalLink className="h-4 w-4" /></span>
            </a>
          ) : (
            <button type="button" onClick={() => setPublish(true)} className="ml-1 flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 py-1 pl-4 pr-1 text-[14px] font-semibold transition hover:bg-primary/15">
              <span className="hidden sm:inline">{awaiting ? "Venter på udgivelse" : paying ? "Udgiv" : <>Udgiv · fra {cheapest} kr./md.</>}</span>
              <span className="sm:hidden">{awaiting ? "Venter" : "Udgiv"}</span>
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-primary-foreground"><ArrowRight className="h-4 w-4" /></span>
            </button>
          )}
        </div>
      </header>

      {/* The tasks: each opens its own panel. */}
      {/* Two groups: the site itself, then the modules of the plan. The same on every page. */}
      <TaskBar
        groups={[TASKS, MODULES.map((m) => ({ id: m.id, label: m.label, icon: MODULE_ICON[m.id], locked: !modules.includes(m.id), badge: m.id === "henvendelser" ? unread : 0 }))]}
        active={activeTask}
        onPick={(id) => (activeTask === id ? close() : openPanel(id as PanelId))}
        end={mode === "portal" && (
          <a href={areaHref("portal", "/hjaelp")} aria-label="Hjælp" title="Hjælp" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:text-foreground"><CircleHelp className="h-4 w-4" /></a>
        )}
      />

      <div className="relative flex min-h-0 flex-1">
        {/* The page, at the chosen device width. */}
        <main ref={mainRef} className="relative min-w-0 flex-1 overflow-y-auto p-3 pb-24 sm:p-6" onClick={(e) => { if (e.target === e.currentTarget) select(undefined); }}>
          {servicePage && (
            <div className="mx-auto mb-3 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm shadow-card">
              <span>Du ser siden for <strong>{openService?.title}</strong>.</span>
              <span className="flex gap-2">
                {panel !== "services" && <Button size="sm" onClick={() => openPanel("services")}>Rediger ydelsen</Button>}
                <Button size="sm" variant="outline" onClick={() => openService_(null)}>Tilbage til forsiden</Button>
              </span>
            </div>
          )}
          <ScaledCanvas width={DEVICES[device].width}>
            {servicePage ? (
              // A service page is made from the services section, so a click there opens it.
              <SiteRenderer site={doc} reviews={reviews} page={servicePage} onOpenPage={openPage} onSelect={() => openPanel("services")} compact={device === "mobile"} />
            ) : (
              <SiteRenderer site={doc} page={custom?.slug} reviews={reviews} selectedId={sel} onSelect={select} onOpenPage={openPage} onEditText={patchSection} compact={device === "mobile"} sectionTools={tools} />
            )}
          </ScaledCanvas>
          <EditHint />
        </main>

        {/* The open task, on the right (computer and large tablets). */}
        {panel && body && (
          // Over the page rather than beside it, so the page keeps its full width while a panel is open.
          <aside className={`absolute inset-y-0 right-0 z-30 hidden flex-col border-l border-border bg-card shadow-float animate-in slide-in-from-right-8 fade-in duration-200 lg:flex ${wideDesign ? "w-[min(52vw,680px)]" : "w-[440px]"}`}>
            <div className="flex items-center gap-3 border-b border-border px-5 py-4">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><TitleIcon className="h-5 w-5" /></span>
              <h2 className="min-w-0 flex-1 truncate font-display text-xl font-bold">{title}</h2>
              <Button variant="ghost" size="icon" onClick={close} aria-label="Luk" className="rounded-full bg-secondary"><X className="h-4 w-4" /></Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{body}</div>
            <div className="border-t border-border px-5 py-3">{status}</div>
          </aside>
        )}
      </div>

      {/* Phones and small tablets: the task opens as a sheet from the bottom. */}
      <Sheet open={sheet && !!body} onOpenChange={(o) => { setSheet(o); if (!o) { setPanel(null); setSel(undefined); } }}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4 lg:hidden">
          <SheetHeader className="mb-3 flex-row items-center gap-3 space-y-0 pr-8 text-left">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><TitleIcon className="h-4 w-4" /></span>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          {body}
        </SheetContent>
      </Sheet>

      <PublishDialog open={publish} onOpenChange={setPublish} site={doc} missing={missing} plans={plans} mode={mode} paying={paying} onSubmit={async () => {
        if (requestPublish) {
          // The last edits must be saved before the site is sent.
          flush();
          await chain.current;
          const res = await requestPublish().catch(() => ({ ok: false as const, error: "Siden kunne ikke sendes. Prøv igen." }));
          if (!res.ok) return res;
        }
        updateDoc((s) => ({ ...s, status: "published-pending" }));
        setPublish(false);
        toast.success("Tak! Vi gennemgår siden og giver besked, når den er live.");
        return { ok: true as const };
      }} />
    </div>
    </StockContext.Provider>
  );
}

const isModule = (id: PanelId): id is ModuleId => MODULES.some((m) => m.id === id);

// A module: what it does, and either the module itself or what it takes to get it.
// `children` is what the customer can already use without the plan (a booking link, Google texts).
function ModulePanel({ id, unlocked, plans, mode, unread, children }: { id: ModuleId; unlocked: boolean; plans: Plan[]; mode: "draft" | "portal"; unread: number; children?: ReactNode }) {
  const m = moduleInfo(id);
  const Icon = MODULE_ICON[id];
  const plan = [...plans].filter((p) => planModules(p).includes(id)).sort((a, b) => a.monthly - b.monthly)[0];
  // Modules that are planned but not built yet say so honestly, also to customers who have them.
  const soon = id !== "henvendelser" && id !== "booking" && id !== "google";
  const intro = (
    <div className="rounded-2xl border border-border bg-gradient-to-br from-primary/10 to-transparent p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-card text-primary shadow-card"><Icon className="h-6 w-6" /></span>
        {soon && <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background">Kommer snart</span>}
      </div>
      <p className="mt-4 text-[17px] font-semibold leading-snug">{m.pitch}</p>
      <ul className="mt-3 space-y-2 text-[14px]">
        {m.points.map((p) => <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{p}</li>)}
      </ul>
    </div>
  );
  if (!unlocked)
    return (
      <div className="space-y-6">
        {intro}
        <div className="space-y-3 rounded-2xl border border-border p-5">
          <p className="flex items-center gap-2 text-[15px] font-semibold"><Lock className="h-4 w-4" /> {plan ? "Med et abonnement" : "Kræver et abonnement"}{plan && <span className="font-normal text-muted-foreground">· fra {plan.monthly} kr./md.</span>}</p>
          <p className="text-[14px] text-muted-foreground">{mode === "draft" ? "Opret en gratis konto, og byg siden færdig. Du vælger plan, når siden skal på nettet." : "Du kan bygge og rette hele siden uden plan. Modulet slås til, når du vælger et abonnement. Alle abonnementer har alle moduler."}</p>
          <Button asChild className="w-full"><a href={areaHref("portal", mode === "draft" ? "/opret-konto" : "/abonnement")}>{mode === "draft" ? "Opret gratis konto" : "Vælg plan"} <ArrowRight className="h-4 w-4" /></a></Button>
        </div>
        {children && (
          <div className="space-y-4 border-t border-border pt-6">
            {id !== "booking" && <h3 className="text-[15px] font-semibold">Det kan du allerede nu</h3>}
            {children}
          </div>
        )}
      </div>
    );
  return (
    <div className="space-y-6">
      {id === "henvendelser" ? (
        <div className="space-y-3 rounded-2xl border border-border p-5">
          <p className="text-[17px] font-semibold">{unread ? `${unread} ${unread === 1 ? "ny besked" : "nye beskeder"}` : "Ingen nye beskeder"}</p>
          <p className="text-[14px] text-muted-foreground">Beskeder fra kontaktformularen kommer i indbakken og på din login-mail.</p>
          <Button asChild className="w-full"><a href={areaHref("portal", "/henvendelser")}>Åbn indbakken <ArrowRight className="h-4 w-4" /></a></Button>
        </div>
      ) : (
        intro
      )}
      {soon && <p className="rounded-xl bg-secondary p-4 text-[14px]"><b>Vi bygger det nu.</b> Det er med i din plan, og du får besked, så snart det er klar.</p>}
      {children && (
        <div className="space-y-4 border-t border-border pt-6">
          {children}
        </div>
      )}
    </div>
  );
}

// "Du retter: Forside · Skift side": the front page, the customer's own pages, each service's
// own page, a jump to any section of the front page, and a new page.
function PageSwitcher({ site, current, currentPage, onHome, onService, onPage, onAddPage, onSection }: { site: Site; current: string | null; currentPage: string | null; onHome: () => void; onService: (slug: string) => void; onPage: (id: string) => void; onAddPage: (title: string) => void; onSection: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const match = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  const own = (site.customPages ?? []).filter((p) => match(p.title));
  const services = (site.sections.find((x) => x.type === "services")?.items ?? []).filter((it) => it.title.trim() && match(it.title));
  const sections = site.sections.filter((x) => match(x.heading || SECTION_INFO[x.type].label) || match(SECTION_INFO[x.type].label));
  const go = (fn: () => void) => { fn(); setOpen(false); setQ(""); };
  const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] hover:bg-secondary";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="flex min-w-0 items-center gap-2 rounded-2xl border border-border py-1 pl-3 pr-1 transition hover:border-foreground/30" aria-label="Skift side">
          <FileText className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block" />
          <span className="min-w-0 text-left leading-tight">
            <span className="hidden text-[12px] text-muted-foreground sm:block">Du retter</span>
            <span className="block max-w-[9rem] truncate text-[15px] font-semibold sm:max-w-[12rem]">{current ?? "Forside"}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 rounded-xl bg-primary/10 px-2.5 py-1.5 text-[14px] font-semibold"><span className="hidden sm:inline">Skift side</span><ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[22rem] max-w-[calc(100vw-1rem)] p-3">
        <div className="mb-2 px-1 text-[15px] font-semibold">Hvilken side vil du rette?</div>
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg efter en side" className="pl-9" autoFocus aria-label="Søg efter en side" />
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sider</div>
          {match("Forside") && (
            <button type="button" className={`${row} ${current === null ? "bg-primary/10 font-semibold" : ""}`} onClick={() => go(onHome)}>
              <House className="h-4 w-4 text-muted-foreground" /> <span className="flex-1">Forside</span>{current === null && <Check className="h-4 w-4 text-primary" />}
            </button>
          )}
          {own.map((p) => (
            <button key={p.id} type="button" className={`${row} ${currentPage === p.id ? "bg-primary/10 font-semibold" : ""}`} onClick={() => go(() => onPage(p.id))}>
              <FileText className="h-4 w-4 text-muted-foreground" /> <span className="min-w-0 flex-1 truncate">{p.title}</span>{currentPage === p.id && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
          {services.length > 0 && <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Ydelser</div>}
          {services.map((it) => (
            <button key={it.title} type="button" className={`${row} ${current === it.title && !currentPage ? "bg-primary/10 font-semibold" : ""}`} onClick={() => go(() => onService(serviceSlug(it.title)))}>
              <Wrench className="h-4 w-4 text-muted-foreground" /> <span className="min-w-0 flex-1 truncate">{it.title}</span>{current === it.title && <Check className="h-4 w-4 text-primary" />}
            </button>
          ))}
          {sections.length > 0 && <div className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Afsnit på forsiden</div>}
          {sections.map((x) => {
            const info = SECTION_INFO[x.type];
            return (
              <button key={x.id} type="button" className={row} onClick={() => go(() => onSection(x.id))}>
                <info.icon className="h-4 w-4 text-muted-foreground" />
                <span className="min-w-0 flex-1"><span className="block truncate">{info.label}</span>{x.heading && <span className="block truncate text-[12px] text-muted-foreground">{x.heading}</span>}</span>
              </button>
            );
          })}
        </div>
        <form
          className="mt-2 flex gap-2 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAddPage(name);
            setName("");
            setOpen(false);
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ny side, fx Menukort" aria-label="Navn på ny side" maxLength={60} />
          <Button type="submit" disabled={!name.trim()}><Plus className="h-4 w-4" /> Opret</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

const remember = (key: string) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Private mode: the hint simply comes back next time.
  }
};

// The one thing to know, shown over the page until it is closed.
function EditHint() {
  const KEY = "nemweb.editor.hint";
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(localStorage.getItem(KEY) !== "1");
    } catch {
      setShow(true);
    }
    // It goes by itself after a while, so it does not cover the page (on a phone above all).
    const t = setTimeout(() => setShow(false), 9000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="pointer-events-none sticky bottom-4 z-20 mt-4 flex justify-center">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-foreground px-5 py-3 text-[14px] font-medium text-background shadow-lg sm:text-[15px]">
        <Sparkles className="h-4 w-4 shrink-0" />
        Klik på en tekst for at rette den. Klik på et afsnit for at skifte billede og meget mere.
        <button type="button" aria-label="Luk tippet" onClick={() => { setShow(false); remember(KEY); }} className="grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-background/15"><X className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

function ToolBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-full hover:bg-secondary disabled:opacity-30">
      {children}
    </button>
  );
}

type PublishResult = { ok: true } | { ok: false; error: string; reason?: "verify" | "limit" | undefined };

function PublishDialog({ open, onOpenChange, site, missing, plans, mode, paying, onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; site: Site; missing: string[]; plans: Plan[]; mode: "draft" | "portal"; paying: boolean; onSubmit: () => Promise<PublishResult> }) {
  const pending = site.status === "published-pending";
  const live = site.status === "published";
  const cheapest = Math.min(...plans.map((p) => p.monthly));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Extract<PublishResult, { ok: false }> | null>(null);
  useEffect(() => { if (open) setError(null); }, [open]);
  const send = async () => {
    setBusy(true);
    const res = await onSubmit();
    setBusy(false);
    setError(res.ok ? null : res);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{live ? "Siden er live" : pending ? "Sendt til udgivelse" : "Klar til at gå live?"}</DialogTitle>
          <DialogDescription>{live ? "Ændringer, du laver, gemmes og vises på siden med det samme." : pending ? "Vi gennemgår siden nu." : "Et sidste tjek, før siden bliver offentlig."}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 text-sm">
          <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />Adresse: <b>{site.seo.slug}.nemweb.dk</b></li>
          {site.seo.title && site.seo.description ? (
            <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />Titel og beskrivelse til Google er udfyldt</li>
          ) : (
            <li className="flex gap-2 text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" />Udfyld titel og beskrivelse under Indstillinger</li>
          )}
          {mode === "portal" && (
            <li className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-primary" />Beskeder fra kontaktformularen sendes til din login-mail</li>
          )}
          {missing.map((m) => (
            <li key={m} className="flex gap-2 text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" />{m}</li>
          ))}
        </ul>
        {mode === "draft" ? (
          <>
            <p className="rounded-xl bg-secondary p-3 text-sm">Opret en gratis konto for at gemme siden sikkert og sende den til udgivelse. Siden flytter med over på din konto. Abonnement fra {cheapest} kr./md. (ekskl. moms), når siden går live.</p>
            <Button asChild><a href={areaHref("portal", "/opret-konto")}>Opret gratis konto</a></Button>
          </>
        ) : live || pending ? (
          <p className="rounded-xl bg-secondary p-3 text-sm">{live ? "Din side kan ses af alle. Vi får besked, når du retter i den." : "Vi gennemgår siden og giver besked på mail, når den er live. Du kan roligt fortsætte med at rette."}</p>
        ) : (
          <>
            <p className="rounded-xl bg-secondary p-3 text-sm">{paying ? "Siden er med i dit abonnement. Vi gennemgår den, inden den går live, og giver besked på mail. Vil du bruge dit eget domæne, så skriv til os under Support." : `Vi gennemgår siden, inden den går live, og kontakter dig om abonnement (fra ${cheapest} kr./md. ekskl. moms) og eget domæne.`}</p>
            {error && (
              <div className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                {error.error}
                {error.reason === "limit" && <a href={areaHref("portal", "/abonnement")} className="mt-2 block font-semibold underline">Se planer</a>}
                {error.reason === "verify" && <a href={areaHref("portal", "/profil")} className="mt-2 block font-semibold underline">Send linket igen</a>}
              </div>
            )}
            <Button onClick={() => void send()} disabled={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Sender…</> : "Send til udgivelse"}</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Assistant({ onApply }: { onApply: (t: string) => string[] }) {
  const [text, setText] = useState("");
  const [log, setLog] = useState<{ q: string; a: string }[]>([]);
  const send = () => {
    if (!text.trim()) return;
    const applied = onApply(text);
    setLog((l) => [...l, { q: text, a: applied.length ? applied.join(". ") + "." : "Det kan jeg ikke endnu. Prøv fx: “mørkere farver”, “mere moderne”, “brug grøn” eller “kortere tekster”." }]);
    setText("");
  };
  return (
    <div className="space-y-3">
      <div>
        <div className="font-semibold">Assistent</div>
        <p className="text-xs text-muted-foreground">Skriv, hvad du vil ændre, på almindeligt dansk.</p>
      </div>
      {log.length > 0 && (
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {log.map((m, i) => (
            <div key={i} className="space-y-1 text-sm">
              <div className="ml-6 rounded-lg bg-primary px-3 py-2 text-primary-foreground">{m.q}</div>
              <div className="mr-6 rounded-lg bg-secondary px-3 py-2">{m.a}</div>
            </div>
          ))}
        </div>
      )}
      <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Fx: brug mørkere farver og kortere tekster" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <Button className="w-full" onClick={send}><Sparkles className="h-4 w-4" /> Udfør</Button>
    </div>
  );
}
