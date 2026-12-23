# Pocket Peloton

Race a 32-rider field through six original, compressed French road stages in 3D. Grand Tour saves results after each stage. Single stage opens all six immediately. This is a single-player game with simulated rivals.

## Ride

Hold a wheel to cut drag and recover your sprint reserve. In crosswinds, move slightly downwind of the rider ahead. Brake before the bend and ease off as you turn in. Braking and steering share the available grip. Tuck on the straights to build speed on descents. The brake prompt estimates a safe corner speed. Select a stage by tapping its name. The arrows enter single-stage mode.

| Action | Touch | Keyboard | Xbox-style controller |
| --- | --- | --- | --- |
| Steer | Drag the left pad | A/D or arrows | Left stick |
| Pedal with auto-pedal off | Pedal | W or up | RT |
| Coast with auto-pedal on | Coast | Q | LB |
| Sprint | Sprint | Space | A |
| Tuck | Tuck | Shift | X |
| Brake | Brake | S or down | LT |
| Bail / remount | Bail / Remount | B / R | B / A |
| Camera | Camera | C | Y |
| Pause | Pause | Esc | Start |

Auto-pedal starts on. Steering assist, rival difficulty, manual recovery, controls, sound and graphics can be changed in settings. Tour times, personal records and settings are stored on this browser under `dfe.peloton.v1`. The game has no account, analytics or live multiplayer service.

The lowest net time wins yellow, with stage time bonuses of 3, 2 and 1 seconds. Intermediate sprints and summit checkpoints award 10, 6, 4, 2 and 1 points. A stage finish adds 15, 10, 7, 5, 3, 2 and 1 sprint points. Green goes to the points leader and polka dots to the mountain leader.

## Pileups

Overlap a wheel at speed, lose grip in a bend or hit a fallen rider and you can bring down the riders behind you. The rider and bike take separate paths. A sliding bike can catch another wheel or get knocked back into the pack. A glancing impact can push you sideways without taking you down. Watch for late collisions even when the first riders have cleared your line.

Small wheel taps transfer momentum between riders. A fast front-wheel catch can pitch you over the bars. On a low-side slide you carry your line across the bend. Guardrails and crowd barriers deflect riders and bikes. An open shoulder lets you slide onto grass.

The yellow arrow follows your rider during a crash. The camera button looks behind you while you're down. Tap Remount after landing and slowing down. A second impact can delay recovery. In settings you can enable automatic remounts or switch off slow motion.

Open [Pileup drill](https://dfe-pocket-peloton.onrender.com/?drill=1) or select it from the main menu. One front wheel slips at the red marker, 2.5 seconds into a ten-second practice run. Brake, steer or ride it out. Only that first slip is scripted. Choose a different stage for another approach. Practice leaves your Grand Tour and records alone.

## Local build

Run in `games/pocket-peloton` with Node 22 or newer and a static server.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
python -m http.server 8181 --directory site
```

Render publishes `site` from this directory on the `feat/pocket-peloton` branch. The build copies Three.js and the Barlow Condensed and DM Sans fonts with their licenses. All game assets and audio are drawn or synthesized locally at runtime.

Open `?stage=alpine` for the descent. Other stage IDs are `coast`, `vineyard`, `summit`, `lavender` and `paris`. Use `?canvas=1` to test compatibility rendering or `?webgl=1` to prefer 3D even on a software GPU. Automatic mode uses 3D where available and a lighter race view on recognized software graphics drivers. Both renderers use the same fixed 60 Hz simulation and CSS controls.

See the [DFE 3D performance guide](../../docs/3d-game-performance.md) and [release measurements](PERFORMANCE.md).
