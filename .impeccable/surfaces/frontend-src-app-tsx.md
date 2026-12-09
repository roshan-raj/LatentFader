---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: ["frontend/src/components/MixingConsole.tsx","frontend/src/components/VectorMap.tsx","frontend/src/components/OutputCompare.tsx"]
---

# Surface: LatentFader studio (frontend/src/App.tsx)

Scope: the single-page steering tool (faders, map, equation, unsteered vs steered). Mode: Operate.
Audience: software engineers new to model steering, on a laptop, a few minutes of play. Job: move faders, see the output change, and understand why in plain words.
Constraints: dark (owner pin), fader metaphor (pin), side-by-side outputs (pin), showcase data only for now; live mode stays wired but disabled when unconfigured.
Memorable moment: the tape notes rewrite themselves as you drag, and the map draws your steering tip to tail in the three channel colours.

## Direction contract

THESIS: The explanation is the engineer's markup on the desk: tape labels and grease-pencil notes sitting right where each thing happens, updated live. Refuses the category default of a slider panel plus a separate "How it works" drawer.

OWN-WORLD: Matte charcoal console (#17181a ground, #1e1f22 desk, #2c2d31 rules), off-white console tape (#ebe5d4) with marker lettering (Patrick Hand SC) used only on tape. Three grease-pencil channel colours: concise yellow #f2c230, humor red #e5533d, tech blue #5b9bf0. The resulting route owns tape-white and nothing else does. One UI sans (Archivo; Geist was replaced after the detector flagged it as overused) with tabular numerals for everything else; note bodies use Patrick Hand (lowercase) for readability. Fader caps are light with a channel-coloured grip line; no one-sided bars.

STORY: The visitor sees three labelled faders, drags one, and reads a tape note saying in one sentence what was added; the map shows the point moving toward the matching prompt cloud; the equation fills with their numbers, each term explained beneath; the steered card changes beside the unsteered one. They leave knowing a "direction" was found by contrasting prompts and added back.

FIRST VIEWPORT: Top bar: wordmark, model/layer, Showcase/Live tabs, prompt picker. Left 440px desk: three vertical fader channels with tape labels, grease ticks at presets, fixed-cell values, preset buttons, a live tape note. Right: first a "Where the faders plug in" signal-path strip (prompt → 36 layer blocks under a "weights frozen" bracket → answer; layer 24 is the insert, channel-coloured patch cables feed it and carry the live mix downstream; a tape note ruled to the insert says weights and prompt are untouched, beside one "why this works" sentence), then the map (~360px tall) with tip-to-tail colour segments and resultant route, the filled equation with plain-word glosses, then the two output cards side by side; "nearest preset" stamped on the steered card. Primary action: dragging a fader.

FORM: Grounded candidate 3 of 7 (console tape & grease pencil), seed:9f314436c7aff875. Raises: notes ruled back to their element with 1px leaders (centre-rail); one reserved route colour (orienteering); fixed numeric cells (split-flap); approximation as a stamped state (ticket wallet); one sans family (design annual); one sentence per note (airport).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
