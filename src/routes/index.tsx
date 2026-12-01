import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { HomePage } from "@/components/home-page";
import { usePreview } from "@/components/marketing-edit";
import { getPublicConfig } from "@/functions/public";
import { homeContentSchema } from "@/lib/home-content";
import { withShowcasePhotos } from "@/lib/showcase";
import { useMemo } from "react";

export const Route = createFileRoute("/")({
  // ?preview: shown inside Admin → Forside, which sends the draft it is editing.
  validateSearch: z.object({ preview: z.boolean().optional().catch(undefined) }),
  loader: () => getPublicConfig(),
  head: ({ loaderData }) => {
    const seo = loaderData?.home.seo;
    return {
      meta: [
        { title: seo?.title ?? "NemWeb" },
        ...(seo?.description ? [{ name: "description", content: seo.description }, { property: "og:description", content: seo.description }] : []),
        ...(seo?.title ? [{ property: "og:title", content: seo.title }] : []),
      ],
    };
  },
  component: Index,
});

function Index() {
  const { plans, templateOverrides: own, home, showcasePhotos } = Route.useLoaderData();
  const templateOverrides = useMemo(() => withShowcasePhotos(own, showcasePhotos), [own, showcasePhotos]);
  const { preview } = Route.useSearch();
  const { draft, editing } = usePreview(!!preview, homeContentSchema);
  return <HomePage content={draft ?? home} plans={plans} templateOverrides={templateOverrides} preview={!!preview} editing={editing} />;
}
