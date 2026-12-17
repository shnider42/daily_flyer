# Motorcycles and combat in a four-player Total Chaos room

Headless Linux Chromium 138 with software Canvas 2D. Audio and GPU disabled. Four simultaneous browsers connected to a local Node 24 race server. Each setting ran for 30 foreground seconds after warm-up. Indianapolis, Angled camera, 12 vehicles, Medium damage. The browsers drove Formula, Stock, Chariot and Motorcycle alongside the full mixed field. The Stock driver used oil and the rider used a machine gun. The rider and charioteer also requested wheelies and surges.

| Setting | CSS viewport | DPR | Scene buffer | FPS | Frame p50 / p95 / worst (ms) | Updates/s | Median ack (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Auto | 2560×1440 | 1 | 1099×618 | 7.3 | 100 / 316.7 / 666.6 | 22.01 | 123.8 |
| Auto | 1280×720 | 1 | 1099×618 | 12.9 | 33.4 / 283.2 / 666.7 | 22 | 50.5 |
| Auto | 428×926 | 3 | 584×1264, 561×1213 | 9.2 | 99.9 / 266.7 / 733.4 | 21.96 | 81.3 |
| Auto | 926×428 | 3 | 1213×561 | 14.4 | 33.3 / 216.7 / 533.4 | 21.99 | 48.5 |
| Low | 2560×1440 | 1 | 1108×623 | 3.7 | 199.9 / 616.7 / 1233.2 | 18.02 | 366.5 |
| Low | 1280×720 | 1 | 1108×623 | 3.7 | 200.1 / 566.7 / 766.6 | 18.24 | 446 |
| Low | 428×926 | 3 | 565×1222 | 6.3 | 133.4 / 333.4 / 566.7 | 18.02 | 164.2 |
| Low | 926×428 | 3 | 1222×565 | 4.8 | 166.7 / 433.4 / 566.6 | 18.01 | 295.9 |

Auto took 0.478 / 8.418 / 143.002 ms at the median, 95th percentile and worst step over 2745 simulation steps. Browser errors numbered 0. Low took 0.443 / 25.134 / 124.628 ms at the median, 95th percentile and worst step over 2725 simulation steps. Browser errors numbered 0.

The four-browser software test missed the 60 FPS desktop and 30 FPS mobile goals. System load varied, with regression tests sharing the host for part of the run. Compare with the [theft measurements](theft-performance.md) for the four-class grid. The workload changes when weapons are active or a driver crashes. A physical phone, a GPU desktop and remote latency require separate measurement.
