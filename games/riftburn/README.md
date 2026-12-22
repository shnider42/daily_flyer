# Riftburn

A standalone DailyFlyer arcade flight game. Serve the dist directory as static files. There is no server, tracking, login integration, package installation, or runtime asset CDN. Browser storage holds preferences, cleared missions, and high scores. Three.js r160, Barlow Condensed Bold, and DM Mono are bundled under vendor with licenses.

## Flying

Launch with a click or Enter. The ship hovers when you release the throttle. Gold indicates the next objective. Green indicates a repair station or a locked target. Clear each mission to save your score, then choose Encore to fight escalating waves without changing the soundtrack.

Use WASD for thrust and strafing, mouse or arrow keys to aim, R/C for lift, Space to fire, E for a missile, Q to roll, Shift for boost, Z to level, F for automatic fire, V for camera, M to mute, and Esc to pause. Click the sky for captured mouse flight. The game also accepts a standard gamepad and multitouch. Append ?touch to the page URL to keep touch controls visible on hybrid devices.

## Verification

With Node 22.7 or newer, run the following from this folder.

```
node tests/sorties.mjs
node tests/hud.mjs
node tests/audio.mjs
```

The simulation test pilots through all three missions and checks Encore, evasion, boost and defeat. The audio test uses a mock audio clock to check Web Audio transitions.

## Score

First Strike opens Dust Meridian. Choose Soundtrack to hear the new track, then check the box to keep any selection for all missions. Previewing other songs leaves the pinned choice in place until you select another one. The pause menu also lets you switch during a sortie.

The included stereo MP3s are ready to play. The optional score sources synthesize guitars, drums, bass, and pads. Rebuilding requires a C++ compiler, Python with NumPy and SciPy, and FFmpeg with libmp3lame. Rendering replaces the original game mixes. The album script also creates a chaptered mix with a separate ending.

```
cd score
g++ -O3 -std=c++17 -fPIC -shared strings.cpp -o strings.so
python3 render.py 0 1 2 3
python3 riff.py
python3 soundtrack.py
```

## Graphics

See [DFE 3D game performance](../../docs/3d-game-performance.md). In Options, Auto uses a scene budget of 1.19 million desktop pixels or 640,000 touch pixels, with dynamic scaling. Low caps the scene at 350,000 pixels. High allows 3,686,400 desktop or 1,600,000 touch pixels. The separate HUD remains at display scale up to 3.2 million pixels. Quality never scales the camera, steering, or simulation. WebGL is required.

