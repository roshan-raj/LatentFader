# Next steps

Status as of 2026-12-09:

- **Live:** AWS stack deployed to account `120221317545` (`ap-south-1`) with `AWS_PROFILE=macmini-raj`. That covers the S3 website bucket, the DynamoDB rate-limit table, the proxy Lambda and `/LATENTFADER/IP_HASH_SALT`.
- **Showcase mode only:** the site serves the outputs that were precomputed on a Mac (`frontend/public/data/demo_data.json`). It isn't connected to a model yet.
- **Not yet built:** the RunPod GPU worker, and the two RunPod secrets in Parameter Store.

Deployed endpoints:

| What | Value |
| --- | --- |
| Site (after step 1) | https://latentfader.roshansidequest.com |
| S3 website endpoint | `latentfader.roshansidequest.com.s3-website.ap-south-1.amazonaws.com` |
| API (Lambda URL) | `https://oxp5usjnbjzfxhfgomx5varb7i0ffwvw.lambda-url.ap-south-1.on.aws/` |

## 1. Cloudflare (puts the site online in showcase mode)

- [ ] DNS for `roshansidequest.com`: add **CNAME** `latentfader` → `latentfader.roshansidequest.com.s3-website.ap-south-1.amazonaws.com`, with **Proxied** (orange cloud) on.
- [ ] **Rules → Configuration Rules**: when the hostname equals `latentfader.roshansidequest.com`, set **SSL = Flexible**. S3 website endpoints are HTTP-only. Visitors still get HTTPS from Cloudflare, and the rest of the zone keeps its own SSL mode.
- [ ] Open https://latentfader.roshansidequest.com. Sliders, presets and the map should all work.
- Don't proxy the Lambda URL through Cloudflare. The rate limiter keys on the caller's IP.

## 2. Push the repo to GitHub

- [ ] Create a private repo, then run `git remote add origin <url> && git push -u origin main`.

## 3. Build the worker image

The image is about 10 GB because the model weights are baked in, and it must be `linux/amd64`. Building it on the Mac under emulation is very slow, so use one of these:

- [ ] **RunPod GitHub integration (easiest):** when creating the endpoint, pick the repo and set Dockerfile `worker/Dockerfile` and build context `worker/`.
- [ ] **Or** build it with GitHub Actions or on a cloud VM, then push it to GHCR or Docker Hub:
  ```bash
  docker build --platform linux/amd64 -t <registry>/latentfader-worker:latest worker/
  docker push <registry>/latentfader-worker:latest
  ```

## 4. Create the RunPod serverless endpoint

- [ ] GPU: **RTX A4000 (16 GB)** or **L4 (24 GB)**.
- [ ] Workers: **min 0** (no idle cost), **max 1–2**. Idle timeout about 60 s. Turn **FlashBoot** on.
- [ ] Check that the worker log shows `[latentfader] model ready on cuda`.
- [ ] Test from the RunPod console:
  ```json
  {"input": {"prompt": "Explain how DNS works.", "sliders": {"humor": 30}, "compare_baseline": true}}
  ```

## 5. Add the RunPod secrets and turn on live mode

Parameters are plain `String`: no SecureString, no KMS.

```bash
export AWS_PROFILE=macmini-raj
aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_API_KEY     --value rp_...
aws ssm put-parameter --type String --name /LATENTFADER/RUNPOD_ENDPOINT_ID --value <endpoint-id>

# Live mode is on unless ENABLE_LIVE_MODE=false. The extra origin allows local dev against the real API.
EXTRA_ALLOWED_ORIGINS=http://localhost:5173 npx sst deploy --stage production
```

## 6. Verify end to end

- [ ] Generate a response in **Live GPU Inference** mode on the real site.
- [ ] Rate limit: the 16th request within an hour from one IP should return **429** with `Retry-After`.
- [ ] Latency: the spec targets under 4 s warm and under 10 s cold.
  - Each request runs two 150-token generations back to back (baseline, then steered), so the warm target may be tight.
  - The fix is to batch both into one `generate` call, with the steering delta applied per row.

## Local development

```bash
cd frontend && npm run dev        # http://localhost:5173 (showcase mode)
```

For live mode locally, after step 5, create `frontend/.env`:

```bash
VITE_API_URL=https://oxp5usjnbjzfxhfgomx5varb7i0ffwvw.lambda-url.ap-south-1.on.aws
VITE_ENABLE_LIVE_MODE=true
```

## Optional

- [ ] **zica cleanup:** leftover `/sst/passphrase/zica/*` parameters, the `sst-asset` ECR repo, and possibly AWS resources SST no longer tracks.
- [ ] **UI:** render markdown in the output cards. Model output currently shows raw `###` and `**`.
- [ ] **Disk:** `~/.cache/huggingface` (~6 GB) and `ml/.venv` are only needed to re-run extraction or regenerate demo data.
