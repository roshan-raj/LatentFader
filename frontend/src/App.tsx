import { useEffect, useMemo, useRef, useState } from "react";
import SignalPath from "./components/SignalPath";
import Equation from "./components/Equation";
import MixingConsole from "./components/MixingConsole";
import OutputCompare from "./components/OutputCompare";
import VectorMap from "./components/VectorMap";
import { mixSummary } from "./explain";
import { resolvePresets } from "./presets";
import { ApiError, generateLive, loadContrastPrompts, loadDemoData, loadPcaMap, loadRuntimeConfig } from "./services/api";
import type { ContrastPrompts, DemoData, GenerateResponse, Mode, PcaMap, Readings, Sliders, Vec2 } from "./types/steering";
import { sliderDistance, zeroSliders } from "./utils/pcaMath";

/** The mix a first visit opens on, so the difference is visible before anything is touched. */
const OPENING_PRESET = "Sarcastic Comedian";

export default function App() {
  const [pcaMap, setPcaMap] = useState<PcaMap | null>(null);
  const [demo, setDemo] = useState<DemoData | null>(null);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([loadPcaMap(), loadDemoData(), loadRuntimeConfig()])
      .then(([p, d, cfg]) => {
        setPcaMap(p);
        setDemo(d);
        setLiveEnabled(cfg.liveEnabled);
      })
      .catch((e) => setLoadError(String(e.message ?? e)));
  }, []);

  if (loadError)
    return (
      <Shell>
        <p className="text-humor">Couldn't load the model data ({loadError}). Reload the page to try again.</p>
      </Shell>
    );
  if (!pcaMap || !demo)
    return (
      <Shell>
        <p className="text-dim">Loading the model's map…</p>
      </Shell>
    );
  return <Studio pcaMap={pcaMap} demo={demo} liveEnabled={liveEnabled} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-[1440px] px-5 py-10 lg:px-8">{children}</main>;
}

function Studio({ pcaMap, demo, liveEnabled }: { pcaMap: PcaMap; demo: DemoData; liveEnabled: boolean }) {
  const concepts = pcaMap.concepts;
  const ids = Object.keys(concepts);
  const presets = useMemo(() => resolvePresets(concepts), [concepts]);
  const opening = presets.find((p) => p.name === OPENING_PRESET)?.sliders ?? zeroSliders(concepts);
  const [mode, setMode] = useState<Mode>("static");
  const [sliders, setSliders] = useState<Sliders>(opening);
  const [focus, setFocus] = useState(() =>
    ids.reduce((best, c) => (Math.abs(opening[c] ?? 0) > Math.abs(opening[best] ?? 0) ? c : best), ids[0]),
  );
  const [promptId, setPromptId] = useState(demo.prompts[0]?.id);

  // The text behind each map dot: not needed for first paint, so it loads alongside. On failure the cards say so.
  const [contrastPrompts, setContrastPrompts] = useState<ContrastPrompts | null>(null);
  useEffect(() => {
    loadContrastPrompts()
      .then(setContrastPrompts)
      .catch(() => setContrastPrompts({}));
  }, []);

  // "Show the math": numbers and annotations layered over the desk. Remembered between visits.
  const [inspect, setInspect] = useState(() => {
    try {
      return localStorage.getItem("lf:inspect") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("lf:inspect", inspect ? "1" : "0");
    } catch {
      /* private mode: just don't remember */
    }
  }, [inspect]);
  const demoPrompt = demo.prompts.find((p) => p.id === promptId) ?? demo.prompts[0];

  // live mode state
  const [livePrompt, setLivePrompt] = useState(demoPrompt?.prompt ?? "");
  const [liveResult, setLiveResult] = useState<(GenerateResponse & { sliders: Sliders }) | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Screen readers hear the mix once dragging settles, not on every step.
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAnnounce(mixSummary(sliders, concepts)), 400);
    return () => clearTimeout(t);
  }, [sliders, concepts]);

  const activePreset = presets.find((p) => sliderDistance(p.sliders, sliders, concepts) < 1e-6)?.name ?? null;
  const allZero = ids.every((c) => (sliders[c] ?? 0) === 0);

  // ---- static mode: show the nearest precomputed preset -------------------
  const nearest = useMemo(() => {
    if (!demoPrompt) return null;
    let best = demoPrompt.presets[0];
    let bestD = Infinity;
    for (const p of demoPrompt.presets) {
      const d = sliderDistance(p.sliders, sliders, concepts);
      if (d < bestD) [best, bestD] = [p, d];
    }
    return { preset: best, exact: bestD < 1e-6 };
  }, [demoPrompt, sliders, concepts]);

  const runLive = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setLiveError(null);
    try {
      const snapshot = { ...sliders };
      const r = await generateLive({ prompt: livePrompt.trim(), sliders: snapshot, compare_baseline: true }, ctrl.signal);
      setLiveResult({ ...r, sliders: snapshot });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setLiveError(e instanceof ApiError ? e.message : String(e));
    } finally {
      if (abortRef.current === ctrl) setLoading(false);
    }
  };

  let baselineCoord: Vec2 | null;
  let startReading: Readings | null;
  let reported: Vec2 | null = null;
  let compare: React.ComponentProps<typeof OutputCompare>;

  if (mode === "static" && demoPrompt && nearest) {
    baselineCoord = demoPrompt.baseline_coord;
    startReading = demoPrompt.baseline_reading ?? null;
    if (nearest.exact) reported = nearest.preset.steered_coord;
    const presetCount = demoPrompt.presets.length;
    compare = {
      baseline: { text: demoPrompt.baseline_output, metrics: demoPrompt.baseline_metrics },
      steered: { text: nearest.preset.output, metrics: nearest.preset.metrics },
      stamp: nearest.exact ? null : `nearest preset: ${nearest.preset.name}`,
      note: allZero
        ? "All faders at 0, so both answers are the same."
        : nearest.exact
          ? `A real answer, generated ahead of time for this exact mix.`
          : `Answers are pre-generated for ${presetCount} mixes. The map shows your exact mix; the text is the closest one${
              liveEnabled ? ". Switch to Live GPU for the exact mix." : "."
            }`,
    };
  } else {
    const fresh = liveResult && sliderDistance(liveResult.sliders, sliders, concepts) < 1e-6;
    baselineCoord = liveResult?.coordinates.baseline ?? demo.prompts.find((p) => p.prompt === livePrompt.trim())?.baseline_coord ?? null;
    startReading =
      liveResult?.readings?.baseline ?? demo.prompts.find((p) => p.prompt === livePrompt.trim())?.baseline_reading ?? null;
    if (fresh) reported = liveResult!.coordinates.steered;
    compare = {
      baseline: { text: liveResult?.baseline_output ?? null },
      steered: { text: liveResult?.steered_output ?? null, metrics: liveResult?.metrics },
      stamp: liveResult && !fresh ? "faders moved since this run" : null,
      note: liveError ?? (liveResult && !fresh ? "Press Generate to hear the new mix." : null),
      error: !!liveError,
      loading,
    };
  }

  return (
    <div className="min-h-screen bg-ground text-ink">
      <header className="border-b border-rule">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 lg:px-8">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[18px] font-semibold tracking-[-0.015em]">LatentFader</h1>
            <span className="hidden text-[13px] text-dim sm:inline">
              {pcaMap.model_id.split("/")[1]} · steering at layer {pcaMap.target_layer} of {pcaMap.num_layers ?? 36}
            </span>
          </div>

          <div role="radiogroup" aria-label="Mode" className="flex rounded-lg bg-desk p-[3px]">
            {(["static", "live"] as Mode[]).map((m) => {
              const disabled = m === "live" && !liveEnabled;
              const on = mode === m;
              return (
                <button
                  key={m}
                  role="radio"
                  aria-checked={on}
                  disabled={disabled}
                  title={disabled ? "The GPU worker isn't switched on yet" : undefined}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed ${
                    on ? "bg-rule-strong text-ink" : "text-dim hover:text-ink disabled:hover:text-dim"
                  }`}
                >
                  {m === "static" ? "Showcase" : disabled ? "Live GPU (off)" : "Live GPU"}
                </button>
              );
            })}
          </div>

          <button
            role="switch"
            aria-checked={inspect}
            onClick={() => setInspect((v) => !v)}
            className="group flex items-center gap-2 rounded-md px-1 py-1.5 text-[13px] font-medium text-dim transition-colors duration-150 hover:text-ink aria-checked:text-ink"
          >
            <span
              aria-hidden
              className="relative h-[18px] w-8 rounded-full bg-desk shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)] transition-colors duration-200 group-aria-checked:bg-rule-strong"
            >
              <span className="absolute top-[3px] left-[3px] size-3 rounded-full bg-dim transition-[translate,background-color] duration-200 ease-out-expo group-aria-checked:translate-x-[14px] group-aria-checked:bg-tape" />
            </span>
            Show the math
          </button>

          {mode === "static" ? (
            <label className="flex min-w-0 basis-full items-center gap-2.5 text-[13px] text-dim sm:basis-auto lg:ml-auto">
              Prompt
              <select
                value={demoPrompt?.id}
                onChange={(e) => setPromptId(e.target.value)}
                className="w-0 min-w-0 flex-1 rounded-md border border-rule-strong bg-desk py-1.5 pr-8 pl-3 text-[14px] text-ink outline-none focus:border-tape sm:w-72 sm:flex-none"
              >
                {demo.prompts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.prompt}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <form
              className="flex w-full items-center gap-2 lg:ml-auto lg:w-auto"
              onSubmit={(e) => {
                e.preventDefault();
                if (!loading && livePrompt.trim()) runLive();
              }}
            >
              <label htmlFor="live-prompt" className="sr-only">
                Your prompt
              </label>
              <input
                id="live-prompt"
                value={livePrompt}
                maxLength={500}
                onChange={(e) => setLivePrompt(e.target.value)}
                placeholder="Ask anything"
                className="min-w-0 flex-1 rounded-md border border-rule-strong bg-desk px-3 py-1.5 text-[14px] text-ink outline-none placeholder:text-dim focus:border-tape lg:w-96"
              />
              <span className="hidden text-xs text-dim sm:inline">{livePrompt.length}/500</span>
              <button
                type="submit"
                disabled={loading || !livePrompt.trim()}
                className="rounded-md bg-tape px-4 py-1.5 text-[14px] font-semibold text-tape-ink transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {loading ? "Generating…" : "Generate"}
              </button>
            </form>
          )}
        </div>
      </header>

      <main className="mx-auto grid max-w-[1440px] grid-cols-[minmax(0,1fr)] lg:grid-cols-[460px_minmax(0,1fr)]">
        <aside className="border-rule bg-desk lg:border-x">
          <div className="px-5 py-6 lg:sticky lg:top-0 lg:max-h-screen lg:overflow-y-auto lg:px-8">
            <MixingConsole
              pcaMap={pcaMap}
              sliders={sliders}
              onChange={setSliders}
              focus={focus}
              onFocus={setFocus}
              presets={presets}
              activePreset={activePreset}
              inspect={inspect}
              start={startReading}
            />
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-8 px-5 py-6 lg:px-8">
          <div className="order-2 lg:order-none">
            <SignalPath pcaMap={pcaMap} sliders={sliders} />
          </div>
          <section aria-labelledby="map-h" className="order-3 space-y-3 lg:order-none">
            <h2 id="map-h" className="text-[15px] font-semibold text-ink">
              Where your prompt sits inside the model
            </h2>
            <VectorMap
              pcaMap={pcaMap}
              focus={focus}
              baseline={baselineCoord}
              sliders={sliders}
              reported={reported}
              prompts={contrastPrompts}
              inspect={inspect}
            />
          </section>
          <div className="order-4 lg:order-none">
            <Equation pcaMap={pcaMap} sliders={sliders} inspect={inspect} focus={focus} start={startReading} />
          </div>
          <div className="order-1 lg:order-none">
            <OutputCompare {...compare} />
          </div>
          <footer className="order-5 border-t border-rule pt-5 pb-2 text-[13px] text-dim lg:order-none">
            Every answer here is a real {pcaMap.model_id.split("/")[1]} generation. Showcase answers were generated ahead of time
            for {demo.prompts.length} prompts.
          </footer>
        </div>
      </main>

      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </div>
  );
}
