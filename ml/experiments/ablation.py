"""Does removing a fader's direction change the answers? (The "kill switch" check.)

For each showcase prompt and each concept, generates greedily three ways:
  base  no hooks (the same answer as the showcase baseline)
  l24   h <- h - (h.v)v on layer 24's output only
  all   v projected out of every write to the residual stream, in all layers
        (abliteration done at runtime; see _common.ablated_everywhere)

It also records how much of each direction the unsteered state carries at layer 24: on the
prompt's last token (what the UI's level meter shows) and averaged over the generated tokens.

Usage:  ml/.venv/bin/python ml/experiments/ablation.py [--limit N] [--max-new-tokens 150] [--out DIR]
Writes: <out>/ablation.jsonl, one line per prompt.  About 42 generations, ~9 min on an M4.
"""
from __future__ import annotations

import argparse
import difflib
import json
from pathlib import Path

import torch

from _common import RESULTS, ROOT, ablated_everywhere, greedy, proj_out
from generate_demo_data import PROMPTS
from latent_core import Steerer, decoder_layers, layer_hidden, load_model, replace_hidden

ap = argparse.ArgumentParser()
ap.add_argument("--limit", type=int, default=None, help="only the first N prompts")
ap.add_argument("--max-new-tokens", type=int, default=150)
ap.add_argument("--out", type=Path, default=RESULTS)
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)

tok, model, device = load_model()
st = Steerer(tok, model, device, ROOT / "worker" / "artifacts")
layer = decoder_layers(model)[st.layer]


def trace_hook(trace: list):
    """Projection of each forward pass's last position onto every concept, at layer 24 (after any ablation)."""
    def hook(_m, _i, out):
        last = layer_hidden(out)[0, -1, :].float()
        trace.append({c: float(last @ v.float()) for c, v in st.vectors.items()})
    return hook


@torch.no_grad()
def run(prompt: str, mode: str, v: torch.Tensor | None) -> dict:
    inputs = st.encode(prompt)
    trace: list = []
    handles = []
    if mode == "l24":
        vv = v.to(model.device, next(model.parameters()).dtype)
        handles.append(layer.register_forward_hook(lambda _m, _i, out: replace_hidden(out, proj_out(layer_hidden(out), vv))))
    handles.append(layer.register_forward_hook(trace_hook(trace)))  # registered last: sees the post-ablation state
    try:
        if mode == "all":
            with ablated_everywhere(model, v):
                text, new = greedy(model, tok, inputs, args.max_new_tokens)
        else:
            text, new = greedy(model, tok, inputs, args.max_new_tokens)
    finally:
        for h in handles:
            h.remove()
    gen = trace[1:] or trace  # trace[0] is the prefill (prompt's last token); the rest are generated tokens
    return {
        "text": text,
        "tokens": int(new.shape[0]),
        "prefill_proj": {c: round(trace[0][c], 2) for c in st.vectors},
        "gen_mean_proj": {c: round(sum(t[c] for t in gen) / len(gen), 2) for c in st.vectors},
    }


def compare(a: str, b: str) -> dict:
    wa, wb = a.split(), b.split()
    first = next((i for i, (x, y) in enumerate(zip(wa, wb)) if x != y), min(len(wa), len(wb)))
    ratio = difflib.SequenceMatcher(None, wa, wb, autojunk=False).ratio()
    return {"word_similarity": round(ratio, 3), "first_diff_word": first}


path = args.out / "ablation.jsonl"
path.write_text("")
for pid, prompt in PROMPTS[: args.limit]:
    base = run(prompt, "base", None)
    rec = {"id": pid, "prompt": prompt, "base": base, "kills": {}}
    print(f"{pid}: baseline prefill={base['prefill_proj']} generated mean={base['gen_mean_proj']}", flush=True)
    for c, v in st.vectors.items():
        rec["kills"][c] = {}
        for mode in ("l24", "all"):
            r = run(prompt, mode, v)
            r["vs_base"] = compare(base["text"], r["text"])
            rec["kills"][c][mode] = r
            print(f"  remove {c:16s} {mode:4s} similarity={r['vs_base']['word_similarity']}", flush=True)
    with path.open("a") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")
print(f"wrote {path}")
