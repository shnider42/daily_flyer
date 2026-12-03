# HOLLOW REACH — release verification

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
