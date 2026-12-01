import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import { recordConsent } from "@/functions/public";
import { CONSENT_CATEGORIES, OPEN_SETTINGS_EVENT, OPTIONAL_COOKIES, readConsent, writeConsent, type ConsentCategory } from "@/lib/consent";

// GDPR banner: "Afvis alle" is exactly as prominent as "Accepter alle", nothing optional is
// pre-ticked, and the choice can be changed any time from the footer link.
type Props = { scope: string; siteId?: string | undefined; version: string; policyHref?: string | undefined; accent?: string | undefined };

// Only when optional cookies are in use (see OPTIONAL_COOKIES); necessary cookies need no banner.
export function CookieConsent(props: Props) {
  return OPTIONAL_COOKIES ? <ConsentBanner {...props} /> : null;
}

function ConsentBanner({ scope, siteId, version, policyHref, accent }: Props) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState(false);
  const [picked, setPicked] = useState<Record<ConsentCategory, boolean>>({ statistics: false, marketing: false });

  useEffect(() => {
    const current = readConsent(scope, version);
    if (!current) setOpen(true);
    else setPicked(current.categories);
    const reopen = () => {
      const c = readConsent(scope, version);
      if (c) setPicked(c.categories);
      setDetails(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, reopen);
  }, [scope, version]);

  const save = (categories: Record<ConsentCategory, boolean>) => {
    const choice = { id: readConsent(scope, version)?.id ?? crypto.randomUUID(), version, categories, at: new Date().toISOString() };
    writeConsent(scope, choice);
    setPicked(categories);
    setOpen(false);
    setDetails(false);
    // Documented server-side too; the site keeps working if that fails.
    recordConsent({ data: { siteId: siteId ?? null, consentId: choice.id, categories, policyVersion: version } }).catch(() => {});
  };

  if (!open) return null;
  const btn = "flex-1 rounded-full px-5 py-2.5 text-sm font-semibold transition";
  const solid = { background: accent ?? "#1f1f1f", color: "#fff" };
  return (
    <div role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-xl rounded-2xl border border-black/10 bg-white p-5 text-[#1f1f1f] shadow-2xl sm:inset-x-6 sm:bottom-6" style={{ fontFamily: "system-ui, sans-serif" }}>
      <div className="flex items-start gap-3">
        <Cookie className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <h2 id="cookie-title" className="text-base font-bold">Cookies</h2>
          <p className="mt-1 text-sm text-black/70">
            Vi bruger nødvendige cookies, for at siden virker. Med dit samtykke bruger vi også cookies til statistik og markedsføring. Du kan altid ændre dit valg under "Cookieindstillinger" nederst på siden.
            {policyHref && <> <a href={policyHref} className="underline">Læs cookiepolitikken</a>.</>}
          </p>
        </div>
      </div>
      {details && (
        <div className="mt-4 space-y-2">
          <label className="flex items-start gap-3 rounded-lg bg-black/[0.04] p-3 text-sm">
            <input type="checkbox" checked disabled className="mt-0.5" />
            <span><span className="font-semibold">Nødvendige</span><br /><span className="text-black/60">Får siden til at virke og husker dit cookievalg. Kan ikke fravælges.</span></span>
          </label>
          {CONSENT_CATEGORIES.map((c) => (
            <label key={c.id} className="flex cursor-pointer items-start gap-3 rounded-lg bg-black/[0.04] p-3 text-sm">
              <input type="checkbox" className="mt-0.5" checked={picked[c.id]} onChange={(e) => setPicked((p) => ({ ...p, [c.id]: e.target.checked }))} />
              <span><span className="font-semibold">{c.label}</span><br /><span className="text-black/60">{c.text}</span></span>
            </label>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button type="button" className={btn} style={solid} onClick={() => save({ statistics: false, marketing: false })}>Afvis alle</button>
        <button type="button" className={btn} style={solid} onClick={() => save({ statistics: true, marketing: true })}>Accepter alle</button>
      </div>
      <button type="button" className="mt-3 w-full text-center text-sm font-semibold underline" onClick={() => (details ? save(picked) : setDetails(true))}>
        {details ? "Gem mit valg" : "Tilpas"}
      </button>
    </div>
  );
}
