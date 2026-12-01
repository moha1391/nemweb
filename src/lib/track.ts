// Visitor statistics on published customer sites (the Google module). Nothing is stored in the
// browser; the server counts a visitor without cookies (see src/server/analytics.ts). Visitors
// who ask not to be tracked (Do Not Track, Global Privacy Control) are not counted.
import { useEffect } from "react";
import { trackHit, trackNemweb as sendNemweb } from "@/functions/public";

type Kind = "view" | "call" | "booking" | "form" | "email" | "directions";

const optedOut = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.doNotTrack === "1" || n.globalPrivacyControl === true;
};

export function track(slug: string, kind: Kind, path = window.location.pathname) {
  if (typeof window === "undefined" || optedOut()) return;
  void trackHit({ data: { slug, kind, path, referrer: kind === "view" ? document.referrer || undefined : undefined } }).catch(() => {});
}

// What a click on a link means: a call, a mail, a booking or directions.
export function kindOfLink(href: string): Kind | null {
  if (href.startsWith("tel:")) return "call";
  if (href.startsWith("mailto:")) return "email";
  if (/\/book\//.test(href) || /planway|fresha|dinnerbooking|booking|bestilling/i.test(href)) return "booking";
  if (/google\.[a-z.]+\/maps|maps\.google|maps\.apple/i.test(href)) return "directions";
  return null;
}

// Counts the page view, and calls, mails, bookings and directions clicked on the page.
export function useSiteTracking(slug: string, page: string | undefined) {
  useEffect(() => {
    track(slug, "view");
  }, [slug, page]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const kind = a ? kindOfLink(a.getAttribute("href") ?? "") : null;
      if (kind) track(slug, kind);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [slug]);
}

// NemWeb's own pages (nemweb.dk): views and mails, plus start (the guide opened) and signup (an
// account made), sent from the guide. Not inside Admin → Forside's preview.
export function trackNemweb(kind: "view" | "start" | "signup" | "email", path = window.location.pathname) {
  if (typeof window === "undefined" || optedOut() || new URLSearchParams(window.location.search).has("preview")) return;
  void sendNemweb({ data: { kind, path, referrer: kind === "view" ? document.referrer || undefined : undefined } }).catch(() => {});
}

export function useNemwebTracking(path: string) {
  useEffect(() => {
    trackNemweb("view", path);
  }, [path]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const href = (e.target as Element | null)?.closest?.("a[href]")?.getAttribute("href") ?? "";
      if (href.startsWith("mailto:")) trackNemweb("email");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
