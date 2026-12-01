import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowRight } from "lucide-react";
import { Badge, PageHeader, Panel, Table, Td } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { CheckList, ScoreSummary } from "@/components/seo-ui";
import { NEMWEB_ACTIONS, ScoreHistory, StatsView } from "@/components/stats-view";
import { adminGoogle } from "@/functions/admin";
import { scoreTone, type SeoCheck } from "@/lib/seo";
import type { ScanEntry, SiteStats } from "@/server/analytics";

// The Google module for NemWeb itself: the SEO check of NemWeb's own pages (with the front
// page's history), the visitors on nemweb.dk, and every customer site's score and visitors.
export const Route = createFileRoute("/admin/_app/google")({
  validateSearch: z.object({ days: z.union([z.literal(7), z.literal(30), z.literal(90)]).catch(30) }),
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => adminGoogle({ data: { days: deps.days } }),
  head: () => ({ meta: [{ title: "Google og statistik – NemWeb admin" }] }),
  component: AdminGoogle,
});

const TONE = { good: "good", ok: "warn", bad: "bad" } as const;

function AdminGoogle() {
  const d = Route.useLoaderData();
  const search = Route.useSearch();
  const nav = useNavigate({ from: Route.fullPath });
  const fix = (c: SeoCheck) => (c.fix ? <Button asChild size="sm" variant="outline"><Link to="/admin/forside-editor">Ret i editoren <ArrowRight className="h-4 w-4" /></Link></Button> : null);
  return (
    <>
      <PageHeader title="Google og statistik" description="Hvor godt NemWebs egne sider står i Google, hvem der besøger dem, og hvordan kundernes sider klarer sig." actions={<Button asChild size="sm"><Link to="/admin/forside-editor">Forbedr siderne</Link></Button>} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel title="SEO-tjek af forsiden">
          <div className="space-y-5 p-5">
            <ScoreSummary score={d.home.report.score} checks={d.home.report.checks} />
            {d.home.report.keyword ? <p className="text-[14px]">Søgeord: <b>{d.home.report.keyword}</b></p> : <p className="text-[14px] text-muted-foreground">Intet søgeord valgt endnu.</p>}
            {d.home.history.length > 1 && <ScoreHistory history={d.home.history as ScanEntry[]} />}
            <CheckList checks={d.home.report.checks} fixButton={fix} />
            {d.pages.length > 0 && (
              <div>
                <h3 className="text-[14px] font-semibold">De andre sider</h3>
                <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
                  {d.pages.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-[14px]">
                      <span className="flex-1 truncate">{p.title || p.slug} <span className="text-muted-foreground">/{p.slug}</span></span>
                      <Badge tone={TONE[scoreTone(p.score)]}>{p.score} af 100</Badge>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] text-muted-foreground">Åbn en side i editoren, og vælg Google for at se rådene for den.</p>
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title="Besøgende på nemweb.dk"
          actions={
            <div className="flex rounded-full bg-secondary p-1 text-[12px] font-semibold" role="radiogroup" aria-label="Periode">
              {([7, 30, 90] as const).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={search.days === n} onClick={() => nav({ search: { days: n } })} className={`rounded-full px-3 py-1 ${search.days === n ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{n} dage</button>
              ))}
            </div>
          }
        >
          <div className="p-5">
            <StatsView stats={d.stats as SiteStats} base="" days={search.days} actions={NEMWEB_ACTIONS} contactLabel="Blev kunder" />
          </div>
        </Panel>
      </div>

      <Panel title={`Kundernes sider (${d.customers.length})`} className="mt-6">
        <p className="border-b border-border px-4 py-3 text-[13px] text-muted-foreground">Udgivne og ventende sider fra rigtige kunder, de svageste først. Testkonti er ikke med.</p>
        <Table head={["Site", "Kunde", "SEO-score", "Skal rettes", "Besøgende (30 dage)", ""]} empty={!d.customers.length && "Ingen udgivne kundesider endnu."}>
          {d.customers.map((s) => (
            <tr key={s.id} className="hover:bg-secondary/50">
              <Td><div className="font-medium">{s.name}</div><div className="text-[12px] text-muted-foreground">{s.slug}.nemweb.dk</div></Td>
              <Td>{s.ownerId ? <Link to="/admin/kunder/$id" params={{ id: s.ownerId }} className="hover:underline">{s.ownerEmail}</Link> : <span className="text-muted-foreground">Ingen</span>}</Td>
              <Td><Badge tone={TONE[scoreTone(s.score)]}>{s.score} af 100</Badge></Td>
              <Td className="tabular-nums">{s.todo}</Td>
              <Td className="tabular-nums">{s.visitors.toLocaleString("da-DK")}</Td>
              <Td>{s.status === "published" && <a href={`/site/${s.slug}`} target="_blank" rel="noreferrer" className="text-[13px] text-primary hover:underline">Se siden ↗</a>}</Td>
            </tr>
          ))}
        </Table>
      </Panel>
      <p className="mt-6 max-w-3xl text-[13px] text-muted-foreground">
        Statistikken bruger ingen cookies og gemmer ingen IP-adresser. En besøgende tælles én gang om dagen. "Startede guiden" er besøgende, der åbnede /opret, og "Oprettede konto" dem, der gav deres e-mail i guiden. Forhåndsvisningen i editoren tælles ikke med.
      </p>
    </>
  );
}
