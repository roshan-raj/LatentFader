import { conceptColor, fmt, shortName } from "../explain";
import type { PcaMap, Sliders } from "../types/steering";

/**
 * The model drawn as a desk's signal chain: prompt → every layer → answer, with the
 * faders patched in at the steering layer. Shows what is changed (the running state at
 * one layer) and what is not (the weights, the prompt), live with the faders.
 */
export default function SignalPath({ pcaMap, sliders }: { pcaMap: PcaMap; sliders: Sliders }) {
  const layers = pcaMap.num_layers ?? 36;
  const at = pcaMap.target_layer;
  const ids = Object.keys(pcaMap.concepts);
  // Layers are 0-indexed, as in the code (model.model.layers[24] is the 25th block).
  // Position of a layer's centre along the track, in %.
  const x = (layer: number) => ((layer + 0.5) / layers) * 100;
  const insertX = x(at);

  const feeds = ids.map((c, i) => {
    const m = pcaMap.concepts[c];
    const v = sliders[c] ?? 0;
    return { id: c, name: shortName(c, m), v, color: conceptColor(c, i), level: Math.min(1, Math.abs(v) / (m.alpha_max || 1)) };
  });
  const live = feeds.filter((f) => f.v !== 0);
  const after = layers - at - 1;

  const noteBody = live.length
    ? `the weights and your prompt are never touched: your mix is added to the model's working state here, and the last ${after} layers carry it into the answer.`
    : `every fader is at 0, so nothing is added here and the model answers exactly as it was trained to.`;

  return (
    <section aria-labelledby="path-h" className="space-y-3">
      <h2 id="path-h" className="text-[15px] font-semibold text-ink">
        Where the faders plug in
      </h2>

      <figure className="space-y-0">
        <p className="sr-only">
          Your prompt passes through {layers} layers whose weights stay frozen. At layer {at}, the faders add their directions
          to the model's working state
          {live.length ? `: ${live.map((f) => `${f.name} ${fmt(f.v)}`).join(", ")}` : "; all faders are at 0, so nothing is added"}.
          The remaining {after} layers turn that state into the answer.
        </p>

        <div aria-hidden className="flex items-stretch gap-3">
          <End label="your prompt" />

          <div className="relative min-w-0 flex-1">
            {/* Frozen bracket over every layer */}
            <div className="relative h-6">
              <span className="absolute inset-x-0 bottom-1 h-1.5 border-x border-t border-rule-strong" />
              <span className="absolute left-1/2 top-0 -translate-x-1/2 bg-ground px-2 text-[12px] leading-none whitespace-nowrap text-dim">
                {layers} layers · ~3 billion weights · <span className="font-medium text-ink">frozen</span>
              </span>
            </div>

            {/* The running state, threaded through every layer */}
            <div className="relative h-9">
              <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-rule-strong" />
              {/* Downstream of the insert the state carries the mix: one line per live channel */}
              {feeds.map((f, i) => (
                <span
                  key={f.id}
                  className="absolute right-0 h-[2px] rounded-full transition-opacity duration-200"
                  style={{
                    left: `${insertX}%`,
                    top: `calc(50% + ${(i - (feeds.length - 1) / 2) * 4}px - 1px)`,
                    background: f.color,
                    opacity: f.v === 0 ? 0 : 0.35 + 0.65 * f.level,
                  }}
                />
              ))}
              <div className="absolute inset-0 flex">
                {Array.from({ length: layers }, (_, i) => {
                  const n = i;
                  const insert = n === at;
                  return (
                    <span key={n} className="flex flex-1 items-center justify-center">
                      <span
                        className={`h-[22px] w-[55%] max-w-2 rounded-[2px] border ${
                          insert ? "h-[30px] border-ink bg-rule-strong" : "border-rule-strong bg-desk"
                        }`}
                      />
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Patch cables: each channel feeds up into the insert layer */}
            <div className="relative h-7">
              {feeds.map((f, i) => (
                <span
                  key={f.id}
                  className="absolute top-0 w-[2px] transition-opacity duration-200"
                  style={{
                    left: `calc(${insertX}% + ${(i - (feeds.length - 1) / 2) * 5}px - 1px)`,
                    height: "100%",
                    background: f.color,
                    opacity: f.v === 0 ? 0.18 : 0.35 + 0.65 * f.level,
                  }}
                />
              ))}
              <span className="absolute top-1.5 left-0 text-[11px] leading-none text-dim">0</span>
              <span
                className="absolute top-1.5 text-[12px] leading-none font-medium whitespace-nowrap text-ink"
                style={{ right: `calc(${100 - insertX}% + 14px)` }}
              >
                layer {at}
              </span>
              <span className="absolute top-1.5 right-0 text-[11px] leading-none text-dim">{layers - 1}</span>
            </div>
          </div>

          <End label="answer" />
        </div>

        {/* Note ruled up to the insert point, and why it works */}
        <div className="flex gap-3">
          <span className="w-[76px] shrink-0 max-sm:w-12" />
          <div className="relative min-w-0 flex-1">
            <span aria-hidden className="absolute top-0 h-4 border-l border-tape/60" style={{ left: `${insertX}%` }} />
            <div className="grid gap-x-8 gap-y-4 pt-4 lg:grid-cols-2">
              <p className="order-2 max-w-[60ch] self-center text-[13px] leading-relaxed text-dim text-pretty lg:order-1">
                <span className="text-body">Why this works:</span> models appear to store ideas like “funny” or “brief” as
                directions in that working state. Add a direction and the model leans that way, with no retraining and no
                change to what you asked. It's a cousin of abliteration, which finds a direction (usually “refuse”) the same
                way and then deletes it from the weights for good; here nothing is deleted, and a fader back at 0 undoes it.
              </p>
              <div
                key={live.length ? "on" : "off"}
                className="tape note-swap order-1 self-start px-4 pt-2 pb-1.5 lg:order-2"
                style={{ ["--tilt" as string]: "-0.4deg" }}
              >
                <p className="text-[18px] leading-none">insert at layer {at}</p>
                <p className="mt-1 font-hand text-[16px] leading-snug">{noteBody}</p>
              </div>
            </div>
          </div>
          <span className="w-[76px] shrink-0 max-sm:w-12" />
        </div>
      </figure>
    </section>
  );
}

function End({ label }: { label: string }) {
  return (
    <span className="flex w-[76px] shrink-0 items-center pt-6 pb-7 text-[13px] leading-tight text-body max-sm:w-12 max-sm:text-[12px] last:justify-end last:text-right">
      {label}
    </span>
  );
}
