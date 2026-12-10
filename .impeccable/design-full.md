---
name: LatentFader
description: Steer a language model with faders on a mixing desk, with the engineer's markup explaining every move.
colors:
  ground: "#17181a"
  desk: "#1e1f22"
  well: "#121315"
  rule: "#2c2d31"
  rule-strong: "#3d3e43"
  ink: "#f4f1ea"
  body: "#d9d5cc"
  dim: "#9d998f"
  tape: "#ebe5d4"
  tape-ink: "#1d1b17"
  concise: "#f2c230"
  humor: "#e8573f"
  tech: "#5d9df2"
typography:
  wordmark:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  equation:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "20px"
    fontWeight: 500
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.65
  body-small:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  value:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "17px"
    fontWeight: 500
    fontFeature: "tnum"
  marker:
    fontFamily: "Patrick Hand SC, Archivo, ui-sans-serif, sans-serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1
  hand:
    fontFamily: "Patrick Hand, Archivo, ui-sans-serif, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  cap: "3px"
  md: "6px"
  lg: "8px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "20px"
  lg: "32px"
components:
  tape-label:
    backgroundColor: "{colors.tape}"
    textColor: "{colors.tape-ink}"
    typography: "{typography.marker}"
    padding: "6px 8px 4px"
  tape-note:
    backgroundColor: "{colors.tape}"
    textColor: "{colors.tape-ink}"
    typography: "{typography.hand}"
    padding: "10px 16px 8px"
  preset-chip:
    textColor: "{colors.body}"
    rounded: "{rounded.full}"
    padding: "6px 12px"
  preset-chip-active:
    backgroundColor: "{colors.tape}"
    textColor: "{colors.tape-ink}"
    rounded: "{rounded.full}"
    padding: "6px 12px"
  mode-tab:
    textColor: "{colors.dim}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  mode-tab-active:
    backgroundColor: "{colors.rule-strong}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-primary:
    backgroundColor: "{colors.tape}"
    textColor: "{colors.tape-ink}"
    rounded: "{rounded.md}"
    padding: "6px 16px"
  field:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  value-cell:
    backgroundColor: "{colors.well}"
    textColor: "{colors.ink}"
    typography: "{typography.value}"
    rounded: "{rounded.md}"
    width: "64px"
  output-card:
    backgroundColor: "{colors.desk}"
    textColor: "{colors.body}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "16px 20px 20px"
---

# Design System: LatentFader

## Overview

**Creative North Star: "The Marked-Up Console"**

LatentFader is a matte charcoal mixing desk that an engineer has marked up by hand. The controls are hardware: faders in recessed wells, light caps with a coloured grip line, fixed numeric cells. The explanation is not a separate panel; it is off-white console tape and grease pencil stuck right where each thing happens, rewritten live as the visitor drags. Everything machine-made is set in one sans (Archivo) with tabular numerals; everything hand-made is lettered in Patrick Hand.

Density is that of a working tool, not a landing page: a 460px desk on the left, the map, equation and two output cards on the right, small labels and generous body text where the model's answer is read. Colour is spent sparingly. The charcoal neutrals carry the structure, three grease-pencil channel colours identify the three directions wherever they appear, and tape-white marks what is yours: the route on the map, your selection, your focus, your next action.

**Key Characteristics:**
- Dark, matte, flat charcoal surfaces layered by tone (well, ground, desk), separated by 1px rules.
- Console tape (off-white strip, torn ends, slight tilt) is the only explanatory surface.
- Three channel colours, one per steering direction, used identically on fader, tick, equation term and map segment.
- One UI sans with tabular numerals; hand lettering only for marks someone made on the desk.
- Physical depth only on hardware: the fader cap rises, the well sinks. Everything else is flat.

## Colors

A charcoal console with warm off-white ink, one tape colour and three grease-pencil channel colours.

### Primary
- **Console Tape** (tape): the marking colour. Tape strips and notes, the steering route and your prompt's markers on the map, the active preset chip, the Generate button, the focus ring, text selection and the caret. If something is selected, focused or yours, it is tape.
- **Tape Ink** (tape-ink): near-black warm text on tape, and on every tape-filled control.

### Secondary (channel colours)
- **Grease Yellow** (concise): the conciseness channel.
- **Grease Red** (humor): the humor channel. Also used for load-error text on the ground.
- **Grease Blue** (tech): the technical-depth channel.

Each channel colour appears on that channel's tape underline, fader fill, fader cap grip line, grease preset ticks, equation coefficient and tick, map segment, prompt cloud and axis label, and its patch cable and downstream line in the signal-path strip. Nothing else.

### Neutral
- **Ground** (ground): page background and the right-hand stage.
- **Desk** (desk): the fader desk column, output cards, the mode track, form fields.
- **Well** (well): recessed surfaces: fader wells, the map canvas, the numeric value cells, inline code.
- **Rule** (rule): 1px structural dividers and card borders.
- **Strong Rule** (rule-strong): field and chip borders, scale marks, the active mode tab, scrollbar thumb, underline decoration on text buttons.
- **Ink** (ink): headings, values, equation, emphasised text.
- **Body** (body): the model's answers and inactive chip labels.
- **Dim** (dim): captions, glosses, metadata, end labels on faders, operators.

### Named Rules
**The Channel Identity Rule.** A channel colour means that channel and only that channel. The same hex must appear on the fader, its ticks, its equation term and its map segment, so the visitor can follow one direction across the whole screen.

**The Tape Is Yours Rule.** Tape-white marks the visitor's own state: the route they steered, the mix they selected, the control they are on, the action they can take. Do not use it as a decorative highlight.

## Typography

**UI Font:** Archivo (with ui-sans-serif, system-ui, -apple-system, Segoe UI fallback), self-hosted variable 100–900.
**Marker Font:** Patrick Hand SC (with Archivo fallback), small caps, for tape heads and labels.
**Hand Font:** Patrick Hand (with Archivo fallback), mixed case, for tape note bodies.

**Character:** A plain, slightly wide engineering sans with tabular numerals set against a felt-tip hand. The sans is the machine; the hand is the person who annotated it.

### Hierarchy
- **Wordmark** (600, 18px, -0.015em): "LatentFader" in the top bar only.
- **Headline** (600, 17px, -0.01em): the desk heading.
- **Title** (600, 15px): section headings on the stage and card titles. Sentence case, written as a plain statement ("The whole trick is one addition").
- **Equation** (500, 20px, -0.01em, tabular): the filled equation h′ = h + α·v.
- **Body** (400, 14.5px, 1.65, max 70ch): the model's answers. Generous because the output is the hero.
- **Body Small** (400, 13–14px, ~1.6): intros, explanations, footers, field text.
- **Label** (400–500, 11–12px): fader end labels, glosses under equation terms, map legend, card metadata.
- **Value** (500, 17px, tabular): fader value cells, with a real minus sign (−) and explicit plus.
- **Marker** (400, 19–22px, line-height 1): tape label words and tape note heads; preset tick labels at 11–14px; the stamp at 15px.
- **Hand** (400, 17–18px, ~1.375): tape note bodies, one sentence each.

### Named Rules
**The Hand-Made Marks Rule.** The marker and hand faces are for marks someone made on the desk: tape labels, tape notes, grease preset ticks and the stamp. Headings, controls, values and body copy are always Archivo.

**The Fixed Cell Rule.** Every number is tabular. Signed values use a true minus (−) and a plus, round to at most one decimal, and sit in cells that do not change width as they update.

## Layout

A two-column workbench capped at 1440px. From 1024px up, the left column is a fixed 460px desk (desk background, side rules, sticky to the viewport and independently scrollable); the right column is a single stage stacked with 32px gaps: map, equation, output pair, footer. Gutters are 20px on small screens, 32px from 1024px. The top bar is a single wrapping row (wordmark and model line, mode tabs, prompt control pushed right) over a 1px rule.

Below 1024px the desk comes first and the stage reorders so the output pair follows the desk directly, then the map, then the equation. The output cards sit side by side from 768px and stack below it; on small screens long answers clamp to nine lines behind a "Show the whole answer" text button. The map's floating tape note becomes a tape strip under the canvas below 640px.

Rhythm: 8px and 12px inside groups, 20px between desk blocks and inside cards, 32px between stage sections. The three fader channels sit in an even three-column grid (8px gap, 12px from 640px) with a 220px track (210px from 1024px).

## Elevation & Depth

Flat and tonal. Surfaces are layered by colour alone: well (deepest) sits inside ground and desk, and 1px rules separate regions. Depth is used only where the object is physical hardware: the fader cap is raised, the fader well is sunk. Tape reads as stuck on by its tilt and torn edge, not by a shadow.

### Shadow Vocabulary
- **Cap lift** (`box-shadow: 0 3px 6px rgb(0 0 0 / 0.6), inset 0 1px 0 rgb(255 255 255 / 0.7)`): the fader cap only, over a top-lit gradient (#f3f0e8 to #cbc7bc).
- **Well recess** (`box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.8)`): the fader well, and at 2px blur the level meter beside it.

### Named Rules
**The Hardware-Only Depth Rule.** Only physical controls get shadows. Cards, fields, chips and tape stay flat; a new surface that wants to stand out gets a different tone or a rule, not a shadow.

## Shapes

Small, quiet corners. Hardware and stamps use a near-square 3px; fields, tabs and buttons 6px; cards, the map well, the mode track and the focused channel 8px; preset chips are full pills. Tape is the one irregular silhouette: a polygon clip with slightly torn ends and a small per-instance tilt (between −1.2° and 1°). Leaders are 1px hairlines: a tape-tinted rule ties the live note back up to its channel, and a channel-coloured tick ties each equation term to its gloss. Grease underlines on tape labels are a single hand-drawn stroke (2.6 units, round caps) in the channel colour.

## Components

### Console Tape (signature)
Off-white strip of marker lettering stuck on the desk. Tape background, tape-ink text, line height 1.15, clipped with torn ends, rotated by a per-instance tilt.
- **Tape label:** the channel name in marker type (20–22px), centred, max 120px wide, with a hand-drawn underline in the channel colour. It is also the `<label>` for the fader.
- **Tape note:** a marker head ("humor +41") and one hand-lettered sentence (18px) saying what was added. A warning line in dark red (#a3261a, on tape only) appears when a fader is in the unstable zone. The note is ruled back to its channel by a 1px leader that slides to the focused channel (300ms, expo-out), and the note re-enters on every change (opacity 0.35 to 1 and a 2px rise, 320ms, expo-out).

### Fader Channel (signature)
A vertical channel: tape label, top end label (dim, 11px), the track, bottom end label, value cell.
- **Well:** 8px-wide recessed pill in well colour. Beyond 3/4 of the range both ends carry a diagonal hatch (white at 10%) marking where answers fall apart. The fill runs from zero to the cap in the channel colour.
- **Scale:** hairline marks in strong rule to the left, a longer dim mark at zero. The scale sits between the meter and the well and serves both.
- **Level meter:** a 4px recessed pill left of the scale, on the fader's own scale, reading h·v̂ for the state at the end of the prompt. Lit segments (3px on, 2px off, fixed to the track by a mask) run from zero to the reading in the channel colour; a reading past the scale lights a 6px clip square in the channel colour beyond that end. Two 12×2px ticks mark the prompt groups' averages, coloured like their map clouds (channel colour for the positive group, dim for the negative). A hollow tape square (8px, 2px border) marks the unsteered prompt once steering has moved the reading, the same mark as the map's unsteered point. Always visible; its number appears only under "Show the math", as "meter −25.5" beneath the value cell. `role="meter"` with the reading as its value text.
- **Grease ticks:** preset positions drawn in the channel colour to the right: a short 2px stroke plus the preset's short name in marker type.
- **Cap:** 40×24px, 3px radius, light top-lit gradient with cap lift, crossed by a 3px grip line in the channel colour.
- **Input:** a real native range input, rotated upright and laid invisibly over the track; its focus ring is drawn on the cap (2px tape, 3px offset). Double-click resets to 0.
- **Focused channel:** the whole channel gains a faint white wash (3.5%) on an 8px radius.
- **Value cell:** 64px wide, well background, strong-rule border, ink 17px tabular; editable, border turns tape on focus.

### Abliteration Fold
Under the equation, behind one disclosure ("Add or remove? How the faders relate to abliteration", 14px medium body text, a 16px chevron that turns 90° on open, 200ms expo-out), folded by default; `#abliteration` opens it. Inside: a dim intro sentence, then three rows (steering, ablation, abliteration) between 1px rules, each a name with a dim status line, the equation in the equation face at 18px with the focused direction's name in its channel colour, and a 13px body gloss filled with the live meter numbers. A one-direction figure follows: two hairline number lines ("as it is", "<name> removed") carrying the groups' 3×14px average marks and the hollow tape square for your prompt, with a legend of the same marks beneath (labels never sit on the line, so they cannot collide at narrow widths). A dim paragraph closes with the negative result and the one citation.

### Buttons
- **Primary (Generate):** tape fill, tape-ink 14px semibold, 6px radius, 6px × 16px padding. Hover drops to 90% opacity; disabled to 40%.
- **Text button (Reset to 0, Show the whole answer):** dim 13px, underlined in strong rule with a 4px offset; hover goes to ink.

### Chips (preset buttons)
- **Style:** full pill, 1px strong-rule border, body text at 13px medium, 6px × 12px.
- **State:** hover lifts the border to dim and the text to ink (150ms). Active preset fills with tape and tape-ink text.

### Mode Tabs
A segmented radio group on a desk-coloured track (8px radius, 3px inset). Tabs are 13px medium dim text; the active tab takes strong-rule fill and ink text. An unavailable mode stays visible, labelled "(off)", with a not-allowed cursor and a title explaining why.

### Inputs / Fields
- **Style:** desk fill, 1px strong-rule border, 6px radius, ink 14px text, dim placeholder.
- **Focus:** the border turns tape. Global focus-visible elsewhere is a 2px tape outline at 3px offset.

### Map Well
The canvas sits in an 8px-radius well with a 1px rule border, 280px tall (270px from 1024px). Prompt clouds and segments in channel colours, other prompts in a muted warm grey (#5a5852), the route and your prompt markers in tape, labels in Archivo 11–12px medium with a well-coloured halo. A floating tape note sits top right. A legend of small drawn shapes (dots, a dotted rule, a square, a ring) and a dim 13px caption sit beneath.

### Output Card
Desk fill, 1px rule border, 8px radius, min height 224px. Header (title 15px semibold, dim 12px sub, right-aligned token count and seconds) over a 1px rule; body in body colour at 14.5px / 1.65, max 70ch, with bold and inline code (well fill, 3px radius) rendered from the model's text. Loading shows five pulsing rule-coloured bars.
- **Stamp:** when the text shown is an approximation, a stamp sits over the steered card's top-right edge: marker 15px, 1.5px border, 3px radius, desk fill, rotated −3°, thudding in from 125% scale (260ms, expo-out).

## Do's and Don'ts

### Do:
- **Do** put every explanation on tape, next to the thing it explains, and keep each tape note to one sentence.
- **Do** use the same channel colour for a direction everywhere it appears: tape underline, fill, cap grip, ticks, equation coefficient, map segment.
- **Do** reserve tape-white for the visitor's own marks: route, selection, focus, primary action.
- **Do** set every number in tabular Archivo with a true minus sign, in a fixed-width cell.
- **Do** keep hardware controls real: native inputs under drawn faders, with a visible 2px tape focus ring.
- **Do** honour reduced motion: the note re-entry and the stamp thud switch off under `prefers-reduced-motion`.

### Don't:
- **Don't** set headings, controls or body copy in Patrick Hand or Patrick Hand SC; hand lettering is only for tape, grease ticks and the stamp.
- **Don't** use a channel colour for anything that is not that channel.
- **Don't** add shadows to cards, chips, fields or tape; depth belongs to the fader cap and well alone.
- **Don't** draw one-sided coloured bars or side stripes on cards or notes; tie a note to its element with a 1px leader instead.
- **Don't** introduce a second UI sans; Archivo carries everything that is not hand-made.
