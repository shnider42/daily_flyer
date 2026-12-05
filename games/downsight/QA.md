# DownSight verification record

## 0.7.0 — iPhone rack scrolling, five additions and full-arsenal effects

Source branch: `feat/downsight`. This release replaces the nested fixed-panel firearm scrollers with one native document scroll on mobile, sticky tabs and a native all-weapon picker. The previous 0.6 checks did not traverse the rack to the final firearm; a new 15-case suite explicitly covers that interaction at five portrait/landscape sizes. Saved touch settings are retained.

The arsenal grows to 25: 20 mm Lahti L-39, 25 mm XM109, and original fictional Kestrel induction, Helios plasma and Vesper resonance weapons. Each has bespoke models, independent handling, firing/impact sound, muzzle and contact effects. All 25 guns receive authored acoustic and visual details across nine target sets plus earth. Material fragments have distinct shapes, gravity/drag, spin and duration; fictional contacts have material-specific heat, steam, induction or resonance responses.

Regression coverage includes all 250 weapon/material response and effect combinations, all 225 weapon/target range combinations, finite bounded effects and audio plans, exact existing-hole passage, level fictional pulse flight, target/debris reset and pool expiry. Native physical iPhone Safari and physical GPU measurements remain unavailable in this environment.

### Automated verification

**367 Node tests passed, zero failures.** Syntax checks, shared-control source consistency and `git diff --check` also passed. This includes 93 audio checks, the full weapon/material resolver-to-audio matrix, all new energy outcomes, the existing-hole silent path and fixed source/particle budgets.

The first live pass of candidate `7bc8b97` reached and selected the final, 25th firearm at all five tested sizes: 320×568, 390×844, 428×746, 844×390 and 568×320. It exposed a separate 22–26px-wide Stop button in the expanded sound preview. The root cause was a general mobile minimum-width reset overriding Stop's old minimum while its flex basis was zero. Follow-up `959f463` gives the actual button a nonshrinking 52px basis and minimum, with 44px minimums for the other preview controls.

The initial arsenal integration also exposed audio outcome normalization: plasma correctly scorched wood and steamed water in the damage model, but audio diagnostics reported the material defaults `chip`/`leak`. The same follow-up preserves all seven new energy outcomes and selects the matching material textures, including no false puncture sound for a surface scorch. Focused runtime and native-PCM checks now require the audio outcome to match the resolved damage outcome.

### Live browser verification

The published game ran in **Chrome 156/Linux with Canvas compatibility graphics**. The following application and browser checks passed; the corrected rack, arsenal integration and expanded audio runs used follow-up `959f463` after the live CSS/audio assets were verified byte-for-byte against source.

| Browser suite | Passed | Evidence |
| --- | ---: | --- |
| Firearm rack | 15 | Actual document scroll reaches and selects the final card at 320×568, 390×844, 428×746, 844×390 and 568×320; the native picker and search reach the full collection; preview controls meet 44px minimums; leaving a scrolled rack restores a zero page offset and clear inputs |
| Existing touch/lifecycle | 11 | Simultaneous move/look/fire, independent pointer owners, cancellation, pause/Actions and focus cleanup, toggles, rotation and saved preferences |
| Existing control layouts | 21 | Default, minimum and maximum control geometry at seven viewports, actual bounds, hit tests and 44px targets |
| Existing mobile QoL | 19 | Lower touch defaults, migration, preset isolation, page/menu gesture rules, touch ADS independence, optical controls and zoom/focus recovery |
| New arsenal integration | 9 | All 25 cards and picker entries; actual firing and handling of the five additions; muzzle/contact identity; matching damage/audio outcomes; BB-versus-Barrett steel contrast; plasma wood scorch versus water steam; no uncaught errors |
| Expanded audio | 13 | All 25 reports and all 250 weapon/material contacts rendered through the production audio graph, matching resolved outcomes, distinct finite output, energy textures, protection/mute, silent hole passage and source/voice cleanup |

The integration harness drives the real desk, native picker, target menu, touch aim/fire and handling controls. It reads diagnostics without writing simulation/camera state. The rack suite now tests the interaction missed in 0.6 instead of relying on gesture CSS alone. Test preferences were restored exactly; the final game reload displayed v0.7.0 and all 25 native-picker options.

All 25 rendered reports remained below digital full scale: the largest peak was **0.602216**, and the minimum tested normalized pairwise waveform difference was **0.041072**. The nine coil/plasma/resonance protection cases retained **0.268–0.362** of unprotected RMS; category mute and existing-hole passage produced **zero peak** in every case. The real-context stress case observed **62/64 sources, 7/16 voices**, with zero measured post-pause residue. These are digital PCM checks, not physical sound-pressure measurements or a subjective listening assessment.

These browser checks use synthetic touch events and phone-sized iframes. They do not establish native iPhone Safari scrolling/pinch ergonomics, actual browser chrome/safe-area behavior, physical speaker/headphone balance or primary-WebGL visuals. The reusable harnesses remain under `tests/`; temporary public QA pages are retired to redirects and inert scripts after verification.

### Foreground rendering samples

Four 30-second samples completed on candidate `7bc8b97` in **Chrome 156/Linux, Canvas compatibility / CPU rasterization, DPR 1, Auto quality**. Each used a stationary Lahti L-39 aimed at 25 m hardened steel, six deliberate shots at five-second intervals after a 5.5-second warm-up. The complete game iframe remained visible at its stated CSS dimensions, scaled only for presentation. All four samples completed without uncaught errors and restored the previous preferences exactly.

| CSS viewport | Duration | Frames | Average FPS | p50 | p95 | Largest stall | Drawing buffer, start → end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 2560 × 1440 | 30.3041 s | 281 | 9.27 | 33.4 ms | 1016.5 ms | 1049.7 ms | 776×436 → 591×332 |
| 1280 × 720 | 30.0865 s | 131 | 4.35 | 33.4 ms | 1033.2 ms | 1049.8 ms | 591×332 → 591×332 |
| 390 × 844 | 30.0071 s | 561 | 18.70 | 33.3 ms | 50.1 ms | 1066.4 ms | 214×464 → 214×464 |
| 844 × 390 | 30.5766 s | 424 | 13.87 | 33.3 ms | 66.6 ms | 1049.8 ms | 464×214 → 464×214 |

Peak observed effect occupancy across those samples was 113/128 smoke particles, 6/64 sparks, 6/16 cases, 1/8 muzzle flashes and 1/10 rings. There were no projectile trails in this conventional-weapon workload; the 24-trail pool is covered separately by the energy-weapon regressions. Audio peaked at 25/64 sources and 4/16 voices.

**These cloud fallback measurements do not meet the desktop 60 FPS or phone 30 FPS targets.** They include approximately one-second stalls whose cause is unestablished, use adaptive internal buffers smaller than the CSS viewport, and establish no physical-iPhone, primary-WebGL, full-resolution or before/after performance claim. The audio follow-up does not change the sampled Lahti/steel path or rendering code.

## 0.6.0 — mobile precision and page zoom (2026-12-04)

Source branch: `feat/downsight`. Candidate `3ea5f29617327aa88a75f6ebf67d51db0ce7cfcb` was published by the existing Render automatic deployment and checked at `https://dfe-downsight.onrender.com/`. Release changes stay within DownSight; shared DFE control primitives and `master` are unchanged.

### Changed behavior

- Touch look defaults to **0.30×**, with a separate **30% aimed multiplier** for sights and binoculars. Mouse behavior is unchanged. Untouched legacy 0.85× touch settings migrate once; valid custom sensitivity, geometry, opacity, bindings, sound, and scores survive.
- **Slower aiming** resets only the two touch sensitivity settings. Native sliders remain stable while dragged, and Touch controls appear first in Settings.
- Menus permit native scroll and pinch. Gesture suppression is scoped to the scene and gameplay controls. A magnified desk, scorecard, or Actions sheet remains accessible until the page fits again. Browser zoom during active play opens the paused desk; zoomed Actions freezes simulation time and audio until normal size is restored.
- A fitted **− / + / Lower** bar exposes optical magnification directly in the range. Its independent pointer ownership preserves movement and look; Lower releases old gestures. The final visual pass moved the scope zero into this bar to keep it readable in portrait.
- Mobile native fields use 16px text, menu controls retain 44px targets, and narrow/short-landscape menus remain scrollable. Focus loss and page hiding pause play and clear held inputs.

### Verification completed

**334 Node tests passed, zero failures**, including the existing simulation/audio/render/control suite, seven mobile sensitivity/migration checks, and 90 optical-bar geometry cases. `npm run check --prefix games/downsight`, the shared-control source consistency check, and `git diff --check` passed.

The actual deployed game ran in **cloud Chromium on Linux using the Canvas compatibility renderer**. The temporary QA page used one real game iframe at the stated CSS viewport sizes, visually scaled only to fit the browser:

| Browser suite | Passed | Evidence |
| --- | ---: | --- |
| Existing simultaneous touch/lifecycle suite | 11 | Independent move + fire-drag; look without firing; pointer ownership/cancellation; pause/Actions cleanup; toggles; geometry extremes; rotation; persistence |
| Existing viewport/layout matrix | 21 | Default/minimum/maximum controls at 320×568, 390×844, 430×932, 844×390, 932×430, 2560×1440, and 1280×720; actual bounds, 44px minimums, pairwise separation, and browser hit tests |
| New mobile QoL suite | 19 | New defaults/migration; preset isolation; menu gesture CSS through ancestors; separate mouse/touch ADS; optical buttons with simultaneous stick owners and no duplicate click; optical/control/menu geometry at 320×568, 390×844, 428×746, and 844×390 at default/maximum settings; zoom resume/recovery; focus/visibility cleanup |

The touch-aim independence case measured **0.004455 radians** for the same 30px Fire-and-drag gesture at both 10% and 100% mouse aimed sensitivity. Manual visual inspection covered portrait and landscape scope controls and the reordered settings menu. QA restores the browser's pre-test preferences.

### Limits and reusable checks

These are browser layout and application-event checks. Independent touch pointers are synthetic; visual-viewport magnification and page visibility are simulated notifications. They do **not** establish physical iPhone Safari pinch behavior, native pointer capture ergonomics, browser chrome/safe-area behavior on a phone, or GPU frame rates. No new frame-rate claim is made. The primary WebGL renderer is unchanged.

The optional local runner `tests/mobile-release-runner.mjs` was syntax-checked but not browser-run: the installed Chromium launcher points to a missing binary, and the official Playwright headless-shell download was denied. Its CDP native-event checks remain unrun. The reusable cloud harness stays in `tests/mobile-qa.html` and `tests/mobile-qa.mjs`; temporary public copies are retired to a game redirect/inert module after verification.

## 0.5.0 — twenty firearms, heavy plate movement and longer rifle returns (2026-12-03)

This release adds the AKM, MP5A3, FN FAL, Sako TRG-42 and Marlin 1895 SBL. Each has a distinct model, handling profile, report and projectile-response family. AKM/MP5 are magazine-fed automatics; the FAL uses a semiautomatic range configuration; TRG and Marlin retain manual bolt/lever cycling. Independent charging handles, rocking magazines and visible feeding gestures are represented in the models. The TRG brake plume, Marlin muzzle cloud and MP5 casing/smoke scale also differ.

Hanging steel now has a suspension pivot and separate plate twist/vibration. Both lower cable attachments and the actual hit plane follow the animated plate. Retained impulse, thickness, area and hit location affect motion; reset clears it, and pause freezes it. Heavy contact can schedule at most three short spatial suspension rattles. The Boys has a wider opening and a broader ragged metal tear on thin mild steel; existing steel resistance thresholds remain unchanged.

The sound graph retains two shared reflection banks per category, extending the canopy response to 1.12 seconds and the landscape response to 2.65 seconds. Landscape mixing remains at 72% under the firing-line roof. Twenty explicit report profiles set their canopy/outdoor send independently; the Boys, Barrett, TRG, Mosin and FAL drive pronounced returns. This is authored acoustic design, not measured sound-wave propagation. The five new guns have authored reports and mechanisms; all 69 existing recording assets and their source provenance are retained.

### Automated verification

The full automated suite passes **237 tests**, with zero failures. Coverage includes all twenty firearm state machines and models; visible nonreciprocating charging handles and rocking magazines; staged audio/handling; delayed preview cleanup; moving hit planes and existing holes; suspension endpoints; off-center twist, plate-mass response, motion bounds, settling and pause/reset; detached diagnostics; per-gun reflection sends; rattle routing and budgets; and existing target, optics and shared-touch behavior. Syntax checks, shared mobile-control source checks and whitespace checks pass.

A deterministic model comparison on a fresh central 3 mm mild plate at each authored projectile's reference speed produced the following results over two simulated seconds. These are measurements of the game model, not real ammunition performance or armor ratings:

| Projectile | Clear opening diameter | Torn-zone diameter | Peak swing | Maximum center displacement |
| --- | ---: | ---: | ---: | ---: |
| BB | None | None | 0.77° | 6.4 mm |
| Barrett | 31.75 mm | 46.70 mm | 24.51° | 0.204 m |
| Boys | 42.20 mm | 81.45 mm | 27.13° | 0.225 m |

The Boys opening is about 1.33× the Barrett diameter, while its surrounding tear is about 1.74×. A separate off-center Boys strike at local x=0.18, y=−0.12 produced 34.07° swing and 12.56° twist. The internal plate integration gives matching sampled poses at 30 Hz and 120 Hz within the tested tolerance; bounded catch-up still applies during unusually long display stalls.

### Live browser integration

**27 actual-game checks passed, zero failures**, in cloud Chrome 156/Linux using Canvas compatibility graphics. The test driver uses the real range desk, rack, sound-preview buttons, touch gestures, firearm actions and scorecard; game diagnostics are read-only. Original DownSight preferences were restored byte-for-byte afterward. The complete test iframe remained visible at its actual stated CSS dimensions, scaled only for presentation.

All nine target materials retain the expected contact, damage, sound and destruction behavior. The same heavy rifle perforates thin mild steel and dents the thick hardened setting; weak strikes do not receive that penetration. The 24×→48× binocular magnification, blocked firing while spotting, fresh-target repair, and both 390×844 and 844×390 plate-selector layouts also pass.

All twenty rack entries are unique and correctly counted. The five additions each passed report and action previews without changing ammunition or score, followed by an actual 25 m paper hit with the matching report identity. TRG and Marlin leave a spent chamber requiring manual cycling; AKM, MP5 and FAL feed themselves. The magazine-fed automatic labels correctly differ from the M249 belt-fed label.

Fresh central 3 mm mild-steel plates, actual aimed shots at 25 m, followed by nine observed game frames:

| Firearm | Clear opening diameter | Torn-zone diameter | Observed peak swing | Suspension sounds |
| --- | ---: | ---: | ---: | ---: |
| BB | None | None | 0.81° | 0 |
| Barrett | 31.73 mm | 46.67 mm | 23.89° | 3 |
| Boys | 42.16 mm | 81.37 mm | 27.88° | 3 |

The observed Boys-to-Barrett opening ratio is **1.328749**. A separate aimed off-center Boys hit produced **6.35° of sampled twist**, with the reported face center moving alongside the plate. During a further heavy strike, three rendered paused frames retained exactly the same pose, center, hole and hit count, with zero active sound sources; two resumed frames advanced the motion again.

Manual visual review of all five new first-person models confirmed their distinct visible silhouettes, furniture, sight arrangements and readable HUD state in the compatibility renderer. This was a presentation check, not a primary-WebGL assessment.

The all-target integration run used `b031ccb`; the five model implementations were also viewed in the browser from the original candidate `b9c1553`. Final follow-up `bf9cf023` only raises the AKM/MP5 authored report mix, expands native audio checks, and updates source documentation/credits; it does not change models, firearm state, targets, handling or controls. The final native audio and performance runs use that follow-up.

### Native audio verification

**Native audio verification: 21/21 checks passed on final build `bf9cf023`**, using Chrome 156 on Linux. All **69 bundled recordings** decoded successfully. The release unit suite passed **237 tests**; the focused audio suite also passed **74/74** after the final report-gain adjustment.

The initial native run on `b9c1553` passed its 21 checks, but comparison of the rendered output exposed a balance problem: the new AKM and MP5 reports were too close to the BB gun. Their report gains were increased by **2.2× and 3×**, respectively, with handling levels and report timing preserved. Broad relative-presence checks were added to the existing native case, and all 21 checks passed again on the final build.

#### Report presence after the balance correction

These single-shot measurements use the same **full-master, Standard, unprotected, covered-line mix**, with reverb 0.35 and the recorded source route wherever mapped. RMS covers the same 3.5-second output window for every firearm.

| Firearm | Output peak | Whole-window RMS | Peak / BB | RMS / BB |
|---|---:|---:|---:|---:|
| BB gun | 0.0296770 | 0.000449108 | 1.00× | 1.00× |
| AKM | 0.209379 | 0.00549700 | 7.06× | 12.24× |
| MP5 | 0.172774 | 0.00323520 | 5.82× | 7.20× |
| M249 reference | 0.263337 | 0.00635217 | — | — |

The AKM retains its broader service-rifle report and stronger landscape send; the MP5 retains its shorter, compact envelope. The five new firearms use authored report and handling profiles; no exact field-recording claim is made for them.

#### Rifle echoes at the default mix

The native renderer tested the covered firing line with **reverb 0.35, master 0.65, and Standard mix**. Each rifle retained measurable late return energy above its matched dry render; the harness also checked distinct early canopy reflections, rifle-specific late waveforms, finite output, bounded peaks, and eventual silence.

| Rifle | Late RMS with reflections | Matched dry late RMS |
|---|---:|---:|
| Boys | 0.00638860 | 0.0000104805 |
| Barrett | 0.00476979 | 0.000000903308 |
| Sako TRG 42 | 0.00171845 | 0.000000591726 |
| Mosin | 0.00164563 | 0.00000000426978 |
| FN FAL | 0.000976246 | 0 |

Late RMS was measured from **0.85–2.30 seconds** in the rendered output. These checks exercise the landscape returns while the listener remains under the canopy.

#### Hearing protection, controls, and automatic fire

The long-tail protection check measured a protected-to-unprotected RMS ratio of **0.203152**. Muting master volume, muting the shot category, and pausing each left a measured post-control residue peak of **0** in their verification windows.

The final burst checks used **master 0.65, Standard mix, and reverb 0.35**:

| Automatic-fire render | Shots | Interval | Output peak | Whole-window RMS | Return RMS | Maximum sources / voices |
|---|---:|---:|---:|---:|---:|---:|
| AKM | 24 | 0.100 s | 0.537414 | 0.0451764 | 0.00321668 | 12 / 2 |
| MP5 | 24 | 0.075 s | 0.557159 | 0.0326893 | 0.00101014 | 12 / 2 |

Both cadence tests stayed within the **64-source / 16-voice** limits, preserved the expected shot count, produced finite bounded output, and settled to silence after their returns. The separate real-context stress case reached **62 sources / 9 voices**, also within budget.

#### Target suspension rattle

At **25 m**, the rattle render measured an unprotected peak of **0.0113653** and RMS of **0.000324474**. With protection, these fell to **0.0030988** and **0.0000987837**. Muting the impact category produced **0** output. The rattle is counted separately from shots and target impacts.

#### Rack-preview lifetime and cancellation

The final native-context check verified the preview-timer fix with a Boys report. Its authored source lasts **1.277 s**; the old preview cutoff was **2.327 s**. The corrected lifetime is **4.047 s**, allowing the source duration, the complete **2.65 s** landscape response, and a **0.12 s** drain margin.

At **2.464 s** of native context time, the preview was still active and the context was running with **0 sources / 0 voices**: the shared reflection banks remained available after the original sources ended. The preview then ended automatically and suspended the context at **4.063 s** of native context time (**4.147 s** wall time). Immediate preview cancellation, pause cleanup, and disposal checks also passed. The preview lifetime is now covered by both the focused timer regression and the final native-context run.

All amplitudes here are normalized digital PCM measurements. They establish rendered signal behavior and control/budget checks; they do not measure physical sound pressure or constitute a subjective listening assessment.


### Four foreground frame samples

All four 30-second samples completed on `bf9cf023` using cloud Chrome 156/Linux, **Canvas compatibility / CPU rasterization**, DPR 1, Auto quality, the M249 at 25 m, a fixed starting view, and active recorded reports, neighboring shooters, impacts, cases, smoke and reverberation. The fully visible iframe was scaled only for presentation; the dimensions below are actual game CSS pixels. These measurements use the existing representative scene and are not a controlled physical-device before/after benchmark.

| CSS viewport | Duration | Frames | Average FPS | p50 frame time | p95 frame time | Largest stall | Final drawing buffer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1280 × 720 | 30.0234 s | 30 | 0.9992 | 1016.5 ms | 1016.5 ms | 1066.3 ms | 884 × 497 |
| 2560 × 1440 | 30.2135 s | 34 | 1.1253 | 1016.4 ms | 1016.5 ms | 1033.1 ms | 884 × 497 |
| 390 × 844 | 30.8805 s | 35 | 1.1334 | 1016.4 ms | 1016.5 ms | 1033.1 ms | 390 × 844 |
| 844 × 390 | 30.8621 s | 38 | 1.2313 | 1016.4 ms | 1033.1 ms | 1049.8 ms | 844 × 390 |

| CSS viewport | Player shots | Recorded events | Peak sources / voices | Intended workload |
| --- | ---: | ---: | ---: | --- |
| 1280 × 720 | 56 | 56 | 20 / 8 | 150 shots not attained |
| 2560 × 1440 | 58 | 58 | 33 / 10 | 150 shots not attained |
| 390 × 844 | 59 | 59 | 30 / 10 | 150 shots not attained |
| 844 × 390 | 63 | 63 | 41 / 14 | 150 shots not attained |

**None meets the desktop 60 FPS or phone 30 FPS target.** As in the previous cloud fallback samples, approximately one-second intervals dominate; their cause remains unestablished. The data supports no WebGL, physical-phone, performance-improvement or full-cadence 150-shot stress claim. All observed source/voice peaks remained within the 64/16 limits. Settings and bindings were restored exactly after measurement.

### Final visual review and limits

A further actual Boys shot at 25 m into 3 mm mild steel scored one perforation. Manual inspection through the full **48× binocular view** confirmed a transparent clear opening with its broader ragged perimeter and retained plate artwork; no new cutout seam defect was observed. The original 8 mm hardened-steel review preference was restored afterward.

The target response, plate motion, hole dimensions, material sounds and echo kernels are authored game behavior, not measured ammunition, armor or acoustic performance. Newly perforating shots still end at their first contact; residual exit flight, secondary impacts and ricochet paths remain outside this model. Subjective listening on physical headphones/speakers, primary WebGL visuals/performance, and physical iPhone Safari interaction remain unverified.

Reusable target, acoustic and immersion harnesses remain under `tests/`. Temporary public QA pages redirect to the game after release, with inert public harness scripts. The final publication contains the verified game source, release metadata and this evidence; it does not merge the feature branch into `master`.

## 0.4.0 — material targets, impact sounds and 48× optics (2026-12-03)

The release expands target selection from three sets to nine, connects retained projectile speed and incidence to an authored material-response model, preserves visible damage and physical openings, gives impact outcomes their own audio plans, and doubles maximum binocular magnification from 24× to 48×. Steel offers 3 / 8 / 16 mm thickness and mild/hardened grades. Open-practice weapon changes preserve the target while resetting the selected weapon’s scorecard.

### Automated verification

**218 automated tests passed, zero failures.** The added coverage exercises all nine actual range rigs and their face planes; BB versus heavy-rifle response; thickness, grade, retained speed and incidence; separate shotgun pellets; musket round-ball behavior; no weak-strike attrition through hardened plates; bounded exact hole unions; hole/destruction collision rejection; front/back UV alignment; material destruction and reset; water leakage; Canvas alpha cutouts with existing target filtering; bounded effects; spatial impact routing and audio budgets; and 24×→48× projection. A defensive no-contact result also continues flight without creating a phantom hit, score or audio event.

`npm run check --prefix games/downsight` and `git diff --check` passed. Shared mobile-control source and its published copy remain unchanged and verified. Candidate game source is commit `5e16bb24eb03fed812ad4c2ecb77bc635ac3fed7`; the subsequent `bfc13b557aeccc87a4351ac7f4b362c42ebeecd6` changes browser-check timing/comparison only.

### Live browser integration

**18 actual-game integration checks passed, zero failures**, in cloud Chromium 156/Linux with the Canvas compatibility renderer. The harness uses the real range desk, rack, action controls and scorecard; diagnostics are read-only. Saved settings and bindings were restored byte-for-byte after the run.

- All nine target sets build the expected material, count and description. Steel grade/thickness persist across a reload, and changing them resets the appropriate target setup.
- At 25 m on 3 mm mild steel, a BB produces one scuff, zero holes and a light plink. Changing to the Barrett in open practice preserves that mark; the subsequent heavy strike perforates the same plate. Observed response strengths were 0.05010 and 0.95914. Each actual contact schedules exactly one matching impact sound.
- The same authored Barrett case perforates 3 mm mild steel and dents 16 mm hardened steel. The thicker plate retains zero holes and a longer ring. These are verified game outcomes, not measured real-world penetration ratings.
- Actual hits on paper, cardboard, cans, clays, wood and concrete produce the expected tear, puncture, break or chip response and matching audio event. Glass cracks under the BB and shatters under the heavy strike; a water jug leaks under the BB and bursts under the heavy strike.
- Binocular FOV changes from **3.729047° at 24×** to **1.865017° at 48×**. The tangent-based scene magnification ratio is **2.0000000000000027**. The broken target remains visible in the optics summary, and firing cannot consume ammunition or add a shot while binoculars are raised.
- Fresh target resets an actually perforated steel set to five standing targets with full integrity, zero hits and zero holes, preserving the selected 3 mm mild specification.
- At actual **390 × 844** and **844 × 390** CSS viewports, the target, grade and thickness selectors are **46 CSS pixels high**, remain uncovered in browser hit tests, and introduce no horizontal overflow. Target-select widths are 329 px and 150.47 px; grade/thickness controls are 148.5 px and 225 px respectively.

The first run passed 17 cases but its reset setup fired before the camera finished settling from 48×, missing the plate before a reset was attempted. The corrected harness waits for the selected weapon FOV and lowered optics, then two actual game animation frames. It does not retry shots or change game code. All 18 cases passed on the rerun.

Manual inspection at 48× confirmed the visible perforation and exposed radial triangle seams in the Canvas cutout rendering. The final renderer expands only the textured target clipping edges by 0.55 drawing-buffer pixels with bounded bevel joins; the original UV transform and transparent texture remain unchanged. All 17 focused range tests passed, including a new regression for spotting magnification, grazing angles and tiny 500 m projections. It verifies overlap along every triangle edge, bounded finite clipping, unchanged UV mapping, zero opaque fills and high-quality sampling. The full final suite then passed all 218 tests.

### Rendered audio verification

**17 native PCM/runtime checks passed, zero failures**, in cloud Chromium 156/Linux. The full graph still decodes all 69 recordings, handles failed assets, preserves hearing protection and category mute, clears paused sound/reflections, and stays bounded under automatic fire. The new impact sounds are authored; no new field recordings or measured-material claims were introduced.

| Steel outcome | Peak amplitude | Whole-output RMS | Late-tail RMS |
| --- | ---: | ---: | ---: |
| Light plink | 0.00588553 | 0.00060459 | 0.00000472 |
| Dent | 0.03904381 | 0.00556683 | 0.00039749 |
| Perforation | 0.08774249 | 0.00331304 | 0 |

These are relative digital amplitudes under a controlled dry Wide mix, not sound-pressure measurements. The perforation has the sharper transient and shorter, damped ring; the dent sustains more resonance. Paper, cardboard, tin, glass, clay, wood, concrete and water remained distinct after normalization, with the smallest tested pairwise normalized PCM difference 0.03928.

The impact protection test produced an RMS ratio of 0.27997; master and impact mute both produced zero peak. A 100 m impact remained silent before the propagation interval, scheduled exactly once, and rendered a peak of 0.13529 and RMS 0.00259988, below the matched dry near impact’s 0.33441/0.00694952. Passage through an existing hole produced zero output. The real-context stress check observed 62 sources / 9 voices, within 64 / 16 limits.

The first propagation assertion mixed a near wet contact during graph startup with a later dry contact, so its peak comparison was not a valid distance control. The corrected check uses the same dry mix after comparable graph startup, requires both lower peak and lower RMS, preserves the pre-arrival silence gate and 100 m/exactly-one-event assertions, and records both measured outputs. All 17 checks passed after that harness-only correction.

### Four foreground frame samples

All four 30-second samples completed using the same candidate game source, before the final Canvas seam correction, cloud Chromium 156/Linux, **Canvas compatibility / CPU rasterization**, DPR 1, Auto quality, M249 at 25 m, fixed camera, and active reports, neighboring shooters, impacts, cases, smoke and reverberation. The complete iframe stayed visible and was scaled only for presentation; the stated dimensions are actual game CSS viewport dimensions. Existing paper now retains damage and can be destroyed during the run, so these are not equivalent-workload before/after benchmarks.

| CSS viewport | Duration | Frames | Average FPS | p50 frame time | p95 frame time | Largest stall | Final drawing buffer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1280 × 720 | 30.5509 s | 39 | 1.2766 | 1016.4 ms | 1016.6 ms | 1033.0 ms | 884 × 497 |
| 2560 × 1440 | 30.1283 s | 35 | 1.1617 | 1016.4 ms | 1016.5 ms | 1016.5 ms | 884 × 497 |
| 390 × 844 | 30.9532 s | 36 | 1.1630 | 1016.4 ms | 1016.6 ms | 1033.0 ms | 390 × 844 |
| 844 × 390 | 30.6991 s | 33 | 1.0750 | 1016.4 ms | 1016.6 ms | 1033.0 ms | 844 × 390 |

| CSS viewport | Player shots | Recorded events | Peak sources / voices | Intended workload |
| --- | ---: | ---: | ---: | --- |
| 1280 × 720 | 61 | 61 | 38 / 13 | 150 shots not attained |
| 2560 × 1440 | 58 | 58 | 33 / 10 | 150 shots not attained |
| 390 × 844 | 60 | 60 | 33 / 10 | 150 shots not attained |
| 844 × 390 | 58 | 58 | 30 / 10 | 150 shots not attained |

**None meets the desktop 60 FPS or phone 30 FPS target.** Approximately one-second intervals dominate this cloud fallback sample; their cause remains unestablished. These results do not validate primary WebGL performance, a full-cadence 150-shot stress workload, or physical-phone ergonomics. They support no performance-improvement claim. All observed source and voice peaks stayed within budget; saved settings and bindings were restored exactly after measurement.

### Limits

The damage thresholds, nominal plate thicknesses, hole sizes, material sounds, fragments and deformation are authored game approximations. A newly puncturing projectile still finishes its simulation at the first contact; residual exit flight, secondary hits behind that newly opened plate and ricochet paths are not simulated. Later shots through an existing opening skip that target. Subjective listening on physical headphones/phone speakers, primary WebGL visuals/performance and physical iPhone Safari interaction remain unverified.

Reusable target, acoustic and immersion harnesses remain under `tests/`. Temporary public QA routes are retired to game redirects and inert scripts after verification.

## 0.3.0 — timed handling, hearing, breath and optics (2026-12-03)

The release adds shared operation timelines for firearm state, visible hands/mechanisms, and contact audio; a louder authored open-ear mix with manually worn hearing protection; finite breath control; actual camera-magnifying binoculars; bounded smoke visible in both renderers; and corrected target depth separation/order. Existing source attribution remains unchanged. Boys and Brown Bess reports remain authored; disclosed recording substitutes remain disclosed.

### Automated verification

- **178 automated tests passed, zero failures.** Coverage includes all 15 firearm models and simulation states; delayed contact milestones and interruption; exactly one ejection; explicit eject leaving the action open; visible hands, feed objects, ramrod and equipment; finite breath and recovery; protection/world-mix independence; input-binding migration; bounded smoke/case pools; target face/hit-plane agreement; and stable Canvas artwork at 500 m.
- `npm run check --prefix games/downsight` and `git diff --check` passed. Shared mobile-control primitives remain unchanged and their published copies are verified.
- Existing saved H/Z bindings retain their assignments; new equipment actions choose unused controls. Movement, camera arrows, Tab and Escape remain reserved.

### Live browser integration

The candidate was exercised in **cloud Chromium 156/Linux**, using the **Canvas compatibility renderer** because WebGL was unavailable. The complete game iframe remained visible, scaled only for presentation; its actual CSS viewport matched the tested dimensions. These are browser checks, not physical GPU/phone measurements.

**13 actual-game integration checks passed, zero failures**, through `tests/immersion-qa.html` and `tests/immersion-qa.mjs`:

- Hearing protection starts off, equips with a delayed contact, changes the audio filter at contact, restores the open-ear mix when removed, and never changes the saved master slider.
- Manual cycling exposes extraction and chambering phases, moves the hand and bolt, and emits exactly one case. Magazine removal/insertion delays feed changes and moves the carried magazine and hand.
- Musket smoke appears without a cartridge casing. Powder, ball, ram and prime each take their own timed action with visible hand/prop movement and a readable phase/countdown.
- Breath settles to reduced sway, exhausts after a finite reserve, stays released while the key remains held, and recovers after release. One observed settled hold had a sway multiplier of 0.24; exhaustion produced a recovery penalty; full recovery returned it to 1.
- Binoculars visibly raise, change actual camera FOV, permit scanning and zoom, retain shot impacts, block firing, and restore the weapon when lowered. An observed 8× view used an 11.156° FOV; raising magnification to 9× reduced it to 9.923°.
- Pause clears transient breath, optics and held input while keeping worn hearing protection. A new page visit resets equipment to protection off.
- Both **390 × 844** and **844 × 390** passed actual touch-target geometry and independent-pointer checks: move plus look, third-pointer isolation, crossing Fire without firing, deliberate Fire plus drag, owner cancellation and menu cleanup. The four equipment/mode utility buttons were **48 CSS pixels high**; all tested primary targets were at least 44 pixels.
- A saved H/Z collision retained the existing firearm bindings and assigned distinct alternatives for the new equipment controls. Settings and bindings were restored byte-for-byte after the run.

Visual inspection confirmed the visible musket smoke plume, upright loading pose, hand/prop movement and unobstructed progress display. The review caught and corrected mobile status/banner overlap, musket inventory obstruction during loading, priming crop, and the idle musket’s extra status-line overlap. The source tests cover target depth/order corrections; primary WebGL appearance remains unverified. A final binocular inspection exposed speckling of thin printed rings under Canvas minification. Target-only high-quality image smoothing was added, without changing the scene buffer or other surfaces; the 14 scoped model/visual tests passed again.

### Rendered audio verification

**14 native PCM/runtime checks passed, zero failures**, through the updated acoustic harness. All 69 recordings decoded. All 15 authored profiles rendered finite output, and mapped recorded reports, asset failure fallback, shelter/open responses, category mute, pending sound cancellation, dynamics, automatic fire and voice cleanup passed.

The new checks measure substantial rimfire transients, the sustained low body of heavy reports, distinct bounded breath/equipment/contact foley, and hearing filtering applied to sound already playing. In the tested protected/unprotected comparison, output RMS ratios were **0.164** for the Ruger 10/22, **0.220** for the Barrett and **0.200** for the musket. Close-handling output retained a **0.846** RMS ratio. Applying protection during an existing reflection tail reduced its remaining RMS to **0.200** without replaying the shot. These are relative digital output measurements under controlled engine settings, not real-world sound-pressure levels or hearing-protection ratings.

A 96-shot authored M249 burst remained finite with a peak of **0.630511**, then settled to silence. The separate real-context stress check observed at most **62 sources and 9 voices**, within the 64/16 limits.

### Four foreground frame samples

All four 30-second samples completed on candidate `ed9a971`, before the final HUD and target-filtering follow-ups, with actual player shots and bounded audio sources. Conditions were cloud Chromium 156/Linux, **Canvas compatibility / CPU rasterization**, DPR 1, Auto quality, the M249 at 25 m, fixed camera, recorded reports, neighboring shooters, impacts, cases, smoke and reverberation active. The iframe was fully visible throughout and was scaled only for presentation. The harness retains actual workload and metrics separately from target attainment.

| CSS viewport | Duration | Frames | Average FPS | p50 frame time | p95 frame time | Largest stall | Final drawing buffer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1280 × 720 | 30.9398 s | 113 | 3.6523 | 33.4 ms | 1049.7 ms | 1049.8 ms | 884 × 497 |
| 2560 × 1440 | 30.4266 s | 96 | 3.1551 | 49.9 ms | 1049.8 ms | 1083.1 ms | 884 × 497 |
| 390 × 844 | 30.3563 s | 76 | 2.5036 | 50.1 ms | 1049.8 ms | 1066.3 ms | 390 × 844 |
| 844 × 390 | 30.3362 s | 135 | 4.4501 | 33.4 ms | 1049.8 ms | 1066.5 ms | 609 × 281 |

| CSS viewport | Player shots | Recorded events | Peak sources / voices | Intended workload |
| --- | ---: | ---: | ---: | --- |
| 1280 × 720 | 83 | 86 | 39 / 11 | 150 shots not attained |
| 2560 × 1440 | 76 | 77 | 47 / 12 | 150 shots not attained |
| 390 × 844 | 71 | 72 | 34 / 10 | 150 shots not attained |
| 844 × 390 | 89 | 91 | 53 / 13 | 150 shots not attained |

**None meets the desktop 60 FPS or phone 30 FPS target.** Approximately one-second intervals persist despite the fully visible iframe; their cause has not been established. These results document the observed fallback workload, not a primary WebGL benchmark, full-cadence automatic-fire stress pass, or expected physical-device performance. They must not be used to claim a before/after performance improvement over earlier harness runs. All recorded source/voice peaks remained within their budgets.

The audio still uses a bounded game output stage; the equipment mix represents the contrast and filtering of protection without controlling the device’s speaker level. Durations, breath behavior, acoustic reflections and procedural smoke are authored for play. Subjective listening on physical headphones/phone speakers, primary WebGL visual quality/performance, and physical iPhone Safari ergonomics remain unverified.

The reusable browser harnesses remain under `tests/`. Temporary public QA routes are retired to a game redirect and inert script after verification, rather than relying on cached routes disappearing when deleted.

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
