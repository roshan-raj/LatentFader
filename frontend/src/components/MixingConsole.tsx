import { useState } from "react";
import { conceptColor, contrastOf, faderNote, fmt, shortName, STABLE_FRACTION } from "../explain";
import type { ConceptMeta, PcaMap, Sliders } from "../types/steering";
import { clampSlider } from "../utils/pcaMath";

interface Props {
  pcaMap: PcaMap;
  sliders: Sliders;
  onChange: (s: Sliders) => void;
  focus: string;
  onFocus: (c: string) => void;
  presets: { name: string; tick: string; sliders: Sliders }[];
  activePreset: string | null;
}

export default function MixingConsole(p: Props) {
  const concepts = p.pcaMap.concepts;
  const ids = Object.keys(concepts);
  const set = (c: string, v: number) => p.onChange({ ...p.sliders, [c]: clampSlider(v, concepts[c]) });
  const reset = () => p.onChange(Object.fromEntries(ids.map((c) => [c, 0])));
  const allZero = ids.every((c) => (p.sliders[c] ?? 0) === 0);

  const focusIndex = Math.max(0, ids.indexOf(p.focus));
  const fm = concepts[p.focus];
  const note = faderNote(p.focus, fm, p.sliders[p.focus] ?? 0, p.pcaMap);
  const contrast = contrastOf(p.focus, fm);
  const pairs = fm.positive_points.length;

  return (
    <section aria-labelledby="desk-h" className="flex flex-col gap-5">
      <header className="space-y-1.5">
        <h2 id="desk-h" className="text-[17px] font-semibold tracking-[-0.01em] text-ink text-balance">
          Three faders, three directions inside the model
        </h2>
        <p className="text-sm leading-relaxed text-dim text-pretty">
          No system prompt, no fine-tuning: each fader adds a direction to the model's internal state.
        </p>
      </header>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {ids.map((c, i) => (
          <Channel
            key={c}
            id={c}
            meta={concepts[c]}
            color={conceptColor(c, i)}
            value={p.sliders[c] ?? 0}
            focused={p.focus === c}
            index={i}
            ticks={p.presets
              .map((pr) => ({ name: pr.tick, v: pr.sliders[c] ?? 0 }))
              .filter((t) => t.v !== 0)}
            onFocus={() => p.onFocus(c)}
            onSet={(v) => set(c, v)}
          />
        ))}
      </div>

      {/* Live note, ruled back up to the channel it describes. */}
      <div className="relative -mt-2 pt-4">
        <span
          aria-hidden
          className="absolute top-0 h-4 border-l border-tape/60 transition-[left] duration-300 ease-out-expo"
          style={{ left: `${((focusIndex + 0.5) / ids.length) * 100}%` }}
        />
        <div key={`${p.focus}:${note.head}`} className="tape note-swap px-4 pt-2.5 pb-2">
          <p className="text-[21px] leading-none">{note.head}</p>
          <p className="mt-1.5 font-hand text-[18px] leading-snug">{note.body}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Presets">
        {p.presets.map((pr) => {
          const on = p.activePreset === pr.name;
          return (
            <button
              key={pr.name}
              onClick={() => p.onChange(pr.sliders)}
              aria-pressed={on}
              className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                on ? "border-tape bg-tape text-tape-ink" : "border-rule-strong text-body hover:border-dim hover:text-ink"
              }`}
            >
              {pr.name}
            </button>
          );
        })}
        <button
          onClick={reset}
          disabled={allZero}
          className="ml-auto rounded-md px-2 py-1.5 text-[13px] text-dim underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink disabled:no-underline disabled:opacity-40"
        >
          Reset to 0
        </button>
      </div>

      <p className="text-[13px] leading-relaxed text-dim text-pretty">
        <span className="font-medium text-body">Where the {shortName(p.focus, fm)} direction comes from:</span> we asked the
        model {pairs} questions twice, once told to “{contrast.pos}”, once to “{contrast.neg}”. The direction is the
        difference between the two average internal states at layer {p.pcaMap.target_layer}, scaled to length 1.
      </p>
    </section>
  );
}

interface ChannelProps {
  id: string;
  meta: ConceptMeta;
  color: string;
  value: number;
  focused: boolean;
  index: number;
  ticks: { name: string; v: number }[];
  onFocus: () => void;
  onSet: (v: number) => void;
}

function Channel({ id, meta, color, value, focused, index, ticks, onFocus, onSet }: ChannelProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const n = Number(draft.replace(/[−–]/g, "-").replace(/^\+/, ""));
    if (Number.isFinite(n)) onSet(n);
    setDraft(null);
  };
  const span = meta.alpha_max - meta.alpha_min;
  const toTop = (v: number) => `${(1 - (v - meta.alpha_min) / span) * 100}%`;
  const zeroTop = toTop(0);
  const capTop = toTop(value);
  const stableTop = toTop(meta.alpha_max * STABLE_FRACTION);
  const stableBottom = toTop(meta.alpha_max * -STABLE_FRACTION);
  const scale = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((f) => f * meta.alpha_max);
  const inputId = `fader-${id}`;

  return (
    <div
      onFocus={onFocus}
      onPointerDown={onFocus}
      className={`flex flex-col items-center rounded-lg px-1.5 pt-2.5 pb-2.5 transition-colors duration-200 ${
        focused ? "bg-white/[0.035]" : ""
      }`}
    >
      <label
        htmlFor={inputId}
        className="tape block w-full max-w-[120px] px-2 pt-1.5 pb-1 text-center text-[20px] sm:text-[22px]"
        style={{ ["--tilt" as string]: `${[-1.2, 0.8, -0.5, 1][index % 4]}deg` }}
      >
        {shortName(id, meta)}
        <svg aria-hidden viewBox="0 0 100 6" preserveAspectRatio="none" className="mx-auto mt-0.5 block h-1.5 w-3/4">
          <path d="M2 4 C 25 1.5, 55 5.5, 98 2.5" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </label>

      <span className="mt-2.5 text-[11px] font-medium text-dim">{meta.max_label}</span>

      <div className="track relative my-2 w-full">
        {/* well */}
        <div className="absolute inset-y-0 left-[34%] w-2 -translate-x-1/2 overflow-hidden rounded-full bg-well shadow-[inset_0_1px_3px_rgb(0_0_0/0.8)]">
          <div className="hatch absolute inset-x-0 top-0" style={{ height: stableTop }} />
          <div className="hatch absolute inset-x-0 bottom-0" style={{ top: stableBottom }} />
          <div
            className="absolute inset-x-0"
            style={{
              top: value >= 0 ? capTop : zeroTop,
              bottom: `calc(100% - ${value >= 0 ? zeroTop : capTop})`,
              background: color,
            }}
          />
        </div>
        {/* scale marks on the left of the well */}
        {scale.map((v) => (
          <span
            key={v}
            aria-hidden
            className={`absolute h-px -translate-y-1/2 ${v === 0 ? "w-4 bg-dim" : "w-2 bg-rule-strong"}`}
            style={{ top: toTop(v), right: v === 0 ? "calc(66% + 6px)" : "calc(66% + 8px)" }}
          />
        ))}
        {/* grease-pencil preset marks on the right */}
        {ticks.map((t) => (
          <span
            key={t.name}
            aria-hidden
            className="absolute left-[calc(34%+22px)] flex -translate-y-1/2 items-center gap-1 font-marker leading-none whitespace-nowrap"
            style={{ top: toTop(t.v), color }}
          >
            <span className="h-[2px] w-2.5 rounded-full" style={{ background: color }} />
            <span className="text-[11px] opacity-90 sm:text-[14px]">{t.name}</span>
          </span>
        ))}
        <input
          id={inputId}
          className="fader-input"
          type="range"
          // ends on whole steps so presets like 41 aren't snapped to 40.8 (min is -51.2)
          min={Math.ceil(meta.alpha_min / meta.step) * meta.step}
          max={Math.floor(meta.alpha_max / meta.step) * meta.step}
          step={meta.step}
          value={value}
          aria-valuetext={`${fmt(value)}, ${value > 0 ? meta.max_label : value < 0 ? meta.min_label : "neutral"}`}
          onChange={(e) => onSet(Number(e.target.value))}
          onDoubleClick={() => onSet(0)}
        />
        {/* cap */}
        <div
          aria-hidden
          className="fader-cap pointer-events-none absolute left-[34%] flex h-6 w-10 -translate-x-1/2 -translate-y-1/2 items-center rounded-[3px] bg-[linear-gradient(#f3f0e8,#cbc7bc)] shadow-[0_3px_6px_rgb(0_0_0/0.6),inset_0_1px_0_rgb(255_255_255/0.7)]"
          style={{ top: capTop }}
        >
          <span className="mx-auto h-[3px] w-full" style={{ background: color }} />
        </div>
      </div>

      <span className="text-[11px] font-medium text-dim">{meta.min_label}</span>

      <input
        type="text"
        inputMode="decimal"
        aria-label={`${meta.label} value`}
        value={draft ?? fmt(value)}
        onFocus={(e) => {
          setDraft(fmt(value));
          e.currentTarget.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="mt-2 w-16 rounded-md border border-rule-strong bg-well py-1 text-center text-[17px] font-medium text-ink outline-none focus:border-tape"
      />
    </div>
  );
}
