# Squad versus squad: streets, pressure, and objectives

Status: historical design proposal. Version 1.27.0 implements private two-team play with up to eight humans through **Random Operations**; its actual settings and rules are documented in [random-operations.md](random-operations.md). The specific lane-wave, relay, overtime and commander proposals below remain design notes, and their numbers are not current balance promises. Random Operations has no public matchmaking. Vehicle crew plans are in [combined-arms-roles.md](combined-arms-roles.md).

## The game to test first

Two opposing four-soldier squads recover a contested supply case and extract it. One human per side is enough to start; AI controls the other three squad members. Two humans per side is the next gate. Each person controls one soldier and can switch to an available standing teammate. Retain casualty care, smoke, infantry orders, deliberate aiming, and finite supplies.

Independent NPC fireteams fight along the streets on both sides. They create pressure, cover crossings, and react to actual contacts while the playable squads decide where to intervene. Their losses are not a score that players must farm. Lane control creates opportunities to reach the objective; it does not automatically complete the objective.

The useful MOBA ingredients are understandable routes, persistent opposing pressure, opportunities to rotate, and objectives that change what the teams should do next. Start without hero levels, kill gold, shops, last-hit rewards, base towers, or endlessly respawning troops. Those systems would compete with the existing emphasis on ammunition, survival, and bringing people home.

## First map and round rules

Build a purpose-made standalone map, independent of the historical campaign. Use two main street approaches with a central infantry route and several lateral connections. That gives three ways into the contested area without asking a small team to defend three isolated fronts. Give both sides comparable travel times, cover, interior access, and alternative extraction approaches. Alternate initial sides between rounds.

Suggested first map: a market street on one side, a service road on the other, and connected courtyards through the middle. Main streets can later accommodate armor; the courtyard route remains useful to infantry. Every long sightline needs covered crossings and a route around it. The objective must not sit inside a single doorway that a stationary sniper can control indefinitely.

Proposed initial rules:

| Rule | First private test |
| --- | --- |
| Main objective | One supply case becomes available at an announced central location after a short deployment period |
| Carrying | A playable-squad soldier carries it, moves more slowly, and can drop it; independent lane NPCs cannot collect or extract it |
| Extractions | Two known locations per team, with an eight-second uninterrupted interaction at either one |
| Public information | Case state and carrying team are public; the exact carrier location requires ordinary team sight |
| Dropped case | A stationary dropped case emits a public objective marker after eight seconds; the marker disappears on pickup |
| Extraction warning | Starting extraction announces that site to both teams; moving, taking damage, or becoming downed interrupts the interaction |
| Round clock | Seven minutes, followed by at most twelve seconds of overtime only if an extraction is already underway |
| Win | First completed extraction; a team with no standing or recoverable playable soldier is eliminated |
| Draw | Neither team extracts by the deadline, or both teams become unrecoverable in the same authoritative step |

The delayed dropped-case marker is an explicit objective rule, not a hidden-position leak. It prevents a lost object from making the round a search for one pixel. A moving carrier never receives a global tracker. Simply carrying or hiding with the case cannot start overtime. Extraction ending during overtime ends the round; it cannot be restarted to extend the clock.

Do not use damage dealt, AI kills, or time spent holding the case as tie-breakers initially. Those would reward behavior that competes with recovery and extraction. Measure actual round outcomes before introducing another scoring system.

## NPC pressure that can be understood and influenced

Start each side with two independent three-person fireteams, one on each main street. Cap each side at six living lane NPCs, including downed soldiers. Keep those actors separate from the four playable soldiers. The initial maximum is therefore twenty living combatants across both teams, with no ambient campaign combatants added behind the competitive director.

Give each side two finite reserve fireteams for the entire round. Their earliest deployment times are ninety and one hundred eighty seconds. A reserve team enters only when all three places are available under the living-NPC cap, and walks from a known safe staging route. If space is unavailable, it waits. It never appears behind the opponent or around the player. These are proposed pressure budgets to measure, not an unlimited wave generator.

Fireteams need a useful assignment: secure a junction, advance toward a cover line, protect a crossing, or withdraw to regroup. They use actual sight and heard contacts, finite ammunition, suppression, reloads, casualty recovery, and reachable cover. An NPC group losing contact returns to its assignment rather than tracking a hidden human across the map. Its commander may choose between authored adjacent routes, but it must not receive an omniscient opponent position.

Human commanders can make a bounded lane-support request through the squad tray. It changes a fireteam's next assignment when safe; it does not override another human or create a new squad. Radio acknowledges acceptance, delay, or inability. The map shows the friendly team's last confirmed task state, rather than constant detailed NPC rosters.

### Side objectives

Prototype one side objective first: a relay in a lateral connector. Operating it once per team advances the next not-yet-eligible reserve by twenty seconds. It does not add reserve troops, bypass the living cap, delay the opponent, or repeatedly stack. If every remaining reserve is already eligible or no reserve remains, the action is unavailable and explains why. A team must decide whether the detour is worth leaving pressure on the main objective.

Possible later tasks should have similarly bounded effects:

| Task | Useful effect | Required limit |
| --- | --- | --- |
| Field supply crate | Replenish a small amount of carried ammunition or a medical charge | Finite stock; no kill-generated currency or unlimited launcher ammunition |
| Gate or road obstruction | Open a different crossing or vehicle approach | Physical shared geometry and a route that remains usable by both teams |
| Stranded NPC team | Recover survivors who rejoin a lane assignment | Reuses existing actors and the same population budget |
| Vehicle recovery | Bring a disabled support vehicle into service | Later armor phase only; announced, finite, and counterable |

Each task must visibly change the situation. Avoid several simultaneous capture circles whose only result is a hidden percentage bonus. Do not add all side tasks to the first prototype.

## Playable squad, casualties, and roles

Command belongs to a designated human player on each team, independently of loadout, selected soldier, and room-host privileges. It remains with that player when switching soldiers. Define predictable succession on disconnect. Each team chooses and locks its own loadouts; a room host cannot edit the opposing team's composition unilaterally.

Start with one life per soldier and a thirty-second downed recovery window. Give each team three shared revival charges for the round, consumed only when a revival completes; ordinary treatment supplies remain separate. A medic improves recovery speed without creating unlimited lives. Independent lane medics initially assist their own fireteams, so an entirely downed playable squad does not wait indefinitely for an uncommandable rescue. A team is recoverable only while it has a standing playable soldier capable of completing an aid action in time. Replacement lives for the playable squad belong to a later experiment.

Friendly fire should use one documented rule on both sides, with consistent treatment for guns, explosives, vehicles, downed soldiers, and reconnecting actors. For the first test, friendly bullets and explosives retain damage and deliberate friendly-fire incidents are logged for private review. Spawn protection ends on leaving the staging area or firing and cannot be used to shoot into the combat zone. Do not quietly give AI or one input method a different casualty rule.

Use mechanically comparable infantry choices on both sides. Opposing appearances, names, and equipment can differ later, but access to precision fire, anti-armor tools, night observation, smoke, suppression, and medical aid should not depend on which side a new player joins. Validate compositions against the active role registry rather than hardcoding the old six roles.

Specialist balance questions to measure:

- **Sniper:** increased scope power trades peripheral awareness and close-range responsiveness for a clear distant sight picture. A sniper must still need a real line of sight. Test optic transition time, target readability, shot recovery, movement, and ammunition against human opponents.
- **Anti-tank:** finite rockets must matter to vehicles without making this the best general-purpose infantry class. Armor-free maps still need ordinary infantry routes and a useful carried primary weapon. Objective survival must never require every squad to select a launcher.
- **Night specialist:** better dark-scene readability must remain within authoritative sight and obstruction. Both sides need comparable access. Night vision is not thermal wall vision; bright flashes and day use should have readable tradeoffs without painful screen effects.
- **Armored assault:** test the combination of bullet protection, carrying penalty, and extraction exposure. The case carrier must remain interceptable.
- **Medic:** finite team revives must remain understandable while switching soldiers. Changing kits, reconnecting, or boarding a vehicle cannot replenish them.

Aim assistance needs explicit competitive evaluation across touch and mouse. Preserve deliberate outer-ring firing on mobile. Co-op assistance and difficulty settings must not silently decide PvP accuracy; publish the match rule and measure outcomes under real mobile connections.

## Armor comes after the infantry loop

The first competitive experiment is infantry only. Then test one symmetric vehicle opportunity per side on a vehicle-safe map, with finite hulls, ammunition, and repairs. Introduce human crew positions in co-op before asking opposing humans to fight them. See the [crew plan](combined-arms-roles.md) for driver, gunner, and commander/spotter duties, vacant-controller AI, and the intended distinction between an Abrams and a Bradley.

Do not make armor a reward for farming NPC deaths. A planned vehicle assignment, recovery objective, or limited team supply allocation is easier to read and less likely to let the leading team compound its advantage. A vehicle may influence a street but must not seal every route into the objective or park inside a protected staging area while firing.

## Authoritative teams and hidden information

The second human team cannot be placed in the current campaign `enemies` collection. Those actors have different weapon, damage, AI, and immediate-death behavior. The current simulation also has one global squad, formation, aid context, and campaign state. Introduce explicit team-owned playable squads, commanders, formation, casualty, supply, objective, and explored-terrain state. Keep independent lane NPCs under their team without promoting them into extra player-controlled slots.

The server owns movement validation, ammunition, damage, orders, population budgets, reserve timing, objective actions, and each team's visibility. Replace the single cooperative shared-sight assumption with per-team perception. For the first prototype, playable squad members supply exact team contact visibility; distant independent fireteams produce ordinary sound and coarse radio reports, not unlimited scouting through the other lane. A later NPC-intelligence feature needs its own declared information rules.

Apply team filtering to complete packets: actors, vehicles, bullets, grenades, effects, bodies, blood, near-pass trajectories, radio, statistics, rosters, and objective events. Hidden enemy sounds remain audible only through hearing-limited events: a coarse origin, arrival time, category, and enough server-computed obstruction information to preserve believable sound. Do not send exact hidden positions, actor IDs, aim, routes, health, or targets merely to play a shout. Client rendering is not the security boundary.

Each objective exception must be explicit: the announced extraction site and stationary dropped-case marker are public, while the carrier's precise pose remains filtered. Fog-density preferences change presentation only. Scoped zoom and night-vision display settings cannot change server sight. Pings cannot reveal contacts, extend observation range, or attach a tracker to an enemy that has left view.

Validate team ownership, input rates, duplicate actions, role changes, soldier switching, revival costs, and match epochs. Reconnect sends only the reconnecting team's permitted state and never resets ammunition, health, cooldowns, reserve counts, or objective progress. Observe server input age and test a bounded shot-reconciliation policy rather than promising perfect parity under any latency.

## Presentation and sound

Keep the existing mobile thumbsticks and compact combat HUD. Persistent information should be the current objective, time, player health/ammunition, and a clear team cue. Lane assignment, reserve availability, team composition, and future crew seats belong in the squad tray. A downed human needs an obvious way to switch to an available soldier or understand the recovery timer.

Team cues must work without relying on red versus green. Avoid permanent enemy roster information or precise offscreen enemy counts. Keep narration and shouts attached to real events, subject to the existing throttles and audio budgets. Many actual NPC fights should produce distant, filtered sound without turning the entire match into maximum-volume automatic fire.

## Order of implementation and exit gates

1. **Private infantry match:** one human per team, four-soldier ownership, case recovery, two extractions, finite revives, strict clock, and complete end rules. No lane director yet.
2. **Bounded NPC pressure:** two initial fireteams and two finite reserves per side, two main routes with connectors, and one relay task. Verify the population cap, safe entry, contact-limited behavior, and relevance to the objective.
3. **Two humans per team:** join, switch, disconnect, reconnect, commander succession, team briefing, and supplies remain correct. A human never loses an occupied soldier to another player.
4. **Information audit:** hidden actor and controller state stays absent from complete opponent packets, including audio, projectiles, objectives, vehicle occupants, and reconnects.
5. **Balance and usability:** both starts and every valid composition can complete the round. Test mobile portrait and landscape, scope transitions, night readability, infantry congestion, idle time, sniper dominance, and reserve snowballing.
6. **Crewed armor:** only after a vehicle completes its co-op crew gates; begin with one finite symmetric assignment per side and test counterplay and safe exits.

Public matchmaking, ranks, four humans per side, larger teams, multiple armored vehicles, and a full lane-capture campaign come after these private gates. They are not implied by the current two-player cooperative server.
