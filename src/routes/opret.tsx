import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Children, cloneElement, isValidElement, useEffect, useId, useMemo, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, Brush, Building2, CalendarCheck, Check, Dumbbell, Ellipsis, FileText, GraduationCap, Hammer, HeartPulse, Monitor, Scale, ShoppingBag, Tractor, Image as ImageIcon, ImagePlus, Loader2, MessageSquareQuote, Palette, Phone, Plus, RefreshCw, Search, Sparkles, Store, Tag, Truck, Users, UtensilsCrossed, Wrench, X, Zap, Briefcase, Droplets, Scissors, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/marketing-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { SiteRenderer } from "@/components/site-renderer";
import { ScaledPreview } from "@/components/scaled-preview";
import { DictateButton } from "@/components/dictate-button";
import { HoursEditor } from "@/components/hours-editor";
import { DEFAULT_HOURS, INDUSTRIES, designInput, hoursSummary, isEmail, isPhone, WIZARD_KEY, buildSite, proposeDesigns, recommendPages, saveSite, templateFor, type IndustryId, type SiteCopy, type SectionItem, type Site, type WizardData } from "@/lib/site";
import { SPECIALTIES } from "@/lib/specialties";
import { CATEGORIES, searchTrades, tradeById, tradesIn, type Trade } from "@/lib/trades";
import { iconFor } from "@/lib/design/icons";
import { blobToBase64, blobToDataUrl, compressImage, compressLogo, dominantColor } from "@/lib/image";
import { NEUTRAL_PERSONA } from "@/lib/design/persona";
import { PRESETS, PRESET_FILTERS, presetById, presetDesign } from "@/lib/design/presets";
import { DesignDialog } from "@/components/design-dialog";
import { getCardPhotos, getPublicConfig, searchStockPhotos, trackStockDownload } from "@/functions/public";
import { StockContext, StockPicker, type PickedPhoto } from "@/components/stock-picker";
import { getCustomerMe, wizardSignup } from "@/functions/auth";
import { portalCreateSite, portalSiteAllowance, portalUploadImage, portalWriteSiteTexts } from "@/functions/portal";
import { areaHref } from "@/lib/areas";
import { trackNemweb } from "@/lib/track";
import { remixDesign, type Candidate, type Design, type HeroLayout } from "@/lib/design/dna";
import { hexToOklch } from "@/lib/design/color";

export const Route = createFileRoute("/opret")({
  head: () => ({
    meta: [
      { title: "Opret din hjemmeside – NemWeb" },
      { name: "description", content: "Svar på få spørgsmål, og få en færdig hjemmeside til din virksomhed." },
      { property: "og:title", content: "Opret din hjemmeside – NemWeb" },
      { property: "og:description", content: "Få en færdig hjemmeside på få minutter." },
    ],
  }),
  loader: () => getPublicConfig(),
  component: Wizard,
});

// Same order as moneyweb's wizard: who you are, what you do, where, the look, then the
// extras, and the e-mail last, before any proposal is shown.
const STEPS = ["Velkommen", "Branche", "Virksomhed", "Områder", "Stil", "Sidste valg", "Funktioner", "Logo og billeder", "Kontakt", "Din side"];
const S = { welcome: 0, industry: 1, business: 2, areas: 3, style: 4, choice: 5, features: 6, logo: 7, photos: 7, gate: 8, proposals: 9 } as const;
// Logo and photos share one step (both optional uploads); the logo comes first on it.
const REGIONS = ["Nordjylland", "Midtjylland", "Sønderjylland", "Fyn", "Sjælland", "Hovedstaden", "Lolland-Falster", "Bornholm", "Hele landet"];

const EMPTY: WizardData = {
  // No preselected industry: a salon that skipped it got an electrician's texts.
  business: { name: "", industry: "" as IndustryId, description: "", location: "", phone: "", email: "", website: "" },
  goals: ["Få flere henvendelser"],
  specialties: [],
  images: [],
  cta: "contact",
  persona: NEUTRAL_PERSONA,
  mode: "any",
  primary: "",
  audience: "",
  pages: [],
};

const ICONS: Record<IndustryId, LucideIcon> = { elektriker: Zap, vvs: Droplets, restaurant: UtensilsCrossed, rengoering: Sparkles, skoenhed: Scissors, fitness: Dumbbell, konsulent: Briefcase, byggeri: Wrench, andet: Store };

const SWATCHES = ["#1f4fd1", "#2f8f6b", "#c2372f", "#d4651c", "#7c3aed", "#0f766e", "#b5615a", "#111111"];

const FEATURES: { page: string; label: string; text: string; icon: LucideIcon; fixed?: boolean }[] = [
  { page: "Forside", label: "Forside", text: "Topsektion med jeres budskab", icon: Building2, fixed: true },
  { page: "Ydelser", label: "Ydelser", text: "Det, I tilbyder", icon: Wrench, fixed: true },
  { page: "Om os", label: "Om os", text: "Hvem I er", icon: Users },
  { page: "Kontakt", label: "Kontaktformular", text: "Beskeder direkte på mail", icon: Phone },
  { page: "Galleri", label: "Galleri", text: "Jeres billeder", icon: ImageIcon },
  { page: "Udtalelser", label: "Anmeldelser", text: "Hvad kunderne siger", icon: MessageSquareQuote },
  { page: "Priser", label: "Priser", text: "Pakker eller prisliste", icon: Tag },
];

const MAX_IMAGES = { draft: 12, account: 20 };

// "Storegade 10, 8700 Horsens" -> "Horsens", used in the site's texts.
const cityFrom = (address: string) => /\b\d{4}\s+([A-Za-zÆØÅæøå .-]+)$/.exec(address.trim())?.[1]?.trim() ?? "";

function Wizard() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<WizardData>(EMPTY);
  const [owner, setOwner] = useState("");
  const [regions, setRegions] = useState<string[]>([]);
  const [visit, setVisit] = useState<boolean | null>(null);
  // Admin → Google og statistik counts how many open the guide and how many make an account.
  useEffect(() => trackNemweb("start"), []);
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [account, setAccount] = useState(false);
  // Set when the e-mail already had an account: the site is then only kept in this browser until login.
  const [sentTo, setSentTo] = useState<string | null>(null);
  // A logged-in customer whose plan has no room for another site is told right away.
  const [allowance, setAllowance] = useState<{ used: number; allowed: number } | null>(null);
  const full = !!allowance && allowance.used >= allowance.allowed;
  const [logoColor, setLogoColor] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(WIZARD_KEY) || "{}");
      if (saved.data) setD({ ...EMPTY, ...saved.data, business: { ...EMPTY.business, ...saved.data.business }, persona: { ...NEUTRAL_PERSONA, ...saved.data.persona } });
      if (typeof saved.visit === "boolean") setVisit(saved.visit);
      if (typeof saved.owner === "string") setOwner(saved.owner);
      if (Array.isArray(saved.regions)) setRegions(saved.regions);
      // The proposals themselves are not saved; after a reload the customer lands on the
      // last step before them.
      if (typeof saved.step === "number") setStep(Math.min(saved.step, S.gate));
    } catch {}
    setLoaded(true);
    // Logged-in customers upload straight to their account; drafts keep images in the browser.
    getCustomerMe()
      .then(async (me) => {
        setAccount(!!me);
        if (me) setAllowance((await portalSiteAllowance()).drafts);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(WIZARD_KEY, JSON.stringify({ step: Math.min(step, S.gate), data: d, visit, owner, regions }));
    } catch {
      toast.error("Browseren har ikke plads til flere billeder. Fjern nogle, eller fortsæt uden.");
    }
  }, [d, step, visit, owner, regions, loaded]);

  // An error is about the answer as it was; it goes as soon as the answer changes.
  useEffect(() => setErr(null), [d, owner, visit, regions]);

  const setB = <K extends keyof WizardData["business"]>(k: K, v: WizardData["business"][K]) => setD((p) => ({ ...p, business: { ...p.business, [k]: v } }));
  const b = d.business;
  const config = Route.useLoaderData();
  const addCredits = (photos: PickedPhoto[]) => setD((p) => ({ ...p, credits: { ...p.credits, ...Object.fromEntries(photos.map((x) => [x.url, x.credit])) } }));

  const upload = async (file: File, kind: "logo" | "photo") => {
    const { blob, width, height } = kind === "logo" ? await compressLogo(file) : await compressImage(file, account ? 1600 : 1000, account ? 0.82 : 0.72);
    if (!account) return blobToDataUrl(blob);
    const res = await portalUploadImage({ data: { data: await blobToBase64(blob), width, height } });
    if (!res.ok) throw new Error(res.error);
    return res.url;
  };

  const go = (to: number) => { setErr(null); setStep(to); window.scrollTo({ top: 0 }); };
  const next = () => {
    setErr(null);
    if (step === S.welcome && !owner.trim()) return setErr("Skriv dit navn.");
    if (step === S.industry) {
      if (!b.industry) return setErr("Vælg jeres branche, så teksterne passer til jer.");
      if (b.industry === "andet" && !b.trade?.trim()) return setErr("Skriv kort, hvad I laver.");
    }
    if (step === S.business) {
      if (!b.name.trim()) return setErr("Skriv virksomhedens navn.");
      if (visit === null) return setErr("Fortæl, om kunderne kan besøge jer.");
      if (visit && !b.address?.trim()) return setErr("Skriv adressen, så kunderne kan finde jer.");
      // With an address the area is known, so "Hvor arbejder I?" is skipped.
      if (visit) return go(S.style);
    }
    if (step === S.areas && !regions.length && !b.location.trim()) return setErr("Vælg mindst ét område, eller skriv hvor I arbejder.");
    // Pages follow the industry and goal until the customer changes them.
    if (step === S.style && !d.pages.length) setD((p) => ({ ...p, pages: recommendPages(p.business.industry, p.goals) }));
    // The e-mail is the last step; a logged-in customer goes straight to the proposals.
    if (step === S.photos) return go(account ? S.proposals : S.gate);
    go(step + 1);
  };
  const back = () => go(step === S.gate && !d.pages.length ? S.choice : step === S.style && visit ? S.business : Math.max(0, step - 1));
  const skippable = step === S.features || step === S.photos;

  // What goes into the site: goals follow the chosen call to action, and enough photos get a gallery.
  const finalData = useMemo<WizardData>(() => {
    const goals = d.cta === "booking" ? ["Online booking"] : d.cta === "quote" ? ["Modtage tilbudsforespørgsler"] : ["Få flere henvendelser"];
    const pages = d.pages.length ? d.pages : recommendPages(b.industry, goals);
    const withGallery = (d.images?.length ?? 0) >= 3 && !pages.includes("Galleri") ? [...pages, "Galleri"] : pages;
    const location = b.location.trim() || (b.address ? cityFrom(b.address) : "") || regions.filter((r) => r !== "Hele landet").join(", ") || "hele landet";
    return { ...d, goals, pages: withGallery, business: { ...b, location, hours: visit ? b.hours ?? DEFAULT_HOURS : undefined, address: visit ? b.address : undefined } };
  }, [d, b, visit, regions]);

  const wide = step === S.proposals || step === S.style || step === S.industry ? "max-w-6xl" : step === S.gate ? "max-w-5xl" : [S.industry, S.features, S.choice].includes(step as 1) ? "max-w-4xl" : "max-w-2xl";
  return (
    <div className="min-h-screen bg-background">
      <header className="container-page flex h-16 items-center justify-between">
        <Logo />
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">Afbryd</Link>
      </header>
      {/* The progress row has its own width: eleven labels do not fit the narrow steps. */}
      <div className="container-page max-w-5xl pt-4">
        <ol className="flex gap-1" aria-label="Trin">
          {STEPS.map((label, i) => (
            <li key={label} className="min-w-0 flex-1" aria-current={i === step ? "step" : undefined}>
              <div className={`h-1 rounded-full transition ${i <= step ? "bg-primary" : "bg-border"}`} />
              <div className={`mt-2 hidden truncate text-[11px] lg:block ${i === step ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{label}</div>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs font-semibold text-muted-foreground lg:hidden">Trin {step + 1} af {STEPS.length}: {STEPS[step]}</p>
      </div>
      <div className={`container-page pb-28 pt-8 ${wide}`}>
        {full ? (
          <div className="rounded-2xl border border-accent bg-accent/15 p-5 text-[15px]" role="status">
            <p className="font-semibold">Du har allerede {allowance!.allowed === 1 ? "en kladde" : `${allowance!.allowed} kladder`}, som er det, din plan giver.</p>
            <p className="mt-1 text-muted-foreground">Vi vil hellere hjælpe dig med at gøre én side rigtig god. Ret i den, du har, slet en kladde for at starte forfra, eller opgrader til en plan med flere kladder.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild size="sm"><Link to="/portal">Til mine sider</Link></Button>
              <Button asChild size="sm" variant="outline"><Link to="/portal/abonnement">Se planer</Link></Button>
            </div>
          </div>
        ) : (
          <>
        <div key={step} className="fade-up">
          {step === S.welcome && <WelcomeStep owner={owner} setOwner={setOwner} onEnter={next} />}
          {step === S.industry && <IndustryStep d={d} setD={setD} owner={owner} />}
          {step === S.business && <BusinessStep d={d} setD={setD} setB={setB} visit={visit} setVisit={setVisit} />}
          {step === S.areas && <AreasStep regions={regions} setRegions={setRegions} location={b.location} setLocation={(v) => setB("location", v)} />}
          {step === S.style && <StyleStep d={d} setD={setD} logoColor={logoColor} preview={finalData} />}
          {step === S.choice && <ChoiceStep owner={owner} onMore={() => go(S.features)} onAuto={() => go(account ? S.proposals : S.gate)} />}
          {step === S.features && <FeaturesStep d={d} setD={setD} visit={!!visit} />}
          {step === S.logo && <LogoStep logo={b.logo} onLogo={async (f) => { const url = await upload(f, "logo"); setB("logo", url); const c = await dominantColor(url); setLogoColor(c); if (c && !d.primary) setD((p) => ({ ...p, primary: c })); }} onRemove={() => { setB("logo", undefined); setLogoColor(null); }} />}
          {step === S.photos && (
            <div className="mt-12 border-t border-border pt-10">
            <StockContext.Provider value={{ enabled: config.stockPhotos, industry: b.tradeId ?? b.industry, onPicked: addCredits }}>
              <PhotosStep images={d.images ?? []} max={account ? MAX_IMAGES.account : MAX_IMAGES.draft} onChange={(images) => setD((p) => ({ ...p, images }))} upload={(f) => upload(f, "photo")} hasGallery={finalData.pages.includes("Galleri")} stock={config.stockPhotos} />
            </StockContext.Provider>
            </div>
          )}
          {step === S.gate && (
            <GateStep
              d={finalData}
              owner={owner}
              onBack={back}
              onDone={async (contact) => {
                // The e-mail and number given here are also the site's contact details, unless it has its own.
                setD((p) => ({ ...p, business: { ...p.business, email: p.business.email || contact.email, phone: p.business.phone || contact.phone } }));
                const me = await getCustomerMe().catch(() => null);
                setAccount(!!me);
                setSentTo(me ? null : contact.email);
                go(S.proposals);
              }}
            />
          )}
          {step === S.proposals && <Generate data={finalData} owner={owner} sentTo={sentTo} onPickDesign={() => go(S.style)} onDone={(id, saved) => { localStorage.removeItem(WIZARD_KEY); if (saved) nav({ to: "/portal/sites/$siteId", params: { siteId: id } }); else nav({ to: "/editor/$siteId", params: { siteId: id } }); }} />}
        </div>

        {err && <p className="mt-6 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{err}</p>}

        {step !== S.choice && step < S.gate && (
          // Sticky on phones, so "Næste" is in reach on long steps such as the designs.
          <div className="sticky bottom-0 z-10 -mx-4 mt-10 flex items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            {step > 0 ? <Button variant="ghost" onClick={back}><ArrowLeft className="h-4 w-4" /> Tilbage</Button> : <span />}
            <div className="flex items-center gap-2">
              {skippable && <Button variant="ghost" onClick={() => (step === S.photos ? go(account ? S.proposals : S.gate) : go(step + 1))}>Spring over</Button>}
              <Button size="lg" onClick={next}>{step === S.welcome ? "Kom i gang" : "Næste"} <ArrowRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}
        {step === S.choice && <div className="mt-10"><Button variant="ghost" onClick={back}><ArrowLeft className="h-4 w-4" /> Tilbage</Button></div>}
          </>
        )}
      </div>
    </div>
  );
}

function WelcomeStep({ owner, setOwner, onEnter }: { owner: string; setOwner: (v: string) => void; onEnter: () => void }) {
  return (
    <div className="mx-auto max-w-lg py-6 text-center">
      <p className="text-sm font-semibold text-primary">Velkommen til NemWeb</p>
      <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Lad os bygge din hjemmeside</h1>
      <p className="mt-3 text-muted-foreground">Svar på nogle få spørgsmål. Det tager omkring 3 minutter, og det er gratis at prøve.</p>
      <div className="mt-8 text-left">
        <Field label="Hvad hedder du?">
          <Input value={owner} onChange={(e) => setOwner(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onEnter(); }} placeholder="Dit fornavn" autoComplete="given-name" autoFocus className="h-12 text-base" />
        </Field>
      </div>
      <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
        {["Din side på få minutter", "Ret alt bagefter", "Betal først, når siden går live"].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-primary" />{t}</li>)}
      </ul>
    </div>
  );
}

function AreasStep({ regions, setRegions, location, setLocation }: { regions: string[]; setRegions: (r: string[]) => void; location: string; setLocation: (v: string) => void }) {
  const toggle = (r: string) => setRegions(regions.includes(r) ? regions.filter((x) => x !== r) : [...regions, r]);
  return (
    <div className="space-y-6">
      <StepHead title="Hvor arbejder I?" text="Vi skriver jeres område ind i teksterne, så I bliver fundet lokalt på Google." />
      <div className="flex flex-wrap gap-2">
        {REGIONS.map((r) => {
          const on = regions.includes(r);
          return (
            <button key={r} type="button" onClick={() => toggle(r)} aria-pressed={on} className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30"}`}>
              {on && <Check className="h-3.5 w-3.5" />} {r}
            </button>
          );
        })}
      </div>
      <Field label="Specifikke byer eller områder (valgfrit)">
        <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Fx Horsens og omegn" />
      </Field>
    </div>
  );
}

function ChoiceStep({ owner, onMore, onAuto }: { owner: string; onMore: () => void; onAuto: () => void }) {
  const card = "flex flex-col rounded-2xl border bg-card p-6 text-left transition hover:border-foreground/30";
  return (
    <div>
      <StepHead title={`Du er næsten i mål${owner ? `, ${owner.split(" ")[0]}` : ""}`} text="Vil du selv tilføje de sidste detaljer, eller skal vi bare gå i gang?" />
      <div className="grid gap-4 sm:grid-cols-2">
        <button type="button" onClick={onMore} className={`${card} relative border-primary ring-2 ring-primary/20`}>
          <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Anbefalet · bedste resultat</span>
          <ImagePlus className="h-8 w-8 text-primary" />
          <span className="mt-4 text-lg font-bold">Jeg har mere input</span>
          <span className="mt-1 text-sm text-muted-foreground">Logo, billeder og funktioner. Tager et par minutter mere.</span>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">Tilpas videre <ArrowRight className="h-4 w-4" /></span>
        </button>
        <button type="button" onClick={onAuto} className={`${card} border-border`}>
          <Sparkles className="h-8 w-8 text-muted-foreground" />
          <span className="mt-4 text-lg font-bold">NemWeb klarer resten</span>
          <span className="mt-1 text-sm text-muted-foreground">Vi vælger sektioner og ikoner for dig. Du kan tilføje logo og billeder senere.</span>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold">Afslut her <ArrowRight className="h-4 w-4" /></span>
        </button>
      </div>
    </div>
  );
}

type SetD = React.Dispatch<React.SetStateAction<WizardData>>;

function StepHead({ title, text }: { title: string; text?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      {text && <p className="mt-2 text-muted-foreground">{text}</p>}
    </div>
  );
}

// Icons for the areas, shown until (or instead of) their photo.
const CATEGORY_ICONS: Record<string, LucideIcon> = { bygge: Hammer, handel: ShoppingBag, it: Monitor, kreativ: Palette, landbrug: Tractor, oplevelse: UtensilsCrossed, raadgivning: Scale, sundhed: HeartPulse, transport: Truck, undervisning: GraduationCap, andet: Ellipsis };

// Photos for the cards, fetched from the server's cache (kept for the visit).
const cardPhotoCache: Record<string, CardPhoto> = {};
function useCardPhotos(keys: string[], enabled: boolean): Record<string, CardPhoto> {
  const [photos, setPhotos] = useState<Record<string, CardPhoto>>(() => ({ ...cardPhotoCache }));
  const missing = keys.filter((k) => !cardPhotoCache[k]).join(",");
  useEffect(() => {
    if (!enabled || !missing) return;
    let live = true;
    getCardPhotos({ data: { keys: missing.split(",").slice(0, 40) } })
      .then((found) => {
        Object.assign(cardPhotoCache, found);
        if (live) setPhotos({ ...cardPhotoCache });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [missing, enabled]);
  return photos;
}

type CardPhoto = Awaited<ReturnType<typeof getCardPhotos>>[string];

function PhotoCard({ photo, icon: Icon, label, sub, on, onClick, dashed }: { photo?: CardPhoto | undefined; icon: LucideIcon; label: string; sub?: string | undefined; on?: boolean; onClick: () => void; dashed?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`group overflow-hidden rounded-2xl border bg-card p-2 text-left shadow-card transition hover:-translate-y-0.5 ${on ? "border-primary ring-2 ring-primary/30" : dashed ? "border-dashed border-border" : "border-border hover:border-foreground/30"}`}>
      <div className="aspect-[16/10] overflow-hidden rounded-xl bg-secondary">
        {photo ? (
          <img src={photo.url} alt="" title={`Foto: ${photo.credit.name} / Unsplash`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-primary/15 to-secondary text-primary"><Icon className="h-9 w-9" strokeWidth={1.5} /></div>
        )}
      </div>
      <div className="flex items-center gap-2.5 px-1.5 pb-1 pt-2.5">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}><Icon className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{label}</span>
          {sub && <span className="block truncate text-[12px] text-muted-foreground">{sub}</span>}
        </span>
        {on ? <Check className="h-4 w-4 shrink-0 text-primary" /> : <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />}
      </div>
    </button>
  );
}

function IndustryStep({ d, setD, owner }: { d: WizardData; setD: SetD; owner: string }) {
  const { stockPhotos } = Route.useLoaderData();
  const b = d.business;
  const current = tradeById(b.tradeId);
  const [q, setQ] = useState("");
  const [own, setOwn] = useState("");
  // The open area: where the chosen trade is, until the customer goes back to all areas.
  const [cat, setCat] = useState<string | null>(current?.category ?? (b.industry === "andet" ? "andet" : null));
  const details = useRef<HTMLDivElement>(null);
  const found = searchTrades(q);
  const searching = q.trim().length >= 2;
  const shownTrades = searching ? found : cat ? tradesIn(cat) : [];
  const photos = useCardPhotos(searching || cat ? shownTrades.map((t) => `trade:${t.id}`) : CATEGORIES.map((c) => `cat:${c.id}`), stockPhotos);

  // The chosen trade's usual services, with the standard texts where the base industry has them.
  const servicesOf = (t: Trade): SectionItem[] => t.services.map((title) => SPECIALTIES[t.base].find((x) => x.title === title) ?? { title, text: "" });
  const reveal = () => setTimeout(() => details.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  const pickTrade = (t: Trade) => {
    setD((p) => ({
      ...p,
      business: { ...p.business, industry: t.base, trade: t.label, tradeId: t.id },
      // A new trade starts with its three most common services ticked.
      specialties: p.business.tradeId === t.id ? p.specialties : servicesOf(t).slice(0, 3),
      pages: [],
    }));
    setCat(t.category);
    setQ("");
    reveal();
  };
  const pickOther = () => {
    setD((p) => ({ ...p, business: { ...p.business, industry: "andet", tradeId: undefined, trade: p.business.tradeId ? "" : p.business.trade }, specialties: p.business.industry === "andet" && !p.business.tradeId ? p.specialties : [], pages: [] }));
    setCat("andet");
    setQ("");
    reveal();
  };
  const chosen = d.specialties ?? [];
  const toggle = (it: SectionItem) => setD((p) => { const cur = p.specialties ?? []; return { ...p, specialties: cur.some((x) => x.title === it.title) ? cur.filter((x) => x.title !== it.title) : [...cur, it] }; });
  const addOwn = () => {
    const title = own.trim();
    if (!title || chosen.some((x) => x.title.toLowerCase() === title.toLowerCase())) return;
    setD((p) => ({ ...p, specialties: [...(p.specialties ?? []), { title, text: "" }] }));
    setOwn("");
  };
  const catalog = current ? servicesOf(current) : b.industry && b.industry !== "andet" ? SPECIALTIES[b.industry] : [];
  const extra = chosen.filter((c) => !catalog.some((x) => x.title === c.title));
  const isOther = b.industry === "andet" && !current;
  const category = CATEGORIES.find((c) => c.id === cat);

  return (
    <div>
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">{owner ? `Hej ${owner.split(" ")[0]},` : "Hej,"}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{cat && !searching && cat !== "andet" ? "Hvad er dit fagområde?" : "Hvad laver man i din virksomhed?"}</p>
      </div>
      <div className="relative mx-auto mb-7 max-w-xl">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg dit fag, fx tømrer, frisør, revisor…" className="h-12 rounded-full pl-11" aria-label="Søg dit fag" />
      </div>

      {searching ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {found.map((t) => <PhotoCard key={t.id} photo={photos[`trade:${t.id}`]} icon={iconFor(t.label, t.base)} label={t.label} sub={CATEGORIES.find((c) => c.id === t.category)?.label} on={b.tradeId === t.id} onClick={() => pickTrade(t)} />)}
            <PhotoCard icon={Ellipsis} label="Andet" sub="Skriv selv, hvad I laver" dashed on={isOther} onClick={pickOther} />
          </div>
          {!found.length && <p className="mt-4 text-center text-sm text-muted-foreground">Ingen fag matcher "{q}". Vælg Andet, og skriv selv, hvad I laver.</p>}
        </>
      ) : !cat ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {CATEGORIES.map((c) => {
            const Icon = CATEGORY_ICONS[c.id] ?? Store;
            return <PhotoCard key={c.id} photo={photos[`cat:${c.id}`]} icon={Icon} label={c.label} dashed={c.id === "andet"} onClick={() => (c.id === "andet" ? pickOther() : setCat(c.id))} />;
          })}
        </div>
      ) : (
        <>
          <button type="button" onClick={() => setCat(null)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Alle brancher{category && cat !== "andet" ? ` · ${category.label}` : ""}</button>
          {cat !== "andet" && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {tradesIn(cat).map((t) => <PhotoCard key={t.id} photo={photos[`trade:${t.id}`]} icon={iconFor(t.label, t.base)} label={t.label} on={b.tradeId === t.id} onClick={() => pickTrade(t)} />)}
              <PhotoCard icon={Ellipsis} label="Andet" sub="Skriv selv, hvad I laver" dashed on={isOther} onClick={pickOther} />
            </div>
          )}
        </>
      )}
      {stockPhotos && !searching && <p className="mt-3 text-center text-[11px] text-muted-foreground">Fotos fra Unsplash</p>}

      {(current || isOther) && (
        <div ref={details} className="mt-10 scroll-mt-6 space-y-4 rounded-2xl border border-border bg-card p-5">
          {current ? (
            <p className="text-sm text-muted-foreground">Dit fag: <b className="text-foreground">{current.label}</b></p>
          ) : (
            <Field label="Hvad laver I? *">
              <Input value={b.trade ?? ""} onChange={(e) => setD((p) => ({ ...p, business: { ...p.business, trade: e.target.value } }))} placeholder="Fx bådebygger, urmager eller tolk" />
            </Field>
          )}
          <div>
            <h2 className="text-xl font-bold">Hvad tilbyder I?</h2>
            <p className="text-sm text-muted-foreground">Det, I vælger, bliver til jeres ydelser på siden, hver med sin egen underside. I kan rette teksterne bagefter.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[...catalog, ...extra].map((it) => {
              const on = chosen.some((x) => x.title === it.title);
              return (
                <button key={it.title} type="button" onClick={() => toggle(it)} aria-pressed={on} className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-foreground/30"}`}>
                  {on ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />} {it.title}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOwn(); } }} placeholder="Tilføj jeres eget, fx Bryllupsfrisure" aria-label="Egen ydelse" />
            <Button type="button" variant="outline" onClick={addOwn} disabled={!own.trim()}>Tilføj</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function BusinessStep({ d, setD, setB, visit, setVisit }: { d: WizardData; setD: SetD; setB: <K extends keyof WizardData["business"]>(k: K, v: WizardData["business"][K]) => void; visit: boolean | null; setVisit: (v: boolean) => void }) {
  const b = d.business;
  const choice = (on: boolean, icon: LucideIcon, label: string, value: boolean) => {
    const I = icon;
    return (
      <button type="button" onClick={() => setVisit(value)} aria-pressed={on} className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${on ? "border-primary bg-primary/5 ring-2 ring-primary/25" : "border-border bg-card hover:border-foreground/30"}`}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary"><I className="h-5 w-5" /></span>
        <span className="font-semibold">{label}</span>
        {on && <Check className="ml-auto h-4 w-4 text-primary" />}
      </button>
    );
  };
  return (
    <div className="space-y-5">
      <StepHead title="Fortæl om virksomheden" />
      <Field label="Virksomhedens navn *"><Input value={b.name} onChange={(e) => setB("name", e.target.value)} placeholder="Fx Salon Lyng" autoComplete="organization" /></Field>
      <Field label="Kort beskrivelse (valgfri)">
        <Textarea value={b.description} onChange={(e) => setB("description", e.target.value)} placeholder="Hvad laver I, og hvad gør jer gode?" rows={3} />
        <div className="flex justify-end"><DictateButton onText={(t) => setB("description", b.description ? `${b.description} ${t}` : t)} /></div>
      </Field>
      {/* Optional, but the more they tell, the more the texts sound like them. */}
      <Field label="Hvad gør jer anderledes? (valgfri)">
        <Textarea value={d.difference ?? ""} onChange={(e) => setD((p) => ({ ...p, difference: e.target.value }))} placeholder="Fx: Vi har faste folk, kommer til tiden og rydder op efter os." rows={2} />
      </Field>
      <Field label="Hvem er jeres typiske kunder? (valgfri)">
        <Input value={d.audience} onChange={(e) => setD((p) => ({ ...p, audience: e.target.value }))} placeholder="Fx børnefamilier i Horsens, små kontorer eller par" />
      </Field>
      <div className="space-y-2">
        <Label>Kan kunderne besøge jer? *</Label>
        <div className="grid gap-3 sm:grid-cols-2">
          {choice(visit === true, Store, "Ja, vi har en butik, salon eller lignende", true)}
          {choice(visit === false, Truck, "Nej, vi kommer ud til kunderne", false)}
        </div>
      </div>
      {visit === true && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <Field label="Adresse *"><Input value={b.address ?? ""} onChange={(e) => setB("address", e.target.value)} placeholder="Fx Storegade 10, 8700 Horsens" autoComplete="street-address" /></Field>
          <Field label="Åbningstider"><HoursEditor value={b.hours ?? DEFAULT_HOURS} onChange={(h) => setB("hours", h)} /></Field>
        </div>
      )}
      <Field label="Nuværende hjemmeside (valgfri)"><Input value={b.website ?? ""} onChange={(e) => setB("website", e.target.value)} placeholder="min-virksomhed.dk" inputMode="url" /></Field>
    </div>
  );
}

function FeaturesStep({ d, setD, visit }: { d: WizardData; setD: SetD; visit: boolean }) {
  const restaurant = d.business.industry === "restaurant";
  const ctas: { id: NonNullable<WizardData["cta"]>; label: string; text: string; icon: LucideIcon }[] = [
    { id: "contact", label: "Kontakte jer", text: "Ringe eller skrive via formularen", icon: Phone },
    { id: "booking", label: restaurant ? "Booke et bord" : "Booke en tid", text: restaurant ? "Gæsterne booker bord online" : "Kunderne booker tid online", icon: CalendarCheck },
    { id: "quote", label: "Få et tilbud", text: "Beskrive opgaven og få pris", icon: FileText },
  ];
  const pages = d.pages;
  const toggle = (page: string) => setD((p) => ({ ...p, pages: p.pages.includes(page) ? p.pages.filter((x) => x !== page) : [...p.pages, page] }));
  return (
    <div className="space-y-10">
      <div>
        <StepHead title="Hvad skal besøgende gøre?" text="Det bliver den vigtigste knap på siden." />
        <div className="grid gap-3 sm:grid-cols-3">
          {ctas.map((c) => {
            const on = d.cta === c.id;
            return (
              <button key={c.id} type="button" onClick={() => setD((p) => ({ ...p, cta: c.id }))} aria-pressed={on} className={`rounded-2xl border p-4 text-left transition ${on ? "border-primary bg-primary/5 ring-2 ring-primary/25" : "border-border bg-card hover:border-foreground/30"}`}>
                <c.icon className="h-5 w-5 text-primary" />
                <div className="mt-2 font-semibold">{c.label}</div>
                <div className="text-xs text-muted-foreground">{c.text}</div>
              </button>
            );
          })}
        </div>
        {d.cta === "booking" && (
          <div className="mt-4 rounded-2xl border border-border bg-card p-4 text-sm">
            <p>Med NemWebs egen booking booker kunderne direkte på siden. Ydelser, tider og medarbejdere sætter I op i editoren, og bookingerne kommer på mail og i kundeportalen. Indtil da fører knappen til kontaktformularen.</p>
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">Bruger I allerede et andet bookingsystem?</summary>
              <div className="mt-3">
                <Field label="Link til jeres bookingsystem">
                  <Input value={d.business.bookingUrl ?? ""} onChange={(e) => setD((p) => ({ ...p, business: { ...p.business, bookingUrl: e.target.value } }))} placeholder="https://… fx fra Planway, Fresha eller DinnerBooking" inputMode="url" />
                </Field>
                <p className="mt-1.5 text-xs text-muted-foreground">Så fører knapperne dertil i stedet. I kan også ændre det senere.</p>
              </div>
            </details>
          </div>
        )}
      </div>
      <div>
        <h2 className="text-xl font-bold">Hvad skal med på siden?</h2>
        <p className="mb-4 text-sm text-muted-foreground">Vi har valgt ud fra jeres branche. Slå til og fra.{visit ? " Adresse og åbningstider kommer med automatisk." : ""}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {FEATURES.map((f) => {
            const on = f.fixed || pages.includes(f.page);
            return (
              <button key={f.page} type="button" disabled={f.fixed} onClick={() => toggle(f.page)} aria-pressed={on} className={`relative rounded-2xl border p-4 text-left transition disabled:cursor-default ${on ? "border-primary bg-primary/5" : "border-border bg-card hover:border-foreground/30"}`}>
                <span className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full ${on ? "bg-primary text-primary-foreground" : "border border-border"}`}>{on && <Check className="h-3 w-3" />}</span>
                <f.icon className="h-5 w-5 text-muted-foreground" />
                <div className="mt-2 text-sm font-semibold">{f.label}</div>
                <div className="text-xs text-muted-foreground">{f.fixed ? "Altid med" : f.text}</div>
              </button>
            );
          })}
        </div>
        {/* The modules come with a plan; say so here, so a lock in the editor is no surprise. */}
        <p className="mt-4 text-xs text-muted-foreground">I bygger og prøver hele siden gratis. Kontaktformular og online booking virker på den udgivne side, når I vælger et abonnement. Alle abonnementer har alle funktioner.</p>
      </div>
    </div>
  );
}

function useDrop(onFiles: (f: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); onFiles(Array.from(e.dataTransfer.files)); },
    },
  };
}

function LogoStep({ logo, onLogo, onRemove }: { logo?: string | undefined; onLogo: (f: File) => Promise<void>; onRemove: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setBusy(true);
    try {
      await onLogo(f);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Logoet kunne ikke uploades.");
    } finally {
      setBusy(false);
    }
  };
  const drop = useDrop(take);
  return (
    <div>
      <StepHead title="Har I et logo?" text="Logoet kommer i toppen og bunden af siden, og vi henter jeres farve fra det. Har I ikke et, skriver vi navnet pænt i stedet." />
      {logo ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid h-36 place-items-center rounded-2xl border border-border bg-white p-6"><img src={logo} alt="Jeres logo på lys baggrund" className="max-h-24 max-w-full object-contain" /></div>
            <div className="grid h-36 place-items-center rounded-2xl border border-border bg-[#1b1714] p-6"><img src={logo} alt="Jeres logo på mørk baggrund" className="max-h-24 max-w-full object-contain" /></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => input.current?.click()}>Skift logo</Button>
            <Button variant="ghost" onClick={onRemove}><X className="h-4 w-4" /> Fjern</Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} {...drop.props} className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${drop.over ? "border-primary bg-primary/5" : "border-border bg-card hover:border-foreground/30"}`}>
          {busy ? <Loader2 className="h-7 w-7 animate-spin text-primary" /> : <Brush className="h-7 w-7 text-muted-foreground" />}
          <span className="text-lg font-semibold">{busy ? "Uploader…" : "Upload jeres logo"}</span>
          <span className="text-sm text-muted-foreground">Træk filen hertil eller klik. PNG, JPG, WebP eller SVG. Gerne med gennemsigtig baggrund.</span>
        </button>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { void take(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    </div>
  );
}

function PhotosStep({ images, max, onChange, upload, hasGallery, stock }: { images: string[]; max: number; onChange: (i: string[]) => void; upload: (f: File) => Promise<string>; hasGallery: boolean; stock: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [bank, setBank] = useState(false);
  const [suggest, setSuggest] = useState(false);
  // "Find billeder til mig" proposes photos for the industry; the customer confirms them
  // (Unsplash: no automated use, a person chooses).
  const latest = useRef(images);
  latest.current = images;
  const take = async (files: File[]) => {
    const room = max - latest.current.length;
    if (room <= 0) {
      toast.error(`Der er plads til ${max} billeder her. Flere kan tilføjes i editoren.`);
      return;
    }
    if (files.length > room) toast.message(`Kun de første ${room} billeder blev tilføjet.`);
    for (const f of files.slice(0, room)) {
      setBusy((n) => n + 1);
      try {
        const url = await upload(f);
        latest.current = [...latest.current, url];
        onChange(latest.current);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Et billede kunne ikke uploades.");
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };
  const drop = useDrop((f) => void take(f));
  const roles = (i: number) => (i === 0 ? "Topbillede" : i === 1 ? "Om os" : hasGallery || images.length >= 3 ? "Galleri" : "");
  return (
    <div>
      <StepHead title="Billeder af jer og jeres arbejde" text={`Egne billeder gør siden mest troværdig${stock ? ", men I kan også hente gratis billeder fra fotobanken" : ""}. Det første bliver topbillede, det næste kommer under Om os, og resten samles i et galleri.${stock ? " Springer I over, finder vi billeder til jeres branche, som I kan skifte senere." : ""}`} />
      <button type="button" onClick={() => input.current?.click()} {...drop.props} className={`flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${drop.over ? "border-primary bg-primary/5" : "border-border bg-card hover:border-foreground/30"}`}>
        {busy ? <Loader2 className="h-6 w-6 animate-spin text-primary" /> : <ImagePlus className="h-6 w-6 text-muted-foreground" />}
        <span className="text-left">
          <span className="block font-semibold">{busy ? "Uploader…" : images.length ? "Tilføj flere billeder" : "Vælg billeder"}</span>
          <span className="block text-sm text-muted-foreground">Egne billeder: træk dem hertil eller klik · {images.length}/{max}</span>
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void take(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
      {stock && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => { setSuggest(true); setBank(true); }} disabled={images.length >= max} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left transition hover:border-foreground/30 disabled:opacity-50">
            <Sparkles className="h-5 w-5 text-primary" />
            <span><span className="block font-semibold">Find billeder til mig</span><span className="block text-xs text-muted-foreground">Vi foreslår billeder til jeres branche, I vælger</span></span>
          </button>
          <button type="button" onClick={() => { setSuggest(false); setBank(true); }} disabled={images.length >= max} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left transition hover:border-foreground/30 disabled:opacity-50">
            <ImageIcon className="h-5 w-5 text-primary" />
            <span><span className="block font-semibold">Vælg selv fra fotobank</span><span className="block text-xs text-muted-foreground">Gratis billeder fra Unsplash</span></span>
          </button>
          <StockPicker open={bank} onOpenChange={setBank} multiple suggest={suggest ? 4 : 0} max={Math.max(1, max - images.length)} onPick={(p) => { latest.current = [...latest.current, ...p.map((x) => x.url)].slice(0, max); onChange(latest.current); }} />
        </div>
      )}
      {images.length > 0 && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {images.map((src, i) => (
            <figure key={`${src.slice(-20)}-${i}`} className="group relative overflow-hidden rounded-xl border border-border">
              <img src={src} alt="" className="aspect-[4/3] w-full object-cover" />
              {roles(i) && <figcaption className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">{roles(i)}</figcaption>}
              <div className="absolute right-2 top-2 flex gap-1">
                {i > 0 && <button type="button" onClick={() => onChange([src, ...images.filter((_, j) => j !== i)])} className="rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-white">Brug øverst</button>}
                <button type="button" aria-label="Fjern billede" onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid h-6 w-6 place-items-center rounded-full bg-black/65 text-white"><X className="h-3.5 w-3.5" /></button>
              </div>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

// Photos picked before the account existed live in the draft as data URLs; once there
// is an account they are uploaded, so the saved site only holds normal image links.
async function uploadInlineImages(site: Site): Promise<Site> {
  const cache = new Map<string, string>();
  const up = async (src: string | undefined) => {
    if (!src?.startsWith("data:")) return src;
    const known = cache.get(src);
    if (known) return known;
    const blob = await (await fetch(src)).blob();
    const bmp = await createImageBitmap(blob).catch(() => null);
    const res = await portalUploadImage({ data: { data: await blobToBase64(blob), width: bmp?.width ?? 1, height: bmp?.height ?? 1 } });
    bmp?.close();
    const url = res.ok ? res.url : src;
    cache.set(src, url);
    return url;
  };
  const sections = [];
  for (const sec of site.sections) {
    const images = sec.images ? await Promise.all(sec.images.map(async (x) => (await up(x)) ?? x)) : sec.images;
    const items = sec.items ? await Promise.all(sec.items.map(async (it) => (it.image ? { ...it, image: (await up(it.image)) ?? it.image } : it))) : sec.items;
    sections.push({ ...sec, image: sec.image === undefined ? undefined : (await up(sec.image)) ?? "", images, items });
  }
  return { ...site, business: { ...site.business, logo: await up(site.business.logo) }, sections };
}

function GateStep({ d, owner, onBack, onDone }: { d: WizardData; owner: string; onBack: () => void; onDone: (contact: { email: string; phone: string }) => Promise<void> }) {
  const b = d.business;
  const name = owner;
  const [email, setEmail] = useState(b.email);
  const [phone, setPhone] = useState(b.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEmail(email)) return setError("Skriv en gyldig e-mail, så vi kan sende dig din hjemmeside.");
    if (phone.trim() && !isPhone(phone)) return setError("Telefonnummeret skal have mindst 8 cifre.");
    setBusy(true);
    try {
      const res = await wizardSignup({ data: { name, email, phone, company: b.name } });
      if (!res.ok) return setError(res.error);
      trackNemweb("signup");
      await onDone({ email: email.trim(), phone: phone.trim() });
    } catch {
      setError("Noget gik galt. Prøv igen.");
    } finally {
      setBusy(false);
    }
  };
  const done = [
    b.name && `${b.name}${b.industry ? ` · ${b.trade || INDUSTRIES.find((i) => i.id === b.industry)?.label}` : ""}`,
    d.specialties?.length ? `${d.specialties.length} ydelser: ${d.specialties.slice(0, 3).map((x) => x.title).join(", ")}${d.specialties.length > 3 ? " …" : ""}` : "",
    b.address ? `Adresse og åbningstider` : b.location ? `Område: ${b.location}` : "",
    b.logo ? "Jeres logo" : "",
    d.images?.length ? `${d.images.length} egne billeder` : "",
    d.cta === "booking" ? "Online booking" : d.cta === "quote" ? "Tilbudsformular" : "Kontaktformular",
  ].filter(Boolean) as string[];
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
      <form onSubmit={submit} className="space-y-5" noValidate>
        <p className="flex items-center gap-2 text-sm font-semibold text-primary"><span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" style={{ animationDelay: `${i * 150}ms` }} />)}</span> Din hjemmeside er næsten klar</p>
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Tilbage</button>
        <h1 className="text-3xl font-bold sm:text-4xl">Hvor skal vi sende din hjemmeside{name ? `, ${name.split(" ")[0]}` : ""}?</h1>
        <p className="text-muted-foreground">Vi gemmer din hjemmeside på en gratis konto og sender dig et link, så du altid kan vende tilbage og rette. Ingen binding, intet betalingskort.</p>
        <Field label="E-mail *"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="din@email.dk" /></Field>
        <Field label="Mobilnummer"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="12 34 56 78" /></Field>
        <p className="text-xs text-muted-foreground">E-mail og telefon vises på din hjemmeside, så kunderne kan kontakte dig. Du kan ændre dem i editoren.</p>
        {error && <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</p>}
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Gemmer…</> : <>Vis min hjemmeside <ArrowRight className="h-4 w-4" /></>}</Button>
        <p className="text-xs text-muted-foreground">Ved at fortsætte accepterer du vores <Link to="/vilkaar" className="underline">vilkår</Link> og <Link to="/privatliv" className="underline">privatlivspolitik</Link>. Vi bruger kun dine oplysninger til din hjemmeside.</p>
      </form>
      <aside className="rounded-2xl border border-border bg-card p-6">
        <h2 className="font-display text-lg font-bold">Det har du lavet</h2>
        <ul className="mt-4 space-y-2.5 text-sm">
          {done.map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />{x}</li>)}
        </ul>
        <div className="mt-6 rounded-xl bg-secondary p-4 text-sm">
          <div className="font-semibold">Næste skridt</div>
          <p className="mt-1 text-muted-foreground">Du ser din hjemmeside med det samme og retter den til i editoren. Du betaler først, når siden skal gå live.</p>
        </div>
      </aside>
    </div>
  );
}

function StyleStep({ d, setD, logoColor, preview }: { d: WizardData; setD: SetD; logoColor: string | null; preview: WizardData }) {
  const { templateOverrides } = Route.useLoaderData();
  const [filter, setFilter] = useState<(typeof PRESET_FILTERS)[number]["id"]>("alle");
  const [full, setFull] = useState<string | null>(null);
  const swatches = Array.from(new Set([logoColor, ...SWATCHES].filter(Boolean))) as string[];
  // Each design shown with the customer's own name, services and photos.
  const sites = useMemo(() => {
    const input = designInput(preview);
    return Object.fromEntries(PRESETS.map((p) => [p.id, buildSite(preview, presetDesign(p, input, preview.business.name || "nemweb").design, templateOverrides)]));
  }, [preview, templateOverrides]);
  const shown = PRESETS.filter((p) => filter === "alle" || p.tags.includes(filter));
  const fullSite = full ? sites[full] : undefined;
  return (
    // min-w-0: a grid item otherwise grows to its widest child, and the filter row scrolls instead of the page.
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[230px_1fr] lg:gap-8">
      {/* On phones the question comes first, then filters and colour, then the designs. */}
      <div className="lg:hidden"><StepHead title="Hvilket design kan du bedst lide?" text="Her er jeres side i forskellige designs. Vælg det, der føles mest som jer." /></div>
      <aside className="min-w-0 space-y-5 lg:sticky lg:top-6 lg:self-start">
        <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-card p-2 lg:flex-col">
          {PRESET_FILTERS.map((f) => {
            const n = f.id === "alle" ? PRESETS.length : PRESETS.filter((p) => p.tags.includes(f.id as never)).length;
            return (
              <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className={`flex shrink-0 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm font-medium ${filter === f.id ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary"}`}>
                {f.label} <span className="text-xs opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-2 text-sm font-semibold">Farve</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setD((p) => ({ ...p, primary: "" }))} title="Designets egen farve" aria-label="Designets egen farve" className={`h-8 rounded-full border-2 px-2 text-[11px] font-semibold ${!d.primary ? "border-foreground" : "border-border"}`}>Auto</button>
            {swatches.map((c) => (
              <button key={c} type="button" onClick={() => setD((p) => ({ ...p, primary: c }))} aria-label={c === logoColor ? "Farven fra jeres logo" : `Brug ${c}`} title={c === logoColor ? "Fra jeres logo" : undefined} className={`h-8 w-8 rounded-full border-2 ${d.primary === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
            ))}
            <label className="relative grid h-8 w-8 cursor-pointer place-items-center overflow-hidden rounded-full border border-border text-sm" title="Vælg en anden farve">
              +<input type="color" value={d.primary || "#000000"} onChange={(e) => setD((p) => ({ ...p, primary: e.target.value }))} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Vælg en anden farve" />
            </label>
          </div>
        </div>
        <p className="hidden rounded-2xl bg-secondary p-4 text-sm text-muted-foreground lg:block"><span className="font-semibold text-foreground">Du kan ændre det senere.</span> Design, tekst, billeder og farver kan altid rettes.</p>
      </aside>
      <div className="min-w-0">
        <div className="hidden lg:block"><StepHead title="Hvilket design kan du bedst lide?" text="Her er jeres side i forskellige designs. Vælg det, der føles mest som jer." /></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => {
            const on = d.preset === p.id;
            return (
              <div key={p.id} className={`overflow-hidden rounded-2xl border bg-card transition ${on ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
                {/* Click target over the preview: the site has its own buttons, and buttons must not nest. */}
                <div className="relative">
                  <ScaledPreview height={900} className="border-b border-border"><SiteRenderer site={sites[p.id]!} /></ScaledPreview>
                  <button type="button" onClick={() => setFull(p.id)} className="absolute inset-0" aria-label={`Se ${p.name} i fuld størrelse`} />
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <div className="font-semibold">{p.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{p.text}</div>
                  </div>
                  <Button size="sm" variant={on ? "default" : "outline"} onClick={() => setD((x) => ({ ...x, preset: p.id }))}>{on ? <><Check className="h-4 w-4" /> Valgt</> : "Vælg"}</Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <DesignDialog site={fullSite ?? null} title={PRESETS.find((p) => p.id === full)?.name ?? ""} onClose={() => setFull(null)}>
        <Button variant="ghost" onClick={() => setFull(null)}>Luk</Button>
        <Button onClick={() => { setD((x) => ({ ...x, preset: full ?? undefined })); setFull(null); }}>Vælg {PRESETS.find((p) => p.id === full)?.name}</Button>
      </DesignDialog>
    </div>
  );
}

// Photos for a site whose owner chose none: a few from the photo bank for the industry, so the
// proposals show real pictures. They count as used (Unsplash download) once a proposal is chosen.
type AutoPhoto = PickedPhoto & { downloadLocation: string };
const AUTO_PHOTOS = 6;

// What the AI copywriter gets: only the customer's own answers.
function copyBrief(d: WizardData, owner: string) {
  const b = d.business;
  const services = d.specialties?.length ? d.specialties : templateFor(b.industry).services;
  return {
    name: b.name,
    trade: b.trade || INDUSTRIES.find((i) => i.id === b.industry)?.label || "",
    location: b.location,
    description: b.description,
    difference: d.difference ?? "",
    audience: d.audience,
    services: services.map((s) => ({ title: s.title, text: s.text })),
    visit: b.address ? ("address" as const) : ("comes-out" as const),
    address: b.address ?? "",
    hours: b.hours ? hoursSummary(b.hours).map((r) => `${r.days} ${r.time}`).join(", ") : "",
    cta: d.cta ?? (d.goals.includes("Online booking") ? "booking" : d.goals.includes("Modtage tilbudsforespørgsler") ? "quote" : "contact"),
    ownerFirstName: owner.trim().split(/\s+/)[0] ?? "",
  };
}
const AI_WAIT_MS = 120_000;

// Texts already written for these answers: choosing another design does not write them again.
let writtenCopy: { key: string; texts: SiteCopy } | null = null;

function Generate({ data: given, owner, sentTo, onDone, onPickDesign }: { data: WizardData; owner: string; sentTo: string | null; onDone: (id: string, saved: boolean) => void; onPickDesign: () => void }) {
  const { templateOverrides, stockPhotos, aiTexts } = Route.useLoaderData();
  const needsPhotos = stockPhotos && !given.images?.length && !templateFor(given.business.industry, templateOverrides).photos?.length;
  const tasks = [aiTexts ? "Skriver jeres tekster og undersider (tager typisk et minut)" : "Skriver tekster ud fra jeres oplysninger", "Omsætter personligheden til layout, skrift og farver", "Sammenligner med eksisterende sider, så forslagene ikke ligner dem", needsPhotos ? "Finder billeder til jeres branche" : "Finder ikoner til jeres ydelser"];
  const [done, setDone] = useState(0);
  const [round, setRound] = useState(0);
  const [proposals, setProposals] = useState<Candidate[] | null>(null);
  // Every design shown so far; a new version must look different from all of them.
  const shown = useRef<Candidate[]>([]);
  // null while searching; [] when there are none (or the search failed): then the site does without.
  const [auto, setAuto] = useState<AutoPhoto[] | null>(needsPhotos ? null : []);
  useEffect(() => {
    if (!needsPhotos) return;
    const give = setTimeout(() => setAuto((a) => a ?? []), 8000);
    searchStockPhotos({ data: { industry: given.business.tradeId ?? given.business.industry } })
      .then((res) => setAuto((a) => a ?? (res.ok ? res.photos.slice(0, AUTO_PHOTOS).map((p) => ({ url: p.url, credit: p.credit, downloadLocation: p.downloadLocation })) : [])))
      .catch(() => setAuto((a) => a ?? []))
      .finally(() => clearTimeout(give));
    return () => clearTimeout(give);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Copy written by AI for this business; null while it is being written, false when the
  // standard copy is used (AI off, not logged in, an error, or it took too long).
  const briefKey = JSON.stringify(copyBrief(given, owner));
  const [copy, setCopy] = useState<SiteCopy | false | null>(aiTexts ? (writtenCopy?.key === briefKey ? writtenCopy.texts : null) : false);
  useEffect(() => {
    if (!aiTexts || copy) return;
    const give = setTimeout(() => setCopy((c) => c ?? false), AI_WAIT_MS);
    portalWriteSiteTexts({ data: copyBrief(given, owner) })
      .then((res) => {
        if (res.ok) writtenCopy = { key: briefKey, texts: res.texts };
        setCopy((c) => c ?? (res.ok ? res.texts : false));
      })
      .catch(() => setCopy((c) => c ?? false))
      .finally(() => clearTimeout(give));
    return () => clearTimeout(give);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const data = useMemo<WizardData>(() => {
    let d = copy ? { ...given, texts: copy } : given;
    if (!auto?.length) return d;
    const pages = auto.length >= 3 && !d.pages.includes("Galleri") ? [...d.pages, "Galleri"] : d.pages;
    d = { ...d, pages, images: auto.map((p) => p.url), credits: { ...d.credits, ...Object.fromEntries(auto.map((p) => [p.url, p.credit])) } };
    return d;
  }, [given, auto, copy]);
  useEffect(() => {
    // Each status reflects a real step in assembling the proposals; the short pause keeps it readable.
    let i = 0;
    // A chosen design gives three variations of it; otherwise three different designs.
    const preset = presetById(data.preset);
    const seed = `${data.business.name}|${Date.now()}`;
    // One proposal, made well: the chosen design (or the best fit). A new version is a clearly
    // different design, or for a chosen design the same design in another colour.
    const last = shown.current[shown.current.length - 1];
    const found =
      preset && last
        ? [{ ...last, design: remixDesign(designInput(data), last.design, "hue", seed) }]
        : preset
          ? [presetDesign(preset, designInput(data), seed)]
          : proposeDesigns(data, seed, 1, shown.current.map((x) => x.design));
    shown.current.push(found[0]!);
    const t = setInterval(() => {
      i++;
      setDone(i);
      if (i === tasks.length) {
        clearInterval(t);
        setProposals(found);
      }
    }, 380);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  // Logged-in customers get the site saved on their account; otherwise it is a draft in
  // this browser, which the portal offers to import after signup.
  const choose = async (c: Candidate) => {
    const site = buildSite(data, c.design, templateOverrides);
    // Tells Unsplash the suggested photos are in use; never blocks the customer.
    for (const p of auto ?? []) void trackStockDownload({ data: { downloadLocation: p.downloadLocation } }).catch(() => {});
    const me = await getCustomerMe().catch(() => null);
    if (me) {
      const res = await portalCreateSite({ data: { site: (await uploadInlineImages(site)) as never } });
      if (!res.ok) return toast.error(res.error, { action: { label: "Til mine sider", onClick: () => (window.location.href = "/portal") }, duration: 15000 });
      return onDone(res.id, true);
    }
    try {
      saveSite(site);
    } catch {
      return toast.error("Browseren har ikke plads til siden med alle billederne. Fjern nogle billeder og prøv igen.");
    }
    onDone(site.id, false);
  };

  // The photo search may still run when the designs are ready; its line keeps spinning until then.
  if (!proposals || auto === null || copy === null) {
    // Each line is ticked when its own work is done; the copy and the photos may take longer than the rest.
    const finished = tasks.map((_, i) => (i === 0 && copy === null ? false : i === tasks.length - 1 && auto === null ? false : done > i));
    const current = finished.indexOf(false);
    return (
      <div className="space-y-6">
        <h1 className="text-4xl font-bold">Vi designer {data.business.name}</h1>
        <ul className="space-y-3">
          {tasks.map((t, i) => (
            <li key={t} className={`flex items-center gap-3 text-sm transition ${finished[i] || i === current || (copy === null && i === 0) ? "opacity-100" : "opacity-40"}`}>
              {finished[i] ? <Check className="h-4 w-4 text-primary" /> : i === current || (i === 0 && copy === null) ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <span className="h-4 w-4 rounded-full border border-border" />}
              {t}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // The proposal with the content the customer will actually get.
  const c = proposals[0]!;
  const site = buildSite(data, c.design, templateOverrides);
  const preset = presetById(data.preset);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold">Her er jeres hjemmeside</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Bygget ud fra jeres svar{preset ? ` i designet ${preset.name}` : ""}: {describe(c.design).toLowerCase()} Tekster, billeder og farver kan rettes bagefter.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* A new look for the same content; the texts are not written again. */}
          {preset && given.primary ? (
            // The customer chose both the design and the colour; another version would look the same.
            <Button variant="outline" onClick={onPickDesign}><Palette className="h-4 w-4" /> Vælg et andet design</Button>
          ) : (
            <Button variant="outline" onClick={() => { setProposals(null); setDone(0); setRound((r) => r + 1); }}><RefreshCw className="h-4 w-4" /> {preset ? "Prøv en anden farve" : "Prøv en anden udgave"}</Button>
          )}
          <Button onClick={() => choose(c)}>Brug denne side <ArrowRight className="h-4 w-4" /></Button>
        </div>
      </div>
      {sentTo && (
        <div className="rounded-2xl border border-accent bg-accent/15 p-4 text-sm" role="status">
          <p className="font-semibold">Har du allerede en konto med {sentTo}?</p>
          <p className="mt-1 text-muted-foreground">Så har vi sendt dig en mail. Log ind, så flytter siden over på din konto. Indtil da ligger den kun i denne browser.</p>
          <a href={areaHref("portal", "/login")} className="mt-2 inline-block font-semibold text-primary hover:underline">Log ind</a>
        </div>
      )}
      {/* The whole page at real size; scroll inside it. */}
      <div className="max-h-[72vh] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card shadow-card" tabIndex={0} aria-label="Forhåndsvisning af hjemmesiden">
        <SiteRenderer site={site} />
      </div>
      <div className="flex justify-end">
        <Button size="lg" onClick={() => choose(c)}>Brug denne side <ArrowRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

// The label points at the field inside it, so screen readers announce it and a click focuses it.
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const [first, ...rest] = Children.toArray(children);
  const labelled = isValidElement<{ id?: string }>(first) && (first.type === Input || first.type === Textarea);
  return (
    <div className="space-y-2">
      <Label htmlFor={labelled ? id : undefined}>{label}</Label>
      {labelled ? cloneElement(first, { id }) : first}
      {rest}
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30"}`}>
      {children}
    </button>
  );
}

const HERO_WORDS: Record<HeroLayout, string> = {
  split: "billede ved siden af teksten",
  full: "stort billede bag teksten",
  centered: "centreret tekst med billede under",
  giant: "store, markante overskrifter",
  editorial: "rolig magasinstil",
  collage: "flere billeder i collage",
  form: "tilbudsformular øverst",
  blob: "billede i en blød form",
  mosaic: "billedmosaik under teksten",
};

// One plain sentence per proposal instead of design jargon.
function describe(d: Design): string {
  const dark = (hexToOklch(d.background)?.l ?? 1) < 0.5;
  const words = HERO_WORDS[d.heroLayout];
  return `${dark ? "Mørk" : "Lys"} side med ${words}.`;
}
