# You Are Traffic

Drive 15 vehicles through one Boston intersection. Each completed trip returns as solid traffic on every later drive. The maps are original illustrations inspired by Boston, with street geometry adapted for play.

## Run locally

From this folder, use `python3 -m http.server 8080 --directory site` and open http://localhost:8080. Run `node test.mjs` to simulate every route, test collisions and verify frame-for-frame rewind and replay. No packages, API keys, server process or external assets are needed at runtime.

## Controls

| Action | Touch | Keyboard | Standard controller |
| --- | --- | --- | --- |
| Accelerate | Gas or pedal | W or up | RT |
| Brake or wait | Brake | S, down or space | LT |
| Steer | Left and right | A/D or arrows | Left stick |
| Horn or bell | Horn | H | X |
| Pause | Pause | Esc or P | Start |

Press a pedal to start the clock. Steering assist follows the route when you release steering. Turn it off under How to play for manual driving. Cross the checkered line on the correct road. Each mistake adds two seconds. Automatic queue time is excluded. Pausing lets you inspect earlier drives, and finishing all 15 opens a full replay. The replay viewer supports scrubbing, pause and playback speed.

## Implementation

- `site/sim.js` uses fixed 60 Hz steps, oriented collision boxes and a separate trailer hitch angle. Each tape contains the full pose at every step, with an entry delay when a previous vehicle occupies the same starting lane.
- `site/view.js` separates static map and moving layers. `site/map.js` and `site/vehicles.js` draw the streets and vehicles. `site/audio.js` synthesizes the sound effects locally.
- `site/game.js` manages inputs, transitions and browser-local records. Storage stays on the current device and origin. Resetting a run preserves personal bests.
- Render static site root is `games/you-are-traffic`, build command `node test.mjs`, publish directory `site`.

Barlow and Barlow Condensed are distributed under the SIL Open Font License included in `site/OFL.txt`.
