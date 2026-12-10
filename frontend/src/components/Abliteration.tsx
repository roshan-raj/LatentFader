import { useEffect, useId, useState } from "react";
import { conceptColor, fmt, shortName } from "../explain";
import type { PcaMap, Readings, Sliders } from "../types/steering";
import { steeredReadings } from "../utils/pcaMath";

/**
 * Under the equation: the faders add a direction; ablation and abliteration remove one.
 * Same vector, three operations, filled with the focused channel's live numbers.
 * Folded by default so the equation stays the one thing the section says.
 */
export default function Abliteration({
  pcaMap,
  sliders,
  focus,
  start,
}: {
  pcaMap: PcaMap;
  sliders: Sliders;
  focus: string;
  start: Readings | null;
}) {
  // #abliteration links straight to this section, unfolded.
  const [open, setOpen] = useState(() => typeof location !== "undefined" && location.hash === "#abliteration");
  // ...including from in-page links (the signal path's "abliteration") after load.
  useEffect(() => {
    const onHash = () => location.hash === "#abliteration" && setOpen(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const panelId = useId();
  const ids = Object.keys(pcaMap.concepts);
  const m = pcaMap.concepts[focus];
  const color = conceptColor(focus, ids.indexOf(focus));
  const name = shortName(focus, m);
  const a = sliders[focus] ?? 0;
  const s0 = start?.[focus] ?? null;
  const now = start ? steeredReadings(start, sliders, pcaMap)[focus] : null;
  const layers = pcaMap.num_layers ?? 36;
  const v = <span style={{ color }}>{name}</span>;

  const rows = [
    {
      name: "Steering",
      status: "what the faders do",
      eq: (
        <>
          h′ = h {a < 0 ? "−" : "+"} {fmt(Math.abs(a), false)}·{v}
        </>
      ),
      gloss:
        `Adds the same amount on every token, whatever is already there, at layer ${pcaMap.target_layer} only. The weights are untouched.` +
        (s0 != null && now != null ? ` Your ${name} meter: ${fmt(s0)} → ${fmt(now)}.` : ""),
    },
    {
      name: "Ablation",
      status: "not on this desk",
      eq: (
        <>
          h′ = h − (h·{v})·{v}
        </>
      ),
      gloss:
        "Removes whatever amount is there, token by token, so the meter always reads 0." +
        (s0 != null && Math.abs(s0) >= 0.05
          ? ` On your prompt's last token that equals setting the ${name} fader to ${fmt(-s0)} with the others at 0; every later token needs a different amount.`
          : ""),
    },
    {
      name: "Abliteration",
      status: "a weight edit",
      eq: (
        <>
          W′ = W − {v}·{v}
          <sup className="text-[0.6em]">T</sup>·W
        </>
      ),
      gloss: `The same removal written into the weights: every matrix that writes to the residual stream (embeddings, attention outputs, MLP outputs) in all ${layers} layers. The result is a new checkpoint; keep the original to undo it.`,
    },
  ];

  return (
    <div id="abliteration" className="scroll-mt-6 border-t border-rule pt-4">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="group flex items-center gap-2 rounded-md py-1 text-[14px] font-medium text-body transition-colors duration-150 hover:text-ink aria-expanded:text-ink"
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4 text-dim transition-transform duration-200 ease-out-expo group-aria-expanded:rotate-90"
          >
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Add or remove? How the faders relate to abliteration
        </button>
      </h3>

      <div id={panelId} hidden={!open} className="mt-3 space-y-5">
        <p className="max-w-[80ch] text-[13px] leading-relaxed text-dim text-pretty">
          The faders add a direction. Abliteration, a common way to edit open models, takes one out instead, using the same kind
          of vector. Here are all three on the {v} direction.
        </p>

        <dl className="max-w-[980px] divide-y divide-rule border-y border-rule">
          {rows.map((r) => (
            <div key={r.name} className="grid gap-x-6 gap-y-1.5 py-3.5 md:grid-cols-[9rem_15rem_minmax(0,1fr)] md:items-baseline">
              <dt>
                <span className="block text-[14px] font-semibold text-ink">{r.name}</span>
                <span className="block text-[12px] text-dim">{r.status}</span>
              </dt>
              <dd className="text-[18px] font-medium tracking-[-0.01em] whitespace-nowrap text-ink">{r.eq}</dd>
              <dd className="max-w-[70ch] text-[13px] leading-relaxed text-body text-pretty">{r.gloss}</dd>
            </div>
          ))}
        </dl>

        {m.cluster_readings && <Collapse pcaMap={pcaMap} focus={focus} color={color} s0={s0} />}

        <p className="max-w-[80ch] text-[13px] leading-relaxed text-dim text-pretty">
          <span className="font-medium text-body">Why there's no remove switch here:</span> we tried one. Removing a fader's
          direction at every layer changed the six showcase answers no more than removing a random direction of the same size, so
          it would show you an effect it doesn't cause. Abliteration is best known for deleting a model's refusal direction (
          <a
            href="https://arxiv.org/abs/2406.11717"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink hover:decoration-dim"
          >
            Arditi et al., 2024
          </a>
          ); this site doesn't do that.
        </p>
      </div>
    </div>
  );
}

/**
 * The two prompt groups and your prompt along one direction, before and after removing it.
 * The direction is the normalised gap between the groups' averages, so removing it makes the
 * averages identical in every coordinate, not just on this line.
 */
function Collapse({ pcaMap, focus, color, s0 }: { pcaMap: PcaMap; focus: string; color: string; s0: number | null }) {
  const m = pcaMap.concepts[focus];
  const g = m.cluster_readings!;
  const name = shortName(focus, m);
  const ext = Math.max(Math.abs(g.neg), Math.abs(g.pos), Math.abs(s0 ?? 0)) * 1.15 || 1;
  const pct = (x: number) => `${((x + ext) / (2 * ext)) * 100}%`;
  const gap = g.pos - g.neg;

  const marks = (after: boolean) => (
    <div className="relative h-11">
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-rule-strong" />
      <span aria-hidden className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-rule-strong" style={{ left: pct(0) }} />
      <span aria-hidden className="absolute top-1/2" style={{ left: pct(after ? 0 : g.neg) }}>
        <NegMark />
      </span>
      <span aria-hidden className="absolute top-1/2" style={{ left: pct(after ? 0 : g.pos) }}>
        <PosMark color={color} />
      </span>
      {s0 != null && (
        <span aria-hidden className="absolute top-1/2" style={{ left: pct(after ? 0 : s0) }}>
          <PromptMark />
        </span>
      )}
      {after && (
        <span className="absolute top-1/2" style={{ left: pct(0) }}>
          <span className="absolute top-3 -translate-x-1/2 text-[11px] whitespace-nowrap text-body">all at 0, gap 0</span>
        </span>
      )}
    </div>
  );

  return (
    <figure className="max-w-[640px] space-y-1" aria-label={`The ${name} direction before and after projecting it out`}>
      <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-x-4">
        <span className="text-[12px] text-dim">as it is</span>
        {marks(false)}
        <span className="text-[12px] text-dim">{name} projected out</span>
        {marks(true)}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-4 text-[12px] text-dim">
        <li className="flex items-center gap-2">
          <span className="relative h-3.5 w-[3px]">
            <NegMark />
          </span>
          {m.min_label} prompts, average {fmt(g.neg)}
        </li>
        <li className="flex items-center gap-2" style={{ color }}>
          <span className="relative h-3.5 w-[3px]">
            <PosMark color={color} />
          </span>
          {m.max_label} prompts, average {fmt(g.pos)}
        </li>
        {s0 != null && (
          <li className="flex items-center gap-2 text-body">
            <span className="relative size-[9px]">
              <PromptMark />
            </span>
            your prompt {fmt(s0)}
          </li>
        )}
      </ul>
      <figcaption className="pt-1 text-[12px] leading-relaxed text-dim text-pretty">
        Readings along the {name} direction at layer {pcaMap.target_layer}. The groups' averages sit {fmt(gap, false)} apart, and
        the direction is exactly that gap made length 1, so projecting it out of these layer-{pcaMap.target_layer} states (the
        ablation step) leaves the two averages identical in all {pcaMap.hidden_dim.toLocaleString()} numbers, not only on this
        line.
      </figcaption>
    </figure>
  );
}

/** Marks shared by the figure and its legend; centred on their anchor point. */
const NegMark = () => <span className="absolute top-1/2 left-1/2 h-3.5 w-[3px] -translate-1/2 rounded-full bg-dim" />;
const PosMark = ({ color }: { color: string }) => (
  <span className="absolute top-1/2 left-1/2 h-3.5 w-[3px] -translate-1/2 rounded-full" style={{ background: color }} />
);
const PromptMark = () => (
  <span className="absolute top-1/2 left-1/2 size-[9px] -translate-1/2 border-[1.5px] border-tape bg-ground" />
);
