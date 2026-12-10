"""Extract CAA steering vectors, pick a shared layer by Fisher ratio, and export the 2D PCA map.

Usage:
    python ml/extract_vectors.py [--layers 14-24] [--alpha-frac 0.65] [--batch-size 8]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import torch
from sklearn.decomposition import PCA

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "worker"))
from latent_core import CONCEPTS, MODEL_ID, decoder_layers, format_chat, layer_hidden, load_model  # noqa: E402

DATASETS = ROOT / "ml" / "datasets"
OUT_DIRS = [ROOT / "worker" / "artifacts", ROOT / "frontend" / "public" / "data"]

LABELS = {
    "conciseness": ("Conciseness", "Verbose", "Ultra-Terse"),
    "humor": ("Humor", "Deadpan", "Comedic"),
    "technical_depth": ("Technical Depth", "ELI5", "Expert"),
}


def load_pairs(concept: str) -> list[dict]:
    with open(DATASETS / f"{concept}.jsonl") as f:
        return [json.loads(line) for line in f if line.strip()]


@torch.no_grad()
def collect(tok, model, texts: list[str], layers: list[int], batch_size: int) -> dict[int, torch.Tensor]:
    """Final-prompt-token activations (float32, CPU) at the output of each layer in `layers`."""
    store: dict[int, list[torch.Tensor]] = {l: [] for l in layers}
    handles = []
    for l in layers:
        def hook(_m, _i, out, l=l):
            store[l].append(layer_hidden(out)[:, -1, :].detach().float().cpu())
        handles.append(decoder_layers(model)[l].register_forward_hook(hook))
    try:
        for i in range(0, len(texts), batch_size):
            batch = tok(texts[i:i + batch_size], return_tensors="pt", padding=True).to(model.device)
            model(**batch)
    finally:
        for h in handles:
            h.remove()
    out = {l: torch.cat(v) for l, v in store.items()}
    bad = [l for l, h in out.items() if not torch.isfinite(h).all()]
    if bad:
        raise RuntimeError(f"non-finite activations at layers {bad} (fp16 overflow?)")
    return out


def fisher(hp: torch.Tensor, hn: torch.Tensor, eps: float = 1e-6) -> tuple[float, torch.Tensor]:
    d = hp.mean(0) - hn.mean(0)
    v = d / d.norm()
    pp, pn = hp @ v, hn @ v
    score = (pp.mean() - pn.mean()) ** 2 / (pp.var() + pn.var() + eps)
    return float(score), v


def parse_layers(spec: str | None, n_layers: int) -> list[int]:
    if spec:
        a, b = spec.split("-")
        return list(range(int(a), int(b) + 1))
    # middle ~40%-68% of the stack (11..19 for 28 layers, 14..24 for 36)
    return list(range(round(0.40 * n_layers), round(0.68 * n_layers) + 1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=MODEL_ID)
    ap.add_argument("--layers", help="candidate layer range, e.g. 14-24 (default: middle 40-68%%)")
    ap.add_argument("--layer", type=int, help="force l* instead of the Fisher argmax")
    ap.add_argument("--alpha-frac", type=float, default=0.65, help="alpha_max = round(frac * mean residual norm, 1)")
    ap.add_argument("--batch-size", type=int, default=8)
    args = ap.parse_args()

    tok, model, device = load_model(args.model)
    n_layers = model.config.num_hidden_layers
    hidden_dim = model.config.hidden_size
    layers = parse_layers(args.layers, n_layers)
    print(f"device={device} layers={n_layers} hidden={hidden_dim} candidates={layers[0]}..{layers[-1]}")

    acts: dict[str, tuple[dict, dict]] = {}
    for c in CONCEPTS:
        pairs = load_pairs(c)
        pos = [format_chat(tok, p["question"], p["pos_system"]) for p in pairs]
        neg = [format_chat(tok, p["question"], p["neg_system"]) for p in pairs]
        acts[c] = (collect(tok, model, pos, layers, args.batch_size), collect(tok, model, neg, layers, args.batch_size))
        print(f"  collected {c}: {len(pairs)} pairs")

    # Per-layer Fisher score per concept; pick a single shared layer by mean of
    # scores normalized per concept (so one easy concept can't dominate the choice).
    scores = {c: {l: fisher(acts[c][0][l], acts[c][1][l])[0] for l in layers} for c in CONCEPTS}
    norm = {c: {l: s / max(scores[c].values()) for l, s in scores[c].items()} for c in CONCEPTS}
    combined = {l: float(np.mean([norm[c][l] for c in CONCEPTS])) for l in layers}
    best = args.layer if args.layer is not None else max(combined, key=combined.get)
    if best not in layers:
        raise SystemExit(f"--layer {best} is outside the candidate range {layers[0]}..{layers[-1]}")

    print("\nlayer  " + "  ".join(f"{c[:12]:>12}" for c in CONCEPTS) + "  combined")
    for l in layers:
        mark = " <-- l*" if l == best else ""
        print(f"{l:>5}  " + "  ".join(f"{scores[c][l]:12.2f}" for c in CONCEPTS) + f"  {combined[l]:8.3f}{mark}")

    all_h = torch.cat([torch.cat([acts[c][0][best], acts[c][1][best]]) for c in CONCEPTS])
    mean_norm = float(all_h.norm(dim=1).mean())
    alpha_max = round(args.alpha_frac * mean_norm, 1)
    step = 0.5 if alpha_max <= 40 else 1.0
    print(f"\nmean residual norm at l*={best}: {mean_norm:.2f} -> alpha_max={alpha_max}")

    pca = PCA(n_components=2, svd_solver="full").fit(all_h.numpy())
    W = torch.tensor(pca.components_, dtype=torch.float32)
    mu = torch.tensor(pca.mean_, dtype=torch.float32)
    print(f"PCA explained variance ratio: {pca.explained_variance_ratio_.round(3).tolist()}")

    def proj(h: torch.Tensor) -> list[list[float]]:
        return [[round(float(a), 4), round(float(b), 4)] for a, b in ((h - mu) @ W.T).tolist()]

    concepts_out = {}
    for d in OUT_DIRS:
        d.mkdir(parents=True, exist_ok=True)
    for c in CONCEPTS:
        _, v = fisher(acts[c][0][best], acts[c][1][best])
        torch.save(v.to(torch.float16).contiguous(), OUT_DIRS[0] / f"{c}.pt")
        u = (v @ W.T).tolist()
        label, lo, hi = LABELS[c]
        concepts_out[c] = {
            "label": label,
            "min_label": lo,
            "max_label": hi,
            "alpha_min": -alpha_max,
            "alpha_max": alpha_max,
            "step": step,
            "projected_axis": [round(u[0], 6), round(u[1], 6)],
            "fisher_score": round(scores[c][best], 3),
            "positive_points": proj(acts[c][0][best]),
            "negative_points": proj(acts[c][1][best]),
            # Mean h.v of each prompt group: where the two groups sit on this channel's level meter.
            "cluster_readings": {
                "pos": round(float((acts[c][0][best] @ v.float()).mean()), 2),
                "neg": round(float((acts[c][1][best] @ v.float()).mean()), 2),
            },
        }

    # Cosine between the saved (fp16, unit-length) directions: how much turning one fader also turns another.
    direction_cosines: dict[str, dict[str, float]] = {c: {} for c in CONCEPTS}
    for i, c in enumerate(CONCEPTS):
        for c2 in CONCEPTS[i + 1:]:
            v1 = torch.load(OUT_DIRS[0] / f"{c}.pt").float()
            v2 = torch.load(OUT_DIRS[0] / f"{c2}.pt").float()
            cos = round(float(v1 @ v2 / (v1.norm() * v2.norm())), 4)
            direction_cosines[c][c2] = direction_cosines[c2][c] = cos
            print(f"cos({c}, {c2}) = {cos:+.3f}")

    # The prompts behind each map dot, in point order (positive_points[i] came from line i of the dataset).
    contrast_prompts = {}
    for c in CONCEPTS:
        pairs = load_pairs(c)
        n = len(concepts_out[c]["positive_points"])
        if not (len(pairs) == n == len(concepts_out[c]["negative_points"])):
            raise RuntimeError(f"{c}: {len(pairs)} pairs but {n} points")
        contrast_prompts[c] = [{"q": p["question"], "pos": p["pos_system"], "neg": p["neg_system"]} for p in pairs]
    (OUT_DIRS[1] / "contrast_prompts.json").write_text(json.dumps(contrast_prompts, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {OUT_DIRS[1] / 'contrast_prompts.json'}")

    pca_map = {
        "model_id": args.model,
        "target_layer": best,
        "hidden_dim": hidden_dim,
        "num_layers": n_layers,
        "mean_residual_norm": round(mean_norm, 3),
        "layer_scores": {str(l): round(combined[l], 4) for l in layers},
        "direction_cosines": direction_cosines,
        "pca": {
            "mean": [round(float(x), 6) for x in pca.mean_],
            "components": [[round(float(x), 6) for x in row] for row in pca.components_],
            "explained_variance_ratio": [round(float(x), 4) for x in pca.explained_variance_ratio_],
        },
        "concepts": concepts_out,
    }
    for d in OUT_DIRS:
        (d / "pca_map.json").write_text(json.dumps(pca_map, separators=(",", ":")))
        print(f"wrote {d / 'pca_map.json'}")


if __name__ == "__main__":
    main()
