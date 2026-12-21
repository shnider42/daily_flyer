# Pocket ATV controller and graphics checks

Compared the Train Yard release at `f15a7f6` with the new graphics and sound build. Later input and brake light synchronization refinements were tested separately. The frame tests used scripted driving without an attached controller.

Headless Chromium 158.0.8127.0 on shared Linux CPU, WebGL 2 via ANGLE Vulkan SwiftShader. Red Mesa, Auto, same chase camera and scripted path for 30 foreground seconds after 5 seconds of warm-up. Each solo case has five nearby computer rivals. The socket test uses one browser host and five synthetic riders in the same page with six real connections to a local server. Parallel rendering jobs affected frame times, so the measurements are diagnostic and do not predict physical-device performance.

| CSS viewport | DPR | Build | Buffer | FPS | Median ms | p95 ms | Worst ms |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| 428×926 solo | 2 | Before | 396×858 | 19.1 | 49.1 | 102.1 | 236.6 |
| 428×926 solo | 2 | After | 396×858 | 17.2 | 56.2 | 118.0 | 268.6 |
| 926×428 solo | 2 | Before | 1356×627 → 1159×536 → 990×458 → 858×396 | 4.1 | 200.3 | 650.9 | 1458.2 |
| 926×428 solo | 2 | After | 1356×627 → 1159×536 → 990×458 → 858×396 | 13.0 | 65.9 | 177.6 | 813.5 |
| 1280×720 solo | 1 | Before | 1050×591 → 897×505 → 777×437 | 13.3 | 69.2 | 145.1 | 780.4 |
| 1280×720 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 12.6 | 72.0 | 170.1 | 753.0 |
| 2560×1440 solo | 1 | Before | 1050×591 → 897×505 → 777×437 | 5.3 | 156.5 | 402.8 | 651.2 |
| 2560×1440 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 10.2 | 89.1 | 194.9 | 608.2 |
| 926×428 online | 2 | Before | 858×396 | 9.8 | 87.9 | 211.6 | 296.3 |
| 926×428 online | 2 | After | 858×396 | 10.2 | 90.5 | 177.9 | 304.4 |

Before online, simulation step averaged 0.026 ms, median complete snapshot interval was 50.5 ms, and the last round trip was 1 ms. After online, simulation step averaged 0.014 ms, median complete snapshot interval was 50.4 ms, and the last round trip was 1 ms.

These software-rendered frame rates fell short of both performance targets. The hardware GPU, phone frame rate and vibration still need device testing. Simulated gamepad checks covered steering, camera, pedals, button reassignment, menu navigation, room-code entry and disconnect behavior. Browser audio tests used a 48 kHz mix with the train, crashes, mines and six riders.

## Classic control update measurement notes

Headless Chromium 158.0.8127.0 on a shared Linux CPU with WebGL 2 through ANGLE Vulkan SwiftShader. Each Red Mesa run used Auto resolution and the standard chase camera for 30 foreground seconds after five seconds of warmup. The same script steered the rider against five computer rivals. The multiplayer check used one host and five simulated riders in one browser page over six real local WebSocket connections. Shared CPU load varied between tests, including other browser checks. These results cannot establish a change in hardware frame rate.

| CSS viewport | DPR | Build | Internal buffer | FPS | Median ms | p95 ms | Worst ms |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| 428×926 solo | 2 | Before | 396×858 | 19.0 | 52.2 | 100.8 | 259.1 |
| 428×926 solo | 2 | After | 458×990 → 396×858 | 15.9 | 56.5 | 139.2 | 205.1 |
| 926×428 solo | 2 | Before | 1356×627 → 1159×536 → 990×458 → 858×396 | 15.0 | 62.7 | 130.0 | 543.6 |
| 926×428 solo | 2 | After | 858×396 | 11.5 | 74.7 | 185.8 | 339.1 |
| 1280×720 solo | 1 | Before | 1229×691 → 1050×591 → 897×505 → 777×437 | 13.5 | 68.8 | 151.9 | 691.2 |
| 1280×720 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 15.6 | 58.1 | 123.1 | 591.3 |
| 2560×1440 solo | 1 | Before | 777×437 | 11.6 | 80.5 | 165.5 | 331.7 |
| 2560×1440 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 11.9 | 83.7 | 159.5 | 464.4 |
| 926×428 online | 2 | Before | 858×396 | 7.7 | 124.2 | 246.6 | 315.9 |
| 926×428 online | 2 | After | 858×396 | 12.0 | 84.7 | 146.3 | 203.5 |

Before the update the mean host simulation step took 0.021 ms, the median complete snapshot interval was 50.4 ms and the final ping was 1 ms. After the update the mean host simulation step took 0.017 ms, the median complete snapshot interval was 50.3 ms and the final ping was 1 ms.

The software renderer fell below the 30 FPS phone and 60 FPS desktop targets in every case. Device testing is still needed to measure real phone and desktop GPU frame rates.

Final HUD layout and Train Yard rolling start refinements were made during the comparison. The route and 3D renderer used by the timing runs stayed the same. Separate browser checks covered the touch diamond, multi-touch flick, menu shortcuts, gamepad modifier combinations, keyboard preload and landing on the moving flatbed.

## Chaos update measurement notes

Headless Chromium 158.0.8127.0 on a shared Linux CPU with WebGL 2 through ANGLE Vulkan SwiftShader. Each Red Mesa run used Auto resolution and the standard chase camera for 30 foreground seconds after five seconds of warmup. The same script steered the rider against five computer rivals. The multiplayer check used one host and five simulated riders in one browser page over six real local WebSocket connections. Shared CPU load varied between tests, including other browser checks. These results cannot establish a change in hardware frame rate.

| CSS viewport | DPR | Build | Internal buffer | FPS | Median ms | p95 ms | Worst ms |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: |
| 428×926 solo | 2 | Before | 396×858 | 22.5 | 40.9 | 77.2 | 113.1 |
| 428×926 solo | 2 | After | 396×858 | 11.0 | 85.6 | 191.9 | 334.9 |
| 926×428 solo | 2 | Before | 858×396 | 16.6 | 57.8 | 117.5 | 370.5 |
| 926×428 solo | 2 | After | 990×458 → 858×396 | 7.9 | 111.3 | 278.2 | 502.9 |
| 1280×720 solo | 1 | Before | 777×437 | 16.8 | 61.1 | 104.9 | 194.7 |
| 1280×720 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 16.2 | 59.4 | 118.2 | 465.4 |
| 2560×1440 solo | 1 | Before | 1229×691 → 1050×591 → 897×505 → 777×437 | 5.7 | 176.1 | 385.8 | 687.2 |
| 2560×1440 solo | 1 | After | 1229×691 → 1050×591 → 897×505 → 777×437 | 13.1 | 75.4 | 142.3 | 665.2 |
| 926×428 online | 2 | Before | 858×396 | 5.9 | 144.1 | 371.2 | 861.9 |
| 926×428 online | 2 | After | 858×396 | 13.7 | 75.4 | 124.1 | 197.0 |

Before the update the mean host simulation step took 0.016 ms, the median complete snapshot interval was 50.5 ms and the final ping was 2 ms. After the update the mean host simulation step took 0.016 ms, the median complete snapshot interval was 50.3 ms and the final ping was 1 ms.

The software renderer fell below the 30 FPS phone and 60 FPS desktop targets in every case. Device testing is still needed to measure real phone and desktop GPU frame rates.
