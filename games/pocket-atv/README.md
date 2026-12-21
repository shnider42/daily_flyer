# Pocket ATV

A mobile-first Daily Flyer off-road game. Terrain, bikes, riders and sound are built locally in the browser. Requires a browser with WebGL 2 and import maps.

## Start

From this directory with Node 22 or newer run `npm ci`, `npm test`, then `npm start`. The server serves the game at `http://localhost:8080` by default. Use the PORT environment variable to override the port. The health endpoint is `/healthz` and the same process handles WebSocket traffic at `/ws`.

For Render use a single Node web service rooted at `games/pocket-atv`. Build with `npm ci && npm test` and start with `npm start`. A process restart clears all rooms. No account, database or API keys are needed.

## Riding

- Pick Red Mesa or Timberline and tap the adjacent mode selector. Free Ride has eight optional cyan aerial rings on each map. Freestyle scores stunts over two minutes. Circuit and Chaos use two laps of 34 gates. Solo racers face five simulated rivals.
- Choose Train Yard or open `/?map=train-yard` for 2.6 km × 2.6 km of open terrain. Free Ride and Chaos have no finish line or timer. Freestyle is a timed option. One locomotive pulls eight wagons around the map, with its position set by the room clock. There are no lap gates or collectible rings here.
- Tap the Train Yard minimap or pause for shortcuts. **Meet the train** moves your quad to a crossing. **Chase the train** gives you just over two seconds alongside a flatbed to get your thumbs ready. Start accelerating and pull back together, flick forward when the bar fills, then center. Square up with the roof and use the arrows for a transfer. A properly timed preload can clear an entire car. Approaches work anywhere along the loop.
- At **Coyote Keep**, take the center ramp, start loading after touchdown, and flick forward on the cyan end of the next ramp. Try the western arch for a much narrower landing.
- On **Red Mesa** and **Timberline** outside races, Pause offers a shortcut to Needle Gap or Sawtooth Trestle. Load at the orange markers, flick at the lime marker. A miss can feed a different line. You can also ride to these places directly.
- All shortcuts move only the requesting rider. Race gates stay in their original order. Crossing the world boundary or hitting a freight car can throw the quad and rider separately.
- In Chaos, Drop plants a mine. A rider is immune to their own mines.
- The note icon opens an original synthesized instrumental and links to external listening services. Audio from those services is never fetched by the game. Playback and track versions depend on the service, territory and device.

## Controller

Connect by Bluetooth or USB, focus the game and tap a button. Open **Settings → Controller** to check the live steering and pedal bars, swap sticks, reassign buttons and adjust both dead zones, steering sensitivity, curve, speed damping and vibration. Tuning is local to Pocket ATV. Xbox, PlayStation and custom layouts have separate saved bindings. Reassigning an occupied button swaps the actions. Select a pedal and squeeze a trigger to teach it a spare full-range axis on a nonstandard pad.

### Classic

This is the default on all devices. Charge by pulling down for about 0.4 seconds as you climb. Flick up near takeoff and let go to level out. Shallow pulls and early flicks cost height. Tap left or right in flight for a cross-up or keep holding to rotate. Hold a stunt button with a direction to do one of 16 moves. Hold each for a beat and release before touchdown. Each distinct move counts once per jump. Open **How to ride** for the full direction chart.

| Action | Xbox | PlayStation | Keyboard |
| --- | --- | --- | --- |
| Steer, lean and preload | Left stick or D-pad | Left stick or D-pad | Arrows |
| Gas / brake | A / X | Cross / Square | W / S |
| Reverse | A + X | Cross + Square | W + S |
| Stunt banks 1 / 2 | Y / B | Triangle / Circle | Z / X |
| Clutch | LB | L1 | Shift |
| Reset | LB + RB | L1 + R1 | R |
| Look | Right stick | Right stick | I J K L |
| Zoom / dolly | RB / LB + right stick vertically | R1 / L1 + right stick vertically | U / Shift + I or K |
| Look back / air camera | LT / RT | L2 / R2 | V / F |
| Cycle camera | View | Select or Share | C |
| Nitro / drop mine | LS / RS clicks | L3 / R3 | Space / M |
| Pause | Menu | Start or Options | Escape |

On touch, drag the left stick and slide a thumb from Gas to a stunt. Hold both pedals or slide from Brake to Gas for reverse. Drag the open view for the camera, hold still in flight for the air camera or use the right edge to zoom. Hold Clutch while dragging for distance.

### Pocket Racing

Choose **Settings → Controls → Pocket Racing** for the previous preset. Saved layouts are separate. On touch, both pedals drift. Hold Pop and release on takeoff. In the air, hold Trick for no hands, add lateral input for a nac or pull back for a Superman. Use WASD, Q/E for lean, Space for Pop and Trick, left Shift for nitro, M to drop, C for camera, R for reset and Escape for the menu.

| Xbox | PlayStation | Ride |
| --- | --- | --- |
| Left stick | Left stick | Steer and lean, including in jumps |
| Right stick | Right stick | Look around, pull down for rear view, push up to raise the camera |
| RT / LT | R2 / L2 | Analog gas and brake. Hold brake at rest for about half a second to reverse |
| LB / RB | L1 / R1 | Drift / change camera |
| A | Cross | Hold to preload, release to pop, hold again in the air for a trick |
| X | Square | Nitro |
| Y | Triangle | Hold for 0.65 seconds to reset |
| Right stick click | R3 | Drop a mine in Chaos |
| View | Share | Open Train Yard map |
| D-pad down | D-pad down | Music |
| Menu | Options | Pause or resume |

In menus use the D-pad to move or adjust a slider, A / Cross to select and B / Circle to go back. Select a name or room code for a controller keyboard. X / Square deletes and Menu / Options confirms. Menu controls stay fixed when remapping.

In Pocket Racing the brake trigger wins over simultaneous throttle. Use the drift button to slide. Automatic throttle only applies to touch and keyboard. The touch overlay returns on touch input or disconnect. An active controller disconnect pauses solo rides and releases controls online. Return the sticks and triggers to neutral after switching away. Browser and device support determine whether vibration and proportional triggers are available. If the browser blocks game audio, tap once or press a keyboard key.

## Rooms

Create a room under Multiplayer, then share its invitation link or five-character code with up to five friends. Start the ride as host. The online menu does not pause other players. Regroup everyone to change the terrain or mode without changing the code. The room can promote another rider when the host leaves. An interrupted connection can resume its seat for 90 seconds while the tab remains open.

The local physics simulation steps at 60 Hz. The server coordinates time, progress through ordered gates, finish order, mines and room membership. Movement and stunt points originate on each device. This model is for casual play with friends. Competitive score verification and permanent global records are outside this release. Personal bests, name and preferences are stored locally.

## Graphics

See the [DFE 3D performance guide](../../docs/3d-game-performance.md). Auto adapts the WebGL buffer independently of the CSS layout and input coordinates. Economy and High fix the pixel budget. Settings shows the graphics backend, internal size and recent sample timing during play. For iPhone checks test simultaneous steering, throttle, app switching, device rotation, music playback and a full room on real hardware.

See the [controller and graphics test notes](PERFORMANCE.md) for the software rendering checks.
