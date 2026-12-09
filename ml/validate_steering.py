"""CLI check that each steering vector produces a visible, coherent shift.

Usage:
    python ml/validate_steering.py [--prompt "Explain how DNS works."] [--alphas -15,0,15]
                                   [--concepts conciseness,humor] [--max-new-tokens 120]

Alphas are given in slider units; pass --frac to treat them as fractions of alpha_max instead.
"""
from __future__ import annotations

import argparse
import sys
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "worker"))
from latent_core import Steerer, load_model  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", default="Explain how DNS works.")
    ap.add_argument("--alphas", default="-15,0,15")
    ap.add_argument("--frac", action="store_true", help="interpret alphas as fractions of alpha_max")
    ap.add_argument("--concepts", default=None, help="comma list (default: all)")
    ap.add_argument("--max-new-tokens", type=int, default=120)
    args = ap.parse_args()

    tok, model, device = load_model()
    st = Steerer(tok, model, device, ROOT / "worker" / "artifacts")
    concepts = args.concepts.split(",") if args.concepts else list(st.pca_map["concepts"])
    alphas = [float(a) for a in args.alphas.split(",")]
    print(f"device={device} layer={st.layer} prompt={args.prompt!r}\n")

    for c in concepts:
        amax = st.pca_map["concepts"][c]["alpha_max"]
        print("=" * 100 + f"\n{c.upper()}  (alpha_max={amax})")
        for a in alphas:
            alpha = a * amax if args.frac else a
            r = st.generate(args.prompt, {c: alpha}, args.max_new_tokens)
            print(f"\n--- alpha={alpha:+.1f}  tokens={r['tokens']}  coord={r['coord']}  {r['ms']}ms")
            print(textwrap.fill(r["text"], 100))
        print()


if __name__ == "__main__":
    main()
