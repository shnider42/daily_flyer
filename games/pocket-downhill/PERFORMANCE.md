# Pocket Downhill 1.0.0 renderer benchmark

Each case ran in a visible tab for at least 30 seconds after a 10-second warm-up. Auto quality, chase camera and a recorded Brienz Pass descent from 97 to 480 m with two slides were identical across cases. Buffer sizes show the start and end of measurement.

Headless Chromium 158.0.8127.0 on Linux used an Intel Xeon Platinum 8573C. WebGL 2 ran through ANGLE and SwiftShader on the CPU. The compatibility run directly selected Canvas 2D. The two phone layouts used mobile viewport emulation.

| Renderer | CSS viewport | DPR | Drawing buffer | FPS | Frame p50 / p95 (ms) | Three longest frames (ms) | JS draw p50 / p95 (ms) |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| WebGL 2 | 1280×720 | 1 | 1072×603 → 794×446 | 6.2 | 133.3 / 350.0 | 616.6, 583.4, 516.7 | 1.1 / 10.5 |
| WebGL 2 | 2560×1440 | 1 | 1429×804 → 794×446 | 6.4 | 133.4 / 366.7 | 633.3, 499.9, 466.7 | 0.9 / 15.0 |
| WebGL 2 | 390×844 | 3 | 728×1577 → 405×876 | 6.7 | 116.6 / 366.7 | 1633.3, 833.4, 783.3 | 0.8 / 11.4 |
| WebGL 2 | 844×390 | 3 | 1577×728 → 876×405 | 3.9 | 233.3 / 566.6 | 850.0, 683.3, 650.0 | 1.0 / 34.2 |
| Initial Canvas 2D | 390×844 | 3 | 644×1395 | 7.4 | 16.7 / 33.4 | 4333.2, 4299.9, 3949.8 | 3.3 / 21.5 |
| Initial Canvas 2D repeat | 390×844 | 3 | 644×1395 | 12.5 | 16.7 / 16.8 | 1583.2, 1533.3, 1516.6 | 2.5 / 3.8 |
| Final Canvas 2D | 390×844 | 3 | 743×1610 → 543×1176 | 39.7 | 16.7 / 33.5 | 166.8, 116.7, 116.6 | 3.4 / 6.7 |

The original Canvas path stalled repeatedly while rendering software frames. Requesting CPU-backed Canvas 2D buffers brought the measured run above the 30 FPS mobile target. Auto now chooses the lightweight renderer when it recognizes SwiftShader or similar software rendering. The WebGL samples lasted 30.0–30.2 seconds. Host load and buffer adaptation can affect comparisons.

Frame times use foreground requestAnimationFrame intervals. JS draw timings measure the synchronous call, which excludes deferred rendering and compositing. The harness omitted the HUD, sound, inputs and live physics. The [repository targets](https://github.com/shnider42/daily_flyer/blob/master/docs/3d-game-performance.md) are 60 FPS for desktop and 30 FPS for mobile compatibility. Check sustained frame pacing, touch targets and readability on physical phones and a GPU-backed desktop before drawing conclusions about device performance.


## Whole-game check

In a separate 30-second foreground run after a 10-second warm-up, the released Auto path on the same Chromium host chose Canvas 2D. The emulated portrait viewport was 430×932 at DPR 3. The drawing buffer moved from 401×871 to 372×806 and ended at 390×845. A coast down Brienz Pass with live simulation, a fall, recovery, touch HUD and audio enabled averaged 41.6 FPS. Median and 95th percentile frame intervals were 16.7 ms and 50 ms. The longest three were 383.4, 166.6 and 166.6 ms. This test used default steering assist and no steering input. Physical device measurements remain outstanding.

## Manual push and speed pass

Whole-game Auto test in headless Chromium 158.0.8127.0 on the same Linux CPU environment. Each visible tab followed the start of Brienz Pass for 30 seconds of wall time after a 4-second warm-up with E held to repeat kicks. The software GPU triggered Canvas 2D. The two phone layouts used mobile and touch emulation. Some runs shared host resources with other tests.

| CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
| --- | ---: | --- | ---: | ---: | ---: |
| 430×932 | 3 | 644×1396 → 372×806 | 22.8 | 16.7 / 166.7 | 700.0, 350.0, 349.9 |
| 932×430 | 3 | 1396×644 → 806×372 | 24.2 | 16.7 / 150.0 | 766.6, 766.6, 466.6 |
| 1280×720 | 1 | 1264×711 → 730×410 | 35.3 | 16.7 / 116.7 | 499.8, 366.6, 333.4 |
| 2560×1440 | 1 | 1264×711 | 12.3 | 16.7 / 783.3 | 1533.3, 1183.3, 1016.7 |

These runs fell below the targets, particularly at 1440p. Long frames can slow the simulation because it bounds catch-up time. This exercise differs from the original coasting and renderer-only tests. It cannot establish a frame-rate change or predict hardware performance. The camera and audio changes target perceived speed at the same road speed. On-device frame pacing still needs a physical phone and desktop GPU.

## The Plunge

Each tab ran the full game in the foreground for 30 seconds after a four-second warm-up. The rider held Tuck from the start with no steering, then selected Get up here at the first fall prompt if reached. Headless Chromium 158.0.8127.0 on Linux used the Xeon Platinum 8573C host and SwiftShader. Auto selected Canvas 2D and adaptive resolution with the default chase camera. Both phone layouts used touch emulation. Buffer sizes show the start and end of the measurement period.

| CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
| --- | ---: | --- | ---: | ---: | ---: |
| 2560×1440 | 1 | 1080×607 → 730×410 | 13.3 | 16.7 / 749.9 | 1016.6, 1016.6, 999.9 |
| 430×932 | 3 | 644×1396 → 372×806 | 34.9 | 16.7 / 66.7 | 299.9, 216.7, 150.0 |
| 932×430 | 3 | 1396×644 → 806×372 | 33.5 | 16.7 / 83.3 | 266.6, 266.6, 216.6 |
| 1280×720 | 1 | 1264×711 → 1080×607 | 36.3 | 16.7 / 116.6 | 433.3, 316.6, 283.3 |

Repeated stalls longer than 450 ms previously reset the resolution adjustment window. During an earlier test at 2560×1440 the buffer stayed at 1264×711 for the entire sample and averaged 11.7 FPS. The new sampler lets resolution step down through repeated stalls. Long frames remain a limitation in this software environment, particularly at 1440p. A capped simulation step limits how far the board can travel after a stall, so elapsed game time can lag wall time. These results do not establish hardware performance on iPhone or desktop GPUs.

## Cornering and slide timing

Each tab ran the full game in the foreground for 30 seconds after a four-second warm-up. On The Plunge, the rider held Tuck with no steering and used Slide at 5.5–6.0 and 8.0–10.5 seconds on the in-game timer. The test selected Get up here if a fall occurred. Headless Chromium 158.0.8127.0 on Linux used the Xeon Platinum 8573C host and SwiftShader. Auto selected Canvas 2D and adaptive resolution with the default chase camera. Both phone layouts used touch emulation. Buffer sizes show the start and end of the measurement period.

| CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
| --- | ---: | --- | ---: | ---: | ---: |
| 2560×1440 | 1 | 1264×711 → 730×410 | 15.3 | 16.7 / 666.6 | 766.7, 766.6, 750.0 |
| 430×932 | 3 | 644×1396 → 372×806 | 36.2 | 16.7 / 66.6 | 183.3, 166.7, 150.0 |
| 932×430 | 3 | 1396×644 → 806×372 | 36.6 | 16.7 / 66.7 | 216.7, 183.4, 183.3 |
| 1280×720 | 1 | 1264×711 → 1080×607 | 41.7 | 16.7 / 83.3 | 533.3, 216.7, 216.7 |

Some runs shared the host with UI tests. The 1440p profile still shows long stalls when using software rendering. Physical phone and GPU performance remain unmeasured.

## Extreme descents

Each viewport ran the game in a foreground tab for 30 seconds after a four-second warm-up. The rider held Tuck without steering and held Slide from 8 to 12.5 seconds on the game clock. The game used the default chase camera, automatic recovery and adaptive resolution. Buffer sizes show the first and last measured size. Chromium 158.0.8127.0 on Linux ran headless on a Xeon Platinum 8573C host. Auto detected SwiftShader and selected Canvas 2D. The phone layouts used mobile viewport and touch emulation.

| Mountain | CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
| --- | --- | ---: | --- | ---: | ---: | ---: |
| Olympus | 2560×1440 | 1 | 1264×711 → 730×410 | 23.4 | 16.7 / 283.3 | 1516.6, 949.9, 666.6 |
| Everest | 430×932 | 3 | 644×1396 → 635×1376 | 48.6 | 16.7 / 33.4 | 249.9, 216.6, 216.6 |
| Vesuvius | 932×430 | 3 | 1396×644 → 1536×708 | 52.0 | 16.7 / 33.3 | 216.7, 183.3, 166.7 |
| Olympus | 1280×720 | 1 | 1264×711 → 1280×720 | 44.8 | 16.7 / 33.3 | 333.3, 266.6, 233.4 |

In the initial pass the Everest portrait run averaged 26.2 FPS with a p95 of 100 ms. A separate repeat without other UI tests averaged 25.2 FPS with a p95 of 133.3 ms. Giving the canvas, HUD and frequently changing instruments independent compositing hints raised that test to 50.3 FPS with a p95 of 33.3 ms. The table above uses the final style sheet on all four layouts. The measurements include the game clock, controls, sound, physics, crashes and recovery as they occurred. They reflect software rendering on this host. Testing on a physical phone and desktop GPU remains outstanding.

Both phone layouts exceeded 30 FPS on average. Both desktop layouts fell short of 60 FPS. At 1440p the clock reached only 19.74 seconds during 34 seconds of elapsed time because the simulation limits catch-up after long stalls.

## Pack racing

For each viewport, a foreground Prism Skyway race ran for 30 seconds after a four-second warm-up. Six Sport rivals used seed 732. The rider held Tuck without steering and held Slide between 7 and 10.5 seconds on the game clock. The run used the chase camera, live HUD, audio, crashes, automatic recovery and adaptive resolution. Buffer sizes show the start and end of measurement.

Chromium 158.0.8127.0 ran headless on a Linux host with an Intel Xeon Platinum 8573C. Auto detected SwiftShader and selected Canvas 2D. The two phone layouts used mobile viewport and touch emulation.

| Course | CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) |
| --- | --- | ---: | --- | ---: | ---: | ---: |
| Prism Skyway | 2560×1440 | 1 | 1264×711 → 730×410 | 26.5 | 16.7 / 216.7 | 1099.9, 1049.9, 916.6 |
| Prism Skyway | 430×932 | 3 | 644×1396 → 675×1464 | 52.4 | 16.7 / 33.3 | 150.0, 133.2, 116.7 |
| Prism Skyway | 932×430 | 3 | 1396×644 → 1612×744 | 54.9 | 16.7 / 16.8 | 150.0, 133.4, 133.3 |
| Prism Skyway | 1280×720 | 1 | 1264×711 | 47.0 | 16.7 / 33.4 | 216.5, 166.8, 166.7 |

The first 1440p test averaged 11.8 FPS with other browser tests running. The table shows a separate run without concurrent browser tests. At 1440p the longest stall still exceeded one second and the game clock reached 23.26 seconds over 34 seconds of wall time. The game limits simulation catch-up after a stall. These measurements describe software rendering on this host. Physical phone and desktop GPU performance remain unmeasured.

## Pocket Downhill 1.0.0 with uphill traffic and crash effects

For each viewport, a foreground Prism Skyway race ran for 30 seconds after a four-second warm-up. Six Sport rivals used seed 732 with uphill traffic enabled. The camera and inputs match the previous pack race check. Crash outcomes use the normal independent random rolls. The rider held Tuck without steering and held Slide between 7 and 10.5 seconds on the game clock. The run used the chase camera, live HUD, audio, crashes, automatic recovery and adaptive resolution. Buffer sizes show the start and end of measurement.

Chromium 158.0.8127.0 ran headless on a Linux host with an Intel Xeon Platinum 8573C. Auto detected SwiftShader and selected Canvas 2D. The two phone layouts used mobile viewport and touch emulation.

| Course | CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) | Approaches / falls |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Prism Skyway | 2560×1440 | 1 | 1080×607 → 730×410 | 15.5 | 33.3 / 350.0 | 1466.7, 1399.9, 949.9 | 3 / 1 |
| Prism Skyway | 430×932 | 3 | 550×1193 → 517×1121 | 47.1 | 16.7 / 33.4 | 250.1, 183.3, 183.3 | 5 / 1 |
| Prism Skyway | 932×430 | 3 | 1193×550 → 1019×470 | 48.8 | 16.7 / 33.4 | 116.7, 116.7, 100.0 | 5 / 1 |
| Prism Skyway | 1280×720 | 1 | 1080×607 → 968×544 | 46.4 | 16.7 / 33.4 | 300.0, 166.7, 133.3 | 5 / 1 |
| Prism Skyway (repeat) | 2560×1440 | 1 | 1080×607 → 730×410 | 19.4 | 16.7 / 350.0 | 1400.0, 1183.3, 616.8 | 4 / 1 |

The build tests overlapped the first seconds of the 1440p sample. I repeated that layout after all other browser and build tests had finished. Approaches count new oncoming warnings. Falls count rider wipeouts. Both counts include warm-up. The software renderer targets a 60 Hz display and caps physics catch-up after long stalls. These results do not measure a physical phone or desktop GPU. Crash Lab, a separate practice mode, was tested on both Canvas 2D and WebGL 2.

Both mobile layouts cleared the 30 FPS compatibility target on average. Both desktop sizes fell short of 60 FPS. The 1440p repeat still had a 1.4 second stall and the game clock reached 20.61 seconds over 34 seconds of elapsed time.

## Pocket Downhill 1.0.0 with five new courses and crosswinds

For each viewport, a foreground Storm Chaser race ran for 30 seconds after a four-second warm-up. Six Sport rivals used seed 732 with uphill traffic enabled. The camera and inputs match the previous pack race check. Crash outcomes use the normal independent random rolls. The rider held Tuck without steering and held Slide between 7 and 10.5 seconds on the game clock. The run used the chase camera, live HUD, audio, crashes, automatic recovery and adaptive resolution. Buffer sizes show the start and end of measurement.

Chromium 158.0.8127.0 ran headless on a Linux host with an Intel Xeon Platinum 8573C. Auto detected SwiftShader and selected Canvas 2D. The two phone layouts used mobile viewport and touch emulation.

| Course | CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) | Approaches / falls |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Storm Chaser | 2560×1440 | 1 | 1080×607 → 730×410 | 29.4 | 16.7 / 250.0 | 533.3, 483.3, 416.6 | 4 / 1 |
| Storm Chaser | 430×932 | 3 | 644×1396 → 743×1611 | 53.2 | 16.7 / 33.3 | 133.4, 116.7, 116.6 | 7 / 1 |
| Storm Chaser | 932×430 | 3 | 1396×644 → 1612×744 | 56.1 | 16.7 / 16.8 | 183.4, 150.1, 150.0 | 6 / 1 |
| Storm Chaser | 1280×720 | 1 | 1264×711 → 1280×720 | 45.1 | 16.7 / 33.4 | 333.3, 300.0, 283.3 | 6 / 1 |

Approaches count new oncoming warnings. Falls count rider wipeouts. Both counts include warm-up. The software renderer targets a 60 Hz display and caps physics catch-up after long stalls. These results do not measure a physical phone or desktop GPU. All five new maps were also checked visually on Canvas 2D and WebGL 2.

Both simulated phone layouts averaged above the 30 FPS compatibility target. Both desktop sizes fell short of 60 FPS. At 1440p, the game clock reached 25.42 seconds in 34 seconds of elapsed time. The longest frame took 533 ms. The last changes to the course browser and the timing of passing scenery sounds were made after the measurements.

## Pocket Downhill 1.0.0 with manual bails

Each foreground run on Storm Chaser used a four-second warm-up followed by a 30-second measurement. Six Sport rivals used seed 732, with uphill traffic, the chase camera, audio, live HUD and adaptive resolution enabled. The rider held Tuck without steering, pressed B to bail at six seconds on the race clock, and used R to get up about four game seconds after each fall. The rider tucked again after each recovery. Impact results varied with the normal random rolls. Automatic recovery was off.

Headless Chromium 158.0.8127.0 ran on Linux with an AMD EPYC 9V74 80-Core Processor. Auto detected a software GPU and used Canvas 2D. Phone sizes used touch and mobile viewport emulation. Buffer sizes show the start and end of measurement. Approaches count new oncoming warnings and falls include the deliberate bail. Both counts include warm-up.

| Course | CSS viewport | DPR | Drawing buffer | Average FPS | Frame p50 / p95 (ms) | Three longest frames (ms) | Approaches / falls |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| Storm Chaser | 2560×1440 | 1 | 1264×711 → 730×410 | 29.0 | 16.7 / 116.7 | 500.0, 499.9, 483.3 | 5 / 3 |
| Storm Chaser | 430×932 | 3 | 644×1396 → 743×1611 | 54.3 | 16.7 / 33.3 | 116.7, 100.1, 99.9 | 5 / 4 |
| Storm Chaser | 932×430 | 3 | 1396×644 → 1612×744 | 54.0 | 16.7 / 33.3 | 100.1, 99.9, 83.3 | 6 / 4 |
| Storm Chaser | 1280×720 | 1 | 1264×711 → 1280×720 | 47.4 | 16.7 / 33.4 | 200.1, 183.3, 183.3 | 5 / 4 |

The browser used a 60 Hz frame clock. The simulation limits catch-up after long stalls. Over about 34 seconds of elapsed time, the game clock reached 24.99 seconds at 1440p and 33.91 seconds at 720p. These software-rendering checks do not measure a physical phone or a desktop GPU.

Both emulated phone layouts cleared the 30 FPS compatibility target. Both desktop layouts fell short of the 60 FPS target. The 1440p case showed significant stalls. Keyboard input drove the timed run. Separate play tests cover touch and controller bindings.
