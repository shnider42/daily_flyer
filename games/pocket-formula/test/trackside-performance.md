# On foot in a four-player room

Four foreground contexts in headless Chromium 138.0.7204.0 shared a Linux Intel Xeon Platinum 8573C with the local Node 24.24.0 race server. Each rendered software Canvas 2D with GPU acceleration and sound disabled. Desktop DPR was 1 and touch emulation DPR was 3. Angled camera, Medium damage, Indianapolis, 22 cars in Formula and 33 in Stock. Low uses the game's compatibility detail setting.

Each driver opened and closed Gear by key or touch, then ran for three seconds before a 30-second sample. In the comparison runs, all four ran up and down the straight, alternating the yellow flag and dash. The comparison uses v27 at `e7247fc` and v28 with recovery, rockets, driver reactions and wreck avoidance.

In a separate Stock Auto rescue run, two drivers fired rockets, three players went down over the course of the sample and one player initiated a revive. The browser telemetry captured the AI car's approach and parking, the medic walking out and giving aid, and the crew returning to the car and leaving. All four clients stayed connected. This run tested active effects and multiplayer behavior and lacks a v27 equivalent.

Shared CPU load varied between samples. The initial v28 Stock Low run overlapped the automated regression suite. We repeated that run and Formula Auto to gauge variation. This setup measures four simultaneous views on one host. Physical iPhone Safari, hardware-accelerated desktop rendering and remote network conditions require separate tests.

## Browser measurements

Frame intervals use foreground animation timestamps on a 60 Hz frame clock. Buffers list each observed scene size. State Hz counts snapshots received by the browser. Ack is the median time between sending input and receiving the matching acknowledgement over the local WebSocket.

| Run | CSS px | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| v27 Formula Auto | 2560×1440 | 1528×859, 1323×744, 1146×644, 1099×618 | 30.5 | 33.3 / 50.0 / 133.4 | 22.46 | 23.7 |
| v27 Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 30.4 | 33.3 / 50.0 / 116.7 | 22.44 | 25.7 |
| v27 Formula Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 30.4 | 33.3 / 50.0 / 116.6 | 22.44 | 26.3 |
| v27 Formula Auto | 926×428 | 1685×779, 1459×675, 1264×584, 1213×561 | 30.2 | 33.3 / 50.0 / 133.3 | 22.44 | 26.7 |
| v27 Stock Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 24.7 | 33.4 / 83.3 / 350.0 | 22.36 | 28.5 |
| v27 Stock Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 25.1 | 33.3 / 83.3 / 333.4 | 22.39 | 26.8 |
| v27 Stock Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 23.9 | 33.4 / 83.3 / 333.4 | 22.38 | 30.1 |
| v27 Stock Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 25.3 | 33.3 / 83.3 / 333.4 | 22.34 | 27.5 |
| v27 Stock Low | 2560×1440 | 1108×623 | 28.3 | 33.3 / 66.7 / 300.0 | 22.36 | 26.0 |
| v27 Stock Low | 1280×720 | 1108×623 | 29.0 | 33.3 / 66.7 / 283.3 | 22.36 | 27.8 |
| v27 Stock Low | 428×926 | 565×1222 | 27.5 | 33.3 / 66.8 / 416.7 | 22.38 | 26.8 |
| v27 Stock Low | 926×428 | 1222×565 | 28.8 | 33.3 / 66.7 / 300.0 | 22.36 | 25.9 |
| v28 Stock Auto rescue | 2560×1440 | 1323×744, 1146×644, 1099×618 | 29.2 | 33.3 / 66.7 / 150.0 | 22.48 | 27.5 |
| v28 Stock Auto rescue | 1280×720 | 1280×720, 1146×644, 1099×618 | 29.8 | 33.3 / 66.7 / 150.0 | 22.49 | 27.7 |
| v28 Stock Auto rescue | 428×926 | 675×1459, 584×1264, 561×1213 | 28.4 | 33.3 / 66.7 / 233.3 | 22.44 | 29.0 |
| v28 Stock Auto rescue | 926×428 | 1459×675, 1264×584, 1213×561 | 28.8 | 33.3 / 66.7 / 200.0 | 22.49 | 28.5 |
| v28 Formula Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 24.9 | 33.4 / 66.6 / 133.4 | 22.40 | 24.3 |
| v28 Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 24.2 | 33.4 / 66.7 / 183.4 | 22.36 | 24.7 |
| v28 Formula Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 24.7 | 33.4 / 66.7 / 149.9 | 22.39 | 27.8 |
| v28 Formula Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 24.8 | 33.4 / 66.7 / 150.0 | 22.36 | 24.0 |
| v28 Stock Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 25.0 | 33.3 / 66.7 / 350.0 | 22.36 | 26.4 |
| v28 Stock Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 24.5 | 33.3 / 83.3 / 283.3 | 22.37 | 24.6 |
| v28 Stock Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 24.4 | 33.4 / 83.3 / 366.7 | 22.36 | 27.0 |
| v28 Stock Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 24.2 | 33.4 / 83.3 / 266.7 | 22.38 | 25.5 |
| v28 Stock Low | 2560×1440 | 1108×623 | 12.3 | 66.7 / 166.6 / 483.4 | 21.86 | 47.0 |
| v28 Stock Low | 1280×720 | 1108×623 | 11.2 | 66.7 / 200.0 / 566.6 | 21.83 | 53.8 |
| v28 Stock Low | 428×926 | 565×1222 | 11.1 | 83.2 / 183.3 / 616.7 | 21.92 | 53.5 |
| v28 Stock Low | 926×428 | 1222×565 | 10.8 | 83.3 / 216.7 / 616.6 | 21.86 | 50.5 |
| v28 repeat Stock Low | 2560×1440 | 1108×623 | 29.9 | 33.3 / 50.0 / 133.3 | 22.44 | 25.8 |
| v28 repeat Stock Low | 1280×720 | 1108×623 | 29.7 | 33.3 / 50.0 / 133.3 | 22.49 | 25.1 |
| v28 repeat Stock Low | 428×926 | 565×1222 | 29.4 | 33.3 / 50.0 / 133.3 | 22.44 | 25.5 |
| v28 repeat Stock Low | 926×428 | 1222×565 | 29.6 | 33.3 / 50.0 / 133.3 | 22.44 | 23.6 |
| v28 repeat Formula Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 29.6 | 33.3 / 50.1 / 166.6 | 22.49 | 25.3 |
| v28 repeat Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 30.1 | 33.3 / 50.1 / 200.0 | 22.49 | 25.0 |
| v28 repeat Formula Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 29.2 | 33.3 / 66.6 / 166.6 | 22.48 | 25.3 |
| v28 repeat Formula Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 30.0 | 33.3 / 50.1 / 216.7 | 22.50 | 25.0 |

## Server measurements

| Run | Steps | Step p50 / p95 / worst ms |
| --- | ---: | ---: |
| v27 Formula Auto | 2,705 | 0.305 / 0.712 / 13.464 |
| v27 Stock Auto | 2,709 | 0.559 / 2.459 / 81.598 |
| v27 Stock Low | 2,705 | 0.588 / 1.883 / 125.038 |
| v28 Stock Auto rescue | 2,710 | 0.588 / 2.304 / 97.920 |
| v28 Formula Auto | 2,707 | 0.296 / 0.909 / 71.478 |
| v28 Stock Auto | 2,712 | 0.560 / 1.910 / 73.590 |
| v28 Stock Low | 2,723 | 0.687 / 4.753 / 118.834 |
| v28 repeat Stock Low | 2,706 | 0.452 / 1.241 / 31.183 |
| v28 repeat Formula Auto | 2,707 | 0.282 / 0.824 / 10.672 |

The repeat runs came close to the v27 desktop results and the race server's target of 22.5 snapshots per second. Rendering four views together missed the 60 FPS desktop target. The phone views were near or below 30 FPS in the repeats. During Stock rescue both phone views fell below that target. The slowest frame took 617 ms under concurrent test load. Repeating Stock Low after that load subsided reduced the worst frame to 133 ms. Even though the simulation generally fit within each 11.1 ms tick, individual server stalls exceeded that interval. These runs cannot isolate a small performance change from variation in host load.
