import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge, PageHeader, Panel, Table, Td, date, kr } from "@/components/admin/ui";
import { FormError } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminListAddons, adminSetCustomerAddon, adminUpdateAddon } from "@/functions/admin";

export const Route = createFileRoute("/admin/_app/tilkoeb")({
  head: () => ({ meta: [{ title: "Abonnementer og tilkøb – NemWeb admin" }] }),
  loader: () => adminListAddons(),
  component: Addons,
});

type Addon = Awaited<ReturnType<typeof adminListAddons>>["addons"][number];

function AddonForm({ addon }: { addon: Addon }) {
  const router = useRouter();
  const [a, setA] = useState({ ...addon, price: String(addon.monthlyPriceOre / 100) });
  const [error, setError] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(a.price.replace(",", "."));
    if (!Number.isFinite(price) || price < 0) return setError("Prisen skal være et tal.");
    try {
      await adminUpdateAddon({ data: { id: a.id, name: a.name, description: a.description, monthlyPriceOre: Math.round(price * 100), active: a.active, stripePriceId: a.stripePriceId || null } });
      toast.success(`${a.name} er gemt.`);
      setError(null);
      router.invalidate();
    } catch {
      setError("Kunne ikke gemme. Tjek felterne.");
    }
  };
  return (
    <form onSubmit={save} className="grid gap-3 p-4 md:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor={`n-${a.id}`}>Navn</Label><Input id={`n-${a.id}`} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`p-${a.id}`}>Pris pr. måned (kr. ekskl. moms)</Label><Input id={`p-${a.id}`} inputMode="decimal" value={a.price} onChange={(e) => setA({ ...a, price: e.target.value })} /></div>
      <div className="space-y-1.5 md:col-span-2"><Label htmlFor={`d-${a.id}`}>Beskrivelse</Label><Textarea id={`d-${a.id}`} rows={2} value={a.description} onChange={(e) => setA({ ...a, description: e.target.value })} /></div>
      <div className="space-y-1.5"><Label htmlFor={`s-${a.id}`}>Stripe price-id (valgfri)</Label><Input id={`s-${a.id}`} placeholder="price_…" value={a.stripePriceId ?? ""} onChange={(e) => setA({ ...a, stripePriceId: e.target.value })} /></div>
      <label className="flex items-center gap-2 self-end text-[14px]"><Switch aria-label="Kan købes af kunder" checked={a.active} onCheckedChange={(v) => setA({ ...a, active: v })} /> Kan købes af kunder</label>
      {error && <div className="md:col-span-2"><FormError>{error}</FormError></div>}
      <div className="md:col-span-2"><Button type="submit" size="sm">Gem</Button></div>
    </form>
  );
}

function Addons() {
  const d = Route.useLoaderData();
  const router = useRouter();
  const revoke = async (userId: string, addonId: string, active: boolean) => {
    await adminSetCustomerAddon({ data: { userId, addonId, active } });
    toast.success(active ? "Modulet er aktiveret for kunden." : "Modulet er opsagt for kunden.");
    router.invalidate();
  };
  return (
    <>
      <PageHeader title="Abonnementer & tilkøb" description="Priser på tilkøbsmoduler og hvilke kunder der har dem. Planpriserne ændres under Indstillinger." />
      {d.addons.map((a) => (
        <Panel key={a.id} title={a.name} className="mb-4" actions={<Badge tone={a.active ? "good" : "neutral"}>{a.active ? `${kr(a.monthlyPriceOre / 100)}/md.` : "Ikke til salg"}</Badge>}>
          <AddonForm addon={a} />
        </Panel>
      ))}
      {!d.addons.length && <p className="mb-4 text-[14px] text-muted-foreground">Ingen tilkøbsmoduler. Kør <code>bun run db:seed</code> for at oprette standardmodulerne.</p>}
      <Panel title="Kunder med tilkøb" className="mb-4">
        <Table head={["Kunde", "Modul", "Aktiveret", "Status", ""]} empty={!d.holders.length && "Ingen kunder har tilkøb endnu."}>
          {d.holders.map((h) => (
            <tr key={`${h.userId}-${h.addonId}`}>
              <Td><Link to="/admin/kunder/$id" params={{ id: h.userId }} className="hover:underline">{h.name ?? h.email}</Link></Td>
              <Td>{d.addons.find((a) => a.id === h.addonId)?.name ?? h.addonId}</Td>
              <Td className="text-muted-foreground">{date(h.activatedAt)}</Td>
              <Td><Badge tone={h.status === "active" ? "good" : "neutral"}>{h.status === "active" ? "Aktiv" : "Opsagt"}</Badge></Td>
              <Td><Button size="sm" variant="ghost" onClick={() => revoke(h.userId, h.addonId, h.status !== "active")}>{h.status === "active" ? "Opsig" : "Genaktivér"}</Button></Td>
            </tr>
          ))}
        </Table>
      </Panel>
      <Panel title="Abonnementer">
        <Table head={["Kunde", "Plan", "Betaling", "Status", "Fornyes"]} empty={!d.subscriptions.length && "Ingen abonnementer endnu. De oprettes, når betaling via Stripe er koblet på."}>
          {d.subscriptions.map((s) => (
            <tr key={s.id}>
              <Td><Link to="/admin/kunder/$id" params={{ id: s.userId }} className="hover:underline">{s.email}</Link></Td>
              <Td>{s.planId}</Td>
              <Td>{s.interval === "yearly" ? "Årlig" : "Månedlig"}</Td>
              <Td><Badge tone={s.status === "active" ? "good" : "neutral"}>{s.status}</Badge></Td>
              <Td className="text-muted-foreground">{date(s.currentPeriodEnd)}</Td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
