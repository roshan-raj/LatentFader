import type { DemoData, GenerateRequest, GenerateResponse, PcaMap } from "../types/steering";

const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
export const LIVE_ENABLED = import.meta.env.VITE_ENABLE_LIVE_MODE === "true" && API_URL !== "";

const base = import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${base}${path}`);
  if (!r.ok) throw new Error(`failed to load ${path}: ${r.status}`);
  return r.json() as Promise<T>;
}

export const loadPcaMap = () => getJson<PcaMap>("data/pca_map.json");
export const loadDemoData = () => getJson<DemoData>("data/demo_data.json");

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter?: number) {
    super(message);
  }
}

export async function generateLive(req: GenerateRequest, signal?: AbortSignal): Promise<GenerateResponse> {
  if (!LIVE_ENABLED) throw new ApiError("Live mode is not configured", 0);
  let r: Response;
  try {
    r = await fetch(`${API_URL}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("Network error reaching the inference API", 0);
  }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) {
    const retry = Number(r.headers.get("Retry-After") ?? body.retry_after) || undefined;
    const msg =
      r.status === 429
        ? `Hourly limit reached. Try again in ${Math.ceil((retry ?? 3600) / 60)} min.`
        : r.status === 504
          ? "The GPU worker is warming up or timed out. Try again in a moment."
          : (body.error ?? `Request failed (${r.status})`);
    throw new ApiError(msg, r.status, retry);
  }
  return body as GenerateResponse;
}
