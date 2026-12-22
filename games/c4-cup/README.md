# DFE C4 Cup

Race an original model of the Chevrolet Corvette C4 in eight period-inspired liveries. The field uses the same rear-wheel-drive handling, tire grip, contact and drafting model. The four arcade layouts draw on Lime Rock Park, Laguna Seca, the Daytona tri-oval and the Watkins Glen short course. Geometry, elevation, banking, lengths and braking points are tuned for play. This is an unofficial fan game.

## Start

Serve the public directory with any static web server. For local development, run `python3 -m http.server 8000 --directory public` from this directory. Open [the local game](http://localhost:8000/). No external asset downloads or API keys are needed. Run `npm test` with Node 22 or newer. The Render static site uses the feature branch `feat/c4-cup`, root `games/c4-cup`, build command `npm test` and publish path `public`.

## Race formats

- Single race supports one to seven computer opponents, one to ten laps and three AI pace settings.
- Time trial gives you clear track. Your best recorded lap becomes the ghost on subsequent laps, including your next visit in this browser. Disable the ghost in Settings.
- Cup series begins at the selected venue and continues through the other three. At your finish, the running order scores 10, 8, 6, 5, 4, 3, 2 and 1 points. The most recent race breaks a tie. Leaving the Cup for the garage ends that series.

Settings, lap records and ghost samples stay in browser storage. Single player only.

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
| Pause | Escape or P | Menu |

Hold brake after stopping to reverse. Shift near the red zone in manual. Impact damage reduces acceleration and grip. Reset returns you to a safe part of the road without repairing the car. Stability control damps slides and leaves steering to the player.

On a phone, steer with your left thumb and use your right thumb for the pedals. Shift buttons appear only in manual. In the garage, drag to inspect a livery and double-tap the car to restore its angle. On a controller use the D-pad for circuit and lap count, bumpers for liveries, Y for mode, and A to start.

## Rendering and tests

See [C4 Cup performance](PERFORMANCE.md) and the [DFE 3D game performance guide](../../docs/3d-game-performance.md). The browser generates the models, paint, landscapes and engine sounds locally. Three.js and the Barlow Condensed and Inter font subsets include license files under `public/vendor`.
