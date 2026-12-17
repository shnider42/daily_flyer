# Vehicle theft in a four-player Total Chaos room

Headless Chromium 138.0.7204.0 on Linux with software Canvas 2D. GPU and audio disabled. Four foreground clients and a Node 24.24.0 race server shared one Intel Xeon Platinum 8573C host. Desktop DPR 1, emulated touch DPR 3, 60 Hz animation clock. Indianapolis, 12 vehicles, Angled camera, one lap, Medium damage. Each browser verified all four classes in the starting grid with three vehicles of each class. Low is the compatibility detail setting.

The v30 reference (`9a73734`) and v31 driving runs used the same steering controls. Starting in Formula, Stock, Chariot and Pod respectively, each driver followed its starting lane and targeted 68 m/s. Chariot and Pod also used boost for 1.1 seconds every six seconds. Measurement started after three seconds of driving and ran for 30 seconds. Contact and traffic varied with input timing.

## Browser measurements

Each row lists all observed internal buffers. State Hz counts received snapshots per second. Ack is the median time between sending input and receiving a snapshot acknowledging it over the local WebSocket.

| Run | CSS px | Starting ride | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| v30 Auto | 2560×1440 | Formula | 1323×744, 1146×644, 1099×618 | 6.6 | 116.7 / 333.3 / 633.4 | 20.06 | 109.1 |
| v30 Auto | 1280×720 | Stock | 1146×644, 1099×618 | 13.7 | 50.0 / 216.6 / 416.7 | 19.86 | 41.0 |
| v30 Auto | 428×926 | Chariot | 584×1264, 561×1213 | 10.9 | 50.1 / 233.4 / 733.4 | 19.82 | 55.2 |
| v30 Auto | 926×428 | Pod | 1264×584, 1213×561 | 9.8 | 83.3 / 283.3 / 583.4 | 19.76 | 49.7 |
| v30 Low | 2560×1440 | Formula | 1108×623 | 4.9 | 183.3 / 383.4 / 783.2 | 20.96 | 61.9 |
| v30 Low | 1280×720 | Stock | 1108×623 | 3.0 | 266.7 / 749.9 / 1116.6 | 20.97 | 231.6 |
| v30 Low | 428×926 | Chariot | 565×1222 | 4.5 | 183.2 / 549.9 / 950.0 | 21.02 | 106.5 |
| v30 Low | 926×428 | Pod | 1222×565 | 3.7 | 199.9 / 683.3 / 1466.5 | 21.00 | 168.2 |
| v31 Auto | 2560×1440 | Formula | 1099×618 | 15.1 | 33.4 / 216.7 / 816.6 | 21.76 | 77.6 |
| v31 Auto | 1280×720 | Stock | 1099×618 | 12.4 | 50.0 / 250.0 / 666.7 | 21.70 | 108.7 |
| v31 Auto | 428×926 | Chariot | 584×1264, 561×1213 | 17.1 | 50.0 / 133.3 / 849.9 | 22.11 | 63.9 |
| v31 Auto | 926×428 | Pod | 1459×675, 1264×584, 1213×561 | 14.4 | 50.0 / 183.3 / 416.6 | 21.80 | 83.0 |
| v31 Low | 2560×1440 | Formula | 1108×623 | 10.6 | 50.0 / 266.7 / 450.0 | 22.24 | 74.2 |
| v31 Low | 1280×720 | Stock | 1108×623 | 10.7 | 83.3 / 233.4 / 516.6 | 22.21 | 34.0 |
| v31 Low | 428×926 | Chariot | 565×1222 | 9.9 | 83.3 / 233.3 / 500.0 | 22.24 | 35.9 |
| v31 Low | 926×428 | Pod | 1222×565 | 10.6 | 83.4 / 216.7 / 350.0 | 22.26 | 31.7 |

## Server and host measurements

CPU steal measures the share of virtual CPU time taken by the hypervisor on this shared host, sampled from Linux `/proc/stat` during each run.

| Run | Steps | Step p50 / p95 / worst ms | CPU steal |
| --- | ---: | ---: | ---: |
| v30 Auto | 2,683 | 0.405 / 10.828 / 305.106 | 42.8% |
| v30 Low | 2,778 | 0.427 / 16.811 / 111.902 | 48.2% |
| v31 Auto | 2,745 | 0.406 / 10.261 / 193.393 | 47.5% |
| v31 Low | 2,729 | 0.408 / 3.986 / 82.372 | 31.1% |

All clients stayed connected without browser errors. The v30 Auto Stock car retired with chassis failure. In v31 the server delivered about 22 snapshots per second and its p95 step stayed below the 11.1 ms simulation interval. Individual steps still exceeded that budget.

All four-view driving samples missed the 60 FPS desktop and 30 FPS mobile targets. The shared host experienced substantial contention, including concurrent regression tests, and some frames stalled for over a second. The differences between runs cannot establish a change in performance from the theft logic. Physical phones, hardware-accelerated desktops and internet latency need separate checks.
