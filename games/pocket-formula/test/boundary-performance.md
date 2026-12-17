# Outer rail in a four-player room

Headless Chromium 138.0.7204.0, software Canvas 2D, GPU and audio disabled. Four foreground clients and the Node 24.24.0 localhost race server shared one Linux Intel Xeon Platinum 8573C host. Desktop DPR 1 and emulated touch DPR 3. Angled camera, Medium damage, no AI traffic. Low tests the compatibility detail setting.

Each server placed the four runners two metres inside Indianapolis's outer rail at 400, 404, 408 and 412 m. All four opened and closed Gear by key or touch and held outward for three seconds to warm up. The next 30 seconds used scripted outward input refreshed every second and one jump request every eight seconds, starting at 0.35 s. The same inputs exercised ordinary vaults on v28 (`b8b2e4d`) and the wind launch on v29.

Across three rooms on v28, the 48 jumps alternated between 24 outward vaults and 24 return vaults, peaking at 1.48 m. On v29 all 48 jumps sent the runners outside, then the wind returned them to the track. Each client saw four simultaneous airborne drivers. Peak height reached 12 m. The landing count tracks the first touchdown of each flight.

## Browser measurements

Frame intervals use foreground animation timestamps on a 60 Hz clock. The table includes all observed scene sizes. State Hz counts snapshots received per second. Ack is the median time between sending input and receiving the matching acknowledgement over the local WebSocket.

| Run | CSS px | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| v28 Formula Auto | 2560×1440 | 1528×859, 1323×744, 1146×644, 1099×618 | 33.0 | 33.3 / 50.0 / 133.4 | 22.41 | 24.0 |
| v28 Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 32.9 | 33.3 / 50.0 / 150.0 | 22.42 | 24.2 |
| v28 Formula Auto | 428×926 | 779×1685, 675×1459, 584×1264, 561×1213 | 33.6 | 33.3 / 50.0 / 133.3 | 22.41 | 24.6 |
| v28 Formula Auto | 926×428 | 1685×779, 1459×675, 1264×584, 1213×561 | 33.6 | 33.3 / 49.9 / 150.0 | 22.43 | 23.0 |
| v28 Stock Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 31.7 | 33.3 / 50.0 / 133.2 | 22.48 | 24.7 |
| v28 Stock Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 32.4 | 33.3 / 50.0 / 216.7 | 22.49 | 23.5 |
| v28 Stock Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 31.5 | 33.3 / 50.0 / 133.2 | 22.46 | 24.4 |
| v28 Stock Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 33.6 | 33.3 / 50.0 / 133.3 | 22.49 | 22.7 |
| v28 Stock Low | 2560×1440 | 1108×623 | 33.1 | 33.3 / 50.0 / 116.7 | 22.46 | 23.7 |
| v28 Stock Low | 1280×720 | 1108×623 | 33.9 | 33.3 / 50.0 / 116.7 | 22.46 | 23.7 |
| v28 Stock Low | 428×926 | 565×1222 | 33.9 | 33.3 / 50.0 / 116.7 | 22.46 | 23.7 |
| v28 Stock Low | 926×428 | 1222×565 | 33.8 | 33.3 / 50.0 / 116.7 | 22.46 | 23.8 |
| v29 Formula Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 28.6 | 33.3 / 50.1 / 150.0 | 22.46 | 23.9 |
| v29 Formula Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 28.3 | 33.3 / 66.6 / 150.0 | 22.46 | 23.8 |
| v29 Formula Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 28.3 | 33.3 / 66.6 / 199.9 | 22.46 | 25.8 |
| v29 Formula Auto | 926×428 | 1685×779, 1459×675, 1264×584, 1213×561 | 28.0 | 33.3 / 66.7 / 199.9 | 22.46 | 25.7 |
| v29 Stock Auto | 2560×1440 | 1323×744, 1146×644, 1099×618 | 20.7 | 50.0 / 83.4 / 283.4 | 22.29 | 33.2 |
| v29 Stock Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 20.4 | 50.0 / 100.0 / 283.4 | 22.26 | 37.8 |
| v29 Stock Auto | 428×926 | 675×1459, 584×1264, 561×1213 | 19.7 | 50.0 / 100.0 / 266.7 | 22.26 | 38.0 |
| v29 Stock Auto | 926×428 | 1459×675, 1264×584, 1213×561 | 20.6 | 50.0 / 99.9 / 283.4 | 22.26 | 35.0 |
| v29 Stock Low | 2560×1440 | 1108×623 | 28.6 | 33.3 / 50.1 / 200.0 | 22.49 | 31.0 |
| v29 Stock Low | 1280×720 | 1108×623 | 28.3 | 33.3 / 66.6 / 116.7 | 22.46 | 31.8 |
| v29 Stock Low | 428×926 | 565×1222 | 28.4 | 33.3 / 66.7 / 166.6 | 22.48 | 32.4 |
| v29 Stock Low | 926×428 | 1222×565 | 28.7 | 33.3 / 66.6 / 166.7 | 22.48 | 31.1 |
| v29 repeat Stock Auto | 2560×1440 | 1528×859, 1323×744, 1146×644, 1099×618 | 37.7 | 33.2 / 33.4 / 116.7 | 22.42 | 22.6 |
| v29 repeat Stock Auto | 1280×720 | 1280×720, 1146×644, 1099×618 | 36.9 | 33.3 / 50.0 / 116.7 | 22.42 | 24.7 |
| v29 repeat Stock Auto | 428×926 | 779×1685, 675×1459, 584×1264, 561×1213 | 37.1 | 33.2 / 33.5 / 166.7 | 22.41 | 25.2 |
| v29 repeat Stock Auto | 926×428 | 1685×779, 1459×675, 1264×584, 1213×561 | 36.5 | 33.3 / 50.0 / 133.3 | 22.46 | 25.2 |

## Server measurements

| Run | Steps | Step p50 / p95 / worst ms |
| --- | ---: | ---: |
| v28 Formula Auto | 2,712 | 0.068 / 0.176 / 10.351 |
| v28 Stock Auto | 2,705 | 0.077 / 0.246 / 8.516 |
| v28 Stock Low | 2,702 | 0.070 / 0.259 / 10.603 |
| v29 Formula Auto | 2,704 | 0.117 / 0.934 / 75.031 |
| v29 Stock Auto | 2,709 | 0.160 / 1.746 / 122.330 |
| v29 Stock Low | 2,711 | 0.156 / 0.933 / 23.748 |
| v29 repeat Stock Auto | 2,706 | 0.139 / 0.765 / 20.526 |

The first Stock Auto sample on v29 overlapped the regression suite. A repeat after the suite ended added 16 launches and 16 touchdowns, bringing the total to 64 each. All clients stayed connected. No browser error or driver knockdown occurred. Server snapshots stayed near 22.5 Hz, even though some individual steps exceeded the 11.1 ms tick interval.

Desktop views fell short of the 60 FPS target. The emulated phones fell below 30 FPS on v29 in the initial runs and exceeded it in the Stock Auto repeat. The variation with host CPU load limits version comparisons. Physical phones, accelerated desktop GPUs and internet latency require separate tests.
