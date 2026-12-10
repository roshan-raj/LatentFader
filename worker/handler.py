"""RunPod Serverless handler for LatentFader.

Local test:
    python handler.py --test_input '{"input": {"prompt": "Explain how DNS works.", "sliders": {"conciseness": 12}}}'
"""
from __future__ import annotations

import os
import time
from pathlib import Path

import runpod
import torch

from latent_core import MODEL_ID, Steerer, load_model

ARTIFACTS = Path(os.environ.get("ARTIFACTS_DIR", Path(__file__).resolve().parent / "artifacts"))
MAX_PROMPT_CHARS = 500
MAX_NEW_TOKENS = int(os.environ.get("MAX_NEW_TOKENS", "150"))

# Loaded once per worker lifecycle.
_t0 = time.perf_counter()
TOK, MODEL, DEVICE = load_model(os.environ.get("MODEL_ID", MODEL_ID))
STEERER = Steerer(TOK, MODEL, DEVICE, ARTIFACTS)
print(f"[latentfader] model ready on {DEVICE} in {time.perf_counter() - _t0:.1f}s, layer={STEERER.layer}", flush=True)


def handler(job: dict) -> dict:
    inp = job.get("input") or {}
    prompt = inp.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        return {"client_error": "prompt is required", "status": 400}
    prompt = prompt.strip()
    if len(prompt) > MAX_PROMPT_CHARS:
        return {"client_error": f"prompt exceeds {MAX_PROMPT_CHARS} characters", "status": 400}

    sliders = STEERER.clamp_sliders(inp.get("sliders") if isinstance(inp.get("sliders"), dict) else {})
    compare = bool(inp.get("compare_baseline", True))

    t0 = time.perf_counter()
    baseline_output = None
    if compare:
        base = STEERER.generate(prompt, None, MAX_NEW_TOKENS)
        baseline_output, baseline_coord, baseline_readings = base["text"], base["coord"], base["readings"]
    else:
        probe = STEERER.probe(prompt)
        baseline_coord, baseline_readings = probe["coord"], probe["readings"]

    steered = STEERER.generate(prompt, sliders, MAX_NEW_TOKENS)
    if torch.cuda.is_available():
        torch.cuda.synchronize()

    return {
        "steered_output": steered["text"],
        "baseline_output": baseline_output,
        "coordinates": {"baseline": baseline_coord, "steered": steered["coord"]},
        "readings": {"baseline": baseline_readings, "steered": steered["readings"]},
        "sliders": sliders,
        "metrics": {
            "inference_ms": int((time.perf_counter() - t0) * 1000),
            "tokens_generated": steered["tokens"],
        },
    }


if __name__ == "__main__":
    runpod.serverless.start({"handler": handler})
