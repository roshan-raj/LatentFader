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

<!-- impeccable:design-map -->
Name: LatentFader
Colors: primary: tape #ebe5d4; secondary: concise #f2c230; neutral: ground #17181a; primary: tape-ink #1d1b17; secondary: humor #e8573f; secondary: tech #5d9df2; neutral: desk #1e1f22 (+6 more in the sidecar)
Fonts: Archivo (wordmark, headline, title, equation, body, body-small, label, value); Patrick Hand SC (marker); Patrick Hand (hand)
Spacing: xs 8px, sm 12px, md 20px, lg 32px
Radius: cap 3px, md 6px, lg 8px, full 9999px
North Star: "The Marked-Up Console"
Rules:
- The Channel Identity Rule. A channel colour means that channel and only that channel.
- The Tape Is Yours Rule. Tape-white marks the visitor's own state: the route they steered, the mix they selected, the control they are on, the action they can take.
- The Hand-Made Marks Rule. The marker and hand faces are for marks someone made on the desk: tape labels, tape notes, grease preset ticks and the stamp.
- The Fixed Cell Rule. Every number is tabular.
- The Hardware-Only Depth Rule. Only physical controls get shadows.
Elevation:
- Cap lift: 0 3px 6px rgb(0 0 0 / 0.6), inset 0 1px 0 rgb(255 255 255 / 0.7)
- Well recess: inset 0 1px 3px rgb(0 0 0 / 0.8)
Don't:
- Don't set headings, controls or body copy in Patrick Hand or Patrick Hand SC; hand lettering is only for tape, grease ticks and the stamp.
- Don't use a channel colour for anything that is not that channel.
- Don't add shadows to cards, chips, fields or tape; depth belongs to the fader cap and well alone.
- Don't draw one-sided coloured bars or side stripes on cards or notes; tie a note to its element with a 1px leader instead.
- Don't introduce a second UI sans; Archivo carries everything that is not hand-made.
Do:
- Do put every explanation on tape, next to the thing it explains, and keep each tape note to one sentence.
- Do use the same channel colour for a direction everywhere it appears: tape underline, fill, cap grip, ticks, equation coefficient, map segment.
- Do reserve tape-white for the visitor's own marks: route, selection, focus, primary action.
- Do set every number in tabular Archivo with a true minus sign, in a fixed-width cell.
- Do keep hardware controls real: native inputs under drawn faders, with a visible 2px tape focus ring.
- (+1 more)
Full: .impeccable/design-full.md (read a section when you need its detail)
