"""Control for ablation.py: does removing a *random* direction change the answers just as much?

Removes random unit directions everywhere (same hooks as ablation.py's "all" mode) from the 6
showcase prompts. Two kinds:
  matched-*    random directions in the span of the top-64 principal components of (centred)
               layer-24 activations, kept only if the 6 baseline states carry about as much of
               them as they carry of the conciseness direction: mean |h.r| in [10, 20]
               (conciseness is ~14.6, technical depth ~7.9)
  isotropic-*  plain Gaussian directions in R^2048 (expected |h.r| ~ |h|/sqrt(2048) ~ 1.7)

A plain random direction alone would be an unfair control: it carries almost nothing, so removing
it changes almost nothing.

Usage:  ml/.venv/bin/python ml/experiments/ablation_control.py [--limit N] [--max-new-tokens 150] [--out DIR]
Writes: <out>/control_dirs.json, <out>/control.jsonl.  36 generations, ~8 min on an M4.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch

from _common import RESULTS, ROOT, ablated_everywhere, greedy
from generate_demo_data import PROMPTS
from latent_core import Steerer, format_chat, load_model

ap = argparse.ArgumentParser()
ap.add_argument("--limit", type=int, default=None, help="only the first N prompts")
ap.add_argument("--max-new-tokens", type=int, default=150)
ap.add_argument("--out", type=Path, default=RESULTS)
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
prompts = PROMPTS[: args.limit]

tok, model, device = load_model()
st = Steerer(tok, model, device, ROOT / "worker" / "artifacts")
contrast = json.loads((ROOT / "frontend" / "public" / "data" / "contrast_prompts.json").read_text())


@torch.no_grad()
def last_state(text: str) -> torch.Tensor:
    cap: list = []
    with st.hooked(None, cap):
        model(**tok(text, return_tensors="pt").to(model.device))
    return cap[0]


# The subspace the activations actually use: contrast prompts, both sides, centred.
acts = torch.stack([last_state(format_chat(tok, r["q"], r[s])) for rows in contrast.values() for r in rows for s in ("pos", "neg")])
base_h = torch.stack([last_state(format_chat(tok, p)) for _, p in prompts])
_, _, vt = torch.linalg.svd(acts - acts.mean(0), full_matrices=False)
basis = vt[:64]

g = torch.Generator().manual_seed(0)
dirs: dict[str, torch.Tensor] = {}
tries = 0
while len(dirs) < 4 and tries < 20000:
    tries += 1
    r = torch.randn(64, generator=g) @ basis
    r = r / r.norm()
    if 10 <= float((base_h @ r).abs().mean()) <= 20:
        dirs[f"matched-{len(dirs) + 1}"] = r
for i in range(2):
    r = torch.randn(2048, generator=g)
    dirs[f"isotropic-{i + 1}"] = r / r.norm()

info = {k: {"mean_abs_proj": round(float((base_h @ r).abs().mean()), 2),
            "max_cos_to_concepts": round(max(abs(float(r @ v.float().cpu())) for v in st.vectors.values()), 3)}
        for k, r in dirs.items()}
print(f"{tries} candidates tried\n{json.dumps(info, indent=1)}", flush=True)
(args.out / "control_dirs.json").write_text(json.dumps(info, indent=1))

path = args.out / "control.jsonl"
path.write_text("")
for name, r in dirs.items():
    for pid, prompt in prompts:
        with torch.no_grad(), ablated_everywhere(model, r):
            text, new = greedy(model, tok, st.encode(prompt), args.max_new_tokens)
        with path.open("a") as f:
            f.write(json.dumps({"dir": name, "id": pid, "text": text, "tokens": int(new.shape[0])}, ensure_ascii=False) + "\n")
        print(f"{name} {pid}", flush=True)
print(f"wrote {path}")
