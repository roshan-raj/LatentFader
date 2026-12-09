import type { ConceptMeta, PcaMap, Sliders } from "./types/steering";

/** Grease-pencil colour per channel. Unknown concepts fall back in order. */
const COLOR_BY_ID: Record<string, string> = {
  conciseness: "#f2c230",
  humor: "#e8573f",
  technical_depth: "#5d9df2",
};
const FALLBACK = ["#f2c230", "#e8573f", "#5d9df2", "#8fd17a"];

export function conceptColor(id: string, index: number): string {
  return COLOR_BY_ID[id] ?? FALLBACK[index % FALLBACK.length];
}

/** Short word used on tape and in the equation. */
const SHORT: Record<string, string> = { conciseness: "concise", humor: "humor", technical_depth: "tech" };
export const shortName = (id: string, m: ConceptMeta) => SHORT[id] ?? m.label.toLowerCase();

/**
 * How each direction was found, in the words of the contrast prompts in ml/datasets/*.jsonl.
 * pos/neg are the gist of the two system prompts; the counts come from the data.
 */
const CONTRAST: Record<string, { pos: string; neg: string }> = {
  conciseness: { pos: "answer in one blunt sentence", neg: "ramble with lots of tangents" },
  humor: { pos: "answer like a sarcastic stand-up comedian", neg: "stay completely serious and dry" },
  technical_depth: { pos: "write for specialists, full jargon", neg: "explain it to a five-year-old" },
};

export function contrastOf(id: string, m: ConceptMeta) {
  return CONTRAST[id] ?? { pos: m.max_label.toLowerCase(), neg: m.min_label.toLowerCase() };
}

/** Signed number with a real minus sign, no decimals unless needed. */
export function fmt(v: number, signed = true): string {
  const r = Math.round(v * 10) / 10;
  const abs = Math.abs(r);
  const s = Number.isInteger(abs) ? abs.toFixed(0) : abs.toFixed(1);
  if (r === 0) return "0";
  return r < 0 ? `−${s}` : signed ? `+${s}` : s;
}

/** Fraction of the range past which outputs start to fall apart (README: about 3/4). */
export const STABLE_FRACTION = 0.75;

/** The live note for the channel the visitor is touching: one sentence, which mentions the unstable zone when the fader is in it. */
export function faderNote(id: string, m: ConceptMeta, v: number, pcaMap: PcaMap): { head: string; body: string; unstable?: boolean } {
  const name = shortName(id, m);
  const c = contrastOf(id, m);
  if (v === 0) {
    return { head: `${name} at 0`, body: "Nothing added on this channel. The model answers the way it normally would." };
  }
  const norm = pcaMap.mean_residual_norm;
  const share = norm ? Math.round((Math.abs(v) / norm) * 100) : null;
  const toward = v > 0 ? `“${c.pos}”` : `“${c.neg}”`;
  const unstable = Math.abs(v) > m.alpha_max * STABLE_FRACTION;
  const body =
    `${v > 0 ? "Adding" : "Subtracting"} ${fmt(Math.abs(v), false)} units of the ${name} direction, ` +
    `pushing toward ${toward}` +
    (share != null ? `: a push ${share}% the size of the model's own state` : "") +
    (unstable ? ", deep in the hatched zone where answers start to fall apart." : ".");
  return { head: `${name} ${fmt(v)}`, body, unstable };
}

/** Plain summary for screen readers, announced once dragging settles. */
export function mixSummary(sliders: Sliders, concepts: Record<string, ConceptMeta>): string {
  const parts = Object.entries(concepts)
    .filter(([c]) => (sliders[c] ?? 0) !== 0)
    .map(([c, m]) => `${m.label} ${fmt(sliders[c])}`);
  return parts.length ? `Steering: ${parts.join(", ")}.` : "No steering. The model answers normally.";
}
