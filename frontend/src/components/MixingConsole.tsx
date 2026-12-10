import { useState } from "react";
import { conceptColor, contrastOf, faderNote, fmt, shortName, STABLE_FRACTION } from "../explain";
import type { ConceptMeta, PcaMap, Readings, Sliders } from "../types/steering";
import { clampSlider, steeredReadings } from "../utils/pcaMath";

interface Props {
  pcaMap: PcaMap;
  sliders: Sliders;
  onChange: (s: Sliders) => void;
  focus: string;
  onFocus: (c: string) => void;
  presets: { name: string; tick: string; sliders: Sliders }[];
  activePreset: string | null;
  inspect: boolean;
  /** Each channel's reading for the unsteered prompt; null when unknown (a live prompt not run yet). */
  start: Readings | null;
}

export default function MixingConsole(p: Props) {
  const concepts = p.pcaMap.concepts;
  const ids = Object.keys(concepts);
  const set = (c: string, v: number) => p.onChange({ ...p.sliders, [c]: clampSlider(v, concepts[c]) });
  const reset = () => p.onChange(Object.fromEntries(ids.map((c) => [c, 0])));
  const allZero = ids.every((c) => (p.sliders[c] ?? 0) === 0);

  const focusIndex = Math.max(0, ids.indexOf(p.focus));
  const fm = concepts[p.focus];
  const levels = p.start ? steeredReadings(p.start, p.sliders, p.pcaMap) : null;
  const note = faderNote(p.focus, fm, p.sliders[p.focus] ?? 0, p.pcaMap, p.start?.[p.focus]);
  const contrast = contrastOf(p.focus, fm);
  const pairs = fm.positive_points.length;

  return (
    <section aria-labelledby="desk-h" className="flex flex-col gap-5">
      <header className="space-y-1.5">
        <h2 id="desk-h" className="text-[17px] font-semibold tracking-[-0.01em] text-ink text-balance">
          Three faders, three directions inside the model
        </h2>
        <p className="text-sm leading-relaxed text-dim text-pretty">
          No system prompt, no fine-tuning: each fader adds a direction to the model's internal state. The thin meter
          beside it shows how much of that direction the state holds right now.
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
            level={levels?.[c] ?? null}
            start={p.start?.[c] ?? null}
            inspect={p.inspect}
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

      {p.inspect && <UnderTheHood pcaMap={p.pcaMap} focus={p.focus} start={p.start} levels={levels} />}

      <p className="text-[13px] leading-relaxed text-dim text-pretty">
        <span className="font-medium text-body">Where the {shortName(p.focus, fm)} direction comes from:</span> we asked the
        model {pairs} questions twice, once told to “{contrast.pos}”, once to “{contrast.neg}”. The direction is the
        difference between the two average internal states at layer {p.pcaMap.target_layer}, scaled to length 1.
      </p>
    </section>
  );
}

/**
 * Engineer's view for the desk: how cleanly each direction was found, and how much the three overlap.
 * Every number here is read from pca_map.json; nothing is estimated in the browser.
 */
function UnderTheHood({
  pcaMap,
  focus,
  start,
  levels,
}: {
  pcaMap: PcaMap;
  focus: string;
  start: Readings | null;
  levels: Readings | null;
}) {
  const concepts = pcaMap.concepts;
  const ids = Object.keys(concepts);
  const scores = ids.map((c) => concepts[c].fisher_score ?? 0);
  const top = Math.max(...scores) || 1;
  const cos = pcaMap.direction_cosines?.[focus];
  const fm = concepts[focus];

  return (
    <section aria-label="The numbers behind the faders" className="rounded-lg border border-rule bg-well/60 px-4 py-3.5">
      <h3 className="text-[13px] font-semibold text-ink">Split score at layer {pcaMap.target_layer}</h3>
      <ul className="mt-2.5 space-y-1.5">
        {ids.map((c, i) => {
          const s = concepts[c].fisher_score;
          return (
            <li key={c} className="grid grid-cols-[52px_minmax(0,1fr)_44px] items-center gap-2.5 text-[12px]">
              <span className={c === focus ? "text-ink" : "text-dim"}>{shortName(c, concepts[c])}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-rule">
                <span
                  className="block h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${((s ?? 0) / top) * 100}%`, background: conceptColor(c, i) }}
                />
              </span>
              <span className="text-right font-medium text-body">{s != null ? Math.round(s) : "—"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-[12px] leading-relaxed text-dim text-pretty">
        Fisher ratio: the gap between the two prompt groups along the direction, squared, over how spread out each group
        is. Higher means the model keeps the two styles further apart.
      </p>

      {cos && (
        <>
          <h3 className="mt-4 text-[13px] font-semibold text-ink">Overlap with the other faders</h3>
          <ul className="mt-2 space-y-1 text-[12px]">
            {ids
              .filter((c) => c !== focus && cos[c] != null)
              .map((c) => (
                <li key={c} className="flex items-baseline justify-between gap-3">
                  <span className="text-dim">
                    cos({shortName(focus, fm)}, <span style={{ color: conceptColor(c, ids.indexOf(c)) }}>{shortName(c, concepts[c])}</span>)
                  </span>
                  <span className="font-medium text-body">{fmt2(cos[c])}</span>
                </li>
              ))}
          </ul>
          <p className="mt-2 text-[12px] leading-relaxed text-dim text-pretty">
            Each unit of {shortName(focus, fm)} you add also moves the state{" "}
            {ids
              .filter((c) => c !== focus && cos[c] != null)
              .map((c) => `${fmt2(cos[c])} units along ${shortName(c, concepts[c])}`)
              .join(" and ")}
            . The faders aren't fully independent.
          </p>
        </>
      )}

      <h3 className="mt-4 text-[13px] font-semibold text-ink">Level meters</h3>
      <table className="mt-2 w-full text-[12px]">
        <thead>
          <tr className="text-left text-dim">
            <th scope="col" className="pb-1 font-normal" />
            <th scope="col" className="pb-1 text-right font-normal">prompt</th>
            <th scope="col" className="pb-1 text-right font-normal">now</th>
            <th scope="col" className="pb-1 text-right font-normal">groups</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((c, i) => {
            const g = concepts[c].cluster_readings;
            return (
              <tr key={c}>
                <th scope="row" className="py-0.5 text-left font-normal" style={{ color: conceptColor(c, i) }}>
                  {shortName(c, concepts[c])}
                </th>
                <td className="py-0.5 text-right text-body">{start ? fmt(start[c] ?? 0) : "—"}</td>
                <td className="py-0.5 text-right font-medium text-ink">{levels ? fmt(levels[c]) : "—"}</td>
                <td className="py-0.5 text-right text-dim">{g ? `${fmt(g.neg)} / ${fmt(g.pos)}` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] leading-relaxed text-dim text-pretty">
        A meter reads h·v̂: how far the state at the end of your prompt points along that direction, at layer{" "}
        {pcaMap.target_layer}. Groups are the two prompt sets' averages. A fader adds α to its own meter and α·cos to the others.
      </p>
    </section>
  );
}

/** Two decimals with a real minus sign. */
const fmt2 = (v: number) => (v < 0 ? `−${Math.abs(v).toFixed(2)}` : `+${v.toFixed(2)}`);

interface ChannelProps {
  id: string;
  meta: ConceptMeta;
  color: string;
  value: number;
  focused: boolean;
  index: number;
  /** This channel's meter now (after all faders), and for the unsteered prompt; null when unknown. */
  level: number | null;
  start: number | null;
  inspect: boolean;
  ticks: { name: string; v: number }[];
  onFocus: () => void;
  onSet: (v: number) => void;
}

function Channel({ id, meta, color, value, focused, index, level, start, inspect, ticks, onFocus, onSet }: ChannelProps) {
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
        <LevelMeter meta={meta} color={color} level={level} start={start} toTop={toTop} />
        {/* scale marks between the meter and the well: one scale for both */}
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
      {inspect && (
        <span className="mt-1.5 text-[11px] leading-none text-dim">
          meter <span className="inline-block min-w-[4ch] text-right font-medium text-body">{level != null ? fmt(level) : "—"}</span>
        </span>
      )}
    </div>
  );
}

/**
 * The channel's level meter, on the fader's own scale: h·v̂ for the state at the end of the prompt.
 * Lit segments run from 0 to the reading; the hollow tape square is where the unsteered prompt sits
 * (the map's unsteered marker); the two ticks are the prompt groups' averages, coloured like their map clouds.
 * A reading past the scale lights the clip LED at that end.
 */
function LevelMeter({
  meta,
  color,
  level,
  start,
  toTop,
}: {
  meta: ConceptMeta;
  color: string;
  level: number | null;
  start: number | null;
  toTop: (v: number) => string;
}) {
  const clamp = (v: number) => Math.min(meta.alpha_max, Math.max(meta.alpha_min, v));
  const g = meta.cluster_readings;
  const lv = level != null ? clamp(level) : null;
  const over = level != null && level > meta.alpha_max;
  const under = level != null && level < meta.alpha_min;
  const zero = toTop(0);
  return (
    <div
      role="meter"
      aria-label={`${meta.label} meter`}
      aria-valuemin={meta.alpha_min}
      aria-valuemax={meta.alpha_max}
      aria-valuenow={lv ?? undefined}
      aria-valuetext={level != null ? `${fmt(level)}${over || under ? ", past the end of the scale" : ""}` : "unknown until this prompt is run"}
      className="absolute inset-y-0 left-[max(5px,calc(34%-30px))] w-1 -translate-x-1/2"
    >
      <div className="absolute inset-0 rounded-full bg-well shadow-[inset_0_1px_2px_rgb(0_0_0/0.8)]" />
      {lv != null && (
        <div className="meter-leds absolute inset-0">
          <div
            className="absolute inset-x-0"
            style={{ top: lv >= 0 ? toTop(lv) : zero, bottom: `calc(100% - ${lv >= 0 ? zero : toTop(lv)})`, background: color }}
          />
        </div>
      )}
      {g && (
        <>
          <span className="absolute left-1/2 h-[2px] w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-dim" style={{ top: toTop(clamp(g.neg)) }} />
          <span className="absolute left-1/2 h-[2px] w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ top: toTop(clamp(g.pos)), background: color }} />
        </>
      )}
      {start != null && level != null && Math.abs(level - start) > 0.05 && (
        <span
          className="absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 border-2 border-tape bg-desk"
          style={{ top: toTop(clamp(start)) }}
        />
      )}
      {(over || under) && (
        <span
          className={`absolute left-1/2 size-1.5 -translate-x-1/2 rounded-[1px] ${over ? "-top-2.5" : "-bottom-2.5"}`}
          style={{ background: color }}
        />
      )}
    </div>
  );
}
