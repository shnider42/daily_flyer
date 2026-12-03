# DownSight verification record

## 0.2.0 — recorded audio and range acoustics (2026-12-03)

Adds 69 credited recorded clips (27 reports, 42 handling gestures; 1,793,494 WAV bytes), event-aware close handling, stereo shelter/open-apron responses, listener-relative neighboring shots and target impacts, independent sound buses, and persistent dynamics/mix settings. Seven firearm/model families have matching recorded reports; five have explicitly named recorded substitutes; three remain authored.

- **135 automated tests passed, zero failures**, covering the existing simulation/render/control contracts plus acoustics, sample loading, native browser fetch binding, bounded load-failure diagnostics, category mute and stored reflections, cancellation, ejection metadata, clip ordering, and quiet handling.
- `npm run check --prefix games/downsight` and `git diff --check` passed. Shared mobile-control source consistency remains verified.
- All 69 bundled WAVs were independently checked as mono PCM16 at 44.1 kHz, finite and non-silent, with peak 0.81998 or lower. They rebuild byte-for-byte from the source hashes and editing recipe in `public/audio/provenance.json`.

### Browser verification

Native browser checks ran against the deployed candidate using the tracked `tests/acoustics-qa.html` and `tests/acoustics-qa.mjs` harness in **cloud Chromium 156 on Linux**. The game used its **Canvas compatibility renderer**; this is not physical GPU or phone validation. The reusable checks remain under `tests/`. After verification, the temporary public HTML was replaced with a redirect to the game and its script retired to an inert comment, because deleting the files left their old responses available after the final page deployment. The public paths no longer contain or run the test harness.

| Observed result | Coverage |
| --- | --- |
| **10 PCM/runtime checks passed, zero failures** | All 15 authored reports; decoding all 69 clips; hybrid/fallback routing; failed-asset fallback; covered/open responses; direct and reflected mute; pending-sound cancellation; dynamic range; automatic-fire output; voice/source cleanup |
| **21 actual-game checks passed, zero failures** | All 15 firearm report/action previews; recording readiness; unchanged ammunition and scorecard; 390 × 844 control geometry; cancellation; zero-volume controls; sound-setting persistence; gameplay shot/cycle/casing/aim/pause routing |
| **Two 30-second desktop scene measurements completed** | 1280 × 720 and 2560 × 1440 CSS iframes; actual load and full frame metrics retained. Both stayed within source budgets. Neither attained the >150-player-shot stress workload or the desktop FPS target; details below |

All **69 recordings decoded successfully**, totaling **1,793,494 fetched bytes**. The full graph distinguished covered-line/open-apron responses and passed the mute and cancellation checks. The real-context stress check observed a maximum of **60 one-shot sources and 9 voices**, within caps of 64 and 16. The separately rendered 96-shot authored M249 burst remained finite with a peak amplitude of **0.432524** at full master volume.

In the actual 390 × 844 game iframe, the shot/action buttons measured **130.5 × 44 CSS pixels**, Stop measured **52 × 44**, and the handling selector measured **329 × 44**. They fit without overlap. The desktop rack, 390px rack, and phone Sound & space section were also visually inspected: source captions, action selector, buttons and mix labels remained readable. Test runs restored prior saved settings.

### Observed desktop frame timing and limits

Both measurements used cloud Chromium 156/Linux, **Canvas compatibility / CPU rasterization**, DPR 1 and Auto quality. The camera was fixed on the M249 range scene after warm-up, with automatic fire and casing/impact effects exercised, neighboring shooters enabled, and reverb active. These are actual CSS iframe dimensions. Both samples ended with an **884 × 497 internal drawing buffer**.

| CSS viewport | Recorded duration | Frames | Average FPS | p50 frame time | p95 frame time | Largest stall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280 × 720 | 30.2011 s | 43 | 1.423789 | 1033.1 ms | 1049.8 ms | 1083.0 ms |
| 2560 × 1440 | 30.2338 s | 34 | 1.124569 | 1033.1 ms | 1049.8 ms | 1066.4 ms |

| CSS viewport | Player shots | Recorded-audio events | Maximum observed sources / voices | Attained workload |
| --- | ---: | ---: | ---: | --- |
| 1280 × 720 | 59 | 59 | 33 / 10 | Reduced automatic fire; >150-shot stress target not attained |
| 2560 × 1440 | 57 | 57 | 31 / 11 | Reduced automatic fire; >150-shot stress target not attained |

Both measurements completed and remained inside the 64-source/16-voice budget. **Neither meets the 60 FPS desktop target.** Approximately one-second frame intervals were observed, but their cause was not established. There is no comparable baseline for attributing a performance improvement or regression to this sound update. These results measure the recorded compatibility-renderer load; they do not establish primary WebGL performance, a sustained full-cadence automatic-fire stress pass, or expected performance on the user's desktop or phone.

The first desktop invocation exposed a harness reporting problem: its unmet shot-count assertion discarded completed frame measurements. The harness was corrected to retain metrics and label the attained workload separately; the tables above are from the repeated runs. The local Playwright runner could not launch because Chromium was absent and its official download was denied; the native checks and measurements above used the deployed cloud-browser harness instead.

This is an authored game mix using edited recordings and approximated acoustic responses. Physical headphones/phone speaker balance and iPhone Safari remain hardware listening checks.

## 0.1.2 — individual firearm sound design (2026-12-01)

All 15 firearms now have explicit, original procedural sound profiles and weapon-specific mechanical feedback. Four small variations preserve each identity. The rack can audition the actual shot or action sound without changing ammunition or scoring. The renderer, simulation algorithms and mobile gameplay layout are unchanged.

- **103 automated tests passed, zero failures**: the previous 83 checks plus 8 profile-contract checks and 12 audio runtime checks. Coverage includes complete roster identity, bounded sound layers and variations, independent mechanical events, whole-voice/source budgets, player-over-NPC priority, initialization retry, late-resume cancellation, mute, visibility, preview isolation, deterministic source data and disposal.
- `npm run check --prefix games/downsight` and `git diff --check` passed. The deployment's existing test command discovers the audio tests automatically.
- **7 browser audio checks passed, zero failures** in cloud Chromium 156 on Linux. The actual scheduler and output stage rendered all 15 reports and 15 action sounds with `OfflineAudioContext` at 24 kHz. Every output was finite and audible; report peaks at the 65% master setting ranged from -24.3 to -10.4 dBFS in this deterministic test.
- Eight related-weapon comparisons used identical noise, identical source offsets and normalized overall layer gain. Both normalized waveforms and 10 ms RMS envelopes differed: envelope distances ranged from 0.138 to 0.380. This rules out merely renaming, reseeding or rescaling a shared preset; it does not establish perceptual recognition by a listener.
- The separate Garand clip event rendered a 0.338-second audible decay. A 96-shot M249 sequence at its game cadence of 9.52 shots/second remained finite, peaked at -8.1 dBFS at full master volume, and ended with a silent half-second. Master mute rendered exact zero; quarter-volume output had a 0.2500 peak ratio to full volume.
- A real AudioContext stress check, routed to a silent QA destination, observed at most 60 one-shot sources and 9 complete voices against caps of 64 and 16. Pause and preview cancellation emptied both collections. The output path and event scheduler are shared with the game.
- **20 actual-game browser checks passed, zero failures** at a 390 × 844 CSS viewport. All 15 guns routed both rack previews to the correct sound with unchanged ammunition and scorecard state. Additional checks covered 161 × 44px preview targets, selection/tab/return-to-play cancellation, master mute through the native slider, and gameplay Fire/Cycle event routing. Prior settings were restored. The harness scrolls its iframe into view before simulation-time checks to avoid offscreen animation throttling.
- Visually inspected the rack sound controls on desktop and in the 390px phone viewport. QA assets were removed from the published directory after verification.

The browser game used the Canvas compatibility renderer because WebGL was unavailable. No new graphics or physical-device performance claim is made. These checks establish functioning, bounded and distinct audio output. Headphone/phone-speaker tonal balance, subjective realism, physical iPhone Safari playback and perceptual blind identification remain unverified. These are authored game sounds, not firearm field recordings or measured acoustic replicas.

For browser verification, temporarily copy `tests/audio-qa.html` and `tests/audio-qa.mjs` beside `public/index.html`, use the visible check buttons, then remove those public copies before committing. The tracked harness belongs under `tests/` and does not ship as a player-facing page.

## 0.1.1 — mobile control consistency (2026-12-01)

Implemented the CHALK-inspired two-stick profile with intentional Fire-and-drag, a separated Actions sheet, saved touch geometry and sensitivity, a passive settings preview, and shared DFE pointer/geometry/style primitives. The 3D renderer and simulation algorithms are unchanged.

- **83 automated tests passed, zero failures** via `npm test --prefix games/downsight`: 45 existing simulation/model/ballistics checks, 19 shared input checks, 18 geometry/settings checks, and one published-source consistency check. Geometry assertions cover 396 combinations across 12 viewport configurations, including safe-area insets and mixed size/position extrema.
- `npm run check --prefix games/downsight` and `git diff --check` passed. The existing Render build command discovers the new `mobile-controls.test.mjs` test automatically; no build-setting change is required.
- **11 actual-page browser checks passed, zero failures** through `tests/mobile-qa.html` and `tests/mobile-qa.mjs`. These dispatched independent synthetic touch pointers through the real input handlers: movement plus fire-drag, camera response, look without firing, ownership and unrelated cancellation, pause cleanup, Actions cleanup and all 12 action hit targets, utility toggle persistence, control-size extremes, orientation cleanup, and settings persistence after reload.
- **21 browser layout cases passed, zero failures**: default/minimum/maximum settings at 320×568, 390×844, 430×932, 844×390, 932×430, 2560×1440, and 1280×720 CSS pixels. Checks inspect actual rendered bounds, ≥44px targets, pairwise separation, and `elementFromPoint` hits. These are actual iframe CSS dimensions, scaled only for viewing in the cloud browser.
- Visually inspected the portrait and landscape controls, the complete Actions sheet, and the passive settings preview. Sights/Cycle/Actions retain their order across sizes. The look area is now a visible lower-right stick; no full-width invisible camera overlay covers the action panel.
- The browser used the **Canvas compatibility renderer** because WebGL is unavailable in this environment. No new GPU or FPS performance claim is made. The existing rendering measurements below describe the earlier release and retain their stated limits.

Physical iPhone Safari pointer capture, thumb comfort, safe-area behavior with actual browser chrome, and GPU performance remain unverified. Synthetic independent-pointer tests prove event behavior and hit geometry, not real-device ergonomics. Follow the repository performance guide for any future measured frame-rate claim.

The browser harness is kept under `tests/`, outside the published directory. For local QA, temporarily copy both harness files beside `public/index.html`; remove those copies before committing a release. Test runs restore their original settings.

## 0.1.0 — initial release record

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
