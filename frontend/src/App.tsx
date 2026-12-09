import { useEffect, useMemo, useRef, useState } from "react";
import MixingConsole from "./components/MixingConsole";
import OutputCompare from "./components/OutputCompare";
import VectorMap from "./components/VectorMap";
import { resolvePresets } from "./presets";
import { ApiError, generateLive, loadDemoData, loadPcaMap, loadRuntimeConfig } from "./services/api";
import type { DemoData, GenerateResponse, Mode, PcaMap, Sliders, Vec2 } from "./types/steering";
import { equation, sliderDistance, zeroSliders } from "./utils/pcaMath";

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

  if (loadError) return <Shell><p className="text-red-300">Could not load model data: {loadError}</p></Shell>;
  if (!pcaMap || !demo) return <Shell><p className="text-muted">Loading activation map…</p></Shell>;
  return <Studio pcaMap={pcaMap} demo={demo} liveEnabled={liveEnabled} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-7xl px-5 py-10">{children}</main>;
}

function Studio({ pcaMap, demo, liveEnabled }: { pcaMap: PcaMap; demo: DemoData; liveEnabled: boolean }) {
  const concepts = pcaMap.concepts;
  const presets = useMemo(() => resolvePresets(concepts), [concepts]);
  const [mode, setMode] = useState<Mode>("static");
  const [sliders, setSliders] = useState<Sliders>(() => zeroSliders(concepts));
  const [focus, setFocus] = useState(Object.keys(concepts)[0]);
  const [promptId, setPromptId] = useState(demo.prompts[0]?.id);
  const demoPrompt = demo.prompts.find((p) => p.id === promptId) ?? demo.prompts[0];

  // live mode state
  const [livePrompt, setLivePrompt] = useState(demoPrompt?.prompt ?? "");
  const [liveResult, setLiveResult] = useState<(GenerateResponse & { sliders: Sliders }) | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activePreset = presets.find((p) => sliderDistance(p.sliders, sliders, concepts) < 1e-6)?.name ?? null;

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
  let reported: Vec2 | null = null;
  let compare: React.ComponentProps<typeof OutputCompare>;

  if (mode === "static" && demoPrompt && nearest) {
    baselineCoord = demoPrompt.baseline_coord;
    if (nearest.exact) reported = nearest.preset.steered_coord;
    compare = {
      baseline: { text: demoPrompt.baseline_output, metrics: demoPrompt.baseline_metrics },
      steered: { text: nearest.preset.output, metrics: nearest.preset.metrics },
      equation: equation(sliders),
      note: nearest.exact
        ? `Precomputed: ${nearest.preset.name}`
        : `Showing nearest precomputed preset (${nearest.preset.name}). The map previews your exact mix${liveEnabled ? "; switch to Live to generate it" : ""}.`,
    };
  } else {
    const fresh = liveResult && liveResult.sliders && sliderDistance(liveResult.sliders, sliders, concepts) < 1e-6;
    baselineCoord = liveResult?.coordinates.baseline ?? demo.prompts.find((p) => p.prompt === livePrompt.trim())?.baseline_coord ?? null;
    if (fresh) reported = liveResult!.coordinates.steered;
    compare = {
      baseline: { text: liveResult?.baseline_output ?? null },
      steered: { text: liveResult?.steered_output ?? null, metrics: liveResult?.metrics },
      equation: equation(sliders),
      note: liveError ?? (liveResult && !fresh ? "Sliders changed since the last generation." : null),
      loading,
    };
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">LatentFader</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Steer {pcaMap.model_id.split("/")[1]} by adding concept vectors to its residual stream at layer {pcaMap.target_layer} (contrastive
            activation addition). No system prompt, no fine-tuning: the map shows where each mix moves the prompt's final-token activation.
          </p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <aside className="space-y-6">
          <MixingConsole
            concepts={concepts}
            sliders={sliders}
            onChange={setSliders}
            focus={focus}
            onFocus={setFocus}
            presets={presets}
            activePreset={activePreset}
            mode={mode}
            onMode={setMode}
            liveEnabled={liveEnabled}
          />

          {mode === "static" ? (
            <section aria-label="Demo prompt" className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Prompt</h2>
              <div className="flex flex-wrap gap-2">
                {demo.prompts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setPromptId(p.id)}
                    aria-pressed={p.id === demoPrompt?.id}
                    className={`rounded-md border px-2.5 py-1.5 text-left text-xs ${
                      p.id === demoPrompt?.id ? "border-paper text-paper" : "border-line text-muted hover:text-paper"
                    }`}
                  >
                    {p.prompt}
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section aria-label="Custom prompt" className="space-y-2">
              <label htmlFor="live-prompt" className="text-xs font-semibold uppercase tracking-wider text-muted">
                Custom prompt
              </label>
              <textarea
                id="live-prompt"
                value={livePrompt}
                maxLength={500}
                rows={3}
                onChange={(e) => setLivePrompt(e.target.value)}
                className="w-full resize-none rounded-md border border-line bg-panel p-3 text-sm outline-none focus:border-accent"
              />
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="tabular-nums">{livePrompt.length}/500</span>
                <button
                  onClick={runLive}
                  disabled={loading || !livePrompt.trim()}
                  className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-ink disabled:opacity-50"
                >
                  {loading ? "Generating…" : "Generate"}
                </button>
              </div>
            </section>
          )}
        </aside>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-label="Activation map" className="rounded-xl border border-line bg-panel p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Layer {pcaMap.target_layer} residual stream · PCA
              </h2>
              <span className="text-xs text-muted">Showing {concepts[focus].label} contrast set</span>
            </div>
            <div className="h-[380px]">
              <VectorMap pcaMap={pcaMap} focus={focus} baseline={baselineCoord} sliders={sliders} reported={reported} />
            </div>
          </section>
          <OutputCompare {...compare} />
        </div>
      </div>
    </main>
  );
}
