# Rising Earth — verification

This record separates current v0.3 verification from historical v0.2 and v0.1 evidence. Browser checks use the supported cloud Chrome browser and the local preview. The cloud environment's rendering and capture restrictions are listed below; these checks do not establish performance or native input behavior on a user's device.

## Automated checks — v0.3

**81 tests passed across 11 test files.** The main-module Node syntax check and `git diff --check` also passed. The seven existing test files passed again, with four new files covering the character and fieldwork additions:

| New suite | Tests | Coverage |
| --- | ---: | --- |
| `character-v3.test.mjs` | 6 | Dedicated Bulma model and radar; mentor identities and rigs; talking, working, head tracking, and blinking; finite transforms; bounded model complexity; shared-resource isolation and idempotent disposal. |
| `side-stories.test.mjs` | 12 | Old-save defaults; six optional requests; valid early finds; prerequisites and distinct objectives; one-time rewards; tracking; bounded workshop costs and real stat changes; malformed input and immutable state. |
| `field-activities.test.mjs` | 6 | World-specific equipment placement; swept precision-target contacts; correct target height; reusable frames and save reload; distance culling; finite animation and resource disposal. |
| `hub-world.test.mjs` | 5 | Authored Capsule, Turtle School, and Namek activity spaces; mentor access; dry, clear objective locations; finite and bounded scene geometry; preserved breakable rosters and spawns. |

Settings was observed with **27 game actions and 54 editable binding slots**, matching the central action registry and deterministic binding coverage. The complete binding UI suite was **not rerun in v0.3**; its v0.2 results remain separately recorded below.

## Browser fieldwork fixtures — completed in v0.3

These checks used controlled adventure fixtures loaded through the ordinary **Import save** interface, with relocations between test sites. They exercised the real interaction and projectile paths; they do not represent a manually played campaign or uninterrupted travel between every objective.

### Bulma, Dragon Radar, and workshop

The complete repair/calibration/workshop flow passed:

- Three distinct radar components were recovered using actual Interact actions.
- Returning the accepted request through conversation unlocked the **80 m Dragon Radar**; collecting the components alone did not perform the hand-in.
- Three distinct survey stations recorded after **1.8 seconds of stationary simulation time** each.
- An explicit calibration hand-in unlocked the workshop.
- A Vitality capsule purchase spent **110 Zeny** and increased maximum health by **18**.
- A Radar amplifier purchase spent **90 Zeny** and increased receiver range from **80 m to 120 m**.
- The resulting request progress, unlocks, and upgrades persisted after reload.

The first survey harness attempt exceeded its 18-second wall-clock wait because the simulation advanced slowly in this environment. The test wait was increased to 60 seconds; the game's 1.8-second simulation requirement was unchanged.

### Krillin precision practice

Actual projectiles were used against the authored reusable frames:

- A normal ki blast made contact without awarding precision credit.
- Destructo Disc credited the first distinct frame.
- Hitting that frame again granted no additional progress, XP, or Zeny.
- Hitting the second distinct frame changed the accepted request to **ready**, without automatically granting its hand-in reward.

The targets remained reusable equipment and did not count as enemy kills. A test-only cooldown wait was corrected to wait for exactly zero before attempting another paid throw; no gameplay cooldown change was needed.

No new game errors were observed in these checks. The original adventure and settings were restored after the fixture work.

## Characters and responsive UI — completed in v0.3

Bulma's actual animated model was visually reviewed at desktop and mobile sizes in the **Canvas 2D compatibility renderer**. The turquoise hair silhouette, face, Capsule field outfit, and handheld radar read as a distinct character.

Conversation bounds and control hit tests passed at **1280×720, 390×844, and 844×390 CSS pixels**. An initial desktop grid sizing defect placed the action buttons below the panel. A definite panel height and bounded grid row corrected it; the action and topic controls were checked again at all three sizes.

The compact touch review found two overlapping HUD elements at **844×390**. The optional tracked-request card is now hidden in short touch landscape, with Requests still available through the menus. The expanded Dragon Radar was moved into the space between the touch clusters. In the final browser check its bounds were approximately **x266.36–476.36, y10–276.39**. All six primary controls were inside the viewport, passed their center hit tests, and had **no overlap with the radar panel**. The radar's **44 px close button** also passed its hit test.

These are browser layout and input-target observations. They do not establish physical thumb comfort or native phone pointer capture.

## Rendering samples — v0.3

Two 30-second fixed-scene samples used cloud Chrome 156 on Linux, DPR 1, Auto quality, Earth position `(15.530239994170685, 4.368327669433891, 26.987904377554774)`, yaw 0.25, and pitch 0.12. Both samples used **Canvas 2D compatibility**, not WebGL, and measured child-window requestAnimationFrame intervals. The scene and camera were held constant. Unit validation briefly ran concurrently during the first sample.

| CSS viewport | Scene buffer, start → end | Sample duration | Frames | Mean FPS | p50 interval | p95 interval | Worst interval |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2560×1440 | 905×509 → 905×509 | 30.11 s | 36 | 1.2 | 1033.1 ms | 1049.8 ms | 1049.9 ms |
| 1280×720 | 884×497 → 814×458 | 30.21 s | 67 | 2.2 | 50.1 ms | 1033.2 ms | 1066.4 ms |

These are poor playback rates in the test environment. The measurements do not isolate application CPU cost from cloud-browser scheduling or concurrent work, and they do not establish a GPU or physical-device performance budget. The results are recorded without claiming that the new build improved rendered performance. No new game errors were observed; the original settings and viewport were restored.

Native pointer capture was not retested in v0.3. The previously observed `WrongDocumentError` and disabled WebGL environment remain relevant limitations, as detailed below. No full manual campaign playthrough, WebGL visual validation, or hardware FPS target is claimed.

## Version history and release boundary

The following v0.2 and v0.1 sections are historical evidence. Their original counts and rendering samples should not be presented as newly completed v0.3 checks. All four temporary browser-harness copies were compared with their `tests/browser/` sources and removed from `dist/` before packaging. A successful deployment and public-page reachability require separate hosting checks.

## Automated checks — v0.2

**52 tests passed** across seven suites:

| Suite | Tests | Coverage |
| --- | ---: | --- |
| `progression.test.mjs` | 15 | Full Earth-to-Namek objective sequence; technique/world prerequisites; out-of-order exploration; Roshi return lesson; duplicate rewards; invalid saves; training, healing, and defensive damage. |
| `progression-v2.test.mjs` | 6 | Krillin's prerequisite and dialogue; optional lesson without campaign/reward changes; repeated conversations; legacy save defaults; bounded, world-scoped destruction persistence. |
| `bindings.test.mjs` | 9 | All registered actions; legacy controls migration; independently cleared slots; conflict swaps; held-input ownership; browser shortcuts; keyboard/mouse/wheel resolution; malformed saved bindings. |
| `animation.test.mjs` | 5 | Blended guard/charge/flight/dodge transitions; pose consistency at 30, 60, and 120 update steps per second; distinct combo impacts; disc preparation/throw; Krillin and finite transforms. |
| `destruction.test.mjs` | 5 | Prop intersections; damage stages; removal of only the broken collider; idempotent restoration; invalid damage; bounded debris; authored prop placement and Krillin clearance. |
| `physics.test.mjs` | 6 | Cylinder cover and roof intersections; origins inside solids; swept sphere contacts; target-before/behind-cover ordering; stationary/vertical contacts; tangency and near misses. |
| `integration.test.mjs` | 6 | Actual world rosters completing the story; usable world spawns and collectibles; intentional actor types; finite effects; local module imports contained in deployed assets. |

The animation update-rate tests are deterministic simulation checks. They do not measure rendered FPS or establish performance on a desktop or phone GPU.

## Browser controls — completed in v0.2

The v0.2 Settings interface exposed **25 game actions and 50 independently editable binding slots**. The browser suite exercised the actual settings and gameplay input handlers, including:

- Keyboard rebinding and using the reassigned action.
- A conflicting key swapping assignments without creating duplicate actions.
- Clearing one slot without restoring the cleared default.
- Capturing mouse buttons and mouse-wheel directions as bindings.
- Cancelling capture without changing the existing controls.
- Multiple mouse-button input and release ownership.
- Reload persistence for both slots, swaps, and explicit clears.

The touch ownership suite passed at **1280×720 CSS pixels**:

- Movement and look retain independent pointer owners.
- A third pointer cannot steal or cancel either thumb.
- Looking across Strike does not start attacking.
- Movement and deliberate Strike dragging operate together.
- Lost Strike capture stops attacking without releasing movement.
- Pausing and opening/closing Actions clear held input and pressed visuals.

These touch checks use synthetic pointer events routed through the real control handlers. They establish control ownership and state transitions; they do not establish native phone pointer capture, physical thumb comfort, or device performance.

## Flight and technique fixture — completed v0.2 checks

The browser fixture constructs a post-Piccolo adventure using progression events and loads it through the ordinary **Import save** interface. It is an isolated test setup, not a manually played campaign completion.

Completed observations:

- Taking flight selects the new **18-meter** initial target height.
- Ascending exceeds **55 meters**, demonstrating height above the previous ceiling.
- The rebound X descent input lowers the flight target.
- F switches flight off; gravity returns the fighter to the original ground height. The final observed fall took about 2.10 simulation seconds from approximately 51 meters above ground.
- Destructo Disc enters its real windup and spends approximately 24 ki once (102.00 to 78.10, including regeneration).
- Another press during windup does not restart casting or charge ki again.
- The released disc enters cooldown, which rejects a second paid throw.
- The original adventure is restored through Import save, and no new game errors are observed.

An earlier run timed out at the landing check. After adding diagnostics, the same height assertion and 10-second timeout passed without a gameplay or timeout change. The earlier timeout's cause was not established. These checks do not claim enemy piercing, scenery destruction through the full browser attack path, or a full manual campaign playthrough; those interactions have deterministic module coverage where listed above.

The default and maximum-size touch layout matrix was also rerun in v0.2 at **2560×1440, 1280×720, 390×844, 844×390, and 320×568 CSS pixels**. All six primary controls remained inside the viewport, separate, at least 44×44 CSS pixels, and correctly hit-testable at their centers.

## Rendering samples — v0.2

Two 30-second fixed-scene samples used cloud Chrome 156 on Linux, DPR 1, Auto quality, Earth at `(15.53024, 26.98790)`, yaw 0.25 and pitch 0.12. The scene and camera stayed constant. The harness measured child-window requestAnimationFrame intervals after three seconds of settling. Both samples used **Canvas 2D compatibility**, not WebGL.

| CSS viewport | Scene buffer, start → end | Sample duration | Frames | Mean FPS | p50 interval | p95 interval | Worst interval |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2560×1440 | 905×509 → 905×509 | 30.34 s | 71 | 2.3 | 50.0 ms | 1033.1 ms | 1033.2 ms |
| 1280×720 | 601×338 → 576×324 | 30.26 s | 107 | 3.5 | 33.3 ms | 1033.1 ms | 1049.9 ms |

The long frame gaps make these poor playback results in this environment. They are recorded rather than discarded; the samples do not isolate browser scheduling from application CPU cost and do not establish a hardware performance budget. Reducing the CSS viewport did not eliminate the long gaps. No game errors were observed, and the harness restored the original settings and viewport. WebGL and physical-device performance remain an explicit release limitation.

## Camera capture and graphics limitations

The cloud browser rejected native pointer capture with **`WrongDocumentError`**. Therefore continuous native pointer-lock capture, release, and recapture remain **unverified in this browser environment**. Successful binding and drag-mode checks do not substitute for a native capture test on the user's desktop. The rejection does not establish that a normal public browser visit will fail in the same way.

The cloud browser also reports **`GL_RENDERER = Disabled`** and cannot create a WebGL context. Browser inspection uses the **Canvas 2D compatibility renderer**. The primary WebGL path remains the default on capable devices.

The compatibility renderer projects the same live scene and animated characters with simplified continuous terrain, cheaper foliage, approximate sky/water, and no dynamic shadows. It reads changed instance matrices/colors and skips hidden or zero-scale instances, so destruction can use the same prop state and collision removal. Debris shrinks and expires in this path; its custom per-instance alpha shader belongs to WebGL.

Full WebGL lighting, shaders, shadows, GPU memory behavior, and hardware performance remain unverified on a real desktop or phone. No desktop-60-FPS or mobile-30-FPS claim is made. The graphics report records backend, viewport, DPR, buffer size, frame-time statistics, draw counts, and the latest locally recorded error.

## Unexpected exit and error recovery

The user's earlier unexpected exit has **no captured error report identifying its cause**. The previous Ctrl descent binding could combine with W to invoke the browser's close-tab shortcut, but that remains a plausible explanation, not a confirmed diagnosis. The default descent binding is now X.

Code review confirms a recovery path for runtime errors, rejected asynchronous operations, and graphics-context loss. It stops the frame loop, attempts to save progress, releases controls, and shows reload/export/error-copy actions. The latest error is stored locally and can be included in the graphics/error report. Pending attacks are cancelled on interruption, active-world coordinates are guarded during saving, and delayed travel/respawn callbacks check the expected mode before applying changes.

This documents the implemented recovery path and review. It does not assert that the user's original event was reproduced or that every browser/OS termination can be recovered by page JavaScript. A native tab close or process termination may not provide an application exception to record.

## Previous-version gameplay evidence — v0.1

The following checks were completed on **v0.1**. They remain historical evidence and must not be presented as newly executed v0.2 results:

- Main menu, new fighter setup, New Journey, and Continue operated.
- Real player movement changed world position.
- The Roshi conversation advanced the opening quest.
- Melee destroyed a training dummy and changed the actual counter from 0/3 to 1/3.
- Target lock identified the nearby dummy.
- Reload restored character, position, and quest progress.
- Opacity adjusted without replacing the active slider DOM node and persisted after reopening settings and reloading.
- The earlier touch suite checked independent ownership, deliberate Strike, third-pointer cancellation, lost capture, and interruption resets.
- Actual DOM bounds and hit testing passed for six primary touch controls at **2560×1440, 1280×720, 390×844, 844×390, and 320×568 CSS pixels**.
- All five layouts also passed with maximum movement/look/action sizes, right inset, and vertical lift. Primary targets remained at least 44×44 CSS pixels, inside the viewport, separate, and hit their own visible controls.
- No unhandled game exceptions were observed in the finalized v0.1 harness.

The v0.2 binding, touch ownership, layout matrix, flight and technique results are recorded above. The earlier opening campaign route was not repeated as a complete timed playthrough.

## Harness, release, and scope

The temporary same-origin browser harness lives in `tests/browser/`. Its ordinary input suites use the real UI/input handlers and read diagnostics. Its prominently labelled advanced fixture uses the normal save-file import flow and should restore the original test adventure afterward. Keep harness copies out of `dist/` before packaging.

This is a single-player first chapter with thirteen campaign objectives and three explorable worlds. Earth has the deepest opening content; Namek has a shorter village/scout/collectible chapter; King Kai is a compact optional training world. Deterministic integration checks cover the campaign; the previous manual route covered the opening mentor and dummy combat. No full timed browser campaign playthrough is claimed.

This source record covers pre-publication verification. The public target is a free Render Static Site on the isolated `feat/rising-earth` branch, publishing `games/rising-earth/dist`. Deployment success and public-page reachability must be checked separately from these local tests.

## Mobile tap handling · 2026-12-20

Tested the page markup, styles and gesture handler in Chromium touch emulation at 390 × 844 with gameplay scripts isolated. Two quick taps on a menu button delivered two clicks. The pointer controls matched the gesture handler, and form controls retained their browser defaults. At a forced scale of 1.7, the page allowed pinch gestures over controls. The recovery state cleared at 1×. This check does not cover physical iPhone Safari or a full game session.
