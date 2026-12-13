# Civilian observation and casualty care

Release: 1.31.0 · 13 December 2026 · network protocol 17

## Using the new controls

Open **Settings → Interface → Combat controls & HUD opacity**. The saved slider ranges from 15% to 100% and affects the combat HUD, spectator dock and touch controls. Each surface receives the opacity once. Pause and settings dialogs retain their full opacity, and hit targets do not shrink.

In a computer-only battle, **Hide UI** removes the interface and tactical scene annotations. This includes names, wounded text, health indicators, selection rings, objective/call-in markers, pings, crosshairs and the minimap. Physical terrain, people, weapons, smoke, flashes and destruction remain. An opaque **Show UI** button with a minimum 44×44 px target restores the interface. Escape still opens the menu on a keyboard.

## Two spectator perspectives

Choose **Random Operations → Computers only → Observer perspective**:

| Perspective | Movement and information | Sound | When the viewed person dies |
|---|---|---|---|
| Free camera | Follow either team, pan, zoom, open the overview and inspect the unit roster. Optional clean view hides annotations. | Listener at the rendered center of the camera. Actual nearby voices use physical local routing; no synthetic military radio feed. | Existing automatic follow selection remains available. |
| Civilian | One real unarmed civilian. Movement stick or movement keys; hold Run or the rebound Sprint key. No weapon, orders, map, roster, optics or call-ins. | Listener at the civilian's body, with their own footsteps, flash exposure and injury state. | Actual death returns to the free camera at the body's position. The team match continues under its own conditions. |

The **Civilian observer** preset provides a ready-made urban setup. The perspective is a local computer-battle option. It does not occupy a human seat and is normalized away for solo and online team/co-op configurations. If ambient civilians are disabled, one native civilian is created for the observer at a deterministic collision-safe position. Reinitializing cannot grant a second life.

Civilian world presentation is always free of tactical annotations, even when movement controls are visible. Explicitly hiding the entire UI also hides movement and Run; Show UI restores them. Civilian play remains at 1× speed. The full menu can pause the local battle.

### Personal perception

Civilian sight uses one body and the ordinary wall, smoke, night-distance and flash rules. It never inherits Blue or Red squad eyes, optical equipment, shared contacts, squad orders or a spectator roster. Terrain exploration has a separate fog-memory layer. Personal fog remains enabled even if the general generated-game fog switch is off.

Visible actors/events are filtered before presentation. Locally audible reports from hidden sources use anonymous coarse localization and reveal no hidden shooter identity or target. Free-camera observation does not supply any additional perception to the actual AI. Both observer types hear physical nearby speech rather than acquiring a squad radio connection.

## Wounds, aid and physical recovery

Incapacitating impacts create authoritative injury state. Ordinary bullets and weak/non-incapacitating blasts cannot cause limb loss. A sufficiently severe supported explosive hit can remove one leg, using a deterministic bounded chance. Presentation uses muted small wound marks and a changed body silhouette; blood effects can be disabled without restoring a missing limb. Persistent bodies carry their injury state.

Ordinary generated casualties retain their 30-second bleed window; authored soldiers retain 85 seconds. The embodied civilian uses 24 seconds. Severe blast injuries have an 18-second window. These are game balance rules, not clinical claims. Further impacts can worsen a downed casualty or reopen a stabilized wound.

Bleeding increasingly desaturates the battlefield, darkens its edges and adds up to 2.6 px of blur. Controls stay sharp. Reduced motion caps the blur at 1.1 px and avoids pulsing/shaking feedback. Blood effects off uses a neutral vignette. Death or successful stabilization clears the active bleeding effect.

**Hold Assist and move** beside a friendly casualty to drag them. The helper slows and cannot fire, reload or throw equipment. The pair uses short swept collision steps: if the casualty cannot fit through a wall, doorway or vehicle gap, the helper cannot pull them through it. Release Assist to put them down. **Stop moving while still holding Assist** to provide treatment. Dragging remains possible when medical supplies are exhausted.

Generated-operation treatment consumes an existing medkit and shared revive stock. A normal recoverable casualty can return to their feet. A lost limb remains lost: treatment stops bleeding, and the casualty stays incapacitated. Authored regular revival retains its previous supply rule; field helpers retain their finite supplies.

In authored extraction phases, a stabilized incapacitated person counts as recovered only after physically reaching the pickup area. Field medics can move stabilized permanent casualties into reachable shelter and stop trying to revive them indefinitely. A casualty does not receive remote extraction credit.

Conscious downed soldiers can aim and fire a seven-round emergency pistol. It has short range, additional wound-related spread, a 0.62-second firing interval and no reload. Being dragged or losing consciousness disables it. No movement, other equipment or orders are enabled by the sidearm input path. Civilians never receive a weapon. Existing shared squad fog rules remain in effect for ordinary wounded soldiers; casualties do not add team scouting.

In multiplayer, the server moves both attached bodies. While attached, the local helper uses the same authoritative interpolation interval as the casualty rather than independently predicting forward. Attachment/release discard stale position correction while retaining unrelated remote interpolation.

## AI differences and rescue decisions

Generated infantry have stable seeded differences in contact reaction, aim settling, spread, burst length and recovery. These traits do not consume the combat random stream or reset when orders change. Existing suppression and friendly-lane checks still apply.

Civilian recognition is local and staggered at approximately 4–7 checks per second per firing soldier. Only personally visible civilians can interrupt the lane; a small bounded recognition interval leaves newly crossing people vulnerable to rounds already being fired. A recognized civilian in the lane causes the soldier to hold fire. Civilians never enter the combat target list.

A helper already beside an exposed casualty may drag toward nearby real cover. Both bodies must have a physically clear route, and the decision uses the helper's known threat. No fresh hidden enemy position is consulted. Stationary aid follows once the casualty is screened. Helpers still retain suppression, supply and mission constraints.

## Verification and limits

The frozen release passes **1,114 full-suite tests**, **1,080 frontend-gate tests** (888 + 192), and **671 authoritative-server tests** (479 + 192). These suites overlap.

Automated coverage exercises real projectile wounds, flash detonation and occlusion, bleeding, corpse creation, physical wall/hull drag collision, stabilization stock, permanent injury, finite pistol fire, client interpolation, privacy projections, source input boundaries and mission completion. Presentation tests inspect actual renderer calls for hidden annotations and retained physical effects. A real civilian/team projection regression also verifies that a coarse heard location cannot fabricate muzzle flashes, gunplay marks or explosions on the visible side of a wall; newly visible exact events still render normally.

Native Chromium checks cover civilian touch play at 390×844, free spectating at 428×926, rotation to 844×390 and ordinary desktop play at 1280×720. Actual multi-touch gestures verify walking/running/release. Computed geometry verifies centered sticks and accessible buttons. At 35% opacity, each combat surface is 0.35 while menus and the restore toggle remain 1.

A controlled local browser fixture used a real rifle projectile and normal 1/60-second simulation steps to verify civilian downing, progressively increasing blur, disabled Run, death, exactly one corpse and automatic free-camera fallback while the match continued. Unrelated ammunition was cleared only in that isolated test fixture to prevent a second hit from ending the bleed observation early. No debug hook is shipped.

Physical iPhone/Safari performance, hardware multi-touch feel and headphone/speaker balance still require playtesting. Civilian observation is local; this release does not introduce online spectator seats, a full medical model, or long-term AI learning. The Long Reckoning reference was its actual casualty implementation, used for restrained presentation and separation of injury authority from visual effects.
