import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ArrowRight } from "lucide-react";
import { PLANS, type Plan } from "@/lib/plans";

export function PricingTable({ plans = PLANS }: { plans?: Plan[] }) {
  const [yearly, setYearly] = useState(false);
  return (
    <div>
      <div className="mx-auto mb-10 flex w-fit rounded-full border border-border bg-card p-1 text-[14px] font-semibold shadow-card">
        {[
          [false, "Månedlig"],
          [true, "Årlig – spar 20%"],
        ].map(([v, l]) => (
          <button
            key={String(v)}
            onClick={() => setYearly(v as boolean)}
            className={`rounded-full px-5 py-2 transition ${yearly === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {l as string}
          </button>
        ))}
      </div>
      <div className={`grid items-start gap-5 ${plans.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {plans.map((p) => {
          const dark = !!p.highlight;
          return (
            <div key={p.id} className={`relative rounded-[26px] p-8 shadow-card ${dark ? "bg-ink text-ink-foreground md:-mt-4 md:pb-12 md:pt-12" : "border border-border bg-card"}`}>
              {dark && <span className="absolute right-6 top-6 rounded-full bg-accent px-3 py-1 text-[12px] font-bold text-accent-foreground">Anbefalet</span>}
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${dark ? "bg-accent text-accent-foreground" : "bg-accent/40 text-primary"}`}><Check className="h-5 w-5" /></span>
              <h3 className="mt-5 font-display text-lg">{p.name}</h3>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className={`font-display text-5xl font-bold ${dark ? "text-accent" : ""}`}>{yearly ? p.yearlyPerMonth : p.monthly},-</span>
                <span className="text-[13px] opacity-70">/md. ekskl. moms</span>
              </div>
              <p className="mt-1 text-[13px] opacity-70">{yearly ? `Faktureres årligt (${p.yearlyPerMonth * 12} kr.)` : "Ingen binding"} · Ingen oprettelse</p>
              <ul className="mt-6 space-y-2.5 text-[15px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5"><Check className={`mt-0.5 h-4 w-4 shrink-0 ${dark ? "text-accent" : "text-primary"}`} />{f}</li>
                ))}
              </ul>
              <Link to="/opret" className={`mt-8 inline-flex items-center gap-1 rounded-full px-5 py-3 font-display text-[14px] font-bold transition hover:brightness-105 ${dark ? "bg-accent text-accent-foreground" : "bg-accent/45 text-accent-foreground"}`}>
                Opret hjemmeside gratis <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          );
        })}
      </div>
      <p className="mt-8 text-center text-[13px] text-muted-foreground">Betaling er endnu ikke aktiveret – du kan bygge og se din side gratis.</p>
    </div>
  );
}
