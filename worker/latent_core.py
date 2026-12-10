"""Shared steering core used by both the RunPod worker and the ml/ scripts.

Everything that must behave identically at extraction time and at inference
time lives here: model loading, chat formatting, which module the hooks attach
to, how a decoder layer's output is unpacked, and the PCA projection.
"""
from __future__ import annotations

import json
import time
from contextlib import contextmanager
from pathlib import Path

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = "Qwen/Qwen2.5-3B-Instruct"
CONCEPTS = ("conciseness", "humor", "technical_depth")


def pick_device() -> str:
    if torch.cuda.is_available():
        return "cuda"
    if torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def load_model(model_id: str = MODEL_ID, device: str | None = None):
    device = device or pick_device()
    tok = AutoTokenizer.from_pretrained(model_id)
    tok.padding_side = "left"  # so hidden[:, -1, :] is always the last real prompt token
    dtype = torch.float16 if device != "cpu" else torch.float32
    if device == "cuda":
        model = AutoModelForCausalLM.from_pretrained(model_id, torch_dtype=dtype, device_map="auto")
    else:
        # accelerate's device_map handling on MPS is unreliable; place the model explicitly.
        model = AutoModelForCausalLM.from_pretrained(model_id, torch_dtype=dtype).to(device)
    model.eval()
    return tok, model, device


def decoder_layers(model):
    return model.model.layers


def format_chat(tok, user: str, system: str | None = None) -> str:
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": user})
    return tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)


def layer_hidden(output) -> torch.Tensor:
    """A decoder layer returns a tuple in transformers 4.45 and a bare tensor in newer releases."""
    return output[0] if isinstance(output, tuple) else output


def replace_hidden(output, hidden: torch.Tensor):
    if isinstance(output, tuple):
        return (hidden,) + tuple(output[1:])
    return hidden


def project(h: torch.Tensor, pca_mean: torch.Tensor, pca_components: torch.Tensor) -> list[float]:
    """(h - mean) @ W^T, in float32."""
    xy = (h.float().cpu() - pca_mean) @ pca_components.T
    return [round(float(v), 4) for v in xy]


class Steerer:
    """Holds the model, steering vectors and PCA map; runs steered and unsteered generation."""

    def __init__(self, tok, model, device: str, artifacts_dir: str | Path):
        artifacts_dir = Path(artifacts_dir)
        self.tok, self.model, self.device = tok, model, device
        self.pca_map = json.loads((artifacts_dir / "pca_map.json").read_text())
        self.layer = int(self.pca_map["target_layer"])
        self.pca_mean = torch.tensor(self.pca_map["pca"]["mean"], dtype=torch.float32)
        self.pca_components = torch.tensor(self.pca_map["pca"]["components"], dtype=torch.float32)
        param = next(model.parameters())
        self.vectors = {
            c: torch.load(artifacts_dir / f"{c}.pt", map_location="cpu").to(param.device, param.dtype)
            for c in self.pca_map["concepts"]
        }

    # ---- slider handling -------------------------------------------------
    def clamp_sliders(self, sliders: dict | None) -> dict[str, float]:
        out = {}
        for c, meta in self.pca_map["concepts"].items():
            try:
                v = float((sliders or {}).get(c, 0.0))
            except (TypeError, ValueError):
                v = 0.0
            if v != v:  # NaN
                v = 0.0
            out[c] = max(meta["alpha_min"], min(meta["alpha_max"], v))
        return out

    def delta(self, sliders: dict[str, float]) -> torch.Tensor | None:
        d = None
        for c, a in sliders.items():
            if a == 0.0 or c not in self.vectors:
                continue
            term = self.vectors[c].float() * a
            d = term if d is None else d + term
        return None if d is None else d.to(self.vectors[next(iter(self.vectors))].dtype)

    # ---- hooks -----------------------------------------------------------
    @contextmanager
    def hooked(self, delta: torch.Tensor | None, capture: list | None = None):
        """Adds `delta` to every position of layer l*'s output (prefill and decode).

        If `capture` is given, the first prefill call appends the (post-steering)
        final-token hidden state to it.
        """

        def hook(_module, _inputs, output):
            h = layer_hidden(output)
            if delta is not None:
                h = h + delta
            if capture is not None and not capture and h.shape[1] > 1:
                capture.append(h[0, -1, :].detach().float().cpu())
            return replace_hidden(output, h) if delta is not None else output

        handle = decoder_layers(self.model)[self.layer].register_forward_hook(hook)
        try:
            yield
        finally:
            handle.remove()

    # ---- inference -------------------------------------------------------
    def encode(self, prompt: str, system: str | None = None):
        text = format_chat(self.tok, prompt, system)
        return self.tok(text, return_tensors="pt").to(self.model.device)

    def readings(self, h: torch.Tensor) -> dict[str, float]:
        """How much of each direction a layer-l* state carries: h . v for each unit vector v (the UI's level meters)."""
        hf = h.float().cpu()
        return {c: round(float(hf @ v.float().cpu()), 2) for c, v in self.vectors.items()}

    @torch.no_grad()
    def probe(self, prompt: str, sliders: dict[str, float] | None = None) -> dict:
        """Map coordinate and readings of the prefill final-token state at l* (optionally steered), without generating."""
        cap: list = []
        with self.hooked(self.delta(sliders or {}), cap):
            self.model(**self.encode(prompt))
        return {"coord": project(cap[0], self.pca_mean, self.pca_components), "readings": self.readings(cap[0])}

    def hidden_coord(self, prompt: str, sliders: dict[str, float] | None = None) -> list[float]:
        """Project the prefill final-token state at l* (optionally steered) without generating."""
        return self.probe(prompt, sliders)["coord"]

    @torch.no_grad()
    def generate(self, prompt: str, sliders: dict[str, float] | None = None, max_new_tokens: int = 150) -> dict:
        inputs = self.encode(prompt)
        cap: list = []
        t0 = time.perf_counter()
        with self.hooked(self.delta(sliders or {}), cap):
            out = self.model.generate(
                **inputs,
                do_sample=False,
                temperature=None,
                top_p=None,
                top_k=None,
                max_new_tokens=max_new_tokens,
                pad_token_id=self.tok.eos_token_id,
            )
        new = out[0, inputs["input_ids"].shape[1]:]
        return {
            "text": self.tok.decode(new, skip_special_tokens=True).strip(),
            "tokens": int(new.shape[0]),
            "coord": project(cap[0], self.pca_mean, self.pca_components),
            "readings": self.readings(cap[0]),
            "ms": int((time.perf_counter() - t0) * 1000),
        }
