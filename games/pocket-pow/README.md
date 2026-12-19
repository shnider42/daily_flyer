# Pocket Pow

[Play Pocket Pow](https://dfe-pocket-pow.onrender.com/) in a browser. Choose skis or a snowboard, then select the trail name for three mountains and three ways to ride. This is a single-player DFE Sports game. It requires no account or server beyond static file hosting.

## On the mountain

**Race** through matching flags and the finish arch. Each missed gate adds two seconds. **Freestyle** trades the gates for more jumps. **Chaos** adds runaway sleds, skiing penguins and oncoming snowcats. Boost into a sled or penguin at 62 km/h or faster for 500 points. Avoid the snowcats. Long wipeouts score in Chaos if you can get up again.

Ski into the trees to find the side ramps. The blue trail edges mark the transition to deeper snow. Red boundary tape marks the outer limit. The rider follows your line down the slope, including through the air. Line up the landing before takeoff.

| Action | Touch | Keyboard | Standard gamepad |
| --- | --- | --- | --- |
| Carve or spin | Drag on the lower left | A / D or left / right | Left stick or D-pad |
| Tuck or frontflip | Tuck | W or up | RT |
| Brake or backflip | Brake | S or down | LT |
| Jump and grab | Tap or hold Jump | Space | A |
| Quick 180 | Switch | Q | Y |
| Boost | Hold Boost | Hold Shift | Hold X |
| Bail out | Bail | B | B |
| Pause | Pause icon | P or Escape | Menu |

Land a half-turn to ride switch. Steering stays screen-relative. A quick switch hop costs speed. For a scored spin, jump and turn in the air. Release near a half or full rotation. For flips, release tuck or brake on takeoff and press again in the air. Finish the flip before landing. Grab with left, right or neutral input for different moves. Link tricks within 4.6 seconds for a combo. Tricks, close calls and turquoise pads fill the boost meter.

Bad landings and collisions carry momentum into a ragdoll fall. A hard impact can release a ski or destroy the gear in one hit. Running out of gear, crossing the outer boundary, missing the finish arch or crashing through the finish ends the run without a record. A jump over the line still needs a clean landing.

## Running and checking the game

Serve the contents of `dist` over HTTP. Use `node tests/run.mjs` with Node.js 24 to exercise the 18 trail, equipment and mode combinations plus side jumps, stunts, contacts, equipment loss, scoring and finishing rules. Three.js, Barlow Condensed and DM Sans are bundled with their licenses in `dist/vendor`.

- `game.js` handles input, menus, the clock and local records. Records are separate for each trail, discipline and mode. A race ghost follows the best recorded line in this browser.
- `run.js` contains seeded courses and the fixed 120 Hz simulation in metres and seconds. `ragdoll.js` simulates linked body parts, equipment, snow contacts and secondary impacts.
- `world.js`, `rider.js`, `resort.js` and `panorama.js` draw the chase view. `fallback.js` uses Canvas 2D with the same skeleton and course.
- `sound.js` synthesizes wind, carving, collisions and action cues after a user gesture.

The pause menu offers Auto, Low and High graphics. Auto lowers resolution under sustained load and can switch from WebGL to Canvas 2D. The simulation step and control layout stay the same. Read the [DFE 3D game performance guide](../../docs/3d-game-performance.md) before changing the renderer or checking a release.

Render serves `dist` from `games/pocket-pow` on the `feat/pocket-pow` branch. The build runs the simulation suite before publishing.
