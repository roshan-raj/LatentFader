# LatentFader

**Mixing-desk faders for an LLM's personality.** Drag a slider and the model gets more concise, funnier or more technical. This is done by nudging the model's internal activations, not by changing the prompt or retraining it.

A 2D map shows where each slider mix moves the model's internal state, updating live as you drag. A level meter beside each fader shows how much of that direction the state already holds, and a short section under the equation compares steering with abliteration.

- **Model:** `Qwen/Qwen2.5-3B-Instruct`
- **Technique:** Contrastive Activation Addition (CAA)
- **Site:** https://latentfader.roshansidequest.com
- **Status:** showcase mode is live. Live GPU mode is pending; see [NEXT_STEPS.md](NEXT_STEPS.md).

---

## How it works

1. **Collect contrasts.** Ask the model the same 40 questions twice, once with a system prompt like *"be ultra-concise"* and once with *"ramble on"*.
2. **Find the direction.** At one layer inside the model, average the internal state for each side. The difference between the two averages is the "conciseness" direction. The same is done for humor and technical depth.
3. **Steer.** At generation time, with **no system prompt**, add that direction back in, scaled by the slider:

   ```
   h' = h + α₁·v_concise + α₂·v_humor + α₃·v_tech
   ```

4. **Visualize.** All internal states are projected onto a 2D map (PCA). The projection is linear, so the browser can compute where a slider mix lands **instantly**, without calling the model.
5. **Meter.** Each fader has a level meter showing `h·v`: how far the state at the end of your prompt points along that direction. Every prompt starts somewhere (e.g. *"Explain how DNS works."* already leans verbose, −16.6). A fader adds α to its own meter and `α·cos` to the others, since the directions overlap a little. This is also linear, so the browser computes it exactly. Ticks on the meter mark where the two contrast-prompt groups sit on average.

### Steering vs. abliteration

The same vector can be used three ways. The site explains all three under the equation (open it directly with `#abliteration`):

| | Operation | What it does |
| --- | --- | --- |
| **Steering** (what the faders do) | `h' = h + α·v` | Adds a fixed amount at layer 24 while generating. Weights untouched. |
| **Ablation** | `h' = h − (h·v)·v` | Removes whatever amount is there, token by token. |
| **Abliteration** | `W' = W − v·vᵀ·W` | The same removal baked into every matrix that writes to the residual stream, in all 36 layers. Produces a new checkpoint. Best known for removing refusals ([Arditi et al., 2024](https://arxiv.org/abs/2406.11717)); this project doesn't do that. |

### What we found

| | |
| --- | --- |
| Best layer | **24** of 36 (picked automatically by a Fisher-ratio separation score) |
| Slider range | **±51.2** (0.65 × the average size of the internal state at that layer) |
| Where it stays coherent | up to about ¾ of the range. In a sweep over 3 prompts, factual errors appeared at ¾ only on the funny and the simple (ELI5) sides; terse, verbose, serious and expert stayed coherent even at full range |
| What predicts breakdown | how far you push. How unnatural the output looks to the unsteered model tracks push size (r = 0.69), not whether the meter has gone past the contrast groups (r = 0.24) |
| Removing a direction instead of adding it | not useful on these faders: ablating a fader's direction at every layer changed the 6 showcase answers no more than ablating a random direction of the same size, so the UI has no remove switch |

Methods, full tables, caveats and the scripts to reproduce them are in [docs/findings.md](docs/findings.md).

Example: *"Explain how DNS works."*

- **Technical depth −** → "Imagine you're trying to find your friend in a big playground…"
- **Technical depth +** → "The Domain Name System is a hierarchical and distributed namespace…"
- **Conciseness +** → a single sentence

---

## Two modes

| Mode | What happens | Needs a GPU? |
| --- | --- | --- |
| **Instant Showcase** | Shows real model outputs that were generated ahead of time (6 prompts × 4 presets). The map moves live; the text snaps to the nearest preset. | No |
| **Live GPU Inference** | Your own prompt and any slider mix, generated on demand. | Yes (RunPod) |

---

## Architecture

```
 Browser
   │
   ├──▶ Cloudflare ──▶ S3 static website        (React app + precomputed data)
   │
   └──▶ Lambda Function URL ──▶ RunPod Serverless GPU
          │  CORS, validation,       (Qwen + steering hooks;
          │  15 req/hour per IP        scales to zero when idle)
          ▼
        DynamoDB (rate limits)    SSM Parameter Store (secrets)
```

- **No idle cost:** static hosting, a Lambda, and GPU workers that scale to zero.
- **Infrastructure as code:** everything on AWS is defined in [`sst.config.ts`](sst.config.ts).
- **Secrets:** plain `String` parameters under `/LATENTFADER/*`. No KMS.

---

## Repo layout

```
ml/          Extract steering vectors, validate them, precompute demo outputs
ml/experiments/  Ablation, random-direction control and fader sweep (+ saved results)
worker/      RunPod GPU worker (Dockerfile, handler, shared steering code)
proxy/       Lambda: CORS, input checks, rate limit, RunPod relay (+ tests)
frontend/    React + Vite + Tailwind app (faders + level meters, map, equation,
             steering-vs-abliteration section, side-by-side outputs)
sst.config.ts   AWS infrastructure
SPEC.md      Full original spec + decisions that changed
docs/findings.md  What the experiments found, and how to reproduce them
NEXT_STEPS.md   What's left to deploy
```

[`worker/latent_core.py`](worker/latent_core.py) is shared by the ML scripts and the GPU worker, so steering behaves the same everywhere.

---

## Run the UI locally

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

This runs in showcase mode with no backend needed.

**Live mode against the model on your own machine** (no RunPod, no AWS). This needs the `ml/.venv` from the ML pipeline section below:

```bash
cd worker && ../ml/.venv/bin/python local_server.py   # loads Qwen (~30s), serves http://localhost:8000/generate
```

```bash
# frontend/.env
VITE_API_URL=http://localhost:8000
VITE_ENABLE_LIVE_MODE=true
```

Each request takes about 30s on an M4, because it generates both the baseline and the steered output. To use live mode against the deployed worker instead, create `frontend/.env`:

```bash
VITE_API_URL=https://<lambda-url>.lambda-url.ap-south-1.on.aws
VITE_ENABLE_LIVE_MODE=true
```

---

## Re-run the ML pipeline

You only need this if you change the datasets or want new vectors. It runs on Apple Silicon (MPS) or CUDA and downloads about 6 GB of model weights the first time.

```bash
uv venv -p 3.11 ml/.venv
uv pip install -p ml/.venv/bin/python -r ml/requirements.txt

ml/.venv/bin/python ml/extract_vectors.py        # ~1 min on an M4
ml/.venv/bin/python ml/validate_steering.py --frac --alphas=-0.75,0,0.75
ml/.venv/bin/python ml/generate_demo_data.py     # ~5 min on an M4
```

| Script | What it does | Writes |
| --- | --- | --- |
| `extract_vectors.py` | Scores layers 14–24, saves one unit vector per concept, fits the 2D map, records each contrast group's average meter reading (`cluster_readings`) | `worker/artifacts/*.pt`, `pca_map.json` (also copied to the frontend) |
| `validate_steering.py` | Prints generations at several slider values so you can eyeball the effect | stdout |
| `generate_demo_data.py` | Precomputes baseline + preset outputs and each prompt's baseline meter readings (`baseline_reading`) | `frontend/public/data/demo_data.json` |

Useful flags for `extract_vectors.py`: `--layer N` (force a layer), `--layers 14-24`, `--alpha-frac 0.65`.

To add a concept, add `ml/datasets/<name>.jsonl` with lines like `{"question", "pos_system", "neg_system"}`. Then add the name to `CONCEPTS` in `latent_core.py` and to `LABELS` in `extract_vectors.py`.

---

## GPU worker

```bash
# Test locally on your Mac (slow, but proves the handler works)
uv pip install -p ml/.venv/bin/python runpod
cd worker && ../ml/.venv/bin/python handler.py \
  --test_input '{"input":{"prompt":"Explain how DNS works.","sliders":{"humor":30}}}'

# Build the image (bakes the weights in, ~10 GB; build on x86/CI, not under Mac emulation)
docker build --platform linux/amd64 -t latentfader-worker worker/
```

On RunPod, use an A4000 or L4 GPU with min workers 0 and max 1–2. Full steps are in [NEXT_STEPS.md](NEXT_STEPS.md).

**Request format:**

```json
{ "prompt": "Explain how DNS works.",
  "sliders": { "conciseness": 20, "humor": -10, "technical_depth": 30 },
  "compare_baseline": true }
```

**Response format:**

```json
{ "steered_output": "...", "baseline_output": "...",
  "coordinates": { "baseline": [9.87, 8.35], "steered": [-6.43, -34.04] },
  "readings": { "baseline": { "conciseness": -16.62, "humor": -0.93, "technical_depth": 8.39 },
                "steered":  { "conciseness": -25.49, "humor": 44.8,  "technical_depth": -19.54 } },
  "metrics": { "inference_ms": 1420, "tokens_generated": 94 } }
```

`readings` are the level-meter values (`h·v` per concept at layer 24, on the prompt's last token), before and after steering.

---

## Deploy (AWS via SST)

**Prerequisites:** Node, [uv](https://docs.astral.sh/uv/), AWS CLI logged in as `AWS_PROFILE=macmini-raj`.

**1. Secrets** (one time; plain `String`, no KMS):

```bash
export AWS_PROFILE=macmini-raj
aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_API_KEY     --value rp_...
aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_ENDPOINT_ID --value <id>
aws ssm put-parameter --type String --name /LATENTFADER/IP_HASH_SALT       --value "$(openssl rand -hex 32)"  # already created
```

**2. Deploy:**

```bash
npm install && uv sync --all-packages
npx sst deploy --stage production
```

This builds the frontend, uploads it to S3, and creates the Lambda and the DynamoDB table. The deploy refuses to run against any AWS account except `120221317545`.

Optional environment variables for the deploy:

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENABLE_LIVE_MODE` | `true` | Set to `false` to show showcase mode only |
| `EXTRA_ALLOWED_ORIGINS` | none | e.g. `http://localhost:5173` for local live testing |
| `MAX_REQUESTS_PER_HOUR` | `15` | Per-IP quota |
| `SITE_DOMAIN` | `latentfader.roshansidequest.com` | Also the S3 bucket name |

**3. Cloudflare** (one time):

- **DNS:** CNAME `latentfader` → `latentfader.roshansidequest.com.s3-website.ap-south-1.amazonaws.com`, **proxied**.
- **SSL:** add a Configuration Rule for that hostname that sets SSL to **Flexible**. The S3 website endpoint is HTTP-only.

---

## Tests

```bash
uv sync --all-packages
cd proxy && ../.venv/bin/python -m unittest test_index.py   # 8 tests, offline
cd frontend && npm run build                                # typecheck + bundle
```

---

## Gotchas

- **The S3 URL returns 403 when opened directly.** This is intended: only Cloudflare's IP ranges can read the bucket.
- **Don't put the Lambda URL behind Cloudflare.** The rate limiter needs the visitor's real IP.
- **The bucket name must equal the domain.** S3 website hosting finds the bucket from the hostname.
- **CORS is handled in `proxy/index.py`.** The Function URL deliberately has CORS off, so headers aren't duplicated.
- **The worker reports bad input as `client_error`, not `error`.** The RunPod SDK treats `error` as a failed job.
- **After re-running extraction, redeploy.** The proxy's slider limit is derived from `pca_map.json` at deploy time.
- **The meters need two data fields.** `cluster_readings` (in `pca_map.json`) and `baseline_reading` (per prompt in `demo_data.json`) come from the ML scripts above. Without them the meters show no level and the ticks disappear; nothing breaks.
