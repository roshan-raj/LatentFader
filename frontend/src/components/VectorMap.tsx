import { useEffect, useMemo, useRef, useState } from "react";
import { conceptColor, fmt, shortName } from "../explain";
import type { ContrastPrompts, PcaMap, Sliders, Vec2 } from "../types/steering";
import { steeredCoord } from "../utils/pcaMath";

interface Props {
  pcaMap: PcaMap;
  focus: string;
  baseline: Vec2 | null;
  sliders: Sliders;
  /** Coordinate reported by the server for the last generation, drawn as a ring to show agreement. */
  reported?: Vec2 | null;
  /** The prompt behind each dot, for the hover card. Null until loaded (or if it fails to load). */
  prompts: ContrastPrompts | null;
  /** Engineer's view: label the principal axes with the variance they carry. */
  inspect: boolean;
}

/** One contrast-prompt dot as drawn, in CSS pixels. */
interface Hit {
  c: string;
  side: "pos" | "neg";
  i: number;
  x: number;
  y: number;
}
const sameDot = (a: Hit | null, b: Hit | null) => a?.c === b?.c && a?.side === b?.side && a?.i === b?.i;

const C = {
  well: "#121315",
  axis: "#26272b",
  other: "#5a5852",
  neg: "#9d998f",
  tape: "#ebe5d4",
  ground: "#17181a",
};

export default function VectorMap({ pcaMap, focus, baseline, sliders, reported, prompts, inspect }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  // Every dot's on-screen position from the last draw, focused cloud first; hit-testing reads this
  // so it can never disagree with what was painted.
  const dotsRef = useRef<{ focused: Hit[]; other: Hit[] }>({ focused: [], other: [] });
  const [hit, setHit] = useState<Hit | null>(null);
  const pinnedRef = useRef(false);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  const ids = Object.keys(pcaMap.concepts);
  const origin: Vec2 = baseline ?? [0, 0];
  const live = steeredCoord(origin, sliders, pcaMap.concepts);

  // Fixed world bounds: every data point plus the furthest any single fader can reach.
  // Extreme multi-fader mixes can exceed this; those markers are pinned to the edge.
  const bounds = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    let reachX = 0;
    let reachY = 0;
    for (const m of Object.values(pcaMap.concepts)) {
      for (const [x, y] of [...m.positive_points, ...m.negative_points]) {
        xs.push(x);
        ys.push(y);
      }
      reachX = Math.max(reachX, m.alpha_max * Math.abs(m.projected_axis[0]));
      reachY = Math.max(reachY, m.alpha_max * Math.abs(m.projected_axis[1]));
    }
    xs.push(-reachX, reachX);
    ys.push(-reachY, reachY);
    const pad = 0.06;
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const dx = (x1 - x0) * pad || 1;
    const dy = (y1 - y0) * pad || 1;
    return { x0: x0 - dx, x1: x1 + dx, y0: y0 - dy, y1: y1 + dy };
  }, [pcaMap]);

  const centroids = useMemo(() => {
    const mean = (pts: Vec2[]): Vec2 => {
      const n = pts.length || 1;
      return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
    };
    return Object.fromEntries(
      Object.entries(pcaMap.concepts).map(([c, m]) => [c, { pos: mean(m.positive_points), neg: mean(m.negative_points) }]),
    );
  }, [pcaMap]);

  // Per-channel push in map units, in fixed channel order (tip to tail).
  const pushes = ids.map((c, i) => {
    const a = sliders[c] ?? 0;
    const u = pcaMap.concepts[c].projected_axis;
    return { c, i, a, d: [a * u[0], a * u[1]] as Vec2 };
  });
  const active = pushes.filter((p) => p.a !== 0);
  const moved = Math.hypot(live[0] - origin[0], live[1] - origin[1]);
  const dominant = active.reduce<(typeof active)[number] | null>(
    (best, p) => (!best || Math.hypot(...p.d) > Math.hypot(...best.d) ? p : best),
    null,
  );

  const draw = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const { w, h } = sizeRef.current;
    if (!w || !h) return;
    const ctx = cv.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Uniform scale so directions on screen are faithful to the PCA plane.
    const s = Math.min(w / (bounds.x1 - bounds.x0), h / (bounds.y1 - bounds.y0));
    const cx = (bounds.x0 + bounds.x1) / 2;
    const cy = (bounds.y0 + bounds.y1) / 2;
    const M = 10;
    const clampPx = (v: number, max: number) => Math.min(max - M, Math.max(M, v));
    const Xr = (x: number) => w / 2 + (x - cx) * s;
    const Yr = (y: number) => h / 2 - (y - cy) * s;
    const X = (x: number) => clampPx(Xr(x), w);
    const Y = (y: number) => clampPx(Yr(y), h);

    ctx.strokeStyle = C.axis;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Yr(0));
    ctx.lineTo(w, Yr(0));
    ctx.moveTo(Xr(0), 0);
    ctx.lineTo(Xr(0), h);
    ctx.stroke();

    const dots = { focused: [] as Hit[], other: [] as Hit[] };
    const dot = (p: Vec2, color: string, r: number, into?: Hit[], key?: Omit<Hit, "x" | "y">) => {
      const [x, y] = [X(p[0]), Y(p[1])];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (into && key) into.push({ ...key, x, y });
    };

    // other concepts' contrast prompts, faint
    ctx.globalAlpha = 0.35;
    for (const [c, m] of Object.entries(pcaMap.concepts)) {
      if (c === focus) continue;
      m.positive_points.forEach((p, i) => dot(p, C.other, 1.8, dots.other, { c, side: "pos", i }));
      m.negative_points.forEach((p, i) => dot(p, C.other, 1.8, dots.other, { c, side: "neg", i }));
    }
    const fi = ids.indexOf(focus);
    const fm = pcaMap.concepts[focus];
    const fColor = conceptColor(focus, fi);
    ctx.globalAlpha = 0.6;
    fm.negative_points.forEach((p, i) => dot(p, C.neg, 3, dots.focused, { c: focus, side: "neg", i }));
    ctx.globalAlpha = 0.85;
    fm.positive_points.forEach((p, i) => dot(p, fColor, 3, dots.focused, { c: focus, side: "pos", i }));
    ctx.globalAlpha = 1;
    dotsRef.current = dots;

    // engineer's view: name the two principal axes and what share of the spread each carries
    if (inspect) {
      const evr = pcaMap.pca.explained_variance_ratio;
      ctx.font = "500 11px Archivo, ui-sans-serif, system-ui, sans-serif";
      ctx.fillStyle = C.neg;
      // below the axes, away from the rail names that sit at the top and sides
      ctx.textAlign = "right";
      ctx.fillText(`PC1${evr ? ` · ${Math.round(evr[0] * 100)}% of spread` : ""}`, w - 8, Math.min(h - 8, Math.max(16, Yr(0) + 15)));
      ctx.textAlign = "left";
      ctx.fillText(`PC2${evr ? ` · ${Math.round(evr[1] * 100)}% of spread` : ""}`, Math.min(w - 130, Math.max(8, Xr(0) + 6)), h - 8);
    }

    // each fader's rail through the unsteered point
    const railEnds: { c: string; i: number; x: number; y: number; sgn: number }[] = [];
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1;
    ids.forEach((c, i) => {
      const m = pcaMap.concepts[c];
      const [ux, uy] = m.projected_axis;
      ctx.strokeStyle = conceptColor(c, i);
      ctx.globalAlpha = c === focus ? 0.5 : 0.2;
      ctx.beginPath();
      ctx.moveTo(Xr(origin[0] + m.alpha_min * ux), Yr(origin[1] + m.alpha_min * uy));
      ctx.lineTo(Xr(origin[0] + m.alpha_max * ux), Yr(origin[1] + m.alpha_max * uy));
      ctx.stroke();
      const ends = [1, -1].map((sgn) => ({ sgn, x: X(origin[0] + sgn * m.alpha_max * ux), y: Y(origin[1] + sgn * m.alpha_max * uy) }));
      const far = ends.reduce((a, b) =>
        Math.hypot(b.x - X(live[0]), b.y - Y(live[1])) > Math.hypot(a.x - X(live[0]), a.y - Y(live[1])) ? b : a,
      );
      railEnds.push({ c, i, x: far.x, y: far.y, sgn: far.sgn });
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // tip-to-tail pushes, one segment per channel in fixed order
    let [px, py] = origin;
    ctx.lineCap = "round";
    for (const p of pushes) {
      if (!p.a) continue;
      const [nx, ny] = [px + p.d[0], py + p.d[1]];
      ctx.strokeStyle = conceptColor(p.c, p.i);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(X(px), Y(py));
      ctx.lineTo(X(nx), Y(ny));
      ctx.stroke();
      [px, py] = [nx, ny];
    }

    const [bx, by] = [X(origin[0]), Y(origin[1])];
    const [lx, ly] = [X(live[0]), Y(live[1])];

    // the resulting route owns tape-white
    if (active.length > 1 && Math.hypot(lx - bx, ly - by) > 2) {
      ctx.strokeStyle = C.tape;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (reported) {
      ctx.strokeStyle = C.tape;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(X(reported[0]), Y(reported[1]), 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // leader from the tape note to the point it talks about (the note steps back while a dot card is up)
    const note = noteRef.current;
    if (note && window.innerWidth >= 640 && !hit) {
      const ax = note.offsetLeft;
      const ay = note.offsetTop + note.offsetHeight;
      ctx.strokeStyle = "rgba(235,229,212,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax + 12, ay);
      ctx.lineTo(active.length ? lx : bx, active.length ? ly : by);
      ctx.stroke();
    }

    // cloud labels at their centroids
    ctx.font = "500 12px Archivo, ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 5;
    ctx.strokeStyle = C.well;
    const label = (t: string, p: Vec2, color: string) => {
      const x = X(p[0]);
      const y = Y(p[1]) - 14;
      ctx.strokeText(t, x, y);
      ctx.fillStyle = color;
      ctx.fillText(t, x, y);
    };
    label(`${fm.max_label} answers`, centroids[focus].pos, fColor);
    label(`${fm.min_label} answers`, centroids[focus].neg, C.neg);

    // name each rail at its + end so the dotted lines aren't mystery marks
    ctx.font = "500 11px Archivo, ui-sans-serif, system-ui, sans-serif";
    for (const r of railEnds) {
      const m = pcaMap.concepts[r.c];
      ctx.globalAlpha = r.c === focus ? 1 : 0.7;
      ctx.textAlign = r.x > w / 2 ? "right" : "left";
      const tx = Math.min(w - 8, Math.max(8, r.x));
      const ty = Math.min(h - 8, Math.max(16, r.y));
      ctx.strokeText(`${shortName(r.c, m)} ${r.sgn > 0 ? "+" : "−"}`, tx, ty);
      ctx.fillStyle = conceptColor(r.c, r.i);
      ctx.fillText(`${shortName(r.c, m)} ${r.sgn > 0 ? "+" : "−"}`, tx, ty);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";

    // unsteered: hollow square
    ctx.strokeStyle = C.tape;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 5.5, by - 5.5, 11, 11);
    // steered: filled tape dot with a ground ring
    if (active.length) {
      ctx.fillStyle = C.tape;
      ctx.beginPath();
      ctx.arc(lx, ly, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.ground;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // ring the dot whose prompt is on show
    const shown = hit && [...dots.focused, ...dots.other].find((d) => sameDot(d, hit));
    if (shown) {
      ctx.strokeStyle = C.tape;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(shown.x, shown.y, 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  /** Nearest dot within `r` px, trying the focused cloud before the faint ones underneath. */
  const nearestDot = (x: number, y: number, r: number): Hit | null => {
    for (const set of [dotsRef.current.focused, dotsRef.current.other]) {
      let best: Hit | null = null;
      let bestD = r;
      for (const d of set) {
        const dd = Math.hypot(d.x - x, d.y - y);
        if (dd <= bestD) [best, bestD] = [d, dd];
      }
      if (best) return best;
    }
    return null;
  };
  const local = (e: React.PointerEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || pinnedRef.current) return;
    const { x, y } = local(e);
    const d = nearestDot(x, y, 8);
    setHit((prev) => (sameDot(prev, d) ? prev : d));
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && !pinnedRef.current) setHit(null);
  };
  // Touch and pen: a tap (not a scroll) pins the nearest dot's card; tapping empty map clears it.
  const onPointerDown = (e: React.PointerEvent) => {
    downRef.current = local(e);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = downRef.current;
    downRef.current = null;
    const { x, y } = local(e);
    if (!start || Math.hypot(x - start.x, y - start.y) > 10) return;
    const mouse = e.pointerType === "mouse";
    const d = nearestDot(x, y, mouse ? 8 : 16);
    const again = pinnedRef.current && sameDot(hit, d);
    // Mouse: click pins the card so the cursor can wander; click the same dot (or empty map) to release.
    // Touch: tap shows the card, tap the same dot or empty map to dismiss.
    pinnedRef.current = !!d && !again;
    setHit(again && !mouse ? null : d);
  };

  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const wrap = wrapRef.current!;
    const cv = canvasRef.current!;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: width, h: height };
      pinnedRef.current = false;
      setHit(null);
      cv.width = Math.round(width * dpr);
      cv.height = Math.round(height * dpr);
      drawRef.current();
    });
    ro.observe(wrap);
    // the canvas labels use Archivo; redraw once it has loaded
    document.fonts?.ready.then(() => drawRef.current());
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => drawRef.current());
    return () => cancelAnimationFrame(id);
  });

  const fm = pcaMap.concepts[focus];
  const fColor = conceptColor(focus, ids.indexOf(focus));
  const evr = pcaMap.pca.explained_variance_ratio;
  const kept = evr ? Math.round((evr[0] + evr[1]) * 100) : null;

  let noteHead: string;
  let noteBody: string;
  if (!dominant) {
    noteHead = "your prompt";
    noteBody = `The square is where your prompt sits inside the model at layer ${pcaMap.target_layer}. Move a fader to push it.`;
  } else {
    const dm = pcaMap.concepts[dominant.c];
    const [toward, from] = dominant.a > 0 ? [dm.max_label, dm.min_label] : [dm.min_label, dm.max_label];
    noteHead = `pushed ${fmt(moved, false)} units`;
    noteBody =
      active.length > 1
        ? `Mostly along ${shortName(dominant.c, dm)}: the way ${toward.toLowerCase()} answers differ from ${from.toLowerCase()} ones.`
        : `Along ${shortName(dominant.c, dm)}: the way ${toward.toLowerCase()} answers differ from ${from.toLowerCase()} ones.`;
  }

  return (
    <figure className="flex flex-col gap-2.5">
      <div
        ref={wrapRef}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (downRef.current = null)}
        className={`relative h-[280px] overflow-hidden rounded-lg border border-rule bg-well lg:h-[270px] ${hit ? "cursor-pointer" : ""}`}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          role="img"
          aria-label={`Map of the model's internal state at layer ${pcaMap.target_layer}, flattened to two dimensions. ${
            dominant ? `Your mix pushed the prompt ${fmt(moved, false)} units.` : "No steering applied."
          }`}
        />
        <div
          ref={noteRef}
          key={noteHead.split(" ")[0] + (dominant?.c ?? "")}
          className={`tape note-swap pointer-events-none absolute top-3 right-3 hidden w-[230px] px-3 pt-2 pb-1.5 transition-opacity duration-150 sm:block ${
            hit ? "opacity-0" : ""
          }`}
        >
          <p className="text-[19px] leading-none">{noteHead}</p>
          <p className="mt-1 font-hand text-[17px] leading-snug">{noteBody}</p>
        </div>
        {hit && <DotCard hit={hit} pcaMap={pcaMap} prompts={prompts} size={sizeRef.current} />}
      </div>
      <div className="tape px-3 pt-2 pb-1.5 sm:hidden">
        <p className="text-[19px] leading-none">{noteHead}</p>
        <p className="mt-1 font-hand text-[17px] leading-snug">{noteBody}</p>
      </div>
      <figcaption className="space-y-2">
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-dim">
          <li className="flex items-center gap-1.5">
            <i className="size-2 rounded-full" style={{ background: fColor }} />
            {fm.positive_points.length} told “{fm.max_label.toLowerCase()}”
          </li>
          <li className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-dim" />
            {fm.negative_points.length} told “{fm.min_label.toLowerCase()}”
          </li>
          <li className="flex items-center gap-1.5">
            <i className="size-1.5 rounded-full bg-[#5a5852]" />
            other faders
          </li>
          <li className="flex items-center gap-1.5">
            <i className="w-3 border-t border-dotted border-dim" />
            fader paths
          </li>
          <li className="flex items-center gap-1.5">
            <i className="size-2.5 border-2 border-tape" />
            unsteered
          </li>
          <li className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-full bg-tape" />
            steered
          </li>
          {reported && (
            <li className="flex items-center gap-1.5">
              <i className="size-2.5 rounded-full border border-tape" />
              measured landing
            </li>
          )}
        </ul>
        <p className="text-[13px] leading-relaxed text-dim text-pretty">
          Each dot is a prompt's {pcaMap.hidden_dim.toLocaleString()}-number state, flattened to 2D with PCA
          {kept != null && ` (keeps ~${kept}% of the spread)`}. The flattening is linear, so the point moves without running the model.{" "}
          <span className="text-body">Hover or tap a dot to see the prompt that made it.</span>
        </p>
        {inspect && (
          <p className="text-[13px] leading-relaxed text-dim text-pretty">
            <span className="font-medium text-body">How much of each push this map can show:</span>{" "}
            {ids.map((c, i) => {
              const m = pcaMap.concepts[c];
              return (
                <span key={c}>
                  {i > 0 && ", "}
                  <span style={{ color: conceptColor(c, i) }}>{shortName(c, m)}</span>{" "}
                  {Math.round(Math.hypot(...m.projected_axis) * 100)}%
                </span>
              );
            })}
            . Each direction is one unit long in {pcaMap.hidden_dim.toLocaleString()} dimensions; that's the share of it lying
            in this flat view. The rest moves the model in ways the map can't draw.
          </p>
        )}
      </figcaption>
    </figure>
  );
}

/** The prompt behind one dot: the system prompt it was told, and the question it answered. */
function DotCard({
  hit,
  pcaMap,
  prompts,
  size,
}: {
  hit: Hit;
  pcaMap: PcaMap;
  prompts: ContrastPrompts | null;
  size: { w: number; h: number };
}) {
  const ids = Object.keys(pcaMap.concepts);
  const ci = ids.indexOf(hit.c);
  const m = pcaMap.concepts[hit.c];
  const pair = prompts?.[hit.c]?.[hit.i];
  const color = hit.side === "pos" ? conceptColor(hit.c, ci) : "#9d998f";
  const told = hit.side === "pos" ? m.max_label : m.min_label;
  const n = hit.side === "pos" ? m.positive_points.length : m.negative_points.length;

  // Sit beside the dot on whichever side has room; stay inside the map.
  const W = Math.min(264, size.w - 16);
  const right = hit.x < size.w / 2;
  const left = Math.min(Math.max(8, right ? hit.x + 14 : hit.x - 14 - W), size.w - W - 8);
  const below = hit.y < size.h / 2;
  const pos = below ? { top: Math.max(8, hit.y - 10) } : { bottom: Math.max(8, size.h - hit.y - 10) };

  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 rounded-md border border-rule-strong bg-desk/95 px-3 py-2.5 shadow-[0_6px_18px_-6px_rgb(0_0_0/0.7)] backdrop-blur-sm"
      style={{ left, width: W, ...pos }}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-dim">
        <i className="size-2 rounded-full" style={{ background: color }} />
        {shortName(hit.c, m)} set · told “{told.toLowerCase()}” · {hit.i + 1} of {n}
      </p>
      {pair ? (
        <>
          <p className="mt-1.5 text-[13px] leading-snug text-ink text-pretty">“{hit.side === "pos" ? pair.pos : pair.neg}”</p>
          <p className="mt-1 text-[13px] leading-snug text-body">
            <span className="text-dim">Q:</span> {pair.q}
          </p>
        </>
      ) : (
        <p className="mt-1.5 text-[13px] text-dim">{prompts ? "No prompt recorded for this dot." : "Loading the prompt text…"}</p>
      )}
    </div>
  );
}
