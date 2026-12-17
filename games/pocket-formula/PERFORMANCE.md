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

## Racing two karts in a full room

Headless Chromium 141.0.7390.0 on Linux, AMD EPYC 9V74 80-Core Processor, Node v24.24.0. Canvas 2D with software rasterization and compositing, GPU disabled. Three logical CPUs per test with concurrent cases. CPU time was shared with other tests, particularly during the first two Formula samples (1440p and portrait). Each sample covers 30 seconds of focused gameplay after 4.5 seconds of warm-up on the route. Desktop DPR 1 and touch emulation DPR 3. Default kart chase camera, Auto graphics unless marked compat, which uses Low.

On Medium damage, the Indianapolis room started on foot with a browser host, one scripted WebSocket guest and 20 Formula or 31 Stock AI cars. The two karts accelerated and braked along the start straight and sounded their horns. The browser used keys or emulated touch. State frequency and ping measure a local peer over loopback. Device and network performance may differ.

| Series | CSS px | Scene buffer in px | FPS | Frame p50 / p95 / worst ms | Host p50 / p95 ms | State Hz | RTT p50 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Formula | 2560×1440 | 1146×644, 1099×618 | 37.6 | 16.7 / 50.0 / 233.3 | 0.44 / 2.27 | 22.11 | 0.35 |
| Formula | 1280×720 | 1280×720, 1146×644, 1218×685 | 44.7 | 16.7 / 33.4 / 250.1 | 0.42 / 1.67 | 22.36 | 0.31 |
| Formula | 428×926 | 584×1264, 561×1213 | 43.1 | 16.7 / 33.4 / 233.2 | 0.44 / 2.44 | 22.05 | 0.36 |
| Formula | 926×428 | 1459×675, 1264×584, 1343×621 | 45.8 | 16.7 / 33.4 / 133.4 | 0.40 / 1.25 | 22.45 | 0.32 |
| Formula | 1280×720 compat | 1108×623 | 52.4 | 16.7 / 33.4 / 50.1 | 0.36 / 0.93 | 22.49 | 0.23 |
| Stock | 2560×1440 | 1323×744, 1146×644, 1099×618 | 42.1 | 16.7 / 33.4 / 133.4 | 0.70 / 2.83 | 22.17 | 0.30 |
| Stock | 1280×720 | 1280×720 | 42.7 | 16.7 / 33.4 / 149.9 | 0.57 / 1.68 | 22.48 | 0.28 |
| Stock | 428×926 | 675×1459, 584×1264, 621×1343 | 44.2 | 16.7 / 33.4 / 133.3 | 0.55 / 1.58 | 22.46 | 0.26 |
| Stock | 926×428 | 1459×675 | 45.5 | 16.7 / 33.4 / 216.6 | 0.55 / 1.86 | 22.40 | 0.24 |
| Stock | 1280×720 compat | 1108×623 | 51.9 | 16.7 / 33.4 / 166.5 | 0.63 / 1.86 | 22.37 | 0.26 |

Idle browser refresh reached 60 Hz. The software renderer fell short of 60 FPS on desktop. The largest single stall was 250.1 ms.

## Four connected browsers

Pocket Formula and Pocket Stock v23, headless Chromium 138.0.7204.0 on Linux, Intel Xeon Platinum 8573C and Node 24.24.0. Four foreground browser contexts and the local race server shared one machine. Each context rendered the game with software Canvas 2D and GPU acceleration disabled. The desktops used DPR 1 and the emulated phones used DPR 3. All four used Auto detail. The final seconds of the Formula sample overlapped the next room's startup.

At Indianapolis, four Formula drivers accelerated from the grid with 18 AI cars. In a separate Stock room, four drivers called karts and accelerated alongside 29 AI stock cars. Drivers released the accelerator after two seconds. The samples cover the following 30 seconds after 2.5 more seconds of warm-up. State Hz counts updates received by each browser. Ack measures the median time between sending an input and receiving a snapshot acknowledging it, including server scheduling. Closing the host's browser after each sample left the other drivers connected.

| Room | CSS px | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | --- | --- | --- |
| Formula | 2560×1440 | 1099×618 | 28.9 | 33.3 / 50.1 / 133.3 | 22.45 | 24.2 |
| Formula | 1280×720 | 1099×618 | 28.7 | 33.3 / 50.1 / 150.0 | 22.43 | 26.4 |
| Formula | 428×926 | 561×1213 | 28.8 | 33.3 / 50.1 / 150.1 | 22.44 | 27.2 |
| Formula | 926×428 | 1213×561 | 28.6 | 33.3 / 50.1 / 133.4 | 22.39 | 27.7 |
| Stock karts | 2560×1440 | 1146×644, 1099×618 | 24.7 | 33.3 / 83.4 / 283.3 | 22.36 | 26.5 |
| Stock karts | 1280×720 | 1146×644, 1099×618 | 26.1 | 33.3 / 66.7 / 316.7 | 22.35 | 31.8 |
| Stock karts | 428×926 | 584×1264, 561×1213 | 25.4 | 33.3 / 83.3 / 233.3 | 22.36 | 27.6 |
| Stock karts | 926×428 | 1264×584, 1213×561 | 26.1 | 33.3 / 83.3 / 233.3 | 22.36 | 27.1 |

Simulation step p50 / p95 was 0.263 / 0.790 ms for Formula and 0.545 / 2.152 ms for Stock. The server stayed close to its 22.5 Hz broadcast target. Rendering four views simultaneously on this CPU fell short of the 60 FPS desktop and 30 FPS mobile targets. Physical phones, desktop GPUs and real network latency require separate measurements. Earlier measurements used a single browser with scripted peers, so the frame rates are not directly comparable.

## Players-only rooms and Comets, v24

Four foreground Chromium 138.0.7204.0 contexts and the local Node 24.24.0 race server shared an Intel Xeon Platinum 8573C on Linux. Software Canvas 2D, GPU disabled, DPR 1 for desktop and DPR 3 for emulated phones. All rooms had four human slots with AI off at Indianapolis. Measurements covered 30 seconds after acceleration and at least 2.5 seconds of warm-up.

The Formula room used the ordinary grid. In Stock, all four drivers started on foot, played guitar or drums together, triggered an accent, called Comets, served balls and boosted before the sample. Each driver released the accelerator and coasted. The fourth driver stayed connected after the host left. State Hz counts server updates received. Ack is median time from sending a control to receiving its acknowledgement.

| Room and detail | CSS px | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | --- | --- | --- |
| Formula Auto | 2560×1440 | 1528×859, 1323×744, 1146×644, 1099×618 | 31.1 | 33.3 / 66.7 / 166.7 | 22.33 | 27.4 |
| Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 30.0 | 33.3 / 66.8 / 216.6 | 22.33 | 29.4 |
| Formula Auto | 428×926 | 779×1685, 675×1459, 584×1264, 561×1213 | 30.8 | 33.3 / 66.7 / 166.7 | 22.30 | 28.2 |
| Formula Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 30.8 | 33.3 / 66.8 / 283.3 | 22.31 | 27.9 |
| Stock Auto | 2560×1440 | 1099×618 | 32.4 | 33.3 / 50.1 / 383.4 | 22.45 | 31.6 |
| Stock Auto | 1280×720 | 1099×618 | 18.2 | 49.9 / 116.7 / 283.4 | 22.47 | 77.3 |
| Stock Auto | 428×926 | 561×1213 | 12.9 | 66.7 / 166.7 / 333.3 | 22.45 | 114.2 |
| Stock Auto | 926×428 | 1213×561 | 27.5 | 33.3 / 66.7 / 183.4 | 22.46 | 43.3 |
| Stock Auto repeat | 2560×1440 | 1099×618 | 21.3 | 33.4 / 100 / 400 | 22.47 | 54.9 |
| Stock Auto repeat | 1280×720 | 1099×618 | 32.6 | 33.3 / 66.6 / 399.9 | 22.42 | 37.4 |
| Stock Auto repeat | 428×926 | 584×1264, 561×1213 | 32.6 | 33.3 / 66.6 / 400 | 22.40 | 38.4 |
| Stock Auto repeat | 926×428 | 1213×561 | 20.7 | 33.4 / 100 / 416.6 | 22.50 | 55.0 |
| Stock Low | 2560×1440 | 1108×623 | 34.3 | 33.3 / 49.9 / 133.3 | 22.46 | 25.3 |
| Stock Low | 1280×720 | 1108×623 | 34.5 | 33.3 / 49.9 / 166.7 | 22.49 | 26.5 |
| Stock Low | 428×926 | 565×1222 | 34.3 | 33.3 / 50 / 116.7 | 22.48 | 27.1 |
| Stock Low | 926×428 | 1222×565 | 34.4 | 33.3 / 50 / 133.4 | 22.46 | 27.5 |

Server step p50 / p95 / worst in ms was 0.048 / 0.184 / 27.947 for Formula, 0.086 / 0.295 / 38.510 and 0.079 / 0.262 / 22.148 for Stock Auto, and 0.082 / 0.256 / 8.434 for Stock Low. The server maintained roughly 22.5 updates per second. Auto showed significant variation in which browser fell behind. Low met the 30 FPS mobile target in this run. No four-browser configuration reached 60 FPS desktop. This test cannot predict performance on physical phones or GPU-equipped desktops.

## Four musicians on foot, v25

Four players at Indianapolis with AI off. Two guitarists and two drummers tapped four distinct pads, then held two style pads and two automatic buttons for successive bars. We sampled the next 30 seconds after a 2.5-second warmup. Releasing each button restored accompaniment, then all four players put their instruments away. The fourth seat stayed connected after the host left.

The four foreground Chromium 138.0.7204.0 contexts and a local Node 24.24.0 server ran together on Linux on an Intel Xeon Platinum 8573C. Software Canvas 2D with GPU disabled. Desktop DPR 1 and emulated phone DPR 3. State Hz counts received snapshots. Ack measures median elapsed time from sending input to receiving a snapshot acknowledging that input. These figures reflect local browser and server load, excluding internet latency.

| Room and detail | CSS px | Scene buffer px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | --- | --- | --- |
| Formula Auto | 2560×1440 | 1099×618 | 32.8 | 33.3 / 50 / 183.3 | 22.36 | 24.9 |
| Formula Auto | 1280×720 | 1099×618 | 32.0 | 33.3 / 50.1 / 150.1 | 22.35 | 25.9 |
| Formula Auto | 428×926 | 561×1213 | 32.1 | 33.3 / 50 / 150 | 22.36 | 26.9 |
| Formula Auto | 926×428 | 1213×561 | 31.8 | 33.3 / 50.1 / 166.7 | 22.39 | 26.6 |
| Stock Low | 2560×1440 | 1108×623 | 35.4 | 33.3 / 33.4 / 150 | 22.42 | 26.4 |
| Stock Low | 1280×720 | 1108×623 | 35.8 | 33.3 / 33.4 / 133.3 | 22.43 | 26.7 |
| Stock Low | 428×926 | 565×1222 | 35.2 | 33.3 / 33.4 / 133.3 | 22.39 | 26.6 |
| Stock Low | 926×428 | 1222×565 | 32.5 | 33.3 / 50 / 150.1 | 22.42 | 27.0 |

Both rooms ran 2,713 simulation steps during the sample. Server step p50 / p95 / worst in ms was 0.046 / 0.199 / 118.796 for Formula and 0.056 / 0.200 / 7.251 for Stock. The worst Formula step exceeded the 11.1 ms simulation interval, and individual frames in both rooms exceeded the audio scheduling window. Long stalls can still drop notes.

Separate stereo renders in Chromium at 44.1 and 48 kHz isolated the music with other channels muted. A group of synchronized kits placed to one side initially clipped. Weighting the shared drum gain by the audible level of each kit kept sample peaks below 0.80 in the final checks. Guitar and drums reached silence at 60 m. The tests also checked left and right placement, high-frequency loss, mute and leaving the audible area.

## Stunt Park and detached gear, v26

Four foreground Chromium 138.0.7204.0 contexts on Linux, software Canvas 2D with GPU disabled. The local Node 24.24.0 race server and browsers shared an Intel Xeon Platinum 8573C. Desktop DPR 1 and emulated phone DPR 3. Each no-AI room started at Indianapolis with four live slots. After everyone entered Stunt Park, the players served, flipped into the balls, boosted, bailed out in flight and respawned. All four drove over two ramps, cleared two hoops, hit the far fence and respawned with progress intact. The fourth driver returned to the circuit.

The 30-second foreground samples started after 2.5 seconds of warmup in this split room. Formula Auto and Stock Low used the launch bay and circuit views. In Formula Low the three remaining pilots made one more full-speed run through the park, then stayed in their bays after respawning. The fourth driver stayed connected after the host left. State Hz is received snapshot rate. Ack is median time in milliseconds to receive a snapshot acknowledging an input on the local socket.

| Room and detail | CSS px | Scene buffer px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | --- | --- | --- |
| Formula Auto | 2560×1440 | 1099×618 | 33.0 | 33.3 / 50 / 150 | 22.46 | 25.6 |
| Formula Auto | 1280×720 | 1099×618 | 32.4 | 33.3 / 50 / 133.2 | 22.45 | 28.3 |
| Formula Auto | 428×926 | 561×1213 | 32.9 | 33.3 / 50 / 150 | 22.46 | 25.5 |
| Formula Auto | 926×428 | 1213×561 | 32.6 | 33.3 / 50 / 150 | 22.46 | 27.9 |
| Formula Low | 2560×1440 | 1108×623 | 32.7 | 33.3 / 50 / 133.4 | 22.49 | 27.6 |
| Formula Low | 1280×720 | 1108×623 | 31.8 | 33.3 / 50.1 / 133.4 | 22.48 | 28.7 |
| Formula Low | 428×926 | 565×1222 | 32.4 | 33.3 / 50 / 133.3 | 22.48 | 26.8 |
| Formula Low | 926×428 | 1222×565 | 32.1 | 33.3 / 50 / 216.6 | 22.48 | 27.2 |
| Stock Low | 2560×1440 | 1108×623 | 28.8 | 33.3 / 50.1 / 166.7 | 22.40 | 29.6 |
| Stock Low | 1280×720 | 1108×623 | 28.2 | 33.3 / 66.7 / 150 | 22.39 | 31.0 |
| Stock Low | 428×926 | 565×1222 | 29.9 | 33.3 / 50.1 / 150.1 | 22.43 | 28.0 |
| Stock Low | 926×428 | 1222×565 | 29.6 | 33.3 / 50.1 / 150 | 22.39 | 31.4 |

Server step p50 / p95 / worst in ms was 0.088 / 0.249 / 14.186 for Formula Auto, 0.076 / 0.225 / 10.512 for Formula Low and 0.087 / 0.276 / 10.636 for Stock Low. Each sample contained 2,707 or 2,708 steps. All rooms stayed close to 22.5 updates per second. Under four-way software rendering, desktop fell short of the 60 FPS goal. Stock also fell just below the 30 FPS mobile goal. This setup does not measure a physical phone or hardware-accelerated desktop.

Tests check joint separation, repeat impacts, ground constraints, gear bounces and both clients receiving matching poses and equipment through compact snapshots. Resting joints stop updating when motion is small. Gear data stays separate from race damage and does not add vehicle collision bodies.

## Touch cameras and road rendering, v27

Four foreground Chromium 138.0.7204.0 contexts ran against the local Node 24.24.0 race server on one Linux Intel Xeon Platinum 8573C host with software Canvas 2D and GPU disabled. Desktop contexts used DPR 1. Touch contexts used DPR 3 and reduced browser heights. In each four-human Indy room, both touch players cycled Angled, Chase and Flat on foot, in the kart, in the Comet and in Stunt Park, then rotated and returned to the circuit. Two Comets and two karts accelerated together for a 2.5-second warmup followed by 30 seconds of measurement. The portrait player drove a Comet and the landscape player drove a kart. Ack is median input to acknowledged snapshot over loopback.

| Room and detail | CSS px | Scene buffer px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | --- | --- | --- |
| Formula Auto | 2560×1440 | 1099×618 | 34.1 | 33.3 / 50 / 166.6 | 22.29 | 26.6 |
| Formula Auto | 1280×720 | 1099×618 | 32.6 | 33.3 / 50.1 / 216.7 | 22.31 | 29.3 |
| Formula Auto | 428×746 | 651×1134 → 625×1089 | 34.8 | 33.3 / 50 / 166.6 | 22.29 | 25.2 |
| Formula Auto | 926×350 | 1398×528 → 1341×507 | 34.1 | 33.3 / 50 / 200.1 | 22.28 | 26.2 |
| Stock Low | 2560×1440 | 1108×623 | 29.5 | 33.3 / 50.1 / 366.6 | 22.08 | 28.2 |
| Stock Low | 1280×720 | 1108×623 | 29.0 | 33.3 / 66.6 / 400.1 | 22.06 | 30.2 |
| Stock Low | 428×746 | 629×1097 | 31.3 | 33.3 / 50.1 / 316.7 | 21.99 | 26.3 |
| Stock Low | 926×350 | 1351×511 | 30.6 | 33.3 / 66.6 / 366.7 | 21.99 | 26.5 |

Server step p50 / p95 / worst in ms was 0.189 / 0.838 / 36.747 for Formula Auto and 0.195 / 0.861 / 71.937 for Stock Low. The shared software host showed occasional long stalls, especially during the Stock sample. These measurements include concurrent work on that machine and do not predict phone frame rates or internet latency.

Separate checks sampled 624 opaque, changing road frames across Spa, Indy and Laguna Seca at four phone sizes without creating a road pattern. At 1280×720 and 2560×1440, 40 desktop camera poses and downsampled scene hashes matched v26. Chromium checks intersected actor pixels with controls in 1,428 touch poses across three views. WebKitGTK at DPR 3 with simulated touch and safe insets covered acceleration, braking, changing views, flight and the park. Physical iPhone Safari and its GPU remain untested.
