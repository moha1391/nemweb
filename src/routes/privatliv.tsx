import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead } from "@/components/legal-page";

export const Route = createFileRoute("/privatliv")({
  head: legalHead("Privatlivspolitik", "Sådan behandler NemWeb dine personoplysninger."),
  component: () => (
    <LegalPage
      title="Privatlivspolitik"
      sections={[
        ["Dataansvarlig", "NemWeb er dataansvarlig for de oplysninger, du giver os, når du opretter en hjemmeside eller kontakter os."],
        ["Hvilke data", "Vi behandler navn, e-mail, telefon, virksomhedsoplysninger og indhold, du lægger på din hjemmeside."],
        ["Formål", "Data bruges til at levere tjenesten, fakturere og yde support. Vi sælger aldrig dine data."],
        ["Dine rettigheder", "Du har ret til indsigt, berigtigelse, sletning og dataportabilitet. Kontakt hej@nemweb.dk."],
      ]}
    />
  ),
});
