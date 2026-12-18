# Menu, HUD and camera performance

The version 41 candidate uses the new 100% setting. Commit `fb64b34d` used 75%. Each run started at the same optical scale of 0.75. The camera stayed in Angled view with the map enabled.

## Four-player race

A local Node 24.24.0 room ran 22 pods on Shard Canyon. One browser drove and three WebSocket peers held their cars at the start. Eighteen AI drivers raced. The browser used a scripted centerline route at up to 28 m/s with Basic damage and audio off. Each foreground sample began after 3.5 seconds of green-flag racing and lasted 30 seconds. During the emulated phone runs, two touch points continuously swept the Wide controls. The test read both axes and replaced the outgoing steering and throttle with the scripted route so different drag rates followed comparable lines.

Headless Chromium 141.0.7390.0 used software Canvas 2D with GPU acceleration disabled on a shared Linux host with nine logical processors. The browser ran with a 60 Hz animation clock. Viewport dimensions are in CSS pixels. Buffer dimensions show the actual scene canvas sizes as Auto adjusted. Triples are median / 95th percentile / longest in milliseconds. Ping measures WebSocket round trips on loopback.

| Build | Viewport | DPR | Quality | Buffers | FPS | Frame interval | Server step | Snapshots/s | Ping |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Previous | 1280×720 | 1 | Auto | 1280×720, 1146×644 | 44.7 | 16.7 / 33.4 / 250 | 0.56 / 2.43 / 54.96 | 22.41 | 0.38 / 3.13 / 49.84 |
| Release | 1280×720 | 1 | Auto | 1146×644, 1099×618 | 42 | 16.7 / 50 / 266.7 | 0.59 / 4.35 / 207.69 | 22.06 | 0.41 / 8.16 / 39.75 |
| Previous | 2560×1440 | 1 | Auto | 1099×618, 1169×657 | 48.3 | 16.7 / 33.4 / 166.6 | 0.5 / 1.89 / 32.79 | 22.48 | 0.28 / 2.72 / 11.08 |
| Release | 2560×1440 | 1 | Auto | 1099×618 | 36.6 | 16.7 / 50 / 400.1 | 0.5 / 2.7 / 127.89 | 21.87 | 0.37 / 2.09 / 8.78 |
| Previous repeat | 2560×1440 | 1 | Auto | 1323×744, 1146×644 | 43.3 | 16.7 / 33.4 / 300 | 0.54 / 2.63 / 103.8 | 22.23 | 0.29 / 2.59 / 91.14 |
| Release repeat | 2560×1440 | 1 | Auto | 1323×744, 1146×644, 1099×618 | 42.7 | 16.7 / 33.5 / 200.1 | 0.56 / 2.32 / 50.37 | 22.47 | 0.33 / 2.09 / 12.54 |
| Previous | 428×926 | 3 | Auto | 584×1264, 561×1213, 596×1289 | 47.1 | 16.7 / 33.4 / 266.7 | 0.55 / 2.1 / 58.68 | 22.44 | 0.37 / 4.04 / 36.35 |
| Release | 428×926 | 3 | Auto | 675×1459, 584×1264 | 46.7 | 16.7 / 33.4 / 200.1 | 0.54 / 2.98 / 57.45 | 22.27 | 0.33 / 10.6 / 105.74 |
| Previous | 926×428 | 3 | Auto | 1264×584, 1213×561, 1289×596 | 44.3 | 16.7 / 49.9 / 233.4 | 0.56 / 3.09 / 81.75 | 22.36 | 0.31 / 5.85 / 51.77 |
| Release | 926×428 | 3 | Auto | 1459×675, 1264×584, 1343×621, 1213×561 | 46.3 | 16.7 / 33.4 / 316.7 | 0.56 / 2.57 / 87.4 | 22.24 | 0.26 / 3.47 / 40.35 |

## Fixed camera and resizing

At 2560×1440 with a stationary camera and frozen physics, four 7.5-second samples alternated between two buffer sizes in an A–B–B–A order. The 1764×992 buffer ran at 35 and 31.3 FPS. The 1235×695 buffer ran at 39.4 and 43.9 FPS. The same samples in the previous build gave 30.5 and 23.8 FPS at 1764×992 and 38.6 and 28.2 FPS at 1235×695. Lowering pixel cost helped on the software renderer, with substantial run-to-run variation.

A separate check resized a stationary race from 2560×1440 to 1280×720 and back. The player's projection remained centered horizontally, the map stayed visible and clicking the camera button changed the view at each size.

## Limits

The desktop runs fell short of 60 FPS. Emulated phones averaged above 30 FPS in both orientations, with occasional long stalls. The new 100% and previous 75% camera projected the grid at the same initial scale at all four viewport sizes.

Shared CPU activity, AI traffic and adaptive resolution varied between runs. The 2560×1440 desktop case was repeated in reverse build order. Neither the pair of desktop samples nor the other single-run comparisons can isolate the cost of the interface. These tests cover local multiplayer and emulated touch. Physical iPhone Safari, GPU-accelerated browsers, WAN latency and sustained device heating remain unmeasured. See the [DFE performance guide](../../../docs/3d-game-performance.md).
