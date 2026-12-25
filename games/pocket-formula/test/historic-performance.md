# Historic Stock performance checks

## Talladega with 33 cars

The baseline uses Pocket Racing commit `1f14cb7` with the original #42. The December 25, 2026 development build uses [Richard Petty’s #43](https://dfe-pocket-formula.onrender.com/?series=stock&track=talladega&legend=petty) and nine other historic cars in the field. The measured browser build’s SHA-256 prefixes are roster.js `0147191e5e16`, cars.js `f82aabeddf27`, historic-art.js `0230fe24211c`, race.js `f9ac77880eeb`.

A later roster change preserved the original team assignments for pit boxes and drafting partners. The car artwork stayed the same. The timing samples predate that change, so exact traffic patterns may differ.

Each run used the default angled camera, Auto quality, medium damage, medium starting tires, automatic transmission and sound off. A script steered the last starter along the low lane and limited speed to 86 m/s, lifting or braking to leave a gap to the next car. The game handled all 32 AI drivers. The same input policy and random seed were used for every run. The line and traffic varied with the field.

The measurements cover 30 continuous foreground seconds after the rolling start and 1.75 seconds of green-flag driving. Playwright ran one viewport at a time on a shared Linux Intel Xeon Platinum 8573C host. Headless Chromium 143.0.7499.0 rendered with software Canvas 2D, GPU acceleration and GPU compositing disabled. The game projected a 2048×2048 terrain tile through the scanline path. Frame callbacks ran at up to 60 Hz. Buffer sizes are in pixels, listed in order of first use.

| CSS viewport | Car | DPR | Scene buffers | Frames | FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
|---|---|---:|---|---:|---:|---:|---:|
| 2560×1440 | Original #42 | 1 | 1764×992, 1528×859, 1624×913, 1726×971 | 1486 | 49.5 | 16.7 / 33.4 | 100.1 / 100.0 / 99.9 |
| 2560×1440 | Petty #43 | 1 | 1764×992, 1528×859, 1624×913, 1726×971 | 1483 | 49.4 | 16.7 / 33.4 | 66.8 / 66.7 / 66.7 |
| 1280×720 | Original #42 | 1 | 1280×720 | 1759 | 58.6 | 16.7 / 16.8 | 33.4 / 33.4 / 33.4 |
| 1280×720 | Petty #43 | 1 | 1280×720 | 1666 | 55.4 | 16.7 / 33.3 | 83.4 / 66.8 / 66.8 |
| 390×844 | Original #42 | 3 | 899×1946 | 1486 | 49.5 | 16.7 / 33.4 | 66.8 / 66.7 / 50.1 |
| 390×844 | Petty #43 | 3 | 899×1946, 779×1685, 674×1460 | 1353 | 45.0 | 16.7 / 33.5 | 233.3 / 216.7 / 133.3 |
| 844×390 | Original #42 | 3 | 1946×899 | 1558 | 51.9 | 16.7 / 33.4 | 66.7 / 66.7 / 66.7 |
| 844×390 | Petty #43 | 3 | 1685×779, 1460×674, 1264×584, 1213×561 | 1126 | 37.4 | 16.7 / 66.7 | 266.6 / 250.0 / 249.9 |

Neither desktop run reached the 60 FPS target. The 1440p sample was within 0.1 FPS of the original. At 720p, average throughput fell by 3.2 FPS and p95 frame time increased from 16.8 to 33.3 ms. Both emulated touch orientations exceeded the 30 FPS compatibility target. Both touch runs showed stalls over 200 ms and reductions in Auto resolution. The landscape p95 doubled to 66.7 ms. These single runs on a shared host include changes in Auto resolution and AI traffic, so they cannot isolate the rendering cost of individual liveries. Physical phones, Safari and GPU-accelerated desktops still need device testing.

## Phone retest

The first landscape run overlapped the start of the regression suite. We repeated both touch sizes on the final build after the suite finished. These runs use the same headless Chromium, software Canvas 2D, DPR 3, route, quality settings and 30-second sampling window as above. They include the change to retain the original pit crews.

| CSS viewport | Scene buffers | Frames | FPS | Frame p50 / p95 (ms) | Three longest frames (ms) | Physics (Hz) |
|---|---|---:|---:|---:|---:|---:|
| 390×844 | 899×1946, 779×1685, 674×1460, 717×1552 | 1392 | 46.3 | 16.7 / 33.4 | 100 / 100 / 99.9 | 90.0 |
| 844×390 | 1946×899 | 1422 | 47.4 | 16.7 / 33.4 | 166.7 / 133.3 / 116.7 | 90.0 |

## Simulation and drawing

Simulation includes the steering script and all fixed steps in each frame. Every run averaged about 90 simulation steps per second. The nearby count is the mean number of opponents within 60 m along the track. Distances are relative to the start line. Drawing measures JavaScript time in `drawWorld`. Browser rasterization and composition can finish later.

| CSS viewport | Car | Distance (m) | Nearby | Simulation p50 / p95 / max (ms) | Drawing p50 / p95 / max (ms) |
|---|---|---:|---:|---:|---:|
| 2560×1440 | Original #42 | -51 to 2434 | 10.1 | 0.5 / 1.7 / 10.2 | 6.4 / 11.2 / 76.2 |
| 2560×1440 | Petty #43 | -52 to 2434 | 10.3 | 0.9 / 2.6 / 13.5 | 7.1 / 11.9 / 60.9 |
| 1280×720 | Original #42 | -52 to 2433 | 10.3 | 0.4 / 1.1 / 6.4 | 4.4 / 6.9 / 38.3 |
| 1280×720 | Petty #43 | -50 to 2439 | 10.3 | 0.9 / 2.4 / 15.3 | 4.9 / 9.0 / 66.8 |
| 390×844 | Original #42 | -50 to 2438 | 10.3 | 0.5 / 1.3 / 4.9 | 6.8 / 9.4 / 45.6 |
| 390×844 | Petty #43 | -49 to 2439 | 10.3 | 1.3 / 4.0 / 35.6 | 5.1 / 13.8 / 167.8 |
| 844×390 | Original #42 | -51 to 2433 | 10.3 | 0.6 / 1.7 / 6.1 | 7.1 / 10.6 / 46.5 |
| 844×390 | Petty #43 | -50 to 2440 | 10.9 | 1.5 / 10.0 / 75.5 | 4.8 / 34.8 / 204.8 |

## Four drivers and 29 AI cars

Before the four alternate paint schemes were added, a separate local room ran on Node 24.24.0 on a Linux Xeon Platinum 8573C. Four loopback WebSocket clients joined as Jarrett, Gordon, Earnhardt and Petty. They used automatic transmission, medium tires and medium damage. Scripted inputs at 20 Hz followed two lanes, targeting 70–74.5 m/s. All four cars were moving after 8 seconds of warm-up and a 30-second sample, 2,171–2,312 m beyond the start line at 68.8–73.1 m/s.

| Measurement | Samples | Median (ms) | p95 (ms) | Maximum (ms) |
|---|---:|---:|---:|---:|
| Host simulation step | 2,700 | 0.84 | 1.10 | 5.96 |
| Interval between snapshots | 674 | 41.58 | 51.34 | 53.97 |
| Application ping round trip | 60 | 0.18 | 1.90 | 1.95 |

The host averaged 90 Hz. The first client received 675 compact snapshots at 22.5 Hz, averaging 2,132 bytes. This test measured simulation and loopback networking. Remote hosting, Wi-Fi latency and rendering on connected devices remain unmeasured.
