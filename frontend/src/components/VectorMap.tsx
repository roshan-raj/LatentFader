import { useEffect, useMemo, useRef } from "react";
import type { PcaMap, Sliders, Vec2 } from "../types/steering";
import { steeredCoord } from "../utils/pcaMath";

interface Props {
  pcaMap: PcaMap;
  focus: string;
  baseline: Vec2 | null;
  sliders: Sliders;
  /** Coordinate reported by the server for the last generation, drawn as a ring to show agreement. */
  reported?: Vec2 | null;
}

const COLORS = { pos: "#34d399", neg: "#60a5fa", other: "#3a4250", accent: "#f5b544", paper: "#e6e9ef", grid: "#1f242d" };

export default function VectorMap({ pcaMap, focus, baseline, sliders, reported }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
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
    const pad = 0.08;
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const dx = (x1 - x0) * pad || 1;
    const dy = (y1 - y0) * pad || 1;
    return { x0: x0 - dx, x1: x1 + dx, y0: y0 - dy, y1: y1 + dy };
  }, [pcaMap]);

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
    const M = 8;
    const clampPx = (v: number, max: number) => Math.min(max - M, Math.max(M, v));
    const Xr = (x: number) => w / 2 + (x - cx) * s;
    const Yr = (y: number) => h / 2 - (y - cy) * s;
    // Markers are pinned inside the canvas; lines use the raw transform and are clipped.
    const X = (x: number) => clampPx(Xr(x), w);
    const Y = (y: number) => clampPx(Yr(y), h);

    // axes through the PCA origin
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Yr(0));
    ctx.lineTo(w, Yr(0));
    ctx.moveTo(Xr(0), 0);
    ctx.lineTo(Xr(0), h);
    ctx.stroke();

    const dot = (p: Vec2, color: string, r: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(X(p[0]), Y(p[1]), r, 0, Math.PI * 2);
      ctx.fill();
    };

    // other concepts, faint
    for (const [c, m] of Object.entries(pcaMap.concepts)) {
      if (c === focus) continue;
      ctx.globalAlpha = 0.35;
      for (const p of [...m.positive_points, ...m.negative_points]) dot(p, COLORS.other, 2);
    }
    ctx.globalAlpha = 0.85;
    const fm = pcaMap.concepts[focus];
    for (const p of fm.negative_points) dot(p, COLORS.neg, 3);
    for (const p of fm.positive_points) dot(p, COLORS.pos, 3);
    ctx.globalAlpha = 1;

    // faint per-concept axes through the baseline, spanning [alpha_min, alpha_max]
    for (const [c, m] of Object.entries(pcaMap.concepts)) {
      const [ux, uy] = m.projected_axis;
      ctx.strokeStyle = c === focus ? "#ffffff40" : "#ffffff18";
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(Xr(origin[0] + m.alpha_min * ux), Yr(origin[1] + m.alpha_min * uy));
      ctx.lineTo(Xr(origin[0] + m.alpha_max * ux), Yr(origin[1] + m.alpha_max * uy));
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // dashed steering arrow baseline -> live
    const [bx, by] = [X(origin[0]), Y(origin[1])];
    const [lx, ly] = [X(live[0]), Y(live[1])];
    const len = Math.hypot(lx - bx, ly - by);
    if (len > 2) {
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.setLineDash([]);
      const a = Math.atan2(ly - by, lx - bx);
      ctx.fillStyle = COLORS.accent;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - 10 * Math.cos(a - 0.4), ly - 10 * Math.sin(a - 0.4));
      ctx.lineTo(lx - 10 * Math.cos(a + 0.4), ly - 10 * Math.sin(a + 0.4));
      ctx.closePath();
      ctx.fill();
    }

    if (reported) {
      ctx.strokeStyle = COLORS.paper;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(X(reported[0]), Y(reported[1]), 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // baseline marker: hollow square
    ctx.strokeStyle = COLORS.paper;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 5, by - 5, 10, 10);
    // live marker
    dot(live, COLORS.accent, 6);
    ctx.strokeStyle = "#0e1014";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Keep the latest draw in a ref so the ResizeObserver always uses current props.
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const cv = canvasRef.current!;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: width, h: height };
      cv.width = Math.round(width * dpr);
      cv.height = Math.round(height * dpr);
      drawRef.current();
    });
    ro.observe(cv);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => drawRef.current());
    return () => cancelAnimationFrame(id);
  });

  const fm = pcaMap.concepts[focus];
  return (
    <figure className="flex h-full flex-col">
      <canvas
        ref={canvasRef}
        className="min-h-[320px] w-full flex-1 rounded-md bg-ink"
        role="img"
        aria-label={`PCA map of layer ${pcaMap.target_layer} activations. Steered point at (${live[0].toFixed(2)}, ${live[1].toFixed(2)}).`}
      />
      <figcaption className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-neg" />{fm.min_label} prompts</span>
        <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-pos" />{fm.max_label} prompts</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 border-2 border-paper" />Baseline</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-accent" />Steered (live)</span>
        {reported && <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full border border-paper" />Server-measured</span>}
        <span className="ml-auto font-mono tabular-nums">
          ({live[0].toFixed(2)}, {live[1].toFixed(2)})
        </span>
      </figcaption>
    </figure>
  );
}
