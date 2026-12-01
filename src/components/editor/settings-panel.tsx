import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { HoursEditor } from "@/components/hours-editor";
import { ImagePicker, type UploadImage } from "@/components/image-picker";
import { DEFAULT_HOURS, isEmail, isPhone, safeUrl, type Site } from "@/lib/site";
import { CharCount as Count, Field, Group } from "./fields";

type Update = (fn: (s: Site) => Site) => void;


export type CheckSlug = (slug: string) => Promise<{ wanted: string; got: string; free: boolean }>;

// Tells the customer straight away if the address is taken, and which one the site gets instead.
export function SlugStatus({ slug, check }: { slug: string; check: CheckSlug }) {
  const [res, setRes] = useState<Awaited<ReturnType<CheckSlug>> | null>(null);
  useEffect(() => {
    if (!slug) return setRes(null);
    let live = true;
    const t = setTimeout(() => void check(slug).then((r) => live && setRes(r)).catch(() => {}), 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [slug, check]);
  if (!slug) return <p className="text-xs text-destructive">Skriv en adresse.</p>;
  if (!res || res.wanted !== slug) return null;
  return res.free ? (
    <p className="text-xs text-muted-foreground">Adressen er ledig.</p>
  ) : (
    <p className="text-xs text-destructive">{slug}.nemweb.dk er optaget. Siden får {res.got}.nemweb.dk, medmindre du vælger en anden.</p>
  );
}

function useFields(site: Site, update: Update) {
  const b = site.business;
  const setB = (patch: Partial<Site["business"]>) => update((s) => ({ ...s, business: { ...s.business, ...patch } }));
  const setSeo = (patch: Partial<Site["seo"]>) => update((s) => ({ ...s, seo: { ...s.seo, ...patch } }));
  return { b, setB, setSeo };
}

// "Logo og firma": who the business is and how to reach it.
export function BusinessFields({ site, update, upload }: { site: Site; update: Update; upload: UploadImage }) {
  const { b, setB } = useFields(site, update);
  const phoneBad = !!b.phone.trim() && !isPhone(b.phone);
  const emailBad = !!b.email.trim() && !isEmail(b.email);
  return (
    <div className="space-y-8">
      <Group title="Logo" hint="Vises i toppen og bunden af siden. Uden logo skrives navnet i sidens skrift.">
        <ImagePicker value={b.logo ?? ""} onChange={(url) => setB({ logo: url || undefined })} upload={upload} />
      </Group>
      <Group title="Virksomheden" hint="Vises i toppen, i kontaktsektionen og i bunden af siden.">
        <Field label="Navn"><Input value={b.name} onChange={(e) => setB({ name: e.target.value })} /></Field>
        <Field label="Telefon">
          <Input value={b.phone} inputMode="tel" onChange={(e) => setB({ phone: e.target.value })} aria-invalid={phoneBad} />
          {phoneBad && <p className="text-xs text-destructive">Skriv et telefonnummer med mindst 8 cifre, fx 12 34 56 78.</p>}
        </Field>
        <Field label="E-mail">
          <Input value={b.email} type="email" onChange={(e) => setB({ email: e.target.value })} aria-invalid={emailBad} />
          {emailBad ? (
            <p className="text-xs text-destructive">Det ligner ikke en e-mail. Tjek, at der står fx navn@firma.dk.</p>
          ) : (
            <p className="text-xs text-muted-foreground">Vises på siden. Beskeder fra kontaktformularen sendes altid til din login-mail.</p>
          )}
        </Field>
        <Field label="By eller område"><Input value={b.location} onChange={(e) => setB({ location: e.target.value })} /></Field>
      </Group>
      <Group title="Butik eller salon" hint="Har I et sted, kunderne kan besøge? Så vises adresse, “Find vej” og åbningstider.">
        <label className="flex items-center justify-between gap-3 text-sm">
          Kunderne kan besøge os
          <Switch checked={!!b.hours || !!b.address} onCheckedChange={(on) => setB(on ? { hours: b.hours ?? DEFAULT_HOURS } : { hours: undefined, address: undefined })} />
        </label>
        {(b.hours || b.address !== undefined) && (
          <>
            <Field label="Adresse"><Input value={b.address ?? ""} placeholder="Fx Storegade 10, 8700 Horsens" onChange={(e) => setB({ address: e.target.value })} /></Field>
            <Field label="Åbningstider"><HoursEditor value={b.hours ?? DEFAULT_HOURS} onChange={(h) => setB({ hours: h })} /></Field>
          </>
        )}
      </Group>
    </div>
  );
}

export function BookingFields({ site, update }: { site: Site; update: Update }) {
  const { b, setB } = useFields(site, update);
  const bookingBad = !!b.bookingUrl?.trim() && !safeUrl(b.bookingUrl);
  return (
    <div className="space-y-8">
      <Group title="Booking" hint="Har I et bookingsystem? Så fører knapperne som “Book tid” og “Book bord” direkte dertil.">
        <Field label="Link til jeres booking">
          <Input value={b.bookingUrl ?? ""} placeholder="https://…" inputMode="url" onChange={(e) => setB({ bookingUrl: e.target.value })} aria-invalid={bookingBad} />
          {bookingBad ? (
            <p className="text-xs text-destructive">Linket skal starte med https://</p>
          ) : (
            <p className="text-xs text-muted-foreground">Fx fra Planway, Fresha, Booksy, DinnerBooking eller EasyTable. Uden link fører knapperne til kontaktformularen.</p>
          )}
        </Field>
      </Group>
    </div>
  );
}

// "Google": the title, description and address the page is found by.
export function GoogleFields({ site, update, checkSlug }: { site: Site; update: Update; checkSlug?: CheckSlug | undefined }) {
  const { setSeo } = useFields(site, update);
  return (
    <div className="space-y-8">
      <Group title="Google og søgning" hint="Sådan ser siden ud i Google-søgninger.">
        <Field label="Sidetitel"><Input value={site.seo.title} onChange={(e) => setSeo({ title: e.target.value })} /><Count n={site.seo.title.length} max={60} /></Field>
        <Field label="Beskrivelse"><Textarea rows={3} value={site.seo.description} onChange={(e) => setSeo({ description: e.target.value })} /><Count n={site.seo.description.length} max={155} /></Field>
        <Field label="Adresse">
          <div className="flex items-center gap-1 text-sm"><Input value={site.seo.slug} onChange={(e) => setSeo({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} /><span className="shrink-0 text-muted-foreground">.nemweb.dk</span></div>
          {checkSlug && <SlugStatus slug={site.seo.slug} check={checkSlug} />}
        </Field>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-xs text-muted-foreground">Forhåndsvisning i Google</div>
          <div className="mt-1 truncate text-sm text-[#1a0dab]">{site.seo.title}</div>
          <div className="text-xs text-[#006621]">{site.seo.slug}.nemweb.dk</div>
          <div className="mt-1 line-clamp-2 text-xs">{site.seo.description}</div>
        </div>
      </Group>
    </div>
  );
}

export function SettingsPanel({ site, update, upload, checkSlug }: { site: Site; update: Update; upload: UploadImage; checkSlug?: CheckSlug | undefined }) {
  return (
    <div className="space-y-8">
      <BusinessFields site={site} update={update} upload={upload} />
      <BookingFields site={site} update={update} />
      <GoogleFields site={site} update={update} checkSlug={checkSlug} />
    </div>
  );
}
