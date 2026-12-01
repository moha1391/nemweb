import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead } from "@/components/legal-page";

export const Route = createFileRoute("/vilkaar")({
  head: legalHead("Handelsbetingelser", "Vilkår for brug af NemWeb."),
  component: () => (
    <LegalPage
      title="Handelsbetingelser"
      sections={[
        ["Abonnement", "Abonnementet løber månedligt eller årligt og fornyes automatisk. Der er ingen oprettelsesgebyr."],
        ["Opsigelse", "Månedlige abonnementer kan opsiges til udgangen af den igangværende måned."],
        ["Indhold", "Du ejer dit indhold og er ansvarlig for, at det ikke krænker andres rettigheder."],
        ["Priser", "Alle priser er angivet i DKK ekskl. moms."],
      ]}
    />
  ),
});
