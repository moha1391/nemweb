import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { SiteRenderer } from "@/components/site-renderer";
import { portalGetSite } from "@/functions/portal";

// "Se din side" before it is published: the whole page, as visitors will see it, for the owner only.
export const Route = createFileRoute("/portal/_app/vis/$siteId")({
  loader: async ({ params }) => {
    const data = await portalGetSite({ data: { id: params.siteId } });
    if (!data) throw notFound();
    return data;
  },
  notFoundComponent: SiteNotFound,
  head: () => ({ meta: [{ title: "Forhåndsvisning – NemWeb" }, { name: "robots", content: "noindex" }] }),
  component: Preview,
});

function Preview() {
  const { site, reviews } = Route.useLoaderData();
  const [page, setPage] = useState<string | null>(null);
  return (
    <>
      <div className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 bg-foreground px-4 py-2 text-[13px] text-background">
        <span>Forhåndsvisning af {site.business.name}. Siden er ikke udgivet endnu.</span>
        <span className="flex gap-2">
          <Link to="/portal/test/$siteId" params={{ siteId: site.id }} className="rounded-full border border-background/40 px-3 py-1 font-semibold">Test formular og booking</Link>
          <Link to="/portal/sites/$siteId" params={{ siteId: site.id }} className="rounded-full bg-background px-3 py-1 font-semibold text-foreground">Redigér side</Link>
        </span>
      </div>
      <SiteRenderer site={site} reviews={reviews} page={page ?? undefined} onOpenPage={(p) => { setPage(p); window.scrollTo({ top: 0 }); }} />
    </>
  );
}

function SiteNotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-xl font-semibold">Siden findes ikke</h1>
      <p className="mt-2 text-sm text-muted-foreground">Den kan være slettet, eller linket er forkert.</p>
      <Link to="/portal" className="mt-6 inline-block font-semibold text-primary hover:underline">Til forsiden</Link>
    </div>
  );
}
