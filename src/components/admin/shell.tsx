import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { BrandLogo } from "@/components/brand-logo";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { MessageCircle, BarChart3, Database, FileClock, Globe, House, LayoutTemplate, Mail, Menu, Moon, Package, Settings, Sun, UserCog, Users, X, LogOut, Search } from "lucide-react";
import { adminLogout } from "@/functions/auth";
import { adminSupportPresence } from "@/functions/support";

// While an admin has the admin open (and the tab in view), NemWeb counts as online for the
// customers' chat. The Support page's switch can turn that off; the count is for the menu.
export const SupportPresence = createContext<{ available: boolean; unread: number; setAvailable: (on: boolean) => void; refresh: () => void }>({ available: true, unread: 0, setAvailable: () => {}, refresh: () => {} });
export const useSupportPresence = () => useContext(SupportPresence);

function usePresence() {
  const [state, setState] = useState({ available: true, unread: 0 });
  const beat = useCallback((available?: boolean) => {
    void adminSupportPresence({ data: available === undefined ? {} : { available } }).then(setState).catch(() => {});
  }, []);
  useEffect(() => {
    beat();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") beat();
    }, 20_000);
    const onVisible = () => document.visibilityState === "visible" && beat();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [beat]);
  return { ...state, setAvailable: (on: boolean) => beat(on), refresh: () => beat() };
}

const NAV = [
  { to: "/admin", label: "Dashboard", icon: BarChart3, exact: true },
  { to: "/admin/kunder", label: "Kunder", icon: Users },
  { to: "/admin/support", label: "Support", icon: MessageCircle },
  { to: "/admin/websites", label: "Websites", icon: Globe },
  { to: "/admin/google", label: "Google og statistik", icon: Search },
  { to: "/admin/forside", label: "Forside", icon: House },
  { to: "/admin/skabeloner", label: "Skabeloner", icon: LayoutTemplate },
  { to: "/admin/tilkoeb", label: "Abonnementer & tilkøb", icon: Package },
  { to: "/admin/database", label: "Database", icon: Database },
  { to: "/admin/indstillinger", label: "Indstillinger", icon: Settings },
  { to: "/admin/audit", label: "Audit log", icon: FileClock },
  { to: "/admin/emails", label: "Udbakke", icon: Mail },
] as const;

const THEME_KEY = "nemweb.admin.theme";

// Dark by default, like most admin consoles; the choice is remembered per browser.
function useAdminTheme() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved) setDark(saved === "dark");
    } catch {}
  }, []);
  const toggle = () =>
    setDark((d) => {
      try {
        localStorage.setItem(THEME_KEY, d ? "light" : "dark");
      } catch {}
      return !d;
    });
  return { dark, toggle };
}

export function AdminShell({ me, children }: { me: { name: string | null; username: string | null }; children: ReactNode }) {
  const { dark, toggle } = useAdminTheme();
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const nav = useNavigate();
  const presence = usePresence();
  useEffect(() => setOpen(false), [path]);

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-3 text-[14px]">
      <Link to="/admin" className="mb-4 flex items-center gap-2 px-2 pt-1">
        <BrandLogo size={28} dark={dark} /> <span className="rounded bg-sidebar-accent px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground">Admin</span>
      </Link>
      {NAV.map(({ to, label, icon: Icon, ...rest }) => {
        const active = "exact" in rest ? path === to || path === `${to}/` : path.startsWith(to);
        return (
          <Link key={to} to={to} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"}`}>
            <Icon className={`h-4 w-4 ${active ? "text-primary" : ""}`} />
            {label}
            {to === "/admin/support" && presence.unread > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground">{presence.unread}</span>}
          </Link>
        );
      })}
      <div className="mt-auto space-y-1 border-t border-sidebar-border pt-3">
        <Link to="/admin/konto" className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sidebar-foreground/75 hover:bg-sidebar-accent/60">
          <UserCog className="h-4 w-4" /> {me.name ?? me.username}
        </Link>
        <button
          type="button"
          onClick={async () => {
            await adminLogout();
            nav({ to: "/admin/login" });
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sidebar-foreground/75 hover:bg-sidebar-accent/60"
        >
          <LogOut className="h-4 w-4" /> Log ud
        </button>
      </div>
    </nav>
  );

  return (
    <SupportPresence.Provider value={presence}>
    <div className={dark ? "dark" : ""}>
      <div className="min-h-screen bg-background text-foreground">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-sidebar-border bg-sidebar lg:block">{sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <button type="button" aria-label="Luk menu" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
            <aside className="relative h-full w-64 border-r border-sidebar-border bg-sidebar">{sidebar}</aside>
          </div>
        )}
        <div className="lg:pl-60">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
            <button type="button" className="rounded-md p-1.5 hover:bg-secondary lg:hidden" aria-label="Åbn menu" onClick={() => setOpen(true)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <span className="hidden text-[13px] text-muted-foreground lg:block">admin.nemweb.dk</span>
            <button type="button" onClick={toggle} className="flex items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[13px] hover:bg-secondary" aria-label={dark ? "Skift til lyst tema" : "Skift til mørkt tema"}>
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {dark ? "Lyst" : "Mørkt"}
            </button>
          </header>
          <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">{children}</main>
        </div>
      </div>
    </div>
    </SupportPresence.Provider>
  );
}
