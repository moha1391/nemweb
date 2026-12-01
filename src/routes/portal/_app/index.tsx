import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mail, ArrowRight, Building2, Check, ChevronRight, Crown, Download, ExternalLink, Globe, Image as ImageIcon, Images, ListOrdered, Palette, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { ScaledPreview } from "@/components/scaled-preview";
import { SiteRenderer } from "@/components/site-renderer";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { portalDeleteSite, portalImportDrafts, portalOverview } from "@/functions/portal";
import { clearDrafts, deleteSite as forgetLocalDraft, loadSites, type Site } from "@/lib/site";

export const Route = createFileRoute("/portal/_app/")({
  loader: () => portalOverview(),
  head: () => ({ meta: [{ title: "Hjem – NemWeb" }] }),
  component: Overview,
});

const STATUS = {
  draft: { label: "Kladde", cls: "bg-secondary text-muted-foreground" },
  "published-pending": { label: "Venter på udgivelse", cls: "bg-amber-500/15 text-amber-800" },
  published: { label: "Udgivet", cls: "bg-emerald-500/15 text-emerald-800" },
} as const;

function Overview() {
  const d = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const nav = useNavigate();
  // Sites made in this browser before the account existed.
  const [drafts, setDrafts] = useState<Site[]>([]);
  useEffect(() => setDrafts(loadSites()), []);

  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const deleteSite = async () => {
    if (!deleting) return;
    const res = await portalDeleteSite({ data: { id: deleting.id } }).catch(() => ({ ok: false as const, error: "Kladden kunne ikke slettes. Prøv igen." }));
    setDeleting(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${deleting.name} er slettet.`);
    router.invalidate();
  };

  const importDrafts = async () => {
    const { ids, skipped } = await portalImportDrafts({ data: { sites: drafts as never } });
    // The ones the plan had room for are imported in order; the rest stay in this browser.
    if (!skipped) clearDrafts();
    else for (const d of drafts.slice(0, ids.length)) forgetLocalDraft(d.id);
    setDrafts(drafts.slice(ids.length));
    if (ids.length) toast.success(ids.length === 1 ? "Hjemmesiden er gemt på din konto." : `${ids.length} hjemmesider er gemt på din konto.`);
    if (skipped) toast.error("Din plan har ikke plads til flere hjemmesider. Slet en kladde, eller opgrader for at gemme resten.");
    router.invalidate();
  };

  return (
    <div className="container-page py-10">
      <Home d={d} firstName={me.user.name?.split(" ")[0] ?? ""} />

      {drafts.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent bg-accent/15 p-5">
          <div>
            <div className="font-semibold">Du har {drafts.length === 1 ? "en hjemmeside" : `${drafts.length} hjemmesider`} i denne browser, som ikke er gemt på din konto</div>
            <p className="text-[14px] text-muted-foreground">{drafts.map((s) => s.business.name).join(", ")}</p>
          </div>
          <Button onClick={importDrafts}><Download className="h-4 w-4" /> Gem på min konto</Button>
        </div>
      )}

      {!me.user.passwordSet && !me.impersonatedBy && (
        <Link to="/portal/profil" className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-accent bg-accent/15 p-5 hover:bg-accent/25">
          <span>
            <span className="block font-semibold">Vælg et kodeord, så du kan logge ind igen</span>
            <span className="text-[14px] text-muted-foreground">Vi har sendt et link til {me.user.email}. Har du ikke fået det, kan du sende det igen under Profil.</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </Link>
      )}

      {d.unreadMessages > 0 && (
        <Link to="/portal/henvendelser" className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-accent bg-accent/15 p-5 font-semibold hover:bg-accent/25">
          <span>Du har {d.unreadMessages === 1 ? "en ny henvendelse" : `${d.unreadMessages} nye henvendelser`} fra din hjemmeside</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}

      <div className="mt-12 flex items-center justify-between gap-4">
        <h2 className="font-display text-xl">Mine hjemmesider</h2>
        {d.allowance.drafts.used < d.allowance.drafts.allowed ? (
          <Button asChild variant="outline" size="sm"><Link to="/opret"><Plus className="h-4 w-4" /> Ny hjemmeside</Link></Button>
        ) : (
          // One good site rather than many drafts; more come with a plan that includes them.
          <p className="text-right text-[13px] text-muted-foreground">
            {d.allowance.drafts.allowed === 1 ? "Du har 1 kladde, som er det, din plan giver." : `Du har ${d.allowance.drafts.allowed} kladder, som er det, din plan giver.`}{" "}
            <Link to="/portal/abonnement" className="font-semibold text-primary hover:underline">Se planer</Link>
          </p>
        )}
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {d.sites.map((s) => (
          <div key={s.id} className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-card">
            <span className="flex flex-wrap gap-2">
              <span className={`w-fit rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${STATUS[s.status].cls}`}>{STATUS[s.status].label}</span>
              {d.sites.length > 1 && s.id === d.primary?.id && <span className="w-fit rounded-full bg-primary/10 px-2.5 py-0.5 text-[12px] font-semibold text-primary">Vises øverst</span>}
            </span>
            <h3 className="mt-3 font-display text-lg">{s.name}</h3>
            <p className="flex items-center gap-1.5 text-[14px] text-muted-foreground"><Globe className="h-3.5 w-3.5" />{s.customDomain ?? `${s.slug}.nemweb.dk`}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Ændret {new Date(s.updatedAt).toLocaleString("da-DK", { dateStyle: "short", timeStyle: "short" })}</p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => nav({ to: "/portal/sites/$siteId", params: { siteId: s.id } })}>Redigér <ArrowRight className="h-4 w-4" /></Button>
              {s.status === "published" && <a href={`/site/${s.slug}`} target="_blank" rel="noreferrer" className="text-[14px] font-semibold text-primary hover:underline">Se siden</a>}
              {s.status === "draft" && !me.impersonatedBy && (
                <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setDeleting({ id: s.id, name: s.name })}>
                  <Trash2 className="h-4 w-4" /> Slet
                </Button>
              )}
            </div>
          </div>
        ))}
        {!d.sites.length && (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center md:col-span-2 lg:col-span-3">
            <p className="text-muted-foreground">Du har ingen hjemmesider endnu.</p>
            <Button asChild className="mt-4"><Link to="/opret">Lav din første hjemmeside</Link></Button>
          </div>
        )}
      </div>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-lg">Abonnement</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">{d.subscription ? `${d.subscription.planName}, ${d.subscription.interval === "yearly" ? "årlig" : "månedlig"} betaling` : "Du har ikke valgt en plan endnu."}</p>
          <Link to="/portal/abonnement" className="mt-3 inline-block text-[14px] font-semibold text-primary hover:underline">Se abonnement og fakturaer</Link>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-lg">Tilkøb</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">{d.addons.filter((a) => a.active).map((a) => a.name).join(", ") || "Ingen tilkøb endnu."}</p>
          <Link to="/portal/tilkoeb" className="mt-3 inline-block text-[14px] font-semibold text-primary hover:underline">Se tilkøbsmoduler</Link>
        </div>
      </div>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Slet {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Kladden slettes for altid, med tekster, anmeldelser og henvendelser. Det kan ikke fortrydes. Dine uploadede billeder bliver liggende på kontoen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Behold kladden</AlertDialogCancel>
            <AlertDialogAction onClick={deleteSite} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Slet kladden</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}

type Overview = ReturnType<typeof Route.useLoaderData>;

// What the customer can do, as big cards that open the right place in the editor.
const TASKS = [
  { icon: Pencil, title: "Tekster", text: "Klik på en tekst på siden og ret den direkte.", search: { panel: "content", section: "hero" } },
  { icon: ImageIcon, title: "Billeder", text: "Topbillede, galleri og de andre billeder.", search: { panel: "content", section: "images" } },
  { icon: Wrench, title: "Ydelser", text: "Tilføj, ret eller fjern ydelser og deres sider.", search: { panel: "content", section: "services" } },
  { icon: ListOrdered, title: "Sektioner og menu", text: "Rækkefølge, nye sektioner og menuen.", search: { panel: "content" } },
  { icon: Palette, title: "Farver og design", text: "Farver, skrift og udtryk.", search: { panel: "design" } },
  { icon: Building2, title: "Virksomhedsoplysninger", text: "Telefon, e-mail, adresse, åbningstider og logo.", search: { panel: "settings" } },
] as const;

function Home({ d, firstName }: { d: Overview; firstName: string }) {
  const site = d.primary;
  if (!site)
    return (
      <div className="rounded-3xl bg-secondary p-8 md:p-12">
        <p className="font-semibold text-primary">Goddag{firstName ? ` ${firstName}` : ""}</p>
        <h1 className="mt-1 font-display text-4xl">Lav din hjemmeside</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">Svar på nogle få spørgsmål, så laver vi en færdig side med tekster skrevet til jer. Det tager få minutter.</p>
        <Button asChild size="lg" className="mt-6"><Link to="/opret">Kom i gang <ArrowRight className="h-4 w-4" /></Link></Button>
      </div>
    );
  const status = site.status;
  const heading = status === "published" ? "Din side er live" : status === "published-pending" ? "Vi gennemgår din side" : "Gør din side klar";
  const sub =
    status === "published"
      ? "Ret i den, når du vil. Ændringer gemmes automatisk."
      : status === "published-pending"
        ? d.subscription
          ? "Vi giver besked på mail, når den er live. Du kan stadig rette i den."
          : "Vi kontakter dig om plan og domæne, før den går live. Du kan stadig rette i den."
        : "Ret den til, så den er, som du vil have den, før den kommer på nettet.";
  const preview = status === "published" ? `/site/${site.seo.slug}` : `/portal/vis/${site.id}`;
  return (
    <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1fr_420px]">
      <div className="min-w-0">
        <p className="font-semibold text-primary">Goddag{firstName ? ` ${firstName}` : ""}</p>
        <h1 className="mt-1 font-display text-4xl md:text-5xl">{heading}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{sub}</p>
        {/* With more than one site, say which one the buttons below open. */}
        {d.sites.length > 1 && (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[15px]"><Globe className="h-4 w-4 text-muted-foreground" />Du arbejder på <b>{site.business.name}</b><span className="text-muted-foreground">({site.seo.slug}.nemweb.dk, senest ændret)</span></p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link to="/portal/sites/$siteId" params={{ siteId: site.id }}><Pencil className="h-4 w-4" /> Åbn editoren</Link></Button>
          <Button asChild size="lg" variant="outline"><a href={preview} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Se siden</a></Button>
        </div>
        {d.unreadMessages > 0 && (
          <Link to="/portal/henvendelser" className="mt-6 flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 hover:bg-primary/10">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Mail className="h-5 w-5" /></span>
            <span className="flex-1 font-semibold">{d.unreadMessages === 1 ? "Du har 1 ny henvendelse" : `Du har ${d.unreadMessages} nye henvendelser`}</span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" />
          </Link>
        )}
        {/* Shortcuts straight to a panel in the editor, as compact rows like the editor's own lists. */}
        <h2 className="mt-10 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">Gå direkte til</h2>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TASKS.map((t) => (
            <li key={t.title}>
              <Link to="/portal/sites/$siteId" params={{ siteId: site.id }} search={t.search} className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 pr-4 transition hover:border-primary/40">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/30 text-primary"><t.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t.title}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{t.text}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
          <div className="flex items-center justify-between px-5 py-3 text-[14px]">
            <span className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Forhåndsvisning</span>
            <a href={preview} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted-foreground hover:text-foreground">Åbn i ny fane <ExternalLink className="h-3.5 w-3.5" /></a>
          </div>
          {/* The click target lies over the preview: the page has links of its own, and links must not nest. */}
          <div className="relative border-t border-border">
            <ScaledPreview height={1100}><SiteRenderer site={site} /></ScaledPreview>
            <a href={preview} target="_blank" rel="noreferrer" className="absolute inset-0" aria-label="Åbn siden i ny fane" />
          </div>
        </div>
        {status !== "published" && !d.subscription && (
          <div className="rounded-3xl border border-accent bg-accent/15 p-6">
            <p className="flex items-center gap-2 font-display text-xl"><Crown className="h-5 w-5 text-primary" /> Kom på nettet</p>
            <p className="mt-1 text-muted-foreground">Udgiv din side fra {d.fromPrice} kr./md. ekskl. moms.</p>
            <ul className="mt-4 space-y-1.5 text-[15px]">
              {["Hosting og SSL", "Eget domæne", "Ingen binding"].map((f) => <li key={f} className="flex items-center gap-2"><Check className="h-4 w-4 text-primary" />{f}</li>)}
            </ul>
            <Button asChild className="mt-5 w-full"><Link to="/portal/abonnement">Se planer</Link></Button>
          </div>
        )}
      </aside>
    </div>
  );
}
