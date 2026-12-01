# DownSight verification record

Version: **0.1.0**. Initial checks: **2026-12-01**. Source branch: `feat/downsight`.

## Automated checks

`npm test --prefix games/downsight` completed with **45 tests passed, zero failures**. The count was verified after the additional mechanism-animation test was added.

Coverage includes:

- All 15 firearms loading and firing; independent aim and inspection; chamber retention after magazine removal; early live-round ejection; manual versus self-loading actions; tube, belt, en-bloc, and stripper-clip differences; musket state independence.
- Deterministic malfunction/clear behavior, cooldowns, maintenance rules, and 18,000 randomized out-of-order action/state checks without invalid ammunition counts.
- Frame-size-independent projectile flight, gravity, drag, zero adjustment, group measurement, and multiple shotgun impacts counting as one scored shot.
- 1440p/retina buffer budget bounds and finite geometry/muzzle placement for every firearm model; shared-resource disposal, persistent open/feed state, and mechanism stroke limits.

Syntax checks passed for the newly implemented modules. A separate structural effects/audio smoke check saturated fixed pools, confirmed expiration and disposal, and verified graceful handling when AudioContext is unavailable. These checks do not substitute for visual inspection or listening on hardware.

## Browser checks completed

The managed cloud browser had **WebGL entirely disabled**. Functional checks therefore exercised the **Canvas compatibility renderer**, not the primary GPU renderer.

An interactive Remington 700 check verified scope aiming, a firing result worth 10 points, action cycling, magazine removal retaining a live chambered round, and successful firing after removal. The scorecard displayed **2 hits, 20 points, and a 41 mm group** in that observed session. These are observed game results, not an accuracy claim about the real firearm.

## Performance observations and limits

| Observation | Conditions / qualification |
| --- | --- |
| Approximately 16–22 FPS; p95 approximately 100 ms | Canvas compatibility, CPU rasterization, CSS viewport 1363 × 936, internal buffer 535 × 367; readout seen during mixed interaction |
| Primary WebGL frame cadence | Unmeasured: unavailable in the cloud browser |
| Physical desktop GPU presentation and performance | Unverified |
| Physical phone browser performance and multitouch | Unverified |

The compatibility observation was **not a controlled 30-second foreground sample** and must not be presented as a release benchmark or expected desktop/mobile FPS. It includes changing interactions and cannot establish a before/after comparison. CPU fallback results do not measure WebGL shading, shadows, shader-based smoke, or hardware compositing.

## Remaining release measurements

Follow [3D game performance](../../docs/3d-game-performance.md): after warm-up, collect consistent 30-second foreground runs at 2560 × 1440 and 1280 × 720, plus phone portrait and landscape. Record browser/device, graphics backend, DPR, actual internal buffer, quality, average FPS, p50/p95 frame times, and largest stalls. Use the same scene, camera, route, and effects workload for comparisons. Test High separately before claiming High performance.

Inspect all firearm sight pictures, moving parts, muzzle effects, impacts, and scope alignment on the primary WebGL renderer. Validate simultaneous touch movement/look/fire and the expanded action panel on a physical phone. Listen to local/NPC reports, impact timing, level controls, and pause/background behavior. Multiplayer is outside this release's scope; other range shooters are simulated NPCs.

Deployment status and any additional measured browser cases should be appended only after their corresponding checks succeed.

## Additional browser layout and timing checks

- Responsive harness verified actual embedded CSS viewports: 2560×1440, 1280×720, 390×844 portrait, and 844×390 landscape. The harness scales the viewport visually to fit the cloud browser; it is not physical phone emulation.
- Touch-mode aim and fire produced a 10-point hit; all independent actions were exposed in the touch Actions panel. Portrait weapon placement and text size were improved after inspection.
- A 30-second foreground recorder was added to Settings. It records viewport, internal buffer, backend, average FPS, p50/p95 frame time and largest stall. Paused/background time is excluded.
- Cloud Chromium, Canvas compatibility, DPR 1, Auto: the 2560×1440 CSS sample ended at a 776×436 internal buffer and measured 5.7 FPS, 33.3 ms p50, 1033.1 ms p95, 1099.7 ms maximum. The 1280×720 CSS sample ended at 591×332 and measured 2.4 FPS, 50.1 ms p50, 1049.8 ms p95/max. These samples included browser automation, movement, aiming and firing. Repeated approximately one-second frame intervals were observed; their cause was not established. These results do not meet the desktop frame-rate target and must not be represented as GPU performance.
- The GPU renderer remains the default on supported browsers. It has not been rendered or timed on actual GPU hardware in this workspace. Physical iPhone Safari multitouch and performance are unverified.
- Scope masking, persistent action-open poses, independent touch pointers, timed-session clock, settling rounds already in flight at session end, and ladder transition locking received specific fixes during review.
