# Tuners performance checks

## Suzuka with 22 road cars

24 December 2026 development build. Each row covers at least 30 consecutive seconds in a foreground tab, after a 5.2 s warm-up. The browser ran one viewport at a time. Desktop used DPR 1 and touch emulation used DPR 3. Times include stalls and exclude the launch countdown. Buffer sizes show the scene canvas in pixels in order of first use.

| CSS viewport | Quality | Scene buffers | Frames | FPS | Frame p50 / p95, ms | Three longest frames, ms |
|---|---|---|---:|---:|---:|---:|
| 1280×720 | Auto | 1280×720, 1146×644, 1099×618 | 652 | 21.6 | 16.8 / 150.0 | 866.6 / 533.4 / 499.9 |
| 2560×1440 | Auto | 1323×744, 1146×644, 1099×618 | 1241 | 41.3 | 16.7 / 50.0 | 300.0 / 266.7 / 233.3 |
| 390×844 | Auto | 674×1460, 584×1264, 621×1344, 660×1428 | 1445 | 48.1 | 16.7 / 33.4 | 283.3 / 200.0 / 150.0 |
| 844×390 | Auto | 1460×674, 1552×717 | 1528 | 50.9 | 16.7 / 33.3 | 150.1 / 150.0 / 133.3 |
| 1280×720 | Low | 1108×623 | 1708 | 56.9 | 16.7 / 16.8 | 83.4 / 83.3 / 66.7 |
| 1280×720 | Auto repeat | 1280×720 | 1456 | 48.5 | 16.7 / 33.4 | 116.8 / 116.7 / 100.0 |

The launcher used Playwright with headless Chromium 143.0.7499.0, GPU acceleration and GPU compositing disabled on a shared Linux Intel Xeon Platinum 8573C host. Canvas 2D rendered a 2048×2048 terrain tile through the scanline path. Frame callbacks ran at up to 60 Hz. Concurrent work varied during the sample window. The first 1280×720 run experienced heavy contention. These are workload checks, and the rows cannot isolate the effect of resolution on a physical GPU.

The solo race used a Supra Mk4 Turbo, medium damage and tires, automatic transmission, the angled camera and sound off. A script supplied steering and pedal inputs to the player at 90 Hz, aiming down the center of the start straight at up to 47 m/s and braking for the first turns. All 21 AI drivers raced normally. Traffic and off-track excursions changed the exact path. Distances below are relative to the start line. The car remained active throughout each sample.

| CSS viewport | Quality | Distance from line, m | Simulation p50 / p95 / max, ms | World drawing p50 / p95 / max, ms |
|---|---|---:|---:|---:|
| 1280×720 | Auto | -114 to 845 | 1.5 / 25.2 / 156.6 | 8.1 / 74.3 / 739.7 |
| 2560×1440 | Auto | -90 to 753 | 0.9 / 3.1 / 44.3 | 6.1 / 16.3 / 215.5 |
| 390×844 | Auto | -90 to 884 | 0.8 / 2.8 / 27.6 | 5.5 / 11.1 / 248.3 |
| 844×390 | Auto | -91 to 884 | 0.7 / 1.8 / 12.6 | 6.7 / 10.7 / 154.2 |
| 1280×720 | Low | -91 to 884 | 0.7 / 1.7 / 15.8 | 5.4 / 8.1 / 79.6 |
| 1280×720 | Auto repeat | -91 to 885 | 0.7 / 2.5 / 31.0 | 7.3 / 13.5 / 106.4 |

Simulation includes the driving script and all fixed steps in each rendered frame. World drawing measures JavaScript call time including terrain and vehicles. Browser rasterization and composition can continue after that call returns. The desktop samples missed the 60 FPS target. Physical mobile performance, including Safari, still needs a device test.

The browser runs used the same frozen development snapshot before the local car pointer and secondary paint colors were finalized. SHA-256 prefixes were `2ca0c55ee328` for race.js, `c3227fc46eeb` for gearbox.js, `fac0b11d0ee9` for motors-art.js and `abdb8eba164e` for terrain.js.

## Four drivers and 18 AI cars at Indianapolis

A separate local room used Node 24.24.0 on a Linux Xeon Platinum 8573C. Four loopback WebSocket clients drove the Supra, Viper, WRX STi and Evo IX with automatic shifting, medium tires and medium damage. Inputs arrived at 20 Hz. The scripted drivers followed lanes through turn one targeting 40–43 m/s. All four were moving at the end of the 30 s sample following 8 s of warm-up.

| Measurement | Samples | Median, ms | p95, ms | Worst, ms |
|---|---:|---:|---:|---:|
| Host simulation step | 2,700 | 0.51 | 0.92 | 21.21 |
| Interval between snapshots | 674 | 41.37 | 51.82 | 75.00 |
| Application ping round trip | 60 | 0.12 | 0.99 | 1.19 |

The simulation averaged 90 Hz. The first client received 675 compact snapshots at 22.5 Hz averaging 1,348 bytes. The room test covers the local server and loopback networking only. Wi-Fi, public hosting and remote network latency remain unmeasured.
