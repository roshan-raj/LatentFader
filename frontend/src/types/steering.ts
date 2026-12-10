export type Vec2 = [number, number];
export type Sliders = Record<string, number>;

export interface ConceptMeta {
  label: string;
  min_label: string;
  max_label: string;
  alpha_min: number;
  alpha_max: number;
  step: number;
  projected_axis: Vec2;
  fisher_score?: number;
  positive_points: Vec2[];
  negative_points: Vec2[];
  /** Mean h·v̂ at the steering layer for each prompt group: where the two groups sit on the level meter. */
  cluster_readings?: { pos: number; neg: number };
}

/** h·v̂ at the steering layer (the prompt's last token), per concept. What each level meter reads. */
export type Readings = Record<string, number>;

export interface PcaMap {
  model_id: string;
  target_layer: number;
  hidden_dim: number;
  num_layers?: number;
  mean_residual_norm?: number;
  /** Per-layer separation (each concept's Fisher score scaled to its best layer, then averaged). */
  layer_scores?: Record<string, number>;
  /** Cosine between each pair of steering directions. */
  direction_cosines?: Record<string, Record<string, number>>;
  pca: { mean: number[]; components: number[][]; explained_variance_ratio?: number[] };
  concepts: Record<string, ConceptMeta>;
}

export interface Metrics {
  inference_ms: number;
  tokens_generated: number;
}

export interface DemoPreset {
  name: string;
  sliders: Sliders;
  steered_coord: Vec2;
  output: string;
  metrics?: Metrics;
}

export interface DemoPrompt {
  id: string;
  prompt: string;
  baseline_coord: Vec2;
  baseline_reading?: Readings;
  baseline_output: string;
  baseline_metrics?: Metrics;
  presets: DemoPreset[];
}

export interface DemoData {
  model_id?: string;
  target_layer?: number;
  prompts: DemoPrompt[];
}

export interface GenerateRequest {
  prompt: string;
  sliders: Sliders;
  compare_baseline: boolean;
}

export interface GenerateResponse {
  steered_output: string;
  baseline_output: string | null;
  coordinates: { baseline: Vec2; steered: Vec2 };
  readings?: { baseline: Readings; steered: Readings };
  metrics: Metrics;
}

export type Mode = "static" | "live";

/** The two system prompts and the question behind map dot i of a concept. */
export interface ContrastPair {
  q: string;
  pos: string;
  neg: string;
}
export type ContrastPrompts = Record<string, ContrastPair[]>;
