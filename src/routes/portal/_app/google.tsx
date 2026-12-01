import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowRight, Crown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckList, ScoreSummary } from "@/components/seo-ui";
import { portalGoogle } from "@/functions/portal";
import type { SeoCheck } from "@/lib/seo";
import type { ScanEntry, SiteStats } from "@/server/analytics";
import { ScoreHistory, StatsView } from "@/components/stats-view";

// The Google module in the portal: the SEO check with its history, and the visitor statistics.
export const Route = createFileRoute("/portal/_app/google")({
  validateSearch: z.object({ site: z.string().max(64).optional().catch(undefined), days: z.union([z.literal(7), z.literal(30), z.literal(90)]).catch(30) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => portalGoogle({ data: { siteId: deps.site, days: deps.days } }),
  head: () => ({ meta: [{ title: "Google og statistik – NemWeb" }] }),
  component: GooglePage,
});

type Data = NonNullable<ReturnType<typeof Route.useLoaderData>>;

function GooglePage() {
  const d = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  if (!d)
    return (
      <div className="container-page py-10">
        <h1 className="font-display text-3xl">Google og statistik</h1>
        <p className="mt-2 text-muted-foreground">Du har ingen hjemmeside endnu.</p>
        <Button asChild className="mt-6"><Link to="/opret">Lav din hjemmeside</Link></Button>
      </div>
    );
  const fix = (c: SeoCheck) =>
    c.fix?.kind === "page" ? (
      <Button asChild size="sm" variant="outline"><Link to="/portal/anmeldelser">Gå til Anmeldelser <ArrowRight className="h-4 w-4" /></Link></Button>
    ) : c.fix ? (
      <Button asChild size="sm" variant="outline"><Link to="/portal/sites/$siteId" params={{ siteId: d.site.id }} search={{ panel: "google" }}>Ret i editoren <ArrowRight className="h-4 w-4" /></Link></Button>
    ) : null;

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Google og statistik</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">Hvor godt {d.site.name} står i Google, hvad du kan gøre bedre, og hvem der besøger siden.</p>
        </div>
        {d.sites.length > 1 && (
          <select value={d.site.id} onChange={(e) => nav({ search: { ...search, site: e.target.value } })} className="h-10 rounded-full border border-input bg-card px-3 text-[14px]" aria-label="Vælg hjemmeside">
            {d.sites.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.slug})</option>)}
          </select>
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* The SEO check. */}
        <section className="space-y-5 rounded-3xl border border-border bg-card p-6" aria-labelledby="seo-h">
          <div className="flex items-center justify-between gap-3">
            <h2 id="seo-h" className="font-display text-xl">SEO-tjek</h2>
            <Button asChild size="sm"><Link to="/portal/sites/$siteId" params={{ siteId: d.site.id }} search={{ panel: "google" }}>Forbedr siden</Link></Button>
          </div>
          <ScoreSummary score={d.report.score} checks={d.report.checks} />
          {d.report.keyword ? <p className="text-[14px]">Søgeord: <b>{d.report.keyword}</b></p> : <p className="text-[14px] text-muted-foreground">Intet søgeord valgt endnu.</p>}
          {d.unlocked && d.history.length > 1 && <ScoreHistory history={d.history as ScanEntry[]} />}
          <CheckList checks={d.report.checks} fixButton={fix} limit={d.unlocked ? undefined : 3} />
        </section>

        {/* Visitors. */}
        <section className="space-y-5 rounded-3xl border border-border bg-card p-6" aria-labelledby="stats-h">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="stats-h" className="font-display text-xl">Besøgende</h2>
            {d.unlocked && (
              <div className="flex rounded-full bg-secondary p-1 text-[13px] font-semibold" role="radiogroup" aria-label="Periode">
                {([7, 30, 90] as const).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={search.days === n} onClick={() => nav({ search: { ...search, days: n } })} className={`rounded-full px-3 py-1 ${search.days === n ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{n} dage</button>
                ))}
              </div>
            )}
          </div>
          {!d.unlocked || !d.stats ? (
            <Locked />
          ) : (
            <>
              {d.site.status !== "published" && (
                <p className="flex items-start gap-2 rounded-2xl bg-secondary p-4 text-[14px]"><Info className="mt-0.5 h-4 w-4 shrink-0" />Statistikken begynder, når siden er udgivet.</p>
              )}
              <StatsView stats={d.stats as SiteStats} base={`/site/${d.site.slug}`} days={search.days} />
            </>
          )}
        </section>
      </div>
      <p className="mt-6 max-w-3xl text-[13px] text-muted-foreground">
        Statistikken bruger ingen cookies og gemmer ingen IP-adresser. En besøgende tælles én gang om dagen, og besøgende, der har bedt om ikke at blive sporet, tælles ikke med. Søgeord fra Google (hvad folk søgte på) kræver Google Search Console, som kan forbindes, når siden har sit eget domæne.
      </p>
    </div>
  );
}

function Locked() {
  return (
    <div className="rounded-2xl border border-accent bg-accent/15 p-6">
      <p className="flex items-center gap-2 font-display text-lg"><Crown className="h-5 w-5 text-primary" /> Med et abonnement</p>
      <p className="mt-1 text-[14px] text-muted-foreground">Se hvor mange der besøger siden, hvor de kommer fra (Google, Facebook …), og hvor mange der ringer, booker eller skriver. Plus alle råd fra SEO-tjekket og hvordan scoren udvikler sig.</p>
      <Button asChild className="mt-4"><Link to="/portal/abonnement">Se abonnementer</Link></Button>
    </div>
  );
}
