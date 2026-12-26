# Active ship crew

In solo and shared play, each crew member occupies one physical position and performs one job at a time. Hired specialists retain their established bonuses, identities, berths and casualties while taking physical stations. The player can pilot, use a gun display or walk the deck while available NPCs cover the other work.

## Working stations

| Crew | Implemented behavior |
| --- | --- |
| Navigator / personal relief pilot | Walks to an empty helm, then applies ordinary flight inputs. Maintains combat range, holds position or withdraws according to standing orders. Yields when a human takes the helm. |
| Gunner | Walks to the security console and operates an available physical battery against known threats. Uses the real firing arc, projectile lead, reactor charge and reload cycle. |
| Engineer | Walks through the cabin to actual fires, breaches and damaged compartments. Prioritizes fire, then pressure leaks, then compartment repair; waits when supplies or a walkable route are unavailable. |
| Medic | Keeps infirmary watch and walks to wounded crew or captains aboard the ship. Stabilizes one person at a time. |
| Security | Alternates between the airlock and the security console. Prioritizes intruders interfering with ship systems. |
| Scientist | Walks to navigation and compares nearby sensor returns. |
| Quartermaster | Checks the manifest, cargo and available repair stores. |
| Navy company | The service captain uses the same flight planner through the existing contract. The weapons watch and Engineering department assist during real operations. Training reserves gunfire and damage-control work for the human recruit. |

The pilot preserves inertia and uses the hull's acceleration, turn rate and power settings. Capital maneuvering can present a side battery; a human-selected battery guides the approach. Civilian contract work and Navy training retain their forward-battery approach. The planner produces steering inputs; existing contract rules continue to own service routes, docking and jumps.

Station assistance requires an attended, operational hull in space. Docking, impound, destruction, contested ownership, player-versus-player fights and boarding another hull suspend it. An NPC attack on your own ship can leave some crew safely at their posts. Dead, incapacitated, reserve, released, compromised or absent specialists cannot work. If the helmsman disconnects, the navigator can take over while another connected human remains aboard. When the last human disconnects the watch stops.

## Defending the deck

In a defensive boarding, a personal crew uses the same positions for movement, station work, combat and injuries. A navigator can keep flying while a gunner engages a second ship, an engineer suppresses a fire, a medic treats a casualty and security tackles intruders. These jobs depend on the actual threats, health, supplies and standing orders. The grappling ship is excluded from NPC gun targets. Gunners with no other outside threat can join the defense. A nearby attacker with a clear line of fire interrupts station work. If the danger passes, available crew can resume their jobs from that spot.

Some intruders try to disable a system while another attacker covers them. Pirates head for engineering to drain up to 25 reactor charge. Military boarders can jam the fore battery for six seconds. Armed hijackers among previously rescued passengers may head for the bridge to drain up to 20 shield. The lead intruder gets one successful disruption at most. They must reach the console within the first 30 seconds of the fight and work there uninterrupted for 3.5 seconds. Get close with a clear line of sight or eliminate their cover to interrupt. The deck shows **INTERRUPT** during the attempt.

Medics prioritize serious wounds and move to the patient's position, including the helm for a human pilot. Field care on the home ship takes two seconds within reach and restores up to 10 health at a cost of two reactor charge. It leaves at least two charge in reserve. Two medics cannot treat the same person at once. First aid stops at 80% of the patient's maximum health and cannot revive anyone. Use medical stations or clinics for full care. During an assault on another ship, medics use the boarding party's field kit and must physically reach a patient there.

## Human priority and fire discipline

An open, valid human gun display reserves its selected battery even when the trigger is released. Leaving that display returns the bank to the NPC watch. The helm's primary trigger reserves the fore bank for that input frame, so simply piloting does not prevent a hired gunner from helping.

Human firing requests run before NPC firing. All operators share `ship.gunneryCooldowns`, including the helm's fore volley, and spend the same vessel's energy. Switching operators cannot reset a mount or create a second shot. NPCs also keep eight energy in reserve beyond the selected battery's firing cost.

Personal crews consider only nearby, active contacts threatening their actual hull. An explicit target-vessel ID takes precedence over a matching captain ID; captain identity is a legacy fallback when the contact has no vessel target. Disabled, captured, destroyed, training and promoted/canonical vessel contacts are excluded. Crosswind targets must be attacking this hull and cannot be allied or retreating. A Navy watch can also engage its spawned, active operation targets. Future ambush records are not gunnery perception.

Range, arc and a conservative clear-path check must all pass. Bodies, live asteroids, traffic, other contacts and other physical player hulls can block the shot. NPC assistance does not select human ships as enemies or initiate PvP. NPC volleys carry the crew member's shooter identity and do not masquerade as a recruit's personal gun contribution.

## Orders and reports

Open **Crew & comms → Crew stations & orders**, or the same entry from the crew panel. It reports helm activity, each NPC gunner's battery, current engineering work, deck assignments and attempted intrusions.

| Order | Default | Alternatives |
| --- | --- | --- |
| Weapons | Defend this ship | Hold fire |
| Relief pilot | Maintain combat range | Hold position; withdraw |
| Engineering | Automatic damage control | Stand by |

Orders affect NPC work. Manual controls remain available through their ordinary permission and station checks. Shared time continues while the panel is open; solo menu pause still applies. Reports describe actual station changes, engagements and repair work, with repeated messages throttled. Internal watch reports reach people aboard that hull; an owner ashore keeps their established voyage notifications without receiving these crew reports.

`setCrewOrders` accepts only the documented enums and engineering boolean. Shared authority requires a connected, conscious owner or captain with a personal helm grant on that actual ship's helm or deck. Remote owners, unauthorized guests and contested crews cannot issue orders. Navy personnel can read the company report, while the employer retains command of its captain and vessel. The UI follows the authority's `crewOrdersAllowed` projection and rechecks its current captain and hull before submitting.

## Damage and physical continuity

Engineers use the existing compartment actions and supplies, with work time after reaching the compartment:

| Action | Work time | Reactor energy | Ore |
| --- | ---: | ---: | ---: |
| Suppress fire | 3 seconds | 2 | 0 |
| Patch breach | 4 seconds | 3 | 1 |
| Repair compartment | 5 seconds | 4 | 1 |

Costs are charged on completed work against the actual carrier's stores. Treatment strength retains the hull's existing damage-control multiplier. These jobs repair compartment conditions; the existing engineering station and port services retain their hull-repair rules. Shield-only impacts do not manufacture repair emergencies.

The authoritative crew coordinates also drive visible deck positions and exposure to impact, fire and pressure loss. Defensive boarding starts crew at valid current positions. During that fight, the moving boarding actors take precedence for damage; surviving crew resume duty from their final battle positions. Navy routines yield movement to station work and emergency jobs, then use a physical return route. Legacy invalid positions are reconciled to walkable cabin points.

## Authority, persistence and implementation

The shared realm advances duty and repairs once per physical hull before interior hazards, then NPC weapons after human requests. More occupants do not multiply work, damage, regeneration or costs. The canonical roster and stores stay with that hull. An owner ashore is not teleported aboard or used as a proxy operator; a guest's personal ship and inventory remain separate.

Full and compact projections carry the occupied hull's orders and watch. Deck snapshots carry current crew poses and jobs; the panel reads that current roster. Public remote-vessel listings omit these crew details. Reconnect requires a fresh human gun-display grant.

Orders, mount cooldowns, crew identity, injuries, positions and repair progress use existing solo/shared persistence. Pilot memory is bounded data on the ship or service contract. Pathfinding caches are transient and rebuild after restoration. The galaxy epoch remains `quiet-earth-v2`.

Implementation lives in `dist/active-crew.mjs`, `dist/deck-watch.mjs`, `dist/ship-tactics.mjs`, `dist/crew-damage-control.mjs` and `dist/crew-duty-ui.mjs`, integrated through the engine, Navy company and shared realm. Personal threat selection retains at most eight contacts; planner input collections are capped at 64. Target decisions use a short commitment window. Cabin layouts are cached by hull class, walking routes by crew object and destination, and engineering assignments are rescanned at bounded intervals. Moving poses and job progress update cached surfaces without rebuilding the floor plan every tick.

Behavior coverage is in `tests/deck-watch.test.mjs`, `tests/server/deck-watch.test.mjs`, `tests/active-crew.test.mjs`, `tests/ship-tactics.test.mjs`, `tests/crew-damage-control.test.mjs` and `tests/server/active-crew.test.mjs`, alongside the existing Navy, interior-damage and multiplayer suites.

## Engineering roadmap

The next mechanics work can build on these shared stations and physical consequences:

- Give weapon families distinct tactical roles, resource demands and countermeasures while retaining shared mount ownership and cooldowns.
- Make hails depend on observed danger, affiliation, damage and intent, with responses tied to actions the vessel can actually take.
- Extend capital battles with coordinated maneuvers and crew reactions proportional to actual hazards and losses.
