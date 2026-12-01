// The wizard's trades: first a broad area (Bygge & Anlæg, Sundhed …), then the trade itself
// (Tømrer, Fysioterapeut …). Each trade borrows the template, design and standard copy of
// one of the base industries, and brings its own words for search, a photo-bank query
// and the services it usually offers (they become the site's services; all can be edited).
import type { IndustryId } from "@/lib/site";

export interface TradeCategory {
  id: string;
  label: string;
  // English search for its photo in the photo bank.
  q: string;
}

export interface Trade {
  id: string;
  label: string;
  category: string;
  base: IndustryId;
  q: string;
  // Other words people search for it with.
  words: string[];
  services: string[];
}

export const CATEGORIES: TradeCategory[] = [
  { id: "bygge", label: "Bygge & Anlæg", q: "construction site house" },
  { id: "handel", label: "Handel & E-handel", q: "small shop interior" },
  { id: "it", label: "IT, Digitalisering & Tech", q: "software developers office" },
  { id: "kreativ", label: "Kreative erhverv & Medier", q: "photo studio creative" },
  { id: "landbrug", label: "Landbrug, Skovbrug & Fiskeri", q: "tractor field farm" },
  { id: "oplevelse", label: "Mad, Oplevelse & Turisme", q: "cozy cafe interior" },
  { id: "raadgivning", label: "Rådgivning, Finans & Jura", q: "advisor meeting office" },
  { id: "sundhed", label: "Sundhed & Personlig pleje", q: "physiotherapy clinic" },
  { id: "transport", label: "Transport, Bil & Service", q: "delivery van courier" },
  { id: "undervisning", label: "Undervisning & Træning", q: "workshop classroom" },
  { id: "andet", label: "Andet", q: "small business owner" },
];

// [id, label, base, photo query, search words, services]
type Row = [string, string, IndustryId, string, string, string];

const ROWS: Record<string, Row[]> = {
  bygge: [
    ["toemrer", "Tømrer", "byggeri", "carpenter woodwork", "snedker træ tag vinduer døre", "Tagarbejde|Vinduer og døre|Tilbygning|Terrasser|Renovering|Gulve"],
    ["murer", "Murer", "byggeri", "bricklayer", "murerarbejde flise puds", "Murerarbejde|Flisearbejde|Facaderenovering|Badeværelser|Pudsning"],
    ["maler", "Maler", "byggeri", "house painter", "malerfirma tapet spartel", "Indvendig maling|Udvendig maling|Tapetsering|Spartling|Facademaling"],
    ["elektriker", "Elektriker", "elektriker", "electrician", "el elinstallatør strøm lys", "El-installationer|Fejlfinding|Elbil-ladere|Belysning|Tavleskift|Smart home"],
    ["vvs", "VVS-installatør", "vvs", "plumber", "blikkenslager vand varme rør bad", "Badeværelser|Varmepumper|Afløb og kloak|Service og reparation|Fjernvarme"],
    ["kloak", "Kloakmester", "vvs", "drain pipe work", "kloak afløb tv-inspektion", "Kloakarbejde|TV-inspektion|Rottespærre|Dræn|Separatkloakering"],
    ["tag", "Tagdækker", "byggeri", "roofer roof", "tag tagpap tegl", "Nyt tag|Tagreparation|Tagpap|Tagrender|Tagvinduer"],
    ["gulv", "Gulvlægger", "byggeri", "wooden floor installation", "gulv parket slibning", "Lægning af gulve|Gulvafslibning|Parket|Vinyl og laminat|Trapper"],
    ["snedker", "Snedker", "byggeri", "joiner workshop", "møbelsnedker køkken skabe", "Køkkener|Skabe og garderober|Specialmøbler|Trapper|Restaurering"],
    ["entreprenoer", "Entreprenør", "byggeri", "construction company", "byggefirma totalentreprise nybyg", "Nybyggeri|Tilbygning|Totalentreprise|Renovering|Projektstyring"],
    ["anlaegsgartner", "Anlægsgartner", "byggeri", "landscape gardener", "have belægning anlæg", "Haveanlæg|Belægning|Beplantning|Havevedligeholdelse|Hegn og plankeværk"],
    ["brolaegger", "Brolægger", "byggeri", "paving stones", "fliser belægning indkørsel", "Indkørsler|Terrasser|Stier|Kantsten|Omlægning"],
    ["smed", "Smed", "byggeri", "metal worker welding", "smedje stål svejsning", "Trapper og gelændere|Stålkonstruktioner|Porte|Svejsning|Reparationer"],
    ["glarmester", "Glarmester", "byggeri", "glass window glazier", "glas ruder spejle", "Termoruder|Glasvægge|Spejle|Glasreparation|Brusevægge"],
    ["isolering", "Isolering", "byggeri", "insulation attic", "efterisolering loft hulmur", "Loftisolering|Hulmursisolering|Gulvisolering|Energiråd"],
    ["laasesmed", "Låsesmed", "byggeri", "locksmith", "lås nøgle dør", "Døroplukning|Låseskift|Nøgler|Sikringsanalyse|Døgnvagt"],
    ["vinduer", "Vinduer & døre", "byggeri", "window installation", "vinduesmontør døre udskiftning", "Nye vinduer|Hoveddøre|Terrassedøre|Udskiftning|Service"],
    ["energi", "Energirådgiver", "konsulent", "energy audit house", "energimærke energirådgivning", "Energimærkning|Energitjek|Rådgivning om varme|Tilskud"],
  ],
  handel: [
    ["toejbutik", "Tøjbutik", "andet", "clothing boutique", "tøj mode fashion", "Damer|Herrer|Børn|Tilbehør|Personlig styling"],
    ["blomster", "Blomsterhandler", "andet", "florist shop", "blomster buketter binderi", "Buketter|Bryllup|Begravelse|Abonnement|Levering"],
    ["guldsmed", "Guldsmed", "andet", "jewelry workshop", "smykker ringe vielsesringe", "Vielsesringe|Smykker|Reparation|Omforarbejdning|Gravering"],
    ["cykel", "Cykelhandler", "andet", "bicycle shop", "cykler værksted elcykel", "Cykler|Elcykler|Værksted|Service|Udlejning"],
    ["moebler", "Møbel- og interiørbutik", "andet", "furniture store interior", "møbler interiør boligindretning", "Møbler|Belysning|Tekstiler|Indretningshjælp|Levering"],
    ["dyrehandel", "Dyrehandel", "andet", "pet shop", "foder dyr kæledyr", "Foder|Tilbehør|Rådgivning|Levering"],
    ["webshop", "Webshop", "andet", "online shop packaging", "netbutik e-handel", "Produkter|Fri fragt|Returnering|Kundeservice"],
    ["vin", "Vinhandel", "andet", "wine shop", "vin spiritus smagning", "Vine|Spiritus|Smagninger|Gaver|Firmagaver"],
    ["delikatesse", "Delikatesse", "andet", "delicatessen shop", "specialiteter ost kaffe", "Specialiteter|Gavekurve|Ost|Kaffe og te|Catering"],
    ["genbrug", "Genbrugsbutik", "andet", "vintage second hand store", "second hand vintage loppe", "Tøj|Møbler|Ting og sager|Indlevering"],
    ["boghandel", "Boghandel", "andet", "bookstore", "bøger papir", "Bøger|Papir og kontor|Bestilling|Arrangementer"],
    ["isenkraemmer", "Isenkræmmer", "andet", "hardware store", "værktøj køkkenudstyr", "Køkken|Værktøj|Have|Gaver"],
  ],
  it: [
    ["webbureau", "Webbureau", "konsulent", "web design agency", "hjemmesider webdesign", "Hjemmesider|Webshops|SEO|Vedligeholdelse|Hosting"],
    ["it-support", "IT-support", "konsulent", "it support technician", "it hjælp netværk computer", "IT-support|Netværk|Backup|Opsætning af pc'er|Microsoft 365"],
    ["udvikler", "Softwareudvikler", "konsulent", "software developer laptop", "programmør udvikling apps", "Softwareudvikling|Apps|Integrationer|Vedligeholdelse"],
    ["marketing", "Marketingbureau", "konsulent", "marketing team meeting", "markedsføring annoncering sociale medier", "Sociale medier|Google Ads|Indhold|Strategi|Nyhedsbreve"],
    ["seo", "SEO-konsulent", "konsulent", "seo analytics laptop", "søgemaskineoptimering google", "SEO|Lokal SEO|Teknisk SEO|Indhold|Rapporter"],
    ["it-sikkerhed", "IT-sikkerhed", "konsulent", "cyber security", "sikkerhed gdpr", "Sikkerhedstjek|Rådgivning|GDPR|Kurser|Overvågning"],
    ["data", "Data & AI-konsulent", "konsulent", "data analytics dashboard", "data ai automatisering", "Dataanalyse|AI-løsninger|Automatisering|Dashboards"],
    ["pc-reparation", "Computerreparation", "konsulent", "computer repair", "pc mac reparation telefon", "Reparation|Skærmskift|Datagendannelse|Opgradering"],
  ],
  kreativ: [
    ["fotograf", "Fotograf", "andet", "photographer camera studio", "foto portræt bryllup", "Bryllup|Portrætter|Erhverv|Produktfoto|Familie"],
    ["videograf", "Videograf", "andet", "videographer camera", "video film produktion", "Virksomhedsfilm|Bryllupsfilm|Sociale medier|Droneoptagelser"],
    ["grafiker", "Grafisk designer", "konsulent", "graphic designer desk", "design logo grafik", "Logo|Visuel identitet|Tryksager|Emballage|Illustration"],
    ["arkitekt", "Arkitekt", "konsulent", "architect drawing plans", "tegning byggetilladelse", "Tegninger|Byggetilladelse|Tilbygning|Nybyg|Rådgivning"],
    ["indretning", "Indretningsarkitekt", "konsulent", "interior designer living room", "indretning boligstyling", "Indretning|Boligstyling|Farverådgivning|Erhvervsindretning"],
    ["musiker", "Musiker / band", "andet", "live band stage", "band musik koncert", "Bryllup|Fest|Firmafest|Koncerter"],
    ["dj", "DJ", "andet", "dj party", "dj musik fest", "Bryllup|Fødselsdage|Firmafest|Lys og lyd"],
    ["kunstner", "Kunstner", "andet", "artist painting studio", "kunst maleri galleri", "Malerier|Bestillingsværker|Udstillinger|Workshops"],
    ["tekstforfatter", "Tekstforfatter", "konsulent", "writer laptop coffee", "tekster copywriter", "Hjemmesidetekster|Annoncer|Nyhedsbreve|Korrektur"],
    ["event", "Eventplanlægger", "andet", "event planning decoration", "event fest bryllupsplanlægger", "Bryllupper|Firmaevents|Fester|Koordinering"],
    ["skraedder", "Skrædder & syning", "andet", "tailor sewing", "syning ændring tøj", "Ændring af tøj|Syning|Reparationer|Gardiner"],
  ],
  landbrug: [
    ["landmand", "Landbrug", "andet", "farm tractor field", "landmand gård", "Planteavl|Husdyr|Maskinarbejde|Salg fra gården"],
    ["gaardbutik", "Gårdbutik", "andet", "farm shop vegetables", "grøntsager æg kød fra gården", "Grøntsager|Æg|Kød|Sæsonvarer"],
    ["maskinstation", "Maskinstation", "andet", "agricultural machinery", "entreprenør landbrug maskiner", "Høst|Jordbearbejdning|Gylle|Snerydning|Transport"],
    ["skov", "Skovarbejde & træfældning", "byggeri", "tree felling forest", "træfældning skovejer beskæring", "Træfældning|Beskæring|Stubfræsning|Brænde"],
    ["gartneri", "Gartneri", "andet", "greenhouse plants", "planteskole planter", "Planter|Grøntsager|Blomster|Rådgivning"],
    ["fiskeri", "Fiskeri", "andet", "fishing boat harbor", "fisker fisk havn", "Frisk fisk|Salg fra båden|Fisketure"],
    ["hest", "Hestepension & rideskole", "andet", "horse stable", "heste ridning opstaldning", "Opstaldning|Rideundervisning|Ture|Træning af heste"],
  ],
  oplevelse: [
    ["restaurant", "Restaurant", "restaurant", "restaurant interior", "spisested middag frokost", "Frokost|Aftenmenu|Selskaber|Takeaway|Catering"],
    ["cafe", "Café", "restaurant", "cozy cafe", "kaffe brunch kage", "Brunch|Kaffe|Kage|Frokost|Takeaway"],
    ["bager", "Bager", "restaurant", "bakery bread", "bageri brød kager", "Brød|Kager|Lagkager|Morgenmad|Bestilling"],
    ["pizzeria", "Pizzeria", "restaurant", "pizza oven", "pizza takeaway", "Pizza|Takeaway|Levering|Pasta"],
    ["catering", "Catering", "restaurant", "catering buffet", "mad ud af huset selskab", "Selskaber|Firmafrokost|Buffet|Bryllup"],
    ["bar", "Bar & vinbar", "restaurant", "cocktail bar", "bar cocktails vin", "Cocktails|Vin|Events|Lukkede selskaber"],
    ["foodtruck", "Food truck", "restaurant", "food truck", "streetfood mad på hjul", "Streetfood|Events|Bryllup|Firmafest"],
    ["hotel", "Hotel", "andet", "hotel room", "overnatning værelser", "Værelser|Morgenmad|Møder|Selskaber"],
    ["bnb", "Bed & breakfast", "andet", "bed and breakfast room", "b&b overnatning", "Værelser|Morgenmad|Ophold|Gavekort"],
    ["ferie", "Ferieudlejning", "andet", "holiday cottage", "sommerhus udlejning", "Sommerhuse|Lejligheder|Weekendophold"],
    ["oplevelser", "Oplevelser & aktiviteter", "andet", "group activity outdoor", "escape room aktiviteter teambuilding", "Teambuilding|Fødselsdage|Polterabend|Gavekort"],
    ["bryggeri", "Bryggeri & destilleri", "restaurant", "craft brewery", "øl mikrobryggeri gin", "Øl|Smagninger|Rundvisning|Firmagaver"],
    ["selskabslokaler", "Selskabslokaler", "restaurant", "event venue tables", "lokaler fest bryllup", "Bryllup|Konfirmation|Firmafest|Mindehøjtidelighed"],
  ],
  raadgivning: [
    ["revisor", "Revisor", "konsulent", "accountant office", "revision regnskab", "Årsregnskab|Revision|Skat|Rådgivning|Bogføring"],
    ["bogholder", "Bogholder", "konsulent", "bookkeeping desk", "bogføring moms løn", "Bogføring|Moms|Løn|Årsafslutning"],
    ["advokat", "Advokat", "konsulent", "lawyer office", "jura kontrakter", "Erhvervsret|Familieret|Bolighandel|Arv og testamente|Kontrakter"],
    ["ejendomsmaegler", "Ejendomsmægler", "konsulent", "real estate agent house", "bolig salg mægler", "Salg af bolig|Vurdering|Udlejning|Erhvervsejendomme"],
    ["forsikring", "Forsikringsmægler", "konsulent", "insurance advisor", "forsikring rådgivning", "Erhvervsforsikring|Privat|Gennemgang|Skader"],
    ["virksomhedsraadgiver", "Virksomhedsrådgiver", "konsulent", "business consultant meeting", "strategi rådgivning ledelse", "Strategi|Ledelse|Økonomi|Vækst|Sparring"],
    ["coach", "Coach", "konsulent", "coaching session", "life coach karriere", "Personlig coaching|Karriere|Ledere|Teams"],
    ["hr", "HR-konsulent", "konsulent", "hr interview", "rekruttering personale", "Rekruttering|HR-rådgivning|Trivsel|Kontrakter"],
    ["finans", "Finansiel rådgiver", "konsulent", "financial advisor", "investering pension økonomi", "Investering|Pension|Privatøkonomi|Lån"],
    ["oversaetter", "Oversætter", "konsulent", "translator books", "oversættelse tolk", "Oversættelse|Korrektur|Tolkning|Juridiske tekster"],
  ],
  sundhed: [
    ["dyrlaege", "Dyrlæge", "andet", "veterinarian dog", "dyreklinik kæledyr", "Vaccination|Sundhedstjek|Operation|Tandpleje|Akut hjælp"],
    ["fodterapeut", "Fodterapeut", "skoenhed", "podiatrist foot care", "fødder fodpleje", "Fodbehandling|Indlæg|Nedgroede negle|Diabetesfødder"],
    ["frisoer", "Frisør", "skoenhed", "hair salon", "frisørsalon klip hår barber", "Dameklip|Herreklip|Farve|Børneklip|Bryllupsfrisure"],
    ["barber", "Barber", "skoenhed", "barber shop", "barbering skæg herrefrisør", "Herreklip|Skægtrim|Barbering|Børneklip"],
    ["fysioterapeut", "Fysioterapeut", "fitness", "physiotherapist treatment", "fysioterapi genoptræning skade", "Behandling|Genoptræning|Træning|Sportsskader|Holdtræning"],
    ["kiropraktor", "Kiropraktor", "skoenhed", "chiropractor", "ryg nakke behandling", "Ryg|Nakke|Hovedpine|Gravide|Børn"],
    ["klinik", "Klinik / behandler", "skoenhed", "treatment room clinic", "behandling terapi alternativ", "Behandling|Konsultation|Forløb|Gavekort"],
    ["kosmetolog", "Kosmetolog", "skoenhed", "facial treatment", "ansigtsbehandling hudpleje", "Ansigtsbehandling|Hudpleje|Voksbehandling|Makeup"],
    ["massoer", "Massør", "skoenhed", "massage room", "massage wellness", "Massage|Sportsmassage|Afspænding|Gavekort"],
    ["negle", "Negletekniker", "skoenhed", "nail technician", "negle manicure gele", "Gelenegle|Manicure|Pedicure|Negle-art"],
    ["vipper", "Vipper & bryn", "skoenhed", "lash extensions", "vippeextensions bryn", "Vippeextensions|Lashlift|Bryn|Farvning"],
    ["optiker", "Optiker", "andet", "optician glasses", "briller kontaktlinser synsprøve", "Synsprøve|Briller|Kontaktlinser|Solbriller"],
    ["psykolog", "Psykolog", "konsulent", "therapy session", "terapi samtale angst stress", "Samtaleforløb|Stress og angst|Parterapi|Online"],
    ["tandlaege", "Tandlæge", "andet", "dentist", "tandklinik tænder", "Undersøgelse|Tandrens|Fyldninger|Implantater|Børn"],
    ["tatovoer", "Tatovør", "skoenhed", "tattoo artist", "tatovering", "Tatoveringer|Cover-up|Konsultation|Gavekort"],
    ["spa", "Spa & wellness", "skoenhed", "spa wellness", "wellness sauna", "Spa-ophold|Massage|Ansigtsbehandling|Gavekort"],
    ["zoneterapeut", "Zoneterapeut", "skoenhed", "reflexology", "zoneterapi akupunktur", "Zoneterapi|Akupunktur|Afspænding"],
    ["diaetist", "Diætist & kostvejleder", "fitness", "nutritionist healthy food", "kost ernæring vægttab", "Kostvejledning|Vægttab|Forløb|Sportsernæring"],
    ["laege", "Lægeklinik", "andet", "doctor clinic", "læge konsultation", "Konsultation|Vaccination|Helbredsundersøgelse"],
    ["hundefrisoer", "Hundefrisør", "skoenhed", "dog grooming", "hund pels trimning", "Klip|Bad|Trimning|Klovklip"],
  ],
  transport: [
    ["vognmand", "Vognmand", "andet", "truck logistics", "transport lastbil", "Transport|Containere|Kørsel|Lager"],
    ["flytte", "Flyttefirma", "rengoering", "movers boxes", "flytning flyttemand", "Privatflytning|Erhvervsflytning|Pakning|Opbevaring"],
    ["taxa", "Taxa & kørsel", "andet", "taxi car", "taxi bus kørsel", "Taxi|Lufthavnskørsel|Bus|Fest-kørsel"],
    ["kurer", "Kurér & bud", "andet", "courier delivery", "bud levering pakker", "Budkørsel|Pakker|Ekspres|Faste ruter"],
    ["autovaerksted", "Autoværksted", "andet", "car mechanic garage", "bilværksted mekaniker service syn", "Service|Reparation|Syn|Dæk|Aircondition"],
    ["autolakering", "Autolakerer & pladesmed", "andet", "car paint shop", "lakering skader bil", "Lakering|Pladearbejde|Skader|Polering"],
    ["bilforhandler", "Bilforhandler", "andet", "car dealership", "biler brugte biler", "Brugte biler|Finansiering|Byttebil|Service"],
    ["daek", "Dækcenter", "andet", "tire change", "dæk fælge hjulskift", "Dækskift|Dækhotel|Fælge|Afbalancering"],
    ["rengoering", "Rengøringsfirma", "rengoering", "cleaning service", "rengøring erhverv privat", "Privat rengøring|Erhvervsrengøring|Flytterengøring|Hovedrengøring"],
    ["vinduespudser", "Vinduespudser", "rengoering", "window cleaning", "vinduespudsning", "Vinduespudsning|Erhverv|Privat|Algerens"],
    ["skadeservice", "Skadeservice", "rengoering", "water damage", "vandskade brandskade", "Vandskade|Brandskade|Affugtning|Skimmel"],
    ["skadedyr", "Skadedyrsbekæmpelse", "andet", "pest control", "rotter mus insekter", "Rotter og mus|Insekter|Forebyggelse|Rottespærre"],
    ["havemand", "Havemand & haveservice", "byggeri", "gardener lawn", "havearbejde græsslåning hækklipning", "Græsslåning|Hækklipning|Ukrudt|Snerydning"],
    ["renseri", "Renseri", "andet", "dry cleaning", "rens vask", "Rens|Vask|Skjorteservice|Reparation"],
    ["hundepasser", "Hundepasser", "andet", "dog walker", "hundelufter dagpleje hund", "Hundeluftning|Dagpasning|Pasning|Hundetræning"],
  ],
  undervisning: [
    ["pt", "Personlig træner", "fitness", "personal trainer gym", "pt træning", "Personlig træning|Kostvejledning|Forløb|Holdtræning"],
    ["fitnesscenter", "Fitnesscenter", "fitness", "gym", "fitness motion", "Medlemskab|Holdtræning|Personlig træning|Prøvetime"],
    ["yoga", "Yoga & pilates", "fitness", "yoga class", "yogalærer pilates meditation", "Hold|Begyndere|Privattimer|Workshops"],
    ["dans", "Danseskole", "fitness", "dance class", "dans danseundervisning", "Børnedans|Pardans|Hold|Bryllupsdans"],
    ["kampsport", "Kampsport", "fitness", "martial arts", "karate boksning", "Hold|Børn|Selvforsvar|Prøvetime"],
    ["koereskole", "Køreskole", "andet", "driving lesson car", "kørekort", "Kørekort til bil|Motorcykel|Teori|Køretimer"],
    ["musikundervisning", "Musikundervisning", "andet", "music lesson piano", "klaver guitar sang", "Klaver|Guitar|Sang|Børn"],
    ["sprog", "Sprogskole", "konsulent", "language class", "sprog dansk engelsk", "Hold|Privat|Erhverv|Online"],
    ["lektiehjaelp", "Lektiehjælp", "konsulent", "tutoring student", "lektier tutor", "Matematik|Dansk|Eksamen|Online"],
    ["kurser", "Kurser & workshops", "konsulent", "workshop people", "kursus efteruddannelse", "Kurser|Workshops|Foredrag|Firmakurser"],
    ["hundetraener", "Hundetræner", "andet", "dog training", "hvalpetræning hundeskole", "Hvalpehold|Lydighed|Privattimer|Adfærd"],
    ["svoemmeskole", "Svømmeskole", "fitness", "swimming lesson", "svømning børn", "Babysvømning|Børnehold|Voksne|Privattimer"],
  ],
  andet: [],
};

export const TRADES: Trade[] = Object.entries(ROWS).flatMap(([category, rows]) =>
  rows.map(([id, label, base, q, words, services]) => ({ id, label, category, base, q, words: words.split(" "), services: services.split("|") })),
);

export const tradeById = (id: string | undefined) => (id ? TRADES.find((t) => t.id === id) : undefined);
export const tradesIn = (category: string) => TRADES.filter((t) => t.category === category);

// Search on name and words; "frisør" also finds Barber and Hundefrisør, "vvs" finds VVS-installatør.
export function searchTrades(term: string): Trade[] {
  const q = term.trim().toLowerCase();
  if (q.length < 2) return [];
  const score = (t: Trade) => {
    const label = t.label.toLowerCase();
    if (label === q) return 0;
    if (label.startsWith(q)) return 1;
    if (label.includes(q)) return 2;
    // "frisøren" finds "frisør", but "barber" does not find "bar".
    if ([label, ...t.words].some((w) => w.startsWith(q) || (w.length >= 4 && q.startsWith(w) && q.length - w.length <= 2))) return 3;
    if (t.services.some((s) => s.toLowerCase().includes(q))) return 4;
    return 9;
  };
  return TRADES.map((t) => [t, score(t)] as const)
    .filter(([, s]) => s < 9)
    .sort((a, b) => a[1] - b[1] || a[0].label.localeCompare(b[0].label, "da"))
    .map(([t]) => t);
}
