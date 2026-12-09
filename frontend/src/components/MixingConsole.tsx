import type { ConceptMeta, Mode, Sliders } from "../types/steering";
import { clampSlider } from "../utils/pcaMath";

interface Props {
  concepts: Record<string, ConceptMeta>;
  sliders: Sliders;
  onChange: (s: Sliders) => void;
  focus: string;
  onFocus: (c: string) => void;
  presets: { name: string; sliders: Sliders }[];
  activePreset: string | null;
  mode: Mode;
  onMode: (m: Mode) => void;
  liveEnabled: boolean;
}

export default function MixingConsole(p: Props) {
  const set = (c: string, v: number) => p.onChange({ ...p.sliders, [c]: clampSlider(v, p.concepts[c]) });
  const reset = () => p.onChange(Object.fromEntries(Object.keys(p.concepts).map((c) => [c, 0])));

  return (
    <section aria-label="Mixing console" className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Mode" className="inline-flex rounded-full border border-line p-0.5 text-xs">
          {(["static", "live"] as Mode[]).map((m) => {
            const disabled = m === "live" && !p.liveEnabled;
            return (
              <button
                key={m}
                role="radio"
                aria-checked={p.mode === m}
                disabled={disabled}
                title={disabled ? "Live mode is not configured for this deployment" : undefined}
                onClick={() => p.onMode(m)}
                className={`rounded-full px-3 py-1.5 transition-colors ${
                  p.mode === m ? "bg-paper text-ink" : "text-muted hover:text-paper"
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {m === "static" ? "Instant Showcase" : "Live GPU Inference"}
              </button>
            );
          })}
        </div>
        <button onClick={reset} className="rounded-md border border-line px-2.5 py-1.5 text-xs text-muted hover:text-paper">
          Reset all (0.0)
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {p.presets.map((pr) => (
          <button
            key={pr.name}
            onClick={() => p.onChange(pr.sliders)}
            aria-pressed={p.activePreset === pr.name}
            className={`rounded-full border px-3 py-1 text-xs transition-colors ${
              p.activePreset === pr.name ? "border-accent text-accent" : "border-line text-muted hover:text-paper"
            }`}
          >
            {pr.name}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {Object.entries(p.concepts).map(([c, m]) => {
          const v = p.sliders[c] ?? 0;
          const pct = ((v - m.alpha_min) / (m.alpha_max - m.alpha_min)) * 100;
          const mid = 50;
          const color = v >= 0 ? "var(--color-pos)" : "var(--color-neg)";
          const track = `linear-gradient(to right, var(--color-line) ${Math.min(pct, mid)}%, ${color} ${Math.min(pct, mid)}%, ${color} ${Math.max(pct, mid)}%, var(--color-line) ${Math.max(pct, mid)}%)`;
          return (
            <div
              key={c}
              onFocus={() => p.onFocus(c)}
              onPointerDown={() => p.onFocus(c)}
              className={`rounded-lg border p-3 transition-colors ${p.focus === c ? "border-line bg-panel" : "border-transparent"}`}
            >
              <div className="flex items-baseline justify-between">
                <label htmlFor={`fader-${c}`} className="text-sm font-medium">{m.label}</label>
                <input
                  type="number"
                  aria-label={`${m.label} value`}
                  value={v}
                  step={m.step}
                  min={m.alpha_min}
                  max={m.alpha_max}
                  onChange={(e) => set(c, Number(e.target.value) || 0)}
                  className="w-20 rounded bg-transparent text-right font-mono text-sm tabular-nums outline-none focus:ring-1 focus:ring-accent"
                />
              </div>
              <input
                id={`fader-${c}`}
                className="fader mt-1"
                type="range"
                min={m.alpha_min}
                max={m.alpha_max}
                step={m.step}
                value={v}
                style={{ ["--track" as string]: track }}
                onChange={(e) => set(c, Number(e.target.value))}
                onDoubleClick={() => set(c, 0)}
              />
              <div className="flex justify-between text-[11px] text-muted">
                <span>← {m.min_label}</span>
                <span>{m.max_label} →</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
