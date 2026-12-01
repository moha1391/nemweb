import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { MODULES } from "@/lib/modules";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/admin/ui";
import { FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminGetSettings, adminUpdateSetting } from "@/functions/admin";
import type { Plan } from "@/lib/plans";

export const Route = createFileRoute("/admin/_app/indstillinger")({
  head: () => ({ meta: [{ title: "Indstillinger – NemWeb admin" }] }),
  loader: () => adminGetSettings(),
  component: SettingsPage,
});

type Values = Awaited<ReturnType<typeof adminGetSettings>>["values"];

// One section of settings with its own save button and error message.
function Section<K extends keyof Values>({ title, description, k, initial, children }: { title: string; description?: string; k: K; initial: Values[K]; children: (v: Values[K], set: (v: Values[K]) => void) => ReactNode }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const res = await adminUpdateSetting({ data: { key: k, value } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setError(null);
    toast.success(`${title} er gemt.`);
    router.invalidate();
  };
  return (
    <Panel title={title} className="mb-4" actions={<Button size="sm" onClick={save} disabled={busy}>Gem</Button>}>
      <div className="space-y-4 p-4">
        {description && <p className="text-[14px] text-muted-foreground">{description}</p>}
        {children(value, setValue)}
        {error && <FormError>{error}</FormError>}
      </div>
    </Panel>
  );
}

const num = (s: string) => (s.trim() === "" ? 0 : Math.round(Number(s.replace(",", "."))) || 0);

function PlansEditor({ plans, onChange }: { plans: Plan[]; onChange: (p: Plan[]) => void }) {
  const set = (i: number, patch: Partial<Plan>) => onChange(plans.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-3">
      {plans.map((p, i) => (
        <div key={i} className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-[1fr_1fr_100px_100px_80px_80px_auto]">
          <div className="space-y-1"><Label>Id</Label><Input value={p.id} onChange={(e) => set(i, { id: e.target.value })} className="font-mono" /></div>
          <div className="space-y-1"><Label>Navn</Label><Input value={p.name} onChange={(e) => set(i, { name: e.target.value })} /></div>
          <div className="space-y-1"><Label>Kr./md.</Label><Input inputMode="numeric" value={p.monthly} onChange={(e) => set(i, { monthly: num(e.target.value) })} /></div>
          <div className="space-y-1"><Label>Årlig, kr./md.</Label><Input inputMode="numeric" value={p.yearlyPerMonth} onChange={(e) => set(i, { yearlyPerMonth: num(e.target.value) })} /></div>
          <div className="space-y-1"><Label title="Udgivne eller sendt til udgivelse">Udgivne</Label><Input inputMode="numeric" value={p.liveSites} onChange={(e) => set(i, { liveSites: num(e.target.value) })} /></div>
          <div className="space-y-1"><Label>Kladder</Label><Input inputMode="numeric" value={p.drafts} onChange={(e) => set(i, { drafts: num(e.target.value) })} /></div>
          <div className="flex items-end gap-2 pb-1">
            <label className="flex items-center gap-1.5 text-[13px]"><input type="radio" name="highlight" checked={!!p.highlight} onChange={() => onChange(plans.map((x, j) => ({ ...x, highlight: j === i })))} /> Anbefalet</label>
            <Button size="icon" variant="ghost" aria-label={`Slet ${p.name}`} onClick={() => onChange(plans.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <p className="text-[13px] text-muted-foreground md:col-span-7">Alle moduler i editoren ({MODULES.map((m) => m.label).join(", ")}) følger med alle planer.</p>
          <div className="space-y-1 md:col-span-6"><Label>Indhold (én linje pr. punkt)</Label><Textarea rows={3} value={p.features.join("\n")} onChange={(e) => set(i, { features: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} /></div>
        </div>
      ))}
      <Button size="sm" variant="outline" onClick={() => onChange([...plans, { id: `plan-${plans.length + 1}`, name: "Ny plan", monthly: 0, yearlyPerMonth: 0, liveSites: 1, drafts: 1, features: [] }])}><Plus className="h-4 w-4" /> Tilføj plan</Button>
    </div>
  );
}

function SettingsPage() {
  const { values } = Route.useLoaderData();
  return (
    <>
      <PageHeader title="Indstillinger" description="Styr priser, funktioner og tekster i portalen uden at ændre kode. Alle ændringer logges." />

      <Section title="Priser" description="Planerne vises på nemweb.dk/priser og i portalen. Priser er i hele kroner ekskl. moms." k="pricing.plans" initial={values["pricing.plans"]}>
        {(v, set) => <PlansEditor plans={v} onChange={set} />}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Funktioner" k="features.signup" initial={values["features.signup"]}>
          {(v, set) => <label className="flex items-center justify-between gap-3 text-[14px]">Kunder kan oprette konto selv <Switch checked={v} onCheckedChange={set} aria-label="Kunder kan oprette konto selv" /></label>}
        </Section>
        <Section title="Anmeldelser" k="features.reviews" initial={values["features.reviews"]}>
          {(v, set) => <label className="flex items-center justify-between gap-3 text-[14px]">Anmeldelsessektionen er tilgængelig for kunder <Switch aria-label="Anmeldelsessektionen er tilgængelig for kunder" checked={v} onCheckedChange={set} /></label>}
        </Section>
      </div>

      <Section title="Velkomsttekst i portalen" k="texts.portalWelcome" initial={values["texts.portalWelcome"]}>
        {(v, set) => <Textarea rows={2} value={v} onChange={(e) => set(e.target.value)} aria-label="Velkomsttekst" />}
      </Section>
      <Section title="Support-e-mail" description="Vises for kunder i portalen og i e-mails." k="texts.supportEmail" initial={values["texts.supportEmail"]}>
        {(v, set) => <Input type="email" value={v} onChange={(e) => set(e.target.value)} aria-label="Support-e-mail" />}
      </Section>
      <Section title="Cookiepolitik" description="Ændrer du versionen, bliver alle besøgende bedt om samtykke igen." k="cookies.policyVersion" initial={values["cookies.policyVersion"]}>
        {(v, set) => <Input value={v} onChange={(e) => set(e.target.value)} aria-label="Version af cookiepolitikken" className="max-w-xs font-mono" />}
      </Section>

      <Section title="E-mailskabeloner" description="Brug {{navn}} og {{email}} i teksten. Knappen med linket tilføjes automatisk." k="email.templates" initial={values["email.templates"]}>
        {(v, set) => (
          <div className="grid gap-4 lg:grid-cols-2">
            {(
              [
                ["verify_email", "Bekræft e-mail"],
                ["reset_password", "Nulstil kodeord"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-2 rounded-lg border border-border p-3">
                <div className="text-[13px] font-semibold">{label}</div>
                <div className="space-y-1"><Label htmlFor={`${key}-s`}>Emne</Label><Input id={`${key}-s`} value={v[key].subject} onChange={(e) => set({ ...v, [key]: { ...v[key], subject: e.target.value } })} /></div>
                <div className="space-y-1"><Label htmlFor={`${key}-b`}>Tekst</Label><Textarea id={`${key}-b`} rows={5} value={v[key].body} onChange={(e) => set({ ...v, [key]: { ...v[key], body: e.target.value } })} /></div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
