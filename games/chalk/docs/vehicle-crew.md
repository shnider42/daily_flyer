# Playable APC crew — 1.24

Motor Pool is the first mission to opt into player vehicle stations. The shared foundation supports two original squad soldiers occupying a generic APC: driver and gunner. This release does not add a fifth actor, passengers, a commander/spotter station, named Abrams/Bradley chassis, or competitive teams.

## Player loop

Near a stopped APC, choose driver or gunner in the Crew panel. On mobile the existing Gear button reads Board; aboard, it reads Crew. An explicit companion checkbox names the nearby AI soldier who will fill the other station. Two connected humans board individually. A station occupied by an available AI soldier can be selected to take control of that existing soldier, using the normal soldier-selection rules.

The driver uses ordinary movement input to steer and drive. Pulling behind the hull reverses; neutral input brakes. Driver fire is ignored. The gunner uses the existing aim/fire controls and cannot drive. Mobile retains independently sized movement and aiming sticks, including the existing aim-only region and outer firing threshold. The gunner can hold/resume their own AI driver's authored route. A real human driver owns their movement independently of global armor orders.

Dismount requires a stopped vehicle and a clear side or rear hatch. The UI reports movement or blocked-exit reasons. Boarding, seat changes and exit clear stale movement, fire and queued equipment. A new trigger gesture is required. On foot, the same soldier's health and remaining equipment are restored without replenishment.

## Authoring a mission

Add `crewEnabled: true` to an APC in the mission layout's armor definitions. Keep normal armor fields: stable `key`, name, team, pose, route, finite `mgAmmo`, health and mobility. Only opt in a mission after verifying its full route and exit space. Existing required convoys deliberately retain AI control.

Use `requiredVehicleIds` on the mission when destruction must fail explicitly. Motor Pool uses six operation stages:

| Stage | Existing kind | Crew-specific configuration |
| --- | --- | --- |
| Board | rally | `crewTask: 'board'`, vehicle ID; both stations need living occupants |
| Drive | rally | `crewTask: 'drive'`, vehicle ID, marker radius and stop radius |
| Cover | hold | `crewTask: 'cover'`, two occupied stations, stopped within radius for the duration |
| Recover | interact | On-foot interior interaction, ordinary carried item |
| Repair | deliver | `followVehicle`, actual carried replacement component, explicit vehicle repair |
| Extract | extract | `crewTask: 'extract'`, actual carrier at pickup and surviving squad accounted for |

The AI driver follows stage-aware crew movement targets and parks during on-foot tasks. Avoid placing a parking marker on the pedestrian approach. Motor Pool parks east of its workshop door; narrow pedestrian thresholds keep the APC outside. Include enough unobstructed space for the complete oriented hull to turn and for either hatch to exit. Movement solids, water, other hulls, standing people and casualties remain physical obstacles.

Do not require a specialist loadout to board or finish a required mission. Preserve component delivery and mobility-repair gates. Routine field repair does not restore hull health or ammunition. Supply refill and engineer advantages are future explicit systems, not side effects of boarding.

## Authority and public state

`requestVehicleAction(state, actorId, payload)` validates the current controlled actor and handles `board`, `seat`, or `exit`. `withCompanion` can fill a complementary empty station only with a living, physically nearby, unclaimed AI squadmate whose approach is clear. No remote teleporting or generated replacement crew is allowed.

Vehicle public state contains `crewEnabled`, `crew.driver`, `crew.gunner`, signed `speed` and `engineRunning`. Mounted soldiers have `vehicleId` and `vehicleSeat`; they remain in the original squad with their original health, supplies and command identity. Empty driver/gunner stations cannot move/fire. Private navigation, targeting, cooldown and trigger state stays in `armorControl`.

Protocol 14 adds an authenticated `vehicle_action` command. The room supplies the caller's assigned actor, rejects extra/forged actor fields, checks the room epoch and deduplicates commands. Successful transitions advance the epoch and neutralize both peers' queued inputs. The client waits for the matching authoritative state before re-enabling control. Seated prediction cannot walk an actor out of the hull; rendered occupants share the vehicle's interpolation. Disconnect hands the same reserved actor to AI and reconnect resumes that actor without creating another occupant.

## Combat and presentation

Mounted MG fire uses finite rounds, actual turret alignment, a physical muzzle and projectiles, existing obstruction rules, and ordinary sound propagation. Mounted infantry cannot fire their carried gun, throw explosives, use infantry optics, treat casualties, or satisfy on-foot interactions. Direct explosive damage to the hull can injure the actual crew. Wreck survivors exit only at legal hatch positions with their injuries intact; a completely blocked burning wreck is fatal rather than teleporting crew through walls.

The controlled APC has an outline, a forward direction marker and a driver/gunner label. Driver HUD shows hull condition; gunner HUD shows remaining MG rounds. Soldier health remains visible separately. Engines follow occupied driver state; movement and turret motion drive the existing bounded track and servo layers. Handheld gear remains available after dismount.

## Required verification before backporting

Use the production simulation and controls to prove solo driver/AI gunner, solo gunner/AI driver, and two-human driver/gunner completion. Test normal opposition, physical dismount and building access, carrier repair and full squad extraction. Preserve existing mission regressions. Exercise blocked exits, empty seats, finite ammunition, actual hits and walls, explosives/crew casualties, human-driver ownership, reconnect, stale/duplicate commands, and release-before-fire transitions.

Current focused coverage lives in `tests/vehicle-crew.test.mjs`, `tests/crew-mission.test.mjs`, `tests/coop-crew.test.mjs`, and the production-handler equipment, renderer and audio tests. The standalone production smoke uses two real clients in a private temporary Motor Pool room; it is distinct from physical-phone or human co-op playtesting.
