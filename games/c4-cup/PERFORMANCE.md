# C4 Cup graphics checks

See the [DFE 3D performance guide](../../docs/3d-game-performance.md).

## Rendering policy

The simulation integrates at 120 Hz with bounded catch-up. Rendering, touch coordinates and HUD layout have separate budgets. Auto starts near 1.76 million pixels for hardware WebGL and reduces the budget after sustained slow frames. High allows up to 4.6 million pixels. Performance caps hardware WebGL at 530,000 pixels. Classic 3D projects geometry onto Canvas 2D with a separate cap of 425,000 pixels. Auto can select Classic 3D under severe frame starvation. The quality selector can also force either WebGL preset when available. The garage only draws on changes or while the camera moves.

## Measurements

The managed Chrome test browser presented a highly constrained animation clock. A visible blank control page with only a requestAnimationFrame counter had a median frame interval of 1,016 ms. The data below describe that environment only. A hardware frame rate remains unverified. Each race sample covered at least 30 seconds of foreground browser time after warm-up, with an eight-car field at Lime Rock, the chase camera, and scripted driver inputs. DPR was 1. CSS sizes were set inside the test frame.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | WebGL, ANGLE reporting NVIDIA RTX 3060, early build | 1768 × 994 | 0.46 | 2033 / 3066 / 3066 |
| 2560 × 1440 | Auto after switching to Canvas 2D, initial cap | 1166 × 655 | 1.70 | 1016 / 1017 / 1050 |
| 1280 × 720 | Auto after switching to Canvas 2D, initial cap | 1166 × 655 | 1.14 | 1016 / 1017 / 1017 |
| 2560 × 1440 | Canvas 2D, reduced cap | 869 × 488 | 1.05 | 1016 / 1033 / 1033 |

Phone-shaped frames at 430 × 932, 844 × 390 and 932 × 430 were used for layout and input checks. The touch and controller tests exercise simulated devices. No physical iPhone or controller was available. The browser regression harness also completed four Cup rounds, cycled the liveries and cameras, and exercised the time-trial ghost, pause and restart flow. Run npm test for the repeatable physics and input tests. For hardware validation, repeat the same 30-second grid start in Auto and High on a physical desktop, then try a touch device in both orientations.

## Multiplayer and damage checks

A local five-second run with four WebSocket clients sending inputs at 30 Hz and four AI cars delivered all 300 expected snapshots across the clients. Each compressed stream transferred about 9.5 kB/s. These are local transport measurements. They do not predict frame rate or public Internet latency. The server applies inputs at 120 simulation steps per second and sends 15 snapshots per second. The client limits motion extrapolation to 135 ms.

The phone-sized regression test used 844 × 390 and 430 × 932 CSS viewports in Chrome with the Canvas 2D fallback forced. Both showed the expected flat, lost wheel, engine fire, repair, retirement, and clean restart. Visual checks included the damaged dashboard with touch controls and manual shifts enabled. Geometry checks covered eight strike directions, factory restoration and a separate, undamaged replay car.

## Period damage update

The local Chrome harness completed a second impact, a one-car test drive with an existing flat, a quick stop, a full stop, return to the garage, retirement and loading the last wreck. The damage panel fit at 1280 × 720, 430 × 932 and 844 × 390. Separate geometry checks exercised eight directions at eleven impact speeds and verified the undamaged mesh after clearing the preview.

An eight-car Lime Rock run started with two damaged computer cars, one struck at the left front and one at the rear. The test used the chase view, six warm-up frames and at least 30 seconds of foreground sampling for each size in managed Chrome at DPR 1. Auto dropped to Canvas 2D. Frame delivery in this environment remained close to the one-second blank-page interval above. These results only verify operation in the constrained browser. Hardware frame rate, physical gamepad feedback and iPhone Safari still need device measurements.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 1280 × 720 | Auto / Canvas 2D | 869 × 488 | 1.18 | 1016 / 1017 / 1017 |
| 430 × 932 | Auto / Canvas 2D | 430 × 932 | 1.02 | 1016 / 1017 / 1017 |
| 844 × 390 | Classic 3D / Canvas 2D | 844 × 390 | 1.43 | 1016 / 1017 / 1017 |

On loopback, four WebSocket clients sent controls at 30 Hz alongside four AI cars. Two cars had seeded damage. In five seconds, each client received 75 snapshots and 15.5–15.7 kB/s compressed. Median and p95 round-trip ping were 0.14 and 0.37 ms. Median and p95 time inside the server's physics step were 0.068 and 0.148 ms, with a maximum of 1.35 ms across 601 steps. This excludes serialization, transport and rendering. Two-client tests also verify synchronized oil leaks, suspension damage, quick stops, full repairs, permanent frame displacement and tow restrictions.

## Structural breakage and rollovers

The eight-car Lime Rock chase run started with two smaller impacts. At the first sample after six warm-up frames, a third AI car took a 62.59 m/s nose hit and a fourth took a 36 m/s corner hit. Each viewport ran in the foreground for at least 30 seconds in managed Chrome at DPR 1. Its frame scheduler again matched the blank-page baseline. The timings demonstrate operation under throttling. They cannot establish performance on a phone or gaming desktop.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 1280 × 720 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 430 × 932 | Auto / Canvas 2D | 430 × 932 | 0.98 | 1016 / 1017 / 1017 |
| 844 × 390 | Classic 3D / Canvas 2D | 844 × 390 | 0.98 | 1016 / 1017 / 1017 |

The loopback test used four WebSocket clients sending 30 Hz controls, four AI cars and the two severe impacts. Each client received 75 snapshots over five seconds at 17.8–17.9 kB/s. Round-trip ping median and p95 were 0.15 and 1.28 ms. The 599 server physics steps took 0.042 ms median, 0.150 ms p95 and 3.00 ms maximum, excluding serialization, transport and rendering.

Automated simulation tests cover the six angles at all 39 selectable speeds and ordinary high-speed steering into the wall on all four circuits. Two-client tests verify that a double retirement still delivers the landing before results. Browser checks covered the head-on test, angle change, rollover, inspection and workshop repairs at 430 × 932 and 844 × 390. Physical phone and controller testing remains open.

## Track walks and revised courses

In the Laguna Seca chase view, one rider started at 12 m/s near the Corkscrew with seven AI Corvettes nearby. After six warm-up frames, each foreground sample ran at least 30 seconds in managed Chrome at DPR 1. The browser matched the blank-page scheduling limit. These measurements cover operation under throttling and predate the final Canvas tree cache optimization.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 1280 × 720 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 430 × 932 | Auto / Canvas 2D | 430 × 932 | 0.98 | 1016 / 1017 / 1017 |
| 844 × 390 | Classic 3D / Canvas 2D | 844 × 390 | 0.98 | 1016 / 1017 / 1017 |

An isolated CPU test of the final scenery in @napi-rs/canvas at 840 × 480 used 40 empty-track chase views and one pixel readback per draw. Median and p95 draw times were 9.94 and 17.82 ms at Laguna Seca and 12.21 and 18.93 ms at Watkins Glen. This excludes normal browser overhead and cannot predict device frame rates.

Four local WebSocket clients sent rider inputs at 30 Hz alongside four AI cars. One car took a 36 m/s impact. In five seconds each client received 75 snapshots at 19.77–19.89 kB/s compressed. Round-trip ping median and p95 were 0.15 and 1.00 ms. The 600 server physics steps took 0.049 ms median, 0.121 ms p95 and 3.72 ms maximum, excluding serialization, transport and rendering.

Automated runs covered full bicycle laps on all four circuits, eight-car races at all three difficulty settings on the revised circuits, grade, corner directions, rider animation, drafting, reconnect, timing and retirement. The phone layouts were checked at 430 × 932 and 844 × 390 in Chrome. Hardware WebGL, physical gamepad and iPhone Safari performance remain unmeasured.

## Watkins Glen GP, electric bikes and falls

The development build ran with one e-bike and seven nearby AI cars approaching the Toe of the Boot at Watkins Glen GP. The rider started at 24 m/s and bailed after six foreground warm-up frames. Managed Chrome sampled at least 30 seconds per viewport at DPR 1. These readings cover the crash camera and the first version of the articulated fall, before final joint constraints, background drawing and loose-bike clearance adjustments. The one-second frame scheduler still dominated the median, so no hardware frame rate is inferred.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 1280 × 720 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 430 × 932 | Auto / Canvas 2D | 430 × 932 | 0.98 | 1016 / 1017 / 1017 |
| 844 × 390 | Classic 3D / Canvas 2D | 844 × 390 | 1.68 | 1016 / 1017 / 1017 |

Final empty-track scenery draws in @napi-rs/canvas at 840 × 480 included one pixel readback per frame. After five warm-up views, 40 chase samples per layout measured median / p95 of 8.89 / 29.71 ms at Lime Rock, 7.93 / 29.81 ms at Daytona and 21.85 / 35.55 ms at the Glen GP on a shared executor. Local rendering checks also exercised the full bike, airborne and settled rider poses on all three courses. Physical phone, gamepad and hardware WebGL performance remain unverified.

Four connected e-bikes bailed at once with four AI cars, including a 36 m/s impact, on a local GP server. Over five seconds of controls at 30 Hz each client received 75 snapshots at 21.04–21.17 kB/s compressed. Round-trip median and p95 were 0.16 and 0.39 ms. The 600 server physics steps took 0.049 ms median, 0.122 ms p95 and 1.75 ms maximum. Steps exclude serialization, transport and rendering. Each client reconstructs joints and detached equipment at 90 Hz from a shared compact launch record.

Both phone layouts passed a flow through the five courses including mount, boost, bail, stand, return, no scoring and retirement preservation. The simulation suite covers all five layouts at all three AI difficulties, car and rider collisions across the start line, independent bike contacts, excessive corner speed, hard wall hits, recovery protection and late observation of a fall.

## World-space motion and crash camera

The same GP e-bike launch at 24 m/s with seven AI cars ran in managed Chrome at DPR 1. Each viewport warmed for six foreground frames and ran for at least 30 seconds. The managed browser still scheduled most frames about one second apart. These results verify the exercise of each renderer setting. Physical phone, controller and hardware WebGL checks remain open.

| CSS viewport | Renderer | Buffer | Average FPS | p50 / p95 / worst (ms) |
| --- | --- | --- | ---: | --- |
| 2560 × 1440 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 1280 × 720 | Auto / Canvas 2D | 869 × 488 | 0.98 | 1016 / 1017 / 1017 |
| 430 × 932 | Auto / Canvas 2D | 430 × 932 | 0.98 | 1016 / 1017 / 1017 |
| 844 × 390 | Classic 3D / Canvas 2D | 844 × 390 | 1.88 | 917 / 1017 / 1017 |

A four-client local GP room with four additional AI cars ran five seconds with 30 Hz input, a 36 m/s car impact and four e-bike bails. Each client received 75 snapshots at 22.64–22.77 kB/s compressed. The 19 ping samples measured 0.17 ms median and 28.76 ms p95. Across 601 physics steps, median time was 0.058 ms, p95 was 0.224 ms and the highest was 4.58 ms, excluding transport, serialization and rendering. Separate delayed-packet tests check the interpolated rider position and predicted car heading on Laguna Seca.

For a 24 m/s bail at Laguna Seca station 2449 m, horizontal displacement perpendicular to the initial direction of travel at 0.5 seconds fell from 2.054 m to under 0.001 m. The new heading stays fixed as the track changes direction by 27.87°. The tests also cover mirrored bends, seam crossings, high-speed washout, banked terrain, sideways car skids, spinning wrecks and loose equipment. Portrait and landscape checks passed the five-course flow through mounting, bailing, getting up, returning and preserving race results.
