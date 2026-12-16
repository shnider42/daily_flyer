# On foot in a full room

Headless Chromium 141.0.7390.0 on Linux, AMD EPYC 9V74, Node 24.24.0. CPU Canvas 2D, software raster and composition with GPU disabled. Three logical CPUs per game, with concurrent test cases. Each sample covers 30 seconds of focused gameplay after 4.5 seconds of warm-up on the route. Desktop DPR 1 and touch emulation DPR 3. Default Angled camera at Spa and Talladega, Chase at Circus Aurelia. Auto unless marked compat. Car compat uses Low with scanlines. Chariots compat forces its software backing canvas, which Auto also picked in portrait.

Each localhost room had one real browser and scripted WebSocket peers. Both drivers were on foot among 20 Formula or 31 Stock AI cars. The browser collected supplies, signaled yellow and dashed along the shoulder and back. At Circus Aurelia, two of eight were on foot and six raced, bashed and claimed spares. The browser ran along the outer wall, carrying a laurel and rolling. Timing uses foreground animation frame intervals, host simulation steps, snapshots received by a peer and WebSocket ping/pong over loopback. These results require follow-up on physical phones, desktop GPUs and remote networks.

| Series | CSS px | Drawing buffers in px | FPS | Frame p50 / p95 / worst ms | Host p50 / p95 ms | State Hz | RTT p50 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Formula | 2560×1440 | 1323×744, 1406×791 | 48.2 | 16.7 / 33.4 / 150.0 | 0.43 / 1.54 | 22.37 | 0.30 |
| Formula | 1280×720 | 1280×720 | 58.9 | 16.7 / 16.8 / 116.7 | 0.34 / 0.68 | 22.52 | 0.28 |
| Formula | 428×926 | 779×1685 | 44.6 | 16.7 / 33.4 / 150.0 | 0.42 / 1.30 | 22.50 | 0.29 |
| Formula | 926×428 | 1551×717, 1649×762, 1753×810, 1863×861 | 48.9 | 16.7 / 33.4 / 150.1 | 0.35 / 0.80 | 22.48 | 0.31 |
| Formula | 1280×720 compat | 1108×623 | 59.3 | 16.7 / 16.8 / 133.4 | 0.40 / 0.88 | 22.50 | 0.28 |
| Stock | 2560×1440 | 1146×644, 1218×685, 1295×728, 1121×631 | 49.6 | 16.7 / 33.4 / 166.6 | 0.78 / 2.98 | 22.38 | 0.33 |
| Stock | 1280×720 | 1280×720 | 58.9 | 16.7 / 16.8 / 66.7 | 0.57 / 1.24 | 22.49 | 0.25 |
| Stock | 428×926 | 717×1551, 762×1649, 660×1428 | 46.9 | 16.7 / 33.4 / 100.0 | 0.66 / 1.97 | 22.47 | 0.29 |
| Stock | 926×428 | 1551×717, 1649×762, 1753×810 | 51.2 | 16.7 / 33.4 / 116.7 | 0.63 / 1.36 | 22.50 | 0.36 |
| Stock | 1280×720 compat | 1108×623 | 59.2 | 16.7 / 16.8 / 66.6 | 0.71 / 2.46 | 22.48 | 0.36 |
| Chariots | 2560×1440 | 910×512, 864×486 | 40.6 | 16.7 / 50.0 / 183.4 | 0.07 / 0.17 | 22.47 | 0.37 |
| Chariots | 1280×720 | 864×486, 902×507 | 47.8 | 16.7 / 33.4 / 250.0 | 0.04 / 0.40 | 22.25 | 0.50 |
| Chariots | 428×926 | 441×953 | 36.0 | 33.2 / 49.9 / 250.0 | 0.05 / 0.24 | 22.40 | 0.37 |
| Chariots | 926×428 | 953×441, 995×460, 1039×480, 1085×501, 1133×523 | 52.6 | 16.7 / 33.3 / 116.7 | 0.05 / 0.18 | 22.53 | 0.37 |
| Chariots | 1280×720 compat | 864×486, 902×507, 942×530, 983×553 | 52.1 | 16.7 / 33.4 / 100.0 | 0.08 / 0.23 | 22.47 | 0.39 |

The default desktop target of 60 FPS was missed on this software renderer. The longest single frame was 250 ms in Chariots. These runs used the in-race dismount before the menu shortcut, camera button layout and solo ride fallback were finalized. Separate browser tests covered those changes.
