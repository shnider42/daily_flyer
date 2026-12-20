# Pine Ridge rally performance

On the 20 December 2026 test build, average frame rates fell below the 60 FPS desktop target. Both phone layouts ran above the initial 30 FPS compatibility target in emulation. All four runs had visible stalls.

## Foreground frame pacing

| CSS viewport | DPR | Auto scene buffer range, px | Frames | FPS | p50, ms | p95, ms | Three longest intervals, ms |
|---|---:|---|---:|---:|---:|---:|---|
| 2560×1440 | 1 | 1528×859 – 1764×992 | 1411 | 47.0 | 16.7 | 33.4 | 200.0, 133.3, 116.8 |
| 1280×720 | 1 | 1280×720 | 1580 | 52.6 | 16.7 | 33.3 | 166.7, 133.4, 133.3 |
| 390×844 | 3 | 584×1264 – 899×1946 | 1454 | 48.4 | 16.7 | 33.5 | 199.9, 133.4, 133.3 |
| 844×390 | 3 | 1344×621 – 1946×899 | 1290 | 43.0 | 16.7 | 49.9 | 266.7, 199.9, 183.4 |

## Where time went

| CSS viewport | Simulation p95, ms | World draw p50, ms | World draw p95, ms | World draw p99, ms | Slowest world draw, ms |
|---|---:|---:|---:|---:|---:|
| 2560×1440 | 0.2 | 7.9 | 13.7 | 72.9 | 181.7 |
| 1280×720 | 0.2 | 5.5 | 11.8 | 76.1 | 165.3 |
| 390×844 | 0.2 | 5.4 | 13.9 | 78.2 | 149.7 |
| 844×390 | 0.2 | 7.6 | 16.9 | 94.4 | 267.6 |

The largest delays were in world drawing. The simulation numbers include scripted driving and all physics steps per frame. JavaScript call timings exclude the remaining compositing work.

A separate 1280×720 diagnostic on the integrated build moved the camera along the same section in 9 m steps. The 92 terrain draws that reused a tile took 4.8 ms at the median and 5.9 ms at p95. The 22 draws that needed a new tile took 63.1 ms at the median and 83.4 ms at p95. Preparing tiles before the camera reaches them is the clearest optimization to test next.

## Test conditions

The local development snapshot used the v48 gearbox and vehicle art. SHA-256 prefixes were `cee0af1a778d` for race.js, `d5ac6d7bc00f` for gearbox.js and `fedd112a17cf` for terrain.js. The timing runs used the same frozen files throughout, before the final pit and HUD edits.

Playwright ran headless Chromium 158.0.8127.0 on a shared Linux Xeon Platinum 8573C host with GPU acceleration disabled. The renderer used Canvas 2D, a 2048×2048 terrain tile and the software scanline path in every measured frame. Chromium scheduled animation frames at about 60 Hz. Each viewport ran separately in the foreground with sound off. After a 5.2-second warm-up, each run recorded at least 30 seconds of consecutive animation frame intervals, including stalls. No sampled frames were hidden or paused.

The solo Sprint used a Rally car on medium tires with manual clutch, Auto quality and the angled camera. The test placed the car at 2,460 m before warm-up, then used steering, pedals, clutch and gear commands at 90 Hz. The driver aimed for 36 m/s on River Road and slowed to 28.5 m/s into Bear Trap. Measurements covered approximately 2,580–3,600 m, including gravel, asphalt, dirt, dust and shifts between third and fourth. All runs stayed within track limits.

## Input and resize checks

A separate pass on the integrated build used the keyboard on desktop and emulated multi-touch on mobile. Center clicks switched cameras at both desktop sizes, and the car remained centered horizontally through the resize. Both phone orientations accepted clutch-plus-paddle taps, throttle and brake inputs, and released each control. The steering, shift and pedal targets stayed on screen. The gear and target RPM remained readable in the captured HUDs.

| CSS viewport | Input | Upshift, ms | Downshift, ms |
|---|---|---:|---:|
| 2560×1440 | Keyboard | 33.9 | 37.8 |
| 1280×720 | Keyboard | 6.5 | 10.1 |
| 390×844 | Touch emulation | 86.0 | 124.8 |
| 844×390 | Touch emulation | 54.5 | 59.1 |

Each number is a single check from the browser event timestamp to the first animation callback observing the new gear. These samples include browser scheduling and test overhead. They do not measure physical input-to-display latency. A GPU-backed desktop and real phones, particularly iPhone Safari, still need hardware testing.

## Follow-up measurements

A follow-up change reuses a terrain tile until the camera approaches the edge of the covered area, and offsets the next tile in the direction of travel. Rerunning the 114-sample Pine Ridge camera sweep at 1280×720 with the software renderer reduced rebuilds from 22 to 10. Rebuilds still took 50–53 ms at the median. Total terrain draw time in that sweep went from 2,068 ms to 1,020–1,092 ms. The frame-rate table above predates this change.

In a separate local multiplayer run, four WebSocket clients drove a prototype, ATV, rally car and pod in a 22-vehicle Total Chaos race on Pine Ridge. They sent inputs at 20 Hz including clutch and sequential changes. After 8 seconds of warm-up, 30 seconds yielded 2,699 server steps at 0.70 ms median and 1.55 ms p95. The first client received 674 compact snapshots, averaging 22.4 per second and 1,970 bytes each. Snapshot intervals were 41.6 ms median, 52.2 ms p95 and 101.5 ms maximum. The 60 ping round trips took 0.13 ms median and 1.01 ms p95 over loopback. This measures server load and excludes public-network and Wi-Fi latency.
