// Cookie consent, stored per scope: "nemweb" for nemweb.dk itself, or a customer site id.
// A new policy version (admin → Indstillinger → cookies.policyVersion) asks everyone again.
export type ConsentCategory = "statistics" | "marketing";
export interface ConsentChoice {
  id: string;
  version: string;
  categories: Record<ConsentCategory, boolean>;
  at: string;
}

export const CONSENT_CATEGORIES: { id: ConsentCategory; label: string; text: string }[] = [
  { id: "statistics", label: "Statistik", text: "Anonym måling af, hvordan siden bruges, så den kan blive bedre." },
  { id: "marketing", label: "Markedsføring", text: "Bruges til at vise relevante annoncer på andre sider." },
];

// Whether any optional (statistics or marketing) cookies are in use. None are: the visitor
// statistics are counted without cookies (src/server/analytics.ts). While this is false no
// banner is shown, since necessary cookies need no consent. Set it to true when an optional
// cookie (e.g. an ad pixel) is added, and the banner and "Cookieindstillinger" come back.
export const OPTIONAL_COOKIES = false;

const key = (scope: string) => `nemweb.consent.${scope}`;
export const OPEN_SETTINGS_EVENT = "nemweb:cookie-settings";

export function readConsent(scope: string, version: string): ConsentChoice | null {
  try {
    const c = JSON.parse(localStorage.getItem(key(scope)) ?? "null") as ConsentChoice | null;
    return c && c.version === version ? c : null;
  } catch {
    return null;
  }
}

export function writeConsent(scope: string, c: ConsentChoice) {
  try {
    localStorage.setItem(key(scope), JSON.stringify(c));
  } catch {
    /* private mode: the banner simply asks again next time */
  }
}

// Scripts that need consent check this first (nothing non-essential is loaded yet).
export function hasConsent(scope: string, version: string, category: ConsentCategory): boolean {
  return !!readConsent(scope, version)?.categories[category];
}

// The footer link "Cookieindstillinger" reopens the banner so consent can be withdrawn.
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}
