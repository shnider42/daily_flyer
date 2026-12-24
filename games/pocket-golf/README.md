# Pocket Golf · DFE Sports

An original browser golf game in Three.js. Play 1, 3, 6, 9 or 18 holes from any tee in the [course book](COURSES.md). Choose a 12-hole signature tour or play all 72 championship holes against a simulated field. In ordinary stroke play, add up to three more golfers and pass the device after each person finishes a hole. The practice range measures carry, total distance, ball speed, apex and spin. A range visit preserves the saved round.

## Controls

| Action | Touch or mouse | Keyboard | Standard controller |
| --- | --- | --- | --- |
| Aim | Drag the course or press the two arrows | Left and right | Left stick X |
| Power | Slide the power control | Up and down | Left stick Y |
| Club | Tap the club | Q / E or B | LB / RB |
| Shot shape | Tap Shape | X | X |
| Camera | Tap the camera | C | Y |
| Play a shot | Swing, then Strike in the center | Space | A |
| Map | Tap to enlarge and tap again to set aim and power | M | D-pad to map, A |
| Menu | Tap a control | Arrows, Enter | D-pad, A |
| Pause or back | Pause or close | Esc | Start or B |

The default swing uses the power slider and a timed strike. The optional three-click swing starts the meter, locks power, then times impact. One tap sends the planned shot with clean contact. The shot guide shows projected ball travel on the map, in the landing and overhead views, and on the putting surface. Dots move downhill. The pin button between the aiming arrows points directly at the cup.

## Cameras and sound

The Wide shot view opens up behind a drive and holds the landing area in frame. Use the camera button during flight, C on the keyboard or Y on a controller to cycle through Wide, Chase and Greenside. The choice carries over to replays. A fine white marker and a tapered tracer help track a distant ball. At address the driver rests behind a ball on a tee.

In Preferences, open Sound to test and balance clubs and ball, gallery reactions and course ambience. Levels and mute persist on this device. Club family, lie and power affect impact. Bounces, rolling, tree contact, splashes and cup drops follow the simulated shot.

## Play model

- Choose from 32 fictional pros with individual power, accuracy, spin, putting, stance and tempo. A left-handed stance reverses the swing and shot curvature.
- A 14-club bag supports full swings, low punches, chips, pitches, flops and putts. Shot types depend on the selected club.
- A fixed-step model integrates aerodynamic drag, spin-dependent lift, sideways acceleration, wind, terrain contacts, tree collisions, turf friction, green breaks and cup-entry speed. This is a game model. Carry targets assume still air and level ground.
- The putter's pace is the distance a putt would roll on a normal, level green. The initial suggestion accounts for changes of elevation, turf firmness and fringe. Break still affects the line. Live playback speeds up the roll on a green. Replay shows simulation time.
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

The tests exercise every course and putt surface, the two swing directions, launch and roll characteristics, water drops, tree contact, the cup, scoring, player rotation and the shot planner. The all-hole planner test uses calm weather and the terrain model without decorative scene generation or tree collisions.
