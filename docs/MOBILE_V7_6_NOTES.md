# PUMP Mobile V7.6 — 7:2:1 color system

This is a CSS-only visual revision of V7.5, with the full original source tree retained. Default Cloud Gray is now a cool midnight graphite palette. Existing skin choices are retained, with the same semantic accent colors and visual hierarchy.

- 70% target: shell, header, market canvas and neutral negative space (#10151D, #0C1118).
- 20% target: slate cards and control surfaces (#242E3B, #303C4B), with neutral selected states.
- 10% combined target: Pump mint (#60D6AB) and Dump coral (#FF929F) for direction labels, chart, and semantic indicators; restrained action fills (#156B50, #A2384D). Neutral typography and information labels do not add another decorative accent.

The ratio is a design allocation, not a measured constant pixel ratio. Viewport, selected skin, phase, scroll and overlays change the visible distribution. No changes to layout, chart samples, betting rules, source math, sound behavior, timing or demo labels.

## Design references
- SPRIBE Aviator: https://spribe.co/games/aviator — prominent round information and curve-centered interface.
- SmartSoft JetX: https://www.smartsoftgaming.com/games/jetx — modernized crash interface; larger canvas discussed at https://www.gamingintelligence.com/studio-showcase/news/new-jetx-smartsoft-rebuilds-the-game-that-created-the-flying-crash-category/.
- Stake Crash: https://stake.com/casino/games/crash — graph/multiplier and direct controls as core information.
- W3C WCAG 2.2: https://www.w3.org/TR/WCAG22/ — contrast and non-color cues. PUMP/DUMP labels and arrows remain.

Selected default text/background pairs: primary text 16.89:1, muted text on secondary 6.84:1, Pump label on market 10.55:1, Dump label on market 8.89:1, white Pump button text 6.46:1, white Dump button text 6.54:1. These are calculated color-pair contrasts, not a full accessibility audit.

Validate the full Lovable build and mobile interaction before publishing. No real-money certification or readiness is implied.
