import type { ConceptMeta, Sliders } from "./types/steering";

/** Fractions of alpha_max. Must match PRESETS in ml/generate_demo_data.py. */
export const PRESET_FRACTIONS: { name: string; fractions: Sliders }[] = [
  { name: "Neutral", fractions: { conciseness: 0, humor: 0, technical_depth: 0 } },
  { name: "Terse Senior Eng", fractions: { conciseness: 0.8, humor: 0, technical_depth: 0.6 } },
  { name: "Sarcastic Comedian", fractions: { conciseness: 0, humor: 0.8, technical_depth: -0.3 } },
  { name: "Academic Deep-Dive", fractions: { conciseness: -0.6, humor: -0.3, technical_depth: 0.8 } },
];

export function resolvePresets(concepts: Record<string, ConceptMeta>): { name: string; sliders: Sliders }[] {
  return PRESET_FRACTIONS.map(({ name, fractions }) => ({
    name,
    sliders: Object.fromEntries(
      Object.entries(concepts).map(([c, m]) => {
        const raw = (fractions[c] ?? 0) * m.alpha_max;
        return [c, Math.round(Math.round(raw / m.step) * m.step * 100) / 100];
      }),
    ),
  }));
}
