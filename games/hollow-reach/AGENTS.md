# HOLLOW REACH

This is a standalone Daily Flyer Engine game. Keep changes scoped to HOLLOW REACH. Its DFE repository home is `games/hollow-reach/` on `feat/hollow-reach`; do not merge into master or modify unrelated games as part of routine updates.

The Sites checkout is buildless with served source in `public/`. Preserve `.openai/hosting.json`. The DFE mirror serves identical browser assets from `games/hollow-reach/public/`. Tests in the mirror import `public/` instead of `public/`. Public hosting is a Render Static Site; do not add paid compute or a backend for local gameplay.

## Controls

All gameplay and interface actions use the central action registry in `public/input.js`, with primary and secondary slots, explicit conflict handling, and persistent preferences. Native Escape can always release browser pointer capture. Browser/OS shortcuts remain browser-owned. Wheel directions only bind to single-press actions.

Use the shared DFE mobile primitives in `shared/mobile-controls/`, packaged unchanged into `public/dfe-controls/`. These were adopted from `chore/dfe-mobile-controls-standard` revision `2a1eba314ef06e3aaaa63c11d708ab4dcbb0ad33`. Read the DFE mobile control guide in the parent DFE repository when changing the profile. Preserve its two-stick shooter layout, independent pointer ownership, deliberate fire-drag behavior, whole-control opacity, minimum 44px targets, persistent settings and safe-area fitting. Reset transient input on menus, focus/capture loss, geometry changes and page hiding. Perform a selected equipment action before asynchronous pointer recapture can clear old inputs.

## Game architecture

`world.js` is deterministic simulation with no browser dependency. `render.js` is Canvas presentation and reads real limb geometry. `audio.js` is original WebAudio synthesis, unlocked by user gesture. `main.js` owns UI, saves, input adaptation and the frame loop. Do not couple rendering to simulation timing or discard substantial elapsed gameplay time just to report a higher frame rate.

Preserve collision and line-of-sight before applying damage, required progression order, checkpoint state, and finite tram departure. Do not use body-hit multipliers as a substitute for real limb hitboxes. Bound effects and cache static artwork. Check the most expensive draw passes before reducing visual quality.

## Validation and release

Run syntax checks and `node --test tests/*.test.mjs`. Inspect a running browser for visible layout, menus, input and rendering. Record verification and limits in QA.md. Mocked touch and Canvas tests do not prove physical iPhone behavior or graphics performance. Keep temporary test harnesses outside served assets. Publish the exact reviewed commit. Reuse existing host identities and audiences.
