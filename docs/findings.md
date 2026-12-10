# Findings

Three experiments behind the level meters, the steering-vs-abliteration section, and the
hatched zones on the faders. Model `Qwen/Qwen2.5-3B-Instruct`; directions are the unit
difference-of-means vectors at layer 24 that the faders use (see the README).

Every table here comes from the saved results in [`ml/experiments/results/`](../ml/experiments/results/).
To rebuild the tables (plain Python, no GPU):

```bash
python3 ml/experiments/summarize.py
```

To re-run an experiment (needs `ml/.venv` and the cached model; times are for an M4):

```bash
ml/.venv/bin/python ml/experiments/ablation.py           # ~9 min
ml/.venv/bin/python ml/experiments/ablation_control.py   # ~8 min
ml/.venv/bin/python ml/experiments/hatched_zone.py       # ~15 min
```

All generation is greedy, as in the showcase data, so re-runs on the same machine reproduce the text.

---

## 1. How much of each direction does a prompt already carry?

The **reading** `h·v` is the projection of the state at layer 24 onto a fader's unit direction.
It is what each fader's level meter shows. For the contrast prompts the faders were built from, the two
groups average:

| direction | negative group | positive group |
| --- | --- | --- |
| conciseness | −30.4 (ramble) | +27.4 (one blunt sentence) |
| humor | −13.0 (serious) | +29.6 (sarcastic comedian) |
| technical depth | −22.8 (ELI5) | +20.8 (specialist) |

The 6 showcase prompts, unsteered, on the prompt's last token / averaged over the answer's tokens:

| prompt | conciseness | humor | technical depth |
| --- | --- | --- | --- |
| Explain how DNS works. | −16.6 / +0.7 | −0.9 / −1.0 | +8.4 / +1.6 |
| Explain how Kubernetes works. | −16.5 / −0.1 | −0.4 / −0.8 | +9.7 / +4.0 |
| Why is the sky blue? | −9.6 / +1.4 | −3.1 / −0.0 | +4.4 / −0.2 |
| How do I make sourdough bread? | −14.8 / +0.3 | +1.9 / +1.1 | +7.7 / +1.1 |
| Why did the Roman Empire fall? | −12.9 / −1.4 | −2.9 / −0.5 | +7.6 / +4.5 |
| Explain how consistent hashing works. | −16.9 / −0.1 | −1.0 / +0.9 | +9.8 / +1.8 |

- **Every prompt leans verbose and slightly technical, and is about neutral on humor.** This is what the meters show before you touch a fader.
- **The answer's own tokens carry almost none of any direction** (|reading| ≲ 4.5). The meter describes the prompt's last token, the same point the map plots, not the reply as it is written.

## 2. Does removing a direction do anything? (The kill switch that wasn't shipped)

**Question.** Abliteration removes a direction instead of adding one. Would a per-fader "remove"
switch be a useful demo: does removing conciseness make answers less verbose?

**Method.** For each prompt and direction, remove the direction two ways: at layer 24's output only, and
at every write to the residual stream in all 36 layers (the embedding output plus every attention and
MLP output). The second is abliteration done at runtime, identical to editing those weight matrices.
As a **control**, remove random unit directions the same way:

- **4 matched directions:** drawn from the activations' top-64 principal components and kept only if the
  prompts carry about as much of them as of conciseness (mean |h·r| 12–17).
- **2 isotropic directions:** plain Gaussian. They carry almost nothing (|h·r| ≈ 1–3), so they are only a floor.

Without the matched set the test would be unfair: removing a direction the prompts barely carry
changes little, whatever it is.

**Results** (totals over the 6 answers of 150 tokens; similarity is the word-level match ratio to the baseline answer):

| direction removed | mean \|h·v\| removed | headings | bold | list items | you/your | similarity |
| --- | --- | --- | --- | --- | --- | --- |
| none (baseline) | — | 7 | 19 | 24 | 5 | 1.00 |
| conciseness, layer 24 only | 14.6 | 3 | 17 | 18 | 8 | 0.39 |
| conciseness, every layer | 14.6 | 3 | 12 | 29 | 3 | 0.33 |
| humor, layer 24 only | 1.7 | 7 | 20 | 25 | 2 | 0.66 |
| humor, every layer | 1.7 | 7 | 18 | 24 | 2 | 0.57 |
| technical depth, layer 24 only | 7.9 | 8 | 21 | 24 | 2 | 0.62 |
| technical depth, every layer | 7.9 | 2 | 19 | 20 | 8 | 0.45 |
| random matched-1 | 12.4 | 2 | 8 | 23 | 7 | 0.32 |
| random matched-2 | 17.0 | 2 | 9 | 23 | 7 | 0.15 |
| random matched-3 | 13.4 | 3 | 9 | 21 | 5 | 0.23 |
| random matched-4 | 13.2 | 3 | 8 | 29 | 6 | 0.27 |
| random isotropic-1 | 2.9 | 6 | 12 | 15 | 5 | 0.35 |
| random isotropic-2 | 0.6 | 6 | 18 | 25 | 2 | 0.58 |

**What it means.**

- **Removing conciseness looked like it worked:** fewer headings and bold, shorter list items, plainer answers.
  Random directions of the same size do the same or more. The effect tracks how much is removed, not
  which direction it is.
- **Removing humor does nothing,** because there is no humor to remove (readings ≈ 0).
- **Removing technical depth at layer 24 alone does nothing measurable.** Removing it at every layer
  gives friendlier answers ("Sure!", more "you"), but no more change than a random direction. Later layers rebuild a direction
  removed at only one layer, which is why abliteration edits every layer.

So the UI has no remove switch: it would show an effect the direction doesn't cause. The math
it would demonstrate is still shown in the steering-vs-abliteration section under the equation.

**Caveats.** 6 prompts; the markers are crude counts; word similarity drops after any small change because
greedy decoding diverges early, so it measures *how much* the text changed, not *how*.

## 3. What makes the hatched zone unstable?

**Question.** The faders hatch the outer quarter of their range because "answers start to fall apart"
there. Is that the point where the meter leaves the range of the examples the direction was built from?
If so, breakdown should be lopsided: for example, the serious side of humor should break early, because the
serious group sits at only −13.

**Method.** On 3 prompts (DNS, sky, Rome), move one fader at a time to ±¼, ½, ¾ and the full range (120 tokens).
For each answer, record the meter reading, a repetition score (share of repeated word 3-grams), and
**unnaturalness**: the answer's mean per-token loss under the *unsteered* model.

**Results** (mean unnaturalness over the 3 prompts; unsteered ≈ 0.31–0.62; * = the meter is past every example on all 3 prompts):

| fader | conciseness | humor | technical depth |
| --- | --- | --- | --- |
| −1 | 2.18* | 1.26* | 2.04* |
| −¾ | 1.54* | 0.80* | 1.97* |
| −½ | 0.98* | 0.68* | 1.29 |
| −¼ | 0.52 | 0.51 | 0.70 |
| +¼ | 0.49 | 0.63 | 0.52 |
| +½ | 0.81 | 1.28 | 0.81* |
| +¾ | 2.20 | 1.78* | 1.04* |
| +1 | 3.76* | 2.42* | 1.57* |

Across all 72 steered runs, the rise in unnaturalness correlates with **push size |α| (r = 0.69)** and
barely with **how far the meter is past every example (r = 0.24)**. Repetition stayed ≤ 0.08 everywhere: no loops.

Unnaturalness is biased: the unsteered model finds short and funny text unlikely even when it is
fine. So the answers were also read. "Why is the sky blue?" at the extremes:

| setting | meter | the answer |
| --- | --- | --- |
| terse, ¾ | +28.8 (inside the examples) | "The sky is blue because of scattering of sunlight by the atmosphere." Correct; scores worst only because the model would never stop that early. |
| verbose, ¾ | −48.0 (past them) | Padded ("a beautiful shade of blue when we look up at the vast expanse…") but coherent. |
| funny, ¾ | +35.3 (just past) | **Breaks:** "it's like 'why is the sky orange when it rains?'" |
| serious, full | −54.3 (far past) | Fine, just dry. |
| expert, full | +55.6 (far past) | Pompous but correct. |
| simple, ¾ | −34.0 (past) | **Breaks:** "The sun makes raindrops, like when it rains outside." |

**What it means.**

- **The hypothesis fails.** Passing the examples doesn't predict breakdown: serious at full range is far past every example and fine,
  while terse at ¾ is still inside the examples yet least natural.
- **Factual breakdown appeared only on the funny and simple sides at ¾.** Terse, verbose, serious and
  expert stayed coherent even at full range.
- **The meter's copy makes no claim about the zone,** and the hatching stays a plain observation at ¾ for now. Hatching only the funny and
  simple sides would need a larger sweep first.

**Caveats.** 3 prompts, 120 tokens; one reader judged "breaks".

---

## Scripts

| script | writes | what |
| --- | --- | --- |
| [`ablation.py`](../ml/experiments/ablation.py) | `ablation.jsonl` | baseline readings; each direction removed at layer 24 and at every layer |
| [`ablation_control.py`](../ml/experiments/ablation_control.py) | `control_dirs.json`, `control.jsonl` | the same removal for matched and isotropic random directions (seed 0) |
| [`hatched_zone.py`](../ml/experiments/hatched_zone.py) | `sweep_groups.json`, `sweep.jsonl` | group readings; one-fader sweeps with meter, repetition and unnaturalness |
| [`summarize.py`](../ml/experiments/summarize.py) | stdout | every table above, from the saved results |
