# Pod racing performance

The reference build is `56b3433`. The updated build adds four pod models and the new circuits. The comparison uses the same Monaco room setup on both builds. Shard Canyon is new, so only the updated build has results there.

## Test conditions

Each private room had four human seats and 18 AI opponents. One player ran headless Chromium 141.0.7390.0 with software Canvas 2D and GPU acceleration disabled. Three scripted WebSocket clients drove the other pods. The server ran Node 24.24.0 on the same shared Linux host with an AMD EPYC 9V74 CPU and nine logical CPUs available. The animation clock ran at 60 Hz. Desktop DPR was 1. The two touch viewports used DPR 3.

The browser drove a standard pod on Basic damage with the Angled camera, 100% zoom and audio off. The updated player seats used Vector. Scripted inputs targeted the road center and up to 28 m/s for the rendered player. The other human seats targeted 16–20 m/s. Each foreground sample lasted 30 seconds after a 3.5-second warm-up from lights out. Progress is the furthest the player advanced during that sample. Several samples ran alongside other browser checks. Traffic, automatic resolution and CPU load varied, so a single comparison cannot isolate the cost of the pod changes.

## Render timing

Frame intervals come from the browser animation clock. All timings are in milliseconds. The buffer column lists each distinct width and height observed during the sample. Auto adjusts the internal resolution independently of the HUD.

| Build | Course | CSS viewport | Detail | Scene buffers in px | Progress m | FPS | Frame p50 / p95 / worst |
|---|---|---|---|---|---:|---:|---:|
| Before | Monaco | 2560×1440 | Auto | 1764×992, 1528×859 | 551 | 43.9 | 16.7 / 33.4 / 150.0 |
| Updated | Monaco | 2560×1440 | Auto | 1764×992, 1528×859, 1323×744, 1146×644, 1218×685 | 552 | 44.2 | 16.7 / 49.9 / 333.4 |
| Before | Monaco | 1280×720 | Auto | 1280×720 | 552 | 55.3 | 16.7 / 33.3 / 83.3 |
| Updated | Monaco | 1280×720 | Auto | 1280×720 | 551 | 51.4 | 16.7 / 33.4 / 149.9 |
| Before | Monaco | 428×926 | Auto | 899×1946, 779×1685, 828×1791, 880×1904, 762×1649 | 550 | 44.7 | 16.7 / 33.4 / 100.1 |
| Updated | Monaco | 428×926 | Auto | 899×1946, 779×1685, 828×1791 | 551 | 43.9 | 16.7 / 33.4 / 116.7 |
| Before | Monaco | 926×428 | Auto | 1685×779, 1459×675 | 551 | 46.0 | 16.7 / 33.4 / 233.3 |
| Updated | Monaco | 926×428 | Auto | 1946×899, 1685×779 | 551 | 43.5 | 16.7 / 33.4 / 100.1 |
| Before | Monaco | 1280×720 | Low | 1108×623 | 552 | 56.4 | 16.7 / 16.8 / 166.7 |
| Updated | Monaco | 1280×720 | Low | 1108×623 | 551 | 55.3 | 16.7 / 16.8 / 216.6 |
| Updated | Shard Canyon | 2560×1440 | Auto | 1323×744 | 545 | 50.8 | 16.7 / 33.4 / 116.7 |
| Updated | Shard Canyon | 428×926 | Auto | 675×1459, 717×1551 | 543 | 49.4 | 16.7 / 33.4 / 100.0 |
| Updated | Shard Canyon | 926×428 | Auto | 1946×899, 1685×779 | 546 | 45.2 | 16.7 / 33.4 / 116.6 |

The updated touch samples averaged 43.5–49.4 FPS. All met the initial 30 FPS target. The updated desktop samples averaged 44.2–55.3 FPS. None met the 60 FPS target. The largest updated frame interval was 333.4 ms. At 2560×1440 on Monaco, average FPS was similar across builds, but the updated run used a lower minimum draw resolution and its p95 frame interval rose from 33.4 to 49.9 ms.

A separate fixed-camera check froze the updated Monaco grid at 2560×1440 CSS pixels, with automatic scaling disabled and the same scenery detail. The browser alternated between two draw buffers in an A–B–B–A sequence, measuring 7.5 seconds per pass after a one-second warm-up. It averaged 37.9 FPS at 1764×992 and 44.9 FPS at 1235×695.

## Local multiplayer

The server measured simulation steps independently of rendering and serialization. The first scripted client recorded compact snapshots, received payload size and WebSocket ping round trips over loopback. Payload rates exclude transport overhead. CPU steal is the fraction of host CPU time taken by the hypervisor, from Linux `/proc/stat`.

| Build | Course | CSS viewport | Detail | Step p50 / p95 / worst ms | Snapshots/s | Ping p50 / p95 ms | Downlink kb/s | CPU steal |
|---|---|---|---|---:|---:|---:|---:|---:|
| Before | Monaco | 2560×1440 | Auto | 0.39 / 0.81 / 21.50 | 22.50 | 0.21 / 1.21 | 274.7 | 3.1% |
| Updated | Monaco | 2560×1440 | Auto | 0.43 / 1.10 / 46.82 | 22.27 | 0.19 / 1.32 | 269.3 | 2.6% |
| Before | Monaco | 1280×720 | Auto | 0.44 / 0.88 / 6.89 | 22.50 | 0.20 / 0.87 | 273.6 | 2.1% |
| Updated | Monaco | 1280×720 | Auto | 0.48 / 1.27 / 28.08 | 22.51 | 0.22 / 0.82 | 268.6 | 3.2% |
| Before | Monaco | 428×926 | Auto | 0.41 / 0.85 / 17.25 | 22.50 | 0.18 / 0.86 | 274.1 | 2.1% |
| Updated | Monaco | 428×926 | Auto | 0.46 / 0.92 / 30.16 | 22.50 | 0.19 / 0.94 | 269.9 | 2.8% |
| Before | Monaco | 926×428 | Auto | 0.46 / 1.46 / 61.64 | 22.43 | 0.22 / 1.32 | 273.8 | 5.7% |
| Updated | Monaco | 926×428 | Auto | 0.44 / 0.89 / 21.70 | 22.50 | 0.19 / 0.82 | 269.7 | 3.9% |
| Before | Monaco | 1280×720 | Low | 0.43 / 1.02 / 44.26 | 22.28 | 0.19 / 0.80 | 277.5 | 3.3% |
| Updated | Monaco | 1280×720 | Low | 0.43 / 1.07 / 48.05 | 22.43 | 0.17 / 1.12 | 268.1 | 3.7% |
| Updated | Shard Canyon | 2560×1440 | Auto | 0.44 / 0.81 / 15.19 | 22.50 | 0.18 / 0.98 | 278.5 | 4.1% |
| Updated | Shard Canyon | 428×926 | Auto | 0.47 / 1.06 / 21.46 | 22.50 | 0.21 / 1.14 | 277.2 | 4.1% |
| Updated | Shard Canyon | 926×428 | Auto | 0.44 / 0.88 / 15.64 | 22.50 | 0.19 / 1.70 | 277.6 | 3.1% |

The updated server delivered 22.27–22.51 snapshots/s. The largest p95 step time was 1.27 ms against the 11.1 ms simulation budget at 90 Hz. All samples stayed connected and produced no script errors.

## Display checks and limits

Separate resize checks covered Monaco and Shard Canyon. The desktop viewport changed from 2560×1440 to 1280×720 and back. The camera button stayed aligned with mouse input. The touch viewport rotated from 428×926 to 926×428 and back. Holding steering while sliding between accelerator and brake worked at each size. The map remained visible and the pod stayed at its projected position in both Auto and Low.

Each row represents one run on a shared host during development. The measured section covered the opening half kilometer of racing after warm-up. Phone dimensions and touch events were emulated. Physical phones, accelerated graphics, mobile network delays and hosted server performance need separate measurements.
