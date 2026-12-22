# DFE C4 Cup

Race an original model of the Chevrolet Corvette C4 in eight period-inspired liveries. The field uses the same rear-wheel-drive handling, tire grip, contact and drafting model. The four arcade layouts draw on Lime Rock Park, Laguna Seca, the Daytona tri-oval and the Watkins Glen short course. Geometry, elevation, banking, lengths and braking points are tuned for play. This is an unofficial fan game.

## Start

Serve the public directory with any static web server. For local development, run `python3 -m http.server 8000 --directory public` from this directory. Open [the local game](http://localhost:8000/). No external asset downloads or API keys are needed. Run `npm test` with Node 22 or newer. The Render static site uses the feature branch `feat/c4-cup`, root `games/c4-cup`, build command `npm test` and publish path `public`.

## Race formats

- Single race supports one to seven computer opponents, one to ten laps and three AI pace settings.
- Time trial gives you clear track. Your best recorded lap becomes the ghost on subsequent laps, including your next visit in this browser. Disable the ghost in Settings.
- Cup series begins at the selected venue and continues through the other three. At your finish, the running order scores 10, 8, 6, 5, 4, 3, 2 and 1 points. The most recent race breaks a tie. Leaving the Cup for the garage ends that series.
- Multiplayer supports two to four human drivers. The host chooses the circuit, lap count, impact damage and zero to six computer opponents, with eight cars total. Each player picks an available livery, gearbox and stability setting. The starting order rotates on rematches.

Settings, your driver alias, local lap records and ghosts stay in browser storage. Online races send your alias, livery, assist settings and inputs to the race server. Other drivers see the roster and race state. An online lap may include AI driving during a disconnect, so it never sets a time trial record.

## Shared races

Choose Multiplayer, then Create room. Share the five-character code or Copy invite with friends. Anyone with the code can enter while the lobby is open. The host can start with two connected drivers. Online menus keep the race moving with AI driving for you. Leaving gives the car to AI for that round. If you drop offline, return in the same tab within 90 seconds to reclaim the seat. The invite link never includes the private reconnect token.

When a human finishes, the remaining drivers have at most another minute. The overall limit is three minutes per lap plus one minute. After finishing or retiring, you can watch another driver until the results appear. The host can start a rematch or reopen the lobby. Rooms live in memory on one server. A restart ends them.

For local multiplayer, run `npm ci --prefix server` and `PORT=8787 node server/server.mjs` alongside the static server. Open the local game in two independent tabs. Run `npm test --prefix server` for socket and race tests. The deployed Node service uses the same branch and root as the static game, builds with `npm ci --prefix server && npm test --prefix server` and starts with `node server/server.mjs`. It serves `/healthz` and a WebSocket at `/ws`.

## Crash test and repairs

In the garage, choose Crash test, a contact point and an impact speed. The slider models the part of closing speed directed into the collision. A 50 mph glancing scrape while racing is much less severe than a direct 50 mph impact. The preview resets when you leave it.

Bent suspension affects alignment and braking. Flats and lost wheels cut grip and add drag. A nose hit can damage the radiator, and sustained throttle can turn a leak into overheating and engine failure. Body impact can crush panels, crack glass or break lamps. Effects are computed from panel and component state. The damage model is tuned for a racing game, with no claim to automotive crash accuracy.

Recover puts you back on track with the same damage. Repair pulls you onto the shoulder for 6–15 seconds, restores the drivetrain, cooling and wheels and preserves panel scars. Fire, engine failure or losing two wheels ends your race. Retired cars score zero Cup points. Turn off Impact damage in Settings or in the multiplayer lobby to practice.

## Controls

| Action | Keyboard | Standard Xbox controller |
| --- | --- | --- |
| Steer | A / D or left / right | Left stick |
| Gas / brake | W / S or up / down | RT / LT |
| Handbrake | Space | A |
| Shift up / down | E / Q | B / X |
| Camera | C | Y |
| Look behind | V | LB |
| Recover | R | View |
| Repair | F | RB |
| Multiplayer from garage | O | X |
| Pause or race menu | Escape or P | Menu |

Hold brake after stopping to reverse. Shift near the red zone in manual. Stability control damps slides and leaves steering to the player.

On a phone, steer with your left thumb and use your right thumb for the pedals. Shift buttons appear only in manual. The Repair button appears below the camera controls when mechanical damage needs attention. In the garage, drag to inspect a livery and double-tap the car to restore its angle. On a controller use the D-pad for circuit and lap count, bumpers for liveries, Y for mode, and A to start.

## Rendering and tests

See [C4 Cup performance](PERFORMANCE.md) and the [DFE 3D game performance guide](../../docs/3d-game-performance.md). The browser generates the models, paint, landscapes and engine sounds locally. Three.js and the Barlow Condensed and Inter font subsets include license files under `public/vendor`.
