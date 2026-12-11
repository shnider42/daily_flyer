# Pocket Boxing 1.0 — release verification

Date: December 11, 2026.

## Automated evidence

Release gate: **47 tests passed** (27 engine, 12 input, 8 settings), module syntax checks passed, and the shared-control consistency check passed.

- Engine tests cover delayed impacts, hit range/facing, each punch, high guard/body interaction, slip/counter windows, attack recovery/input buffering, stamina, guard exhaustion, normalized movement, body containment at ropes, separation and knockback, frozen knockdown clock, held recovery, KO/TKO, shared AI/human recovery rules, round judging and decisions, training, finite seeded bouts, and frame-rate equivalence.
- Input tests dispatch independent pointer events through the actual boxing adapter with DOM-like event targets: movement plus actions, unrelated third-pointer cancellation, touch guard toggle and auto-lowering, captured recovery outside the control container, attack cancellation, no key-repeat attacks, focus/visibility/resize resets, remapping, two-player isolation, and inactive player-two pause bindings.
- Geometry tests cover 30 combinations of 320×568, 390×844, 428×746, 844×390, and desktop dimensions, including maximum sizes/offsets, handedness, 44px minimum targets and overlap checks.
- Settings tests cover invalid/missing records, bounds, duplicate key normalization, partial saves preserving existing preferences, safe extra keys, ladder/counter normalization, reduced-motion defaults, and unavailable/full storage.
- Deployed shared input, layout, and CSS copies are checked against their source.

## Browser checks

Desktop Chrome preview exercised the actual menu, starting a bout, keyboard movement and punching, visible damage, pause and settings. No game-origin errors were reported by the browser during those checks.

Phone-size checks use an actual 390×844 browser iframe, not a physical phone. The menu fits, training launches, the touch diamond and movement stick are visible, Guard toggles on and is visibly active, and an attack lowers it. Browser-measured controls are inside the viewport, pass center hit-testing, and have 62×62 punch targets, 80×44 utility targets, and a 96×96 movement stick at default settings. Released opacity is 45%; active Guard is 100%.

The final browser pass also exercised 320×568, 428×746 and 844×390 viewports. At 320×568, all four size/position settings were moved to their maximum values through the native sliders. The fitted buttons remained 44×44, utility buttons 72×44, and the stick 72×72; every target stayed on-screen and passed browser center hit-testing. Settings displayed the fitted-size explanation. Resetting touch controls restored the defaults.

At 844×390, the default targets remained 62×62 for punches, 80×44 for utilities, and 96×96 for movement. The closer camera framed both fighters between the two control groups. At 390×844, it enlarged the fighters and followed their midpoint above the controls. A separate framing harness checked 72 viewport/settings/fighter-position combinations and 360 moving frames; the static arena was built once and reused while the camera moved.

Keyboard rebinding was exercised in the browser: Jab was changed from J to U, the visible binding updated, and resetting restored J. Escape closed Settings and returned to the paused bout. Touch-mode selection survived page navigation/reload. Browser checks used a local preview; production availability is verified separately through the Render deploy and live URL.

## Limits

- Native iPhone Safari safe-area/browser-chrome behavior, physical multitouch comfort, sound through actual speakers, and low-end-device performance remain unverified.
- Multi-pointer ownership is verified through the adapter test harness; browser UI smoke checks use individual mouse/keyboard gestures.
- AI balance samples establish active opponents and reject a universal heavy-punch spam strategy. Scripted policies have precise distance control and do not establish human difficulty. More experienced playtest feedback should guide future tuning.
- This is local single-player / same-keyboard multiplayer. Online networking is not implemented.
