// The four personality axes a customer places their business on (0..1 each).
export interface Persona {
  modern: number;
  playful: number;
  expressive: number;
  premium: number;
}

export const PERSONA_AXES: { key: keyof Persona; low: string; high: string }[] = [
  { key: "modern", low: "Klassisk", high: "Moderne" },
  { key: "playful", low: "Seriøs", high: "Legende" },
  { key: "expressive", low: "Afdæmpet", high: "Markant" },
  { key: "premium", low: "Folkelig", high: "Eksklusiv" },
];

export const NEUTRAL_PERSONA: Persona = {
  modern: 0.5,
  playful: 0.5,
  expressive: 0.5,
  premium: 0.5,
};

export function personaFit(fit: Partial<Persona>, persona: Persona): number {
  const keys = (Object.keys(persona) as (keyof Persona)[]).filter((k) => fit[k] !== undefined);
  if (!keys.length) return 0.5;
  return 1 - keys.reduce((s, k) => s + Math.abs((fit[k] ?? 0) - persona[k]), 0) / keys.length;
}
