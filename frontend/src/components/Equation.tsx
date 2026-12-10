import { conceptColor, fmt, shortName } from "../explain";
import type { PcaMap, Readings, Sliders } from "../types/steering";
import Abliteration from "./Abliteration";

/**
 * h′ = h + α₁·v₁ + α₂·v₂ + α₃·v₃, filled with the visitor's numbers.
 * Each term carries its own plain-words gloss directly beneath it.
 */
export default function Equation({
  pcaMap,
  sliders,
  inspect,
  focus,
  start,
}: {
  pcaMap: PcaMap;
  sliders: Sliders;
  inspect: boolean;
  focus: string;
  start: Readings | null;
}) {
  const ids = Object.keys(pcaMap.concepts);
  const norm = pcaMap.mean_residual_norm;

  return (
    <section aria-labelledby="eq-h" className="space-y-3">
      <h2 id="eq-h" className="text-[15px] font-semibold text-ink">
        The whole trick is one addition
      </h2>
      <div>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-3 text-[20px] font-medium tracking-[-0.01em] text-ink">
          <Term sym="h′" gloss="what the model continues with" />
          <Op>=</Op>
          <Term
            sym="h"
            gloss={`its state for your prompt (${pcaMap.hidden_dim.toLocaleString()} numbers)`}
            math={inspect && norm ? `‖h‖ ≈ ${norm.toFixed(1)} on average` : undefined}
          />
          {ids.map((c, i) => {
            const m = pcaMap.concepts[c];
            const a = sliders[c] ?? 0;
            const color = conceptColor(c, i);
            const off = a === 0;
            return (
              <div key={c} className="flex items-start gap-x-3">
                <Op>{a < 0 ? "−" : "+"}</Op>
                <Term
                  sym={
                    <span className={`inline-flex items-baseline gap-1 transition-opacity duration-200 ${off ? "opacity-45" : ""}`}>
                      <span className="inline-block min-w-[2.2ch] text-right" style={{ color }}>
                        {fmt(Math.abs(a), false)}
                      </span>
                      <span className="text-dim">·</span>
                      <span>{shortName(c, m)}</span>
                    </span>
                  }
                  gloss={off ? "fader at 0, adds nothing" : `how far you pushed × the ${shortName(c, m)} direction`}
                  tick={color}
                  math={
                    inspect
                      ? `‖v‖ = 1, so ‖α·v‖ = ${fmt(Math.abs(a), false)}${norm && !off ? ` (${Math.round((Math.abs(a) / norm) * 100)}% of avg ‖h‖)` : ""}`
                      : undefined
                  }
                />
              </div>
            );
          })}
        </div>
      </div>
      <p className="max-w-[80ch] text-[13px] leading-relaxed text-dim text-pretty">
        Applied at layer {pcaMap.target_layer} of {pcaMap.num_layers ?? 36} at every position, your prompt's tokens and each new
        one; of the layers tried, that one separates the prompt sets most cleanly.
      </p>
      {inspect && pcaMap.layer_scores && <LayerScores scores={pcaMap.layer_scores} chosen={pcaMap.target_layer} />}
      <Abliteration pcaMap={pcaMap} sliders={sliders} focus={focus} start={start} />
    </section>
  );
}

function Op({ children }: { children: React.ReactNode }) {
  return <span className="text-dim">{children}</span>;
}

function Term({ sym, gloss, tick, math }: { sym: React.ReactNode; gloss: string; tick?: string; math?: string }) {
  return (
    <span className="flex w-[132px] flex-col items-start">
      <span className="whitespace-nowrap">{sym}</span>
      <span aria-hidden className="mt-1 ml-[1px] h-3 border-l" style={{ borderColor: tick ?? "var(--color-rule-strong)" }} />
      <span className="text-xs leading-snug font-normal tracking-normal text-dim">{gloss}</span>
      {math && <span className="mt-1 text-[11px] leading-snug font-normal tracking-normal text-body">{math}</span>}
    </span>
  );
}

/** How well each candidate layer split the prompt sets, so "layer 24" is shown rather than asserted. */
function LayerScores({ scores, chosen }: { scores: Record<string, number>; chosen: number }) {
  const layers = Object.keys(scores)
    .map(Number)
    .sort((a, b) => a - b);
  const top = Math.max(...layers.map((l) => scores[l])) || 1;
  const last = layers[layers.length - 1];
  return (
    <figure className="max-w-[520px] space-y-2">
      <div className="flex h-16 items-end gap-1" role="img" aria-label={`Separation by layer, ${layers[0]} to ${last}; layer ${chosen} scores highest.`}>
        {layers.map((l) => (
          <div key={l} className="flex flex-1 flex-col items-center gap-1">
            <span
              className={`w-full rounded-t-[2px] ${l === chosen ? "bg-tape" : "bg-rule-strong"}`}
              style={{ height: `${Math.max(2, (scores[l] / top) * 48)}px` }}
              title={`layer ${l}: ${scores[l].toFixed(2)}`}
            />
            <span className={`text-[10px] ${l === chosen ? "text-ink" : "text-dim"}`}>{l}</span>
          </div>
        ))}
      </div>
      <figcaption className="text-[12px] leading-relaxed text-dim text-pretty">
        Separation by layer: each concept's Fisher ratio scaled to its own best layer, then averaged (layer {chosen}:{" "}
        {scores[chosen]?.toFixed(2)}).
        {chosen === last && ` Layer ${last} is the last one tried, so a later layer could separate even better.`}
      </figcaption>
    </figure>
  );
}
