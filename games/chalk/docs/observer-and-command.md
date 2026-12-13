# Observer and command controls — 1.30.1

## Watching a computer battle

Choose **Random operations**, select **Computers only**, then deploy. The bottom dock contains a team summary, the followed unit, previous/next selection, **Units**, **Follow**, **Pause battle**, playback speed and zoom buttons.

The unit list includes both playable squads, independent field squads and vehicles. **Both teams / Blue / Red** filters the list and cycling order. Changing the filter leaves the current camera target alone. Selecting a unit begins following and closes the list. Downed soldiers remain available to watch a rescue; a lost soldier or wrecked vehicle changes selection to a surviving unit, preferring the same squad and then the same team. A respawn does not unexpectedly reclaim the camera.

Drag the battlefield with mouse or touch to release automatic following and pan. Pinch, scroll or use the zoom buttons. Movement keys also pan. **Follow** returns to the selected unit. The existing map button opens an overview; select a unit to follow it or empty terrain to jump the free camera there. Observer zoom is local to the viewer and does not change the player's saved mobile or desktop zoom.

**Pause battle** stops simulation time but leaves the camera, map and roster available. The top menu's pause opens the usual menu and blocks battlefield gestures. Playback offers 0.5×, 1× and 2×; it changes the fixed-step accumulator, with each simulation step still 1/60 second. Bounded catch-up limits work when a device falls behind rather than increasing the collision or AI timestep. Faster playback can therefore run slower than its requested speed on a constrained device.

The observer hears the battlefield from the camera position. Following the opposing team, armor or a free-camera location no longer leaves the sound listener with Blue’s first soldier. Listener changes cancel pending old-perspective sounds; the observer does not inherit a soldier’s health, flash exposure or crew state.

## Authority and visibility

The observer model requires a computer-only scenario with no active or reserved human ownership. Its copied roster contains display fields, not private paths, contacts or danger maps. The renderer additionally requires the spectator marker, spectator configuration and a non-networked state before enabling full battlefield visibility. A camera flag alone cannot reveal an online match.

The underlying simulation retains each soldier's perception and last-known contact state. The viewer does not supply combat inputs, create human controllers, issue squad orders, or change vehicle crew ownership. The map reveals both extraction zones and both teams' announced support for observation. Live player views keep their existing visibility rules.

## Mobile battlefield framing

Ordinary touch play measures persistent top HUD and real lower controls. Temporary radio messages and contextual hints are local obstacles rather than new full-width camera margins. Interior following therefore remains steady when those messages change.

At a world boundary, the touch camera brings more actual map into the usable viewport while keeping the soldier clear of the HUD and transient overlays. It retains a small margin instead of forcing empty outside-map ground to occupy the usable field. This applies to ordinary mobile play in authored and generated operations; desktop following and scoped aiming use their existing rules.

## Squad leadership

A player-led main squad should follow its commander at insertion and respond to direct Move, Hold and Regroup instructions. Autonomous field squads remain responsible for their own goals. A fresh direct instruction replaces the old tactical destination, while immediate suppression, shelter, casualty aid and collision continue to constrain physical movement.

Members’ Ready and Wait requests do not replace a human commander’s order. With an AI commander, Wait briefly pauses its existing plan and Ready resumes it. Assist remains an aid instruction, rather than changing into autonomous Advance. Reissuing orders preserves contact acquisition and mandatory weapon burst recovery.

The command regressions include a long Move order with a stationary commander: a squad explicitly sent ahead must not stop solely to satisfy the autonomous squad-cohesion rule. Command authority and human/reserved crew ownership remain enforced on the server. The command tests use real navigation and physical movement, rather than treating an order label as proof that it was obeyed.

## Verification scope

Focused tests exercise the observer against an otherwise identical seeded simulation, actor/vehicle losses and replacements, full-view authorization, live player isolation, camera transforms, fixed-step playback, actual app input handlers, and player-led orders. Browser checks exercise the real controls at phone portrait, phone landscape and desktop viewport sizes. The frozen runtime passes all **1,054** full-suite tests, **1,020** frontend build tests and **633** backend tests. These suites overlap. The 52 added cases cover the new behavior; current counts are also in `public/release.json`.

These checks do not measure physical iPhone Safari touch behavior or a particular device's frame rate. This release does not add replays, online spectator seats, a strategic commander model, or persistent learning between matches.
