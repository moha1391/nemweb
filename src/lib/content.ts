import type { IndustryId, SectionItem } from "@/lib/site";

/*
 * Standard copy for the "Derfor os", "Brug for hjælp" and FAQ sections, per industry.
 * It describes how the business works, never facts we cannot know (prices, years, numbers),
 * so nothing is a promise the customer did not make. Everything can be edited.
 */

interface IndustryCopy {
  why: SectionItem[];
  help: { heading: string; body: string; items: SectionItem[] };
  faq: SectionItem[];
}

const quoteFaq: SectionItem = { title: "Hvad koster det?", text: "Det afhænger af opgaven. Fortæl kort, hvad du har brug for, så får du et uforpligtende tilbud." };
const areaFaq = (loc: string): SectionItem => ({ title: "Hvor arbejder I?", text: `Vi har base i ${loc} og arbejder i området omkring. Spørg endelig, hvis du er i tvivl.` });

const COPY: Record<IndustryId, (loc: string) => IndustryCopy> = {
  elektriker: (loc) => ({
    why: [
      { title: "Autoriseret el-arbejde", text: "Vi følger reglerne, og du får dokumentation for arbejdet." },
      { title: "Hurtigt svar", text: "Ring eller skriv, så vender vi hurtigt tilbage." },
      { title: "Fair pris", text: "Du får prisen, før vi går i gang. Ingen overraskelser." },
    ],
    help: {
      heading: "Brug for en elektriker snart?",
      body: "Ring direkte, så finder vi en løsning sammen.",
      items: [
        { title: "Strømmen er gået", text: "Vi finder fejlen og får strømmen tilbage." },
        { title: "Noget skal installeres", text: "Stikkontakter, lamper, ladestander eller ny tavle." },
        { title: "Du skal have et tilbud", text: "Fortæl om opgaven, så får du en fast pris." },
      ],
    },
    faq: [quoteFaq, { title: "Kan I komme med kort varsel?", text: "Ofte ja. Ring, så finder vi det første ledige tidspunkt." }, { title: "Får jeg dokumentation for arbejdet?", text: "Ja. Du får den dokumentation, arbejdet kræver." }, areaFaq(loc)],
  }),
  vvs: (loc) => ({
    why: [
      { title: "Autoriseret VVS", text: "Arbejdet udføres efter reglerne og dokumenteres." },
      { title: "Hurtigt svar", text: "Ring eller skriv, så vender vi hurtigt tilbage." },
      { title: "Fair pris", text: "Du får prisen, før vi går i gang." },
    ],
    help: {
      heading: "Brug for en VVS'er snart?",
      body: "Ring direkte, så hjælper vi dig videre.",
      items: [
        { title: "Utæt eller stoppet afløb", text: "Vi finder årsagen og udbedrer den." },
        { title: "Nyt badeværelse", text: "Fra idé til færdigt bad med én kontakt." },
        { title: "Varme og varmepumpe", text: "Service, udskiftning og nye anlæg." },
      ],
    },
    faq: [quoteFaq, { title: "Kan I komme med kort varsel?", text: "Ofte ja. Ring, så finder vi det første ledige tidspunkt." }, { title: "Laver I også service på fyr og varmepumper?", text: "Ja. Spørg os om et serviceeftersyn." }, areaFaq(loc)],
  }),
  restaurant: (loc) => ({
    why: [
      { title: "Mad fra bunden", text: "Vi laver maden selv, med gode råvarer." },
      { title: "Hyggelige rammer", text: "Et sted, hvor man har lyst til at blive siddende." },
      { title: "Plads til selskaber", text: "Spørg os, når I skal fejre noget." },
    ],
    help: {
      heading: "Skal I spise ude snart?",
      body: "Book et bord, eller spørg om jeres arrangement.",
      items: [
        { title: "Bord til i aften", text: "Ring, så ser vi, hvad vi kan gøre." },
        { title: "Fest eller firmafrokost", text: "Vi sammensætter en menu til jer." },
        { title: "Allergier og særlige ønsker", text: "Sig til, når du bestiller." },
      ],
    },
    faq: [{ title: "Skal man bestille bord?", text: "Det anbefaler vi, især i weekenden." }, { title: "Kan I tage hensyn til allergier?", text: "Ja. Fortæl os det, når du bestiller." }, { title: "Holder I selskaber?", text: "Ja. Skriv eller ring, så finder vi en menu og en dato." }, { title: "Hvor ligger I?", text: `Du finder os i ${loc}. Se adressen under Kontakt.` }],
  }),
  rengoering: (loc) => ({
    why: [
      { title: "Faste folk", text: "Du ved, hvem der kommer, og de kender dit hjem." },
      { title: "Grundigt hver gang", text: "Er du ikke tilfreds, kommer vi igen." },
      { title: "Fleksible aftaler", text: "Fast hver uge, hver anden uge eller en enkelt gang." },
    ],
    help: {
      heading: "Brug for rengøring snart?",
      body: "Skriv eller ring, så finder vi et tidspunkt.",
      items: [
        { title: "Du skal flytte", text: "Flytterengøring, der kan godkendes af udlejer." },
        { title: "Du mangler tid i hverdagen", text: "Fast rengøring, så du kan bruge tiden på andet." },
        { title: "Kontoret trænger", text: "Erhvervsrengøring efter jeres behov." },
      ],
    },
    faq: [quoteFaq, { title: "Skal jeg være hjemme?", text: "Nej, mange giver os en nøgle. Vi aftaler, hvad der passer dig." }, { title: "Medbringer I rengøringsmidler?", text: "Ja, vi medbringer det, vi skal bruge." }, areaFaq(loc)],
  }),
  skoenhed: (loc) => ({
    why: [
      { title: "Personlig rådgivning", text: "Vi tager os tid til at finde det, der passer dig." },
      { title: "Rolige rammer", text: "Et sted, hvor du kan slappe af." },
      { title: "Nem booking", text: "Book en tid, når det passer dig." },
    ],
    help: {
      heading: "Trænger du til en tid?",
      body: "Book direkte, eller ring, hvis du har spørgsmål.",
      items: [
        { title: "Ny frisure eller farve", text: "Vi rådgiver dig, før vi går i gang." },
        { title: "Særlig anledning", text: "Bryllup, fest eller fotografering." },
        { title: "Tid til dig selv", text: "Behandlinger, hvor du kan koble af." },
      ],
    },
    faq: [{ title: "Hvordan booker jeg?", text: "Brug knappen øverst på siden, eller ring til os." }, { title: "Hvad hvis jeg skal aflyse?", text: "Giv os besked så tidligt som muligt, så tiden kan gå til en anden." }, { title: "Hvilke produkter bruger I?", text: "Spørg os gerne. Vi fortæller om dem og rådgiver om pleje hjemme." }, { title: "Hvor ligger I?", text: `Du finder os i ${loc}. Se adressen under Kontakt.` }],
  }),
  fitness: (loc) => ({
    why: [
      { title: "Personlig træning", text: "Et forløb lagt efter dig og dine mål." },
      { title: "Plads til alle", text: "Begynder eller øvet, du starter, hvor du er." },
      { title: "Fleksible tider", text: "Træning, der passer ind i din hverdag." },
    ],
    help: {
      heading: "Klar til at komme i gang?",
      body: "Skriv eller ring, så finder vi den rigtige start for dig.",
      items: [
        { title: "Du vil i bedre form", text: "Vi lægger en plan, du kan holde fast i." },
        { title: "Du er på vej tilbage efter en skade", text: "Træning, der tager hensyn." },
        { title: "Du mangler motivation", text: "Fællesskab og en træner, der følger op." },
      ],
    },
    faq: [{ title: "Skal jeg være i form for at starte?", text: "Nej. Vi starter, hvor du er." }, quoteFaq, { title: "Kan jeg prøve først?", text: "Spørg os om en prøvetime." }, areaFaq(loc)],
  }),
  konsulent: (loc) => ({
    why: [
      { title: "Personlig sparring", text: "Du arbejder med de samme folk hele vejen." },
      { title: "Klar plan", text: "Konkrete næste skridt, ikke lange rapporter." },
      { title: "Ærlige råd", text: "Vi siger det, som det er." },
    ],
    help: {
      heading: "Står du med en vigtig beslutning?",
      body: "Book en uforpligtende snak, så ser vi på det sammen.",
      items: [
        { title: "Virksomheden skal vokse", text: "En plan for de næste skridt." },
        { title: "Tallene driller", text: "Overblik over økonomi og drift." },
        { title: "Du mangler sparring", text: "En fortrolig samtalepartner." },
      ],
    },
    faq: [{ title: "Hvordan foregår et forløb?", text: "Vi starter med en uforpligtende snak og aftaler derefter mål og omfang." }, quoteFaq, { title: "Arbejder I også online?", text: "Ja, møder kan holdes online eller hos jer." }, areaFaq(loc)],
  }),
  byggeri: (loc) => ({
    why: [
      { title: "Én kontakt", text: "Vi koordinerer hele opgaven for dig." },
      { title: "Aftalt tid og pris", text: "Du ved, hvad det koster, og hvornår vi er færdige." },
      { title: "Solidt håndværk", text: "Arbejde, der holder i mange år." },
    ],
    help: {
      heading: "Har du et projekt på vej?",
      body: "Fortæl om det, så kommer vi ud og ser på opgaven.",
      items: [
        { title: "Tilbygning eller nyt hus", text: "Fra tegning til færdigt byggeri." },
        { title: "Renovering", text: "Køkken, bad, tag og vinduer." },
        { title: "Skader, der skal udbedres", text: "Vi vurderer og giver et tilbud." },
      ],
    },
    faq: [quoteFaq, { title: "Kommer I ud og ser på opgaven?", text: "Ja, vi kommer gerne forbi, før vi giver et tilbud." }, { title: "Står I for hele byggeriet?", text: "Ja, vi kan koordinere alle fag, så du kun har én kontakt." }, areaFaq(loc)],
  }),
  andet: (loc) => ({
    why: [
      { title: "Personlig service", text: "Du får fat i os direkte." },
      { title: "Hurtigt svar", text: "Skriv eller ring, så vender vi hurtigt tilbage." },
      { title: "Lokalt forankret", text: `Vi har base i ${loc}.` },
    ],
    help: {
      heading: "Kan vi hjælpe dig?",
      body: "Skriv eller ring, så finder vi ud af det sammen.",
      items: [
        { title: "Du har et spørgsmål", text: "Vi svarer gerne." },
        { title: "Du vil have et tilbud", text: "Fortæl kort, hvad du har brug for." },
        { title: "Du vil vide mere", text: "Læs om os, eller tag fat i os." },
      ],
    },
    faq: [quoteFaq, { title: "Hvordan kommer jeg i kontakt med jer?", text: "Ring, skriv en mail eller brug formularen nederst på siden." }, areaFaq(loc)],
  }),
};

export function industryCopy(industry: IndustryId, location: string): IndustryCopy {
  return (COPY[industry] ?? COPY.andet)(location || "dit område");
}
