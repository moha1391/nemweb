import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { portalOverview, portalRequestPurchase } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/tilkoeb")({
  loader: () => portalOverview(),
  head: () => ({ meta: [{ title: "Tilkøb – NemWeb" }] }),
  component: Addons,
});

const kr = (ore: number) => `${(ore / 100).toLocaleString("da-DK")} kr.`;

function Addons() {
  const { addons } = Route.useLoaderData();
  const [sent, setSent] = useState<string[]>([]);
  const order = async (id: string) => {
    await portalRequestPurchase({ data: { kind: "addon", id } });
    setSent((s) => [...s, id]);
    toast.success("Tak! Vi kontakter dig om betaling og aktivering.");
  };
  return (
    <div className="container-page py-10">
      <h1 className="font-display text-3xl">Tilkøb</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Udvid din hjemmeside med ekstra moduler. Når du bestiller, kontakter vi dig og aktiverer modulet, så snart betalingen er på plads.</p>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {addons.map((a) => (
          <div key={a.id} className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-card">
            <h2 className="font-display text-lg">{a.name}</h2>
            <p className="mt-1 flex-1 text-[14px] text-muted-foreground">{a.description}</p>
            <p className="mt-4 font-semibold">{kr(a.monthlyPriceOre)} / md.</p>
            {a.active ? (
              <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-emerald-700"><Check className="h-4 w-4" /> Aktiv</span>
            ) : sent.includes(a.id) ? (
              <span className="mt-4 text-[14px] font-semibold text-muted-foreground">Bestilling sendt</span>
            ) : (
              <Button className="mt-4 w-fit" size="sm" onClick={() => order(a.id)}>Bestil</Button>
            )}
          </div>
        ))}
        {!addons.length && <p className="text-muted-foreground">Der er ingen tilkøbsmoduler lige nu.</p>}
      </div>
    </div>
  );
}
