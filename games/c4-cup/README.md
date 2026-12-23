# DFE C4 Cup

Race an original model of the Chevrolet Corvette C4 in eight period-inspired liveries. The field uses the same rear-wheel-drive handling, tire grip, contact and drafting model. The five race layouts draw on Lime Rock Park, Laguna Seca, the Daytona tri-oval and both the short and GP courses at Watkins Glen. Geometry, elevation, banking, lengths and braking points are tuned for play. This is an unofficial fan game.

## Start

Serve the public directory with any static web server. For local development, run `python3 -m http.server 8000 --directory public` from this directory. Open [the local game](http://localhost:8000/). No external asset downloads or API keys are needed. Run `npm test` with Node 22 or newer. The Render static site uses the feature branch `feat/c4-cup`, root `games/c4-cup`, build command `npm test` and publish path `public`.

## Race formats

- Single race supports one to seven computer opponents, one to ten laps and three AI pace settings.
- Time trial gives you clear track. Your best recorded lap becomes the ghost on subsequent laps, including your next visit in this browser. Disable the ghost in Settings.
- Cup series begins at the selected venue and continues through the other four. At your finish, the running order scores 10, 8, 6, 5, 4, 3, 2 and 1 points. The most recent race breaks a tie. Leaving the Cup for the garage ends that series.
- Multiplayer supports two to four human drivers. The host chooses the circuit, lap count, impact damage and zero to six computer opponents, with eight cars total. Each player picks an available livery, gearbox and stability setting. The starting order rotates on rematches.

Settings, your driver alias, local lap records and ghosts stay in browser storage. Online races send your alias, livery, assist settings and inputs to the race server. Other drivers see the roster and race state. An online lap may include AI driving during a disconnect, so it never sets a time trial record.

## Track walk and cycling

Choose **Track walk** in the garage for untimed, solo practice. Start on foot beside your car, use **Ride bike** and select **Corners** to see the elevation profile. Jump to the approach to any listed corner. **Back to C4** returns you instantly to the car wherever you left it. Try [the Corkscrew on a bike](https://dfe-c4-cup.onrender.com/?walk=laguna&turn=8) or [the Inner Loop on a bike](https://dfe-c4-cup.onrender.com/?walk=glen&turn=IL).

### Choose a circuit

Each garage link selects the course for racing. Each ride link starts an untimed run on the e-bike before the indicated corner.

| Circuit | In-game length | E-bike start | Landmarks |
| --- | --- | --- | --- |
| [Lime Rock Park](https://dfe-c4-cup.onrender.com/?track=lime) | 1.50 mi | [Uphill](https://dfe-c4-cup.onrender.com/?walk=lime&turn=5&ride=ebike) | Classic course, Big Bend, blind climb, West Bend and Downhill |
| [Laguna Seca](https://dfe-c4-cup.onrender.com/?track=laguna) | 2.24 mi | [Corkscrew](https://dfe-c4-cup.onrender.com/?walk=laguna&turn=8&ride=ebike) | Modern infield and the descent through 8A into Rainey Curve |
| [Daytona](https://dfe-c4-cup.onrender.com/?track=daytona) | 2.50 mi | [Turn 1](https://dfe-c4-cup.onrender.com/?walk=daytona&turn=1&ride=ebike) | Tri-oval, double yellow line, three lanes and 31° turns |
| [Watkins Glen](https://dfe-c4-cup.onrender.com/?track=glen) | 2.45 mi | [Inner Loop](https://dfe-c4-cup.onrender.com/?walk=glen&turn=IL&ride=ebike) | Short course, uphill Esses, chicane, banked Outer Loop |
| [Watkins Glen GP](https://dfe-c4-cup.onrender.com/?track=boot) | 3.40 mi | [Toe of the Boot](https://dfe-c4-cup.onrender.com/?walk=boot&turn=7&ride=ebike) | Inner Loop and the full Boot, including the Chute, Toe, Heel and off-camber return |

The tracks are hand-built approximations. Each layout uses its own lap records and ghosts. Revised circuits keep earlier records separate.

### E-bike and rider crashes

Stop the Corvette and select **Get out**, then **E-bike**. Hold Power for motor assist. Boost gives a short burst and uses the reserve. Coast or brake to recharge. Brake to a near stop before dismounting. The original pedal bike remains available through **Ride bike**.

Bail at any speed or risk a spill by clipping a wall, asking for too much tire grip in a turn, colliding with another rider or stepping in front of a car. A walking driver can also be knocked down. The camera pulls out to follow the tumble. Impact speed and distance travelled appear in mph and feet. The rider, bike and loose bottle move independently. Choose **Get up** once the slide slows. You return on foot with a short grace period. Only solo play slows time for the launch.

On foot and on either bike, turn with A/D or the left stick. The pedals move you along your chosen heading. Release the stick and the bars straighten. Steer through each bend, brake before turning hard and watch the direction arrow on the map. Use short sprints, coast to recover, tuck on descents and draft other riders online. Slow down before dismounting. A retired solo driver can leave the wreck from the results screen.

Try the [Corkscrew on the e-bike](https://dfe-c4-cup.onrender.com/?walk=laguna&turn=8&ride=ebike). Carry speed toward the left turn, release the stick and bail with X on the keyboard or B on Xbox. The camera holds the launch direction. The road curves away while you continue along the line you had at release. The bike and bottle can hit the ground or the barrier separately.

Cars, riders and loose objects move in world coordinates. Tire forces, slopes, surface friction and impacts can change their direction. Road coordinates track where each object is for timing and surface checks. Multiplayer clients also use world positions between server updates.

The clock keeps running. Only the Corvette advances your race distance. An interrupted lap cannot set a record or save a ghost. Parked cars and riders cannot impede race cars. Passing cars can still knock riders down. Returning gives you a brief grace period, preserves damage and never reverses retirement. Online riders stay with their parked car's entry through a temporary disconnect.

## Shared races

Choose Multiplayer, then Create room. Share the five-character code or Copy invite with friends. Anyone with the code can enter while the lobby is open. The host can start with two connected drivers. Online menus keep the race moving with AI driving for you. Leaving gives the car to AI for that round. If you drop offline, return in the same tab within 90 seconds to reclaim the seat. The invite link never includes the private reconnect token.

When a human finishes, the remaining drivers have at most another minute. The overall limit is three minutes per lap plus one minute. After finishing or retiring, you can watch another driver until the results appear. The host can start a rematch or reopen the lobby. Rooms live in memory on one server. A restart ends them.

For local multiplayer, run `npm ci --prefix server` and `PORT=8787 node server/server.mjs` alongside the static server. Open the local game in two independent tabs. Run `npm test --prefix server` for socket and race tests. The deployed Node service uses the same branch and root as the static game, builds with `npm ci --prefix server && npm test --prefix server` and starts with `node server/server.mjs`. It serves `/healthz` and a WebSocket at `/ws`.

## Wall test

Open [Wall test](https://dfe-c4-cup.onrender.com/#wall-test) or select **Crash test → Wall test** in the garage. Try **Run at 140 mph**, then **Change test** to compare a 20° wheel catch and a 3° paint scrape at the same entry speed. Six presets cover head-on, wheel catch, front quarter, broadside, rear first and paint scrape. Adjust entry speed from 10 to 200 mph. Each run starts on the selected circuit with a fresh car and impact damage enabled. **Inspect car** lets you turn the wreck around and see which components failed.

All six runs feed the same barrier collision code used in races. Entry speed is the speed of the car. Impact speed is the component into the wall. A deep enough impact also loads the suspension along the barrier. A wheel can catch, tear away with the corner and tip the car into a roll. Composite body sections can split loose, exposing the frame, engine and cage. The thresholds are tuned for the game and have no crash reconstruction or safety application.

Severe crashes get a slow-motion camera in solo play. Multiplayer keeps running in real time. The race server controls the damage, bounce, roll and landing. Each browser draws the loose debris locally, so individual fragments can take different paths and do not hit other drivers.

## Crash test and repairs

Open **Crash test** from the garage. Try the default 40 mph front-left hit and choose **Test drive**. Once the lights go green, compare the two service options in the race menu. A fresh tire can rub through again if the suspension is bent. A full repair stops the rubbing but leaves the pickup points displaced. Test drives use the selected track for one solo lap and never set lap records.

The slider represents impact speed into the surface. Scraping a wall at a shallow angle transfers less energy than hitting it squarely. Moving the slider or changing the contact point replaces the latest test hit. **Hit again** adds another impact. **Reset damage** starts from an intact shell. **Last wreck** loads a copy of the most recent damaged race car from this tab.

The construction reference is [Chevrolet’s 1985 Corvette vehicle information kit](https://news.chevrolet.com/content/dam/company/no_search/heritage-archive-docs/vehicle-information-kits/chevrolet/1985-Chevrolet-Corvette.pdf). The game uses a simplified component model. Impact thresholds, component life, gauge readings and repair times are gameplay tuning and cannot predict real crash outcomes.

- Honeycomb bumper sections absorb light contact. A second blow to a used section reaches the structure sooner. Composite panels split or break away, hood mounts lift and the rear hatch can shatter.
- Each corner has separate tire, suspension, frame and brake damage. A bent steering rack pulls off center. A bent rear link changes thrust direction. A failed brake hose can take out that axle’s hydraulic circuit. A rear half-shaft failure can leave the engine revving without drive.
- Oil leaks continue after a top-up. High revs and throttle accelerate oil loss. A damaged radiator can overheat the V8. Watch oil pressure and temperature on the dash and ease off before the engine seizes.
- **Recover** repositions the car with all damage intact. **Tires + fluids** replaces tires and tops up fluids. **Full repair** also tackles links, springs, steering, half-shafts, brakes, hood mounts and leaks. A missing wheel requires a tow. Both options cost race time, and neither straightens the frame or restores bodywork, glass, bumper cores or internal engine wear.
- Structural failure, side intrusion, a fractured spring, two lost wheels, fire or engine failure can end the race. A wreck can bounce, spin, roll or come to rest on its roof. Retired drivers score zero Cup points. The multiplayer host can turn off impact damage for practice, as can solo drivers in Settings.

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
| Full repair or tow | F | RB |
| Tires and fluids | T | D-pad down |
| Crash test from garage | L | View |
| Multiplayer from garage | O | X |
| Track walk from garage | G | Left stick click |
| Get out / back to C4 | G | D-pad up |
| Ride bike / dismount | B | D-pad right |
| Corners during Track walk | N | D-pad left |
| E-bike while on foot | E | RB |
| Bail / get up | X | B |
| Run / sprint / boost | Space | A |
| Tuck on bike | Shift | X |
| Pause or race menu | Escape or P | Menu |

Hold brake after stopping to reverse. Shift near the red zone in manual. Stability control damps slides and leaves steering to the player.

On a phone, steer with your left thumb and use your right thumb for the pedals. Shift buttons appear only in manual. The Repair button appears below the camera controls when mechanical damage needs attention. Open the race menu for a damage diagram and both service estimates. In the garage, drag to inspect a livery and double-tap the car to restore its angle. On a controller use the D-pad for circuit and lap count, bumpers for liveries, Y for mode, and A to start.

In Crash test the D-pad changes location and speed. Y adds a hit, X clears the damage, Menu starts a test drive, A opens Wall test and B returns to the garage. In Wall test, use left and right to choose an angle, up and down to change the speed and A to run.

## Rendering and tests

See [C4 Cup performance](PERFORMANCE.md) and the [DFE 3D game performance guide](../../docs/3d-game-performance.md). The browser generates the models, paint, landscapes and engine sounds locally. Three.js and the Barlow Condensed and Inter font subsets include license files under `public/vendor`.
