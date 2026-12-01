import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead } from "@/components/legal-page";

export const Route = createFileRoute("/cookies")({
  head: legalHead("Cookiepolitik", "Hvilke cookies NemWeb bruger og hvorfor."),
  component: () => (
    <LegalPage
      title="Cookiepolitik"
      sections={[
        ["Nødvendige", "Vi gemmer dit udkast lokalt i din browser, og når du er logget ind, bruger vi en sikker login-cookie. De kræver ikke samtykke."],
        ["Statistik uden cookies", "Vi tæller besøg uden cookies og uden at gemme din IP-adresse. Et besøg genkendes kun samme dag ud fra en tilfældig nøgle, som slettes dagen efter. Har du slået \"Do Not Track\" til i din browser, tæller vi dig slet ikke med."],
        ["Markedsføring", "Vi bruger ingen cookies til markedsføring. Bliver det aktuelt, spørger vi dig først."],
        ["Derfor ingen cookiebanner", "Da vi kun bruger nødvendige cookies, skal vi ikke bede om samtykke. Derfor ser du ikke et cookiebanner hos os."],
      ]}
    />
  ),
});
