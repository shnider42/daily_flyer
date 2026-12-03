# Northline — Street & Circuit

An original DailyFlyer 2D top-down driving game. Driver-inspired city jobs and pursuits connect to a Gran Turismo-inspired garage, driving school, and circuit career. Cars, maps, visual assets, and sound are original.

## Play

- **City free drive:** explore Northline Harbor with traffic and no time limit.
- **Special delivery:** complete ordered checkpoints before the 70-second deadline.
- **Lose the tail:** survive the opening pursuit, then stay out of patrol sight for six seconds. Stopping while boxed in lets police catch you.
- **Circuit races:** six cars and three laps at Harbor Ring, Pine Ridge, and Westfield Airfield.
- **Driving school:** timed B, A, and S license laps, with bronze/silver/gold targets. Licenses open later venues.

You start with a Fable Metro 1.6 and 5,000 credits. Five more fictional cars cover rear-drive coupes, V8 muscle, AWD rally, a lightweight roadster, and a GT car. Fit three stages of engine, tire, brake, and weight upgrades. Tune handling balance and final gearing; paint changes are free. Front-, rear-, and all-wheel-drive cars have different responses to throttle and handbrake.

The game is single-player. Traffic, racers, and police run locally. Progress is saved in browser localStorage under `northline.career.v1`; it does not sync across devices. Settings includes save export and import. Changing hostnames creates a separate browser save unless you export/import it.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate | W / Up | B / Gas |
| Brake, then reverse | S / Down | A / Brake |
| Steer | A/D or Left/Right | Left steering stick |
| Handbrake | Space | X / Slide |
| Recover car | R | Y / Reset |
| Pause | Esc / P | Pause button |
| Manual shift | E up / Q down | Automatic transmission |
| Cycle camera zoom | C | Settings |

Touch controls use the existing DFE pointer-ownership primitives. The fixed diamond is Y top, X left, B right, A bottom. Settings includes whole-control opacity, steering-stick size, button size, edge distance, vertical lift, dead zone, sensitivity, handedness, and optional automatic throttle. Hit targets fit the viewport with a 44px minimum. HUD opacity is separate from touch-control opacity.

Recovering costs four seconds during timed events; free drive has no penalty. All ordered course gates must be passed forward. Crossing the finish line backward or cutting directly across the center does not complete a lap.

## Development

No dependencies, external assets, build step, or game server are required. Serve `public/` from an HTTP static server. `npm test` runs meaningful physics, progression, control-ownership, race-scoring, route, and pursuit checks. `npm run check` performs syntax checks.

| Module | Responsibility |
| --- | --- |
| `app.mjs` | UI, event state, fixed-step simulation, HUD, camera, saves |
| `physics.mjs` | Vehicle dynamics, drivetrains, upgrades, collision response, route driving |
| `world.mjs` | Authored city/circuit geometry and procedural Canvas artwork |
| `race-rules.mjs` | Ordered gates, laps, ranking, grid placement |
| `pursuit.mjs` | Road-graph pursuit routing and visibility |
| `career.mjs` | Economy, ownership, license unlocks, save validation |
| `controls.mjs` | Keyboard and DFE touch adapter with fitted geometry |
| `audio.mjs` | Procedural engine, tires, road noise, and event cues |

Shared touch source is under `shared/mobile-controls/`; served copies are under `public/dfe-controls/`. Sync these copies together when changing a shared primitive. The source was adopted from the DFE mobile-controls guide and primitives available in the `dfe-tight-lines` working copy on December 2, 2026. Adoption here does not change another game.

## Validation and limits

The automated suite covers economy constraints, duplicate payouts, corrupt saves, all six cars on all three circuits, ordered lap scoring, collision response, route continuity, offset traffic lanes, and pursuit replanning. All driving events were also exercised through the main application functions in a Node DOM harness. The keyboard acceleration, pause/resume, workshop purchase, and saved upgrade were checked in Chromium.

Browser QA used actual game iframes at 320×568, 390×844, and 844×390. Synthetic simultaneous PointerEvents went through the game's real controls and moved the car. Checks covered third-pointer interference, independent release, pause cancellation, rendered target sizes, hit-testing, and a saved opacity slider. This is browser emulation, not a physical iPhone Safari comfort or performance test.

The first build uses local AI, fictional cars, one city, three circuits, and time-based license challenges. It does not include online multiplayer, cloud saves, licensed manufacturer models, a story campaign, or an advanced tire/temperature simulation. Handling and AI difficulty can be tuned after human play feedback.
