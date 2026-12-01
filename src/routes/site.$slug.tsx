import { createFileRoute, notFound } from "@tanstack/react-router";
import { CookieConsent } from "@/components/cookie-consent";
import { SiteRenderer } from "@/components/site-renderer";
import { getPublicSite, sendContactMessage } from "@/functions/public";
import { OPTIONAL_COOKIES, openCookieSettings } from "@/lib/consent";
import { track, useSiteTracking } from "@/lib/track";
import { faqJsonLd, shareMeta, siteJsonLd } from "@/lib/structured-data";

// A published customer site. Later each site also gets <slug>.nemweb.dk and its own domain.
export const Route = createFileRoute("/site/$slug")({
  loader: async ({ params }) => {
    const data = await getPublicSite({ data: { slug: params.slug } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { site, reviews, baseUrl } = loaderData;
    const share = shareMeta(site, baseUrl, `/site/${params.slug}`, site.seo.title || site.business.name, site.seo.description);
    return {
      ...share,
      scripts: [
        { type: "application/ld+json", children: siteJsonLd(site, reviews, `${baseUrl}/site/${params.slug}`) },
        ...(faqJsonLd(site) ? [{ type: "application/ld+json", children: faqJsonLd(site)! }] : []),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="grid min-h-screen place-items-center p-8 text-center">
      <div>
        <h1 className="text-2xl font-bold">Siden findes ikke</h1>
        <p className="mt-2 text-muted-foreground">Den er måske ikke udgivet endnu.</p>
      </div>
    </div>
  ),
  component: PublicSite,
});

function PublicSite() {
  const { site, reviews, cookiePolicyVersion } = Route.useLoaderData();
  useSiteTracking(site.seo.slug, undefined);
  return (
    <>
      <SiteRenderer
        site={site}
        basePath={`/site/${site.seo.slug}`}
        reviews={reviews}
        onContact={async (m) => {
          const res = await sendContactMessage({ data: { siteId: site.id, ...m } });
          if (res.ok) track(site.seo.slug, "form");
          return res;
        }}
        footerExtra={OPTIONAL_COOKIES ? <button type="button" className="opacity-60 underline hover:opacity-100" onClick={openCookieSettings}>Cookieindstillinger</button> : undefined}
      />
      <CookieConsent scope={site.id} siteId={site.id} version={cookiePolicyVersion} accent={site.theme.primary} />
    </>
  );
}
