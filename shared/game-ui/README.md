# DFE game interface

This is the reusable settings presentation extracted during Hollow Reach’s December 2026 update. Its layout follows the readable category and group pattern in The Long Reckoning, with the explicit controls, quality, HUD, and sound customization used in Chalk.

## Common structure

Use Display, Interface, Audio, Controls, and Touch controls in that order. Append a game-specific category for unique mechanics or presentation; Hollow Reach adds Horror. Keep a meaningful title and short explanatory note at the top of each panel, then group related preferences. Every field has a label, explanation, current value, and native control. Sliders update without replacing their DOM elements. Reset affects only the visible section and never gameplay progress.

The `preferences.mjs` functions take a game-owned schema. They normalize values, produce accessible tab/field markup, and install click/arrow-key tab navigation. A game owns persistence, bindings, live-preview callbacks, gameplay rules, and the skin. The two-slot action registry remains game-owned because actions differ; it can occupy the shared Controls panel.

The `game-ui.css` tokens define ink, muted text, accent, rules, surface, fonts, and text scale. A military game can supply olive/amber and field-document typography; a horror game can supply cold instrument colors and warning rust. Shared structure does not imply shared artwork, sound, worlds, or combat.

## Adopt into a static game

1. Import the shared source deliberately; do not assume another deployment branch includes it.
2. Supply a field schema and versioned preferences adapter. Preserve valid old settings and explicitly unbound controls.
3. Override `--dfe-ui-*` tokens in the game stylesheet. Use separate HUD and subtitle size controls; do not shrink touch targets with transforms.
4. Run `node scripts/sync-game-ui.mjs games/your-game` to package the modules into `public/dfe-ui`.
5. Add `node scripts/sync-game-ui.mjs --check games/your-game` to release checks. Edit canonical source, then sync; never hand-edit packaged copies.
6. Inspect desktop and small-screen rendering; verify keyboard tabs, slider dragging, persistence, resets, and existing simultaneous touch behavior.

Hollow Reach is the first adopter of this extracted module. Chalk and The Long Reckoning informed it but have not been silently migrated. Touch geometry and ownership remain in `shared/mobile-controls`.
