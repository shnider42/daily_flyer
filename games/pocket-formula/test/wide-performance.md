# Wide touch controls performance

These checks compare the standard layout in `2dd79b7` with Wide steering selected in the release candidate. Both used the opening stretch of Shard Canyon in a full four-player pod room with 18 AI opponents. The browser drove a Vector and three WebSocket clients occupied the other human slots. The simulation ran on the same shared Linux machine as the browser.

## Thumb travel

A separate Chromium touch test moved one finger from the steering center until the actual driver command reached full lock. The other finger moved from full acceleration to full braking. At the default sensitivity, button size and steering width, a centered start produced these results in Auto and Low. All distances are CSS pixels.

| Viewport | Previous travel each way | Wide travel each way | Wide response at 39 px |
|---|---:|---:|---:|
| 428×926 | 39 | 170 | 21.1% |
| 926×428 | 39 | 212 | 16.8% |

Both axes returned to neutral on cancellation. The test repeated after rotating from portrait to landscape and back. The map remained visible and the pod stayed at the expected screen position. The desktop check resized from 2560×1440 to 1280×720 and back, verified projection and used the mouse to switch cameras.

## Setup

- Headless Chromium 141.0.7390.0 with software Canvas 2D, GPU acceleration disabled and a 60 Hz animation clock. The machine provided nine logical CPUs on an AMD EPYC 9V74. The server used Node v24.24.0.
- Angled camera, 100% zoom, Basic damage and audio off. Each foreground sample lasted 30 seconds after at least 3.5 seconds of racing. Auto resolution could adjust during each sample. The Low runs used the same route.
- On emulated phones, a pair of touch contacts continuously swept across steering and power. The browser handled the real control events. To keep the route comparable, a script replaced the outgoing drive commands with steering toward the road center at up to 28 m/s. Separate input checks tested the unmodified drive commands. The desktop samples used the same scripted route with the touch HUD hidden.
- Each case ran once on each build. The updated portrait run and the previous 1280×720 Auto run overlapped other browser checks. Traffic and CPU contention varied. The differences between runs cannot isolate the cost of the new controls. The emulator does not measure physical-device ergonomics, iOS Safari, accelerated graphics or mobile network latency.

## Browser frame times

Buffers list the scene canvas resolutions observed in order. Moves count synthesized two-finger updates during the sample. Distance is the furthest forward progress from the start of measurement. Time values are in milliseconds.

| Build | CSS pixels | DPR | Detail | Buffers in pixels | Moves | Distance m | FPS | Frame p50 / p95 / worst |
|---|---|---:|---|---|---:|---:|---:|---:|
| Before | 428×926 | 3 | Auto | 779×1685, 828×1791 | 432 | 544 | 50.2 | 16.7 / 33.4 / 99.9 |
| Updated | 428×926 | 3 | Auto | 779×1685, 675×1459 | 383 | 542 | 42.3 | 16.7 / 33.4 / 133.4 |
| Before | 926×428 | 3 | Auto | 1946×899, 1685×779 | 401 | 544 | 45.5 | 16.7 / 33.4 / 83.4 |
| Updated | 926×428 | 3 | Auto | 1946×899, 1685×779 | 398 | 544 | 45.4 | 16.7 / 33.4 / 183.2 |
| Before | 2560×1440 | 1 | Auto | 1528×859 | — | 546 | 41.7 | 16.7 / 33.4 / 183.2 |
| Updated | 2560×1440 | 1 | Auto | 1323×744 | — | 545 | 48.8 | 16.7 / 33.4 / 183.4 |
| Before | 1280×720 | 1 | Auto | 1280×720 | — | 545 | 45.4 | 16.7 / 33.4 / 166.6 |
| Updated | 1280×720 | 1 | Auto | 1280×720 | — | 545 | 53.1 | 16.7 / 33.3 / 166.6 |
| Before | 1280×720 | 1 | Low | 1108×623 | — | 546 | 54.7 | 16.7 / 33.3 / 116.6 |
| Updated | 1280×720 | 1 | Low | 1108×623 | — | 546 | 56.1 | 16.7 / 16.8 / 100.0 |

The updated phone viewports averaged 42.3–45.4 FPS. Both reached the 30 FPS mobile target. The slowest phone frame took 183.2 ms. Updated desktop runs averaged 48.8–56.1 FPS. They fell short of the 60 FPS desktop target.

A separate fixed-camera test held the same grid and scenery at 2560×1440 CSS pixels, with automatic resolution changes disabled. Two 7.5-second passes per buffer alternated in A–B–B–A order after a one-second warm-up for each pass. The averages were 25.4 FPS with 1764×992 pixels and 45.9 FPS with 1235×695 pixels. The two larger-buffer passes varied from 37.3 to 13.5 FPS on the shared host. This test alone does not establish the cause of the difference.

The updated portrait run averaged 42.3 FPS, down from 50.2 FPS. Its minimum buffer size was also lower. Landscape stayed within 0.1 FPS of the previous run. Both phone orientations retained a p95 frame interval of 33.4 ms.

## Local multiplayer

Step timing measures server simulation without serialization. One scripted client counted compact state updates, received bytes and WebSocket ping round trips over loopback. Downlink excludes transport overhead. CPU steal estimates time taken by the hypervisor from Linux CPU counters.

| Build | CSS pixels | Detail | Step p50 / p95 / worst ms | Updates/s | Ping p50 / p95 ms | Downlink kb/s | CPU steal |
|---|---|---|---:|---:|---:|---:|---:|
| Before | 428×926 | Auto | 0.44 / 0.78 / 19.46 | 22.50 | 0.22 / 0.96 | 279.7 | 1.8% |
| Updated | 428×926 | Auto | 0.47 / 1.38 / 31.40 | 22.46 | 0.22 / 1.18 | 277.5 | 4.4% |
| Before | 926×428 | Auto | 0.39 / 0.73 / 16.37 | 22.49 | 0.20 / 1.06 | 277.5 | 2.6% |
| Updated | 926×428 | Auto | 0.41 / 0.83 / 46.63 | 22.43 | 0.21 / 1.28 | 275.9 | 3.2% |
| Before | 2560×1440 | Auto | 0.45 / 0.95 / 22.05 | 22.50 | 0.24 / 1.44 | 277.7 | 4.1% |
| Updated | 2560×1440 | Auto | 0.42 / 0.97 / 39.66 | 22.43 | 0.20 / 0.95 | 274.0 | 3.1% |
| Before | 1280×720 | Auto | 0.50 / 1.21 / 54.85 | 22.41 | 0.23 / 1.21 | 278.5 | 3.7% |
| Updated | 1280×720 | Auto | 0.40 / 0.80 / 18.82 | 22.50 | 0.17 / 0.72 | 276.2 | 2.3% |
| Before | 1280×720 | Low | 0.46 / 1.12 / 23.77 | 22.49 | 0.20 / 1.97 | 274.6 | 3.8% |
| Updated | 1280×720 | Low | 0.41 / 0.93 / 23.81 | 22.50 | 0.18 / 0.70 | 275.9 | 3.1% |

The updated runs delivered 22.43–22.50 snapshots/s. Server p95 simulation steps reached at most 1.38 ms against the 11.1 ms budget at 90 Hz. Every browser stayed in its race without a script error.
