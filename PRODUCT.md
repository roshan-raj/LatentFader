# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Software engineers who are comfortable with vectors, arrays and code but have never steered a language model. They arrive at latentfader.roshansidequest.com from a portfolio link or a share, usually on a laptop, and spend a few minutes playing. Their job: understand what "steering a model's activations" means by moving the controls and seeing the result, without reading a paper first.

## Product Purpose
LatentFader lets a visitor change an LLM's personality (conciseness, humor, technical depth) with faders, by adding direction vectors to the model's internal state rather than changing the prompt or retraining. Success: a visitor leaves able to say, in their own words, "they found a direction inside the model for 'funny', and adding more of it makes the answer funnier", and has seen it happen.

## Positioning
The steering is real and the math is shown honestly: real Qwen2.5-3B outputs, real steering vectors from layer 24, and a 2D map whose movement is computed with the exact linear projection the worker uses. Nothing is a prompt trick.

## Operating Context
- Two modes: Instant Showcase (precomputed outputs: 6 prompts × 4 presets; the map moves live, the text snaps to the nearest preset) and Live GPU Inference (custom prompt, any mix; currently not deployed, disabled in the UI).
- Static site on S3 behind Cloudflare; no backend needed for showcase mode.
- Data shipped to the browser: `frontend/public/data/pca_map.json` (concept axes, contrast points, slider ranges) and `demo_data.json` (prompts, outputs, coordinates).

## Capabilities and Constraints
- Model `Qwen/Qwen2.5-3B-Instruct`, 36 layers, hidden size 2048; steering at layer 24.
- Equation: h′ = h + α₁·v_concise + α₂·v_humor + α₃·v_tech. Each v is a unit vector (difference of means between contrast prompts); α range ±51.2 (0.65 × mean residual norm ≈ 78.7).
- The 2D map is PCA of layer-24 activations; PC1 and PC2 explain about 28.6% and 18.6% of variance. Because the projection is linear, the browser computes the steered point exactly as baseline + Σ α·(projected axis).
- Outputs stay coherent to roughly ¾ of the slider range; extremes get silly, especially humor.
- Live mode is rate-limited (15 requests/hour per IP) and depends on a RunPod worker that is not yet built.

## Brand Commitments
- Name: LatentFader.
- The sliders are faders on a mixing desk; this metaphor is binding.
- Dark interface (confirmed by the owner).
- Unsteered and steered outputs are shown side by side for comparison.

## Evidence on Hand
- Real precomputed outputs in `frontend/public/data/demo_data.json` for prompts such as "Explain how DNS works." and "Why is the sky blue?".
- Real extraction numbers (best layer 24 chosen by Fisher-ratio score; per-concept Fisher scores in `pca_map.json`).
- No testimonials, users, benchmarks or press exist; none may be invented.

## Product Principles
1. Explain while the visitor plays: explanations react to the faders, they are not a wall of text before the tool.
2. Plain words first, real numbers always available: never hide the true equation, but say what it means in a sentence.
3. Honest about the approximation: say when the text shown is the nearest preset rather than the exact mix.
4. The model's output is the hero; chrome stays out of its way.

## Accessibility & Inclusion
Faders must be keyboard-operable with visible focus and readable values; the canvas map needs a text equivalent of what moved.
