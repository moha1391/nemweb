import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { CookieConsent } from "@/components/cookie-consent";
import { getMarketingMenu, getPublicConfig } from "@/functions/public";
import { Toaster } from "@/components/ui/sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { logClientError } from "@/components/quiet-boundary";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Siden findes ikke</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Siden, du leder efter, findes ikke eller er flyttet.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Til forsiden
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    logClientError("root", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Siden kunne ikke indlæses
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Der gik noget galt hos os. Prøv igen om et øjeblik. Bliver det ved, så skriv til os, så hjælper vi.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Prøv igen
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Til forsiden
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // NemWeb's own pages: their menu, footer and look (Admin → Forside), loaded with the page so
  // nothing changes after it is shown. The other areas have their own.
  loader: ({ location }) => (/^\/(admin|portal|site|editor|book)(\/|$)/.test(location.pathname) ? null : getMarketingMenu()),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "NemWeb – professionel hjemmeside med AI på få minutter" },
      { name: "description", content: "Få en professionel hjemmeside til din virksomhed på få minutter. Hosting, SEO og løbende ændringer inkluderet." },
      { property: "og:title", content: "NemWeb – hjemmeside med AI" },
      { property: "og:description", content: "Professionelle hjemmesider til danske små virksomheder." },
      { property: "og:type", content: "website" },
      { name: "theme-color", content: "#EE9A4A" },
      { name: "twitter:card", content: "summary_large_image" },
      
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Comfortaa:wght@500;700&family=Figtree:wght@400;500;600;700&display=swap",
      },
      // NemWeb's mark (src/components/brand-logo.tsx): SVG where supported, .ico as fallback, and app icons.
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="da">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// nemweb.dk's own banner. Customer sites (/site/…) show their own; the admin and the
// portal only use necessary cookies (login), which need no consent.
function NemwebCookieConsent() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  // The front page inside Admin → Forside's preview is not a visit.
  const preview = useRouterState({ select: (s) => (s.location.search as { preview?: unknown }).preview === true });
  const [version, setVersion] = useState<string | null>(null);
  const show = !preview && !/^\/(admin|portal|site|editor)(\/|$)/.test(path);
  useEffect(() => {
    if (show && !version) getPublicConfig().then((c) => setVersion(c.cookiePolicyVersion)).catch(() => {});
  }, [show, version]);
  return show && version ? <CookieConsent scope="nemweb" version={version} policyHref="/cookies" /> : null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <NemwebCookieConsent />
      <Toaster />
    </QueryClientProvider>
  );
}
