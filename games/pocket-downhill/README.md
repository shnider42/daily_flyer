# Pocket Downhill

A mobile-first, single-player DFE longboarding game. Nine original descents range from gentle Swiss lakeside sweeps to steep drops and tight hairpins. Swipe across the opening scene or tap a course name to choose a route. Tap the stance and ride-style controls before dropping in.

## Extreme descents

Tap the course name and choose **Extreme**. All three mountain roads are fictional and available immediately. Open a specific mountain directly with `?course=everest`, `?course=vesuvius` or `?course=olympus`. Visiting a shared link leaves the saved course unchanged until you choose a different hill.

| Course | Length | Peak grade | Challenge |
| --- | ---: | ---: | --- |
| Mount Everest | 2.45 km | 78% | Three long glacial drops leading into switchbacks |
| Mount Vesuvius | 2.35 km | 68% | Short volcanic shelves and tightly linked hairpins |
| Mount Olympus | 3.10 km | 86% | Four plunges through the clouds of mythic Greece and a final double reversal |

Start braking or holding a long slide at the paired orange poles. With hints enabled, the HUD shows a target speed for entering the next bend. Let go early enough for the wheels to grip. Each mountain gets its own clean run mark for a finish without a fall in any mode.

## The Plunge

The opening run drops away at a 50% grade. Tuck for the first straight and watch for orange poles on both sides of the road. Brake or slide there, aim for about 31 mph, then release and carve left. The rest of the route links switchbacks down to the fjord.

After your first fall on The Plunge, the clock pauses after the tumble. Continue to Brienz to practice on the easy hill, retry the drop, or get up and ride out the rest of the course. Use the D-pad and A or the arrow keys and Enter to choose. On later attempts the usual recovery setting applies. Every course is always available. Finish The Plunge without a fall in any mode for a clean run mark on the course list.

The game starts on The Plunge once for new and returning players and remembers subsequent course selections. Personal bests and board preferences carry over from the original five maps.

## Riding

| Action | Touch | Keyboard | Standard controller |
| --- | --- | --- | --- |
| Carve | Drag with the steering thumb | A/D, left/right | Left stick or D-pad |
| Kick at any speed | Tap or hold Push | E | X |
| Tuck with low-speed kick-off | Hold Tuck | W, up | RT |
| Footbrake | Brake | S, down | LT |
| Slide | Tap or hold Slide while steering | Space or left Shift | A |
| Get up | Get up | R | A |
| Camera | Pause, Setup, View | C | Y |
| Pause | Pause icon | Esc or P | Menu |

Tap Push for a complete stride, or hold it for repeated kicks. Slide your thumb between Push and Tuck to switch without lifting. A kick interrupts a tuck, then the rider tucks again if you keep holding Tuck. Each kick adds less at higher speeds. Tucking is more effective on a fast straight. Footbraking and slides take priority over pushing.

Gravity keeps the board rolling. Above 11 mph, steer and tap Slide to carry momentum through a bend. The gold ring on the touch button fills over the first 0.72 seconds. Hold longer to turn the board farther sideways and shed speed progressively, reaching full braking force at 1.55 seconds. Release to regain grip. A quick change of edges keeps the slide going. Use Brake for immediate, steady deceleration.

The grip bar shows how much cornering force the wheels are delivering. Taking a bend too fast can send you wide. Release Tuck and slow down to recover. Striking the rail still throws you off the board. Regular is left foot forward and goofy is right foot forward. Switching stance mirrors the rider, including the sliding hand and heel/toe direction.

Time Trial compares three quarter-course splits with your previous best. Slide Jam counts distance spent sliding on pavement, with a target per course. Free Ride hides the timer. A fall separates the rider from the board and the clock keeps running. Get up manually or enable auto recovery. MPH, miles and feet are the defaults. Switch to metric in Setup under View. Settings and records are stored in the current browser. There is no account or remote leaderboard.

## Running locally

From this directory with Node 22 or newer, run the following commands.

```sh
npm ci --ignore-scripts
npm run build
npm test
python3 -m http.server 8080 --directory site
```

The build copies the pinned Three.js runtime, Barlow typefaces and licenses into the static site. All other graphics are procedural and all sounds are synthesized locally. The build needs no API keys. Publish only the site directory. Use the same build and test sequence on Render.

## Implementation

- The simulation in physics.js uses a fixed 120 Hz step in metres and seconds. The route survey supplies curvature, grade and banking to both renderers. Wheel compounds affect rolling resistance, corner grip, slide entry, scrub and regrip.
- The 3D renderer streams 96 m road sections, batches scenery, adjusts drawing resolution separately from CSS layout and poses a single skinned mesh. The ragdoll uses constrained particles with independent deck motion and a contact plane at impact. A rapid bank change can cause brief clipping.
- Auto uses WebGL 2 on supported GPUs. The lightweight renderer uses Canvas 2D with the same physics, poses and ragdoll on devices without WebGL 2 or with a recognized software GPU. With both settings on Auto, several seconds of sustained severe slowdown also switch to lightweight rendering for the session. Force either renderer in Setup under View. The query parameter ?canvas=1 forces lightweight rendering for testing.
- See [performance notes](PERFORMANCE.md) and the [DFE 3D performance guide](../../docs/3d-game-performance.md).
