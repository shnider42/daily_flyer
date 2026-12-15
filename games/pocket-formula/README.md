# DFE Pocket Formula

A buildless, single-player, one-lap race at Spa with car 42 and five CPU cars. Serve `public/` at the web root. Test from the repository root with `node --test games/pocket-formula/test/*.cjs`. The Render service uses `feat/pocket-formula` and only publishes `games/pocket-formula/public`.

Use the left pad to steer and hold Accelerate or Brake on the right. Release both to coast. Brake takes priority if both are held. Arrow keys or WASD work on desktop. Pause with P or Escape for a close-up of the car, current damage, camera and quality controls. Restart to clear the car. Setup returns to the grid to change damage level. Preferences are local to the browser.

## Design

- Track coordinates are adapted from Tomislav Bacinger's [F1 circuits](https://github.com/bacinger/f1-circuits) under the included MIT license. The turns are smoothed. Gravel beds and barrier positions are approximations for gameplay. See `track.js` for the shared road and runoff geometry.
- `race.js` steps at 90 Hz. The stick changes the player’s heading in world space. Neutral input holds that heading unless damage or contact intervenes. Only the five opponents follow the circuit automatically. Speed and tire grip limit the achievable rate of turn. Braking early helps the front tires hold a line. Gravel greatly reduces grip at speed and slows the car. Steer back toward the road at low speed to recover.
- Collision severity comes from closing speed, contact angle and barrier shape. Continuous overlaps do not roll new damage on every frame. Each car has its own mechanical state.
- Basic limits damage. Medium permits wing loss and punctures but no retirements. Hardcore adds wheel loss, cooling, electrical and powertrain faults and race-ending crashes. A damaged engine can overheat under sustained load. Ease off below three-quarter throttle to manage it.
- Probabilities in `damage.js` are tuning choices, not historical F1 telemetry. For a pristine car at maximum load, the per-distance hazard gives about 0.25% unscheduled fault probability over 7.004 km. Load and existing damage affect the risk. Impact fires require at least 0.83 severity. At maximum severity, chances are 1% front, 2% side and 6% rear. A fire has a 2.5% chance of a brief explosion.
- Sound is synthesized with Web Audio. The eight-speed gearbox feeds the engine pitch and rev display, including upshift cuts and downshift blips. Nearby opponents pan with position. Muting audio keeps the gear display active.
- The renderer uses 2D sprites, a cached track plane, and a 46° chase projection. Both flat and angled views follow the player’s heading. Auto can lower the scene resolution or switch to a smaller Canvas 2D projection on slow devices. Low and High override it. The HUD uses CSS coordinates independently. See [DFE rendering and performance checks](../../docs/3d-game-performance.md).
