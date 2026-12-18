# Circuit events

Choose **Race format** on the starting screen or set the event in a multiplayer lobby. The host sets one format for the field. Every event uses ordinary lap crossings, finishing positions and the selected circuit. Time trials and flying laps keep their own rules.

## Endurance

Run three, five or ten laps. At full throttle a tank lasts approximately 2.25, 3.2 or 3.75 laps respectively. Horse teams carry feed. Lifting saves supplies and reduces stress. Boost and body damage strain the drivetrain. At 80% stress the machine starts losing power. An empty tank leaves enough reserve to get back to pit lane.

Use **Pit** or **B** to order a stop before the last lap, including on a bike, pod or chariot. Every stop tops up supplies and clears the extra stress. Time in the box depends on how much work the crew has to do. The pit sheet includes refueling and service in the time estimate. Repairs remain optional and ordinary permanent faults persist. Leave space at entry so traffic can yield.

The leader's progress sets conditions for everyone. Rain builds over the first third of the race and dries up before the final third. It reduces grip, traction and braking. Soft tires give the best wet grip but wear out fastest. The light fades through dusk, then brightens again before the finish.

AI drivers plan for their next chance to stop, including fuel, boost reserve, wear and damage. A cautious driver leaves more in reserve. The crew skips a stop when its driver can safely stay out. In Total Chaos, supplies and wear stay with the vehicle if it changes hands.

## Junkyard Grand Prix

Everybody starts with the same total amount of damage. The nose, tail and affected corner vary. In a single lap, crossing the green repair stripe one third into the course fixes the worst end once. It works for AI and human drivers. Reversing over the marker cannot replenish the patch or revive a wreck.

In longer races, select repairs in the pit plan. Cautious AI drivers repair smaller bends sooner, while more aggressive drivers can wait for tires. Competitive rooms exclude randomized starts.

## The Great Escape

Finish one lap in Total Chaos. A patrol starts at green. Every sixth of the course raises the minimum wanted level, up to six stars. Crimes can raise it sooner. You can shake extra stars, but reversing, swapping vehicles or hiding cannot undo the sectors already reached.

Interceptors, gunfire, air support, tanks and roadblocks enter as the chase escalates. Cars take turns attempting short rams and leave space for slow drivers to get moving again. A roadblock requires a moving target with enough road left before the flag. Each target gets at least 13 seconds before another deployment. The AI pack shares at most three units and dispatch prioritizes the leading AI racer. Each player has an independent pursuit.

## Verification

Run `node --test test/events.cjs server/events.test.cjs` from the game directory. Tests include a full three-lap pod race, all six circuit series, a crowded Escape grid, controlled changes in weather and damage, and localhost WebSocket races with two and four players. The room checks compare compact client updates for fuel, pit commands, police and starting damage.

In headless Chromium 141, the event picker, HUD and Endurance pit request were exercised at 390×844, 926×428 and 1280×720. Layout checks included 320×568, 428×926, 568×320 and 2560×1440 with the room code and standings shown. The browser checks used emulated viewports and locally staged race progress for the rain, night and repair stripe.

A separate local Node 24.24.0 run measured 2,700 simulation steps per format on Indianapolis with four scripted players and AI. The Escape grid had 22 racers, with players staged in the final sector to exercise simultaneous pursuit. Endurance used 33 stock cars and Junkyard used a 22-vehicle Chaos grid. The measurements cover simulation only, excluding rendering and network transport.

| Format | Median step (ms) | 95th percentile (ms) | Slowest step (ms) |
| --- | ---: | ---: | ---: |
| Escape | 0.741 | 6.960 | 65.899 |
| Endurance | 0.646 | 4.576 | 45.949 |
| Junkyard | 0.399 | 4.946 | 51.820 |

All three 95th percentiles were below the 11.1 ms simulation interval. Occasional stalls exceeded a frame. Host load and traffic varied. This sample preceded a cleanup that retires pursuits when the driver stays in a wreck.
