import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import { SiteEditor } from "@/components/site-editor";
import { BookingSetup } from "@/components/editor/booking-panel";
import { Button } from "@/components/ui/button";
import { portalGetSite, portalCheckSlug, portalRequestPublish, portalRewriteSection, portalSaveSite, portalSeoAi, portalUploadImage } from "@/functions/portal";
import { SECTION_INFO } from "@/components/editor/content-panel";
import { getPublicConfig } from "@/functions/public";
import { blobToBase64, compressImage } from "@/lib/image";
import type { Site } from "@/lib/site";

// ?panel=design&section=services: the home page's task cards open the right place.
const PANELS = ["content", "design", "settings", "google"] as const;
export const Route = createFileRoute("/portal/_app/sites/$siteId")({
  validateSearch: (s: Record<string, unknown>): { panel?: (typeof PANELS)[number] | undefined; section?: string | undefined } => ({
    panel: PANELS.find((p) => p === s["panel"]),
    section: typeof s["section"] === "string" ? s["section"].slice(0, 30) : undefined,
  }),
  loader: async ({ params }) => {
    const [data, config] = await Promise.all([portalGetSite({ data: { id: params.siteId } }), getPublicConfig()]);
    if (!data) throw notFound();
    return { ...data, plans: config.plans, stockPhotos: config.stockPhotos, aiTexts: config.aiTexts };
  },
  head: () => ({ meta: [{ title: "Redigér hjemmeside – NemWeb" }] }),
  notFoundComponent: SiteNotFound,
  component: PortalEditor,
});

function PortalEditor() {
  const { site, others, reviews, plans, stockPhotos, aiTexts, modules, unread } = Route.useLoaderData();
  const { panel, section } = Route.useSearch();
  const save = useCallback(async (s: Site) => {
    await portalSaveSite({ data: { site: s as never } });
  }, []);
  const checkSlug = useCallback((slug: string) => portalCheckSlug({ data: { siteId: site.id, slug } }), [site.id]);
  const uploadImage = useCallback(async (file: File) => {
    const { blob, width, height } = await compressImage(file);
    const res = await portalUploadImage({ data: { data: await blobToBase64(blob), width, height } });
    if (!res.ok) throw new Error(res.error);
    return res.url;
  }, []);
  return (
    <SiteEditor
      uploadImage={uploadImage}
      plans={plans}
      stock={stockPhotos}
      reviews={reviews}
      reviewsLink={<Link to="/portal/anmeldelser" search={{ site: site.id }} className="font-semibold text-primary hover:underline">Gå til Anmeldelser</Link>}
      initial={site}
      save={save}
      initialPanel={panel}
      initialSection={section}
      checkSlug={checkSlug}
      modules={modules}
      bookingSetup={(current, onEnabled) => <BookingSetup site={current} onEnabled={onEnabled} />}
      unread={unread}
      requestPublish={() => portalRequestPublish({ data: { id: site.id } })}
      seoAi={aiTexts ? (kind, s) => portalSeoAi({ data: { site: s as never, kind } }) : undefined}
      aiRewrite={aiTexts ? (s) => portalRewriteSection({ data: { siteId: site.id, label: SECTION_INFO[s.type].label, heading: s.heading, body: s.body } }) : undefined}
      others={others}
      back={<Button asChild variant="ghost" size="sm"><Link to="/portal" aria-label="Tilbage til oversigten"><ArrowLeft className="h-4 w-4" /></Link></Button>}
    />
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
