# Spruce Run performance

On 20 December 2026 the stage averaged 43–58 FPS on desktop layouts and 44–50 FPS on emulated phones. Large stalls remain. The desktop averages missed the 60 FPS target. The phone averages cleared 30 FPS, though the worst portrait frame took 467 ms. Physics took 0.3 ms or less at p95 in all four runs.

## Solo driving

Playwright ran headless Chromium 158.0.8127.0 on shared Linux hardware with GPU acceleration disabled. These are 30-second foreground samples after a 5.2-second warm-up. The median animation interval was consistent with a 60 Hz refresh. Auto quality used Canvas 2D software projection and a 2048 × 2048 terrain tile. The browser's rendering load and other work on this shared host can both affect frame pacing.

| CSS viewport | DPR | Scene buffer range in pixels | Frames | FPS | p50 ms | p95 ms | Longest three intervals in ms |
| --- | ---: | --- | ---: | ---: | ---: | ---: | --- |
| 2560 × 1440 | 1 | 1323 × 744 to 1406 × 791 | 1290 | 43.0 | 16.7 | 33.4 | 150.0, 150.0, 149.9 |
| 1280 × 720 | 1 | 1280 × 720 | 1729 | 57.6 | 16.7 | 16.8 | 100.0, 100.0, 83.4 |
| 390 × 844 | 3 | 674 × 1460 to 899 × 1946 | 1491 | 49.7 | 16.7 | 33.4 | 466.7, 200.1, 149.9 |
| 844 × 390 | 3 | 1460 × 674 to 1946 × 899 | 1328 | 44.2 | 16.7 | 33.4 | 316.6, 183.3, 166.6 |

Each run began at 410 m in a Rally car with Rally tires, manual clutch and the angled camera. A test driver sent steering, pedal and gearbox inputs at 90 Hz. The sample covered roughly 515–1390 m, including gravel, dirt, the first jump and the first split. Captions were on and the sound was muted for the frame tests. Separate browser checks exercised spoken calls, pace note controls and results. The steepest draw cost reached 386 ms in portrait. A physical iPhone with Safari and a GPU-accelerated desktop still need hardware measurements.

## Four-driver room

Four local WebSocket clients joined a players-only stage with compact snapshots, a mix of gearbox modes and steering, throttle, brake, shift and handbrake inputs. A 30-second loopback sample after eight seconds of warm-up measured 2,699 simulation steps and 672 state messages at the host seat.

| Measurement | Median | p95 | Worst |
| --- | ---: | ---: | ---: |
| Server simulation step | 0.086 ms | 0.317 ms | 26.1 ms |
| State packet spacing | 41.5 ms | 51.8 ms | 132.8 ms |
| Application ping | 0.11 ms | 0.81 ms | 3.22 ms |
| State packet size | 381 bytes | 434 bytes | 721 bytes |

The server averaged 0.16 ms per step and delivered about 22.4 snapshots per second. Public internet latency and Wi-Fi conditions will differ. Separate two-browser tests checked independent tire and transmission choices, shared results and rematches.
