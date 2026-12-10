import type { ConceptMeta, PcaMap, Readings, Sliders, Vec2 } from "../types/steering";

/**
 * Each level meter after steering. Also linear: a fader adds α_j·v̂_j, which moves channel c's
 * reading h·v̂_c by α_j·cos(v̂_j, v̂_c) (exactly α_c on its own channel, since ‖v̂‖ = 1).
 */
export function steeredReadings(start: Readings, sliders: Sliders, pcaMap: PcaMap): Readings {
  const out: Readings = {};
  for (const c of Object.keys(pcaMap.concepts)) {
    let r = start[c] ?? 0;
    for (const [j, a] of Object.entries(sliders)) {
      if (!a) continue;
      r += a * (j === c ? 1 : (pcaMap.direction_cosines?.[c]?.[j] ?? 0));
    }
    out[c] = r;
  }
  return out;
}

/** Projection is linear, so steering shifts the 2D point by sum(alpha_c * u_c). O(#concepts). */
export function steeredCoord(baseline: Vec2, sliders: Sliders, concepts: Record<string, ConceptMeta>): Vec2 {
  let [x, y] = baseline;
  for (const [c, a] of Object.entries(sliders)) {
    const u = concepts[c]?.projected_axis;
    if (!u || !a) continue;
    x += a * u[0];
    y += a * u[1];
  }
  return [x, y];
}

/** Full projection of a hidden state, for completeness: (h - mean) W^T. */
export function projectHidden(h: ArrayLike<number>, pca: PcaMap["pca"]): Vec2 {
  const [w0, w1] = pca.components;
  let x = 0;
  let y = 0;
  for (let i = 0; i < pca.mean.length; i++) {
    const d = h[i] - pca.mean[i];
    x += d * w0[i];
    y += d * w1[i];
  }
  return [x, y];
}

export function clampSlider(v: number, meta: ConceptMeta): number {
  return Math.min(meta.alpha_max, Math.max(meta.alpha_min, v));
}

export function zeroSliders(concepts: Record<string, ConceptMeta>): Sliders {
  return Object.fromEntries(Object.keys(concepts).map((c) => [c, 0]));
}

/** Distance between slider settings in units of each concept's alpha_max. */
export function sliderDistance(a: Sliders, b: Sliders, concepts: Record<string, ConceptMeta>): number {
  let s = 0;
  for (const [c, meta] of Object.entries(concepts)) {
    const d = ((a[c] ?? 0) - (b[c] ?? 0)) / (meta.alpha_max || 1);
    s += d * d;
  }
  return Math.sqrt(s);
}
