import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { MarketingShell } from "@/components/marketing-shell";
import { Button } from "@/components/ui/button";
import { deleteSite, loadSites, type Site } from "@/lib/site";

export const Route = createFileRoute("/mine-sider")({
  head: () => ({
    meta: [
      { title: "Mine hjemmesider – NemWeb" },
      { name: "description", content: "Overblik over dine hjemmesider i NemWeb." },
      { property: "og:title", content: "Mine hjemmesider – NemWeb" },
      { property: "og:description", content: "Overblik over dine hjemmesider." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MySites,
});

function MySites() {
  const [sites, setSites] = useState<Site[] | null>(null);
  useEffect(() => setSites(loadSites()), []);
  return (
    <MarketingShell>
      <section className="container-page py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold">Mine hjemmesider</h1>
            <p className="mt-2 text-sm text-muted-foreground">Gemt i denne browser. <Link to="/portal" className="underline">Log ind</Link>, så gemmer vi dem på din konto.</p>
          </div>
          <Button asChild><Link to="/opret">Ny hjemmeside</Link></Button>
        </div>
        {sites && sites.length === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-border p-14 text-center">
            <p className="text-muted-foreground">Du har ikke lavet nogen hjemmesider endnu.</p>
            <Button asChild className="mt-5"><Link to="/opret">Lav din første</Link></Button>
          </div>
        )}
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {sites?.map((s) => (
            <div key={s.id} className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <div className="h-2 w-12 rounded-full" style={{ background: s.theme.primary }} />
              <h3 className="mt-4 text-lg font-bold">{s.business.name}</h3>
              <p className="text-sm text-muted-foreground">{s.seo.slug}.nemweb.dk · {s.status === "draft" ? "Kladde" : "Venter på udgivelse"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Sidst ændret {new Date(s.updatedAt).toLocaleString("da-DK")}</p>
              <div className="mt-5 flex gap-2">
                <Button asChild size="sm"><Link to="/editor/$siteId" params={{ siteId: s.id }}>Rediger</Link></Button>
                <Button size="sm" variant="ghost" aria-label="Slet" onClick={() => { if (confirm("Slet hjemmesiden?")) { deleteSite(s.id); setSites(loadSites()); } }}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </MarketingShell>
  );
}
