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
        <figcaption className="sr-only">
          Your prompt passes through {layers} layers whose weights stay frozen.{" "}
          {live.length
            ? `At layer ${at} (counting from 0, the ${ordinal(at + 1)} of ${layers}) the faders add their directions to the model's working state: ${live.map((f) => `${f.name} ${fmt(f.v)}`).join(", ")}.`
            : `At layer ${at} (counting from 0, the ${ordinal(at + 1)} of ${layers}) the faders would add their directions, but every fader is at 0, so nothing is added.`}{" "}
          The remaining {after} layers turn that state into the answer.
        </figcaption>

        <div aria-hidden className="flex items-stretch gap-3">
          <End label="your prompt" />

          <div className="relative min-w-0 flex-1">
            {/* Frozen bracket over every layer */}
            <div className="relative h-6">
              <span className="absolute inset-x-0 bottom-1 h-1.5 border-x border-t border-rule-strong" />
              <span className="absolute left-1/2 top-0 -translate-x-1/2 bg-ground px-2 text-[12px] leading-none whitespace-nowrap text-dim">
                {layers} layers · <span className="font-medium text-ink">weights frozen</span>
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

        {/* Leader from the insert point down to its note */}
        <div aria-hidden className="flex gap-3">
          <span className="w-[76px] shrink-0 max-sm:w-12" />
          <div className="relative h-4 min-w-0 flex-1">
            <span className="absolute top-0 h-4 border-l border-tape/60" style={{ left: `${insertX}%` }} />
          </div>
          <span className="w-[76px] shrink-0 max-sm:w-12" />
        </div>
        <div className="grid gap-x-8 gap-y-4 lg:grid-cols-2">
          <p className="order-2 max-w-[60ch] self-center text-[13px] leading-relaxed text-dim text-pretty lg:order-1">
            <span className="text-body">Why this works:</span> models seem to store ideas like “funny” as directions in this
            state, so adding one steers the answer with no retraining, unlike{" "}
            <a
              href="#abliteration"
              className="underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-dim"
            >
              abliteration
            </a>
            , which finds a direction (usually “refuse”) the same way and deletes it from a copy of the weights.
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

const ordinal = (n: number) => {
  const t = n % 100;
  const suffix = t >= 11 && t <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};
