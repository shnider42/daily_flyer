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
