import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { portalBilling, portalRequestPurchase } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/abonnement")({
  loader: () => portalBilling(),
  head: () => ({ meta: [{ title: "Abonnement – NemWeb" }] }),
  component: Billing,
});

const SUB_STATUS: Record<string, string> = { active: "Aktiv", trialing: "Prøveperiode", past_due: "Betaling mangler", canceled: "Opsagt", incomplete: "Afventer betaling" };
const INV_STATUS: Record<string, string> = { paid: "Betalt", open: "Ubetalt", void: "Annulleret", draft: "Kladde", uncollectible: "Ikke betalt" };
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("da-DK") : "–");

function Billing() {
  const d = Route.useLoaderData();
  const current = d.subscriptions.find((s) => s.status !== "canceled");
  // Start on the customer's own billing interval.
  const [yearly, setYearly] = useState(current?.interval === "yearly");
  const [sent, setSent] = useState<string | null>(null);
  const currentPlan = d.plans.find((p) => p.id === current?.planId);
  const order = async (id: string) => {
    await portalRequestPurchase({ data: { kind: "plan", id, interval: yearly ? "yearly" : "monthly" } });
    setSent(id);
    toast.success("Tak! Vi kontakter dig om betaling.");
  };
  return (
    <div className="container-page py-10">
      <h1 className="font-display text-3xl">Abonnement</h1>
      {current ? (
        <p className="mt-2 text-muted-foreground">
          Du har planen <strong className="text-foreground">{d.plans.find((p) => p.id === current.planId)?.name ?? current.planId}</strong> ({current.interval === "yearly" ? "årlig" : "månedlig"} betaling, {SUB_STATUS[current.status] ?? current.status}). Næste periode starter {date(current.currentPeriodEnd)}.
        </p>
      ) : (
        <p className="mt-2 text-muted-foreground">Du har ikke valgt en plan endnu. Vælg en herunder, så kontakter vi dig om betaling.</p>
      )}

      <div className="mt-8 flex items-center gap-2 text-[14px] font-semibold">
        <button type="button" onClick={() => setYearly(false)} className={`rounded-full px-3 py-1.5 ${!yearly ? "bg-accent/30" : "text-muted-foreground"}`}>Månedlig</button>
        <button type="button" onClick={() => setYearly(true)} className={`rounded-full px-3 py-1.5 ${yearly ? "bg-accent/30" : "text-muted-foreground"}`}>Årlig – spar 20%</button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {d.plans.map((p) => {
          // The customer's own plan stands out; the recommended one only for customers without one.
          const marked = current ? current.planId === p.id : p.highlight;
          const downgrade = !!currentPlan && p.monthly < currentPlan.monthly;
          return (
          <div key={p.id} className={`flex flex-col rounded-2xl border bg-card p-5 shadow-card ${marked ? "border-primary ring-2 ring-primary/15" : "border-border"}`}>
            <h2 className="font-display text-lg">{p.name}</h2>
            <p className="mt-1 text-2xl font-bold">{yearly ? p.yearlyPerMonth : p.monthly} kr. <span className="text-[14px] font-normal text-muted-foreground">/md. ekskl. moms</span></p>
            {yearly && <p className="text-[13px] text-muted-foreground">Faktureres årligt ({p.yearlyPerMonth * 12} kr.)</p>}
            <ul className="mt-3 flex-1 space-y-1 text-[14px] text-muted-foreground">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            {current?.planId === p.id ? (
              <span className="mt-4 text-[14px] font-semibold text-emerald-700">Din nuværende plan</span>
            ) : sent === p.id ? (
              <span className="mt-4 text-[14px] font-semibold text-muted-foreground">Bestilling sendt</span>
            ) : (
              <>
                <Button className="mt-4 w-fit" size="sm" variant={!current && p.highlight ? "default" : "outline"} onClick={() => order(p.id)}>{current ? `Skift til ${p.name}` : `Vælg ${p.name}`}</Button>
                {downgrade && <p className="mt-2 text-[12px] text-muted-foreground">Færre hjemmesider end din nuværende plan.</p>}
              </>
            )}
          </div>
          );
        })}
      </div>

      <h2 className="mt-12 font-display text-xl">Fakturaer</h2>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-[14px]">
          <thead className="text-muted-foreground"><tr><th className="p-3">Nummer</th><th className="p-3">Dato</th><th className="p-3">Beløb</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>
            {d.invoices.map((i) => (
              <tr key={i.id} className="border-t border-border">
                <td className="p-3">{i.number}</td>
                <td className="p-3">{date(i.issuedAt)}</td>
                <td className="p-3">{(i.amountOre / 100).toLocaleString("da-DK", { minimumFractionDigits: 2 })} kr.</td>
                <td className="p-3">{INV_STATUS[i.status] ?? i.status}</td>
                <td className="p-3">{i.pdfUrl && <a href={i.pdfUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">PDF</a>}</td>
              </tr>
            ))}
            {!d.invoices.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">Ingen fakturaer endnu.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-[14px] text-muted-foreground">Spørgsmål om betaling? Skriv til <span className="font-semibold text-foreground">{d.supportEmail}</span>.</p>
    </div>
  );
}
