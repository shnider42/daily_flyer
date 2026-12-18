# Race formats and Trackside performance checks

The version 40 browser and room server ran a full 22-pod Shard Canyon race with four human slots and 18 AI. One headless Chromium 141.0.7390.0 page and three WebSocket clients connected to a local Node 24.24.0 server on the same shared Linux machine. Chromium used software Canvas 2D with GPU acceleration disabled and a 60 Hz animation clock. The angled view, minimap and Basic damage were on. Audio was off.

Each foreground measurement ran for 30 seconds after warm-up. A script followed the centerline at up to 28 m/s. The phone checks also dispatched two-finger sweeps in Wide steering. Separate controls and race format tests exercised actual commands. The table shows p50 / p95 / worst in milliseconds. Auto resolution can change during the sample.

| CSS viewport | DPR | Quality | Scene buffers | FPS | Frame time | Server step | Snapshots/s | Loopback ping |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1280×720 | 1 | Auto | 1099×618, 1169×657, 1242×699 | 44.8 | 16.7/50/183.3 | 0.48/2.31/73.1 | 22.4 | 0.28/2.02/10.15 |
| 2560×1440 | 1 | Auto | 1323×744, 1146×644, 1099×618, 1169×657, 1242×699 | 46.2 | 16.7/50/200.1 | 0.48/2.8/42.04 | 22.4 | 0.24/6.19/24.27 |
| 1280×720 | 1 | Low | 1108×623 | 55.7 | 16.7/16.8/149.9 | 0.46/1.2/168.04 | 22.4 | 0.22/1.61/9.03 |
| 428×926 | 3 | Auto | 779×1685, 828×1791, 717×1551 | 45.9 | 16.7/33.4/249.9 | 0.45/1.53/35.75 | 22.43 | 0.19/1.22/17.57 |
| 926×428 | 3 | Auto | 1685×779, 1459×675, 1264×584 | 40.4 | 16.7/50/266.7 | 0.45/1.52/38.8 | 22.47 | 0.22/2.47/29.13 |

In a separate fixed-camera test at 2560×1440, four alternating 7.5-second samples on the same grid gave 34.3 and 34.1 FPS at 1764×992 and 50.0 FPS twice at 1235×695. This renderer remained sensitive to pixel cost. All samples completed with the page visible. Some overlapped other checks on the shared machine.

These results include visible stalls and fall short of the 60 FPS desktop target. They describe one scene with emulated touch, local sockets and software graphics. They cannot establish physical iPhone performance, mobile network latency, the cost of a full Chaos pursuit or the performance of a hardware-accelerated browser. See the [DFE performance guide](../../../docs/3d-game-performance.md).
