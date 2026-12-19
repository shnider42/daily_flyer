# Pocket ATV

A mobile-first Daily Flyer off-road game. Terrain, bikes, riders and sound are built locally in the browser. Requires a browser with WebGL 2 and import maps.

## Start

From this directory with Node 22 or newer run `npm ci`, `npm test`, then `npm start`. The server serves the game at `http://localhost:8080` by default. Use the PORT environment variable to override the port. The health endpoint is `/healthz` and the same process handles WebSocket traffic at `/ws`.

For Render use a single Node web service rooted at `games/pocket-atv`. Build with `npm ci && npm test` and start with `npm start`. A process restart clears all rooms. No account, database or API keys are needed.

## Riding

- Pick Red Mesa or Timberline and tap the adjacent mode selector. Free Ride has eight optional cyan aerial rings on each map. Freestyle scores stunts over two minutes. Circuit and Chaos use two laps of 34 gates. Solo racers face five simulated rivals.
- Choose Train Yard or open `/?map=train-yard` for 2.6 km × 2.6 km of open terrain. Free Ride and Chaos have no finish line or timer. Freestyle is a timed option. One locomotive pulls eight wagons around the map, with its position set by the room clock. There are no lap gates or collectible rings here.
- Tap the Train Yard minimap to view landmarks, jump directions and the moving train. **Meet the train** moves only your ATV to an upcoming pass. The two ramps by the starting point can clear a moving car. To board a flatbed, match the train at about 51 mph, point slightly toward the wagon and pop from alongside it.
- Steer with the left stick. Hold Gas to accelerate and Brake to stop or reverse. Use both pedals to drift. Automatic throttle is available in Settings.
- Hold Pop on the ground and release at a lip. Hold Trick midair for no hands, add lateral input for a nac or pull back for a Superman. Release both before landing. Lean vertically without Trick to flip. Nitro recharges on clean landings.
- In Chaos, Drop plants a mine. A rider is immune to their own mines. Pass the outer boundary on any map and the rider and ATV are thrown back on separate trajectories. They remount after both have landed. A train strike can also eject you.
- Basic keyboard inputs are WASD, Q/E for lean, Space for Pop and Trick, left Shift for nitro, M to drop, C for camera, R for reset and Escape for the menu.
- The note icon opens an original synthesized instrumental and links to external listening services. Audio from those services is never fetched by the game. Playback and track versions depend on the service, territory and device.

## Rooms

Create a room under Multiplayer, then share its invitation link or five-character code with up to five friends. Start the ride as host. The online menu does not pause other players. Regroup everyone to change the terrain or mode without changing the code. The room can promote another rider when the host leaves. An interrupted connection can resume its seat for 90 seconds while the tab remains open.

The local physics simulation steps at 60 Hz. The server coordinates time, progress through ordered gates, finish order, mines and room membership. Movement and stunt points originate on each device. This model is for casual play with friends. Competitive score verification and permanent global records are outside this release. Personal bests, name and preferences are stored locally.

## Graphics

See the [DFE 3D performance guide](../../docs/3d-game-performance.md). Auto adapts the WebGL buffer independently of the CSS layout and input coordinates. Economy and High fix the pixel budget. Settings shows the graphics backend, internal size and recent sample timing during play. For iPhone checks test simultaneous steering, throttle, app switching, device rotation, music playback and a full room on real hardware.
