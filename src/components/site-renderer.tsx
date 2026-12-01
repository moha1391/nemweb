import { Fragment, Suspense, useContext, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { ArrowRight, Clock, Phone, Mail, MapPin, Menu, MessageCircle, MessageSquareQuote, ChevronDown, ChevronLeft, ChevronRight, ImageIcon, Plus, Star, X } from "lucide-react";
import { findCustomPage, findService, fixPhotoSlots, hoursSummary, serviceSlug, servicePageSections, imagesInUse, isReachable, reviewsFromItems, safeUrl, type Review, type Section, type Site } from "@/lib/site";
import { artDataUri } from "@/lib/design/art";
import { iconFor } from "@/lib/design/icons";
import { readableOn } from "@/lib/design/color";
import { FONTS, googleFontsHref } from "@/lib/design/fonts";
import type { Design } from "@/lib/design/dna";
import { InPreview } from "@/components/scaled-preview";

/*
 * Renders structured site data with a fixed set of components.
 * Colors and layout come from the customer's own design DNA (site.theme), so they are
 * applied through scoped CSS variables rather than the builder's design tokens.
 *
 * Shared craft across every design: a translucent sticky header, small-caps eyebrows,
 * large tight headlines, pill actions, a facts strip, a full-width quote band and a
 * full-width closing call to action.
 */

interface Ctx {
  site: Site;
  t: Design;
  compact: boolean;
  editing: boolean;
  pad: string;
  center: boolean;
  reviews: Review[];
  onContact?: ContactHandler | undefined;
  // Editor: saves a heading or text typed directly on the page.
  editText?: ((id: string, patch: Partial<Section>) => void) | undefined;
  // Where a service's own page is: a link on the live site, or the editor opening it.
  serviceLink?: ((title: string) => { href?: string | undefined; onClick?: ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined }) | undefined;
  bookingHref?: string | undefined;
}

export type ContactHandler = (m: { name: string; contact: string; message: string; website: string; elapsedMs: number }) => Promise<{ ok: true } | { ok: false; error: string }>;

// Cards on a surface-colored section use the page background so they stay visible.
function cardStyle(t: Design, onSurface = false): CSSProperties {
  switch (t.elevation) {
    case "shadow":
      return { background: "var(--s-bg)", boxShadow: "0 1px 2px rgb(0 0 0 / .05), 0 18px 40px -18px rgb(0 0 0 / .28)" };
    case "outline":
      return { background: "transparent", border: "1px solid color-mix(in srgb, var(--s-fg) 18%, transparent)" };
    case "brutal":
      return { background: "var(--s-bg)", border: "2px solid var(--s-fg)", boxShadow: "5px 5px 0 var(--s-fg)" };
    default:
      return onSurface ? { background: "var(--s-bg)", color: "var(--s-fg)" } : { background: "var(--s-surface)", color: "var(--s-on-surface)" };
  }
}

export function SiteRenderer({
  site,
  selectedId,
  onSelect,
  compact,
  reviews,
  footerExtra,
  onContact,
  sectionTools,
  page,
  basePath,
  onOpenPage,
  onEditText,
  bookingHref,
}: {
  // A service's own page (its slug) instead of the front page.
  page?: string | undefined;
  // Live site: where the front page is (e.g. /site/salon-lyng), for links between pages.
  basePath?: string | undefined;
  // Editor: open a service's page (or the front page with null).
  onOpenPage?: ((slug: string | null) => void) | undefined;
  // Editor: headings and texts can be edited right on the page.
  onEditText?: ((id: string, patch: Partial<Section>) => void) | undefined;
  // Where the booking buttons go when online booking is on (the owner's test version has its own).
  bookingHref?: string | undefined;
  // Editor only: buttons shown on the selected section (move, copy, delete).
  sectionTools?: ((s: Section, index: number) => ReactNode) | undefined;
  // Public site only: sends the contact form. Without it the form is a preview.
  onContact?: ContactHandler | undefined;
  site: Site;
  // Public site only: e.g. the "Cookieindstillinger" link.
  footerExtra?: ReactNode;
  // Reviews from the database (portal, public site). Drafts use the section's items.
  reviews?: Review[] | undefined;
  selectedId?: string | undefined;
  onSelect?: ((id: string) => void) | undefined;
  compact?: boolean | undefined;
}) {
  site = fixPhotoSlots(site);
  // One of the customer's own pages, or else a service's page (their addresses never clash).
  const custom = page ? findCustomPage(site, page) : undefined;
  const service = page && !custom ? findService(site, page) : undefined;
  // On another page, the page's own sections; everything else (menu, footer) stays the site's.
  const shown: Site = custom ? { ...site, sections: custom.sections } : service ? { ...site, sections: servicePageSections(site, service) } : site;
  const t = site.theme;
  const font = FONTS[t.font];
  const ctx: Ctx = {
    site,
    t,
    compact: !!compact,
    editing: !!onSelect,
    onContact,
    bookingHref,
    // A service page is made when shown, so its texts are edited in the panel, not here.
    editText: service ? undefined : onEditText,
    serviceLink: basePath
      ? (title) => ({ href: `${basePath}/${serviceSlug(title)}` })
      : onOpenPage
        ? (title) => ({ onClick: (e) => { e.preventDefault(); e.stopPropagation(); onOpenPage(serviceSlug(title)); } })
        : undefined,
    reviews: reviews ?? reviewsFromItems(site.sections.find((x) => x.type === "testimonials")),
    center: t.align === "center",
    pad: compact
      ? "px-6 py-14"
      : { airy: "px-8 py-24 @3xl:px-16 @3xl:py-40", balanced: "px-6 py-20 @3xl:px-14 @3xl:py-32", compact: "px-6 py-16 @3xl:px-12 @3xl:py-24" }[t.density],
  };
  const vars = siteThemeVars(t);
  const sections = shown.sections.filter((s) => ctx.editing || !isEmptyPublic(s, ctx));
  // Menu links on another page lead back to the front page's sections.
  const home = service || custom ? (basePath ?? (onOpenPage ? "" : undefined)) : undefined;
  // Arms the scroll reveal: what is already in view is shown at once, the rest as it arrives.
  const root = useRef<HTMLDivElement>(null);
  const animate = !ctx.editing && !ctx.compact;
  useEffect(() => {
    const el = root.current;
    if (!el || !animate || typeof IntersectionObserver === "undefined") return;
    const items = [...el.querySelectorAll<HTMLElement>(".reveal")];
    for (const it of items) if (it.getBoundingClientRect().top < window.innerHeight) it.classList.add("in");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const it of items) if (!it.classList.contains("in")) io.observe(it);
    el.classList.add("motion");
    return () => io.disconnect();
  }, [animate, sections.length]);
  // Menu items that have a section to jump to (Blog has none yet).
  // The customer's own pages link to their page instead.
  const pageLink = (slug: string): NonNullable<NavItem["link"]> =>
    basePath ? { href: `${basePath}/${slug}` } : onOpenPage ? { onClick: (e) => { e.preventDefault(); e.stopPropagation(); onOpenPage(slug); } } : { href: undefined };
  const nav: NavItem[] = site.pages.flatMap((p): NavItem[] => {
    if (!p.enabled) return [];
    if (p.pageId) {
      const cp = site.customPages?.find((x) => x.id === p.pageId);
      return cp ? [{ id: p.id, title: cp.title, target: "", link: pageLink(cp.slug), active: cp.id === custom?.id }] : [];
    }
    const type = PAGE_SECTION[p.title];
    return type && site.sections.some((s) => s.type === type && (ctx.editing || !isEmptyPublic(s, ctx))) ? [{ id: p.id, title: p.title, target: `s-${type}` }] : [];
  });

  // Each service has its own page; the menu's "Ydelser" opens a list of them.
  const menuServices = (site.sections.find((x) => x.type === "services")?.items ?? [])
    .filter((it) => it.title.trim())
    .map((it) => ({ title: it.title, link: ctx.serviceLink?.(it.title) ?? { href: undefined } }));

  return (
    <div ref={root} style={vars} lang="da" className="site-root @container min-h-full">
      {/* React hoists this into <head>; each site only loads its own font pair. Its own
          Suspense boundary: while a new font loads only this link waits, instead of the
          whole page (which made the wizard remount and lose its proposals). */}
      <Suspense fallback={null}>
        <link rel="stylesheet" href={googleFontsHref(t.font)} precedence="default" />
      </Suspense>
      <SiteHeader site={site} nav={nav} links={actions(ctx)} home={home} onHome={(service || custom) && onOpenPage ? () => onOpenPage(null) : undefined} services={menuServices} current={service?.title} />
      {custom && (
        <nav aria-label="Brødkrumme" className="px-6 pt-6 text-[14px] @3xl:px-14">
          <a href={basePath} onClick={onOpenPage ? (e) => { e.preventDefault(); onOpenPage(null); } : undefined} className="opacity-60 hover:opacity-100">Forside</a>
          <span className="mx-2 opacity-40">/</span>
          <span className="font-semibold" style={{ color: "var(--s-primary)" }}>{custom.title}</span>
        </nav>
      )}
      {service && (
        <nav aria-label="Brødkrumme" className="px-6 pt-6 text-[14px] @3xl:px-14">
          <a href={basePath} onClick={onOpenPage ? (e) => { e.preventDefault(); onOpenPage(null); } : undefined} className="opacity-60 hover:opacity-100">Forside</a>
          <span className="mx-2 opacity-40">/</span>
          <a href={basePath ? `${basePath}#s-services` : undefined} onClick={onOpenPage ? (e) => { e.preventDefault(); onOpenPage(null); } : undefined} className="opacity-60 hover:opacity-100">Ydelser</a>
          <span className="mx-2 opacity-40">/</span>
          <span className="font-semibold" style={{ color: "var(--s-primary)" }}>{service.title}</span>
        </nav>
      )}
      {sections.map((s, i) => (
        <div
          key={s.id}
          data-sid={s.id}
          onClick={onSelect ? () => onSelect(s.id) : undefined}
          className={
            onSelect
              ? `relative cursor-pointer outline-offset-[-3px] transition ${selectedId === s.id ? "outline outline-2 outline-[var(--s-primary)]" : "hover:outline hover:outline-1 hover:outline-[var(--s-primary)]/50"}`
              : ""
          }
        >
          <div id={anchorId(sections, i)} className="scroll-mt-16">
            <SectionView s={s} ctx={ctx} index={i} />
          </div>
          {s.type === "hero" && <FactsStrip ctx={ctx} />}
          {onSelect && selectedId === s.id && sectionTools && (
            // Counter-scaled, so the tools keep their size when the editor shrinks the page.
            <div className="absolute right-3 top-3 z-30 origin-top-right" style={{ transform: "scale(calc(1 / var(--canvas-scale, 1)))" }} onClick={(e) => e.stopPropagation()}>
              {sectionTools(s, i)}
            </div>
          )}
        </div>
      ))}
      <footer className="px-6 py-10 text-[13px] @3xl:px-12" style={{ borderTop: "1px solid color-mix(in srgb, var(--s-fg) 10%, transparent)" }}>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <BrandMark site={site} className="text-lg" height="h-8" />
          <span className="opacity-60">{[site.business.location, site.business.phone, site.business.email].filter(Boolean).join(" · ")}</span>
        </div>
        <PhotoCredits site={site} editing={ctx.editing} />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="opacity-50">© {new Date().getFullYear()} {site.business.name}</p>
          {footerExtra}
        </div>
      </footer>
      <MobileActions ctx={ctx} />
      {/* Only on the published site: fixed buttons would float oddly inside previews and the editor. */}
      {ctx.onContact && !ctx.editing && <CornerActions ctx={ctx} />}
    </div>
  );
}

function Stars({ rating, size = "h-4 w-4" }: { rating: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} ud af 5 stjerner`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={size} fill={n <= Math.round(rating) ? "currentColor" : "none"} strokeWidth={1.5} />
      ))}
    </span>
  );
}

const reviewDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" }) : "");

function ReviewMeta({ r }: { r: Review }) {
  return (
    <figcaption className="mt-4 text-[13px]">
      <span className="font-semibold">{r.author}</span>
      {(r.date || r.source === "google") && <span className="opacity-60"> · {[reviewDate(r.date), r.source === "google" ? "via Google" : ""].filter(Boolean).join(" · ")}</span>}
    </figcaption>
  );
}

function ReviewCard({ r, t, className = "" }: { r: Review; t: Design; className?: string }) {
  return (
    <figure className={`flex flex-col rounded-[var(--s-radius)] p-7 ${className}`} style={cardStyle(t)}>
      <span style={{ color: "var(--s-primary)" }}><Stars rating={r.rating} /></span>
      <blockquote className="mt-3 flex-1 text-lg leading-snug">“{r.text}”</blockquote>
      <ReviewMeta r={r} />
    </figure>
  );
}

// Three looks for the same reviews; the layout is a design gene (theme.reviewsLayout).
function Testimonials({ s, ctx }: { s: Section; ctx: Ctx }) {
  const { pad, t } = ctx;
  const reveal = ctx.editing || ctx.compact ? "" : "reveal";
  const items = ctx.reviews;
  const layout = t.reviewsLayout ?? "featured";
  if (!items.length)
    return (
      <section className={pad}>
        <Heading ctx={ctx} s={s} eyebrow="Anmeldelser" />
        <div className="mt-8">
          <Placeholder icon={<MessageSquareQuote className="h-5 w-5 shrink-0" />}>
            Tilføj rigtige anmeldelser fra jeres kunder. Sektionen vises ikke på den udgivne side, før der er mindst én.
          </Placeholder>
        </div>
      </section>
    );
  const avg = items.reduce((a, r) => a + r.rating, 0) / items.length;
  const summary = (
    <p className="mt-3 flex items-center gap-2 text-sm opacity-80" style={ctx.center ? { justifyContent: "center" } : {}}>
      <Stars rating={avg} /> <span>{avg.toLocaleString("da-DK", { maximumFractionDigits: 1 })} ud af 5 · {items.length} {items.length === 1 ? "anmeldelse" : "anmeldelser"}</span>
    </p>
  );
  if (layout === "grid")
    return (
      <section className={pad}>
        <Heading ctx={ctx} s={s} eyebrow="Anmeldelser" />
        {summary}
        <div className="mt-10 grid gap-5 @2xl:grid-cols-2 @4xl:grid-cols-3">
          {items.map((r) => <ReviewCard key={r.id} r={r} t={t} />)}
        </div>
      </section>
    );
  if (layout === "carousel") return <ReviewCarousel s={s} ctx={ctx} summary={summary} />;
  const [first, ...rest] = items;
  // The strongest quote gets the whole width, the rest follow as cards.
  return (
    <section>
      <div className={`${pad} text-center`} style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>
        <Eyebrow light>{s.heading}</Eyebrow>
        <Stars rating={first!.rating} size="h-5 w-5" />
        <blockquote className={`s-head mx-auto mt-6 max-w-4xl text-3xl leading-[1.15] @3xl:text-5xl ${reveal}`}>“{first!.text}”</blockquote>
        <p className="mt-8 text-[12px] uppercase tracking-[0.22em] opacity-80">{first!.author}{first!.source === "google" ? " · via Google" : ""}</p>
      </div>
      {rest.length > 0 && (
        <div className={`${pad} grid gap-5 @2xl:grid-cols-2 @4xl:grid-cols-3`}>
          {rest.map((r) => <ReviewCard key={r.id} r={r} t={t} />)}
        </div>
      )}
    </section>
  );
}

function ReviewCarousel({ s, ctx, summary }: { s: Section; ctx: Ctx; summary: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const step = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };
  const btn = "grid h-10 w-10 place-items-center rounded-full border transition hover:opacity-80";
  return (
    <section className={ctx.pad}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Heading ctx={ctx} s={s} eyebrow="Anmeldelser" />
          {summary}
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label="Forrige anmeldelse" className={btn} style={{ borderColor: "color-mix(in srgb, var(--s-fg) 20%, transparent)" }} onClick={(e) => { e.stopPropagation(); step(-1); }}><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" aria-label="Næste anmeldelse" className={btn} style={{ borderColor: "color-mix(in srgb, var(--s-fg) 20%, transparent)" }} onClick={(e) => { e.stopPropagation(); step(1); }}><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div ref={track} className="mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {ctx.reviews.map((r) => <ReviewCard key={r.id} r={r} t={ctx.t} className="w-[85%] shrink-0 snap-start @2xl:w-[46%] @4xl:w-[31%]" />)}
      </div>
    </section>
  );
}

// Where the site's buttons lead. In the editor they stay inert, so a click selects the
// section instead of leaving the editor.
function actions(ctx: Ctx) {
  if (ctx.editing) return { main: undefined, phone: undefined };
  const b = ctx.site.business;
  const booking = b.onlineBooking ? (ctx.bookingHref ?? `/book/${ctx.site.seo.slug}`) : safeUrl(b.bookingUrl);
  const hasContact = ctx.site.sections.some((s) => s.type === "contact");
  const phone = b.phone ? `tel:${b.phone.replace(/[^\d+]/g, "")}` : undefined;
  return { main: booking ?? (hasContact ? "#s-contact" : phone), phone };
}

// "Fotos: Anna Berg og Mikkel Holm på Unsplash", with links as Unsplash requires.
function PhotoCredits({ site, editing }: { site: Site; editing: boolean }) {
  const used = imagesInUse(site);
  const credits = Object.entries(site.credits ?? {}).filter(([url]) => used.has(url)).map(([, c]) => c);
  const unique = credits.filter((c, i) => credits.findIndex((x) => x.url === c.url) === i);
  if (!unique.length) return null;
  const link = (href: string, text: string) => {
    const safe = safeUrl(href);
    return editing || !safe ? <span>{text}</span> : <a href={safe} target="_blank" rel="noopener" className="underline">{text}</a>;
  };
  return (
    <p className="mt-4 text-[12px] opacity-50">
      Fotos:{" "}
      {unique.map((c, i) => (
        <Fragment key={c.url}>{i > 0 && (i === unique.length - 1 ? " og " : ", ")}{link(c.url, c.name)}</Fragment>
      ))}{" "}
      på {link("https://unsplash.com/?utm_source=nemweb&utm_medium=referral", "Unsplash")}
    </p>
  );
}

// The business's own logo when it has one, otherwise its name in the site's heading font.
function BrandMark({ site, className, height }: { site: Site; className: string; height: string }) {
  const logo = site.business.logo;
  return logo ? <img src={logo} alt={site.business.name} className={`${height} w-auto max-w-[200px] object-contain`} /> : <span className={`s-head ${className}`}>{site.business.name}</span>;
}

const PAGE_SECTION: Record<string, Section["type"]> = {
  "Om os": "about",
  Ydelser: "services",
  Galleri: "gallery",
  Udtalelser: "testimonials",
  Spørgsmål: "faq",
  Priser: "pricing",
  Kontakt: "contact",
};

// The site's colours, shapes and fonts as CSS variables, for pages outside the renderer (booking).
export function siteThemeVars(t: Site["theme"]): CSSProperties {
  const font = FONTS[t.font];
  return {
    "--s-primary": t.primary,
    "--s-on-primary": readableOn(t.primary),
    "--s-bg": t.background,
    "--s-fg": t.foreground,
    "--s-surface": t.surface,
    "--s-on-surface": readableOn(t.surface, "#141414", "#f5f5f5"),
    "--s-accent2": t.accent2,
    "--s-on-accent2": readableOn(t.accent2),
    "--s-radius": `${t.radius}px`,
    "--s-btn-radius": t.radius <= 2 ? "0px" : "999px",
    "--s-head": `"${font.head}", ${font.serif ? "Georgia, serif" : "system-ui, sans-serif"}`,
    "--s-head-weight": font.headWeight,
    "--s-head-case": t.headCase === "upper" ? "uppercase" : "none",
    "--s-head-track": t.headCase === "upper" ? "0.005em" : font.serif ? "-0.01em" : "-0.035em",
    fontFamily: `"${font.body}", system-ui, sans-serif`,
    background: t.background,
    color: t.foreground,
    // Danish compounds are long ("Ansigtsbehandling"); hyphenate rather than overflow a card.
    hyphens: "auto",
    overflowWrap: "break-word",
  } as CSSProperties;
}

// A menu item: a section of the front page (target), or a page of its own (link).
type NavItem = { id: string; title: string; target: string; link?: { href?: string | undefined; onClick?: ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined }; active?: boolean };

// Scrolls inside whatever scrolls the site (the page, or the editor's preview pane).
function jump(e: MouseEvent<HTMLAnchorElement>, target: string) {
  e.preventDefault();
  e.stopPropagation();
  e.currentTarget.closest(".site-root")?.querySelector(`#${target}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

type MenuService = { title: string; link: { href?: string | undefined; onClick?: ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined } };

// "Ydelser" in the menu: hover or tap opens the list of services, each to its own page.
function ServicesMenu({ item, services, all, active, line }: { item: NavItem; services: MenuService[]; all: { href?: string | undefined; onClick?: ((e: MouseEvent<HTMLAnchorElement>) => void) | undefined }; active: boolean; line: string }) {
  const [open, setOpen] = useState(false);
  const row = "block rounded-[min(var(--s-radius),10px)] px-3 py-2.5 text-[14px] font-medium normal-case tracking-normal transition hover:bg-[color-mix(in_srgb,var(--s-fg)_6%,transparent)]";
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} className={`flex items-center gap-1 uppercase transition hover:opacity-100 ${active ? "opacity-100" : "opacity-75"}`} style={active ? { boxShadow: "inset 0 -2px 0 var(--s-primary)", paddingBottom: 4 } : undefined}>
        {item.title} <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 pt-3" onClickCapture={() => setOpen(false)}>
          <div className="min-w-60 border p-2 shadow-xl" style={{ background: "var(--s-bg)", color: "var(--s-fg)", borderColor: line, borderRadius: "min(var(--s-radius), 16px)" }}>
            {services.map((sv) => <a key={sv.title} {...sv.link} className={row}>{sv.title}</a>)}
            <div className="my-1 border-t" style={{ borderColor: line }} />
            <a {...all} className={`${row} font-semibold`}>Alle {item.title.toLowerCase()}</a>
          </div>
        </div>
      )}
    </div>
  );
}

function SiteHeader({ site, nav, links, home, onHome, services = [], current }: { site: Site; nav: NavItem[]; links: ReturnType<typeof actions>; home?: string | undefined; onHome?: (() => void) | undefined; services?: MenuService[]; current?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const line = "color-mix(in srgb, var(--s-fg) 8%, transparent)";
  const layout = site.theme.navLayout ?? "bar";
  const b = site.business;
  const linkCls = "opacity-75 transition hover:opacity-100";
  // On the front page a menu item scrolls to its section; on a service page it goes back to it.
  const go = (target: string) =>
    home === undefined
      ? { href: `#${target}`, onClick: (e: MouseEvent<HTMLAnchorElement>) => jump(e, target) }
      : { href: home ? `${home}#${target}` : undefined, onClick: onHome ? (e: MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); onHome(); } : undefined };
  const links_ = (items: NavItem[], cls = "") =>
    items.map((p) =>
      p.target === "s-services" && services.length ? (
        <ServicesMenu key={p.id} item={p} services={services} all={go(p.target)} active={!!current} line={line} />
      ) : (
        <a key={p.id} {...(p.link ?? go(p.target))} aria-current={p.active ? "page" : undefined} className={`${linkCls} ${cls}`} style={p.active ? { opacity: 1, boxShadow: "inset 0 -2px 0 var(--s-primary)", paddingBottom: 4 } : undefined}>{p.title}</a>
      ),
    );
  const call = <span className="hidden @md:inline-flex"><Btn small href={b.phone ? links.phone : links.main}>{b.phone ? <><Phone className="h-3.5 w-3.5" />{b.phone}</> : "Kontakt"}</Btn></span>;
  const burger = nav.length > 0 && (
    <button type="button" className="grid h-10 w-10 place-items-center rounded-full @2xl:hidden" style={{ border: `1px solid ${line}` }} aria-label={open ? "Luk menu" : "Åbn menu"} aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
      {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
    </button>
  );
  const drawer = open && (
    <nav className="border-t px-6 pb-5 pt-2 @2xl:hidden" style={{ borderColor: line }}>
      {nav.map((p) => (
        <div key={p.id} className="border-b" style={{ borderColor: line }}>
          <a {...(p.link ?? go(p.target))} onClickCapture={() => setOpen(false)} className="s-head block py-3.5 text-xl" style={p.active ? { color: "var(--s-primary)" } : undefined}>{p.title}</a>
          {/* On phones the services are listed under "Ydelser", each to its own page. */}
          {p.target === "s-services" && services.length > 0 && (
            <div className="-mt-1 space-y-0.5 pb-3 pl-4">
              {services.map((sv) => (
                <a key={sv.title} {...sv.link} onClickCapture={() => setOpen(false)} className="flex items-center gap-2 py-1.5 text-[15px]" style={{ color: current === sv.title ? "var(--s-primary)" : undefined, fontWeight: current === sv.title ? 600 : undefined }}>
                  <ChevronRight className="h-4 w-4 opacity-50" />{sv.title}
                </a>
              ))}
            </div>
          )}
        </div>
      ))}
      {b.phone && (
        <a href={links.phone ?? "#"} className="mt-5 inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)", borderRadius: "var(--s-btn-radius)" }}>
          <Phone className="h-4 w-4" /> Ring {b.phone}
        </a>
      )}
    </nav>
  );
  // Opacity sits on each link, not the menu, so the services list opens at full strength.
  const navCls = "hidden items-center gap-7 text-[13px] uppercase tracking-[0.12em] @2xl:flex";
  const glass = { background: "color-mix(in srgb, var(--s-bg) 88%, transparent)" };

  if (layout === "floating")
    // A rounded bar that floats over the page, with room around it.
    return (
      <header className="sticky top-0 z-20 px-3 pt-3 @3xl:px-8 @3xl:pt-4">
        <div className="border shadow-lg backdrop-blur-xl" style={{ ...glass, borderColor: line, borderRadius: site.theme.radius >= 18 ? "28px" : "calc(var(--s-radius) + 6px)" }}>
          <div className="flex items-center justify-between gap-4 py-2.5 pl-5 pr-2.5">
            <BrandMark site={site} className="text-[1.1rem]" height="h-8" />
            <nav className={navCls}>{links_(nav)}</nav>
            <div className="flex items-center gap-2">{call}{burger}</div>
          </div>
          {drawer}
        </div>
      </header>
    );

  if (layout === "centered") {
    // Logo in the middle, the links split around it.
    const half = Math.ceil(nav.length / 2);
    return (
      <header className="sticky top-0 z-20 border-b backdrop-blur-xl" style={{ ...glass, borderColor: line }}>
        <div className="flex items-center justify-between gap-4 px-6 py-4 @2xl:grid @2xl:grid-cols-[1fr_auto_1fr] @3xl:px-12">
          <nav className={navCls}>{links_(nav.slice(0, half))}</nav>
          <BrandMark site={site} className="text-[1.3rem] @2xl:justify-self-center" height="h-10" />
          <div className="flex items-center justify-end gap-7">
            <nav className={navCls}>{links_(nav.slice(half))}</nav>
            {call}
            {burger}
          </div>
        </div>
        {drawer}
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-20 border-b backdrop-blur-xl" style={{ ...glass, borderColor: line }}>
      {layout === "topbar" && (b.phone || b.email || b.location) && (
        // Phone, e-mail and town above the menu: what a visitor in a hurry looks for.
        <div className="hidden items-center justify-between gap-6 px-6 py-2 text-[13px] @2xl:flex @3xl:px-12" style={{ background: "var(--s-fg)", color: "var(--s-bg)" }}>
          <div className="flex items-center gap-6">
            {b.phone && <span className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 opacity-70" />{b.phone}</span>}
            {b.email && <span className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 opacity-70" />{b.email}</span>}
          </div>
          {b.location && <span className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 opacity-70" />{b.location}</span>}
        </div>
      )}
      <div className="flex items-center justify-between gap-4 px-6 py-3.5 @3xl:px-12">
        <BrandMark site={site} className="text-[1.15rem]" height="h-9" />
        <nav className={navCls}>{links_(nav)}</nav>
        <div className="flex items-center gap-2">{call}{burger}</div>
      </div>
      {drawer}
    </header>
  );
}

// On the live site, on larger screens: call and write, always within reach in the corner.
function CornerActions({ ctx }: { ctx: Ctx }) {
  const phone = ctx.site.business.phone;
  const hasContact = ctx.site.sections.some((x) => x.type === "contact");
  if (!phone && !hasContact) return null;
  const btn = "grid h-14 w-14 place-items-center rounded-full shadow-xl transition hover:-translate-y-0.5";
  return (
    <div className="fixed bottom-6 right-6 z-30 hidden flex-col gap-3 @2xl:flex">
      {phone && <a href={actions(ctx).phone} aria-label={`Ring ${phone}`} title={`Ring ${phone}`} className={btn} style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><Phone className="h-5 w-5" /></a>}
      {hasContact && <a href="#s-contact" onClick={(e) => jump(e, "s-contact")} aria-label="Skriv til os" title="Skriv til os" className={btn} style={{ background: "var(--s-bg)", color: "var(--s-primary)", border: "1.5px solid var(--s-primary)" }}><MessageCircle className="h-5 w-5" /></a>}
    </div>
  );
}

// On phones the two things a visitor wants are always one tap away.
function MobileActions({ ctx }: { ctx: Ctx }) {
  const phone = ctx.site.business.phone;
  const label = ctx.site.sections.find((x) => x.type === "hero")?.ctaLabel || "Kontakt os";
  // Half a phone's width: the long "Få et uforpligtende tilbud" becomes "Få et tilbud".
  const main = label.length <= 14 ? label : /tilbud/i.test(label) ? "Få et tilbud" : /book/i.test(label) ? "Book tid" : "Kontakt os";
  return (
    <div className="sticky bottom-0 z-20 flex gap-2 border-t p-3 backdrop-blur-xl @2xl:hidden" style={{ background: "color-mix(in srgb, var(--s-bg) 92%, transparent)", borderColor: "color-mix(in srgb, var(--s-fg) 10%, transparent)" }}>
      {phone && (
        <a href={ctx.editing ? undefined : actions(ctx).phone} className="flex flex-1 items-center justify-center gap-2 py-3 text-[15px] font-semibold" style={{ border: "1px solid color-mix(in srgb, currentColor 30%, transparent)", borderRadius: "var(--s-btn-radius)" }}>
          <Phone className="h-4 w-4" /> Ring
        </a>
      )}
      <a href={ctx.editing ? undefined : actions(ctx).main} className="flex flex-1 items-center justify-center py-3 text-[15px] font-semibold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)", borderRadius: "var(--s-btn-radius)" }}>
        {main}
      </a>
    </div>
  );
}

// Where a coloured section meets the one above: a wave or a soft curve in the section's own colour.
const EDGE_PATHS = { wave: "M0,46 C240,86 480,6 720,38 C960,70 1200,22 1440,42 L1440,80 L0,80 Z", curve: "M0,80 Q720,-6 1440,80 Z" } as const;
function Edge({ ctx, color }: { ctx: Ctx; color: string }) {
  const d = ctx.t.divider ?? "none";
  if (d === "none") return null;
  return (
    <svg className="pointer-events-none absolute inset-x-0 top-0 h-[clamp(20px,4cqi,56px)] w-full -translate-y-[calc(100%-1px)]" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
      <path d={EDGE_PATHS[d]} fill={color} />
    </svg>
  );
}

// Galleries made before multi-photo upload kept a single photo in `image`.
function galleryImages(s: Section): string[] {
  return s.images?.length ? s.images : s.image ? [s.image] : [];
}

// Sections that would only show placeholders are left out of the public site.
function isEmptyPublic(s: Section, ctx: Ctx) {
  return (s.type === "testimonials" && !ctx.reviews.length) || (s.type === "gallery" && !galleryImages(s).length);
}

function Btn({ children, small, variant = "solid", href }: { children: ReactNode; small?: boolean; variant?: "solid" | "inverse" | "outline" | "outline-light"; href?: string | undefined }) {
  const style: CSSProperties = {
    solid: { background: "var(--s-primary)", color: "var(--s-on-primary)" },
    inverse: { background: "var(--s-on-primary)", color: "var(--s-primary)" },
    outline: { border: "1px solid color-mix(in srgb, currentColor 35%, transparent)" },
    "outline-light": { border: "1px solid rgb(255 255 255 / .6)", color: "#fff" },
  }[variant];
  const cls = `group inline-flex items-center gap-2 rounded-[var(--s-btn-radius)] font-semibold ${small ? "px-4 py-2 text-[13px]" : "px-6 py-3 text-[15px]"}`;
  if (href) {
    const external = /^https?:/.test(href);
    return (
      <a href={href} className={`${cls} transition hover:brightness-110`} style={style} {...(external ? { target: "_blank", rel: "noopener" } : {})}>
        {children}
      </a>
    );
  }
  return (
    <span className={cls} style={style}>
      {children}
    </span>
  );
}

// Small tracked capitals in the accent color, as on menus and magazine pages.
function Eyebrow({ children, rule, light }: { children: ReactNode; rule?: boolean; light?: boolean }) {
  return (
    <div className="mb-4 text-[11px] font-semibold uppercase tracking-[0.22em]" style={{ color: light ? "rgb(255 255 255 / .85)" : "var(--s-primary)" }}>
      {children}
      {rule && <span className="mx-auto mt-4 block h-px w-10" style={{ background: "currentColor", opacity: 0.5 }} />}
    </div>
  );
}

// The customer's own photo when there is one, otherwise graphics generated in the site's style.
// Small cards floating on the hero photo: what they do and where, with a way into the page.
function HeroBadges({ ctx }: { ctx: Ctx }) {
  const b = ctx.site.business;
  const first = ctx.site.sections.find((x) => x.type === "services")?.items?.[0];
  const trade = b.trade || first?.title;
  const glass: CSSProperties = { background: "color-mix(in srgb, var(--s-bg) 92%, transparent)", color: "var(--s-fg)", boxShadow: "0 18px 40px -16px rgb(0 0 0 / .35)" };
  return (
    <>
      {b.location && trade && (
        <span className="absolute right-4 top-4 hidden items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold backdrop-blur @2xl:inline-flex" style={glass}>
          <MapPin className="h-4 w-4" style={{ color: "var(--s-primary)" }} /> {trade} i {b.location}
        </span>
      )}
      {first && (
        <a href={ctx.editing ? undefined : "#s-services"} onClick={(e) => !ctx.editing && jump(e, "s-services")} className="absolute -bottom-5 left-4 flex max-w-[80%] items-center gap-3 rounded-[min(var(--s-radius),22px)] py-3 pl-3 pr-5 backdrop-blur transition hover:-translate-y-0.5 @3xl:-left-6" style={glass}>
          <ServiceIcon ctx={ctx} title={first.title} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{first.title}</span>
            <span className="flex items-center gap-1 text-[13px] opacity-70">Se ydelser <ArrowRight className="h-3.5 w-3.5" /></span>
          </span>
        </a>
      )}
    </>
  );
}

// A heading or text that can be edited right on the page in the editor: Enter (in a heading)
// or clicking elsewhere saves, Escape cancels. Elsewhere it is plain text.
function Ed({ ctx, s, field }: { ctx: Ctx; s: Section; field: "heading" | "body" }) {
  const value = s[field];
  if (!ctx.editText) return <>{value}</>;
  const save = ctx.editText;
  return (
    <span
      key={value}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-label={field === "heading" ? "Overskrift" : "Tekst"}
      title="Klik for at rette"
      className="cursor-text rounded-[4px] outline-none transition hover:bg-[color-mix(in_srgb,var(--s-primary)_12%,transparent)] focus:bg-[color-mix(in_srgb,var(--s-primary)_12%,transparent)] focus:ring-2 focus:ring-[var(--s-primary)]"
      onKeyDown={(e) => {
        if (e.key === "Enter" && field === "heading") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          e.currentTarget.textContent = value;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? "").replace(/\s+/g, " ").trim();
        if (next !== value && (next || field === "body")) save(s.id, { [field]: next });
        else e.currentTarget.textContent = value;
      }}
    >
      {value}
    </span>
  );
}

// Scroll reveal for the i-th card in a row: each one a little after the one before.
const rise = (ctx: Ctx, i = 0) => (ctx.editing || ctx.compact ? {} : { className: "reveal", style: { "--d": `${Math.min(i, 5) * 90}ms` } as CSSProperties });

// A photo; only when the site has none at all, generated art in its own style.
function Visual({ ctx, s, slot, w = 800, h = 600, className = "", style, image = s.image }: { ctx: Ctx; s: Section; slot: number; w?: number; h?: number; className?: string; style?: CSSProperties | undefined; image?: string | undefined }) {
  const src = image || artDataUri(ctx.t.art, ctx.t, `${ctx.t.seed}|${s.type}|${slot}`, w, h);
  // The customer's own description of the picture (Google module), else the section's heading.
  return <img src={src} alt={image ? ctx.site.imageAlts?.[image] || s.heading : ""} loading="lazy" className={`w-full object-cover ${className}`} style={{ aspectRatio: `${w}/${h}`, borderRadius: "var(--s-radius)", ...style }} />;
}

// The service's icon in the design's own shape: round sites get circles, sharp ones squares.
function ServiceIcon({ ctx, title, inverse, className = "" }: { ctx: Ctx; title: string; inverse?: boolean; className?: string }) {
  const Icon = iconFor(title, ctx.site.business.industry);
  const solid = ctx.t.elevation === "brutal" || ctx.t.radius <= 2;
  const style: CSSProperties = inverse
    ? { background: "color-mix(in srgb, currentColor 16%, transparent)" }
    : solid
      ? { background: "var(--s-primary)", color: "var(--s-on-primary)" }
      : { background: "color-mix(in srgb, var(--s-primary) 14%, transparent)", color: "var(--s-primary)" };
  return (
    <span className={`grid h-12 w-12 shrink-0 place-items-center ${className}`} style={{ ...style, borderRadius: ctx.t.radius >= 18 ? "999px" : "min(var(--s-radius), 14px)" }} aria-hidden="true">
      <Icon className="h-6 w-6" strokeWidth={1.6} />
    </span>
  );
}

function Heading({ ctx, s, eyebrow }: { ctx: Ctx; s: Section; eyebrow?: string }) {
  return (
    <div className={`${ctx.center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"} ${ctx.editing || ctx.compact ? "" : "reveal"}`}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2 className="s-head text-4xl leading-[1.05] @3xl:text-6xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
      {s.body && <p className={`mt-5 text-lg opacity-70 @3xl:text-xl ${ctx.center ? "mx-auto max-w-2xl" : "max-w-2xl"}`}><Ed ctx={ctx} s={s} field="body" /></p>}
    </div>
  );
}

function Placeholder({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-[var(--s-radius)] border-2 border-dashed border-current/25 p-6 text-sm opacity-75">
      {icon}
      <span>{children}</span>
    </div>
  );
}

// Plain facts the customer gave us, set like a stats band. Never invented numbers.
function FactsStrip({ ctx }: { ctx: Ctx }) {
  const b = ctx.site.business;
  const services = ctx.site.sections.find((s) => s.type === "services")?.items ?? [];
  const facts = [
    b.location && { v: b.location, l: "Her finder du os" },
    services[0] && { v: services[0].title, l: "Speciale" },
    b.phone && { v: b.phone, l: "Ring direkte" },
  ].filter(Boolean) as { v: string; l: string }[];
  if (facts.length < 2 || ctx.t.heroLayout === "giant") return null;
  return (
    <div className="grid border-y @2xl:grid-cols-3" style={{ background: "var(--s-surface)", color: "var(--s-on-surface)", borderColor: "color-mix(in srgb, var(--s-fg) 8%, transparent)" }}>
      {facts.map((f, i) => (
        <div key={f.l} className={`px-6 py-7 text-center ${i ? "border-t @2xl:border-l @2xl:border-t-0" : ""}`} style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>
          <div className="s-head text-2xl">{f.v}</div>
          <div className="mt-1.5 text-[11px] uppercase tracking-[0.2em] opacity-60">{f.l}</div>
        </div>
      ))}
    </div>
  );
}

function SectionView({ s, ctx, index }: { s: Section; ctx: Ctx; index: number }) {
  const { pad, t } = ctx;
  const reveal = ctx.editing || ctx.compact ? "" : "reveal";
  switch (s.type) {
    case "hero":
      return <Hero s={s} ctx={ctx} />;
    case "services":
      return <Services s={s} ctx={ctx} />;
    case "about":
      return (
        <section className={`${pad} grid items-center gap-12 @3xl:grid-cols-[1fr_1.1fr] @3xl:gap-20`}>
          <Visual ctx={ctx} s={s} slot={1} image={s.image} w={700} h={760} className={reveal} />
          <div className={reveal}>
            <Eyebrow>Om os</Eyebrow>
            <h2 className="s-head text-4xl leading-[1.05] @3xl:text-6xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
            <p className="mt-6 text-lg leading-relaxed opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
          </div>
        </section>
      );
    case "gallery":
      return (
        <section className={pad}>
          <Heading ctx={ctx} s={s} eyebrow="Galleri" />
          <div className="mt-12 columns-2 gap-3 @3xl:columns-4">
            {galleryImages(s).length
              ? galleryImages(s).map((src, i) => (
                  <img key={i} src={src} alt={ctx.site.imageAlts?.[src] || `${s.heading} ${i + 1}`} loading="lazy" className={`mb-3 w-full break-inside-avoid object-cover transition duration-500 hover:scale-[1.02] ${rise(ctx, i % 4).className ?? ""}`} style={{ borderRadius: "var(--s-radius)", ...rise(ctx, i % 4).style }} />
                ))
              : null}
          </div>
          {!galleryImages(s).length && <Placeholder icon={<ImageIcon className="h-5 w-5" />}>Tilføj billeder af jeres arbejde. Galleriet vises først på siden, når der er billeder i det.</Placeholder>}
        </section>
      );
    case "testimonials":
      return <Testimonials s={s} ctx={ctx} />;
    case "why":
      return <Why s={s} ctx={ctx} />;
    case "help":
      return <Help s={s} ctx={ctx} />;
    case "faq":
      return <Faq s={s} ctx={ctx} />;
    case "pricing":
      return (
        <section className={pad}>
          <Heading ctx={ctx} s={s} eyebrow="Priser" />
          <div className="mt-12 grid gap-5 @2xl:grid-cols-3">
            {s.items?.map((it, i) => (
              <div key={i} className="rounded-[var(--s-radius)] p-8" style={cardStyle(t)}>
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.18em] opacity-70">{it.title}</h3>
                {it.text ? (
                  <p className="s-head mt-4 text-4xl">{it.text}</p>
                ) : ctx.editing ? (
                  <p className="mt-4 rounded border border-dashed border-current/30 px-2 py-1 text-sm opacity-70">Angiv pris</p>
                ) : (
                  <p className="s-head mt-4 text-2xl opacity-80">Pris efter aftale</p>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    case "cta":
      // Alternates between a full-width band and a contained panel, so pages don't end alike.
      return index % 2 ? (
        <section className={pad}>
          <div className="rounded-[var(--s-radius)] p-10 @3xl:p-16" style={{ background: "var(--s-accent2)", color: "var(--s-on-accent2)" }}>
            <h2 className="s-head max-w-2xl text-4xl leading-[1.05] @3xl:text-5xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
            <p className="mt-4 max-w-lg opacity-85"><Ed ctx={ctx} s={s} field="body" /></p>
            {s.ctaLabel && <div className="mt-8"><Btn href={actions(ctx).main}>{s.ctaLabel}</Btn></div>}
          </div>
        </section>
      ) : (
        <section className={`relative ${pad} text-center`} style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>
          <Edge ctx={ctx} color="var(--s-primary)" />
          <h2 className={`s-head mx-auto max-w-3xl text-4xl leading-[1.05] @3xl:text-6xl ${reveal}`}><Ed ctx={ctx} s={s} field="heading" /></h2>
          <p className="mx-auto mt-5 max-w-lg text-lg opacity-85"><Ed ctx={ctx} s={s} field="body" /></p>
          {s.ctaLabel && <div className="mt-9"><Btn variant="inverse" href={actions(ctx).main}>{s.ctaLabel}</Btn></div>}
        </section>
      );
    case "contact":
      return (
        <section className={`${pad} grid gap-12 @3xl:grid-cols-2 @3xl:gap-20`}>
          <div>
            <Eyebrow>Kontakt</Eyebrow>
            <h2 className="s-head text-4xl leading-[1.05] @3xl:text-6xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
            <p className="mt-4 opacity-70"><Ed ctx={ctx} s={s} field="body" /></p>
            <ul className="mt-8 space-y-4 text-lg">
              {ctx.site.business.phone && <li className="flex items-center gap-3"><Phone className="h-4 w-4 opacity-60" />{ctx.editing ? ctx.site.business.phone : <a href={actions(ctx).phone} className="hover:underline">{ctx.site.business.phone}</a>}</li>}
              {ctx.site.business.email && <li className="flex items-center gap-3"><Mail className="h-4 w-4 opacity-60" />{ctx.editing ? ctx.site.business.email : <a href={`mailto:${ctx.site.business.email}`} className="hover:underline">{ctx.site.business.email}</a>}</li>}
              {(ctx.site.business.address || ctx.site.business.location) && (
                <li className="flex items-start gap-3">
                  <MapPin className="mt-1.5 h-4 w-4 shrink-0 opacity-60" />
                  <span>
                    {ctx.site.business.address || ctx.site.business.location}
                    {ctx.site.business.address && !ctx.editing && (
                      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ctx.site.business.name}, ${ctx.site.business.address}`)}`} target="_blank" rel="noopener" className="block text-sm font-semibold underline opacity-80">Find vej</a>
                    )}
                  </span>
                </li>
              )}
              {ctx.site.business.hours && (
                <li className="flex items-start gap-3">
                  <Clock className="mt-1.5 h-4 w-4 shrink-0 opacity-60" />
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-base">
                    {hoursSummary(ctx.site.business.hours).map((r) => (
                      <Fragment key={r.days}><dt className="opacity-70">{r.days}</dt><dd>{r.time}</dd></Fragment>
                    ))}
                  </dl>
                </li>
              )}
            </ul>
          </div>
          <ContactForm ctx={ctx} />
        </section>
      );
  }
}

// "#s-contact" and friends point at the first section of a type; copies get "s-contact-2" …
function anchorId(sections: Section[], i: number): string {
  const type = sections[i]!.type;
  const n = sections.slice(0, i).filter((x) => x.type === type).length;
  return n ? `s-${type}-${n + 1}` : `s-${type}`;
}

function ContactForm({ ctx }: { ctx: Ctx }) {
  const opened = useRef(Date.now());
  const [state, setState] = useState<{ status: "idle" | "sending" | "sent" | "error"; error?: string }>({ status: "idle" });
  const field = "w-full border px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-[var(--s-primary)]";
  const fieldStyle = { borderColor: "color-mix(in srgb, currentColor 20%, transparent)", background: "var(--s-bg)", color: "var(--s-fg)" } as CSSProperties;
  const live = !!ctx.onContact && !ctx.editing;
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ctx.onContact) return;
    const f = new FormData(e.currentTarget);
    if (!isReachable(String(f.get("contact") ?? ""))) return setState({ status: "error", error: "Skriv en gyldig e-mail eller et telefonnummer, så vi kan svare dig." });
    setState({ status: "sending" });
    const res = await ctx.onContact({
      name: String(f.get("name") ?? ""),
      contact: String(f.get("contact") ?? ""),
      message: String(f.get("message") ?? ""),
      website: String(f.get("website") ?? ""),
      elapsedMs: Date.now() - opened.current,
    }).catch(() => ({ ok: false as const, error: "Beskeden kunne ikke sendes. Prøv igen, eller ring til os." }));
    setState(res.ok ? { status: "sent" } : { status: "error", error: res.error });
  };
  if (state.status === "sent")
    return (
      <div className="grid place-items-center rounded-[var(--s-radius)] p-10 text-center" style={cardStyle(ctx.t)} role="status">
        <div>
          <p className="s-head text-2xl">Tak for din besked!</p>
          <p className="mt-2 opacity-70">Vi vender tilbage hurtigst muligt.</p>
        </div>
      </div>
    );
  return (
    <form onSubmit={submit} className="space-y-3 rounded-[var(--s-radius)] p-7" style={cardStyle(ctx.t)} aria-label="Kontaktformular">
      <input name="name" required maxLength={120} placeholder="Navn" aria-label="Navn" autoComplete="name" disabled={!live} className={`${field} rounded-[min(var(--s-radius),12px)]`} style={fieldStyle} />
      <input name="contact" required maxLength={200} placeholder="Telefon eller e-mail" aria-label="Telefon eller e-mail" autoComplete="email" disabled={!live} className={`${field} rounded-[min(var(--s-radius),12px)]`} style={fieldStyle} />
      <textarea name="message" required maxLength={5000} rows={4} placeholder="Besked" aria-label="Besked" disabled={!live} className={`${field} rounded-[min(var(--s-radius),14px)]`} style={fieldStyle} />
      {/* Honeypot: invisible to people, tempting for bots. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
      {state.status === "error" && <p className="text-sm" role="alert" style={{ color: "#b42318" }}>{state.error}</p>}
      {live ? (
        <button type="submit" disabled={state.status === "sending"} className="inline-flex items-center gap-2 rounded-[var(--s-btn-radius)] px-6 py-3 text-[15px] font-semibold transition hover:brightness-110 disabled:opacity-60" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>
          {state.status === "sending" ? "Sender…" : "Send besked"}
        </button>
      ) : (
        <Btn>Send besked</Btn>
      )}
    </form>
  );
}

function HeroActions({ s, ctx, light, center }: { s: Section; ctx: Ctx; light?: boolean; center?: boolean }) {
  const phone = ctx.site.business.phone;
  // The "Derfor os" points, short, under the buttons: the reasons to call, right where the decision is made.
  const reasons = (ctx.site.sections.find((x) => x.type === "why")?.items ?? []).slice(0, 3);
  return (
    <>
      <div className={`mt-9 flex flex-wrap gap-3 ${center ? "justify-center" : ""}`}>
        {s.ctaLabel && <Btn href={actions(ctx).main}>{s.ctaLabel}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Btn>}
        <Btn variant={light ? "outline-light" : "outline"} href={phone ? actions(ctx).phone : ctx.editing ? undefined : "#s-services"}>{phone ? <><Phone className="h-4 w-4" />Ring {phone}</> : <>Se ydelser <ChevronRight className="h-4 w-4" /></>}</Btn>
      </div>
      {reasons.length > 0 && (
        <ul className={`mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[14px] ${center ? "justify-center" : ""}`}>
          {reasons.map((r) => {
            const Icon = iconFor(r.title, ctx.site.business.industry);
            return (
              <li key={r.title} className="flex items-center gap-2 font-medium">
                <Icon className="h-4 w-4 shrink-0" style={{ color: light ? "currentColor" : "var(--s-primary)" }} strokeWidth={1.8} aria-hidden="true" />
                {r.title}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Why({ s, ctx }: { s: Section; ctx: Ctx }) {
  const items = s.items ?? [];
  return (
    <section className={ctx.pad}>
      <Heading ctx={ctx} s={s} eyebrow={s.id === "svc-points" ? "Ydelsen" : "Derfor os"} />
      <div className="mt-12 grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))" }}>
        {items.map((it, i) => (
          // The first reason stands out in the brand colour; the rest are calm cards.
          <article key={i} className={`relative overflow-hidden rounded-[var(--s-radius)] p-8 ${rise(ctx, i).className ?? ""}`} style={{ ...(i === 0 ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : cardStyle(ctx.t)), ...rise(ctx, i).style }}>
            <ServiceIcon ctx={ctx} title={it.title} inverse={i === 0} />
            <h3 className="s-head mt-6 text-2xl">{it.title}</h3>
            <p className="mt-2 opacity-80">{it.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Help({ s, ctx }: { s: Section; ctx: Ctx }) {
  const phone = ctx.site.business.phone;
  return (
    <section className={`relative ${ctx.pad}`} style={{ background: "var(--s-accent2)", color: "var(--s-on-accent2)" }}>
      <Edge ctx={ctx} color="var(--s-accent2)" />
      <div className="grid gap-12 @3xl:grid-cols-[1fr_1.2fr] @3xl:items-center">
        <div>
          <h2 className="s-head text-4xl leading-[1.05] @3xl:text-5xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
          {s.body && <p className="mt-4 max-w-md text-lg opacity-85"><Ed ctx={ctx} s={s} field="body" /></p>}
          <div className="mt-8 flex flex-wrap gap-3">
            {s.ctaLabel && <Btn href={actions(ctx).main}>{s.ctaLabel}</Btn>}
            {phone && <Btn variant="outline" href={actions(ctx).phone}><Phone className="h-4 w-4" />Ring {phone}</Btn>}
          </div>
        </div>
        <ul className="space-y-3">
          {(s.items ?? []).map((it, i) => (
            <li key={i} className={`flex items-center gap-4 rounded-[var(--s-radius)] p-5 ${rise(ctx, i).className ?? ""}`} style={{ background: "color-mix(in srgb, currentColor 9%, transparent)", ...rise(ctx, i).style }}>
              <ServiceIcon ctx={ctx} title={`${it.title} ${it.text}`} inverse />
              <div>
                <p className="s-head text-xl">{it.title}</p>
                <p className="text-[15px] opacity-80">{it.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// Native <details>: opens without JavaScript, and every answer is in the page for Google.
function Faq({ s, ctx }: { s: Section; ctx: Ctx }) {
  const line = "1px solid color-mix(in srgb, currentColor 16%, transparent)";
  return (
    <section className={`${ctx.pad} grid gap-12 @3xl:grid-cols-[1fr_1.5fr] @3xl:gap-20`}>
      <div>
        <Eyebrow>Spørgsmål og svar</Eyebrow>
        <h2 className="s-head text-4xl leading-[1.05] @3xl:text-5xl"><Ed ctx={ctx} s={s} field="heading" /></h2>
        {s.body && <p className="mt-4 opacity-70"><Ed ctx={ctx} s={s} field="body" /></p>}
        {ctx.site.business.phone && (
          <div className="mt-8 flex items-center gap-4 rounded-[var(--s-radius)] p-5" style={cardStyle(ctx.t)}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><Phone className="h-5 w-5" /></span>
            <div>
              <p className="text-[13px] opacity-70">Ring og spørg</p>
              {ctx.editing ? <p className="s-head text-xl">{ctx.site.business.phone}</p> : <a href={actions(ctx).phone} className="s-head text-xl hover:underline">{ctx.site.business.phone}</a>}
            </div>
          </div>
        )}
      </div>
      <div style={{ borderTop: line }}>
        {(s.items ?? []).map((it, i) => (
          <details key={i} className="group" style={{ borderBottom: line }} open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold [&::-webkit-details-marker]:hidden">
              {it.title}
              <Plus className="h-5 w-5 shrink-0 transition group-open:rotate-45" style={{ color: "var(--s-primary)" }} aria-hidden="true" />
            </summary>
            <p className="pb-6 pr-10 opacity-75">{it.text}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

// Rough width of a letter in em: capitals and wide display faces need more room.
const letterWidth = (t: Design) => (t.headCase === "upper" ? 0.95 : 0.7) * (FONTS[t.font].head === "Archivo Black" || FONTS[t.font].head === "Syne" ? 1.2 : 1);

// A headline that shares the row with a picture: the longest word must fit its half, not spill over.
function fitHalf(heading: string, t: Design): CSSProperties {
  const longest = Math.max(6, ...heading.split(/\s+/).map((w) => w.length)) * letterWidth(t);
  return { "--fit-m": `${(86 / longest).toFixed(2)}cqi`, "--fit": `${(42 / longest).toFixed(2)}cqi` } as CSSProperties;
}
const HALF_TITLE = "s-head leading-[1.02] [font-size:min(3rem,var(--fit-m))] @3xl:[font-size:min(4.5rem,var(--fit))]";

function Hero({ s, ctx }: { s: Section; ctx: Ctx }) {
  const { pad, site, t } = ctx;
  const services = site.sections.find((x) => x.type === "services")?.items ?? [];
  const eyebrow = [services[0]?.title, site.business.location].filter(Boolean).join(" · ");
  // The hero's own photo, else one of the site's other photos.
  const heroImg = s.image ?? "";
  // The collage and mosaic: the hero photo, then the section's own extra photos.
  const extra = [heroImg, ...(s.images ?? [])];
  const title = "s-head leading-[1.05] text-4xl @3xl:text-6xl @5xl:text-7xl";
  switch (t.heroLayout) {
    case "full":
      return (
        <section className="relative isolate flex min-h-[36rem] items-center overflow-hidden @3xl:min-h-[46rem]">
          <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={1600} h={900} className="absolute inset-0 -z-10 h-full" style={{ aspectRatio: "auto", borderRadius: 0 }} />
          <div className="absolute inset-0 -z-10" style={{ background: "linear-gradient(180deg, rgb(0 0 0 / .45), rgb(0 0 0 / .62))" }} />
          <div className={`${pad} mx-auto max-w-4xl text-center`} style={{ color: "#fff" }}>
            <Eyebrow light rule>{eyebrow}</Eyebrow>
            <HeroTitle className={title}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
            <p className="mx-auto mt-6 max-w-xl text-lg opacity-90 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
            <HeroActions s={s} ctx={ctx} light center />
          </div>
        </section>
      );
    case "centered":
      return (
        <section className={`${pad} text-center`}>
          <Eyebrow rule>{eyebrow}</Eyebrow>
          <HeroTitle className={`${title} mx-auto max-w-5xl`}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
          <p className="mx-auto mt-6 max-w-2xl text-lg opacity-70 @3xl:text-2xl"><Ed ctx={ctx} s={s} field="body" /></p>
          <HeroActions s={s} ctx={ctx} center />
          <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={1400} h={640} className="mx-auto mt-16 max-w-6xl shadow-2xl" />
        </section>
      );
    case "giant": {
      const longest = Math.max(6, ...s.heading.split(/\s+/).map((w) => w.length));
      // Capitals and wide display faces need more room per letter than lowercase.
      const perLetter = letterWidth(t);
      return (
        <section className={ctx.compact ? "px-6 pt-12" : "px-6 pt-16 @3xl:px-12 @3xl:pt-24"}>
          <Eyebrow>{eyebrow}</Eyebrow>
          <HeroTitle className="s-head leading-[0.9]" style={{ fontSize: `min(${ctx.compact ? 3.2 : 9}rem, ${(92 / (longest * perLetter)).toFixed(2)}cqi, ${(430 / s.heading.length).toFixed(2)}cqi)` }}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
          <div className="mt-10 grid gap-6 border-t-2 border-current pt-6 @3xl:grid-cols-[1.3fr_auto] @3xl:items-end">
            <p className="max-w-2xl text-lg opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
            <HeroActions s={s} ctx={ctx} />
          </div>
          <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={1600} h={420} className="mt-12" style={{ borderRadius: 0 }} />
        </section>
      );
    }
    case "editorial":
      return (
        <section className={pad}>
          <div className="flex justify-between border-b border-current pb-3 text-[11px] uppercase tracking-[0.22em] opacity-80">
            <span>{site.business.name}</span>
            <span>{site.business.location}</span>
          </div>
          <HeroTitle className={`${title} mt-10 max-w-5xl`} style={{ fontStyle: FONTS[t.font].serif ? "italic" : "normal" }}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
          <div className="mt-10 grid gap-12 @3xl:grid-cols-[1fr_1.5fr]">
            <div>
              <p className="text-lg leading-relaxed opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
              <HeroActions s={s} ctx={ctx} />
            </div>
            <div className="relative">
              <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={1000} h={640} />
              <HeroBadges ctx={ctx} />
            </div>
          </div>
        </section>
      );
    case "collage": {
      const photos = extra;
      return (
        <section className={`${pad} grid items-center gap-14 @3xl:grid-cols-2`}>
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <HeroTitle className={HALF_TITLE} style={fitHalf(s.heading, t)}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
            <p className="mt-6 text-lg opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
            <HeroActions s={s} ctx={ctx} />
          </div>
          <div className="relative aspect-square">
            <Visual ctx={ctx} s={s} slot={0} image={photos[0] ?? ""} w={600} h={700} className="absolute left-0 top-[6%] !w-[62%] -rotate-3 shadow-2xl" />
            <Visual ctx={ctx} s={s} slot={1} image={photos[1] ?? ""} w={600} h={600} className="absolute right-0 top-0 !w-[48%] rotate-[5deg] shadow-2xl" />
            <Visual ctx={ctx} s={s} slot={2} image={photos[2] ?? ""} w={700} h={520} className="absolute bottom-0 right-[10%] !w-[52%] -rotate-2 shadow-2xl" />
          </div>
        </section>
      );
    }
    case "form":
      // A quote form right at the top, over the photo: for trades where visitors come to ask.
      return (
        <section className="relative isolate overflow-hidden">
          <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={1600} h={900} className="absolute inset-0 -z-10 h-full" style={{ aspectRatio: "auto", borderRadius: 0 }} />
          <div className="absolute inset-0 -z-10" style={{ background: "linear-gradient(90deg, rgb(0 0 0 / .72), rgb(0 0 0 / .38))" }} />
          <div className={`${pad} grid items-center gap-12 @3xl:grid-cols-[1.1fr_1fr]`}>
            <div style={{ color: "#fff" }}>
              <Eyebrow light>{eyebrow}</Eyebrow>
              <HeroTitle className={HALF_TITLE} style={fitHalf(s.heading, t)}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
              <p className="mt-6 text-lg opacity-90 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
              <HeroActions s={s} ctx={ctx} light />
            </div>
            <div>
              <p className="s-head mb-1 text-2xl" style={{ color: "#fff" }}>Hvad kan vi hjælpe med?</p>
              <p className="mb-4 text-[14px]" style={{ color: "rgb(255 255 255 / .8)" }}>Gratis og uforpligtende. Vi vender hurtigt tilbage.</p>
              <ContactForm ctx={ctx} />
            </div>
          </div>
        </section>
      );
    case "blob":
      return (
        <section className={`${pad} grid items-center gap-14 @3xl:grid-cols-[1.05fr_1fr]`}>
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <HeroTitle className={HALF_TITLE} style={fitHalf(s.heading, t)}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
            <p className="mt-6 text-lg opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
            <HeroActions s={s} ctx={ctx} />
          </div>
          <div className="relative">
            <div className="absolute -right-4 -top-6 h-3/4 w-3/4 rounded-full" style={{ background: "color-mix(in srgb, var(--s-primary) 16%, transparent)" }} aria-hidden="true" />
            <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={800} h={860} className="relative shadow-2xl" style={{ borderRadius: "58% 42% 52% 48% / 46% 54% 46% 54%" }} />
            <HeroBadges ctx={ctx} />
          </div>
        </section>
      );
    case "mosaic": {
      const photos = extra;
      const tile = (i: number, cls: string) => <Visual ctx={ctx} s={s} slot={i} image={photos[i] ?? ""} w={600} h={400} className={`h-full ${cls}`} style={{ aspectRatio: "auto" }} />;
      return (
        <section className={pad}>
          <div className="grid gap-8 @3xl:grid-cols-[1.4fr_1fr] @3xl:items-end">
            <div>
              <Eyebrow>{eyebrow}</Eyebrow>
              <HeroTitle className={title}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
            </div>
            <div>
              <p className="text-lg opacity-75"><Ed ctx={ctx} s={s} field="body" /></p>
              <HeroActions s={s} ctx={ctx} />
            </div>
          </div>
          <div className="mt-12 grid grid-cols-2 gap-3 @3xl:grid-cols-[2fr_1fr_1fr]" style={{ gridAutoRows: "clamp(7rem, 17cqi, 15rem)" }}>
            {tile(0, "col-span-2 row-span-2 @3xl:col-span-1")}
            {tile(1, "")}
            {tile(2, "")}
            {tile(3, "col-span-2")}
          </div>
        </section>
      );
    }
    default:
      return (
        <section className={`${pad} grid items-center gap-14 @3xl:grid-cols-[1.05fr_1fr]`}>
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <HeroTitle className={HALF_TITLE} style={fitHalf(s.heading, t)}><Ed ctx={ctx} s={s} field="heading" /></HeroTitle>
            <p className="mt-6 text-lg opacity-75 @3xl:text-xl"><Ed ctx={ctx} s={s} field="body" /></p>
            <HeroActions s={s} ctx={ctx} />
          </div>
          <div className="relative">
            <Visual ctx={ctx} s={s} slot={0} image={heroImg} w={800} h={900} />
            <HeroBadges ctx={ctx} />
          </div>
        </section>
      );
  }
}

// "Læs mere" into a service's own page (live site), or opening it in the editor.
function MoreLink({ ctx, title, light }: { ctx: Ctx; title: string; light?: boolean }) {
  const link = ctx.serviceLink?.(title);
  if (!link) return null;
  return (
    <a {...link} className="group mt-5 inline-flex items-center gap-1.5 text-[14px] font-semibold hover:underline" style={{ color: light ? "currentColor" : "var(--s-primary)" }}>
      Læs mere <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
    </a>
  );
}

function Services({ s, ctx }: { s: Section; ctx: Ctx }) {
  const { pad, t } = ctx;
  const items = s.items ?? [];
  const num = (i: number) => String(i + 1).padStart(2, "0");
  const onSurface = !(t.servicesLayout === "cards" && t.elevation === "flat");
  let body: ReactNode;
  switch (t.servicesLayout) {
    case "numbered":
      // A menu-card list beside one picture: calm, scannable, like a good restaurant menu.
      body = (
        <div className="mt-14 grid gap-12 @3xl:grid-cols-[1.3fr_1fr] @3xl:items-start">
          <ol style={{ borderTop: "1px solid color-mix(in srgb, currentColor 18%, transparent)" }}>
            {items.map((it, i) => (
              <li key={i} className="grid grid-cols-[3rem_1fr] items-start gap-x-5 py-7" style={{ borderBottom: "1px solid color-mix(in srgb, currentColor 18%, transparent)" }}>
                <ServiceIcon ctx={ctx} title={it.title} />
                <div>
                  <h3 className="s-head text-2xl @3xl:text-3xl">{it.title}</h3>
                  <p className="mt-2 opacity-70">{it.text}</p>
                  <MoreLink ctx={ctx} title={it.title} />
                </div>
              </li>
            ))}
          </ol>
          <Visual ctx={ctx} s={s} slot={40} image={s.image} w={700} h={820} className="hidden @3xl:block" />
        </div>
      );
      break;
    case "zigzag":
      body = (
        <div className="mt-16 grid gap-16 @3xl:gap-24">
          {items.slice(0, 4).map((it, i) => (
            <article key={i} className={`grid items-center gap-10 @3xl:grid-cols-2 @3xl:gap-16 ${rise(ctx).className ?? ""}`}>
              <div className={i % 2 ? "@3xl:order-2" : ""}>
                <Visual ctx={ctx} s={s} slot={20 + i} image={it.image ?? ""} w={800} h={560} />
              </div>
              <div>
                <Eyebrow>{num(i)}</Eyebrow>
                <h3 className="s-head text-3xl @3xl:text-5xl">{it.title}</h3>
                <p className="mt-4 text-lg opacity-75">{it.text}</p>
                <MoreLink ctx={ctx} title={it.title} />
              </div>
            </article>
          ))}
        </div>
      );
      break;
    case "bento":
      body = (
        <div className="mt-14 grid gap-4 @3xl:grid-cols-4">
          {items.map((it, i) => (
            <div
              key={i}
              className={`flex flex-col justify-end rounded-[var(--s-radius)] p-7 ${i === 0 ? "min-h-64 @3xl:col-span-2 @3xl:row-span-2" : "min-h-44"} ${rise(ctx, i).className ?? ""}`}
              style={{ ...(i === 0 ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : cardStyle(t, true)), ...rise(ctx, i).style }}
            >
              <ServiceIcon ctx={ctx} title={it.title} inverse={i === 0} className="mb-auto" />
              <h3 className={`s-head mt-8 ${i === 0 ? "text-4xl @3xl:text-5xl" : "text-2xl"}`}>{it.title}</h3>
              <p className="mt-2 text-[15px] opacity-80">{it.text}</p>
              <MoreLink ctx={ctx} title={it.title} light={i === 0} />
            </div>
          ))}
          <div className="hidden overflow-hidden rounded-[var(--s-radius)] @3xl:block">
            <Visual ctx={ctx} s={s} slot={30} image={s.image} w={500} h={400} className="h-full" style={{ borderRadius: 0, aspectRatio: "auto" }} />
          </div>
        </div>
      );
      break;
    case "columns":
      body = (
        <div className="mt-14 grid gap-12 @2xl:grid-cols-3">
          {items.map((it, i) => (
            <article key={i} className={`border-t-2 border-[var(--s-primary)] pt-6 ${rise(ctx, i).className ?? ""}`} style={rise(ctx, i).style}>
              <ServiceIcon ctx={ctx} title={it.title} className="mb-5" />
              <h3 className="s-head text-2xl @3xl:text-3xl">{it.title}</h3>
              <p className="mt-3 opacity-75">{it.text}</p>
              <MoreLink ctx={ctx} title={it.title} />
            </article>
          ))}
        </div>
      );
      break;
    default:
      body = (
        <div className="mt-14 grid gap-5 @2xl:grid-cols-3">
          {items.map((it, i) => (
            <div key={i} className={`rounded-[var(--s-radius)] p-8 ${rise(ctx, i).className ?? ""}`} style={{ ...cardStyle(t, onSurface), ...rise(ctx, i).style }}>
              <ServiceIcon ctx={ctx} title={it.title} className="mb-8" />
              <h3 className="s-head text-2xl">{it.title}</h3>
              <p className="mt-3 text-[15px] opacity-75">{it.text}</p>
              <MoreLink ctx={ctx} title={it.title} />
            </div>
          ))}
        </div>
      );
  }
  return (
    <section className={`relative ${pad} ${onSurface ? "bg-[var(--s-surface)] text-[var(--s-on-surface)]" : ""}`}>
      {onSurface && <Edge ctx={ctx} color="var(--s-surface)" />}
      <Heading ctx={ctx} s={s} eyebrow="Ydelser" />
      {body}
    </section>
  );
}

// The top heading: the page's h1, except in a preview (a picture of a page on another page).
function HeroTitle(props: React.HTMLAttributes<HTMLHeadingElement>) {
  return useContext(InPreview) ? <p {...props} /> : <h1 {...props} />;
}
