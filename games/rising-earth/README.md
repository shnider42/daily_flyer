# Dragon Ball Z: Rising Earth — v0.3

A standalone Daily Flyer Engine fan-game prototype: a third-person action RPG set around the early Saiyan era. Play as a new Turtle School student, train from a low starting power, and earn techniques and access to three explorable worlds through an original side story.

Version 0.3 adds distinct character models, animated close-up conversations, six optional mentor requests, a working Dragon Radar, and Bulma’s equipment workshop. It builds on the continuous mouse camera, complete input rebinding, blended combat animation, higher flight, Destructo Disc, and persistent scenery destruction from v0.2.

## Run and deployment layout

Serve `dist/` with a static HTTP server. The game uses local assets and needs no package installation, external CDN, account service, or backend. Run `npm test` for the automated checks and `npm run check` for the main module syntax check.

The standalone Site checkout retains its own source repository and `.openai/hosting.json` identity. The public hosting target is a **free Render Static Site**, using the isolated `feat/rising-earth` branch of `shnider42/daily_flyer` and the publish directory `games/rising-earth/dist`. No server process or paid compute service is required. Render's workspace bandwidth and build allowances still apply.

Keep this game separate from `daily_flyer/master`, the DFE directory, and unrelated game deployments. A deployment URL and a successful deploy must be recorded from the hosting service; this README does not assert that a particular build is live. See [QA.md](QA.md) for the verification record.

## Play and progression

The opening route is:

Roshi introduction → three dummies → return to Roshi → three Saibamen → Piccolo introduction → charge ki and practice blasts → Piccolo sparring → Raditz → travel to Namek → Dende → scouts → Elder → three Namek Dragon Balls.

Flight unlocks after Piccolo's trial. King Kai's world opens at level 4 or after Piccolo. Namek opens after Raditz. Kamehameha opens after Raditz, or at level 5 with Ki rank 2. Seven optional Earth Dragon Balls grant a persistent wish bonus.

Earth contains the main opening chapter. Namek has a shorter village/scout/collectible chapter, and King Kai's planet is a compact training world. Body, Ki, and Spirit training affect health, energy, damage, movement, and recovery. Leveling grants training points; Zeny can also buy small permanent training improvements and Senzu beans.

This is a single-player fan adventure with original procedural models and synthesized effects. Transformations, additional sagas, large cities, voiced dialogue, and multiplayer are outside the current build.

## Characters, conversations, and fieldwork

Bulma now uses a dedicated model rather than a generic player fighter: turquoise bob, blue eyes, mustard Capsule field vest, scarf, utility capsules, gloves, boots, and a handheld Dragon Radar. Her radar-reading and workbench gestures blend into conversation. Roshi, Krillin, Piccolo, Dende, the Elder, and King Kai each have distinct face, clothing, proportion, prop, or animation details.

Speaking to a mentor brings the game camera around for a three-quarter close-up. Topics, optional requests, training, supplies, and Bulma’s workshop are available through the conversation panel. Nearby mentors turn toward the player, track the player with their head, and occasionally speak a short ambient line. Combat and campaign actions remain in their existing progression order.

The Capsule Outpost has a service canopy, workbench, radar and capsule tray, instruments, storage, and shuttle maintenance details. Kame House has Turtle School equipment, weighted shells, banners, a meal area, Turtle, and a small boat. Namek’s landing has an expedition workbench, survey instruments, supplies, cot, and capsule.

### Optional requests

Accept a request in conversation, follow the mint-colored marker or Requests menu, and return to the requesting mentor for its one-time reward. Valid early finds are remembered. Optional jobs do not skip the campaign.

| Request | Mentor / location | Playable objective | Reward |
| --- | --- | --- | --- |
| A signal worth finding | Bulma, Earth | Recover three distinct radar parts near the outpost | Dragon Radar, 40 XP, 90 Zeny |
| Three points make a map | Bulma, Earth | Record coast, forest, and valley readings | Workshop access, 65 XP, 110 Zeny |
| A smaller opening | Krillin, Earth | Hit both reusable precision frames with Destructo Disc | 65 XP, 110 Zeny, 1 training point |
| The long way home | Roshi, Earth | Visit three conditioning posts on foot and complete a Training drill | 60 XP, 90 Zeny, 1 Senzu |
| What the village needs | Dende, Namek | Recover three supply capsules | 80 XP, 130 Zeny, 2 Senzu |
| Under three suns | Bulma, Namek | Record three distinct Namek survey readings after helping Dende, with the repaired Dragon Radar | 90 XP, 170 Zeny, 1 training point |

Use Interact near a component to recover it. Survey readings take **1.8 seconds of uninterrupted simulation time** while standing beside the station. Moving, attacking, taking damage, flying, or pausing cancels the reading. Training checkpoints record automatically when walked through. Practice frames stay available after their first successful disc hit; ordinary blasts do not satisfy the exercise.

### Dragon Radar and workshop

After Bulma repairs the receiver, **T** toggles a separate green Dragon Radar by default. It displays actual remaining Dragon Ball signals within its range, with a north-up grid and nearest-signal readout. The binding is editable, and Radar is also available through Actions. The original world map and minimap remain available. Before the receiver is repaired, both reveal Dragon Balls only within 20 m; the repaired receiver and its upgrades extend detection on the map, minimap, and Dragon Radar, giving the equipment a practical exploration benefit.

After completing Earth calibration, visit Bulma to install upgrades with Zeny:

| Upgrade | Maximum ranks | Effect per rank |
| --- | --- | --- |
| Vitality capsule | 3 | +18 maximum health |
| Ki reservoir | 3 | +12 maximum ki |
| Radar amplifier | 2 | +40 m receiver range; direction readout at rank 1, star identification at rank 2 |
| Ki regulator | 2 | +0.4 ki regenerated per second and +2 ki charged per second |

The starting receiver range is 80 m, reaching 160 m with both amplifier ranks. Purchases enforce their listed cost and rank limit, persist in the save, and require the current world’s Bulma to be nearby.

## Desktop controls

**Mouse capture is the default.** Starting or resuming requests capture when the browser permits it. If capture has not been granted, click **Capture mouse & play**. Once captured, moving the mouse turns the camera without holding a button. Menus release the cursor. Escape releases capture through the browser and pauses gameplay.

Settings also offers an optional **Drag camera** mode. Its default look input is held right mouse. Camera distance, sensitivity, vertical inversion, and shake are adjustable.

All **27 game actions** have editable primary and secondary bindings in **Settings → Keyboard & mouse**. Select a slot and press a key, click a mouse button, or scroll. A conflicting binding swaps with the previous assignment; each slot can also be cleared. Changes persist in the current browser. The table below describes defaults, not additional hidden shortcuts.

| Action | Primary default | Secondary default |
| --- | --- | --- |
| Move forward | W | Up arrow |
| Move backward | S | Down arrow |
| Move left | A | Left arrow |
| Move right | D | Right arrow |
| Sprint / flight boost | Left Shift | Right Shift |
| Jump / ascend | Space | — |
| Descend | X | — |
| Take flight / land | F | — |
| Melee attack | Left mouse | J |
| Ki blast | K | — |
| Dodge | L | — |
| Hold to charge ki | Q | — |
| Hold to guard | C | — |
| Lock / release target | R | Tab |
| Kamehameha | V | — |
| Destructo Disc | G | — |
| Use Senzu bean | H | — |
| Interact / advance dialogue | E | Enter |
| Journey and map | M | — |
| Open / close Dragon Radar | T | — |
| People and field requests | N | — |
| Pause / resume | Escape | P |
| Actions menu | B | — |
| Capture / release camera | Backquote | — |
| Hold to look in drag mode | Right mouse | — |
| Move camera closer | Wheel up | — |
| Move camera farther | Wheel down | — |

Descent defaults to **X** so it does not combine Ctrl with forward movement and trigger Ctrl+W. Browser and operating-system shortcuts remain browser-owned. In particular, rebinding the game's Pause action cannot change Escape's native pointer-capture release behavior. The binding interface rejects reserved shortcuts and explains modifier or side-mouse-button conflicts where applicable.

## Combat and flight

Melee uses a three-hit combination with distinct anticipation, strike, and recovery timing. A short input buffer helps consecutive strikes flow together. Movement and articulated poses blend across walking, attacking, guarding, charging, dodging, and flight. Bosses resist interruptions from light hits; finishers and beams create stronger openings.

Ki blasts, Kamehameha, and the disc follow the camera's aim direction, with target lock available when desired. Terrain and solid scenery block attacks. Breakable cover receives damage before an enemy behind it. Guard consumes ki when absorbing a hit; dodge grants a short invulnerable window. Charging is most effective when the player has room to stop moving.

Flight starts with a target height of **18 meters above the local ground**, with an adjustable flight-height ceiling of **100 meters**. Hold Ascend or Descend to change the target height at **12 meters per second**, or **18 meters per second while boosting**. Vertical movement eases toward that height. Flight consumes ki; running out returns the fighter toward the ground. Mobile Ascend and Descend actions adjust the target in six-meter steps.

### Krillin and the Destructo Disc

Krillin waits at the training clearing near Kame House, at world coordinates `(20,44)`. Return after Roshi teaches the basic ki blast to learn the disc. This is an optional lesson and does not replace or advance a campaign objective.

The Destructo Disc costs **24 ki**, takes **0.6 seconds** to form, and has a **three-second cooldown**. Its default key is **G**. Aim before committing: once released, it travels straight and does not home in. It can damage **up to two distinct opponents**, and it continues through scenery only if that impact destroys the prop. Surviving cover and protected structures stop it. An unguarded hit can interrupt formation.

### Destructible scenery

The first destruction layer contains **15 props on Earth** and **seven on Namek**. Pale boulders and wooden crates are authored around training and combat areas. Crates have 32 HP; boulders have 92–110 HP. Damage darkens the prop and exposes rock fractures. Destroying it removes its collider, leaves low rubble, and emits a small amount of debris.

A basic blast can weaken a boulder before a disc cuts through it. A beam can destroy its first breakable obstacle, but that release still ends at the original impact point. Quest buildings, mentors, terrain, and the larger landscape remain intact. Debris uses a fixed pool of 72 pieces and disappears after its short lifetime. The destroyed state persists separately for each world in the adventure save.

## Touch controls

The shared DFE layout uses a movement stick on the left and a look stick on the right. Strike sits beside the look stick and requires a deliberate press; dragging Strike can also turn the camera. Actions, Ki, and Dodge occupy the row above.

The Actions menu contains charging, guarding, flight, height changes, target lock, Kamehameha, Destructo Disc, Senzu, Dragon Radar, field requests, and the journey menu. Control opacity, sizes, spacing, lift, dead zones, and look sensitivity are adjustable and saved. Pointer owners remain independent, and held input is cleared when menus, focus changes, or control layout changes interrupt play.

## Saving, moving hosts, and recovery

Progress autosaves during play on a five-second timer and after important state changes. It also saves when opening menus and when the page loses focus or is left. The save includes the fighter, campaign, collectibles, training, destroyed scenery, accepted and completed requests, recovered field objects, recorded surveys, and workshop ranks. Older saves receive empty optional systems without losing campaign progress or bindings. Settings and bindings are stored separately in the same browser.

**Saves belong to the browser origin that created them.** A save on the private ChatGPT Site does not automatically appear at a new Render address. To move it, open **Settings → Export save** on the old address, then **Settings → Import save** on the new address. There is no cloud sync or cross-device account save service.

Unexpected runtime errors or graphics-context loss stop the simulation and show a recovery panel with reload, adventure export, and error-copy actions. The latest error record remains local to the browser and can be included in **Copy graphics & error report**. Pending attacks are cancelled when play is interrupted, and delayed travel/respawn callbacks do not resume a faulted game. Resume from the last successfully saved adventure after reloading.

## Architecture and rendering

The main app owns the live simulation, camera, menus, and persistence. `bindings.mjs` is the single source of desktop action bindings. `progression.mjs` provides pure, immutable RPG state operations. `physics.mjs` provides segment intersection helpers. `world.mjs` authors deterministic environments, while `destruction.mjs` handles breakable props and bounded debris. `actors.mjs` owns articulated models, pose blending, pooled VFX, and auras. `characters.mjs` supplies original character profiles and conversation topics. `side-stories.mjs` owns optional request progress and bounded upgrades; `field-activities.mjs` supplies their visible equipment and swept target contacts. `hub-art.mjs` batches authored workshop and camp details into shared world surfaces. Audio is synthesized locally. Three.js r160 is vendored with its MIT license.

WebGL is the primary renderer. The graphics buffer has a pixel budget independent of CSS interface size. Auto can lower resolution after sustained slowdown without changing simulation speed or cancelling held input. Performance mode removes dynamic shadows. A copyable graphics report records viewport, internal buffer, frame timing, and draw counts.

If WebGL is unavailable, the Canvas 2D compatibility renderer projects the same live scene with simpler terrain, foliage, sky, and water. Destruction uses the same prop state and collision removal. The fallback renders debris shrink/expiry; the per-instance alpha fade belongs to the WebGL path.

Follow the [DFE 3D performance guide](../../docs/3d-game-performance.md) when integrating this game into the shared repository. Record actual browser and hardware validation in [QA.md](QA.md); automated simulation results do not establish GPU performance or native touch comfort.
