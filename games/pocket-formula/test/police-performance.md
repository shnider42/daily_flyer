# Police pursuit in a four-player Total Chaos room

Four foreground Chromium 138.0.7204.0 contexts on Linux shared an Intel Xeon Platinum 8573C host with the local Node 24.24.0 multiplayer server. Headless software Canvas 2D with GPU and audio disabled. Desktop DPR 1, emulated touch DPR 3, 60 Hz animation clock. Each sample ran for 30 seconds after three seconds of driving. Both versions used Auto and Low at Indianapolis, Angled camera, Medium damage, one lap, 12 vehicles and eight AI opponents.

The [v32 reference](combat-performance.md) used the same steering, throttle and boost controls. In both versions the Stock driver deployed oil and the rider fired the machine gun. In v33 these trigger presses began after the first second. The v33 driver in the Formula car also used O to call a neutral patrol just after the start. A local test fixture then raised that driver's wanted level once to six stars at 1.7 seconds. Ordinary server logic controlled the ensuing pursuit. No public room was modified.

## Rendering and transport

Rows list all observed drawing buffer sizes. Updates/s counts snapshots received over a local WebSocket. Ack is the median time from sending an input to receiving a snapshot acknowledging it.

| Version and setting | Driver | CSS px | Internal buffers in px | FPS | Frame p50 / p95 / worst ms | Updates/s | Ack ms |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| v32 Auto | Formula | 2560×1440 | 1099×618 | 7.3 | 100.0 / 316.7 / 666.6 | 22.01 | 123.8 |
| v32 Auto | Stock | 1280×720 | 1099×618 | 12.9 | 33.4 / 283.2 / 666.7 | 22.00 | 50.5 |
| v32 Auto | Chariot | 428×926 | 584×1264, 561×1213 | 9.2 | 99.9 / 266.7 / 733.4 | 21.96 | 81.3 |
| v32 Auto | Motorcycle | 926×428 | 1213×561 | 14.4 | 33.3 / 216.7 / 533.4 | 21.99 | 48.5 |
| v32 Low | Formula | 2560×1440 | 1108×623 | 3.7 | 199.9 / 616.7 / 1233.2 | 18.02 | 366.5 |
| v32 Low | Stock | 1280×720 | 1108×623 | 3.7 | 200.1 / 566.7 / 766.6 | 18.24 | 446.0 |
| v32 Low | Chariot | 428×926 | 565×1222 | 6.3 | 133.4 / 333.4 / 566.7 | 18.02 | 164.2 |
| v32 Low | Motorcycle | 926×428 | 1222×565 | 4.8 | 166.7 / 433.4 / 566.6 | 18.01 | 295.9 |
| v33 Auto | Formula | 2560×1440 | 1146×644, 1099×618 | 8.1 | 100.1 / 233.4 / 366.7 | 21.55 | 146.1 |
| v33 Auto | Stock | 1280×720 | 1146×644, 1099×618 | 13.5 | 50.0 / 200.0 / 283.4 | 21.61 | 80.4 |
| v33 Auto | Chariot | 428×926 | 584×1264, 561×1213 | 10.8 | 83.3 / 183.3 / 383.4 | 21.63 | 91.9 |
| v33 Auto | Motorcycle | 926×428 | 1264×584, 1213×561 | 16.3 | 50.0 / 166.7 / 300.0 | 21.62 | 57.2 |
| v33 Low | Formula | 2560×1440 | 1108×623 | 8.2 | 100.0 / 233.3 / 466.6 | 22.04 | 43.2 |
| v33 Low | Stock | 1280×720 | 1108×623 | 7.4 | 100.0 / 300.0 / 650.0 | 22.01 | 62.1 |
| v33 Low | Chariot | 428×926 | 565×1222 | 8.7 | 83.4 / 233.4 / 500.1 | 22.04 | 35.4 |
| v33 Low | Motorcycle | 926×428 | 1222×565 | 8.0 | 100.0 / 266.6 / 850.0 | 22.03 | 37.0 |

## Server and pursuit

CPU steal comes from Linux `/proc/stat` and measures the share of virtual CPU time taken by the hypervisor. The final two columns give the percentage of sampled host frames with at least one active police unit or at least one six-star driver.

| Version and setting | Steps | Server step p50 / p95 / worst ms | CPU steal | Peak units | Active units | Six stars |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v32 Auto | 2,745 | 0.478 / 8.418 / 143.002 | unmeasured | — | — | — |
| v32 Low | 2,725 | 0.443 / 25.134 / 124.628 | unmeasured | — | — | — |
| v33 Auto | 2,734 | 0.755 / 9.594 / 58.396 | 36.9% | 9 | 100.0% | 91.5% |
| v33 Low | 2,729 | 0.583 / 5.840 / 81.542 | 34.7% | 7 | 100.0% | 100.0% |

Both rooms saw patrol cars, interceptors, a helicopter, a tank and roadblocks. The browsers received roughly 21.6 snapshots per second on Auto and 22.0 on Low. The server stayed within its 11.1 ms step budget at p95 in both v33 runs, with occasional longer stalls.

All clients stayed connected with no browser errors. The Formula car suffered chassis failure in both v33 runs, so part of the pursuit was stationary. The four-browser samples missed the 60 FPS desktop and 30 FPS emulated phone targets.

Frame rates under four-way software rendering and WebSocket acknowledgement time depend on host load and on when drivers crash. The v32 reference shared the host with regression tests. Direct changes in cost from policing cannot be isolated here. Physical phones, GPU-equipped computers and internet latency require separate checks.

## Visual checks

A separate solo run called a neutral patrol by touch on the motorcycle and by keyboard in the Formula car. A local fixture raised the wanted level to six stars. Screenshots at all four sizes showed all six stars, the radio status and the call cooldown. The call and weapon controls remained reachable at their centers after resizing the desktop and rotating the emulated phone. The landscape phone and smaller desktop views showed the helicopter tracking the player with its searchlight.
