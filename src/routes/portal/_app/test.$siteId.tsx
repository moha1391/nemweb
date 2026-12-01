import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Lock } from "lucide-react";
import { TestBanner } from "@/components/test-banner";
import { SiteRenderer } from "@/components/site-renderer";
import { Button } from "@/components/ui/button";
import { portalTestContact, portalTestSite } from "@/functions/booking";

// The owner's test version: the whole site working (contact form, service pages, booking),
// before it is published. Only for its owner, and only on a plan.
export const Route = createFileRoute("/portal/_app/test/$siteId")({
  loader: async ({ params }) => {
    const data = await portalTestSite({ data: { siteId: params.siteId } });
    if (data.state === "missing") throw notFound();
    return data;
  },
  head: () => ({ meta: [{ title: "Testversion – NemWeb" }, { name: "robots", content: "noindex" }] }),
  component: TestSite,
});

function TestSite() {
  const data = Route.useLoaderData();
  const [page, setPage] = useState<string | null>(null);
  if (data.state !== "ok")
    return (
      <div className="grid min-h-screen place-items-center px-6">
        <div className="max-w-md text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Lock className="h-6 w-6" /></span>
          <h1 className="mt-4 font-display text-2xl">Test din side, når du har en plan</h1>
          <p className="mt-2 text-muted-foreground">I testversionen virker alt på {data.state === "no-plan" ? data.name : "siden"}: kontaktformular, undersider og booking, før den bliver offentlig. Indtil da kan du se, hvordan den ser ud.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Button asChild><Link to="/portal/abonnement">Vælg plan</Link></Button>
            {data.state === "no-plan" && <Button asChild variant="outline"><Link to="/portal/vis/$siteId" params={{ siteId: data.siteId }}>Se siden</Link></Button>}
          </div>
        </div>
      </div>
    );
  const { site, reviews } = data;
  return (
    <>
      <TestBanner siteId={site.id} />
      <SiteRenderer
        site={site}
        reviews={reviews}
        page={page ?? undefined}
        onOpenPage={(p) => { setPage(p); window.scrollTo({ top: 0 }); }}
        onContact={(m) => portalTestContact({ data: { siteId: site.id, ...m } })}
        bookingHref={`/portal/test/${site.id}/book`}
      />
    </>
  );
}
