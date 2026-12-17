# Total Chaos in a four-player room

Headless Chromium 138.0.7204.0, software Canvas 2D on Linux, GPU and audio disabled. The browser and Node 24.24.0 localhost server shared an Intel Xeon Platinum 8573C host. Desktop DPR 1 and emulated touch DPR 3. All runs used Indianapolis, Angled camera, a 12-vehicle grid, one lap and Medium damage. Low tests the compatibility detail setting.

The v29 reference (`9d4e6ea`) put all 12 drivers in Formula cars. In v30 the four players picked Formula, Stock, Chariot and Pod from the lobby in that order. Each client verified a grid with three of each class, including eight AI opponents. The mixed grid changes vehicle performance, collisions and lines, so the runs compare whole modes.

Each 30-second sample began after three seconds of driving. Four foreground browser contexts followed their starting lanes, modulating gas and brake toward 68 m/s. Each issued five 1.1-second Space presses. Only Chariot and Pod sent boost inputs. In a separate one-view check, a browser drove the Formula car and three scripted WebSocket peers held full throttle with no steering. The Chariot and Pod peers also pulsed boost.

## Browser measurements

Frame intervals use foreground animation timestamps on a 60 Hz clock. Progress is the largest gain in track position during the sample. The table includes every observed scene size. State Hz counts snapshots received per second. Ack is the median time from sending input to receiving its acknowledgement over the local WebSocket.

| Run | CSS px | Ride | Progress m | Scene buffers in px | FPS | Frame p50 / p95 / worst ms | State Hz | Ack ms |
| --- | --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| v29 Formula Auto | 2560×1440 | Formula | 1902 | 1528×859, 1323×744, 1146×644, 1099×618 | 29.5 | 33.3 / 50.1 / 166.7 | 22.44 | 30.0 |
| v29 Formula Auto | 1280×720 | Formula | 1940 | 1280×720, 1146×644, 1099×618 | 30.9 | 33.3 / 50.1 / 166.7 | 22.44 | 26.8 |
| v29 Formula Auto | 428×926 | Formula | 1889 | 675×1459, 584×1264, 561×1213 | 31.8 | 33.3 / 50.1 / 166.6 | 22.42 | 27.9 |
| v29 Formula Auto | 926×428 | Formula | 1929 | 1459×675, 1264×584, 1213×561 | 30.8 | 33.3 / 66.6 / 166.6 | 22.42 | 28.8 |
| v29 Formula Low | 2560×1440 | Formula | 1888 | 1108×623 | 25.2 | 33.3 / 83.3 / 166.7 | 22.44 | 29.0 |
| v29 Formula Low | 1280×720 | Formula | 1945 | 1108×623 | 26.8 | 33.3 / 66.7 / 166.7 | 22.43 | 26.0 |
| v29 Formula Low | 428×926 | Formula | 1873 | 565×1222 | 26.6 | 33.3 / 66.7 / 133.4 | 22.46 | 27.8 |
| v29 Formula Low | 926×428 | Formula | 1943 | 1222×565 | 25.9 | 33.3 / 83.3 / 183.3 | 22.44 | 30.2 |
| v30 mixed Auto | 2560×1440 | Formula | 806 | 1146×644, 1099×618 | 32.1 | 33.3 / 50.1 / 266.6 | 22.42 | 39.5 |
| v30 mixed Auto | 1280×720 | Stock | 1524 | 1099×618 | 23.2 | 33.4 / 83.3 / 183.4 | 22.39 | 50.7 |
| v30 mixed Auto | 428×926 | Chariot | 1085 | 561×1213 | 16.4 | 50.0 / 100.1 / 183.4 | 22.43 | 64.1 |
| v30 mixed Auto | 926×428 | Pod | 693 | 1264×584, 1213×561 | 35.2 | 16.8 / 50.1 / 200.0 | 22.46 | 33.7 |
| v30 mixed Low | 2560×1440 | Formula | 1039 | 1108×623 | 24.9 | 33.4 / 66.7 / 166.6 | 22.46 | 40.2 |
| v30 mixed Low | 1280×720 | Stock | 754 | 1108×623 | 20.5 | 50.0 / 83.3 / 183.4 | 22.48 | 48.5 |
| v30 mixed Low | 428×926 | Chariot | 759 | 565×1222 | 17.7 | 50.0 / 100.0 / 216.7 | 22.46 | 54.2 |
| v30 mixed Low | 926×428 | Pod | 730 | 1222×565 | 33.2 | 33.3 / 66.6 / 150.0 | 22.46 | 32.0 |
| v30 one view Low | 1280×720 | Formula | 956 | 1108×623 | 47.9 | 16.7 / 33.4 / 116.6 | 22.52 | 33.8 |

## Server and host measurements

Steal is the share of virtual CPU time taken by the hypervisor across all nine logical CPUs, from Linux `/proc/stat` during each sample. Collection began after the v29 reference runs.

| Run | Steps | Step p50 / p95 / worst ms | CPU steal |
| --- | ---: | ---: | ---: |
| v29 Formula Auto | 2,705 | 0.253 / 1.047 / 55.536 | unmeasured |
| v29 Formula Low | 2,718 | 0.262 / 1.107 / 62.230 | unmeasured |
| v30 mixed Auto | 2,716 | 0.408 / 2.709 / 94.922 | 25.6% |
| v30 mixed Low | 2,709 | 0.390 / 2.478 / 76.036 | 22.7% |
| v30 one view Low | 2,706 | 0.375 / 1.296 / 14.341 | 7.2% |

All clients stayed connected with no browser errors. The server delivered close to 22.5 updates per second. Its p95 step remained below the 11.1 ms simulation interval, although occasional steps ran longer.

The four-view mixed runs missed the 60 FPS desktop target. The emulated landscape Pod exceeded the 30 FPS mobile target on Auto and Low. The portrait Chariot fell below it on both. Each class had a fixed viewport, so the test cannot separate vehicle cost from orientation and scene composition.

The mixed Auto room started as the final horse detail thresholds were changing. Both Low rooms used the final thresholds. Earlier runs with more detailed distant Chariots and Pods showed longer stalls. In a separate six-second solo profile of the mixed grid at 1280×720 Low, 1108×623 internal, terrain drawing averaged 6.3 ms per frame and three Chariots and three Pods together averaged 1.5 ms. These JavaScript timings exclude deferred raster and compositing. Host contention varied across runs, which limits comparisons. Physical phones, accelerated desktop GPUs and internet latency still need separate checks.
