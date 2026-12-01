import { Link, useLoaderData, useRouterState } from "@tanstack/react-router";
import { BrandLogo } from "@/components/brand-logo";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Check, ChevronRight, Menu, X } from "lucide-react";
import { areaHref } from "@/lib/areas";
import { OPTIONAL_COOKIES, openCookieSettings } from "@/lib/consent";
import { loadSites } from "@/lib/site";
import type { getMarketingMenu } from "@/functions/public";
import { brandCss, brandFont, brandVars } from "@/lib/brand";
import { googleFontsHref } from "@/lib/design/fonts";
import { DEFAULT_HOME, PREVIEW_SHELL } from "@/lib/home-content";
import { useNemwebTracking } from "@/lib/track";

type Shell = Awaited<ReturnType<typeof getMarketingMenu>>;

// NemWeb's own extra pages (Admin → Forside): those marked for the menu, and all in the footer;
// and the menu's and footer's settings. In the editor's preview they come from the editor.
function usePagesMenu(): Shell {
  const live = useLoaderData({ from: "__root__" }) as Shell | null;
  const [draft, setDraft] = useState<Shell | null>(null);
  useEffect(() => {
    const framed = window.parent !== window && new URLSearchParams(window.location.search).has("preview");
    if (!framed) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const msg = e.data as { type?: string; shell?: Shell };
      if (msg.type === PREVIEW_SHELL && msg.shell) setDraft(msg.shell);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return draft ?? live ?? { menu: [], all: [], shell: DEFAULT_HOME.shell, brand: DEFAULT_HOME.brand, imageAlts: {} };
}

// The descriptions of NemWeb's own pictures for Google (Admin → Forside → Google → Billeder).
const AltContext = createContext<Record<string, string>>({});
export const useImageAlt = () => {
  const alts = useContext(AltContext);
  return (src: string) => alts[src] ?? "";
};

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link to="/" aria-label="NemWeb – til forsiden" className="flex items-center">
      <BrandLogo size={34} dark={light} />
    </Link>
  );
}

const NAV = [
  { to: "/skabeloner", label: "Skabeloner" },
  { to: "/priser", label: "Priser" },
] as const;

// Lime pill used for the main call to action across the marketing pages.
export function CtaPill({ to = "/opret", children, className = "" }: { to?: "/opret" | "/priser" | "/skabeloner"; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-accent px-6 py-3.5 font-display text-[15px] font-bold text-accent-foreground shadow-card transition hover:brightness-105 ${className}`}>
      {children} <ChevronRight className="h-4 w-4" />
    </Link>
  );
}

export function MarketingShell({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState(false);
  // Visitor statistics for NemWeb's own pages (Admin → Google og statistik), without cookies.
  useNemwebTracking(useRouterState({ select: (s) => s.location.pathname }));
  // Only visitors with an unsaved draft in this browser get a way back to it.
  const [hasDrafts, setHasDrafts] = useState(false);
  useEffect(() => setHasDrafts(loadSites().length > 0), []);
  const draftsLink = (cls: string) => hasDrafts && <Link to="/mine-sider" className={cls}>Fortsæt din hjemmeside</Link>;
  const pages = usePagesMenu();
  const { shell } = pages;
  const nav = NAV.filter((n) => (n.to === "/skabeloner" ? shell.showTemplates : shell.showPricing));
  const font = brandFont(pages.brand);
  const css = brandCss(pages.brand, "brand-root");
  return (
    <AltContext.Provider value={pages.imageAlts ?? {}}>
    <div className="brand-root min-h-screen bg-background" style={brandVars(pages.brand) as React.CSSProperties}>
      {font && <link rel="stylesheet" href={googleFontsHref(font)} precedence="default" />}
      {css && <style>{css}</style>}
      {/* Floating rounded bar that stays in view. */}
      <div className="sticky top-3 z-40 px-3">
        <header className="container-page flex h-16 items-center justify-between gap-3 rounded-full border border-border/70 bg-card/95 !px-5 shadow-card backdrop-blur md:!px-7">
          <Logo />
          <nav className="hidden items-center gap-8 text-[15px] font-semibold text-muted-foreground md:flex">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className="transition-colors hover:text-foreground" activeProps={{ className: "text-foreground" }}>
                {n.label}
              </Link>
            ))}
            {pages.menu.map((pg) => (
              <Link key={pg.slug} to="/$page" params={{ page: pg.slug }} className="transition-colors hover:text-foreground" activeProps={{ className: "text-foreground" }}>{pg.title}</Link>
            ))}
            {draftsLink("text-primary transition-colors hover:text-foreground")}
          </nav>
          <div className="flex items-center gap-2 sm:gap-4">
            {/* Plain link: the portal lives on its own subdomain in production. */}
            <a href={areaHref("portal", "/login")} className="hidden text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground sm:block">Log ind</a>
            <CtaPill className="hidden !px-5 !py-2.5 !text-[14px] min-[400px]:inline-flex">{shell.button}</CtaPill>
            <button type="button" className="grid h-10 w-10 place-items-center rounded-full hover:bg-secondary md:hidden" aria-label={menu ? "Luk menu" : "Åbn menu"} aria-expanded={menu} aria-controls="mobile-menu" onClick={() => setMenu((m) => !m)}>
              {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>
        {menu && (
          <nav id="mobile-menu" className="container-page mt-2 rounded-3xl border border-border/70 bg-card p-3 shadow-card md:hidden">
            {nav.map((n) => (
              <Link key={n.to} to={n.to} onClick={() => setMenu(false)} className="block rounded-2xl px-4 py-3 text-[16px] font-semibold hover:bg-secondary" activeProps={{ className: "bg-secondary" }}>
                {n.label}
              </Link>
            ))}
            {pages.menu.map((pg) => (
              <Link key={pg.slug} to="/$page" params={{ page: pg.slug }} onClick={() => setMenu(false)} className="block rounded-2xl px-4 py-3 text-[16px] font-semibold hover:bg-secondary" activeProps={{ className: "bg-secondary" }}>{pg.title}</Link>
            ))}
            {draftsLink("block rounded-2xl px-4 py-3 text-[16px] font-semibold text-primary hover:bg-secondary")}
            <a href={areaHref("portal", "/login")} className="block rounded-2xl px-4 py-3 text-[16px] font-semibold hover:bg-secondary">Log ind</a>
            <div className="p-2"><CtaPill className="w-full justify-center">{shell.button}</CtaPill></div>
          </nav>
        )}
      </div>
      <main>{children}</main>
      <footer className="mt-24 bg-ink text-ink-foreground">
        <div className="container-page grid gap-10 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-4">
            <Logo light />
            {shell.about && <p className="max-w-sm text-[15px] opacity-75">{shell.about}</p>}
            <ul className="space-y-2 text-[15px]">
              {["Hurtigt", "Unikt design", "Ærligt indhold"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-md bg-accent text-accent-foreground"><Check className="h-3.5 w-3.5" /></span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-0 text-[15px] md:space-y-2">
            <div className="font-display font-bold">Produkt</div>
            <Link to="/opret" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Opret hjemmeside</Link>
            <Link to="/skabeloner" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Skabeloner</Link>
            <Link to="/priser" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Priser</Link>
            {pages.all.length > 0 && <div className="pt-4 font-display font-bold">NemWeb</div>}
            {pages.all.map((pg) => (
              <Link key={pg.slug} to="/$page" params={{ page: pg.slug }} className="block py-2 opacity-75 hover:opacity-100 md:py-0">{pg.title}</Link>
            ))}
          </div>
          <div className="space-y-0 text-[15px] md:space-y-2">
            <div className="font-display font-bold">Kontakt</div>
            {shell.email && <a href={`mailto:${shell.email}`} className="block py-2 opacity-75 hover:opacity-100 md:py-0">{shell.email}</a>}
            {shell.hours && <p className="opacity-75">{shell.hours}</p>}
            {shell.address && <p className="opacity-75">{shell.address}</p>}
            {shell.cvr && <p className="opacity-75">CVR {shell.cvr}</p>}
            <div className="pt-4 font-display font-bold">Juridisk</div>
            <Link to="/privatliv" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Privatlivspolitik</Link>
            <Link to="/cookies" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Cookiepolitik</Link>
            {OPTIONAL_COOKIES && <button type="button" onClick={openCookieSettings} className="block py-2 text-left opacity-75 hover:opacity-100 md:py-0">Cookieindstillinger</button>}
            <Link to="/vilkaar" className="block py-2 opacity-75 hover:opacity-100 md:py-0">Handelsbetingelser</Link>
          </div>
        </div>
        <div className="container-page border-t border-ink-foreground/10 py-6 text-[13px] opacity-60">© {new Date().getFullYear()} NemWeb. Alle priser er ekskl. moms.</div>
      </footer>
    </div>
    </AltContext.Provider>
  );
}
