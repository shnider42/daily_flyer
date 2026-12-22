# Riftburn

A standalone DailyFlyer arcade flight game. Serve the dist directory as static files. There is no server, tracking, login integration, package installation, or runtime asset CDN. Browser storage holds preferences, cleared missions, and high scores. Three.js r160, Barlow Condensed Bold, and DM Mono are bundled under vendor with licenses.

## Flying

Launch with a click or Enter. The ship hovers when you release the throttle. Gold indicates the next objective. Green indicates a repair station or a locked target. Clear each mission to save your score, then choose Encore to fight escalating waves without changing the soundtrack.

Use WASD for thrust and strafing, mouse or arrow keys to aim, R/C for lift, Space to fire, E for a missile, Q to roll, Shift for boost, Z to level, F for automatic fire, V for camera, M to mute, and Esc to pause. Click the sky for captured mouse flight. The game also accepts a standard gamepad and multitouch. Append ?touch to the page URL to keep touch controls visible on hybrid devices.

Hold Nav on touch, G on the keyboard or the left stick click on a gamepad to approach the current marker. Aim and movement return to manual control when you release it. Fire or launch missiles manually while using navigation. Use Rise and Dive on touch, R and C on keyboard or the shoulder buttons on a controller to change altitude without pitching.

- **Midnight Meridian** starts in a moonlit canyon. Destroy the three uplinks to open the vault. Follow the blue lights down, fly close enough to disable the core field, then break the core and climb to intercept the carrier.
- **Glass Narrows** sends you through six gates around an ice shelf and a covered passage.
- **Cinder Vault** starts below the lava basin. Destroy its buried core, break out through a shaft and attack both coolant plants to summon the command ship.

The atmosphere opens into an orbital combat area above each map. The sky and planetary horizon change continuously with height. The upper and lower combat zones share one flight simulation. The planet is a backdrop, with flight bounded to the mission area.

## Verification

With Node 22.7 or newer, run the following from this folder.

```
node tests/sorties.mjs
node tests/hud.mjs
node tests/audio.mjs
```

The simulation test pilots through all three missions and checks Encore, evasion, boost and defeat. The audio test uses a mock audio clock to check Web Audio transitions.

## Score

First Strike opens Midnight Meridian. Choose Soundtrack to hear the new track, then check the box to keep any selection for all missions. Previewing other songs leaves the pinned choice in place until you select another one. The pause menu also lets you switch during a sortie.

To loop a personal MP3, M4A or WAV up to 32 MiB, open Soundtrack and choose Play a local song. Success selects it for all missions. Audio stays in browser memory for this page session. Reloading clears the local song. The flight computer has its own volume control in Options. A voice cue briefly lowers the music, and the HUD displays instructions even if voice playback is off. To regenerate the radio clips from the game directory, run `python3 score/radio.py` with NumPy, SciPy and an FFmpeg build that includes flite and libmp3lame.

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

