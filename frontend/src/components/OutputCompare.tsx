import { useState } from "react";
import type { Metrics } from "../types/steering";

interface Side {
  text: string | null;
  metrics?: Metrics | null;
}

interface Props {
  baseline: Side;
  steered: Side;
  /** A stamped state on the steered card, e.g. "nearest preset: Sarcastic Comedian". */
  stamp?: string | null;
  /** One sentence under the cards explaining the stamp or an error. */
  note?: string | null;
  error?: boolean;
  loading?: boolean;
}

/** Tiny markdown subset the model actually emits: **bold** and #-headings. Rendered as React nodes, never HTML. */
function renderText(text: string) {
  return text.split("\n").filter((line) => !/^#+\s*$/.test(line)).map((line, i) => {
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    const body = heading ? heading[1] : line;
    const parts = body.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, j) =>
      seg.startsWith("**") && seg.endsWith("**") ? (
        <strong key={j} className="font-semibold text-ink">
          {seg.slice(2, -2)}
        </strong>
      ) : seg.startsWith("`") && seg.endsWith("`") && seg.length > 2 ? (
        <code key={j} className="rounded-[3px] bg-well px-1 py-px text-[0.92em] text-ink">
          {seg.slice(1, -1)}
        </code>
      ) : (
        seg
      ),
    );
    return (
      <span key={i} className={heading ? "font-semibold text-ink" : undefined}>
        {parts}
        {"\n"}
      </span>
    );
  });
}

function Card({ title, sub, side, loading, stamp }: { title: string; sub: string; side: Side; loading?: boolean; stamp?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="relative flex min-h-56 flex-col rounded-lg border border-rule bg-desk">
      <header className="flex items-baseline justify-between gap-3 border-b border-rule px-5 pt-4 pb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          <p className="text-xs text-dim">{sub}</p>
        </div>
        {side.metrics && !loading && (
          <p className="shrink-0 text-xs text-dim">
            {side.metrics.tokens_generated} tokens · {(side.metrics.inference_ms / 1000).toFixed(1)} s
          </p>
        )}
      </header>
      {stamp && !loading && (
        <span
          key={stamp}
          className="stamp absolute -top-3.5 right-4 rounded-[3px] border-[1.5px] border-concise bg-desk px-2 pt-0.5 font-marker text-[15px] text-concise"
        >
          {stamp}
        </span>
      )}
      <div className="px-5 pt-4 pb-5">
        {loading ? (
          <div className="space-y-2.5" aria-busy="true" aria-label="Generating">
            {[92, 78, 85, 64, 40].map((w) => (
              <div key={w} className="h-3 animate-pulse rounded-sm bg-rule" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : side.text ? (
          <>
            <p
              className={`max-w-[70ch] text-[14.5px] leading-[1.65] whitespace-pre-wrap text-body ${
                open ? "" : "max-md:line-clamp-[9]"
              }`}
            >
              {renderText(side.text)}
            </p>
            <button
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="mt-2 text-[13px] text-dim underline decoration-rule-strong underline-offset-4 hover:text-ink md:hidden"
            >
              {open ? "Show less" : "Show the whole answer"}
            </button>
          </>
        ) : (
          <p className="text-sm text-dim">Nothing generated yet. Pick a mix and press Generate.</p>
        )}
      </div>
    </article>
  );
}

export default function OutputCompare({ baseline, steered, stamp, note, error, loading }: Props) {
  return (
    <section aria-labelledby="out-h" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="out-h" className="text-[15px] font-semibold text-ink">
          Same prompt, two answers
        </h2>
        {note && (
          <p role={error ? "alert" : undefined} className={`text-[13px] ${error ? "text-humor" : "text-dim"}`}>
            {note}
          </p>
        )}
      </div>
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Card title="Unsteered" sub="all faders at 0" side={baseline} loading={loading} />
        <Card title="Steered" sub="with your faders" side={steered} loading={loading} stamp={stamp} />
      </div>
    </section>
  );
}
