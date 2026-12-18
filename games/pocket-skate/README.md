# Pocket Skate

An original DFE Sports game. Serve the contents of `public` as static files. Assets, audio synthesis, and libraries are local. No API keys, remote dependencies, database, login, or build step are needed by the game. Run `node test.mjs` from `games/pocket-skate` with Node 22 or newer.

## First line

Drop into Harbor Lights. Push straight ahead, collect the S and release an ollie at the top of Pier Pressure. Tap Rail as you approach the rail beyond the checkers. Pop a kickflip out of the grind and arm Manual before touching down. Exit the manual to bank the combo.

Each of the five parks has ten goals. Five recurring goals and five unique goals per park make 30 mission types. Each hidden tape unlocks one optional modifier. Progress and settings live in localStorage on this device under `dfe.pocket.skate.1`.

## Controls

| Action | Touch | Keyboard | Xbox layout |
|---|---|---|---|
| Push or steer | Left pad | W, A, D | Left stick, X to push |
| Brake | Pull back | S | Pull back |
| Turn around | Curved arrow | X | B |
| Pop | Tap or hold and release Ollie | Space | A |
| Trick | Flick Ollie | Arrow keys, including diagonals | Right stick |
| Scoop or nose | Start down or up, sweep and release | Hold E or Q with arrows | Hold RT or LT with stick |
| Grab or late trick | Flick or scoop in the air | Arrows or E + arrows | Stick or RT + stick |
| Grind, manual | Tap or flick Rail or Manual | R, F with optional arrows | RB, LB with optional stick |
| Spin or balance | Left pad | A, D | Left stick |
| Set a marker, retry | Pause menu | M, T | D-pad down, View |
| Cycle view | Camera | C | Y |
| Pause | Pause | Escape | Menu |

## Simulation and future multiplayer

`run.js` keeps player state, scoring, balance, collision handling and transition events independent of the browser. Each Run owns its own timers, combo, goals, marker, discovery sets, and skater. One park description can be shared across runs. `parks.js` defines contact profiles for the visible ramps in `parkart.js`. `input.js` interprets each device and `app.js` advances the simulation at 120 Hz.

For networking, retain one authoritative Run per player. Route ordered command events plus normalized continuous input to a tick, reconcile snapshots, and render one rig per player. Keep camera, audio, visual debris and ragdoll secondary motion local. The current release has no network transport or other players.

## Public deployment

Render serves the static files on the `feat/pocket-skate` branch of Daily Flyer. Use `games/pocket-skate` as the root, `node test.mjs` as the build command, and `public` as the publish directory. No package installation is required.

Follow the repository [3D performance guide](../../docs/3d-game-performance.md) for release checks. The adaptive renderer limits its buffer to 1.9 million pixels, with a 570,000-pixel budget under sustained load and a separate 510,000-pixel Canvas fallback.

## Validation

The regression suite creates approach positions to isolate each line, then drives the same simulation methods as gameplay. It covers all riders, tricks, gaps, tape routes, rails, vert returns, combo scoring, failed landings, ragdoll resets, mission awards, markers, modifiers and synthetic input events. These tests do not establish physical-device latency or sustained frame rate.

Three.js r160, Inter and Barlow Condensed are distributed with their respective licenses in `public`.
