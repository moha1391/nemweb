import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { BrandLogo } from "@/components/brand-logo";
import { useState, type ComponentType } from "react";
import { BarChart3, CalendarCheck, CreditCard, ExternalLink, FlaskConical, Home, Images, LifeBuoy, LogOut, Mail, Menu, MessageCircle, Pencil, ShieldAlert, Star, UserRound } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { customerLogout, getCustomerMe } from "@/functions/auth";
import { portalNavInfo } from "@/functions/portal";
import { SupportBubble } from "@/components/support-portal";
import { QuietBoundary } from "@/components/quiet-boundary";

// Every portal page sits under this layout. Each portal server function also checks
// the session itself (requireCustomer); this redirect only keeps the UI tidy.
export const Route = createFileRoute("/portal/_app")({
  beforeLoad: async () => {
    const me = await getCustomerMe();
    if (!me) throw redirect({ to: "/portal/login" });
    return { me };
  },
  loader: () => portalNavInfo(),
  component: PortalLayout,
});

type Item = { label: string; icon: ComponentType<{ className?: string }>; to?: string; href?: string; exact?: boolean; badge?: number; external?: boolean };

function PortalLayout() {
  const { me } = Route.useRouteContext();
  const info = Route.useLoaderData();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  // The editor uses the whole screen, so it gets no portal menu.
  const inEditor = /^\/portal\/(sites|vis|test)\/[^/]+/.test(path);
  const site = info.site;
  // Few, plain entries: what a customer comes to do.
  const main: Item[] = [
    { label: "Hjem", icon: Home, to: "/portal", exact: true },
    site ? { label: "Redigér side", icon: Pencil, href: `/portal/sites/${site.id}` } : { label: "Lav din side", icon: Pencil, to: "/opret" },
    // Before publishing, a paying customer tests the working site; others see how it looks.
    ...(site
      ? [
          site.status === "published"
            ? { label: "Se din side", icon: ExternalLink, href: `/site/${site.slug}`, external: true }
            : info.paying
              ? { label: "Test din side", icon: FlaskConical, href: `/portal/test/${site.id}`, external: true }
              : { label: "Se din side", icon: ExternalLink, href: `/portal/vis/${site.id}`, external: true },
        ]
      : []),
  ];
  const more: Item[] = [
    ...(info.bookings ? [{ label: "Bookinger", icon: CalendarCheck, to: "/portal/bookinger", badge: info.newBookings }] : []),
    { label: "Henvendelser", icon: Mail, to: "/portal/henvendelser", badge: info.unread },
    { label: "Anmeldelser", icon: Star, to: "/portal/anmeldelser" },
    { label: "Google og statistik", icon: BarChart3, to: "/portal/google" },
    { label: "Mediebibliotek", icon: Images, to: "/portal/medier" },
    { label: "Abonnement", icon: CreditCard, to: "/portal/abonnement" },
    { label: "Profil", icon: UserRound, to: "/portal/profil" },
    { label: "Support", icon: MessageCircle, to: "/portal/support", badge: info.supportUnread },
    { label: "Hjælp", icon: LifeBuoy, to: "/portal/hjaelp" },
  ];
  const menu = (
    <nav className="flex h-full flex-col gap-1 p-4" aria-label="Portal">
      <Link to="/portal" onClick={() => setOpen(false)} className="mb-5 flex items-center gap-2 px-3 font-display text-lg font-bold">
        <BrandLogo size={32} />
      </Link>
      {main.map((i) => <NavItem key={i.label} item={i} path={path} onGo={() => setOpen(false)} />)}
      <div className="my-3 border-t border-border" />
      {more.map((i) => <NavItem key={i.label} item={i} path={path} onGo={() => setOpen(false)} />)}
      <LogoutItem />
    </nav>
  );
  return (
    <div className="min-h-screen bg-background">
      {me.impersonatedBy && (
        <div role="status" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3 bg-destructive px-4 py-2 text-[14px] font-semibold text-white">
          <ShieldAlert className="h-4 w-4" />
          Du er logget ind som {me.user.email} ({me.impersonatedBy}). Alt du gør, logges.
          <button
            type="button"
            className="rounded-full bg-white/20 px-3 py-0.5 hover:bg-white/30"
            onClick={async () => {
              await customerLogout();
              window.location.href = "/admin/kunder";
            }}
          >
            Afslut
          </button>
        </div>
      )}
      {inEditor ? (
        <Outlet />
      ) : (
        <div className="lg:grid lg:grid-cols-[260px_1fr]">
          <aside className="sticky top-0 hidden h-screen border-r border-border bg-card lg:block">{menu}</aside>
          <div className="min-w-0">
            {/* Phones and tablets: a bar with the menu button. */}
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-4 lg:hidden">
              <Link to="/portal" aria-label="NemWeb – Hjem" className="flex items-center"><BrandLogo size={28} /></Link>
              <button type="button" onClick={() => setOpen(true)} aria-label="Åbn menu" className="relative grid h-10 w-10 place-items-center rounded-full border border-border">
                <Menu className="h-5 w-5" />
                {info.unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-primary" aria-label={`${info.unread} nye henvendelser`} />}
              </button>
            </header>
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetContent side="left" className="w-[290px] p-0">
                <SheetTitle className="sr-only">Menu</SheetTitle>
                {menu}
              </SheetContent>
            </Sheet>
            {/* Room at the bottom, so the support button never covers the last of the page. */}
            <div className="pb-24">
              <Outlet />
            </div>
          </div>
        </div>
      )}
      {/* Support in the corner, except in the editor, on the Support page itself, and for an admin acting as the customer. */}
      {!inEditor && !path.startsWith("/portal/support") && !me.impersonatedBy && (
        // Should the chat ever fail, the button stays and leads to the Support page instead.
        <QuietBoundary
          name="support-bubble"
          fallback={<Link to="/portal/support" aria-label="Skriv til os" className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-primary p-3.5 font-semibold text-primary-foreground shadow-float sm:py-3 sm:pl-4 sm:pr-5"><MessageCircle className="h-5 w-5" /><span className="hidden sm:inline">Skriv til os</span></Link>}
        >
          <SupportBubble />
        </QuietBoundary>
      )}
    </div>
  );
}

function NavItem({ item, path, onGo }: { item: Item; path: string; onGo: () => void }) {
  const active = item.to && (item.exact ? path === item.to || path === `${item.to}/` : path.startsWith(item.to));
  const cls = `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition ${active ? "bg-accent/30 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`;
  const inner = (
    <>
      <item.icon className="h-5 w-5 shrink-0" />
      <span className="flex-1">{item.label}</span>
      {!!item.badge && <span className="rounded-full bg-primary px-2 py-0.5 text-[12px] font-bold text-primary-foreground">{item.badge}</span>}
      {item.external && <ExternalLink className="h-3.5 w-3.5 opacity-50" />}
    </>
  );
  if (item.href) return <a href={item.href} target={item.external ? "_blank" : undefined} rel={item.external ? "noreferrer" : undefined} onClick={onGo} className={cls}>{inner}</a>;
  return <Link to={item.to!} onClick={onGo} className={cls}>{inner}</Link>;
}

function LogoutItem() {
  const nav = useNavigate();
  return (
    <button
      type="button"
      onClick={async () => {
        await customerLogout();
        nav({ to: "/portal/login" });
      }}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
    >
      <LogOut className="h-5 w-5" /> Log ud
    </button>
  );
}
