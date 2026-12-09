import type { ContrastPrompts, DemoData, GenerateRequest, GenerateResponse, PcaMap } from "../types/steering";

const base = import.meta.env.BASE_URL;

/**
 * Live-mode settings. In production SST writes /config.json at deploy time with the
 * Lambda Function URL; in local dev it falls back to VITE_API_URL / VITE_ENABLE_LIVE_MODE.
 */
export interface RuntimeConfig {
  apiUrl: string;
  liveEnabled: boolean;
}

let runtimeConfig: RuntimeConfig = {
  apiUrl: (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, ""),
  liveEnabled: import.meta.env.VITE_ENABLE_LIVE_MODE === "true",
};

export async function loadRuntimeConfig(): Promise<RuntimeConfig> {
  try {
    const r = await fetch(`${base}config.json`, { cache: "no-cache" });
    if (r.ok && r.headers.get("content-type")?.includes("json")) {
      const c = (await r.json()) as Partial<RuntimeConfig>;
      if (c.apiUrl) runtimeConfig = { apiUrl: c.apiUrl.replace(/\/$/, ""), liveEnabled: c.liveEnabled !== false };
    }
  } catch {
    /* no runtime config: keep build-time defaults */
  }
  runtimeConfig.liveEnabled = runtimeConfig.liveEnabled && runtimeConfig.apiUrl !== "";
  return runtimeConfig;
}

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${base}${path}`);
  if (!r.ok) throw new Error(`failed to load ${path}: ${r.status}`);
  return r.json() as Promise<T>;
}

export const loadPcaMap = () => getJson<PcaMap>("data/pca_map.json");
export const loadDemoData = () => getJson<DemoData>("data/demo_data.json");
export const loadContrastPrompts = () => getJson<ContrastPrompts>("data/contrast_prompts.json");

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter?: number) {
    super(message);
  }
}

export async function generateLive(req: GenerateRequest, signal?: AbortSignal): Promise<GenerateResponse> {
  if (!runtimeConfig.liveEnabled) throw new ApiError("Live mode is not configured", 0);
  let r: Response;
  try {
    r = await fetch(`${runtimeConfig.apiUrl}/generate`, {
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
