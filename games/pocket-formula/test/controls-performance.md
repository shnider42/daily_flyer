# Pocket Racing controls on the Monaco grid

The reference is `85ebc0b`. The updated version includes the controls and map changes, using their defaults at 100% zoom. These are local measurements on a shared Linux host with an Intel Xeon Platinum 8573C. Headless Chromium 141.0.7390.0 used software Canvas 2D, GPU and sound disabled, and a 60 Hz animation clock. Desktop DPR was 1. The 428×926 and 926×428 touch viewports used DPR 3. Low is the compatibility detail setting.

Each 30-second foreground sample started 3.5 seconds after lights out. The browser, Node 24.24.0 server and three scripted WebSocket peers shared three logical CPUs. A single browser drove a Formula car on the 22-vehicle Total Chaos grid, with a Stock car, a Pod, a Bike and 18 AI rivals. Scripted steering and pedal inputs followed the center line, targeting 24 m/s for the browser. All runs used the Angled camera, Basic damage and a single lap. Only one client rendered the race. The browser remained connected and reported no script errors.

## Rendering

Progress is the player's largest distance gain in each sample. In most samples the player slowed to a crawl near 160 m on the circuit. Differences in scene composition, automatic resolution changes, and shared CPU load limit comparisons. Frame times and server timings are in milliseconds.

| Build | CSS viewport | Detail | Scene buffers in px | Progress m | FPS | Frame p50 / p95 / worst |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Reference | 2560×1440 | Auto | 1099×618, 1169×657 | 221 | 49.8 | 16.7 / 33.4 / 83.4 |
| Updated | 2560×1440 | Auto | 1528×859, 1323×744, 1146×644, 1218×685, 1295×728 | 220 | 43.8 | 16.7 / 33.4 / 183.4 |
| Reference | 1280×720 | Auto | 1280×720, 1146×644, 1099×618 | 217 | 42.6 | 16.7 / 50.0 / 166.7 |
| Updated | 1280×720 | Auto | 1280×720, 1146×644, 1218×685, 1099×618, 1169×657, 1242×699 | 218 | 48.4 | 16.7 / 50.0 / 133.3 |
| Reference | 428×926 | Auto | 561×1213, 596×1289, 634×1371, 673×1457, 716×1549, 761×1646 | 229 | 42.3 | 16.7 / 50.0 / 349.9 |
| Updated | 428×926 | Auto | 779×1685, 675×1459, 717×1551, 762×1649 | 539 | 46.3 | 16.7 / 33.4 / 116.7 |
| Reference | 926×428 | Auto | 1946×899, 1685×779, 1791×828 | 220 | 44.7 | 16.7 / 33.4 / 133.3 |
| Updated | 926×428 | Auto | 1685×779, 1459×675, 1551×717, 1649×762, 1753×810, 1863×861, 1946×899 | 220 | 51.0 | 16.7 / 33.4 / 249.9 |
| Reference | 1280×720 | Low | 1108×623 | 536 | 57.6 | 16.7 / 16.8 / 116.7 |
| Updated | 1280×720 | Low | 1108×623 | 219 | 57.9 | 16.7 / 16.8 / 83.3 |

## Local server

Step timings measure the simulation alone. The first scripted peer measured incoming snapshots and WebSocket ping/pong over loopback. CPU steal is the percentage of host CPU time taken by the hypervisor, from Linux `/proc/stat`.

| Build | CSS viewport | Detail | Simulation p50 / p95 / worst | Snapshots/s | Ping p50 / p95 | CPU steal |
| --- | --- | --- | --- | ---: | --- | ---: |
| Reference | 2560×1440 | Auto | 0.79 / 3.22 / 60.48 | 22.50 | 0.17 / 1.70 | 5.5% |
| Updated | 2560×1440 | Auto | 0.75 / 3.15 / 111.70 | 22.37 | 0.16 / 2.46 | 9.1% |
| Reference | 1280×720 | Auto | 0.76 / 3.32 / 33.28 | 22.43 | 0.13 / 1.49 | 7.3% |
| Updated | 1280×720 | Auto | 0.72 / 3.26 / 35.66 | 22.49 | 0.12 / 0.80 | 8.2% |
| Reference | 428×926 | Auto | 0.89 / 5.79 / 42.46 | 22.31 | 0.17 / 8.19 | 11.5% |
| Updated | 428×926 | Auto | 0.67 / 2.34 / 39.07 | 22.50 | 0.13 / 0.77 | 4.7% |
| Reference | 926×428 | Auto | 0.86 / 3.15 / 61.53 | 22.45 | 0.14 / 1.86 | 4.6% |
| Updated | 926×428 | Auto | 0.67 / 2.02 / 30.95 | 22.49 | 0.11 / 1.31 | 3.4% |
| Reference | 1280×720 | Low | 0.79 / 2.44 / 23.76 | 22.47 | 0.13 / 0.97 | 5.1% |
| Updated | 1280×720 | Low | 0.66 / 1.79 / 13.30 | 22.44 | 0.13 / 1.79 | 3.1% |

Both updated phone orientations cleared the initial 30 FPS average target, with a worst frame of 250 ms in landscape. None of the desktop samples reached the 60 FPS target. On this shared machine, the 1440p Auto sample averaged six fewer frames per second than the reference while rendering at higher internal resolutions. Other samples held steady or improved. Single runs under changing load cannot isolate the cost of the new controls.

The simulation stayed inside its 11.1 ms per-step budget at p95. The longest step was 112 ms. All updated runs delivered at least 22.3 snapshots per second.

Physical devices, accelerated rendering, Wi-Fi latency and the hosted race server still need separate checks.
