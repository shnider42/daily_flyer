# Flight checks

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
