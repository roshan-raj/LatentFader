import type { Metrics } from "../types/steering";

interface Side {
  text: string | null;
  metrics?: Metrics | null;
}

interface Props {
  baseline: Side;
  steered: Side;
  equation: string;
  note?: string | null;
  loading?: boolean;
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-muted tabular-nums">{children}</span>;
}

function Card({ title, side, accent, loading }: { title: string; side: Side; accent?: boolean; loading?: boolean }) {
  return (
    <article className={`flex min-h-48 flex-col rounded-lg border bg-panel p-4 ${accent ? "border-accent/40" : "border-line"}`}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h3 className={`text-xs font-semibold uppercase tracking-wider ${accent ? "text-accent" : "text-muted"}`}>{title}</h3>
        {side.metrics && (
          <div className="flex gap-1.5">
            <Badge>{side.metrics.tokens_generated} tok</Badge>
            <Badge>{(side.metrics.inference_ms / 1000).toFixed(2)} s</Badge>
          </div>
        )}
      </header>
      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[90, 75, 82, 60].map((w) => (
            <div key={w} className="h-3 animate-pulse rounded bg-line" style={{ width: `${w}%` }} />
          ))}
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{side.text ?? <span className="text-muted">—</span>}</p>
      )}
    </article>
  );
}

export default function OutputCompare({ baseline, steered, equation, note, loading }: Props) {
  return (
    <section aria-label="Output comparison" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <code className="font-mono text-sm text-accent">{equation}</code>
        {note && <span className="text-xs text-muted">{note}</span>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Card title="Unsteered (α = 0)" side={baseline} loading={loading} />
        <Card title="Steered" side={steered} accent loading={loading} />
      </div>
    </section>
  );
}
