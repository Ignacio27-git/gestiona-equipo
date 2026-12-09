---
version: 1
slug: "docs-design-reference-html"
primary_target: "docs/design/reference.html"
related_targets: []
---

## Scope

Live match screen reference (`docs/design/reference.html`). Mode: Operate. Mobile-first (390 px), also 1440 px desktop. Light and dark themes.

## Audience and task

Club coach on the touchline, one hand, direct sun, in a hurry. Reads clock, score and every player's minutes at a glance; makes substitutions and logs goals in one or two taps. Fair share = elapsed × players on field ÷ squad; each player shows minutes played (primary) and delta vs fair share (secondary). Squad in mock: 12 (7 + 5), F7 2×30', fictional names.

## Direction contract

THESIS: The live match is a magnetic tactics board: players are magnets that move from bench to pitch with a tap. Refuses the category default of dark card lists with lime progress bars.

OWN-WORLD: Enamel-white board ground, felt-green pitch region that owns the middle of the screen, red magnet chips (goalkeeper blue), black marker ink for figures, highlighter yellow reserved for "needs minutes". One variable sans (Archivo) across widths; tabular figures. Dark theme: slate board, deeper felt, same magnets.

STORY: The coach sees who is on, for how long, and who is owed time; taps a bench magnet, taps a pitch magnet, the swap is logged as an event with undo; goals go through one button.

FIRST VIEWPORT: Top: clock (largest element) with period and play/pause; score on the same band. Middle: pitch with seven chips in formation, each with number, minutes and delta. Bottom: bench row sorted by fewest minutes, then a thumb bar: Gol, Gol rival, Cambio.

FORM: Tactics board (pick card, own grounded list #1). seed:afcafc9e41a55763

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Signature

Bench magnet → pitch magnet swap, chips trade places with a short physical move.

## Open

Real interaction details (long-press, drag) are decided in step 1.8.
