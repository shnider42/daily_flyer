# ThrowScope · DFE Tools

A browser-only experiment for reviewing visible throwing motions on practice film. This independent prototype has no team affiliation. It is a review aid. It cannot verify ball release, identify a person by name, measure velocity, distinguish ball types, estimate joint load or assess injury risk.

## Run

Use Python 3.10+ to fetch the pinned browser dependencies and Node 20+ for tests. From this directory run

```sh
python3 build.py
node --test test/*.test.mjs
python3 -m http.server 8080 --directory site --bind 127.0.0.1
```

Open http://127.0.0.1:8080 in current desktop Chrome with WebGL enabled. Use HTTP even for local development to support ES modules. On Render use a static site from branch `feat/throwscope`, root `apps/throwscope`, build command `python3 build.py`, publish directory `site`. No secrets, account, database, analytics or server-side video processing are used. Build downloads are checked against SHA-256 digests. See [third-party notices](site/NOTICE.txt).

## Use

1. Choose a sample or open a local video. H.264 MP4 and WebM are good starting points. Keep the tab in the foreground. A scan can take longer than playback, especially with long intervals between encoded keyframes.
2. Choose **One player** for a single drill or **Group** for up to four visible subjects. Try **Wide field** for small players. It scans four overlapping quadrants independently and can miss players at the crop seams.
3. Play a timestamp or timeline mark to inspect the surrounding motion. Change IDs, confirm, remove, restore or add a missing throw at the playhead. Space toggles playback, left and right step 100 ms and A opens the add dialog when the video area has focus.
4. Export retained calls as CSV including their review state. JSON also includes the original calls, removed rows, labels, and benchmark results. Files stay on the device. There is no review persistence across reloads. Export before leaving.

## How it works

The browser downloads the model and WASM from this site on demand. File inputs become temporary local blob URLs. The page explicitly restricts network connections to its own origin. A separate decode check catches damaged files before replacing an active review.

At 10 Hz the sampler seeks to a video timestamp, resizes the frame to a maximum long edge of 960 pixels and runs MediaPipe Pose Landmarker Lite. For each pose it retains 13 joints in units of image height. The tracker scores combinations of one-to-one assignments by projected position and torso size. It drops tracks shorter than six observations. An absence over 1.6 seconds produces a new ID. Tracking is geometric. Check assignments during crossings, cuts, zooms and returns from outside the frame.

A rule-based detector scores wrist travel relative to the shoulders, arm spread, stride, torso motion and landmark visibility. A secondary lower-confidence rule looks for a large stride with rapid trunk tilt when the arm is obscured. It suppresses nearby peaks for the same ID within 0.95 seconds. Scores out of 100 rank evidence and do not have statistical calibration. Soft tosses, sidearm throws, small subjects, overlapping bodies, dry reps, catching and ordinary gestures are known challenges. No ball tracker is present.

## Validate separately

For a first pass, mark releases by hand on a fresh local file before scanning. Those labels are retained automatically when the first scan finishes. Alternatively load an independent CSV. Use consistent IDs for the people on screen. Dates, names and player numbers are unnecessary.

```csv
time,player
3.23,P1
00:05.40,P2
```

The scorer matches once per event, same player within ±0.5 seconds. It reports precision and recall for the untouched original calls. It flags remaining pairs that overlap in time as possible ID errors, counting each as both an extra and a miss. Edit decisions never change that score. Aggregate counts alone can hide identity errors.

The three examples contain hand-labeled releases and cached landmark observations from real browser scans. Their original detector inputs are in `site/examples/*.json`, separate from labels in `site/app.mjs`. The calls are recomputed when opened. Rescan reruns the model. Decoders and browsers may produce different frames and detections. These examples were used to tune the detector. Scores on them are development checks only.

| Example | Hand-marked seconds | Source and edits |
| --- | --- | --- |
| Infield throw | 3.23 | [Matthew Dipasupil Summer 2014 Baseball Video](https://commons.wikimedia.org/wiki/File:Matthew_Dipasupil_Summer_2014_Baseball_Video.webm), Keen Eye Sports, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Muted and transcoded a short excerpt around 4:40. |
| Bullpen warmup | 19.86, 34.90, 51.46 | [大隣憲司投手、登板直前の投球練習](https://commons.wikimedia.org/wiki/File:大隣憲司投手、登板直前の投球練習.webm), Cタケちゃんねる, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). First minute, muted and resized to 768×432. |
| Four views | 1.46 P3, 3.64 P1, 4.39 P4, 5.46 P2 | D. Benjamin Miller, [CC0](https://creativecommons.org/publicdomain/zero/1.0/), [Peterson](https://commons.wikimedia.org/wiki/File:Tim_Peterson%27s_delivery.webm), [Brault](https://commons.wikimedia.org/wiki/File:Steven_Brault%27s_delivery.webm) and [Gant](https://commons.wikimedia.org/wiki/File:Gant_Windup.webm). Muted, cropped, resized, retimed start points and tiled into four independent windows. The final view is a delayed mirror of Peterson. |

The 10-minute automated test uses generated pose observations. It exercises the tracker and does not establish end-to-end processing time or real-world accuracy.

## First field trial

Get the consent of four adults already planning to play catch. Use a phone on a tripod in landscape orientation, 1080p at 30 or 60 fps. Position the camera broadside around the midpoint. Offset the pairs so they do not block each other. Make a 30-second framing check. Use a different shirt for each player, keep hands and feet visible and avoid moving the camera.

Record a continuous ten-minute session including pauses, dry throws, missed catches, crossings and a partner change. Label every actual throw by player and time. Reserve another session on a different day for a blind evaluation. Report player-specific errors, wrong-ID matches, detection time and review time. The proposed goal of 95% precision and recall has yet to be tested on this material. Keep private film and data out of Git.
