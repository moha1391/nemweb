import { createFileRoute, notFound } from "@tanstack/react-router";
import { CookieConsent } from "@/components/cookie-consent";
import { SiteRenderer } from "@/components/site-renderer";
import { getPublicSite, sendContactMessage } from "@/functions/public";
import { OPTIONAL_COOKIES, openCookieSettings } from "@/lib/consent";
import { track, useSiteTracking } from "@/lib/track";
import { findCustomPage, findService } from "@/lib/site";
import { serviceJsonLd, shareMeta } from "@/lib/structured-data";

// A service's own page on a published customer site, e.g. /site/salon-lyng/klip-farve, or one
// of the customer's own pages (e.g. /site/cafe-lyng/menukort).
export const Route = createFileRoute("/site/$slug_/$service")({
  loader: async ({ params }) => {
    const data = await getPublicSite({ data: { slug: params.slug } });
    const custom = data ? findCustomPage(data.site, params.service) : undefined;
    const service = data && !custom ? findService(data.site, params.service) : undefined;
    if (!data || (!service && !custom)) throw notFound();
    // The page's title and text for Google.
    const meta = custom
      ? { title: custom.title, text: custom.sections.find((x) => x.body.trim())?.body ?? "" }
      : { title: service!.title, text: service!.intro || service!.text };
    return { ...data, meta };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return {};
    const { site, meta, baseUrl } = loaderData;
    const where = site.business.location ? ` i ${site.business.location}` : "";
    const title = `${meta.title}${where} | ${site.business.name}`;
    const description = (meta.text || site.seo.description).slice(0, 155);
    const path = `/site/${params.slug}/${params.service}`;
    return {
      ...shareMeta(site, baseUrl, path, title, description),
      scripts: [{ type: "application/ld+json", children: serviceJsonLd(site, { title: meta.title, text: meta.text }, baseUrl, path) }],
    };
  },
  notFoundComponent: () => (
    <div className="grid min-h-screen place-items-center p-8 text-center">
      <div>
        <h1 className="text-2xl font-bold">Siden findes ikke</h1>
        <p className="mt-2 text-muted-foreground">Siden findes ikke, eller den er ikke udgivet endnu.</p>
      </div>
    </div>
  ),
  component: ServicePage,
});

function ServicePage() {
  const { site, reviews, cookiePolicyVersion } = Route.useLoaderData();
  const { service } = Route.useParams();
  useSiteTracking(site.seo.slug, service);
  return (
    <>
      <SiteRenderer
        site={site}
        page={service}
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
