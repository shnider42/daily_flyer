# Chariots controls and view checks

Circus Aurelia used Auto detail, Chase camera, 100% zoom and the default controls. A single foreground browser hosted an eight-seat room on loopback with seven WebSocket peers. Each run used seed 975. All drivers stayed mounted for the sample. The browser team followed the course at a normal gallop. Peers staggered short surges at 40% effort for one second out of six. The field reached the second bend at about 461 m.

Headless Chromium 141.0.7390.0 ran on shared Linux compute with an Intel Xeon Platinum 8573C, Node 24.24.0 and software Canvas 2D. GPU and audio output were disabled. The compatibility run forced the existing offscreen software canvas. Other tasks shared the host and may have affected frame times. These timings describe this environment only.

The browser measured foreground animation frame intervals for 30 seconds per case after the countdown and two seconds of racing. An interval of 16.7 ms corresponds to the observed 60 Hz refresh cadence. Render buffers are shown in pixels in order of first observation. Host step time measures the physics function. The first peer counted snapshots and recorded ping to pong latency twice a second.

| CSS size | DPR | Buffers | FPS | Frame ms p50 / p95 / worst | Physics ms p50 / p95 | Snapshots/s | Ping ms p50 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2560×1440 | 1 | 1070×602, 864×486 | 26.5 | 33.3 / 83.3 / 166.6 | 0.013 / 0.094 | 22.50 | 0.142 |
| 1280×720 | 1 | 864×486 | 31.0 | 33.3 / 50.1 / 183.3 | 0.011 / 0.072 | 22.47 | 0.124 |
| 428×926 | 3 | 540×1167, 464×1004, 485×1048, 441×953, 460×995, 480×1039, 501×1085 | 51.0 | 16.7 / 33.4 / 100 | 0.008 / 0.019 | 22.52 | 0.117 |
| 926×428 | 3 | 1015×469, 953×441 | 42.8 | 16.7 / 33.4 / 200 | 0.006 / 0.011 | 22.47 | 0.105 |
| 1280×720 compatibility | 1 | 1070×602, 920×518, 864×486, 902×507, 942×530, 983×553 | 51.6 | 16.7 / 33.4 / 100 | 0.007 / 0.013 | 22.52 | 0.121 |

Both emulated phone orientations averaged above the 30 FPS mobile target. The two standard desktop sizes fell short of 60 FPS. The slowest observed phone frame took 200 ms. Physical devices, Safari and remote room latency still need separate checks.

Additional browser checks covered simultaneous two-finger sliding and cancellation, map visibility on foot and mounted, keyboard zoom and reset, simulated controller navigation and preference persistence. A separate eight-seat foot start confirmed that opening Controls released the player's inputs and the shared clock kept advancing.
