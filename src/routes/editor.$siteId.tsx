import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { SiteEditor } from "@/components/site-editor";
import { Button } from "@/components/ui/button";
import { loadSite, loadSites, saveSite, type Site } from "@/lib/site";
import { getPublicConfig } from "@/functions/public";

// Editor for drafts made before the customer has an account (stored in this browser).
export const Route = createFileRoute("/editor/$siteId")({
  loader: () => getPublicConfig(),
  head: () => ({
    meta: [
      { title: "Editor – NemWeb" },
      { name: "description", content: "Rediger din hjemmeside i NemWeb." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DraftEditor,
});

function DraftEditor() {
  const { siteId } = Route.useParams();
  const { plans, stockPhotos } = Route.useLoaderData();
  const [site, setSite] = useState<Site | null | undefined>(undefined);
  useEffect(() => setSite(loadSite(siteId) ?? null), [siteId]);
  if (site === undefined) return <div className="grid min-h-screen place-items-center text-muted-foreground">Indlæser…</div>;
  if (site === null)
    return (
      <div className="grid min-h-screen place-items-center text-center">
        <div>
          <h1 className="text-3xl font-bold">Hjemmesiden blev ikke fundet</h1>
          <p className="mt-2 text-muted-foreground">Den er måske gemt i en anden browser.</p>
          <Button asChild className="mt-6"><Link to="/mine-sider">Til mine hjemmesider</Link></Button>
        </div>
      </div>
    );
  const others = loadSites().filter((x) => x.id !== site.id && x.business.industry === site.business.industry).map((x) => x.theme);
  return <SiteEditor mode="draft" plans={plans} stock={stockPhotos} initial={site} save={saveSite} others={others} back={<Button asChild variant="ghost" size="sm"><Link to="/mine-sider" aria-label="Til mine hjemmesider"><ArrowLeft className="h-4 w-4" /></Link></Button>} />;
}
