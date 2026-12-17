# Chariot and Pod damage in a full Total Chaos room

Four foreground Chromium 138.0.7204.0 contexts on Linux shared an Intel Xeon Platinum 8573C host with a local Node 24.24.0 race server. Headless software Canvas 2D, 60 Hz animation clock, GPU and audio disabled. Desktop DPR 1 and emulated touch DPR 3. Each sample ran for 30 seconds after three seconds of driving.

The v33 reference and v34 candidate each used Indianapolis, Angled camera, Medium damage, one lap and 12 vehicles with eight AI opponents. The Formula and Stock test drivers targeted 19 m/s. The Chariot and Pod drivers aimed for 31 m/s. Each used the same lane-following controls in both versions. No player requested a weapon or boost.

Only the v34 local server received scripted impacts. At race time 5 seconds the Chariot lost its right wheel. At 6 seconds the Pod lost its left turbine. At 8 seconds one horse broke loose and at 11 seconds a rear hit threw the charioteer. The game simulated the subsequent motion and sent the effects over the normal room connection. Traffic and earlier impacts varied between runs.

## Browser and network measurements

Each row lists all observed internal buffers. Updates/s counts received snapshots per second. Ack is the median time between sending an input and receiving a snapshot acknowledging it over the local WebSocket.

| Version and setting | Driver | CSS px | Internal buffers in px | FPS | Frame p50 / p95 / worst ms | Updates/s | Ack ms |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| v33 Auto | Formula | 2560×1440 | 1099×618 | 8.7 | 100.0 / 250.0 / 516.7 | 22.44 | 38.6 |
| v33 Auto | Stock | 1280×720 | 1099×618 | 12.2 | 66.5 / 216.6 / 850.0 | 22.43 | 34.1 |
| v33 Auto | Chariot | 428×926 | 561×1213 | 10.2 | 83.3 / 250.0 / 483.4 | 22.45 | 52.4 |
| v33 Auto | Pod | 926×428 | 1213×561 | 15.1 | 33.3 / 233.3 / 983.3 | 22.44 | 37.5 |
| v33 Low | Formula | 2560×1440 | 1108×623 | 16.0 | 50.0 / 150.0 / 366.6 | 22.32 | 83.3 |
| v33 Low | Stock | 1280×720 | 1108×623 | 11.0 | 83.3 / 183.4 / 450.0 | 22.33 | 92.2 |
| v33 Low | Chariot | 428×926 | 565×1222 | 14.3 | 50.0 / 183.3 / 666.7 | 22.33 | 84.0 |
| v33 Low | Pod | 926×428 | 1222×565 | 17.4 | 33.3 / 183.3 / 516.6 | 22.36 | 59.3 |
| v34 Auto | Formula | 2560×1440 | 1146×644, 1099×618 | 17.6 | 50.0 / 116.7 / 266.6 | 21.99 | 110.3 |
| v34 Auto | Stock | 1280×720 | 1146×644, 1099×618 | 17.8 | 33.4 / 133.3 / 349.9 | 22.09 | 99.7 |
| v34 Auto | Chariot | 428×926 | 561×1213 | 19.0 | 50.0 / 116.7 / 300.0 | 21.99 | 66.7 |
| v34 Auto | Pod | 926×428 | 1213×561 | 21.5 | 16.7 / 133.4 / 516.7 | 22.01 | 73.5 |
| v34 Low | Formula | 2560×1440 | 1108×623 | 5.9 | 116.6 / 500.0 / 766.6 | 20.60 | 42.0 |
| v34 Low | Stock | 1280×720 | 1108×623 | 5.5 | 116.6 / 450.0 / 883.3 | 20.60 | 61.4 |
| v34 Low | Chariot | 428×926 | 565×1222 | 5.6 | 116.7 / 500.0 / 616.7 | 20.67 | 59.0 |
| v34 Low | Pod | 926×428 | 1222×565 | 6.1 | 116.6 / 450.0 / 866.6 | 20.63 | 41.2 |

## Server and state checks

CPU steal measures the share of virtual CPU time taken by the hypervisor, sampled from Linux `/proc/stat` during each run. For each distinct server clock presented by each v34 browser, the test compared the complete Chariot and Pod damage state against that timestamp's authoritative snapshot. Each check covers attached parts, loose horses, debris and runaway time.

| Version and setting | Steps | Server step p50 / p95 / worst ms | CPU steal | Matched browser samples | Mismatches |
| --- | ---: | ---: | ---: | ---: | ---: |
| v33 Auto | 2,749 | 0.347 / 3.333 / 34.123 | 38.5% | — | — |
| v33 Low | 2,754 | 0.338 / 2.507 / 56.546 | 37.2% | — | — |
| v34 Auto | 2,736 | 0.417 / 4.419 / 65.067 | 37.4% | 1,659 | 0 |
| v34 Low | 2,759 | 0.486 / 15.898 / 99.291 | 42.7% | 679 | 0 |

All four browsers stayed connected without JavaScript errors on Auto and Low. Each v34 client saw the loose horse, flying wheel, detached turbine and ejected rider. The cart splintered under cumulative damage in both rooms. The Pod lost the other turbine later on Low. Clients received about 22.0 snapshots per second on Auto and 20.6 on Low.

The v34 server p95 step stayed below the 11.1 ms simulation interval on Auto and exceeded it on Low, when CPU steal reached 42.7%. Four-way software rendering on this shared host missed both the 60 FPS desktop target and the 30 FPS phone target. Differences in system load and collision outcomes limit comparisons. Hardware-accelerated desktops, physical phones and internet latency need separate measurements.

## Riderless cart

In the solo desktop test a rear impact ejected the driver with four horses and both wheels still attached. The cart continued at 14 m/s with 3.58 seconds on the countdown and then stopped. The HUD changed from Runaway to Awaiting help. An emulated portrait phone also showed the driver down and the countdown active with three horses and one wheel.
