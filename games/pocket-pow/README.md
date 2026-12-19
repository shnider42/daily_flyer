# Pocket Pow

A standalone DFE Sports downhill skiing and snowboarding game. Serve the contents of `dist` as static files. There are no runtime services, account dependencies or third-party network requests.

## Controls

| Action | Touch | Keyboard | Standard gamepad |
| --- | --- | --- | --- |
| Carve or spin | Drag on the lower left | A / D or left / right | Left stick or D-pad |
| Tuck | Tuck | W or up | RT |
| Brake | Brake | S or down | LT |
| Jump and grab | Tap or hold Jump | Space | A |
| Pause | Pause icon | P or Escape | Menu |

Use the trail name to select Race or Freestyle. Race adds two seconds per missed gate. Freestyle replaces the gates with extra ramps. Release steering before touchdown to settle the rotation. Every half-turn counts, and both forward and backward landings are valid. A quick series of successful tricks increases the bonus. Records are local to this browser, with separate entries for each course, discipline and mode. A race ghost follows the recorded line at its original elapsed time.

## Code

- `game.js` handles input, menus, progress, local records and the game clock.
- `run.js` contains the seeded courses and fixed 120 Hz simulation in metres and seconds.
- `world.js`, `rider.js`, `resort.js` and `panorama.js` draw the chase view and the mountain scenery.
- `fallback.js` provides a Canvas renderer for slow or unavailable WebGL contexts. It uses the same skeleton, controls, obstacles and race rules.
- `sound.js` uses Web Audio to synthesize wind, carving and event sounds after a user gesture.

Run `node tests/run.mjs` with Node.js 24 to simulate both disciplines and modes on all three courses. Third-party license notices for Three.js, Barlow Condensed and DM Sans are in `dist/vendor`.

## Daily Flyer deployment

Render serves `dist` as a public static site from `games/pocket-pow` on the `feat/pocket-pow` branch. Run `node tests/run.mjs` from this directory to check the simulation before publishing. Read the [DFE 3D game performance guide](../../docs/3d-game-performance.md) before changing the renderer or checking a release.
