# HOLLOW REACH

This is a standalone Daily Flyer Engine game in `games/hollow-reach/`, released from `feat/hollow-reach`. Keep routine changes scoped to this game; do not merge master or modify unrelated games and services.

Public hosting: https://dfe-hollow-reach.onrender.com/ (Render Static Site `srv-dc8trfutlv9c739e5qkg`). The service publishes this game’s `public/` directory. Do not add paid compute or account infrastructure for local gameplay. A separate Sites checkout mirrors these assets under `dist/`; preserve that checkout’s existing identity if using it.

Read ../../docs/mobile-game-controls.md before editing touch controls. The shared primitives live in ../../shared/mobile-controls/ and are packaged unchanged into public/dfe-controls. From the repository root, run `node scripts/sync-mobile-controls.mjs --check games/hollow-reach`. The adopted baseline is `2a1eba314ef06e3aaaa63c11d708ab4dcbb0ad33`.

Keep every gameplay/interface action in public/input.js with two editable binding slots, explicit conflicts and persistent preferences. Mouse buttons are bindable; wheel directions only bind to single-press actions. Native Escape always releases browser capture. Reset held input on menus, focus/capture loss, geometry changes and page hiding. Execute deliberate Equipment selections before asynchronous recapture can clear stale inputs.

Mobile uses DFE’s two-stick shooter profile: ordinary aim never fires; deliberate Fire-drag can aim and fire with one thumb. Preserve whole-control opacity, configurable geometry/dead zones, independent pointer ownership, minimum 44px hit targets, and safe-area fitting.

The pure world.js simulation owns collision, limb hitboxes, AI, progression and checkpoint state. render.js owns Canvas presentation; audio.js owns original WebAudio; main.js owns DOM/input/persistence. Use bounded simulation substeps through frame stalls. Keep light occlusion and collision before damage, meaningful limb effects, progression order, local save compatibility and the finite escape ending. Cache static artwork and bound effects.

Run this game’s `npm run check` and `npm test`. Inspect actual rendered UI and record evidence and limits in QA.md. Mocked pointer/Canvas tests do not prove physical iPhone behavior. Bump the asset version query when publishing changed browser modules/styles, and update internal module URLs together. Keep temporary QA pages outside the final public assets.

Shared `public/visibility.js` defines sight for rendering, AI and prompts. All live detail must obey current geometry and view; exploration remembers only fixed architecture. Preserve additive v1 checkpoint migration and finite vent warnings. The journal action uses the central key registry.
