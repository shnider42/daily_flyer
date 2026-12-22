# Flight checks

## Night and orbit update

The three campaign maps, flight computer and Soundtrack run in a static WebGL application. The test suite includes 36 HUD layouts, a full flight through each mission, transition to Encore, manual shaft and wall collisions in chase view, a shielded objective, manual atmospheric ascent and reentry, radio audio and local song replacement. Audio unit tests use a mock clock. The new phone layouts were inspected in Chrome at 390 × 844 and 844 × 390. A real iPhone, Safari multitouch, local iOS file import and an Xbox controller remain untested.

### Timing

Cloud Chrome 156 reported ANGLE on AMD Radeon gfx1035 with Mesa 25.2.1 and OpenGL 4.6. Each DPR 1 embedded viewport used six seconds of warmup and at least 30 seconds of foreground samples with Auto graphics, a scripted Midnight Meridian flight and gunfire. Audio was off. The actual monitor refresh rate was unavailable.

| CSS viewport | Buffer | Average FPS | Median ms | p95 ms | Maximum ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 277 × 600 | 1.0 | 1016.4 | 1016.5 | 1016.5 |
| 844 × 390 | 600 × 277 | 1.4 | 1016.4 | 1016.5 | 1033.1 |
| 1280 × 720 | 741 × 417 | 1.1 | 1016.4 | 1016.5 | 1016.6 |
| 2560 × 1440 | 741 × 417 | 1.3 | 1016.4 | 1016.5 | 1016.5 |

The cloud runs missed the frame-rate targets. A second test at portrait size in the same browser measured 59.92 FPS with no painting, 1.45 FPS just clearing a WebGL canvas, 1.0 FPS on the previous release and 1.3 FPS on the new version. This reproduces the long stalls without the game or any of its assets. The reason for the stalls remains unknown. Measure performance on a physical device before making claims about phone or desktop playability.

## Previous release

The release uses WebGL with the original rendering settings from 1f03393. The soundtrack update adds First Strike, in-flight music selection and an optional persistent choice. It leaves the tested graphics path in place.

## Timing

Cloud Chrome 156, ANGLE on AMD Radeon gfx1035 with Mesa 25.2.1 and OpenGL 4.6. Browser viewport tests used DPR 1, Auto graphics, the Dust Meridian cockpit and a scripted path with gunfire. Each embedded viewport ran for six seconds of warmup and at least 30 seconds of foreground samples. The frame intervals have a roughly 16.7 ms step. The actual monitor refresh rate was unavailable. Buffer sizes below refer to the scene at the end of each run.

| CSS viewport | Buffer | Average FPS | Median ms | p95 ms | Maximum ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 2560 × 1440 | 741 × 417 | 22.1 | 50.0 | 66.6 | 116.6 |
| 1280 × 720 | 741 × 417 | 24.8 | 33.4 | 50.1 | 83.4 |
| 390 × 844 | 390 × 844 | 30.7 | 33.3 | 50.0 | 99.9 |
| 844 × 390 | 600 × 277 | 32.7 | 33.3 | 50.0 | 116.7 |

Desktop results fell below the 60 FPS goal. One earlier 1440p run at the same 741 × 417 scene size dropped to 0.9 FPS with a 1066.4 ms median, 1083.1 ms p95 and 1099.7 ms maximum. A separate diagnostic with synchronous GPU readback saw long stalls even when clearing WebGL with no scene. A candidate optimization changing sky draw order and HUD resolution showed similar stalls at both desktop sizes and was left out. The cause is unresolved. Use real device measurements before drawing conclusions about performance on a particular PC or phone.

## Coverage

- The browser checks included all three maps, target hits, camera changes, the soundtrack clock, flight instruments, HUD labels, pause and restart controls. The touch layout was inspected in portrait and landscape browser frames.
- The simulation tests pilot all three missions, test the transition into Encore and exercise boost, roll immunity and defeat. The HUD smoke tests call the instrument renderer at six viewport sizes with three camera modes and both input layouts. The audio test uses a mock Web Audio clock.
- Physical multitouch, Safari on an iPhone and an Xbox controller still need device testing. There is no multiplayer or secondary rendering backend.
