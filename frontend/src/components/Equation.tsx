import { conceptColor, fmt, shortName } from "../explain";
import type { PcaMap, Sliders } from "../types/steering";

/**
 * h′ = h + α₁·v₁ + α₂·v₂ + α₃·v₃, filled with the visitor's numbers.
 * Each term carries its own plain-words gloss directly beneath it.
 */
export default function Equation({ pcaMap, sliders }: { pcaMap: PcaMap; sliders: Sliders }) {
  const ids = Object.keys(pcaMap.concepts);

  return (
    <section aria-labelledby="eq-h" className="space-y-3">
      <h2 id="eq-h" className="text-[15px] font-semibold text-ink">
        The whole trick is one addition
      </h2>
      <div>
        <div className="flex flex-wrap items-start gap-x-3 gap-y-3 text-[20px] font-medium tracking-[-0.01em] text-ink">
          <Term sym="h′" gloss="what the model continues with" />
          <Op>=</Op>
          <Term sym="h" gloss={`its state for your prompt (${pcaMap.hidden_dim.toLocaleString()} numbers)`} />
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
                />
              </div>
            );
          })}
        </div>
      </div>
      <p className="max-w-[80ch] text-[13px] leading-relaxed text-dim text-pretty">
        Applied at layer {pcaMap.target_layer} of {pcaMap.num_layers ?? 36} on every token written; that layer separates the prompt sets most cleanly.
      </p>
    </section>
  );
}

function Op({ children }: { children: React.ReactNode }) {
  return <span className="text-dim">{children}</span>;
}

function Term({ sym, gloss, tick }: { sym: React.ReactNode; gloss: string; tick?: string }) {
  return (
    <span className="flex w-[132px] flex-col items-start">
      <span className="whitespace-nowrap">{sym}</span>
      <span aria-hidden className="mt-1 ml-[1px] h-3 border-l" style={{ borderColor: tick ?? "var(--color-rule-strong)" }} />
      <span className="text-xs leading-snug font-normal tracking-normal text-dim">{gloss}</span>
    </span>
  );
}
