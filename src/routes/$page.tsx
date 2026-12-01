import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { MarketingPageView } from "@/components/marketing-page";
import { usePreview } from "@/components/marketing-edit";
import { getMarketingPage } from "@/functions/public";
import { pageSchema } from "@/lib/marketing-pages";

// NemWeb's own extra pages, e.g. /om-os (made in Admin → Forside). The app's other
// addresses are fixed routes and always win; page addresses may not use them.
export const Route = createFileRoute("/$page")({
  validateSearch: z.object({ preview: z.boolean().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ preview: !!search.preview }),
  loader: async ({ params, deps }) => {
    const page = await getMarketingPage({ data: { slug: params.page } });
    // In the editor's preview a page may not be published yet; the editor sends it.
    if (!page && !deps.preview) throw notFound();
    return { page };
  },
  head: ({ loaderData }) => {
    const p = loaderData?.page;
    if (!p) return { meta: [{ title: "NemWeb" }, { name: "robots", content: "noindex" }] };
    return { meta: [{ title: p.seo.title || `${p.title} – NemWeb` }, ...(p.seo.description ? [{ name: "description", content: p.seo.description }] : [])] };
  },
  notFoundComponent: () => (
    <div className="grid min-h-screen place-items-center p-8 text-center">
      <div>
        <h1 className="font-display text-3xl">Siden findes ikke</h1>
        <a href="/" className="mt-4 inline-block font-semibold text-primary hover:underline">Til forsiden</a>
      </div>
    </div>
  ),
  component: Page,
});

function Page() {
  const { page } = Route.useLoaderData();
  const { preview } = Route.useSearch();
  const { draft, editing } = usePreview(!!preview, pageSchema);
  const shown = draft ?? page;
  if (!shown) return null;
  return <MarketingPageView page={shown} editing={editing} />;
}
