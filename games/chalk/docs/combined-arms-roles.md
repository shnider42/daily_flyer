# Infantry specialists and future vehicle crews

Status: staged design. Version 1.24 implements one generic APC with **driver and gunner** stations using the existing squad, in the fictional Motor Pool operation. See [the shipped crew contract](vehicle-crew.md). Named Abrams/Bradley chassis, commander/spotter, dedicated crew loadouts, competitive teams, and new historical campaign deployments remain proposals. Existing convoy missions retain their AI control until separately authored and verified.

## Keep loadout, seat, and command separate

A loadout defines what a soldier carries. A vehicle seat defines the controls that soldier is currently operating. Squad command belongs to the designated player or soldier identity, and must not be granted by selecting a weapon, entering a commander seat, or hosting a room.

All living soldiers should be able to use a free friendly seat. A crew loadout makes the supporting tasks more effective; it should not be the only way to move a stranded vehicle or complete a required objective. Do not expose a tank-driver class on an infantry-only mission if its distinguishing equipment has no working use.

The first crew implementation uses the existing four playable soldiers as occupants. Boarding changes their location and control mode; it does not create extra crew members or remove a casualty from the squad. The two current APC stations leave two soldiers on foot; a future three-station vehicle would leave one. A future dedicated vehicle squad can have a separate, explicit roster instead of silently increasing manpower.

## Three active stations

| Station and future kit | What the player does | Useful dismounted equipment | Cost or limitation |
| --- | --- | --- | --- |
| **Driver / crew engineer** | Steers the hull, chooses cover and approach, stops for dismounts, watches mobility damage | Compact carbine, smoke, finite repair supplies that improve mobility repair | Less rifle ammunition and specialist firepower; repairing exposes the soldier outside the hull |
| **Gunner** | Aims the turret, chooses the available mounted weapon, manages ammunition and shot recovery | Compact carbine and observation equipment | Turret view is directional; relying on a target mark does not bypass line of sight or turn the weapon instantly |
| **Commander / spotter** | Looks independently of the gunner, marks observed contacts, requests movement or target priorities, coordinates dismounts | Binoculars and radio/marker tools | Can report only observed contacts; a mark expires and never tracks a hidden actor |

The proposed expansion would treat these as three human-controllable stations, with loading represented by the weapon cycle. The shipped generic APC currently has only driver and gunner. This is a deliberate game abstraction, not a claim that every real vehicle has an identical crew arrangement. Do not add a fourth player whose only interaction is repeatedly pressing a reload button before the other seats are enjoyable.

The observer should have useful decisions rather than simply granting a passive accuracy bonus. An independent viewing direction, terrain-based ranging, time-limited contact reports, route checks, and a request to turn the turret are enough for an initial kit. The gunner retains firing authority. A spotter cannot forcibly redirect a human gunner's aim or reveal actors behind walls, smoke, terrain, or an unobserved corner.

## Abrams and Bradley should have different jobs

The Army identifies the Abrams as a main battle tank and the M2 Bradley as an infantry fighting vehicle designed to transport infantry or scouts with protected covering fire.[1][2] For CHALK, that distinction suggests the following proposed identities. These roles are game design choices, not real-world performance specifications.

| Vehicle | Proposed game identity | Main decisions | Counterplay to preserve |
| --- | --- | --- | --- |
| **Abrams** | Heavy direct-fire support and armored confrontation | Hull positioning, deliberate cannon shots, finite shell selection, maintaining infantry protection nearby | Restricted street access, limited observation, vulnerable mobility, exposed repairs, finite ammunition, alternate infantry approaches |
| **Bradley** | Protected infantry movement and sustained fire support | Where to deliver people, where to stop for safe exits, autocannon bursts, when to spend limited anti-armor ammunition | Lower protection than the heavy tank in the game, meaningful dismount exposure, limited missile stock, routes that can be bypassed |

An Abrams and a Bradley should not be a single generic tank with different health totals. A first Bradley does not need every real subsystem to feel distinct: visible passenger capacity, working embark/disembark, appropriate burst fire, and one finite anti-armor weapon option establish its job. Only show missile equipment once that mounted weapon is implemented; a renamed cannon is not a complete missile system.

Keep new named vehicle deployments in clearly fictional standalone operations until the scenario's period, location, and actual participants have been checked. Adding a shared game mechanic does not justify silently inserting a particular American vehicle into every 1993 campaign chapter.

## What already exists and what must be added

`public/armored-vehicles.mjs` already supplies generic tank/APC/truck hulls, full-hull movement and collision, independently turning turrets, finite cannon/MG ammunition, mobility damage, repairs, wrecks, and hold/resume orders. It separates public vehicle poses in `vehicles` from private routes, targeting, and weapon timers in `armorControl`. Reuse those foundations.

Required extensions:

1. **Chassis definitions:** retain the physical `kind` families used by collision and targeting, and introduce explicit chassis identity for appearance, dimensions, seat layout, carried weapons, and passenger capacity. Avoid scattering checks for the string `Abrams` through simulation and rendering.
2. **Occupancy:** an authoritative seat contains an occupant actor ID and current controller. An actor can occupy one seat or be dismounted; a seat can have one occupant. Preserve actor health, ammunition, command identity, and casualty state throughout transitions.
3. **Input ownership:** driver input controls the hull; gunner input controls that turret and mounted weapon; observer input controls observation and requests. Accept only commands from the authorized occupant in the current action epoch.
4. **Mounted weapons:** use real common-pipeline projectiles, full path checks from the hull to the muzzle, shared impact/damage rules, finite ammunition, and explicit weapon selection. Independent human controls must not bypass collision, reload, weapon-cycle, or line-of-sight rules.
5. **Observation:** derive perception from the correct occupied station and its orientation. Use team filters in a competitive mode; changing a camera or seat never reveals an entire vehicle's target list.
6. **Damage and escape:** establish crew injury, disabled seats, forced stops, and catastrophic-loss rules before release. A destroyed vehicle cannot eject full-health replacement soldiers. A wreck stays physical cover.

Current generic cannon warm-up and collision are useful foundations but are not a complete human-driven vehicle model. Driving needs braking, reversing, predictable turning, and controls that remain understandable in tight streets. Tune these as game behavior, rather than claiming a detailed vehicle simulation.

## One player must be able to use the vehicle

An AI-controlled living squad member can operate an assigned station. This makes one human gunner plus an AI driver practical, and two humans in driver/gunner seats useful. The observer station can remain unoccupied, with reduced observation. A missing human controller is different from a physically empty or dead seat: do not generate a replacement crew member just because someone disconnects.

When a human disconnects, the same living occupant can revert to AI after a clear handover. When a human selects a free AI-controlled squadmate, control transfers without duplicating the actor or teleporting them. Never take over another human's occupied station. An absent driver should stop the vehicle until a living actor takes that station; an absent gunner means that weapon cannot fire. AI assistance follows the same sight, ammunition, damage, and collision constraints as a human occupant.

A solo gunner may issue destination/hold requests to an AI driver through the squad tray or map. Those requests do not move a vehicle driven by another human. That driver receives a suggested destination instead. Apply the same rule to spotter target requests and a human gunner.

## Controls and mobile space

Use a contextual entry action near a clear friendly hatch and show seat availability before boarding. Let the existing squad tray handle assignments and seat changes. Aid, repair, boarding, and objective actions can coexist near the hull; the UI must identify the selected action instead of guessing and putting a medic in a tank when they meant to revive someone.

For mobile, retain the established stick size preferences and deliberate aim/fire threshold. The driver uses the left stick for movement and the right stick for looking; the gunner uses the right stick for turret aim/fire. An inactive control should visibly identify its inactive state, not unexpectedly steer another person's vehicle. The observer uses look and the existing ping control. Seat changes and weapon choices belong in the tray/Gear controls, without a permanent row of new buttons.

On desktop, ordinary wheel behavior should follow the active sight, while the held equipment key retains priority for selecting actual carried or mounted equipment. Display the active station and weapon in the same clear place as infantry equipment. Entering, leaving, swapping stations, opening a menu, losing focus, or disconnecting must cancel queued fire and require a deliberate fresh trigger where appropriate.

Exit only while stopped or below a documented safe speed. The server finds a reachable, unoccupied hatch-side position outside the full hull and world collision. If no position is safe, show why exit is blocked and let the driver reposition. Never eject through a wall, into water, under another vehicle, or onto a casualty. Recheck the destination when the action completes.

## Infantry interaction and repairs

Anti-tank ammunition needs a clear effect on mobility and hull condition, with readable impacts and useful alternate routes. Preserve the ordinary infantry gun so the specialist remains useful when armor is absent. Finite launchers, exposure, movement, and reload time create choices; do not make rockets an unlimited best weapon against everything.

Night specialists can help identify routes and contacts in dark operations. Night vision must improve the sight picture within ordinary obstruction and authoritative vision rules. It does not replace the observer's need to look, and it does not become thermal vision through smoke or buildings.

Keep routine mobility repair distinct from hull restoration. The current Aid interaction restores mobility without refilling hull health and must not bypass mission-specific replacement parts. A later crew engineer can perform a faster finite repair, while extensive hull or ammunition service requires a declared safe supply point with finite stock. An unending repair loop behind an indestructible resupply point would erase the value of anti-tank play.

Every required operation must remain completable with a valid infantry composition. A crew specialist can improve a task; its absence must not leave the objective silently impossible. Destroyed essential transport needs an explicit fail or authored fallback condition.

## Crew prototype gates

1. One human and assigned AI crew complete a standalone vehicle route, engage a visible target, stop, and safely dismount without creating or losing squad actors.
2. Two humans occupy driver/gunner stations, keep independent ownership, switch only to available actors, and reconnect without duplicating ammunition or triggering queued shots.
3. A third observer can scan independently and send a temporary contact without forcing another human's aim or exposing a hidden actor.
4. Damage, crew casualties, disabled mobility, repair locks, blocked exits, moving hulls, and wrecks all preserve physical and mission rules.
5. Portrait and landscape touch controls, mouse-wheel optics, held equipment selection, and normal infantry controls survive every station transition.
6. The vehicle and an infantry-only squad can complete appropriate missions without a mandatory class or a blocked sole route.
7. Only then: add symmetric competitive vehicles and audit all occupant, projectile, sound, sight, and objective information for the receiving team.

## Factual references

1. U.S. Army, [Project Manager Abrams](https://cpeground.army.mil/Combat-Platforms/Project-Manager-Abrams/): classification as a main battle tank. Accessed 2026-11-29.
2. U.S. Army, [Project Manager Mounted Armored Vehicles](https://cpeground.army.mil/Combat-Platforms/Project-Manager-Mounted-Armored-Vehicles/): Bradley infantry fighting vehicle and protected infantry transport/covering-fire role. Accessed 2026-11-29.
