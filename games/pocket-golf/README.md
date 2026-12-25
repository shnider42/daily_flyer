# Pocket Golf · DFE Sports

An original browser golf game in Three.js. Play 1, 3, 6, 9 or 18 holes from any tee in the [course book](COURSES.md). Choose a 12-hole signature tour or play all 72 championship holes against a simulated field. In ordinary stroke play, add up to three more golfers and pass the device after each person finishes a hole. The practice range measures carry, total distance, ball speed, apex and spin. A range visit preserves the saved round.

## Controls

| Action | Touch or mouse | Keyboard | Standard controller |
| --- | --- | --- | --- |
| Aim | Drag the course or press the two arrows | Left and right | Left stick X |
| Mark distance or set power | Move the slider | Up and down | Left stick Y |
| Club | Tap the club | Q / E or B | LB / RB |
| Shot shape | Tap Shape | X | X |
| Camera | Tap the camera | C | Y |
| Stick swing | — | — | Pull the right stick down, then push up |
| Button swing | Swing, lock power, strike at center | Space | A |
| Map | Tap to enlarge and tap again to set aim and the distance mark | M | D-pad to map, A |
| Menu | Tap a control | Arrows, Enter | D-pad, A |
| Pause or back | Pause or close | Esc | Start or B |

## Playing a shot

The caddie suggests a club and starts on a line toward the fairway or middle of the green. Tap the angle between the arrows to face the flag. Club carry assumes level ground in still air. Allow for elevation, wind and bounce. Hold LT while using the left stick for fine control.

**Right stick** works alongside the button swing on standard dual-stick gamepads. Press a controller button to connect, center the stick, then pull down to set power. Hold at the top to check the carry or putting pace. Push up through center and past the green line to strike. Move straight for square contact. Straying sideways can cost distance or bend the ball. Stick misses follow screen direction in either stance. The shot card shows the backswing in gold and the forward path in lime.

Let the stick rest at center or press B to cancel. Hold RT on a full backswing for up to 106% power with a smaller margin for error. Putts stop at 100%. Open **Preferences → Controller** to test the stick, adjust the resting dead zone or path tolerance, or turn off stick swings.

**Three-click** is the default button swing. Use the slider to put your own mark on the power meter. Start the swing, lock power on the way up, then strike as the returning needle crosses the center. The last 6% of the power bar offers extra distance with less margin for error. An unused swing resets without a penalty. Cancel with ×, Esc or B.

On a timed swing, an early right-handed strike pulls left. A late strike pushes right. Left-handed swings reverse both directions. The game measures the time of each press. Larger misses curve more and lose carry. Check the result card for the mistiming, direction and yards traveled after the first bounce.

Choose **2-click** to fix power with the slider and time contact. **One tap** gives centered contact at your chosen power. Under Shot guide, **Aim line** gives direction and stock distance. **Preview** shows the simulation for a centered strike at the marked power. The cup behaves the same with all guides.

On the range, open **Target** to switch between a fairway lane and target greens. Try a driver in calm conditions, keep the club and power the same, then compare soft, normal and firm turf in the launch monitor.

## Cameras and sound

The Wide shot view opens up behind a drive and holds the landing area in frame. Use the camera button during flight, C on the keyboard or Y on a controller to cycle through Wide, Chase and Greenside. The choice carries over to replays. The ball is a rotating, shaded sphere with dimples visible up close and a shadow that fades as the ball climbs. The visibility aid scales with the short edge of the screen, so a phone can rotate without making a distant ball change size. As the ball descends, the minimum size eases down and the shadow meets the ball on the rendered turf. **Preferences → Ball tracker** starts off. Choose Trail or Trail + dot for extra help in flight.

**Graphics** defaults to Auto for new players. Auto adjusts the 3D drawing buffer to the frame times on your device. Battery and High keep fixed limits. Existing choices, the HUD and the swing timing are preserved. See [3D game performance](../../docs/3d-game-performance.md) for the release checks.

In Preferences, open Sound to test and balance clubs and ball, gallery reactions and occasional bird calls. The Ball roll slider starts at 15% of the previous mix. Move it to zero to silence rolling while keeping the strike and bounce. Birds start muted. Levels and mute persist on this device. Club family, lie and power affect impact. Bounces, rolling, tree contact, splashes and cup drops follow the simulated shot.

## Play model

- Choose from 32 fictional pros with individual power, accuracy, spin, putting, stance and tempo. A left-handed stance reverses the swing and shot curvature.
- A 14-club bag supports full swings, low punches, chips, pitches, flops and putts. Shot types depend on the selected club.
- A fixed-step model integrates aerodynamic drag, spin-dependent lift, sideways acceleration, wind, terrain contacts, tree collisions, turf friction, green breaks and cup-entry speed. This is a game model. Carry targets assume still air and level ground.
- The putter's pace is the distance a putt would roll on a normal, level green. Choose a putter range in Shape, then read the slope, turf and fringe. Dots move downhill. The slope arrow shows the downhill side across the line to the cup. A fast putt can skip over the cup. Live playback speeds up the roll on a green. Replay shows simulation time.
- Ball speed is in mph. Water incurs a penalty and a drop behind the crossing, out of bounds costs a stroke and distance, and the pause menu offers stroke-and-distance relief. A hole ends at par plus five. Course buildings, galleries and bridges are decorative.
- Saved rounds and solo records live in browser storage. Opponents in the two circuit modes have seeded per-hole scores. Local play uses a shared device.

## Build and test

Use Node 22 or newer in this directory.

```sh
npm ci
npm test
npm run build
python -m http.server 8119 --directory dist
```

The Render static site uses this folder as its root, runs `npm ci && npm test && npm run build` and serves `dist`. All runtime assets ship with the site. The browser needs WebGL 2. Three.js and Nunito license notices are included in the built assets. The sound effects were generated for this game. No reference video is bundled.

The tests exercise every course and putt surface, the two swing directions, launch and roll characteristics, water drops, tree contact, the cup, scoring, player rotation and the shot planner. Controller tests cover drift and cancellation, power and path, frame sampling, trigger boost and putting. The all-hole test uses a test player who selects power and aim for each stroke on all three turf settings in calm weather without tree collisions.
