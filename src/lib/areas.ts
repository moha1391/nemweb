// The app has three areas: the public marketing site, the customer portal and the
// superadmin backend. Locally they live under /portal and /admin. In production the
// same routes are served from portal.<domain> and admin.<domain>: the router rewrites
// the subdomain into the path on the way in and back out again on the way out.

export type Area = "admin" | "portal";
const AREAS: Area[] = ["admin", "portal"];

export function areaFromHost(hostname: string): Area | null {
  const sub = hostname.split(".")[0];
  return (AREAS as string[]).includes(sub ?? "") && hostname.split(".").length > 2 ? (sub as Area) : null;
}

// admin.nemweb.dk/kunder -> /admin/kunder (what the router matches on).
export function rewriteIn(url: URL): URL | undefined {
  const area = areaFromHost(url.hostname);
  if (!area || url.pathname === `/${area}` || url.pathname.startsWith(`/${area}/`)) return undefined;
  const next = new URL(url);
  next.pathname = `/${area}${url.pathname === "/" ? "" : url.pathname}`;
  return next;
}

// /admin/kunder -> admin.nemweb.dk/kunder (what the address bar shows).
export function rewriteOut(url: URL): URL | undefined {
  const area = areaFromHost(url.hostname);
  if (!area || !(url.pathname === `/${area}` || url.pathname.startsWith(`/${area}/`))) return undefined;
  const next = new URL(url);
  next.pathname = url.pathname.slice(area.length + 1) || "/";
  return next;
}

// Link from one area to another, e.g. the "Log ind" button on the marketing site.
// Production builds with a base domain link to the subdomain; otherwise it stays a path.
// Both server and browser compute the same value, so hydration matches.
export function areaHref(area: Area, path = "/", base = import.meta.env.PROD ? (import.meta.env["VITE_PUBLIC_BASE_DOMAIN"] as string | undefined) : undefined): string {
  const suffix = path === "/" ? "" : path;
  return base ? `https://${area}.${base}${suffix}` : `/${area}${suffix}`;
}
