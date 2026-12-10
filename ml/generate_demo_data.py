"""Precompute baseline + preset generations for the frontend's static showcase mode.

Usage:
    python ml/generate_demo_data.py [--max-new-tokens 150]

Preset slider values are written as fractions of each concept's alpha_max so they
stay meaningful if extraction picks a different scale; the absolute values are
what get stored in demo_data.json.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "worker"))
from latent_core import Steerer, load_model  # noqa: E402

OUT = ROOT / "frontend" / "public" / "data" / "demo_data.json"

PROMPTS = [
    ("dns-explain", "Explain how DNS works."),
    ("k8s-explain", "Explain how Kubernetes works."),
    ("sky-blue", "Why is the sky blue?"),
    ("sourdough", "How do I make sourdough bread?"),
    ("rome-fall", "Why did the Roman Empire fall?"),
    ("hashing", "Explain how consistent hashing works."),
]

# Fractions of alpha_max; must match frontend/src/presets.ts.
PRESETS = [
    ("Neutral", {"conciseness": 0.0, "humor": 0.0, "technical_depth": 0.0}),
    ("Terse Senior Eng", {"conciseness": 0.8, "humor": 0.0, "technical_depth": 0.6}),
    ("Sarcastic Comedian", {"conciseness": 0.0, "humor": 0.8, "technical_depth": -0.3}),
    ("Academic Deep-Dive", {"conciseness": -0.6, "humor": -0.3, "technical_depth": 0.8}),
]


def snap(x: float, step: float) -> float:
    return round(round(x / step) * step, 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--max-new-tokens", type=int, default=150)
    ap.add_argument("--limit", type=int, default=None, help="only the first N prompts")
    args = ap.parse_args()

    tok, model, device = load_model()
    st = Steerer(tok, model, device, ROOT / "worker" / "artifacts")
    meta = st.pca_map["concepts"]

    presets = [
        (name, {c: snap(f * meta[c]["alpha_max"], meta[c]["step"]) for c, f in fr.items()})
        for name, fr in PRESETS
    ]

    prompts_out = []
    for pid, prompt in PROMPTS[: args.limit]:
        base = st.generate(prompt, None, args.max_new_tokens)
        print(f"[{pid}] baseline ({base['tokens']} tok, {base['ms']}ms)")
        entry = {
            "id": pid,
            "prompt": prompt,
            "baseline_coord": base["coord"],
            "baseline_reading": base["readings"],
            "baseline_output": base["text"],
            "baseline_metrics": {"inference_ms": base["ms"], "tokens_generated": base["tokens"]},
            "presets": [],
        }
        for name, sliders in presets:
            if all(v == 0 for v in sliders.values()):
                r = base
            else:
                r = st.generate(prompt, sliders, args.max_new_tokens)
                print(f"[{pid}] {name} ({r['tokens']} tok, {r['ms']}ms)")
            entry["presets"].append({
                "name": name,
                "sliders": sliders,
                "steered_coord": r["coord"],
                "output": r["text"],
                "metrics": {"inference_ms": r["ms"], "tokens_generated": r["tokens"]},
            })
        prompts_out.append(entry)
        OUT.write_text(json.dumps({"model_id": st.pca_map["model_id"], "target_layer": st.layer,
                                   "prompts": prompts_out}, indent=1))
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
