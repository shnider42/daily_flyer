# Total Chaos four-player performance check

## Test setup

The v34 reference (f309b205) and the AI update ran on one Linux host with an AMD EPYC 9V74, Node 24.24.0 and @napi-rs/canvas 0.1.100. Four separate Node processes connected to the local race server over loopback WebSockets. Each used the game’s Online client to join the room, send controls and apply compact snapshots. Each also ran the full `drawWorld` scene with the Flat camera and Auto resolution on the touch Canvas 2D path. The harness supplied a minimal DOM and scheduled draws at up to 60 Hz. It omitted audio, the HTML HUD, browser compositing and real touch hardware.

Both runs used Indianapolis, Medium damage, one lap, 12 starters and a seeded server random stream. The four scripted drivers followed two lanes and aimed for 29 m/s in Formula, 32 on the motorcycle, 20 in the chariot and 36 in the pod. The pod requested brief boosts. No human driver fired or dropped a trap. Each sample covered race seconds 3–33 after the countdown. The drivers reacted to the current road and speed, so collisions and locations could vary between runs.

## Scene and network

Frames/s measures completed headless scene loops. The frame and draw columns show median, 95th percentile and worst times. Each draw includes applying the latest network state and reading back one pixel. Updates/s counts received snapshots. Ack measures time from sending an input to its first observed acknowledgment. The data rate covers received state payloads only.

| Build | Driver | Viewport px @ DPR | Scene buffers px | Frames/s | Frame ms | Draw ms | Updates/s | Ack p50 / p95 ms | KiB/s |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| v34 | Formula | 2560×1440 @ 1 | 1528×859, 1624×913, 1726×971, 1764×992, 1323×744, 1406×791 | 50.0 | 16.9 / 34.3 / 145.7 | 13.7 / 24.7 / 141.9 | 22.50 | 29.2 / 49.4 | 18.6 |
| v34 | Motorcycle | 1280×720 @ 1 | 1280×720 | 53.9 | 16.8 / 33.2 / 137.0 | 10.3 / 21.2 / 123.3 | 22.50 | 27.2 / 47.0 | 18.6 |
| v34 | Chariot | 428×926 @ 3 | 675×1459, 717×1551, 762×1649, 810×1753, 861×1863, 746×1614, 646×1398, 687×1486, 730×1579, 776×1679 | 48.5 | 17.0 / 34.7 / 193.5 | 14.0 / 26.0 / 177.7 | 22.50 | 31.2 / 51.5 | 18.6 |
| v34 | Pod | 926×428 @ 3 | 1685×779, 1791×828, 1904×880, 1946×899, 1459×675, 1551×717, 1649×762 | 51.0 | 16.9 / 34.3 / 153.9 | 13.1 / 26.5 / 148.5 | 22.51 | 29.0 / 49.8 | 18.7 |
| AI | Formula | 2560×1440 @ 1 | 1528×859, 1624×913, 1726×971, 1764×992 | 54.6 | 16.8 / 32.2 / 66.7 | 14.0 / 17.3 / 63.2 | 22.50 | 30.4 / 49.4 | 22.7 |
| AI | Motorcycle | 1280×720 @ 1 | 1280×720 | 58.3 | 16.7 / 18.0 / 68.8 | 9.8 / 13.4 / 53.4 | 22.51 | 25.3 / 44.9 | 22.7 |
| AI | Chariot | 428×926 @ 3 | 675×1459, 717×1551, 762×1649, 810×1753, 861×1863, 899×1946 | 51.6 | 17.0 / 33.2 / 84.6 | 14.5 / 18.3 / 72.1 | 22.50 | 30.2 / 49.8 | 22.7 |
| AI | Pod | 926×428 @ 3 | 1791×828, 1904×880, 1946×899 | 55.9 | 16.8 / 31.8 / 99.7 | 12.6 / 17.5 / 96.7 | 22.50 | 27.4 / 46.8 | 22.7 |

## Server

Step and snapshot times show the median, 95th percentile and worst call. Snapshot time covers constructing the authoritative state before delta encoding and transport. CPU steal is the fraction of host CPU time reported as stolen by the hypervisor in `/proc/stat`.

| Build | Steps | Step ms | Snapshot ms | CPU steal | AI drivers using weapons or traps | Distinct shots observed | Distinct traps observed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| v34 | 2,700 | 0.424 / 0.809 / 11.606 | 0.168 / 0.324 / 2.960 | 2.8% | 0 | 0 | 0 |
| AI | 2,700 | 0.484 / 0.809 / 28.741 | 0.180 / 0.298 / 0.843 | 2.2% | 6 | 9 | 2 |

Both builds completed 2,700 steps during the sample. The AI build held its 95th percentile well below the 11.1 ms simulation interval, with a worst single step of 28.7 ms. All four clients received 675 updates each and recorded the same six AI drivers using weapons or traps. Server payloads rose from about 18.6 to 22.7 KiB/s per client. No human driver retired during either sample.

The AI build averaged 51.6–58.3 headless scene loops per second across the four viewport sizes. The desktop runs fell short of the 60 FPS target. The phone-sized runs exceeded 30 loops per second on this CPU. Differences in scene content and server load limit direct comparison. In particular the pod reached 233 m in the AI sample and 785 m in the reference.

Chromium was unavailable on this host. The Angled camera trial exhausted memory in the Node Canvas harness before sampling. The table therefore covers Flat only. These numbers describe a software-rendering workload on a shared CPU. Hardware-accelerated browser timing, iPhone Safari, touch alignment and internet round trips still need separate checks.
