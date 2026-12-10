"""Shared bits for the experiments in this folder. Importing this does not import torch,
so summarize.py can run on the saved results without the ML environment."""
from __future__ import annotations

import re
import sys
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESULTS = Path(__file__).resolve().parent / "results"
sys.path.insert(0, str(ROOT / "worker"))
sys.path.insert(0, str(ROOT / "ml"))


def proj_out(x, v):
    """x - (x.v)v along the last axis; v is a unit vector."""
    return x - (x @ v).unsqueeze(-1) * v


@contextmanager
def ablated_everywhere(model, v):
    """Project v out of everything that writes to the residual stream: the embedding output and
    every attention o_proj and MLP down_proj output, in all layers.

    This is abliteration done at runtime: identical to replacing each of those matrices W with
    (I - v v^T) W (Qwen2.5 has no bias on them), without touching the weights.
    """
    v = v.to(model.device, next(model.parameters()).dtype)

    def hook(_m, _i, out):
        return proj_out(out, v)

    handles = [model.model.embed_tokens.register_forward_hook(hook)]
    for layer in model.model.layers:
        handles.append(layer.self_attn.o_proj.register_forward_hook(hook))
        handles.append(layer.mlp.down_proj.register_forward_hook(hook))
    try:
        yield
    finally:
        for h in handles:
            h.remove()


def greedy(model, tok, inputs, max_new_tokens: int):
    """Greedy generation, as the showcase data uses. Returns (text, new token ids)."""
    out = model.generate(**inputs, do_sample=False, temperature=None, top_p=None, top_k=None,
                         max_new_tokens=max_new_tokens, pad_token_id=tok.eos_token_id)
    new = out[0, inputs["input_ids"].shape[1]:]
    return tok.decode(new, skip_special_tokens=True).strip(), new


def markers(text: str) -> dict[str, int]:
    """Crude style markers: markdown headings, bold spans, list items, and second-person 'you/your'."""
    return {
        "headings": len(re.findall(r"^#+ ", text, re.M)),
        "bold": text.count("**") // 2,
        "items": len(re.findall(r"^\s*(\d+\.|-)\s", text, re.M)),
        "you": len(re.findall(r"\byou(r)?\b", text, re.I)),
    }
