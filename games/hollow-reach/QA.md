# HOLLOW REACH — release verification

## v0.3.0 / v0.3.1 — shared interface, aftermath and desktop pacing

Verified December 11, 2026. `npm run check`, `npm test`, both shared-file synchronization checks, and `git diff --check` pass. The suite has **139 passing tests**: 37 world, 13 audio, 50 controls/touch, 11 visibility, 12 renderer, 6 render-budget/telemetry, 8 settings/interface, and 2 full-chapter completion cases.

### Gameplay, persistence and presentation

The committed ordinary-input controller completes Story and Survival, including the Workshop weapon and optional Coolant Works / Signal Relay route. It moves through collision geometry and uses normal aim, fire, reload, stasis, heal and interaction. Targets must be inside current player sight. It does not teleport or replace health, ammunition, enemy state or progression. Both runs reach departure with all 22 encountered creatures defeated; this establishes completion, not human playtime or difficulty.

New regressions cover collision-limited corpse collapse, finite corpse crushing, one-time loot, detached-part retention under decal pressure, additive v2-to-v3 checkpoint migration, surface-specific footsteps, and the ammunition-transfer reload cue. Hidden blast victims cannot produce kill/sever confirmations or reveal themselves through radio reactions. Gore Off removes blood particles but preserves acid impacts, sparks, bloodless remains and mechanically relevant missing limbs.

Renderer tests verify current geometry and view-field clipping for every live-information layer. Settled corpse/limb caching invalidates on damage, appearance or state changes. Moving parts and growing pools remain animated. Geometry reuse invalidates on subpixel movement, door changes, moved/removed machinery and replacement scene data. Exploration memory still contains only fixed architecture.

Settings tests exercise malformed/legacy data, explicitly unbound actions, independent section resets, native input retention during edits, keyboard tab navigation, labeled fields, shared-file identity, and live body-scoped HUD/caption/background updates. Ordinary refresh jitter now produces one simulation update; stalls use bounded steps of at most 32ms. Paused/title/map cadence never enters active-gameplay telemetry.

### Offline 1440p rendering evidence

Actual game frames were rasterized and inspected with `@napi-rs/canvas` (CPU Skia), using the original and updated renderer against the same opening-room scene. Each serial run used 60 warmup frames and 120 measured frames, device-pixel ratio 1, fixed ordinary simulation steps, and no DOM HUD. These are **CPU raster timings, not Chrome FPS or GPU measurements**.

| Scene / quality | CSS viewport | Internal game buffer | Mean draw | 95th percentile draw |
| --- | --- | --- | --- | --- |
| Original v0.2.0 | 2560×1440 | 2232×1255 | 47.55ms | 55.19ms |
| v0.3.0 Balanced | 2560×1440 | 1600×900 | 16.78ms | 18.76ms |
| v0.3.0 High | 2560×1440 | 2231×1254 | 41.56ms | 50.26ms |
| v0.3.0 Balanced | 1280×720 | 1280×720 | 13.67ms | 15.45ms |

Balanced's lower scene buffer accounts for part of the improvement; High retains a similar buffer to the original and a smaller measured gain. Full-screen caches now match that buffer instead of being resampled from the larger CSS viewport each frame. Lighting has a separate pixel budget. DOM text and controls are independent of game resolution. Auto starts at Balanced, changes only after sustained pressure, and retains camera/aim/simulation geometry.

A separate visibility-only benchmark built 200 polygons through the actual opening-room occluders per pass. The median of seven measured passes after three warmups fell from 113.01ms to 23.06ms with an identical geometry checksum. This measures CPU geometry calculation only.

The inspected scene and a separate body-variant raster show recognizable crew/creature poses across Full, Reduced and Off gore settings. Native Canvas is useful for actual pixel inspection but does not exercise browser CSS, compositing, pointer capture or device-specific behavior.

### Audio evidence and remaining limits

Audio tests cover the four independent dry/reverb buses, immediate mono changes, full/balanced/night compression, material responses, bounded voice lifetime/count, breathing, slow automation, and occlusion before both direct and reflected signals. The output has not received a listening evaluation, so subjective balance, loudness, headphone imaging and realism remain unverified.

### Live browser observations

The public v0.3.0 deployment was inspected in Chromium at **1363×936 CSS pixels**, DPR 1. All six settings categories rendered, including the two-slot binding list and sound/body options. Arrow-key tab navigation worked. Beginning a binding edit and cancelling with Escape preserved the alternate binding. The audio preview started without a reported application error; it was not audibly monitored.

At HUD size 1.4, subtitle size 1.5 and opacity .95, computed styles confirmed the live HUD transform, 42px preview numerals, 27px subtitles and the expected panel alpha. Performance quality produced a 1182×811 scene buffer at that viewport. Continue loaded the existing checkpoint, displayed the newly authored medical body and revised HUD, and preserved the objective and inventory. The map-to-journal flow and stored radio history worked.

This inspection exposed radio subtitles overlapping the health panel at maximum HUD size. The v0.3.1 CSS patch places desktop captions above the scaled panels and raises radio subtitles when an environmental caption is also visible; touch positioning retains its existing overrides. All asset queries and the visible version advance together.

Cloud automation introduced long scheduling gaps and mouse capture was unavailable. No stable browser frame rate, native pointer capture, or completed live combat sequence is claimed. The available cloud browser cannot access the local preview server. There is no sustained 2560×1440 Chrome benchmark on the user's computer; physical iPhone/Safari and native simultaneous touch remain untested. Historical browser observations below describe their stated older releases and are not new v0.3 evidence.

---

## v0.2.0 — The Roll Call / visibility update

Verified December 3, 2026. Source checks pass with **103 tests**: 30 simulation, 50 input/control, 11 sight geometry, 5 renderer command, 7 audio. The renderer command tests validate clipping and memory draw ordering; they do not claim actual GPU pixel correctness.

### New simulation evidence

An ordinary-input controller completed evacuation plus the Workshop and new Signal Relay/Coolant Works route in Story and Survival. It chose combat targets only inside shared player visibility and used normal movement, aiming, firing, stasis, reload, healing and interaction. It did not teleport or override health, ammunition or progression. Both runs reached the real departure ending; this is a completion check, not human difficulty or playtime evidence.

Regression cases cover last-known-position search, sight blocked by tall equipment, localized hearing/walking/sprinting, finite vent warnings and safe emergence, legacy checkpoint migration, pending-warning reaction time, both upgrade orders, optional rewards/ending, and hidden-threat leakage through medical-save feedback and corner interaction prompts.

### New browser observations

Chromium at 1363×936 successfully continued the prior checkpoint, opened and closed the new journal using J, displayed objectives and archived radio history, and navigated from the expanded map to the journal. The map contains both new rooms. A closed medical airlock concealed the far room; opening it revealed the visible wedge and a creature. Looking away or retreating behind the room corner concealed that creature again, including with brightness 175% and high-contrast outlines enabled.

Draw timing near this airlock was approximately 9–13ms at 1363×936, with visibility geometry around 0.3–0.4ms. Reported animation cadence varied during cloud automation; no sustained 60 FPS or physical-device claim is made.

Actual Chromium iframe sizes **390×844**, **320×568**, and **844×390** were checked in an isolated QA copy outside release assets. Mobile Actions successfully opened the journal. Its objectives and radio history remained readable in portrait; at 320px the 300px-wide dialog had no horizontal overflow and retained a 44px close target with vertical scrolling. Landscape gameplay retained all six control hit targets inside the viewport; center-point DOM tests reached each control, with utility buttons 56px, Fire 64px and sticks 104/112px. This checks responsive rendering, not physical Safari or native simultaneous touch.

### Audio and remaining limits

Audio graph tests verify bulkhead filtering, conservative panning/attenuation, delayed warning synthesis, pause/mute handling and gradual danger/blackout changes. The cloud browser was not audibly monitored. Native pointer capture and physical iPhone/Safari remain unverified. Shared touch ownership/geometry regressions pass.

---

## v0.1.1 archived verification

This record separates automated simulation/input evidence, actual browser observations, and remaining device checks. It describes the release candidate verified on December 3, 2026. Browser observations below were reported by the release owner; the control suite was run directly by the input reviewer.

## Automated source checks

Run from this checkout:

```sh
npm test
npm run check
```

The suite contains **64 tests**: 50 control/input tests and 14 simulation tests. The control count includes 25 layout test rows; each tests both no insets and the viewport's specified safe-area insets, for **50 geometry cases**.

### Simulation

The tests exercise authored floor/door collision, distinct limb hit geometry, sever counting, reduced mobility after leg loss, torso-versus-limb shot behavior, wall obstruction, ammunition consumption, delayed/conservative reloads, power/key/tram progression, finite departure, checkpoint serialization, kinesis selection/launch, directional stasis and wall blocking, authored spawn placement, terminal reachability, and objective routes through airlocks and around locked shortcuts.

Separate normal-action simulation runs completed the chapter on **Story and Survival** difficulty. The controller moved and used the game's ordinary action path to reach the finite ending; it did not teleport the player or override player statistics. This demonstrates mechanical completion under those runs, not that pacing or difficulty is finished for human players.

### Desktop input

The control tests cover all 22 registered actions, default binding uniqueness and reachability, custom-binding persistence, explicitly unbound slots, malformed record/slot recovery, valid function keys, held alternatives, repeat suppression, queued actions, lifecycle clearing, conflict reporting, and displayed hints.

Two release regressions verify that wheel input is rejected for held actions but works for one-shot actions, and that unsupported codes cannot survive normalized persistence while valid Control/Alt assignments remain available to the input layer.

### Touch ownership and lifecycle

A DOM-like event harness exercises the shipped shared pointer listeners and actual callbacks. It verifies:

- Simultaneous movement plus directional aim with independent owners.
- Movement plus deliberate fire-drag, including emitted camera deltas and held-fire state.
- Ordinary aim dragged across the trigger region does not fire.
- A third pointer cannot steal or cancel an existing owner's gesture.
- Pointer release, cancellation, and lost capture stop their owned action without another attack.
- Opening the equipment sheet/resetting input releases capture, clears held state, and requires a new deliberate gesture on return.
- Dead-zone scaling, normalized diagonal movement, disabled input, and preference recovery.
- Served shared files match their canonical sources byte for byte.

The harness is not native browser multipointer dispatch and does not establish physical-phone gesture comfort.

### Touch geometry

Geometry was checked at **320×568, 390×844, 428×746, 844×390, and 1440×900 CSS pixels**. Each viewport was evaluated with default, minimum, maximum, large/low, and small/high preference combinations, with and without safe-area insets.

All 50 cases retain targets at least **44×44 CSS pixels**, keep the six controls separated and inside the safe viewport, preserve left/right thumb ordering, and leave saved size preferences intact. Opacity changes do not change hit regions. These are geometry-helper checks; actual page layout is recorded separately below.

## Browser observations

The release owner checked the public Render deployment in Chromium at **1363×936 CSS pixels**. The shared preview switched to another task, so stable browser verification continued against the public deployment.

Observed paths included title/start, movement, the opening airlock, firing, reloading, limb severing and damage, death and checkpoint recovery, settings, touch firing, and selecting Rotate through Equipment/Actions. The game continued without a reported fatal error during those checks.

Actual DOM hit tests reached all six visible touch controls. Computed whole-control opacity was **0.65**, and that chosen value persisted. This checks the rendered controls and settings in that browser session; it does not replace simultaneous native multitouch verification.

Mouse capture was unavailable in the cloud browser. The uncaptured mouse fallback was exercised. Pointer-lock capture itself remains unverified in this environment.

### Responsive page checks

Actual Chromium iframe viewports were checked at **320×568, 390×844, 428×746, 844×390, and 2560×1440 CSS pixels**. The 390px title presentation fit the phone viewport. Gameplay at all four phone sizes retained visible movement/aim controls and the separate Fire, Actions, Reload, and Stasis buttons. DOM center-point hit tests reached all six controls at every phone size. The narrow 320px layout retained 44px utility buttons, 52px Fire, and 88px aim control, without cross-control overlap.

At 2560×1440, the Canvas buffer was capped at **2232×1255** rather than allocating the entire CSS-pixel display at device scale. This check exposed an overly broad camera view and a touch-mode minimap/HUD overlap on wide screens. The release scales the camera view on large displays, suppresses the minimap in touch mode, uses a 70%-resolution lighting layer, and places the optional performance readout below the HUD. Game actions now advance in bounded simulation substeps through frame stalls. Versioned asset URLs ensure a fresh release does not reuse earlier cached JavaScript/CSS.

The temporary responsive QA page is removed from the final public assets. These checks use Chromium iframe dimensions, not a physical phone or Safari.

## Performance observation

The live idle scene was observed around **55–60 FPS** using **Canvas 2D**, a **1363×936 internal backing buffer**, and **device-pixel ratio 1**. Reported draw time was approximately **9–11 ms**. Browser automation/interaction windows showed transient lower frame rates.

This is a bounded observation from the cloud browser, not a device-performance guarantee, physical-phone benchmark, or a sustained frame-rate result at 2560×1440. Heavier combat and other hardware can behave differently.

## Audio observation

WebAudio initialization ran without a reported game error. The implementation also passed its unavailable-AudioContext/disabled-audio fallback check. The cloud browser's output was not audibly monitored, so no listening, loudness-balance, headphone-imaging, or subjective audio-quality result is claimed.

## Remaining verification limits

- Physical iPhone Safari and real-device multitouch comfort are untested.
- Native browser simultaneous multipointer dispatch is untested; the DOM-like harness covers ownership/lifecycle behavior.
- Cloud mouse capture was unavailable; only the fallback was exercised there.
- Audio was not heard in the cloud browser.
- Frame-rate observations apply only to the stated scene, browser, backend, buffer, and device-pixel ratio.

## Mobile tap handling · 2026-12-20

Tested the page markup, styles and gesture handler in Chromium touch emulation at 390 × 844 with gameplay scripts isolated. Two quick taps on a menu button delivered two clicks. The pointer controls matched the gesture handler, and form controls retained their browser defaults. At a forced scale of 1.7, the page allowed pinch gestures over controls. The recovery state cleared at 1×. This check does not cover physical iPhone Safari or a full game session.
