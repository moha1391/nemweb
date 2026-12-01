import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { portalSupport } from "@/functions/portal";

export const Route = createFileRoute("/portal/_app/hjaelp")({
  loader: () => portalSupport(),
  head: () => ({ meta: [{ title: "Hjælp – NemWeb" }] }),
  component: Help,
});

// The questions customers actually ask, answered in the words the portal uses.
const QUESTIONS: [string, string][] = [
  ["Hvordan retter jeg en tekst?", "Gå til Redigér side. Klik på en tekst på siden og skriv direkte i den, eller vælg sektionen i menuen til venstre. Alt gemmes automatisk."],
  ["Hvordan skifter jeg et billede?", "Klik på sektionen med billedet i Redigér side, og vælg Upload billede eller Vælg fra fotobank. Dine uploadede billeder finder du også under Mediebibliotek."],
  ["Hvordan får jeg nye tekster?", "Tryk Skriv ny tekst under en sektion i Redigér side. Så skriver vi en ny udgave ud fra jeres oplysninger."],
  ["Hvordan kommer siden på nettet?", "Tryk Udgiv i Redigér side. Vi gennemgår siden og kontakter dig om plan og eget domæne, før den går live."],
  ["Hvordan sætter jeg online booking op?", "Åbn editoren og tryk Booking. Vælg, hvad der kan bookes (med varighed og pris), hvem der kan bookes hos, og jeres regler, og slå booking til. Knapperne på siden fører så til jeres bookingside. Nye bookinger kommer under Bookinger og på mail."],
  ["Hvor ser jeg beskeder fra kunder?", "Under Henvendelser. Du får også en mail, hver gang nogen skriver via kontaktformularen."],
  ["Hvordan skifter jeg kodeord?", "Under Indstillinger."],
];

function Help() {
  const { supportEmail } = Route.useLoaderData();
  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="font-display text-3xl">Hjælp</h1>
      <p className="mt-2 text-muted-foreground">Svar på det, de fleste spørger om. Finder du ikke svaret, så skriv til os.</p>
      <Accordion type="single" collapsible className="mt-8 rounded-2xl border border-border bg-card px-5">
        {QUESTIONS.map(([q, a]) => (
          <AccordionItem key={q} value={q}>
            <AccordionTrigger className="text-left">{q}</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-secondary p-6">
        <div>
          <p className="font-display text-lg">Kontakt NemWeb</p>
          <p className="text-[15px] text-muted-foreground">Skriv til os under Support. Er vi online, svarer vi med det samme i chatten. Du kan også skrive til <strong className="text-foreground">{supportEmail}</strong>.</p>
        </div>
        <Button asChild><Link to="/portal/support"><MessageCircle className="h-4 w-4" /> Skriv til support</Link></Button>
      </div>
      <p className="mt-6 text-[14px] text-muted-foreground">Vil du se, hvad din side kan mere? <Link to="/portal/abonnement" className="font-semibold text-primary hover:underline">Se planer og tilkøb</Link>.</p>
    </div>
  );
}
