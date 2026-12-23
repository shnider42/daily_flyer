# DFE mobile game controls

DFE games should share recognizable controls, consistent thumb positions, and predictable settings. A player who learned one game should not have to decode an unrelated control layout in the next. Games retain their own art and action names; they use a common spatial grammar and input behavior.

This standard starts with DownSight. The adoption table below records other implementations that informed it. It does not claim that those games have been migrated.

## Why this exists

The December 1, 2026 review found useful mobile improvements isolated in individual game branches. Pocket College Hoops documents a fixed Xbox-style diamond; Pocket Gridiron provides adjustable geometry and dead zone; CHALK has independent pointers and combined aiming/firing. DownSight initially implemented another layout directly in its application and stylesheet.

DownSight's separate camera area, FIRE button, freelook button, sight controls, and Actions button had no consistent right-thumb anchor. Moving with one thumb and holding FIRE with the other left no thumb available to adjust aim. Its camera hit area also changed from the right half to the full screen width on narrower phones. Individual buttons worked, but the intended two-thumb interaction did not follow from that fact.

Deployment branches contain different source trees. Adding a guide or helper to one game branch does not update the others. Even similarly named settings had different meanings: Hoops faded complete controls while Gridiron faded their backgrounds. Shared behavior must be adopted explicitly and verified in the deployed game.

## Common layout

- Keep movement under the left thumb by default. Keep the right-thumb control group anchored at the lower right, clear of the home indicator and other safe-area insets.
- Choose the appropriate profile. Sports and discrete-action games use the fixed face-button positions **Y top, X left, B right, A bottom**. Camera-aiming games use a right stick with compact ancillary actions. Do not force a sports diamond onto a shooter. Portrait, landscape, and handedness may move or fit complete control groups; they must preserve each profile's internal positions.
- Where face letters are used, keep the letter and the current action visible together. Do not rely on color alone. Update visible labels, accessible names, and help when an action changes.
- Keep the game visible beneath translucent controls. Avoid a permanent opaque bottom console or a competing row of secondary controls around the same thumb.
- Give the primary cluster a clear hierarchy. Put infrequent actions into one labeled secondary sheet. The sheet must have an obvious close action and fit within the available viewport.
- A control's rendered hit target must be at least **44 × 44 CSS pixels**, including after fitting or scaling. Minimum sizes declared before a CSS transform are not sufficient evidence.
- Preserve room between unrelated controls. A larger slider setting must not push buttons outside the safe viewport, into the opposite thumb area, or under another interactive surface.
- Keep labels readable at every supported size. Do not fit a layout by making its text illegibly small. Desktop key hints do not belong on the mobile face buttons.
- Overlay wrappers use `pointer-events: none`; only their intended interactive surfaces accept input. Uncovered game space must remain available to the game's own gestures or taps.

The same physical slot can perform a different game-specific action. Consistency concerns position, hierarchy, behavior, and settings; it does not require identical action names in every genre.

## Profiles

### Sports and discrete actions

Use the fixed diamond with stable semantic roles. The Pocket Sports defaults are:

| Position | Role | Typical offense | Typical defense |
| --- | --- | --- | --- |
| A · bottom | Pass / select | Pass | Switch player |
| X · left | Movement burst | Sprint | Sprint |
| Y · top | Secondary action | Through pass / sport-specific action | Block / sport-specific action |
| B · right | Primary action | Shoot / attack | Steal / pressure |

Possession changes the action label and context without moving or resizing the button. Bind a press to its starting action and player; a held defensive action must not become a shot after gaining possession. Custom assignment changes move an action pair together and swap occupied assignments so each required action remains reachable.

The existing sport-specific rules are in `docs/pocket-sports-controls.md` on `feat/pocket-basketball`. Preserve those rules when adopting these shared primitives. Do not silently change an established game's mapping during a visual update.

### Camera aiming and deliberate firing

The user selected **CHALK's right aiming stick** as the preferred reference. DownSight therefore uses a **two-stick shooter profile**, not the sports diamond: movement on the lower left, one clear camera-aiming stick at the natural lower-right thumb position, and compact actions around that anchor. The right stick should be immediately recognizable and reachable without searching for an invisible region higher on the screen.

**DownSight's default controls are:**

| Control | Placement / role | Behavior |
| --- | --- | --- |
| Move stick | Lower-left thumb anchor | Move around the bay |
| Look stick | Lower-right thumb anchor | Adjust camera aim; its ordinary aiming gesture does not fire |
| Fire | Compact deliberate trigger beside the right stick | Deliberately fire; a drag on this same captured button also adjusts camera aim |
| Aim | Stable compact ancillary control | Toggle aiming down the sights |
| Cycle | Stable compact ancillary control | Attempt the firearm's cycle action once per deliberate press |
| Actions | Stable utility control outside the stick travel | Open or close the secondary action sheet |

Dragging the ordinary look stick only looks. It must not fire because the thumb crosses a button or reaches a distance threshold. Pressing FIRE establishes a deliberate firing gesture; dragging during that press continues camera control. Both paths use the same look and aiming sensitivity rules. This makes movement, camera adjustment, and firing possible with two thumbs. An optional exposed camera-drag area must remain distinct from the left movement surface and cannot become a full-width invisible overlay in portrait.

The secondary sheet retains distinct loading, unloading, inspection, and other simulator actions. Do not replace them with an automatic sequence or a changing "next action" button. Freelook and steady aim can be explicit toggles within the sheet, with clear active state, rather than additional permanent hold buttons requiring extra fingers. Scoped magnification controls remain available where applicable. Opening and closing the sheet must clear old held gameplay input and cannot turn its closing gesture into a shot.

Keep deliberate toggle state separate from held-pointer state. Closing the sheet must leave an intentionally selected mode usable, with an indication in the game view; clearing a held gesture must not immediately undo the toggle the player just selected. Define and test which transient modes reset on explicit pause or loss of focus.

CHALK's directional aiming stick with a deliberate farther-push firing zone is an established top-down variation. Use its clear two-stick organization as the reference; retain deliberate trigger control for DownSight's precision camera aiming. Do not automatically copy top-down direction or firing-strength behavior into a first-person camera. A new gesture profile requires a concrete gameplay reason and the same input/geometry verification below.

## Controls and display settings

Put touch settings together in a consistently named **Touch controls** section reachable before play and from Pause. Use native sliders and controls outside surfaces that cancel gameplay touch gestures. Do not rebuild a slider or its containing panel while the player drags it.

| Setting | Shared meaning |
| --- | --- |
| Control opacity | Opacity of each complete control, including its fill, outline, label, face letter, and stick knob. Default **45%** for new adoptions; keep existing valid saved preferences. |
| Control size | Actual displayed geometry and hit regions, with a 44px rendered minimum. Separate movement-stick and action-button sizes when their uses differ. |
| Position | Distance from screen edges and vertical lift, fitted within safe areas. A handedness option moves complete control groups without mirroring the face letters. |
| Movement dead zone | Configurable neutral area, followed by continuous movement scaling. It must match the displayed stick and have a useful visible preview. |
| Look sensitivity | Camera movement response for games with camera aiming. Keep a separate aiming-down-sights multiplier where needed. |

Opacity never changes hit geometry. Pressed and active controls brighten to full opacity with a clear fill or stroke change; released controls return to the chosen opacity. A separately named **Control background opacity** or **HUD opacity** may control only that layer; do not use the same label for different behaviors. Existing games with different semantics must migrate deliberately without silently discarding saved preferences.

Apply changes immediately in a passive preview and save automatically. The preview must never trigger gameplay. Normalize malformed stored values and retain valid values; a new setting must not erase unrelated settings, saved sessions, or progress. Reset touch controls affects this section only. Settings changes cancel held input before applying new geometry or mappings.

## Shared source and deployment

Use `shared/mobile-controls/input.mjs` for shared input behavior, `shared/mobile-controls/layout.mjs` for geometry and preference helpers, and `shared/mobile-controls/controls.css` for common styles. Game adapters supply the actions and profile; they should not reimplement pointer ownership and cancellation independently.

Some Render services publish only a game's `public/` directory. `scripts/sync-mobile-controls.mjs` packages shared files into the game's `public/dfe-controls/` directory. Run its consistency check for the game being released, for example `node scripts/sync-mobile-controls.mjs --check games/downsight`. Do not depend on a browser import that escapes the published root, and do not hand-edit a generated copy instead of its shared source. Include required new shared assets in the game's serving and build configuration.

For a new game, start from the current repository baseline containing this guide and the shared primitives. For an existing isolated game branch, bring those files forward deliberately, inspect its current controls and saved preferences, select the appropriate profile, and update its adapter. Keep propagation changes separate from unrelated game features. Record the shared version or source revision used by the adoption; deployment to one game does not imply deployment to any other.

## Input ownership and lifecycle

Each interactive surface has one owner for the duration of its gesture. Track the initiating `pointerId`, action, and relevant game context.

1. A second finger cannot steal an occupied movement, look, or held-action surface. Ignore it unless the surface explicitly implements a multi-touch gesture.
2. Capture the owning pointer when a gesture starts. Movement outside the initial element continues through that capture.
3. Only the owning pointer may update, release, or cancel that gesture. An unrelated `pointerup`, `pointercancel`, or `lostpointercapture` cannot stop another thumb.
4. Pointer release, cancellation, and lost capture neutralize their owned action. A cancellation must not synthesize a release-triggered attack.
5. Pause, open menus or action sheets, hidden pages, lost focus, orientation/viewport changes, and settings changes neutralize held gameplay input, clear pending actions, release capture, and reset pressed visuals. Resuming requires fresh deliberate input.
6. A pointer that begins on a menu or secondary sheet cannot become a gameplay gesture when that layer disappears. It must release before starting a new action.
7. A context change cannot turn an existing held press into a different action. Preserve movement through ordinary gameplay context changes where appropriate, but cancel incompatible attack state.
8. Desktop mouse and keyboard behavior remains independent of touch customization. Do not introduce double activation through a synthetic mouse or click event following a touch.

## Required verification

Check the actual game input path and rendered hit targets. A screenshot and successful sequential clicks are not evidence that simultaneous controls work.

| Case | Expected result |
| --- | --- |
| Hold movement with one pointer, use the right stick or action cluster with another | Both controls retain independent ownership. |
| Hold movement, press FIRE, drag FIRE | Movement continues, firing is intentional, and the camera follows the firing thumb. |
| Drag the ordinary look stick across FIRE | Camera control continues through capture; crossing the button does not begin firing. |
| Add or cancel a third pointer | It cannot steal or release an existing owner's gesture. |
| Release, cancel, or lose the firing pointer | Firing stops; a cancellation cannot fire a queued shot. |
| Open/close Actions, Pause, or settings during a held action | Held input and capture clear; closing or resuming does not fire or move automatically. |
| Hide the page, lose focus, resize, or rotate during input | No stuck movement, firing, freelook, or pressed visual remains. |
| Hit-test each visible button and the exposed camera region | The intended element receives the pointer; another overlay or hidden sheet does not intercept it. |
| Minimum and maximum sizes, offsets, and lift combined | All targets remain separated, on screen, and at least 44px after rendering. |
| Drag a native slider, release, reopen, and reload | The value visibly applies, persists, and does not generate gameplay input. |
| Load an older or partly invalid settings record | Valid choices survive and missing/invalid values recover safely. |
| Activate every action in the secondary sheet | Each required action remains reachable independently; active toggles are visible. |

Include portrait and short landscape views, a narrow phone, an iPhone-sized viewport, and desktop. Useful regression sizes include 320×568, 390×844, 428×746, and 844×390 CSS pixels; safe-area and maximum-setting cases matter as much as defaults. Verify the primary gesture with actual multi-pointer dispatch where supported, not only DOM `.click()` calls. Use rendered bounds and browser hit testing to verify overlap and target ownership.

Record which checks used browser emulation or a layout harness. They do not establish physical iPhone Safari multitouch comfort, browser chrome behavior, or GPU performance. For 3D performance measurements, also follow [3D game performance](3d-game-performance.md); a control-layout change does not justify new frame-rate claims.

## Adoption and evidence

This is a source audit and rollout record, not a statement that every deployment has changed. Update an adoption row only after its adapter and tests are verified, and record live deployment separately.

| Game | Source branch and relevant files | Status / remaining work |
| --- | --- | --- |
| DownSight | `feat/downsight`; `games/downsight/public/index.html`, `app.mjs`, `style.css`; shared files under `shared/mobile-controls/` | First adoption implemented and verified: CHALK-inspired two-stick profile, deliberate fire-drag, compact ancillary actions, secondary sheet, shared input and settings. Verification: 83 automated checks, 11 browser interaction checks, and 21 browser layout cases; see `games/downsight/QA.md`. Physical phone comfort remains unverified. |
| Pocket Hockey | `feat/pocket-hockey-soccer` · `daily_flyer/themes/pocket_sports_assets/core/input.js`, `core/touch-controls.js`, `sports/hockey-controls.js`, `touch-controls.css` | Engine 2.0 uses the shared sports diamond and pointer ownership from `28641f6`. The center SKILL button exposes extra moves and icon passes while the left stick stays live. Line controls follow the selected role. Legacy sizes and handedness migrate into separate hockey settings. Chromium emulation verified 36 rendered layouts across six viewports, both hands and three size profiles, plus simultaneous stick and shot, third touch, cancellation, goalie and player lock, and simulated gamepad remapping. Testing on physical phones and controllers remains open. |
| Pocket Soccer | `feat/pocket-hockey-soccer`; `daily_flyer/themes/pocket_sports_assets/core/touch-controls.js`, `core/input.js`, `touch-controls.css`; shared files under `shared/mobile-controls/` | Sports profile adopted in engine 1.9.0 with full-control opacity, bounded overlay geometry, live native sliders, migrated Soccer preferences, and shared gesture ownership. Existing A pass/switch, B shoot/tackle, X loft/cross/slide, Y lead/keeper meanings remain. Verification and live rollout are recorded in `POCKET_SPORTS.md`. |
| Pocket College Hoops | `feat/pocket-basketball`; `docs/pocket-sports-controls.md`; `games/pocket-basketball/public/touch-layout.js`, `input.js`, `style.css` | Audited reference for the diamond, action pairs, saved mapping, and whole-control opacity. Existing game-specific implementation; not migrated to these shared primitives. |
| Pocket Gridiron | `feat/pocket-gridiron`; `docs/pgi-interface-controls.md`; `daily_flyer/themes/pocket_gridiron_assets/ui-settings.js`, `ui-settings.css`, `ui-panel.js` | Audited reference for bounded geometry, adjustable dead zone, settings preview, and pointer lifecycle. Its background-only opacity is a distinct existing preference. Not migrated. |
| CHALK | `feat/chalk-mogadishu`; `games/chalk/public/touch-input.mjs`, `app.mjs`, `settings.mjs` | Audited reference for two-thumb aiming/firing, floating origins, and pointer ownership. Retains its directional-stick profile. Not migrated. |
| Pocket Volleyball | `feat/pocket-volleyball`; `games/pocket-volleyball/public/index.html`, `app.mjs`, `style.css` | Audited legacy two-column action layout. Requires a deliberate mapping/geometry review before adopting the diamond. Not migrated. |

Audit source snapshots: DownSight `2beb5969946f8200d7ca0fc16510ac6b6cfe5ac6`; Hoops `4bb6dbc373079636f73d984440f03f18a0583931`; Gridiron `6c339b0ee99044acf464128d0730c85262b5cce6`; CHALK local release `38020a7` (deployment branch listed above). Inspect the current branch head before changing a game; these snapshots identify the evidence, not a required rollback target.
