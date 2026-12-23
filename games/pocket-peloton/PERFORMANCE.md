# Pocket Peloton 1.2 performance

After a 4.6-second warm-up, each run started a fresh 32-rider Côte d’Azur drill and measured 30 foreground seconds with the practice cutoff disabled. The real race and renderer ran at Auto resolution with no HUD or audio. The front wheel slipped at 2.5 seconds. Nine riders fell, including the player. The camera switched from chase to crash view and back after automatic remounting. Crash FPS covers frames with at least one rider down.

Headless Chromium 158.0.8127.0 on Linux, Xeon Platinum 8573C, used Canvas 2D with GPU acceleration disabled at a nominal 60 Hz. The phone rows used touch emulation. Sizes are pixels and frame intervals are milliseconds.

| CSS viewport | DPR | First → last buffer | Mean FPS | Crash FPS | p50 | p95 | Longest |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1280×720 | 1 | 1099×618 → 1043×587 | 58.24 | 57.65 | 16.7 | 20.2 | 106.3 |
| 2560×1440 | 1 | 1099×618 → 1229×691 | 58.27 | 60.00 | 16.7 | 19.0 | 111.0 |
| 428×926 | 3 | 561×1213 → 627×1356 | 59.27 | 58.60 | 16.7 | 19.0 | 57.1 |
| 926×428 | 3 | 1213×561 → 1356×627 | 59.25 | 58.09 | 16.7 | 17.9 | 112.5 |

Both desktop averages fell short of the 60 FPS target. The emulated phone layouts exceeded the 30 FPS compatibility target. Physical phones and hardware WebGL remain unmeasured.

The final build adds a check for riders already past a rail at the start of a fall and keeps brief crash warnings visible for longer. Neither change affects the measured route and display path. Separate input checks cover the La Plagne drill with touch controls, early braking, pause, manual recovery and a restart. The six stages also have automated tests for race completion and standings.

## Pocket Peloton 1.1 performance

These are 30-second foreground runs of the 32-rider Côte d’Azur drill on Linux, Xeon Platinum 8573C, headless Chromium 158.0.8127.0, nominal 60 Hz. The harness ran the race and renderer with Auto resolution and the chase camera, excluding HUD and audio. It continued past the practice screen’s ten-second cutoff. The first wheel slips at 2.5 seconds and the incident involves six riders. Canvas warmed up for 4.6 seconds and WebGL for four before measurement. The viewport and buffer sizes are in pixels. Intervals are in milliseconds.

| Backend | CSS viewport | DPR | First → last buffer | Mean FPS | p50 | p95 | Longest |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Canvas 2D, GPU disabled | 1280×720 | 1 | 1099×618 → 1119×629 | 59.36 | 16.7 | 18.8 | 66.9 |
| Canvas 2D, GPU disabled | 2560×1440 | 1 | 1099×618 → 720×405 | 55.42 | 16.7 | 26.5 | 82.7 |
| Canvas 2D, touch emulation | 428×926 | 3 | 561×1213 → 627×1356 | 53.81 | 16.7 | 31.9 | 136.8 |
| Canvas 2D, touch emulation | 926×428 | 3 | 1213×561 → 1356×627 | 55.37 | 16.7 | 27.7 | 88.1 |
| WebGL 2, forced SwiftShader | 1280×720 | 1 | 1280×720 → 686×386 | 4.92 | 183.3 | 500.0 | 916.7 |
| WebGL 2, forced SwiftShader | 2560×1440 | 1 | 1638×922 → 686×386 | 2.60 | 349.9 | 866.6 | 1100.0 |

The software WebGL runs simulated only 21.62 and 13.75 seconds of racing. Auto uses the compatibility renderer on known software adapters. Both desktop backends missed the 60 FPS target. The phone layouts exceeded the 30 FPS compatibility target on this host. Hardware WebGL and physical phone performance remain unmeasured. The 1.0 runs below used a different harness and browser graphics settings, so these numbers cannot establish an improvement between versions.

Separate browser checks covered the La Plagne crash camera, manual recovery and pause on both rendering paths, plus touch braking on Canvas. The 18-rider pileup is larger than the six-rider performance case.

## Pocket Peloton 1.0 performance

**Software graphics fell below both DFE targets.** The compatibility renderer was faster than SwiftShader WebGL in these runs. Use the hardware-accelerated renderer on devices with a supported GPU. See the [DFE performance checklist](../../docs/3d-game-performance.md).

The test host ran Linux with an Intel Xeon Platinum 8573C. Playwright ran headless Chromium 158.0.8127.0 at a nominal 60 Hz. Chromium used ANGLE with SwiftShader, including during the forced Canvas 2D tests. The desktop target is 60 FPS, and the initial mobile target is 30 FPS. The phone rows emulate display size, pixel ratio and touch events on the same host. A physical phone, Safari and hardware-accelerated graphics still need separate checks.

The harness launched one browser at a time and started a fresh 32-rider race on Côte d’Azur. It used Auto quality, the chase camera, automatic pedalling and default steering assistance. After 3.5 seconds of warm-up in active play, it timed foreground animation frame callbacks for 30 seconds. The frame intervals are in milliseconds. The buffer column shows the first and last measured drawing sizes.

All runs preceded the final HUD gap indicator. The WebGL runs preceded the camera visibility and software detection changes. To request this path on a software renderer, use `?webgl=1`. The Canvas runs used `?canvas=1` after the compatibility renderer enabled `willReadFrequently`.

| Renderer | CSS viewport | DPR | Buffer | Mean FPS | p50 | p95 | Longest frames | Race seconds |
| --- | --- | ---: | --- | ---: | ---: | ---: | --- | ---: |
| WebGL 2 | 1280×720 | 1 | 1180×664 → 686×386 | 5.2 | 185.1 | 388.3 | 733.3 / 541.7 / 539.6 | 25.1 |
| WebGL 2 | 2560×1440 | 1 | 1390×782 → 686×386 | 5.0 | 184.2 | 405.5 | 889.0 / 856.3 / 623.9 | 24.7 |
| WebGL 2 | 428×926 | 3 | 441×953 → 350×757 | 8.0 | 114.6 | 253.8 | 555.7 / 426.4 / 415.7 | 28.5 |
| WebGL 2 | 926×428 | 3 | 953×441 → 757×350 | 6.7 | 143.0 | 256.0 | 634.5 / 424.8 / 412.0 | 28.3 |
| Canvas 2D | 1280×720 | 1 | 933×525 → 573×323 | 19.2 | 17.8 | 66.8 | 1466.7 / 1369.3 / 1282.2 | 17.7 |
| Canvas 2D | 2560×1440 | 1 | 1099×618 → 573×323 | 13.1 | 27.2 | 89.4 | 1586.7 / 1514.6 / 1511.9 | 14.9 |
| Canvas 2D | 428×926 | 3 | 404×873 → 292×633 | 20.7 | 31.4 | 239.8 | 441.0 / 433.1 / 406.1 | 26.6 |
| Canvas 2D | 926×428 | 3 | 1213×561 → 633×292 | 14.8 | 22.2 | 451.1 | 780.3 / 759.5 / 735.8 | 19.1 |

The final column reports the simulated race time that elapsed during each sample. The game caps physics catch-up after long stalls, so a 30-second measurement can cover less than 30 race seconds. Callback timing does not measure physical display latency.

After the samples, Playwright checked touch targets at their centres and held Brake in both phone orientations. On desktop it used the down arrow in the compatibility renderer. Every tested brake input reduced the rider’s speed.

## CPU compositor comparison

A separate 30-second run with Chromium's GPU compositing disabled used Canvas 2D, a 1280×720 CSS viewport at DPR 1, and a drawing buffer that adjusted from 792×445 to 573×323. It averaged 42.2 FPS with p50 of 18.7 ms, p95 of 41.0 ms and the three longest frames at 105.9, 104.2 and 84.3 ms. The simulation advanced 30.0 seconds. The same host was also running other checks, so treat these measurements as diagnostics. They do not predict a specific GPU's frame rate.
