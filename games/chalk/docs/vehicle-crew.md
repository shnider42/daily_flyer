# Playable vehicle crews — 1.26.0

Motor Pool opts into generic APC stations; Hedgerow, Pine Line, River Hammer and Iron Junction opt into tank stations. The shared foundation supports two original squad soldiers: driver and gunner. It preserves the four-person roster and two human co-op seats. Passengers, a commander/spotter station, named Abrams/Bradley chassis and competitive teams are not implemented.

## Player loop

Near a stopped crewable tank or APC, choose driver or gunner in the Crew panel. On mobile the existing Gear button reads Board; aboard, it reads Crew. An explicit companion checkbox names the AI soldier who will fill the other station. A companion already at a clear hatch boards immediately; an approaching companion walks to the stopped hull and must pass the same range and geometry checks. The pending approach expires after 30 seconds and cancels if the requesting human leaves, changes control, loses the station, or the companion becomes unavailable. Two connected humans board individually. A station occupied by an available AI soldier can be selected to take control of that existing soldier, using the normal soldier-selection rules. Selecting an infantry soldier leaves both existing crew under AI control, so on-foot objectives can be completed while the tank remains crewed.

The driver uses ordinary movement input to steer and drive. Pulling behind the hull reverses; neutral input brakes. Driver fire is ignored. The gunner uses the existing aim/fire controls and cannot drive. Mobile retains independently sized movement and aiming sticks, including the existing aim-only region and outer firing threshold. The gunner can hold/resume their own AI driver's authored route. A real human driver owns their movement independently of global armor orders.

Dismount requires a stopped vehicle and a clear side or rear hatch. The UI reports movement or blocked-exit reasons. Boarding, seat changes and exit clear stale movement, fire and queued equipment. A new trigger gesture is required. On foot, the same soldier's health and remaining equipment are restored without replenishment.

### Keyboard controls

| Action | Default | Result |
| --- | --- | --- |
| Board / dismount | J | Uses the same stopped-vehicle, station and hatch checks as the panel |
| Driver station | K | Takes an empty station or selects its available AI occupant |
| Gunner station | L | Takes an empty station or selects its available AI occupant |
| AI driver Hold / Follow route | O | Toggles the AI driver's route from the gunner station |
| Crew panel | U | Collapses or expands controls while retaining the status header |
| Soldier selection | 1–4 | Selects an available original soldier, mounted or on foot |
| Regroup / Ready | Q | Recalls eligible AI crew during infantry work when command ownership permits |

Vehicle actions use the existing two-slot keyboard rebinding in Settings → Aim & controls → Vehicle crew. Hints follow saved bindings. Clicking the companion checkbox must not suppress subsequent gameplay shortcuts; actual text fields, dialogs and native checkbox Space/Enter keep their existing input protections.

### Foot team and objective requirements

A mounted commander keeps command authority, while unmounted AI and rescued people anchor to an active human on foot. If the human dismounts and walks more than 150 world units away during a foot task, a stopped, unheld vehicle's lone AI crewman can leave through a legal hatch and rejoin. A complete AI crew normally remains aboard to provide cover. An explicit Regroup/Ready can recall both; a foot rendezvous outside the parked hull also recalls eligible crew. Requests expire or cancel with ownership and phase changes, and blocked hatches retry without moving actors through obstacles.

An item remains with its actual soldier through boarding and control changes. When the foot team reaches a delivery point, an AI carrying the required item aboard can dismount and physically walk it to the handover. A held noncarrier may remain aboard. A human occupant or a disconnected player's retained ownership protects the entire vehicle from automatic recall. Crew board, drive, cover and vehicle-extraction stages do not trigger an automatic foot recall.

Foot recovery, delivery, recon and rescue need an eligible worker on foot. Crew stages show their station and vehicle-arrival requirements. Extraction needs the actual tank/APC inside its own pickup radius and all surviving squad members inside the squad radius. Mounted soldiers count at their hull position, without dismounting. Progress reports vehicle arrival, squad count, mounted count and missing names separately. Required survivors must also arrive alive and treated.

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

`requestVehicleAction(state, actorId, payload)` validates the current controlled actor and handles `board`, `seat`, or `exit`. `withCompanion` either fills the complementary empty station with a living, physically nearby, unclaimed AI squadmate whose approach is clear, or records a bounded request for that actor to walk into boarding range. `crewBoardTarget` supplies a legal hatch approach; the ordinary boarding validator still authorizes arrival. No remote teleporting or generated replacement crew is allowed.

`requestCrewRegroup` and `updateCrewRegroup` manage physical return to foot duty. Regroup and companion requests use private per-state maps. The room supplies `reservedHumanIds` from retained player slots before updating active human control; it is not a public snapshot field. Explicit requests cannot displace a human or a reconnect-reserved soldier.

Vehicle public state contains `crewEnabled`, `crew.driver`, `crew.gunner`, signed `speed`, `engineRunning`, `directionalArmor` and the tank's visible `cannonReload`. Mounted soldiers have `vehicleId` and `vehicleSeat`; they remain in the original squad with their original health, supplies and command identity. Empty driver/gunner stations cannot move/fire. Private navigation, targeting and trigger state stays in `armorControl`. The authoritative cannon timer persists across station changes and reconnects; its public countdown is presentation state, not client authority.

Protocol 16 retains the authenticated `vehicle_action` command and expanded aim/throw coordinates, and adds public tank component state and stable damage events. The room supplies the caller's assigned actor, rejects extra/forged actor fields, checks the room epoch and deduplicates commands. Successful transitions advance the epoch and neutralize both peers' queued inputs. The client waits for the matching authoritative state before re-enabling control. Seated prediction cannot walk an actor out of the hull; rendered occupants share the vehicle's interpolation. Disconnect hands the same reserved actor to AI and reconnect resumes that actor without creating another occupant. Hydration reconstructs the mission-sized navigation grid locally; snapshots cannot replace its dimensions or private routes.

## Combat and presentation

Mounted MG fire uses finite rounds, actual turret alignment, a physical muzzle and projectiles, existing obstruction rules, and ordinary sound propagation. Mounted infantry cannot fire their carried gun, throw explosives, use infantry optics, treat casualties, or satisfy on-foot interactions. Direct explosive damage to the hull can injure the actual crew. Wreck survivors exit only at legal hatch positions with their injuries intact; a completely blocked burning wreck is fatal rather than teleporting crew through walls.

The human tank gunner fires cannon shells with the existing fire control and a six-second reload. An AI gunner uses the cannon against armor and suitable distant targets, or the mounted MG against suitable infantry. Finite ammunition, turret alignment, physical projectile paths and friendly-blast checks remain active. An opt-in tank's frontal explosive damage multiplier is 0.65, side 1.0 and rear 1.4, measured from the actual impact point relative to its hull. Side hits inflict the greatest track damage. A direct cannon impact applies its full shell damage before the facing modifier; blast near misses retain falloff.

The controlled vehicle has an outline, a forward direction marker and a driver/gunner label. Driver HUD shows hull condition; gunner HUD shows remaining MG rounds or cannon shells and reload time. Soldier health remains visible separately. Engines follow occupied driver state; movement and turret motion drive the existing bounded track and servo layers. Handheld gear remains available after dismount.

### Tank damage and recovery

`tank-damage.mjs` owns seven components on every tank: left/right track, engine, turret traverse, main gun, optics and ammunition stowage. They use fictional normalized zones on the real oriented hull. Main-gun loss does not jam intact traverse, and a jammed turret keeps its relative hull bearing so a mobile driver can aim by turning. Mounted vision and AI acquisition use the damaged optics scale; actual foot observers retain independent shared sight. APCs and trucks retain their existing mobility model.

Only precise penetrating cannon, rocket or demolition contacts can damage internal components. Ordinary splash cannot invent an ammunition or optics hit. An engine fire is recoverable before its eight-second heating deadline; a loaded untreated tank becomes a wreck and consumes its rounds through up to four secondary bursts. An empty tank cannot cook off. A destructive ammunition-stowage contact detonates immediately; ordinary hull loss is an inert wreck. Real secondary damage starts within the source hull, respects walls and other hulls, excludes mounted actors and never damages its own origin. Immediate crew injury/ejection happens once after that outward blast; subsequent timed bursts can harm anyone still exposed nearby.

`updateTankCrewSafety` uses existing hatch checks to release unowned AI from burning tanks and asks normal navigation to take them away. Human and reconnect-reserved stations are excluded. Boarding and physical station changes reject burning/cooking hulls; an eligible stopped dismount remains available. Control selection can still choose an existing AI occupant.

Aid uses `tankRepairPlan`: extinguish for four seconds, then repair one prioritized component for six seconds. `repairComponent` is public current work identity; a different target resets progress. Hull health and ammunition never refill. `weaponRevision` changes on relevant failures and repairs so both the server trigger latch and client desktop/touch controls require a fresh release even if a failure and repair occur between snapshots.

Public `tankDamage` contains component values, observed fire/destruction state, transition timestamps, revisions and sanitized last impact/event records. The private WeakMap keeps heating deadlines, remaining burst schedules and queued repair events. Actual transitions produce stable `tank:<vehicleId>:<revision>` IDs; the simulation emits bounded `tank-damage` visual history and `tank_damage` sounds. Clients never advance the damage model. Cosmetic terminal continuation is capped at eight seconds and cannot alter health, ammunition or mission status. Both regular and terminal presentation deduplicate delivered events, respect fog/roofs/walls and stop on the appropriate pause/menu transitions.

## Required verification before backporting

Use the production simulation and controls to prove solo driver/AI gunner, solo gunner/AI driver, and two-human driver/gunner completion. Test normal opposition, physical dismount and building access, carrier repair and full squad extraction. Preserve existing mission regressions. Exercise blocked exits, empty seats, finite ammunition, actual hits and walls, explosives/crew casualties, human-driver ownership, reconnect, stale/duplicate commands, and release-before-fire transitions.

Current focused coverage lives in `tests/vehicle-crew.test.mjs`, `tests/tank-crew.test.mjs`, `tests/crew-mission.test.mjs`, `tests/battlefield-missions.test.mjs`, `tests/crew-regroup.test.mjs`, `tests/crew-formation.test.mjs`, `tests/coop-crew.test.mjs`, the battlefield geometry/integration/rendering suites, and the production-handler equipment, renderer and audio tests. Complete quiet missions validate physical navigation and task progression separately from normal-combat checks. Include a return trip with specialist walking speeds, actual item handover after switching soldiers, two crew aboard at extraction, survivor following, a distant requested companion and disconnected-slot ownership. Real two-client smoke tests remain distinct from physical-phone or human co-op playtesting.
