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
