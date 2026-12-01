// The editor's extra modules. Building the site is free; these only matter on a live,
// paid site, so they come with a plan (any plan).
export type ModuleId = "henvendelser" | "booking" | "google" | "kunder" | "funktioner";

export interface ModuleInfo {
  id: ModuleId;
  label: string;
  pitch: string;
  points: string[];
}

export const MODULES: ModuleInfo[] = [
  { id: "henvendelser", label: "Henvendelser", pitch: "Få beskeder fra kunderne samlet ét sted, med besked på mail.", points: ["Kontaktformular, der virker på jeres udgivne side", "Alle beskeder samlet i portalen", "Besked på mail, hver gang nogen skriver"] },
  { id: "booking", label: "Booking", pitch: "Lad kunderne bestille tid direkte på jeres side.", points: ["Kunderne vælger ydelse, medarbejder, dag og tid", "Tiden er booket med det samme, uden dobbeltbookinger", "Bekræftelse og påmindelse på mail, og besked til jer"] },
  { id: "google", label: "Google", pitch: "Bliv fundet i Google, og se hvem der finder jer.", points: ["SEO-tjek med score og konkrete råd, der opdateres, mens du retter", "Søgeord, forhåndsvisning i Google og beskrivelser af billeder", "Statistik: besøgende, hvor de kommer fra, og hvor mange der ringer eller booker"] },
  { id: "kunder", label: "Få flere kunder", pitch: "Værktøjer, der skaffer nye kunder, når siden er live.", points: ["Bed tilfredse kunder om en anmeldelse via link eller QR-kode", "Færdige opslag til Facebook og Instagram", "Tips til, hvad der får flere til at tage kontakt"] },
  { id: "funktioner", label: "Funktioner", pitch: "Slå ekstra funktioner til, når I har brug for dem.", points: ["Chat- eller WhatsApp-knap", "Tilmelding til nyhedsbrev", "Statistik over besøg"] },
];

export const moduleInfo = (id: ModuleId) => MODULES.find((m) => m.id === id)!;

// Every paying customer gets every module, whatever the plan; plans differ only in how many
// sites they allow. (A `modules` list saved on older plans is ignored.)
export function planModules(plan: { id: string } | undefined): ModuleId[] {
  if (!plan) return [];
  return MODULES.map((m) => m.id);
}
