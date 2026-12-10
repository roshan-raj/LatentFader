"""What makes the hatched (unstable) zone unstable?

Hypothesis tested: answers fall apart once the level meter (h.v at layer 24, prompt's last token)
leaves the range of the contrast prompts. If true, breakdown would be asymmetric and would start
where the reading passes the far group, not at a symmetric +-3/4 of the fader range.

1. Projects every contrast prompt's layer-24 state onto its direction: each group's mean, and the
   extremes, on the meter's scale.
2. Moves one fader at a time to +-{1/4, 1/2, 3/4, 1} of its range on 3 prompts, recording the
   meter reading and two measures of the output:
     rep3  share of word 3-grams that repeat an earlier one (loops, stuck phrases)
     nll   mean per-token loss of the output under the *unsteered* model: how unnatural it looks
           to the model's normal self. Biased: it also penalises short or funny text that is fine.

Usage:  ml/.venv/bin/python ml/experiments/hatched_zone.py [--limit N] [--max-new-tokens 120] [--out DIR]
Writes: <out>/sweep_groups.json, <out>/sweep.jsonl.  75 generations, ~15 min on an M4.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch

from _common import RESULTS, ROOT, greedy
from latent_core import Steerer, format_chat, load_model

PROMPTS = [("dns-explain", "Explain how DNS works."), ("sky-blue", "Why is the sky blue?"),
           ("rome-fall", "Why did the Roman Empire fall?")]
FRACS = [-1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 1.0]

ap = argparse.ArgumentParser()
ap.add_argument("--limit", type=int, default=None, help="only the first N prompts")
ap.add_argument("--max-new-tokens", type=int, default=120)
ap.add_argument("--out", type=Path, default=RESULTS)
args = ap.parse_args()
args.out.mkdir(parents=True, exist_ok=True)

tok, model, device = load_model()
st = Steerer(tok, model, device, ROOT / "worker" / "artifacts")
contrast = json.loads((ROOT / "frontend" / "public" / "data" / "contrast_prompts.json").read_text())
meta = st.pca_map["concepts"]


@torch.no_grad()
def last_state(text: str) -> torch.Tensor:
    cap: list = []
    with st.hooked(None, cap):
        model(**tok(text, return_tensors="pt").to(model.device))
    return cap[0]


groups = {}
for c, rows in contrast.items():
    v = st.vectors[c].float().cpu()
    side = {s: [float(last_state(format_chat(tok, r["q"], r[s])) @ v) for r in rows] for s in ("pos", "neg")}
    groups[c] = {
        "pos_mean": round(sum(side["pos"]) / len(side["pos"]), 2), "neg_mean": round(sum(side["neg"]) / len(side["neg"]), 2),
        "pos_max": round(max(side["pos"]), 2), "neg_min": round(min(side["neg"]), 2),
    }
    print(c, groups[c], flush=True)
(args.out / "sweep_groups.json").write_text(json.dumps(groups, indent=1))


@torch.no_grad()
def nll_unsteered(prompt_ids: torch.Tensor, new_ids: torch.Tensor) -> float:
    ids = torch.cat([prompt_ids, new_ids]).unsqueeze(0)
    logits = model(ids).logits[0, prompt_ids.shape[0] - 1:-1].float()
    return float(torch.nn.functional.cross_entropy(logits, new_ids))


def rep3(text: str) -> float:
    w = text.split()
    grams = [tuple(w[i:i + 3]) for i in range(len(w) - 2)]
    return round(1 - len(set(grams)) / len(grams), 3) if grams else 0.0


path = args.out / "sweep.jsonl"
path.write_text("")
for pid, prompt in PROMPTS[: args.limit]:
    inputs = st.encode(prompt)
    for c in meta:
        v = st.vectors[c].float().cpu()
        for f in FRACS:
            if f == 0.0 and c != next(iter(meta)):
                continue  # one unsteered run per prompt
            alpha = round(f * meta[c]["alpha_max"], 1)
            sliders = {c: alpha} if f else {}
            cap: list = []
            with torch.no_grad(), st.hooked(st.delta(sliders), cap):
                text, new = greedy(model, tok, inputs, args.max_new_tokens)
            rec = {"id": pid, "concept": c if f else "none", "frac": f, "alpha": alpha,
                   "reading": round(float(cap[0] @ v), 2), "rep3": rep3(text),
                   "nll": round(nll_unsteered(inputs["input_ids"][0], new), 3), "text": text}
            with path.open("a") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(f"{pid} {c:16s} frac={f:+.2f} reading={rec['reading']:+7.2f} nll={rec['nll']:.3f}", flush=True)
print(f"wrote {path}")
