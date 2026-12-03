# Playable vehicle crews — 1.25

Motor Pool opts into generic APC stations; Hedgerow, Pine Line, River Hammer and Iron Junction opt into tank stations. The shared foundation supports two original squad soldiers: driver and gunner. It preserves the four-person roster and two human co-op seats. Passengers, a commander/spotter station, named Abrams/Bradley chassis and competitive teams are not implemented.

## Player loop

Near a stopped crewable tank or APC, choose driver or gunner in the Crew panel. On mobile the existing Gear button reads Board; aboard, it reads Crew. An explicit companion checkbox names the nearby AI soldier who will fill the other station. Two connected humans board individually. A station occupied by an available AI soldier can be selected to take control of that existing soldier, using the normal soldier-selection rules. Selecting an infantry soldier leaves both existing crew under AI control, so on-foot objectives can be completed while the tank remains crewed.

The driver uses ordinary movement input to steer and drive. Pulling behind the hull reverses; neutral input brakes. Driver fire is ignored. The gunner uses the existing aim/fire controls and cannot drive. Mobile retains independently sized movement and aiming sticks, including the existing aim-only region and outer firing threshold. The gunner can hold/resume their own AI driver's authored route. A real human driver owns their movement independently of global armor orders.

Dismount requires a stopped vehicle and a clear side or rear hatch. The UI reports movement or blocked-exit reasons. Boarding, seat changes and exit clear stale movement, fire and queued equipment. A new trigger gesture is required. On foot, the same soldier's health and remaining equipment are restored without replenishment.

## Authoring a mission

Add `crewEnabled: true` to a friendly APC or tank in the mission layout's armor definitions. Keep normal armor fields: stable `key`, name, team, pose, route, finite cannon and `mgAmmo` stores, health and mobility. A tank may opt into `directionalArmor: true`; the four new battlefields do so, while earlier vehicle damage contracts remain unchanged. Only opt in a mission after verifying its full route and exit space. Existing required convoys retain their authored AI control.

Use `requiredVehicleIds` on the mission when destruction must fail explicitly. Motor Pool uses six operation stages:

| Stage | Existing kind | Crew-specific configuration |
| --- | --- | --- |
| Board | rally | `crewTask: 'board'`, vehicle ID; both stations need living occupants |
| Drive | rally | `crewTask: 'drive'`, vehicle ID, marker radius and stop radius |
| Cover | hold | `crewTask: 'cover'`, two occupied stations, stopped within radius for the duration |
| Recover | interact | On-foot interior interaction, ordinary carried item |
| Repair | deliver | `followVehicle`, actual carried replacement component, explicit vehicle repair |
| Extract | extract | `crewTask: 'extract'`, actual vehicle at pickup and surviving squad accounted for |

The AI driver follows stage-aware crew movement targets and parks during on-foot tasks. Avoid placing a parking marker on the pedestrian approach. Motor Pool parks east of its workshop door; narrow pedestrian thresholds keep the APC outside. Include enough unobstructed space for the complete oriented hull to turn and for either hatch to exit. Movement solids, water, other hulls, standing people and casualties remain physical obstacles.

Large battlefields also use `crewOperation: true`, `battlefield: true`, their own dimensions and an explicit `armorLimit` within the shared ceiling of five. They currently author four tanks apiece. Keep vehicle and infantry routes distinct where topology calls for it, and check objectives and buildings against the generated navigation grid. Scripted support must have a useful physical firing position and enough road clearance to avoid blocking the squad tank. When an escorted civilian must survive, set mission `requiredSurvivors: true` and `requiresSurvivors: true` on relevant crew cover/extraction stages; the person must be alive, treated and physically within the objective radius.

Do not require a specialist loadout to board or finish a required mission. Preserve component delivery and mobility-repair gates. Routine field repair does not restore hull health or ammunition. Supply refill and engineer advantages are future explicit systems, not side effects of boarding.

## Authority and public state

`requestVehicleAction(state, actorId, payload)` validates the current controlled actor and handles `board`, `seat`, or `exit`. `withCompanion` can fill a complementary empty station only with a living, physically nearby, unclaimed AI squadmate whose approach is clear. No remote teleporting or generated replacement crew is allowed.

Vehicle public state contains `crewEnabled`, `crew.driver`, `crew.gunner`, signed `speed`, `engineRunning`, `directionalArmor` and the tank's visible `cannonReload`. Mounted soldiers have `vehicleId` and `vehicleSeat`; they remain in the original squad with their original health, supplies and command identity. Empty driver/gunner stations cannot move/fire. Private navigation, targeting and trigger state stays in `armorControl`. The authoritative cannon timer persists across station changes and reconnects; its public countdown is presentation state, not client authority.

Protocol 15 retains the authenticated `vehicle_action` command and expands finite aim/throw coordinates for the larger worlds. The room supplies the caller's assigned actor, rejects extra/forged actor fields, checks the room epoch and deduplicates commands. Successful transitions advance the epoch and neutralize both peers' queued inputs. The client waits for the matching authoritative state before re-enabling control. Seated prediction cannot walk an actor out of the hull; rendered occupants share the vehicle's interpolation. Disconnect hands the same reserved actor to AI and reconnect resumes that actor without creating another occupant. Hydration reconstructs the mission-sized navigation grid locally; snapshots cannot replace its dimensions or private routes.

## Combat and presentation

Mounted MG fire uses finite rounds, actual turret alignment, a physical muzzle and projectiles, existing obstruction rules, and ordinary sound propagation. Mounted infantry cannot fire their carried gun, throw explosives, use infantry optics, treat casualties, or satisfy on-foot interactions. Direct explosive damage to the hull can injure the actual crew. Wreck survivors exit only at legal hatch positions with their injuries intact; a completely blocked burning wreck is fatal rather than teleporting crew through walls.

The human tank gunner fires cannon shells with the existing fire control and a six-second reload. An AI gunner uses the cannon against armor and suitable distant targets, or the mounted MG against suitable infantry. Finite ammunition, turret alignment, physical projectile paths and friendly-blast checks remain active. An opt-in tank's frontal explosive damage multiplier is 0.65, side 1.0 and rear 1.4, measured from the actual impact point relative to its hull. Side hits inflict the greatest track damage. A direct cannon impact applies its full shell damage before the facing modifier; blast near misses retain falloff.

The controlled vehicle has an outline, a forward direction marker and a driver/gunner label. Driver HUD shows hull condition; gunner HUD shows remaining MG rounds or cannon shells and reload time. Soldier health remains visible separately. Engines follow occupied driver state; movement and turret motion drive the existing bounded track and servo layers. Handheld gear remains available after dismount.

## Required verification before backporting

Use the production simulation and controls to prove solo driver/AI gunner, solo gunner/AI driver, and two-human driver/gunner completion. Test normal opposition, physical dismount and building access, carrier repair and full squad extraction. Preserve existing mission regressions. Exercise blocked exits, empty seats, finite ammunition, actual hits and walls, explosives/crew casualties, human-driver ownership, reconnect, stale/duplicate commands, and release-before-fire transitions.

Current focused coverage lives in `tests/vehicle-crew.test.mjs`, `tests/tank-crew.test.mjs`, `tests/crew-mission.test.mjs`, `tests/battlefield-missions.test.mjs`, `tests/coop-crew.test.mjs`, the battlefield geometry/integration/rendering suites, and the production-handler equipment, renderer and audio tests. Complete quiet missions validate physical navigation and task progression separately from normal-combat checks. Real two-client smoke tests remain distinct from physical-phone or human co-op playtesting.
