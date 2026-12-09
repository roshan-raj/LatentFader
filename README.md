# LatentFader

Steer `Qwen/Qwen2.5-3B-Instruct` at inference time with Contrastive Activation Addition (CAA) and watch the
steered activation move on a 2D PCA map of the residual stream. Full design: [SPEC.md](SPEC.md).

```
Cloudflare ─▶ S3 website (static SPA) ──POST /generate──▶ proxy (Lambda URL + DynamoDB) ──runsync──▶ worker (RunPod GPU)
                │ Instant Showcase mode reads data/{pca_map,demo_data}.json, no backend needed
                │ secrets: SSM Parameter Store (String, no KMS) · infra: SST (sst.config.ts)
```

## Layout

| Path | What |
| --- | --- |
| `ml/datasets/*.jsonl` | 40 contrastive pairs per concept (shared questions, rotating system-prompt paraphrases) |
| `ml/extract_vectors.py` | Layer sweep + Fisher ratio, unit CAA vectors, shared 2D PCA → `worker/artifacts/`, `frontend/public/data/` |
| `ml/validate_steering.py` | Prints generations across alphas per concept |
| `ml/generate_demo_data.py` | Precomputes baseline + 4 presets × 6 prompts for static mode |
| `worker/latent_core.py` | Shared model loading, chat formatting, steering hook, projection (used by `ml/` and the worker) |
| `worker/handler.py` | RunPod serverless handler |
| `proxy/index.py` | Lambda Function URL: CORS, validation, hourly per-IP quota, RunPod relay; secrets from SSM |
| `sst.config.ts` | All AWS infra: DynamoDB, proxy Lambda + URL, S3 website bucket + upload |
| `frontend/` | Vite + React 18 + Tailwind v4; Canvas map |

## Phase 1: ML pipeline (local, Apple Silicon or CUDA)

```bash
uv venv -p 3.11 ml/.venv && uv pip install -p ml/.venv/bin/python -r ml/requirements.txt
ml/.venv/bin/python ml/extract_vectors.py                 # ~1 min on an M4 after the 6 GB download
ml/.venv/bin/python ml/validate_steering.py --frac --alphas=-0.75,0,0.75
ml/.venv/bin/python ml/generate_demo_data.py              # ~5 min on an M4
```

`extract_vectors.py` options: `--layers 14-24` (candidate range), `--layer N` (force l*), `--alpha-frac 0.65`.

## Phase 2: Frontend

```bash
cd frontend && npm install && npm run dev      # http://localhost:5173
npm run build                                   # static bundle in frontend/dist/
```

Live mode reads `/config.json` (written by SST at deploy time). For local dev, set `VITE_API_URL` and
`VITE_ENABLE_LIVE_MODE=true` in `frontend/.env` instead.

## Phase 3: Worker

```bash
# local harness (any device; needs `pip install runpod` in the venv)
cd worker && ../ml/.venv/bin/python handler.py --test_input '{"input":{"prompt":"Explain how DNS works.","sliders":{"conciseness":40}}}'

# image (run extract_vectors.py first so worker/artifacts/ is populated)
docker build --platform linux/amd64 -t latentfader-worker worker/
docker run --rm --gpus all --network none latentfader-worker   # proves weights load from the image cache
```

## Phase 4: AWS (SST) + Cloudflare

```bash
cd proxy && ../.venv/bin/python -m unittest test_index.py   # offline tests (after `uv sync --all-packages`)
```

1. **Secrets** go in SSM Parameter Store as plain `String` parameters (no SecureString, no KMS):
   ```bash
   aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_API_KEY     --value rp_...
   aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_ENDPOINT_ID --value ...
   aws ssm put-parameter --type String --name /LATENTFADER/IP_HASH_SALT       --value "$(openssl rand -hex 32)"
   ```
   The Lambda reads them at cold start; its role can `ssm:GetParameters` on `/LATENTFADER/*` (other stages: `/LATENTFADER/<STAGE>/*`) only.
2. **Deploy** (needs `uv` installed; SST packages the Python Lambda from the uv workspace):
   ```bash
   npm install && uv sync --all-packages
   AWS_PROFILE=macmini-raj npx sst deploy --stage production   # domain + account are pinned in sst.config.ts
   ```
   This creates the DynamoDB table (TTL on `expires_at`), the proxy Lambda + Function URL, the S3 website
   bucket named `$SITE_DOMAIN`, uploads `frontend/dist/`, and writes `config.json` with the API URL.
   `SLIDER_LIMIT` is derived from `alpha_max` in `pca_map.json`.
3. **Cloudflare**:
   - DNS: `CNAME latentfader -> <websiteEndpoint output>`, **proxied** (orange cloud).
   - SSL: S3 website endpoints are HTTP-only, so add a Configuration Rule for this hostname with
     SSL = **Flexible** (keeps the rest of the zone on Full/Strict). Visitors still get HTTPS.
   - The bucket policy only allows reads from Cloudflare's IP ranges, so the bucket can't be hit directly.
   - Don't proxy the Lambda Function URL through Cloudflare: the rate limiter keys on the caller's IP.
