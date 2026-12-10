"""Rebuild every table in docs/findings.md from the saved results. Plain Python, no GPU or ML env.

Usage:  python3 ml/experiments/summarize.py [--results DIR]
"""
from __future__ import annotations

import argparse
import difflib
import json
import math
from pathlib import Path

from _common import RESULTS, markers

ap = argparse.ArgumentParser()
ap.add_argument("--results", type=Path, default=RESULTS)
args = ap.parse_args()
R = args.results


def jsonl(name: str) -> list[dict]:
    return [json.loads(line) for line in (R / name).read_text().splitlines() if line.strip()]


def similarity(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, a.split(), b.split(), autojunk=False).ratio()


def table(head: list[str], rows: list[list]) -> None:
    print("| " + " | ".join(head) + " |")
    print("| " + " | ".join("---" for _ in head) + " |")
    for r in rows:
        print("| " + " | ".join(str(x) for x in r) + " |")
    print()


def num(x: float, d: int = 1) -> str:
    s = f"{abs(x):.{d}f}"
    return f"−{s}" if x < 0 else f"+{s}" if x > 0 else s


abl = jsonl("ablation.jsonl")
concepts = list(abl[0]["kills"])
base = {r["id"]: r["base"]["text"] for r in abl}
n = len(abl)

# ---- 1. how much of each direction the unsteered state carries -----------------------------
print("## Baseline readings (h·v at layer 24)\n")
rows = []
for r in abl:
    b = r["base"]
    rows.append([r["prompt"]] + [f"{num(b['prefill_proj'][c])} / {num(b['gen_mean_proj'][c])}" for c in concepts])
table(["prompt"] + [f"{c}: last prompt token / mean over answer" for c in concepts], rows)
mean_abs = {c: sum(abs(r["base"]["prefill_proj"][c]) for r in abl) / n for c in concepts}
print("Mean |reading| on the last prompt token: " + ", ".join(f"{c} {v:.1f}" for c, v in mean_abs.items()) + "\n")

# ---- 2. removing a fader's direction vs removing a random one ------------------------------
print(f"## Removing a direction ({n} prompts, totals over all answers)\n")


def summary(name: str, size: str, texts: dict[str, str]) -> list:
    tot = {"headings": 0, "bold": 0, "items": 0, "you": 0}
    for t in texts.values():
        for k, v in markers(t).items():
            tot[k] += v
    sim = sum(similarity(base[i], t) for i, t in texts.items()) / len(texts)
    return [name, size, tot["headings"], tot["bold"], tot["items"], tot["you"], f"{sim:.2f}"]


rows = [summary("none (baseline)", "—", base)]
for c in concepts:
    for mode, label in (("l24", "layer 24 only"), ("all", "every layer")):
        texts = {r["id"]: r["kills"][c][mode]["text"] for r in abl}
        rows.append(summary(f"{c}, {label}", f"{mean_abs[c]:.1f}", texts))
ctl = jsonl("control.jsonl")
info = json.loads((R / "control_dirs.json").read_text())
for d in info:
    texts = {r["id"]: r["text"] for r in ctl if r["dir"] == d}
    rows.append(summary(f"random {d}, every layer", f"{info[d]['mean_abs_proj']:.1f}", texts))
table(["direction removed", "mean \\|h·v\\| removed", "headings", "bold", "list items", "you/your", "word similarity to baseline"], rows)

# ---- 3. hatched zone: what predicts breakdown --------------------------------------------
sw = jsonl("sweep.jsonl")
groups = json.loads((R / "sweep_groups.json").read_text())
unsteered = {r["id"]: r for r in sw if r["concept"] == "none"}
print(f"## Fader sweep ({len(unsteered)} prompts)\n")
print("Unnaturalness (mean per-token loss under the unsteered model) when unsteered: "
      + ", ".join(f"{k} {v['nll']:.2f}" for k, v in unsteered.items()) + "\n")
fracs = sorted({r["frac"] for r in sw if r["concept"] != "none"})
for c in groups:
    g = groups[c]
    print(f"**{c}**: negative group mean {num(g['neg_mean'])} (lowest {num(g['neg_min'])}), "
          f"positive group mean {num(g['pos_mean'])} (highest {num(g['pos_max'])})\n")
    rows = []
    for f in fracs:
        rs = [r for r in sw if r["concept"] == c and r["frac"] == f]
        outside = sum(r["reading"] < g["neg_min"] or r["reading"] > g["pos_max"] for r in rs)
        rows.append([f"{f:+.2f}", " / ".join(num(r["reading"]) for r in rs), f"{outside} of {len(rs)}",
                     f"{sum(r['nll'] for r in rs) / len(rs):.2f}", f"{max(r['rep3'] for r in rs):.2f}"])
    table(["fader (share of range)", "meter readings", "past every example", "mean unnaturalness", "max repetition"], rows)


def corr(a: list[float], b: list[float]) -> float:
    ma, mb = sum(a) / len(a), sum(b) / len(b)
    num_ = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    return num_ / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))


steered = [r for r in sw if r["concept"] != "none"]
rise = [r["nll"] - unsteered[r["id"]]["nll"] for r in steered]
push = [abs(r["alpha"]) for r in steered]
past = [max(0.0, groups[r["concept"]]["neg_min"] - r["reading"], r["reading"] - groups[r["concept"]]["pos_max"]) for r in steered]
print(f"Correlation of the rise in unnaturalness with push size |α|: r = {corr(rise, push):.2f}; "
      f"with how far the meter is past every example: r = {corr(rise, past):.2f} ({len(steered)} runs)")
