// What each kind of business typically offers. Picked in the wizard, they become the
// site's services, so the page talks about what this business actually does.
import type { IndustryId, SectionItem } from "./site";

export const SPECIALTIES: Record<IndustryId, SectionItem[]> = {
  elektriker: [
    { title: "El-installationer", text: "Nye installationer i hus, lejlighed og erhverv." },
    { title: "Fejlfinding", text: "Vi finder og udbedrer fejlen hurtigt og sikkert." },
    { title: "Elbil-ladere", text: "Installation af ladestandere med dokumentation." },
    { title: "Belysning", text: "Lys inde og ude, planlagt efter jeres behov." },
    { title: "Solceller", text: "Tilslutning og service af solcelleanlæg." },
    { title: "Døgnvagt", text: "Hjælp når strømmen svigter uden for åbningstid." },
    { title: "Erhverv & industri", text: "Installationer og service til virksomheder." },
  ],
  vvs: [
    { title: "Badeværelser", text: "Nyt bad fra planlægning til sidste fuge." },
    { title: "Varmepumper", text: "Rådgivning, installation og service." },
    { title: "Fjernvarme", text: "Tilslutning og udskiftning af units." },
    { title: "Blik & tag", text: "Tagrender, inddækninger og zinkarbejde." },
    { title: "Utætheder", text: "Vi finder lækagen og udbedrer den." },
    { title: "Døgnvagt", text: "Hjælp ved akutte vandskader." },
  ],
  restaurant: [
    { title: "Frokost", text: "Frokostretter fra vores køkken." },
    { title: "Aftenmenu", text: "Menu med årstidens råvarer." },
    { title: "Selskaber", text: "Lukkede arrangementer og fester." },
    { title: "Takeaway", text: "Bestil og hent maden selv." },
    { title: "Brunch", text: "Brunch i weekenden." },
    { title: "Catering", text: "Mad leveret til jeres arrangement." },
    { title: "Kaffe & kage", text: "Hjemmebag og god kaffe hele dagen." },
  ],
  rengoering: [
    { title: "Privat rengøring", text: "Fast rengøring i jeres hjem." },
    { title: "Erhvervsrengøring", text: "Kontorer, klinikker og butikker." },
    { title: "Flytterengøring", text: "Grundig rengøring ved fraflytning." },
    { title: "Vinduespudsning", text: "Rene vinduer inde og ude." },
    { title: "Hovedrengøring", text: "Fra gulv til loft, én gang grundigt." },
    { title: "Trappevask", text: "Fast rengøring af opgange." },
  ],
  skoenhed: [
    { title: "Klip", text: "Klip til dame, herre og børn." },
    { title: "Farvning & striber", text: "Farve, striber og balayage med rådgivning." },
    { title: "Herreklip", text: "Klip, fade og skægtrimning." },
    { title: "Opsætning", text: "Opsætning til bryllup og fest." },
    { title: "Bryn & vipper", text: "Farvning, laminering og forming." },
    { title: "Ansigtsbehandling", text: "Rens, peeling og massage." },
    { title: "Negle", text: "Manicure, pedicure og gelénegle." },
    { title: "Massage", text: "Afslappende og behandlende massage." },
  ],
  fitness: [
    { title: "Personlig træning", text: "Træning tilpasset jeres mål." },
    { title: "Holdtræning", text: "Træning sammen med andre." },
    { title: "Kostvejledning", text: "Hjælp til sund og realistisk kost." },
    { title: "Online coaching", text: "Programmer og opfølgning online." },
    { title: "Yoga & mobilitet", text: "Styrke, smidighed og ro." },
    { title: "Genoptræning", text: "Tilbage i form efter skader." },
  ],
  konsulent: [
    { title: "Strategi", text: "Klare prioriteter og en plan, der kan føres ud i livet." },
    { title: "Økonomi & regnskab", text: "Overblik over tal, budget og regnskab." },
    { title: "Ledelsessparring", text: "Fortrolig sparring for ejere og ledere." },
    { title: "Jura", text: "Rådgivning om aftaler og regler." },
    { title: "Marketing", text: "Flere kunder gennem de rette kanaler." },
    { title: "IT & digitalisering", text: "Systemer, der gør hverdagen lettere." },
  ],
  byggeri: [
    { title: "Renovering", text: "Køkken, bad, vinduer og tag." },
    { title: "Nybyg & tilbygning", text: "Fra fundament til tag." },
    { title: "Tømrerarbejde", text: "Døre, vinduer, gulve og terrasser." },
    { title: "Murerarbejde", text: "Mur, puds, fliser og facader." },
    { title: "Maler", text: "Maling inde og ude." },
    { title: "Tag", text: "Nyt tag, reparation og efterisolering." },
    { title: "Totalentreprise", text: "Én kontakt, vi koordinerer alle fag." },
  ],
  andet: [],
};

// Words people type when searching for their trade, mapped to our industries.
export const INDUSTRY_WORDS: Record<IndustryId, string[]> = {
  elektriker: ["el", "elektriker", "elinstallatør", "solceller", "ladestander"],
  vvs: ["vvs", "blikkenslager", "smed", "varmepumpe", "kloak", "vand"],
  restaurant: ["restaurant", "café", "cafe", "bar", "bageri", "pizzeria", "kantine", "catering", "mad"],
  rengoering: ["rengøring", "vinduespudser", "rengøringsfirma", "facility"],
  skoenhed: ["frisør", "barber", "skønhed", "kosmetolog", "negle", "massør", "massage", "spa", "vipper", "tatovør", "klinik"],
  fitness: ["fitness", "træner", "personlig træner", "yoga", "pilates", "crossfit", "fysioterapeut", "træning"],
  konsulent: ["konsulent", "rådgiver", "revisor", "bogholder", "advokat", "coach", "marketing", "it"],
  byggeri: ["tømrer", "murer", "maler", "snedker", "byggefirma", "håndværker", "tag", "gulv", "anlæg", "brolægger"],
  andet: [],
};
