// Named designs, like a template gallery, built from the design DNA: each one
// fixes the genes that give it its character and lets the rest (hue, details) follow
// the customer, so two salons choosing "Lumo" still don't look identical.
import { geneValue, sampleDesign, type Candidate, type Design, type DesignInput, type Gene } from "./dna";
import { NEUTRAL_PERSONA } from "./persona";

export type PresetTag = "lys" | "moerk" | "stort-billede" | "flere-billeder" | "formular";
export const PRESET_FILTERS: { id: PresetTag | "alle"; label: string }[] = [
  { id: "alle", label: "Alle designs" },
  { id: "lys", label: "Lyst og enkelt" },
  { id: "moerk", label: "Mørkt" },
  { id: "stort-billede", label: "Stort billede" },
  { id: "flere-billeder", label: "Flere billeder" },
  { id: "formular", label: "Med formular" },
];

export interface DesignPreset {
  id: string;
  name: string;
  text: string;
  tags: PresetTag[];
  genes: Partial<Record<Gene, string>>;
}

export const PRESETS: DesignPreset[] = [
  { id: "lumo", name: "Lumo", text: "Lyst og imødekommende, med billedgalleri", tags: ["lys", "flere-billeder"], genes: { palette: "papir", heroLayout: "collage", servicesLayout: "cards", font: "dmserif_dmsans", shape: "round", elevation: "shadow", reviewsLayout: "featured", divider: "curve", navLayout: "floating", density: "balanced", align: "left" } },
  { id: "nira", name: "Nira", text: "Moderne, med stort billede i jeres farve", tags: ["lys", "stort-billede"], genes: { palette: "monokrom", heroLayout: "full", servicesLayout: "numbered", font: "outfit", shape: "round", elevation: "flat", reviewsLayout: "featured", navLayout: "floating", align: "left" } },
  { id: "nola", name: "Nola", text: "Enkelt og luftigt", tags: ["lys"], genes: { palette: "papir", heroLayout: "centered", servicesLayout: "columns", font: "worksans", shape: "soft", elevation: "outline", density: "airy", align: "center", reviewsLayout: "grid", divider: "curve", navLayout: "centered" } },
  { id: "noma", name: "Noma", text: "Roligt og jordnært", tags: ["lys"], genes: { palette: "jordnaer", heroLayout: "split", servicesLayout: "columns", font: "libre_karla", shape: "sharp", elevation: "flat", density: "airy", align: "left", reviewsLayout: "featured", navLayout: "bar" } },
  { id: "aura", name: "Aura", text: "Mørkt, markant og selvsikkert", tags: ["moerk"], genes: { palette: "natten", heroLayout: "giant", servicesLayout: "bento", font: "syne_manrope", shape: "sharp", elevation: "outline", headCase: "upper", reviewsLayout: "grid", divider: "none", navLayout: "floating" } },
  { id: "nova", name: "Nova", text: "Mørkt og eksklusivt, med stort billede", tags: ["moerk", "stort-billede"], genes: { palette: "dybde", heroLayout: "full", servicesLayout: "cards", font: "playfair_source", shape: "soft", elevation: "shadow", align: "center", reviewsLayout: "featured", navLayout: "centered" } },
  { id: "sora", name: "Sora", text: "Let og legende, med svævende billeder", tags: ["lys", "flere-billeder"], genes: { palette: "pastel", heroLayout: "collage", servicesLayout: "bento", font: "bricolage_hanken", shape: "pill", elevation: "shadow", reviewsLayout: "carousel", divider: "wave", navLayout: "floating" } },
  { id: "onda", name: "Onda", text: "Varmt og venligt, med bløde former", tags: ["lys"], genes: { palette: "terrakotta", heroLayout: "blob", servicesLayout: "cards", font: "rubik_nunito", shape: "pill", elevation: "shadow", art: "blobs", reviewsLayout: "carousel", divider: "wave", navLayout: "topbar" } },
  { id: "vero", name: "Vero", text: "Klassisk og troværdigt", tags: ["lys"], genes: { palette: "papir", heroLayout: "editorial", servicesLayout: "numbered", font: "fraunces_inter", shape: "sharp", elevation: "outline", reviewsLayout: "featured", navLayout: "centered" } },
  { id: "nivo", name: "Nivo", text: "Skarpt og moderne, ydelser som kort", tags: ["lys"], genes: { palette: "komplementaer", heroLayout: "split", servicesLayout: "bento", font: "spacegrotesk_plex", shape: "soft", elevation: "brutal", art: "geometric", reviewsLayout: "carousel", divider: "none", navLayout: "topbar" } },
  { id: "luma", name: "Luma", text: "Mørkt og elegant", tags: ["moerk"], genes: { palette: "natten", heroLayout: "editorial", servicesLayout: "zigzag", font: "cormorant_lato", shape: "soft", elevation: "flat", reviewsLayout: "carousel", divider: "curve", navLayout: "topbar", align: "left" } },
  { id: "vela", name: "Vela", text: "Effektivt, med tilbudsformular øverst", tags: ["lys", "stort-billede", "formular"], genes: { palette: "monokrom", heroLayout: "form", servicesLayout: "bento", font: "outfit", shape: "round", elevation: "shadow", reviewsLayout: "carousel", divider: "wave", navLayout: "topbar" } },
  { id: "miro", name: "Miro", text: "Kraftfuldt, med billedmosaik", tags: ["lys", "flere-billeder"], genes: { palette: "signal", heroLayout: "mosaic", servicesLayout: "zigzag", font: "archivo", headCase: "upper", shape: "sharp", elevation: "brutal", reviewsLayout: "grid", navLayout: "bar" } },
];

export const presetById = (id: string | undefined) => PRESETS.find((p) => p.id === id);

// The preset's design for this customer. Different seeds give variations of the same design.
export function presetDesign(p: DesignPreset, input: DesignInput, seed: string): Candidate {
  return sampleDesign({ ...input, persona: input.persona ?? NEUTRAL_PERSONA }, `${seed}|${p.id}`, p.genes);
}

// The named design a site's theme currently follows, if any (all of the preset's genes match).
export function presetOf(theme: Design): DesignPreset | undefined {
  return PRESETS.find((p) => (Object.entries(p.genes) as [Gene, string][]).every(([g, v]) => geneValue(theme, g) === v));
}
