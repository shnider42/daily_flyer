# Total Chaos football performance

Measured the football and stretcher development build (football.js v44) against the previous helicopter build (`5881d04`). The [DFE performance guide](../../../docs/3d-game-performance.md) sets the desktop goal at 60 FPS and the initial phone goal at 30 FPS.

## Test setup

- Linux shared host, headless Chromium 158.0.8127.0 with GPU acceleration disabled, software Canvas 2D, Auto quality and audio off. The browser's typical animation interval was 16.7 ms. This game uses Canvas 2D directly.
- Spa, 22-car Total Chaos grid, on-foot start, medium damage, default angled camera. The player stood beside the parked pod while traffic raced. Each run had 8.5 seconds of warm-up followed by 30 seconds in the foreground.
- The baseline player stood at the same spot without a football. The feature runs started 5v5 after warm-up and passed when the local player had the ball. The game widens the camera during 5v5. These runs compare the complete experience, including that camera change, AI, formation resets and field graphics.
- Timings include stalls. The tables list every distinct scene buffer used during sampling. The automatic pixel budget can change during a run. Draw and step columns measure mean JavaScript time per world draw and per 90 Hz simulation step. Frame percentiles come from requestAnimationFrame intervals.

## Solo

| Build | CSS viewport | DPR | Scene buffers | FPS | p50 ms | p95 ms | Worst ms | Draw ms | Step ms |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 2560×1440 | 1 | 1528×859 | 47.6 | 16.7 | 33.4 | 66.8 | 9.0 | 0.78 |
| 5v5 | 2560×1440 | 1 | 1528×859, 1323×744, 1146×644 | 44.7 | 16.7 | 33.4 | 216.6 | 7.2 | 1.16 |
| Baseline | 1280×720 | 1 | 1280×720 | 57.9 | 16.7 | 16.8 | 66.7 | 6.9 | 0.82 |
| 5v5 | 1280×720 | 1 | 1280×720, 1218×685 | 48.0 | 16.7 | 33.4 | 200.0 | 7.5 | 1.23 |
| Baseline | 844×390 | 3 | 1685×779 | 48.4 | 16.7 | 33.4 | 100.0 | 9.1 | 0.78 |
| 5v5 | 844×390 | 3 | 1685×779, 1460×674, 1552×717 | 42.8 | 16.7 | 33.4 | 283.3 | 9.4 | 1.13 |
| Baseline | 390×844 | 3 | 779×1685 | 45.0 | 16.7 | 33.4 | 166.7 | 9.7 | 0.81 |
| 5v5 | 390×844 | 3 | 717×1552, 621×1344, 660×1428 | 45.3 | 16.7 | 33.4 | 166.7 | 8.5 | 1.10 |

## Four-seat room

A Node 24.24.0 server ran the shared simulation over loopback WebSockets. One foreground browser rendered the host's view at 1280×720 CSS pixels and DPR 1. Three additional sockets held the remaining seats and sent controls every 35 ms. The first football run used the initial simulation and art integration with one human in the match and nine football bots. The four-player run also exercised the score HUD and had all four users enter 5v5 with six football bots. The other 18 drivers stayed under racing AI control.

| Case | Scene buffers | FPS | p50 ms | p95 ms | Worst ms | Updates/s | Mean bytes/update | KiB/s per client |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 1280×720 | 48.6 | 16.7 | 33.4 | 133.3 | 22.4 | 1943 | 42.6 |
| One in 5v5 | 1280×720, 1146×644, 1099×618 | 31.4 | 33.3 | 66.6 | 216.7 | 22.2 | 2610 | 56.6 |
| Four in 5v5 | 1280×720 | 47.0 | 16.7 | 33.4 | 100.0 | 22.5 | 2610 | 57.3 |

Each cell below gives median / 95th percentile / maximum in milliseconds. Step and snapshot creation were timed separately in the server. One compact client recorded arrival intervals, JSON payload size and application ping round trips. Ping used a separate message every half second. Payload sizes exclude protocol headers.

| Case | Physics step | Snapshot creation | Arrival interval | Loopback ping |
| --- | --- | --- | --- | --- |
| Baseline | 0.96 / 2.60 / 58.82 | 0.38 / 1.02 / 4.52 | 42.05 / 53.53 / 123.59 | 0.23 / 4.14 / 5.48 |
| One in 5v5 | 1.18 / 6.28 / 141.55 | 0.41 / 2.86 / 33.57 | 44.19 / 60.93 / 190.39 | 0.25 / 8.28 / 16.70 |
| Four in 5v5 | 1.12 / 2.31 / 35.66 | 0.41 / 0.81 / 6.23 | 41.59 / 52.07 / 83.02 | 0.22 / 1.68 / 2.02 |

## Control check

In a separate untimed run, the action wheel started and ended a game and the on-screen Throw button launched a pass at 390×844, 844×390, 375×667 and 667×375. At 1280×720 and 2560×1440 the X and B keys performed the same sequence. These checks used the revised field framing. The timed runs spanned the development work, including earlier framing and AI tuning.

## Limits

The simulated phone runs cleared 30 FPS on average, with a 95th percentile interval of 33.4 ms. The desktop samples missed the 60 FPS target. The slowest sample was the first online 5v5 run, with a 142 ms host step. The four-participant repeat maintained the expected update rate. These single samples on a shared machine cannot isolate the effect of player count. A 90 Hz simulation has 11.1 ms per step and the room targets one update every 44.4 ms. These results do not establish production latency, real phone performance or the cost of many simultaneous rescue calls. Phone sizes used Chromium touch emulation. Real iPhone Safari, desktop GPU rendering, mobile networks and loaded production servers still need device testing.

## Snap and receiver controls

Linux, headless Chromium 158.0.8127.0, software Canvas 2D, audio disabled. Runs used the angled view at Spa in Total Chaos with a 22-car grid and an on-foot start. Each build warmed for 5.5 seconds before starting 5v5. Each sample covered a further 30 seconds of visible, focused frames, typically 16.7 ms apart at the display limit. On the updated build the script snapped after the offense got set. On both builds the player attempted a pass about one second into each live play when holding the ball. Racing remained active throughout.

This sample preceded the final label, catch and layout adjustments. The baseline is `8dda2838`. Auto may reduce the scene resolution during play. The tables include every buffer size reached. Desktop and emulated phone cases ran side by side on separate four-core CPU sets, with the same assignments for both builds. Low ran on the phone workload’s CPU set after the two phone cases. High ran alone. These are short samples on a shared host. They do not measure physical phone, GPU or production network performance.

| Case | Build | CSS size | DPR | Internal buffers | FPS | p50 ms | p95 ms | Worst ms | Draw mean ms | Sim mean ms | Plays |
|---|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| Auto | Before | 2560×1440 | 1 | 1764×992, 1528×859 | 45.4 | 16.7 | 33.4 | 66.7 | 9.29 | 0.81 | 7 |
| Auto | After | 2560×1440 | 1 | 1764×992 | 39.2 | 33.2 | 33.4 | 100.1 | 11.82 | 0.75 | 6 |
| Auto | Before | 1280×720 | 1 | 1280×720 | 57.5 | 16.7 | 16.8 | 66.7 | 7.13 | 0.79 | 8 |
| Auto | After | 1280×720 | 1 | 1280×720 | 57.6 | 16.7 | 16.8 | 66.6 | 7.36 | 0.78 | 6 |
| Auto | Before | 428×926 | 3 | 899×1946, 779×1685 | 44.4 | 16.7 | 33.4 | 66.7 | 9.61 | 0.79 | 8 |
| Auto | After | 428×926 | 3 | 899×1946, 779×1685 | 47.5 | 16.7 | 33.4 | 83.3 | 9.12 | 0.76 | 6 |
| Auto | Before | 926×428 | 3 | 1946×899, 1685×779 | 49.8 | 16.7 | 33.4 | 66.6 | 8.86 | 0.78 | 8 |
| Auto | After | 926×428 | 3 | 1946×899, 1685×779 | 49.1 | 16.7 | 33.4 | 83.3 | 9.46 | 0.76 | 6 |
| Low | Before | 1280×720 | 1 | 1108×623 | 59.2 | 16.7 | 16.8 | 66.7 | 5.09 | 0.84 | 7 |
| Low | After | 1280×720 | 1 | 1108×623 | 59.6 | 16.7 | 16.8 | 33.4 | 5.29 | 0.82 | 6 |
| High | Before | 2560×1440 | 1 | 2560×1440 | 16.8 | 50.1 | 83.3 | 233.3 | 34.96 | 0.64 | 8 |
| High | After | 2560×1440 | 1 | 2560×1440 | 15.4 | 66.6 | 83.4 | 283.3 | 44.74 | 0.7 | 5 |
| 4 seats · Auto | Before | 1280×720 | 1 | 1280×720 | 54.8 | 16.7 | 33.3 | 100.1 | 7.68 | 1.31 | 8 |
| 4 seats · Auto | After | 1280×720 | 1 | 1280×720 | 55 | 16.7 | 33.3 | 50.1 | 7.86 | 1.2 | 4 |

In the multiplayer case a local Node 24.24.0 race server hosted one browser and three additional WebSocket peers. The browser entered 5v5 with nine on-foot AI players. The other three seats remained on the circuit and sent controls every 35 ms. Eighteen race cars had AI drivers. The simulation targets 90 Hz and sends approximately 22.5 state updates per second.

| Build | Simulation step p50 / p95 / max ms | State generation p50 / p95 ms | Updates/s | Arrival p50 / p95 ms | Mean bytes | Ping p50 / p95 ms |
|---|---|---|---:|---|---:|---|
| Before | 1.09 / 2.4 / 21.26 | 0.33 / 0.6 | 22.53 | 41.86 / 52.4 | 2748 | 0.2 / 2.6 |
| After | 1.03 / 2.04 / 21.17 | 0.33 / 0.56 | 22.50 | 41.76 / 51.97 | 3236 | 0.22 / 2.64 |

The desktop target is 60 FPS and the initial phone target is 30 FPS. Auto yielded different resolutions for some runs, and the new pre-snap wait changes how many plays take place during the sample. Those differences limit direct rendering comparisons.
