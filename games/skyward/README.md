# SKYWARD · A Century of Flight

A standalone game in the Daily Flyer collection, on the isolated `feat/skyward-flight` branch. SKYWARD follows pilots' logbooks across eighteen campaign sorties, from an unarmed Avro 504 to a fictional future B-2 finale. The hangar has 20 flyable aircraft. **v0.16.0 adds A Quiet Horizon, an eight-chapter crisis campaign, and longer nuclear aftermath with directional flash exposure, lingering clouds and a radiation warning instrument.** The Operations board now has 23 assignments, including theater battles, airborne bosses, flying challenges and passenger services.

The v0.6.1 combat feedback (directional hit warnings, impact/explosion audio, camera reactions and damage smoke) and v0.6 multiplayer modes remain available: dogfights, shared free flight, campaign squadrons, the two-person AC-130 operation, carrier starts and Razorback Canyons terrain cover. Historical aircraft and settings provide context; flight performance, routes, weapons, radar, and procedures are simplified game systems.

**v0.13.0 adds a live attitude indicator, measured vertical speed, MSL altitude and a dedicated Instruments settings section.** Camera drag now defaults to the opposite direction from v0.12, with independent horizontal and vertical inversion switches. The distinct engine sounds, adjustable outside views, flight-controls reference, lighting and explosions introduced in v0.11.0 remain available.

**v0.14.0 adds shared crew flights in the B-17, AC-130, C-47 and F-14.** Choose a gun, bombsight, observation station, cargo door or radar seat. Fly locally with an AI pilot, or reserve separate stations in a private room with a human or AI pilot. The room host can occupy any available station; hosting no longer requires piloting the aircraft.

**v0.14.1 fixes desktop crew mouse capture.** Click the crew view or **Capture mouse** to enter continuous mouse aiming. The first click only captures the mouse; it never fires or releases a payload. Escape releases the cursor and opens the flight menu. Pausing, leaving the station, or an interrupted connection also releases capture. Resuming requires a fresh click. If capture is unavailable, the aim keys and station-action button remain available.

**v0.15.0 expands all four Crew Flights into staged sorties, planned around 8–12 minutes.** Choose Rookie, Standard or Veteran difficulty and a Safe, Balanced or Reckless AI pilot. The assignment adapts to the occupied stations, mission phases introduce new contacts or routes, and recovery requires actually reaching an extraction gate. The flight menu can change the AI's behavior or order an early withdrawal; the debrief distinguishes full completion, partial recovery and failure.

The v0.16 crisis campaign develops from conventional combat and reconnaissance into Crown Array superweapon encounters, strategic-missile interception and escape. Nuclear weapons are an occasional escalation, with both preventable launches and an authored survival chapter. Surface and high airbursts produce different aftermath. The campaign uses fictional, compressed distances, timings and weapon behavior for an arcade flight challenge; the displayed exposure and Geiger response are game cues, not real radiation measurements or safe-distance guidance.

## Run

Node 22 or later. Dependencies are vendored with their licenses; no package installation or external asset service is required.

```sh
node games/skyward/server.mjs
node --test games/skyward/tests/*.test.mjs
```

The same server serves the browser app and squadron WebSocket endpoint. It listens on `0.0.0.0`, uses `PORT` when present, and otherwise uses port 3000. `/health` reports server readiness. The dedicated Render service uses this branch and directory; other Daily Flyer games are unchanged.

For large-screen testing and graphics changes, use the [DFE 3D performance guide](https://github.com/shnider42/daily_flyer/blob/master/docs/3d-game-performance.md).

### v0.16.0 validation

All 614 automated tests pass. Coverage exercises all eight crisis chapters, launch prevention and interception, escape objectives, authoritative blast damage, snapshot/checkpoint recovery, size/time/view-dependent aftermath, flash latching and Geiger lifecycle. Shared geometry and fixed-budget tests cover the WebGL and Canvas renderers, including drifting-cloud visibility, strategic missiles, large Crown guns and their warning volumes. A live cloud-browser check confirmed the campaign board, Crown warning volume/countdown, flash-strength setting and mature Ash Relay plume. That browser used Canvas compatibility because WebGL was disabled (1363×936 CSS viewport; Automatic reduced its drawing buffer to 578×397). This is a functional check, not a hardware frame-time benchmark. Foreground 2560×1440 and 1280×720 comparisons, with active backend and actual drawing-buffer size recorded, remain device validation work.

### v0.15.0 validation

All 559 automated tests pass, including the staged director, difficulty and room configuration, current-flight pilot orders, preserved mouse-capture behavior, real bomb/drop/missile actions, shared outcomes and restart isolation. The B-17 regression completes all three strike installations and physical extraction under every pilot style using real releases, with no injected kills, aircraft position or elapsed time. Isolated steering checks run every airframe and style for twelve simulated minutes; separate integrated checks exercise hostile missions and specialist work.

Thirty-second simulation stress checks with all authored Veteran reinforcements, simultaneous guns, missiles and 24 actual parachutes stayed within relay limits. The largest sampled world envelope was 31,326 bytes, with 1,727 world nodes and depth 5, below 65,536 bytes / 6,000 nodes / depth 8. These are simulation and network checks, not graphics benchmarks. No renderer or fixed-step timing changes were made; hardware 2560×1440 and 1280×720 frame-time measurements were not available for this release.

## Operations and the flight log

**Operations** has five groups: Crisis campaign, Theater operations, Boss encounters, Flying challenges and Passenger flights. All 23 assignments are available immediately. Solo flights have authored aircraft and weather; the six theater/boss operations and eight crisis chapters are also available through **Multiplayer → Mission squadron**. The original 15 assignments are listed below; the crisis campaign follows in its own section.

| Operation | Aircraft | Flight problem |
| --- | --- | --- |
| Breakwater | F/A-18C | Support a fighting ground column, capture an airfield and respond to a bomber attack on the carrier |
| Broken Signal | F-16C | Protect reconnaissance, identify a moving command convoy and adapt to interference or loss of the reconnaissance aircraft |
| Long Way Home | F/A-18C | Finish a strike with reduced fuel and existing wear, then protect the home runway or divert |
| Iron Anvil | F/A-18C | Disable a fortress's attack payload or both engine groups; radar and batteries create optional tactical openings |
| Undertow | F/A-18C | Stop an airborne carrier, silence finite escort launches and divert its descent or secure an evacuation corridor |
| Dead Air | F/A-18C | Weaken a command aircraft's interference by disabling its separate antenna arrays, then recover |
| Ridge Runner | F-16 | Fly eight canyon gates in order, then climb out and recover at the plateau airfield |
| The Mail Run | C-47 | Depart West Field, land and unload at Mill Field, then take off for the delivery at Orchard Field |
| Coastwatch | F-15 | Clear two successive fighter patrols, preserve weapons for the second pair, then return and land |
| Broken Supply | A-10 | Destroy three supply objectives without destroying the protected relief camp, then recover |
| Deck Circuit | Sea Harrier | Fly four open-water gates, then make an actual hover recovery on the carrier |
| Heavy Metal | B-17 | Bomb two separated rail yards, manage heavy inertia and low cloud, then bring the bomber home |
| Coastal Connection · SK101 | Boeing 767 | Take 198 passengers from Grayhaven to Seabury in clear daytime conditions |
| Evening Arrival · SK204 | Boeing 767 | Fly 204 passengers from Hillford to Westhaven with an evening crosswind |
| Night Service · SK311 | Boeing 767 | Carry a full cabin of 216 passengers from Eastmere to Kingsbridge after dark |

The original 15 operations end with a real new landing, idle thrust, and a braked stop at an available destination. The courier needs four stationary seconds to unload at each delivery field; moving interrupts unloading. A flyby, touchdown at the wrong field, or merely starting on the ground does not count. Combat objectives lead into a return phase instead of immediately opening the result screen. Route gates use swept movement checks so a fast aircraft cannot skip through a gate between frames. The second Coastwatch patrol spawns only once. Theater missions retain partial outcomes and valid diversion routes when a secondary objective is lost; the active battlefield can still destroy an objective while you are returning. Crisis chapters instead finish through an airborne exit gate after their combat or escape conditions are resolved.

**Bronze** requires completion. **Silver** and **Gold** add the time and remaining-airframe requirements shown in the briefing. The medal clock covers the whole sortie through recovery or extraction and never ends the flight itself. Moving enemies, attacks and objective deadlines can change or lose the mission. Personal bests rank medal first, then elapsed time, then remaining health. Crisis results first prefer full completion over partial recovery; partial outcomes are capped at bronze. Comparisons use the same aircraft, handling, auto-level, loadout, weather and authored medal rules. Changing handling or resuming a checkpoint keeps a useful flight log but makes that attempt ineligible for a medal or record.

**Flight log** is available from the main menu and solo debrief. It keeps the most recent 24 solo flights, operation bests, and lifetime/per-aircraft totals for time airborne, distance, landings and objectives. Touchdown reports include descent rate and a game quality label. End a free flight from the pause menu to record it; unfinished restarts are marked as ended, and flights ended before ten seconds are omitted. Multiplayer and crew flights show their sortie results without entering this solo history. History saves only in this browser under a separate storage key; campaign progress is not overwritten. When browser storage fails, the current tab retains the result and tells the pilot it could not persist it.

## A Quiet Horizon — crisis campaign

Open **Operations → Crisis campaign**. Fly the chapters in order to follow the conflict, or choose any chapter to practise it. A successful debrief offers the next chapter. These missions do not replace or renumber the eighteen historical campaign sorties.

| Chapter | Aircraft | Flight problem |
| --- | --- | --- |
| 1 · Opening Skies | F/A-18C | Protect the harbor from a conventional bomber attack |
| 2 · Blind Corridor | F-16C | Clear radar coverage and protect reconnaissance as a larger threat emerges |
| 3 · Crown of Iron | F/A-18C | Dodge telegraphed Crown Array salvos and disable guns or their power supplies |
| 4 · Dead Channel | F-16C | Identify moving cargo and distinguish the real command convoy from a decoy |
| 5 · Broken Seal | F-16C | Stop staggered launches at their source or intercept missiles already airborne |
| 6 · Whiteout | F/A-18C | React to an unfolding city emergency and escape a major detonation |
| 7 · Ash Relay | F-16C | Escort relief traffic past an existing plume during a conventional follow-up sortie |
| 8 · Last Horizon | F-16C | Manage several launch threats, a command relay and the remaining Crown battery |

Crown guns have large, recognizable installations. Amber warning volumes mark the space a salvo will strike and fill smoothly as it charges; leave the volume before it fires. Attacking a gun or its power supply stops its salvos, while disabling radar weakens the remaining threat. Strategic missiles are visible moving targets with boost trails and ordinary gun/missile hit detection. Launch, impact and evacuation orders remain visible on the flight view, including a phone with NAV closed. Some losses permit a partial recovery; completion still requires reaching the physical exit and resolving any required blast passage.

## Living theaters and airborne bosses

Ground units have faction, health, routes and orders. Allied armor and hostile armor/artillery fight independently of the player; their shots and losses appear in both renderers. Artillery and blocking armor can pin transports. Destroying a radar disables its dependent SAM, while independent launchers continue firing. Capturing Breakwater requires an actual surviving transport at the cleared airfield. NPC combat does not award player kills.

Mission changes follow the battle: Breakwater announces a bomber counterattack; Broken Signal interrupts long-range targeting and retains visual identification and relay alternatives; Long Way Home closes a threatened runway and keeps an alternate field available. Radio captions, mission details and the briefing map explain the current objective. In mission squadrons, the host owns the battle, reinforcements and phase changes, and a surviving wingmate can complete recovery after the host loses an aircraft.

Bosses expose individual radar, turret, engine, bay, payload, flight-control or antenna components. Their visible positions and hit volumes share the full aircraft attitude. Disabling a component changes the encounter: turrets leave an approach open, radar weakens attack accuracy, bays stop their reserve launches, engines slow the platform and antennas reduce interference. Escort reserves are finite. Undertow changes its objective during descent: an early diversion follows the offshore channel, and full success requires an actual impact over water. A late diversion can still leave a damaged harbor or lose the fleet. Each encounter ends with recovery after its combat outcome.

New solo operations save an in-memory checkpoint at mission transitions; boss encounters also retain an initial checkpoint. Use **Pause → Resume from checkpoint**, or the failed-flight result, to restore aircraft condition, stores and the shared mission state. Checkpoints belong to the current tab and sortie, do not apply to multiplayer, and do not create medal records.

## Aircraft systems and defenses

Choose a role loadout before a free flight, a new operation or an independent multiplayer sortie. The available choices depend on the aircraft; passenger and other unarmed aircraft remain unarmed.

| Loadout | Tradeoff |
| --- | --- |
| Standard | Original stores and familiar handling |
| Interception | Trade bombs and some cannon ammunition for missiles and lighter handling |
| Ground support | Trade some missiles for bombs, accepting a heavier aircraft |
| Recon / endurance | Reduce weapons for efficient cruise and recovery range |

Accepted combat damage can degrade engines, flight controls, radar or landing gear. These conditions affect thrust, maneuvering, locking and gear operation. Failed gear can still be lowered through emergency extension. Afterburner-capable aircraft consume more fuel above the afterburner throttle threshold. The systems display shows component condition and engine load; F-16, F/A-18 and A-10 control surfaces respond to flight input and flaps.

Heat-seeking and radar-guided missiles react to different defenses. **J** releases a flare, **K** releases chaff, **E** activates ECM on equipped aircraft, and **X / DEFEND** chooses an appropriate available defense. Flare and chaff stores are finite; ECM has an activation window and cooldown. A successful decoy breaks steering but leaves a moving missile that can still collide. A very late release or the wrong type offers no blanket protection. Threat warnings identify seeker type and bearing. All shortcuts can be rebound in Setup; phones retain a DEFEND button beside the flight controls as well as explicit defenses in SYSTEMS.

## Regional landscapes

Free flight includes **Breakwater Coast**, **Greywall Alps**, **Meridian River**, **Sable Frontier** and **Northglass Fjords**, alongside the original terrain choices. Each has different landforms, colors and landmarks: harbors and islands, mountain valleys and a dam, industrial riverbanks and bridges, desert mesas and communications installations, or snowy fjords and isolated stations. Terrain, radar masking, projectile collision and both renderers use the same regional surface. Roads, convoys and installations provide scale close to the ground. The new operations use these regions; the existing multiplayer arena map choices remain the canyon and islands.

## Passenger flying

Choose **Operations → Passenger flights** for the three airport services, or select **Boeing 767** in Free flight. This is a large twin-engine passenger jet with a long fuselage, swept wings, cabin-window rows, retractable undercarriage and a separate civilian cockpit. It carries no gun, missiles, bombs, troops or radar weapons. Passenger count occupies the existing NAV stores line, while weapon buttons and the gunsight stay hidden.

The 767 takes longer to pitch, roll, reverse a turn, accelerate and climb than the fighters. Its cruising speed still suits a jet; the challenge is planning ahead, especially when slowing for arrival. Steep climbs consume airspeed instead of granting fighter-like climbing power. All performance and distances are compressed game values.

Passenger flights begin at the departure runway with passengers aboard and engines running. A real departure is required before a safe landing at the named destination can count. The broad route fix guides navigation without imposing a racing gate. Arrival guidance appears with room to slow down; a go-around is allowed and there is no deadline. Land, idle the thrust, set the brake, and hold still for four seconds to disembark. Taxiing away interrupts that stop. The result and saved flight history record the route, passengers delivered and measured touchdown quality. Free-flight runway starts provide a long passenger-airport runway and a jet-specific startup sequence.

## Airfields and ground service

Grass fields, regional fields, modern air stations, passenger airports, and carrier decks share a bounded scenery description across WebGL and software graphics. Hangars, towers, aprons, stores and a service vehicle give the field scale. Runway threshold, edge and approach lamps are visible at night; windsocks follow the actual world wind and hang in calm conditions. Destination approach marks sit on the terrain or the real carrier deck and disappear with Minimal guidance. New scenery stays outside landing surfaces; existing carrier island collision remains in effect.

Passenger airports add a terminal and concourse, gates and jetbridges, a parallel taxiway with exits, apron markings, access roads, parking and nearby settlement and field patterns. Airport ground shaping and exclusion zones keep procedural trees and buildings out of the pavement. Shared placements keep software and WebGL layouts consistent.

In **solo Free flight**, or at the captured Breakwater airfield, land, reduce thrust to idle, set the brake, and remain stopped for eight seconds. Ground crew restore fuel, airframe, components, defensive stores and the selected role loadout. Moving, firing, leaving the runway or an outstanding nuclear hazard cancels servicing. It cannot refill an aircraft in midair, add unsupported equipment or change the loadout. Other campaign/operation and multiplayer flights do not receive this service. Nearby fields are marked for navigation; service progress uses the existing NAV guidance.

## Mobile cockpit and B-2 payloads

The default phone view keeps airspeed, heading, terrain clearance and airframe health above the flight scene. Two translucent corner pads retain their full touch areas. **NAV** reveals orders, radar, fuel, stores and scores. **SYSTEMS** reveals weapons, gear, flaps, brake and hover. The tray stays open for related actions, such as selecting a target and launching a missile. **FIRE**, **DROP** and **LEVEL** are available beside the pads when relevant. Critical warnings remain visible.

Larger game airframes have slower pitch and roll, slower buildup/reversal of rotation, and gentler leveling recovery. Existing local aircraft axes and independent pitch/roll/yaw controls are retained. The B-2, B-17, C-47 and AC-130 require deliberate turns; light aircraft respond sooner.

Select **B-2 → Payload** in Free flight or an independent multiplayer room. Choices are Conventional, Atomic (Hiroshima class), Hydrogen and Tsar Bomba class. Last Light offers the three nuclear choices in its briefing. Payload selection is fixed for the sortie and retained across replacement aircraft. **High altitude** is an explicit airborne start at 6,500 game metres above the terrain, available in solo and multiplayer setup.

The three nuclear tiers have progressively higher AGL release floors and larger, more damaging blast waves. The displayed release floor only unlocks the bomb; it does not promise survival. A rejected low release keeps ammunition aboard. A release creates a falling bomb, followed by an expanding wave: nearby aircraft are destroyed, aircraft near the outer edge take less damage, and turning clear while the bomb falls can make the difference. The largest tier can still destroy an aircraft that starts high and flies straight. Damage is applied once per aircraft life, and replacement aircraft do not inherit an old blast. Peaceful free flight and campaign co-op retain protection from other pilots, while the releasing pilot remains vulnerable to their own bomb. Dogfight permits blast damage to opponents and normal kill/death credit.

Last Light stays playable after release through detonation and escape. Other campaign successes also wait for an outstanding nuclear blast, and a replacement aircraft cannot count as the original releasing crew surviving. Abort remains available until release. A fresh detonation creates a bright flash whose strength depends on distance and the camera's viewing angle. The resulting afterimage recovers over time; turning back toward an old cloud does not replay the flash. Sound and camera concussion arrive with the pressure wave.

Atomic, Hydrogen and Tsar clouds last **150, 240 and 360 simulation seconds** respectively: 2½, 4 and 6 minutes. A rolling mushroom stem and canopy cool into soot, spread and drift with the wind, while a surface burst leaves a low dust skirt. High airbursts leave much less ground residue. Nearby exposure changes with burst size, distance, altitude, time and the moving plume; screen interference and irregular Geiger clicks ease when you move clear. This exposure is a presentation and ground-service warning, not a cumulative radiation-injury simulation. The damaging pressure wave retains its existing size and once-per-life rules. All altitudes, distances, timing, exposure, handling and damage are fictional arcade rules, not real weapon or aircraft specifications.

## Fly together

**Multiplayer** offers six private room modes.

| Mode | Players | Flight plan and aircraft losses |
| --- | --- | --- |
| Dogfight | 2–4 independent pilots | Every pilot for themselves, with 3-, 5-, 10- or 20-minute rounds and unlimited replacements |
| Team dogfight | Exactly 4 pilots | Blue and Red flights of two. Friendly fire is off. The team with more kills wins |
| Co-op operations | Exactly 4 pilots | Razorback Strike or Island Intercept, with shared objectives and 1, 3 or 5 lives per pilot |
| Free flight | 2–4 independent pilots | Untimed, no player-versus-player damage, unlimited replacement aircraft |
| Mission squadron | 2–4 independent pilots | Shared campaign objectives; 1, 3, or 5 lives per pilot, default 3; spectate when lives run out |
| Shared aircraft | 1–4 humans, depending on aircraft and pilot choice | A human or AI pilot flies one aircraft with separately occupied crew stations and a shared result |

1. Choose the mode and pick a map for a dogfight, free flight or co-op operation. Set the round length or lives for the selected mode.
2. Each independent pilot chooses an aircraft and **Already in the air**, **High altitude**, **Runway · engine running**, or **Aircraft carrier · attempt any aircraft**. Create a squadron, then share its six-character code or invite link.
3. Guests join and mark themselves ready. In 2v2 the game assigns two flights, and the host can use **Make wingmate** to choose their Blue Flight partner. Flight plan and team changes clear guest readiness. The host launches when all required pilots are connected and ready.
4. In flight, **SCORES** shows the standings. After a loss, watch another surviving pilot with the spectator controls and select **Return to the sky →** once a replacement is available. Arena replacements have a four-second delay; mission replacements have a five-second delay. Each aircraft loss consumes one mission life, with the initial aircraft included in the selected allowance.
5. During any shared flight, the host can open the pause menu and choose **Regroup in squadron room** to change the setup without closing the room; this also gives untimed free flight a way back to its lobby. After a round, the host can **Fly again with squadron** using the same setup, or **Return to squadron** to change the map, mode, duration, aircraft or launch choices. Guests remain attached to the same room. Returning the room to its lobby also permits new pilots to join.

All **20 flyable aircraft** are available for independent flight. The new aircraft are the P-38J Lightning, MiG-21bis, F-14A Tomcat, F/A-18C Hornet and unarmed SR-71A Blackbird. The F-14 and F/A-18 support assisted carrier launches. Each aircraft retains its own speed, handling, health and equipment, so loadout choices matter on a shared mission.

The scoreboard ranks kills first, then fewer deaths, then callsign. K/D displays a dash while deaths are zero. A terrain crash counts as a death without giving another pilot a weapon kill. Scores survive respawns and authenticated reconnects during the same round; a replay starts fresh.

In mission squadron mode, AIR kills/deaths/K/D credits each hostile AI aircraft destroyed to the pilot who dealt the final damage; ground targets contribute shared mission points without increasing air kills.

Dogfight time follows actual elapsed host time, separately from the bounded physics catch-up budget. Opening the arena pause menu, viewing scores or spectating does not stop the countdown. A connected host tab that stalls reconciles elapsed time when it runs again; clients can only receive the result when the host resumes publishing. Connection recovery is a separate shared hold. These private rooms use the host's simulation rather than a dedicated competitive game server.

### Bailout and desktop controls

After critical combat damage, use **Bail out** or **Y** once the aircraft has enough clearance and has slowed below the escape limit. A disabling hit can leave a short window to escape. Wind carries the parachute and landing terrain determines whether the pilot survives. A successful bailout still costs the aircraft and counts as a multiplayer loss. Shared-aircraft crew operations and passenger services handle their own flight outcomes.

Desktop flight buttons are larger and show their assigned keys. Hold the **Fire** button or your gun key to fire. Use **Setup → Keyboard** to change the flight shortcuts, including bailout.

### Carrier departures

Carrier starts are available in solo free flight and independent multiplayer modes. The Hellcat, F-14 and F/A-18 have assisted deck launches. The Sea Harrier has a VTOL departure. **Every aircraft may attempt departure.** A short deck, the aircraft's takeoff speed and its normal acceleration affect the takeoff attempt.

The newly added carrier has a 310-by-40-metre deck with a visible launch lane and island superstructure. Aircraft collision uses the modeled airframe's envelope against the same island blocks drawn by both renderers. A large wingspan can hit the island during a straight takeoff roll; moving toward the clear side of the deck can change that outcome. The warning reports an overlap when the selected wingspan exceeds clearance on the launch lane. The risk comes from the attempted path, aircraft size and flight behavior. Selecting an aircraft does not trigger an automatic failure or secretly reduce its acceleration. Existing campaign carriers retain their authored deck sizes.

For the Harrier, engage **HOVER**, release the brake and add thrust. For ordinary deck takeoffs, release the brake and build airspeed. A failed launch is resolved by the same flight, deck and water collisions as the rest of the game. Multiplayer runway starts have their engines running; solo free flight retains its optional cold runway start.

### Terrain cover and ground clearance

Razorback Canyons has a low, winding main ravine, branching routes and steep enclosing ridges. Radar acquisition and gun visibility test the shared terrain surface. A mountain between a missile and its target breaks the missile's steering track; it continues on its existing trajectory and can strike the mountain. Collision checks sweep the missile's movement between steps, so a fast projectile cannot simply skip a wall and damage the aircraft behind it. Terrain is useful cover, but neither losing a lock nor entering a canyon guarantees survival.

The HUD altitude is explicitly **metres/feet above ground level (AGL)**, including the carrier deck under the aircraft. A clearance bar changes with ground distance, and a velocity-based look-ahead produces **PULL UP · TERRAIN AHEAD** with an estimated impact time when available. Radar tracking, completed locks and incoming missiles have separate visible warnings. Rock strata, nearby rocks or trees, ground shadows and distinct canyon floors add scale and motion cues in both graphics backends. These are game aids, not navigation or collision-avoidance instruments.

## Campaign

| Sortie | Aircraft | Flight problem |
| --- | --- | --- |
| First Light | Avro 504 | Cold start, takeoff, wind, cloud, and a landing at another field |
| New Teeth | Sopwith Camel | Armed training and practice balloons |
| Paper Wings | Sopwith Camel | Protect a reconnaissance aircraft |
| The Glass Eye | Sopwith Camel | Observation balloon, a defending fighter, and flak |
| Home Before Dusk | Sopwith Camel | Dogfight in fading light |
| Faster Than Thought | Spitfire Mk I | Faster-aircraft conversion and landing |
| Sky Over London | Spitfire Mk I | Daylight bomber interception in September 1940 |
| Heavy Weather | B-17 | Heavy-aircraft handling and a bombing run |
| The Longest Minute | C-47 Dakota | Market Garden paratrooper drop |
| Blue Water | F6F Hellcat | Pacific carrier operation |
| The Missile Age | F-4E Phantom II | Vietnam air combat and missile locks |
| Low Cloud | F-4E Phantom II | Conventional bombing sortie |
| A Very Small Runway | Sea Harrier FRS.1 | Falklands carrier launch and hover recovery |
| Sand and Thunder | A-10A | Desert Storm ground attack |
| Clear the Sky | F-15C | Desert Storm air superiority |
| Broken Cloud | F-16C | A 1999 air campaign inspired multirole sortie |
| The Silent Ridge | F-22 | Fictional future conflict: terrain, radar, and SAMs |
| Last Light | B-2 | Fictional high-altitude nuclear mission, with release and abort endings |

Each briefing includes a short historical note and links to museum, military-history, or NATO sources. Distances and engagement behavior are intentionally compressed; this is an approachable game, not flight or weapons training.

## Shared aircraft and AI pilots

Open **Crew flight** from the hangar, choose an aircraft and a nonpilot station, then select the mission difficulty and AI pilot behavior before **Fly with AI pilot**. The briefing shows the sortie plan, expected duration, your station's primary duty and the pilot's benefits and tradeoffs. This starts a local solo crew flight without a network room. The AI flies while the human operates the selected station.

For friends, choose **Set up a shared crew room**, or open **Multiplayer → Shared aircraft · crew stations**. The first route carries your solo aircraft, station, difficulty and AI behavior choices into room setup. The flight lead sets the shared aircraft, human or AI pilot, difficulty and behavior; each person reserves an available station before takeoff and marks themselves ready. Changing the shared plan resets guest readiness. A human-pilot room cannot launch without a connected player in the pilot seat. The flight lead may be the bombardier, gunner or another crew member while a guest flies. Stations remain fixed until the room regroups.

| Aircraft / operation | Available stations | Humans with human pilot | Humans with AI pilot |
| --- | --- | --- | --- |
| B-17 / Fortress Passage | Pilot, dorsal turret, tail turret, bombardier, navigator/observer | Up to 4 | Up to 4 |
| AC-130 / Nightwatch Crew | Pilot, 25 mm, 40 mm, 105 mm, sensor operator | Up to 4 | Up to 4 |
| C-47 / Dakota Drop Crew | Pilot, navigator/observer, loadmaster | Up to 3 | Up to 2 |
| F-14 / Tomcat Intercept Crew | Pilot, radar intercept officer | Up to 2 | 1 |

Each aircraft has one shared position, health state and mission result. Turrets have independent ammunition and reload times, so two occupied B-17 turrets or AC-130 guns can fire simultaneously. Guns use actual moving projectiles, bounded traverse and terrain collision. Their sights rotate with the aircraft; the pilot's attitude determines which arcs a gunner can reach. Empty stations remain unmanned.

The bombardier aligns the predicted **IMPACT** cross with a ground objective and releases bombs. The observer uses an optical sight to mark a contact or terrain point for the whole crew; only distinct qualifying contacts count toward spotting duties. The C-47 navigator identifies the two drop zones while the loadmaster reserves a stick for each zone and releases paratroopers within the altitude, speed, bank and position window. The F-14 radar officer selects contacts, controls radar, builds a missile lock, launches missiles and deploys countermeasures. When a bombardier/loadmaster or radar officer occupies the corresponding seat, the pilot's payload or missile release is delegated to that crew member.

### Extended crew sorties

Each mission has five authored phases, including a physical return. Standard sorties are planned around **8–12 minutes**, with actual time depending on task completion, difficulty, the pilot's route and any early withdrawal. Minimum phase times keep later events from being skipped immediately; task deadlines can move the sortie onward even when work remains unfinished. Radio messages, the mission HUD and the flight menu show the active phase and crew progress.

| Operation | Mission progression |
| --- | --- |
| **Nightwatch Crew · AC-130** | Identify the flak batteries, suppress the basin installations, engage a moving three-vehicle supply column, cover the withdrawal under an interceptor threat, then leave the orbit for extraction. |
| **Fortress Passage · B-17** | Make the first bombing pass, defend against reinforcement raiders, divert to an eastern rail-junction target, fight through the rally point, then cross the return corridor. |
| **Dakota Drop Crew · C-47** | Work Blue drop zone, follow an eastern dogleg around the northern flak approach, deliver or identify Amber, clear the transport corridor under a scout threat, then bring the Dakota through extraction. |
| **Tomcat Intercept Crew · F-14** | Intercept the initial pair, sweep a new patrol sector, meet a second raid with a potential missile threat, cover the fleet against the last contacts, then disengage through the fleet recovery gate. |

The **primary duty is chosen from the occupied stations at launch**. A B-17 crew with a bombardier or human pilot receives strike targets; without those seats, gunners receive defensive air kills and a solo observer receives contact identification. An AC-130 with a gunner receives ground targets, a sensor crew receives spotting duties, and a pilot-only crew must fly eight survey gates over the basin and supply road. Observer assignments include identifying the later supply column or rail diversion, so spotting the initial contacts alone cannot finish them. A C-47 loadmaster or human pilot must deliver troops to **both** zones; a solo navigator must identify each zone during its active window. The F-14 crew must intercept raiders. Other staffed duties can add bonus objectives. The briefing and in-flight counters show the actual assignment and required count.

Empty stations stay unmanned. The AI does not fire guns, release bombs or troops, launch missiles, mark targets, or award specialist work. A disconnect does not reduce the original assignment; an interrupted human pilot receives AI flight holding until fresh controls arrive.

### Difficulty and AI pilot behavior

Mission difficulty is separate from the existing flight-assistance setting and remains fixed for the sortie.

| Difficulty | Effects |
| --- | --- |
| **Rookie** | Lighter and less frequent incoming fire, reduced reinforcement pressure and target durability, lower task quotas, wider drop zones and longer task windows. |
| **Standard** | The reference opposition, timing, drop windows and crew workload. |
| **Veteran** | Stronger and more frequent incoming fire, more reinforcements where the wave size permits, tougher targets, stricter task quotas, narrower drop zones and shorter deadlines. |

AI behavior changes steering and exposure rather than granting extra health or ammunition. Every choice uses the same aircraft physics and retains terrain, stall and cargo-release safeguards.

| AI pilot | Benefit | Tradeoff |
| --- | --- | --- |
| **Safe** | Slower, smoother turns; higher clearance and a wider gunship orbit; reacts to approaching aircraft and missiles earlier. | Takes longer to reposition, can interrupt an attack pass to evade, and leaves the crew with longer-range shots. |
| **Balanced** | Moderate speed, bank and threat response, retaining useful firing passes. | Offers less standoff than Safe and less aggressive positioning than Reckless. |
| **Reckless** | Faster approaches, tighter turns, a closer gunship orbit and later, shorter evasive breaks. | Shorter stable sight windows and more exposure to hostile fire. It still avoids terrain and respects the C-47's release envelope. |

Solo briefing choices save in this browser. **Escape → AI pilot behavior** changes only the current sortie, takes effect when play resumes, and leaves the saved briefing choice intact. In a shared room, only the flight lead can issue that order. With a human pilot, the selected style governs AI holding during an input interruption; live human inputs always take priority. Restarting returns to the original briefing style and difficulty, with fresh mission progress and stores.

### Withdrawal and results

Use **Escape → Withdraw from mission** when you want to leave early. The menu stays paused while the return is planned; resume to fly the aircraft to the extraction gate. The AI disengages from its task route or orbit and follows that gate. With a human pilot at the controls, that player must fly the return. Only the flight lead can order a shared crew to withdraw.

Recovery requires reaching the gate while airborne near the indicated altitude, after making real progress away from the engagement; waiting in place cannot finish a sortie. Completing the primary duty and returning earns **full completion**, including a requested withdrawal after all required work is done. Returning with some completed primary work earns **partial completion**. Returning without any credited primary work, missing extraction, or losing the shared aircraft fails the assignment. The crew report records the assignment count, bonus work, airframe condition and elapsed time. Crew results do not advance the chronological campaign or enter the solo flight log.

### Crew controls

| Default input | Action |
| --- | --- |
| Click the view / **Capture mouse** | Capture the mouse for continuous aiming; this first click does not fire |
| Move the captured mouse, or arrow keys | Aim the station within its traverse limits, without the cursor leaving the game |
| Primary mouse button while captured / Space | Station action: hold to fire a gun; press once to drop a bomb, release paratroopers, launch a missile or mark from an observation seat |
| Z / **ZOOM** | Toggle optical zoom |
| C / **CENTRE** | Centre the sight relative to its mount |
| T / **NEXT TARGET** | Select the next available contact |
| V | Mark the contact or terrain under the sight, where the role permits marking |
| R | Toggle radar at the radar-officer station |
| X | Use a countermeasure at the radar-officer station |
| Escape / P | Release the mouse and open the flight or station menu |

**Setup → Keyboard → Aircraft crew controls** remaps crew keys separately from pilot keys. Assignments may be reused between those two layouts. **Restore pilot keys** and **Restore gunner keys** reset only their own layout. On a phone, the left thumb aims and the right button performs the labeled station action. Releasing AIM holds the sight angle. **Swap the two thumbs** reverses the control sides; zoom, centre, target and permitted specialist controls remain available through the crew tools.

The local solo menu pauses the flight. In multiplayer, the host's menu pauses the whole aircraft and world regardless of the host's station; another crew member's menu releases only that person's controls. An interrupted guest pilot hands flight control to AI holding behavior until fresh controls resume. A disconnected host pauses the room during its reconnect window. Pause, pointer cancellation and disconnect stop held fire and cancel pending shots; release and press again after an interruption.

The original `gunship-nightwatch` protocol remains available for older two-person rooms: host pilot, one guest switching the three AC-130 guns with 1/2/3. New shared-aircraft rooms use `crew-ac130` and assign each physical station to one person. The legacy operation retains its original eight-target objective and completion rules; the extended mission director and crew difficulty choices apply to the four `crew-*` sorties.

## Controls

On a phone, each thumb controls the same pair of flight axes as one hand on the default keyboard layout:

| Thumb | Horizontal drag | Vertical drag |
| --- | --- | --- |
| Left | Yaw left / right | Up adds thrust; down reduces thrust |
| Right | Roll left / right | Down raises the nose; up lowers the nose |

Touching either pad starts neutral; move relative to where your thumb landed. Releasing the left pad centers yaw and **holds the selected thrust**, so it is safe to move that thumb to **FIRE** while the right thumb keeps flying. Thrust adjustment uses the same rate as W/S. There is no look stick; the camera follows the aircraft, and the camera button cycles the available views.

**SYSTEMS** opens a compact tray for weapons, gear, flaps, brake, and hover. **NAV** shows mission orders and navigation details. **SYSTEMS** opens after a cold start to put the brake within reach. **LEVEL** remains available beside the flight controls. Engine startup appears only while needed; secondary weapon controls stay in SYSTEMS on phones. **Setup → Touch** can swap the two thumbs and FIRE, change the pitch direction, and adjust pad/button sizes, spacing, height, sensitivity, dead zone, and opacity. Restore touch defaults leaves keyboard bindings and other preferences unchanged. Old look-stick preferences migrate to the desktop-style pull-down-to-pitch-up default.

| Pilot keyboard | Action |
| --- | --- |
| Down / Up arrow | Pitch up / pitch down |
| Left / Right arrow | Roll left / roll right |
| A / D | Yaw left / yaw right; ground steering |
| W / S | Increase / decrease thrust (throttle) |
| Enter | Next engine-start step |
| G / F / B | Gear / flaps / brake |
| L | Level recovery |
| Space | Hold guns |
| T | Select target |
| M | Missile |
| V | Payload release |
| X | Countermeasures |
| R | Radar toggle |
| H | Hover mode where supported |
| C | Cycle chase, cockpit, and cinematic cameras |
| O | Center the current camera |
| Escape / P | Pause |

**Setup → Keyboard** lets you remap every keyboard action. Select an action’s key button and press a replacement; if that key is already assigned within the same role, the two actions swap keys. Escape cancels a key change and always remains available to pause in flight. **Restore pilot keys** resets only the pilot keyboard layout. Key labels in the cockpit and action tooltips update with your assignments. Pitch-up/pitch-down keys always perform their named action; the touch pitch-direction setting only changes the touch pad. Browser shortcuts and typing in form fields do not fly the plane.

The interface starts in **Night** mode, including the hangar, mission lists, squadron panels, settings and debrief. The header appearance button or **Setup → Sound & view → Interface appearance** switches between Night and Day. This setting changes the interface, while each mission keeps its own sky and time of day. Theme and keyboard preferences survive reloads on the same browser. For actual night flying, Free flight → Conditions also offers Night sky; this uses the existing night scenery and stays separate from the interface theme.

Setup is available from the hangar and pause menu. Its Keyboard, Touch, Flying, Camera, Instruments and Sound & view sections use a scrolling content pane with the section tabs and Done button kept available. Preferences apply immediately and save separately from campaign progress. Camera and Instruments each have a reset that leaves the other sections intact. Free flight does not complete campaign sorties.

### Flight instruments

An artificial horizon is enabled in cockpit, chase and cinematic views. Its fixed aircraft reference, rotating sky/ground horizon, pitch markings and bank scale show the aircraft's attitude even when you look away from the nose. Pitch and bank also have numeric readouts. The display follows the same interpolated aircraft pose as the scene; it does not follow the camera's look direction. Inverted flight turns the horizon over. At a truly vertical nose attitude, bank relative to the horizon is undefined and is shown as a dash.

**V/S** is actual climb/descent rate, not nose angle: a nose-up stall can still show a negative descent rate. **ALT MSL** is altitude above sea level; the existing top-edge **AGL** readout remains ground clearance. Metric mode uses metres and metres/second; Aviation uses feet and feet/minute alongside knots for airspeed.

**Setup → Instruments** controls the horizon, pitch markings, vertical speed/MSL readouts, instrument size (80–140%), visibility (40–100%), units, contrast and larger guidance text. The cluster keeps clear of aiming and touch controls, temporarily makes room for phone navigation/system trays, and hides for the gunner seat and parachute descent. The independent display settings do not change flight handling or medal eligibility.

## Flight movement

Pitch, yaw and roll are angular rates around the aircraft's own axes in every handling mode. The simulation stores a normalized quaternion rather than integrating ground-relative heading and elevation. Pulling back at a quarter bank turns the nose sideways; pulling back while inverted rotates it toward the ground. Right yaw turns toward the pilot's right, and right roll lowers the pilot's right wing. Holding a control can carry the aircraft through a complete roll or loop without a pitch/bank clamp or a discontinuity at vertical flight.

Forward airspeed follows that same rotated nose direction on all three world axes. Gravity stays world-down, while simplified lift rotates with the wings; loss of lift adds a separate settling velocity. Coordinated bank turning remains a game assist. Hover thrust follows aircraft-up, so half thrust holds height only while upright. These remain approachable flight approximations, not a full aerodynamic simulator.

**Setup → Flying → Auto-level when you release flight controls** enables optional recovery only while all pitch, roll and yaw inputs are released. Any attitude input takes priority. Turn it off to stop automatic leveling after release. **LEVEL** starts a smooth recovery toward upright flight and yields immediately to a flight-control input. Ground steering and the simplified takeoff procedure remain separate from airborne body-axis rotation.

## Combat feedback

An accepted hit on your aircraft produces a red edge flash, a direction indicator, a brief camera reaction, and an explicit **AIRFRAME HIT**, **MISSILE HIT** or **FLAK HIT** notice with the remaining airframe percentage. Incoming direction follows the current view, including an inverted cockpit or a side-facing AC-130 gun station. The health display emphasizes recent damage and critical health. These cues remain available with sound muted and with radio captions disabled.

The simulation identifies the aircraft and life that received each hit. The interface combines the shared event with a retained `lastDamage` receipt, so a busy multiplayer event stream can still report the latest hit without playing it twice. Repeated snapshots, old lives, invulnerable hits and another pilot's damage do not trigger your own hit warning. Both AC-130 seats observe damage to their one shared aircraft. Camera reactions affect presentation only; they do not move the aircraft or alter collision, weapon aim or flight controls.

Nearby explosions add a brief warm flash and concussion; their sound and camera reaction weaken with distance. A nearby explosion alone does not claim that your aircraft was damaged. Explosions have a bright initial core, irregular flame, dark rising smoke and outward debris, while damaged aircraft leave smoke trails. When a local destruction ends the sortie, the flight view remains visible for **1.25 seconds** with controls disabled before the debrief, allowing the impact and burst to register. Multiplayer losses that leave the shared sortie running keep the existing spectator and respawn flow.

## Audio and accessibility

Audio is generated locally with Web Audio. Each of the 20 aircraft has its own engine sound. Throttle changes its pitch and load, and cockpit and gunner views muffle the exterior mix. **Setup → Sound & view → Engine preview** lets you listen to any aircraft from inside or outside. Combat sounds use cached, layered waveforms: sharp metallic bullet strikes, heavier concussion hits, and explosions with a crack, low body, rolling tail and debris. Midrange transients convey the impact without depending entirely on deep bass. Stereo direction and distance filtering place the sound, while brief engine/wind ducking makes an impact stand out. Compression, voice limits and short repeat guards bound busy firefights. Master, engine/wind and effects volume controls remain independent, and muting stops active effects.

The browser starts sound after a user gesture. **Setup → Sound & view → Test hit & explosion sounds** previews a bullet hit followed by an explosion at the current sound settings. All necessary warnings and orders have visual equivalents. Browser visibility changes pause a solo sortie and clear held inputs. Each mobile pad and FIRE independently owns its pointer, so a second thumb or unrelated release cannot steal a held control. Pause, blur, interrupted touches, resize, and orientation changes release held input. Mobile layouts account for safe-area insets in both portrait and landscape.

Reduced motion removes combat camera kicks, steadies the camera, removes the menu's aircraft bobbing, and reduces bright flashes and smoke emission. It retains directional warnings, hit labels and sound. Graphics settings cap rendering resolution and scene detail for mobile devices.

**Setup → Sound & view → Nuclear flash strength** controls the nuclear wash, afterimage and nearby flash lighting from 0–100, with a default of 70. Zero keeps the visible fireball, plume and gameplay warnings. Reduced motion further attenuates the flash and afterimage and steadies radiation interference. Geiger clicks follow the existing master/effects volume and mute settings, stop while presentation is suspended, and do not replay a backlog on resume. None of these presentation controls alters blast damage, mission deadlines or flight handling.

## Graphics and compatibility

WebGL is the default renderer. The locally bundled Three.js renderer provides the detailed aircraft, shaded terrain, cloud banks, water, runway and carrier geometry, effects, and three camera views. Static aircraft parts are combined by material; repeated scenery, clouds, projectiles, effects, and parachutes use instancing. Pixel density is capped to avoid rendering every physical display pixel on a high-density phone.

Long-lived nuclear clouds use age-based detail and share a fixed effect budget; fresh combat effects take priority over old smoke. Crisis presentation adds at most two warning volumes and six strategic-missile trails. Both renderers use the same plume and target descriptions, and the software path checks the drifting cloud's current position for terrain visibility. Low graphics reduces drawing work and resolution; it does not slow the fixed-step simulation or extend escape deadlines.

### Aircraft and cockpit models

The sixteen original airframe types have distinct modeled construction. The classic set includes the long tandem-cockpit Avro 504, compact Camel, elliptical-wing Spitfire, radial-engine Hellcat, narrow Bf 109, four-engine B-17, C-47 transport and glazed-nose He 111. The modern set separates the F-4, F-15, F-16, F-22, Sea Harrier, A-10, B-2 and MiG-21 by their fuselage sections, wing planforms, intake arrangements and tail geometry. Campaign aircraft names and the existing enemy aliases are unchanged.

The AC-130 adds a seventeenth airframe: a broad high wing, four independently animated turboprops, a tall tail, landing-gear sponsons, sensors and three port-side gun assemblies. Both renderers support the same aircraft-relative gun sights, three first-person station interiors and shared ammunition/reload displays. Nightwatch's compound has service roads and distinct depot, relay, vehicle and flak structures. Its scenery and station fittings are stylized rather than exact reproductions of operational systems.

Curved airfoil sections replace flat wing slabs. Smooth lofted skins, canopy frames, open biplane cockpits, radial engine detail, recessed jet ducts, nozzle petals, wheel hubs, undercarriage braces, stores and restrained panel/marking geometry make the models readable at close range. The F-22 uses rectangular exhausts, the Harrier has four side nozzles, and the A-10, Harrier and B-2 have no afterburner flame. Afterburning jets show their exhaust effect only at high thrust. Broad markings evoke an aircraft family rather than claiming an exact squadron, production block or museum restoration.

Paint, fabric, rubber, metal and glazing have separate surface responses. Rounded surfaces use smooth normals; deliberately angular surfaces retain their facets. A locally generated 256×128 sky/ground environment map gives WebGL paint and canopies soft reflections, with the appropriate day/night atmosphere. It is prefiltered once by Three.js, without a per-frame reflection camera or downloaded texture asset.

Five cockpit families replace the shared generic dashboard: open wood/leather WWI cockpits, framed analog WWII fighters, broad bomber/transport panels, early jet analog panels, and modern MFD/HUD panels. WebGL uses physical dashboard/coaming/frame geometry, raised bezels and moving needles. The compatibility renderer caches the same instrument layout. Airspeed, altitude, fuel, thrust and climb indications use the current flight state; small MFD textures update at most ten times per second. These remain simplified family interiors, not reproductions of every real cockpit system.

Static fittings are batched by material inside each moving assembly as well as across the airframe. Identical transformed vertices share an index; clones reuse geometry and materials while retaining independent propeller/gear/effect state. Detailed aircraft stay under 23,000 triangles and 30 model draw calls; opposing aircraft omit small details while retaining the same proportions. Wheel contact uses each model's undercarriage dimensions. Flight physics and aircraft-relative controls are unchanged by the model rebuild.

### Camera and rendering

Select **Camera** in flight to choose Chase, Cockpit or Cinematic and adjust outside distance. On desktop, hold the primary mouse button on the scene and drag to look. The new default reverses both previous axes: in cockpit view, dragging the scenery right looks left and dragging down looks up. **Setup → Camera → Invert horizontal look / Invert vertical look** reverses either axis independently. Older saved preferences adopt the new default; explicit choices persist. These switches never change aircraft pitch controls or gunner aiming. Scroll changes outside distance and **O** centers your view. Camera settings also include mouse sensitivity, field of view, retained look angle and Reduced motion. The hangar and pause menu both include a quick **Flight controls** guide.

Chase and cinematic views fit the rotated airframe to the viewport, including during steep climbs and dives. The gunsight follows the nose in those views. Dawn, dusk, daylight and night use shared lighting and cloud colors in both backends.

The simulation and input advance together at 60 fixed steps per second. Rendered aircraft, targets and effects interpolate between those steps; aircraft attitude uses quaternion interpolation through rolls, loops and vertical flight. Camera translation follows that rendered pose, with matching damping for the chase position and look direction. Cockpit position, forward and up directions follow the airframe directly, including when inverted; reduced motion does not lock the cockpit to the horizon. Both the detailed and compatibility renderers use the same body-frame camera helper. A physics pause discards pending simulation time. A long frame has a bounded catch-up budget, so returning from a stalled tab cannot trigger an unlimited batch of physics work. The multiplayer dogfight countdown uses elapsed real time on a separate clock and is not slowed by that budget.

World materials and the custom water shader use the same logarithmic depth encoding. The apron meets the runway without overlapping coplanar faces; runway number decals have an explicit depth bias. Water detail fades when its frequency becomes smaller than a pixel, and cloud lobes write depth instead of relying on an unsorted transparent instance batch. Unrelated preference changes no longer resize or clear the graphics buffer.

Terrain drawing now uses a shared, world-aligned mesh builder for WebGL and Canvas. Nearby canyon faces use the same 64-metre grid and diagonal as the collision surface, with small presentation depth offsets. More distant faces use coarser detail, and adjacent levels share boundary vertices instead of overlapping patches. Broad slope colors and rock strata establish scale; WebGL adds world-space ground grain that fades as it becomes smaller than a pixel. Nearby trees or rocks stay anchored in the world, and the aircraft shadow follows the ground or carrier deck instead of floating at a fixed altitude.

Routine terrain regeneration runs in a module worker. The current mesh remains visible while a replacement sector is prepared; requests coalesce to the latest sector, and WebGL receives transferable geometry buffers. Initial terrain, a large position jump, an unavailable worker or a failed worker uses the synchronous path. The worker reduces work during normal movement; it does not make terrain generation free or establish a device-independent performance guarantee.

Explosions share a deterministic visual recipe across both renderers: a crisp bright core, irregular fire lobes, dark wind-drifted smoke, outward embers and debris, and a fading shock ring. Aircraft impacts add short sparks; damaged aircraft emit bounded world-space smoke puffs that follow their traveled path. Recent bursts and impacts take precedence over old smoke within the effect budget. WebGL adds a fixed small pool of nearby blast lights. Effects derive from identity and age, with bounded layer pools and no extra simulated damage particles. Very near particles become more transparent so a camera inside a blast retains a view. Flash intensity responds to reduced-motion settings; the blast's visual radius does not change combat rules. Spectating switches the displayed airframe, cockpit and camera to the selected surviving pilot without moving or reviving the local aircraft.

If a browser cannot create a WebGL context, the app automatically uses `SoftwareFlightRenderer`. This is a perspective 3D renderer built on Canvas 2D, with the same flight simulation, terrain collisions, controls, missions, camera positions, and screen projection API. It projects the detailed player aircraft and a smaller terrain mesh on the CPU, and uses simpler distant aircraft, scenery, cloud shapes, and effects. Setup identifies when simplified 3D graphics are active. No network asset or installation is needed for either renderer.

The compatibility renderer uses explicit terrain, airfield, and aircraft drawing passes, polygon clipping, backface removal and view-distance culling. Its cached terrain tiles are disjoint and share boundary vertices across detail levels. A small coverage stroke on opaque ground faces prevents Canvas antialiasing from exposing the sky between adjoining triangles. The detailed player/menu aircraft uses a cropped, reusable depth/color buffer with bounded supersampling, smooth skin lighting, opaque depth tests and a depth-tested transparency pass. This prevents wings, fuselages, ducts and conformal markings from cutting through one another as they rotate. Terrain, distant actors and effects retain the lighter painter; mountains hide distant actors through sampled terrain line-of-sight checks, so world-to-actor occlusion remains approximate. Projected draw records are reused and complete visible faces are drawn. The compatibility renderer provides playable fallback graphics, not identical visual quality or a promise of the same frame rate as WebGL. Both renderers sample the simulation terrain; small visual depth offsets keep terrain below airfield paint, and the compatibility renderer draws the airfield after its terrain pass.

Skyward 0.10.1 sets independent drawing-buffer budgets for Automatic and Low in both renderers. Automatic uses actual foreground frame intervals to reduce resolution during slow flight and restores it gradually. High uses a sharper fixed buffer. The HUD, touch targets and world projection still use the CSS viewport. Sky and water rendering also avoid shading pixels that nearer opaque terrain already covers.

**Setup → Sound & view → Copy graphics report** includes the graphics backend, active graphics setting, CSS viewport, device pixel ratio, internal buffer size, recent average FPS, p95 frame time and average JavaScript frame work. Read-only diagnostics are also exposed as `SKYWARD.status`. Frame cadence and app work represent different measurements. Paused and hidden frames are left out of flight metrics.

## Multiplayer authority and continuity

In independent flight modes, each pilot predicts their own aircraft so steering never waits for a round trip. Player poses are sent at up to 15 Hz and sampled with 100 ms of interpolation and at most 150 ms of extrapolation. The validated Euler pose format remains on the wire; remote clients reconstruct quaternions for interpolation and bounded angular prediction, avoiding Euler branch changes at vertical flight. The host supplies the shared world at up to 10 Hz and resolves guest combat. RTT is visible in flight.

The accepted lobby roster fixes each pilot's aircraft and start for a sortie. The relay takes identity from the connection, replaces claimed aircraft metadata with that selection, and assigns identities to accepted weapon actions. Modern rooms bind pose, action and world messages to the sortie's `runId`; independent pilots also carry an authoritative `lifeId`, which increases on respawn. Monotonic sequences and life checks reject delayed shots or positions from an old aircraft or round. Host snapshots own participant health, stores, deaths, kills and respawn availability; a guest crash report is only an advisory request that the host validates against terrain. The guest cannot award itself a kill or bypass the respawn delay.

Losing the host's **aircraft** does not remove the host from the room. Its simulation continues objectives, enemy activity, combat, the round timer and snapshots while the pilot respawns or spectates. In mission squadron mode, a pilot with no remaining lives can watch connected survivors; the mission fails for aircraft exhaustion only when no connected pilot has a living aircraft or remaining life. An objective can still succeed or fail according to its own rules. Crew sorties share one aircraft: losing it fails the shared flight, while the room stays available to replay.

Shared-aircraft rooms keep world authority with the host, separately from the human pilot or AI pilot. Every guest—including a guest pilot—sends only their assigned controls. Guest pilots send bounded pitch, roll, yaw and throttle; other stations send sight and trigger intent or permitted discrete actions. The host publishes the sole aircraft pose and all combat outcomes. Station ownership is reserved in the lobby and validated against the authenticated connection. Inputs send at up to 15 Hz with prompt trigger edges; a short press/release between physics steps retains one pending action. Missing input stops held fire after 0.35 simulation seconds. A missing human pilot input lease activates AI holding behavior. Explicit pause/disconnect resets cancel pending actions. The old two-person Nightwatch protocol remains compatible.

Losing the host's **connection** pauses shared play during its reconnect grace period. Authenticated recovery preserves the current round, lives and score; failed recovery ends the room. A private reconnect token reserves a seat briefly, and a replacement connection closes the older one. There is no host migration, public matchmaking or fresh join during an active sortie. The host can return everyone to the same lobby to change the flight plan and accept new members. Opening an arena menu does not pause the shared round; an ordinary mission's live host can pause that mission, while a spectating host continues serving it.

The relay validates identity, membership, readiness, finite coordinate bounds, message size/rate, generations and host-only operations. This is **private casual multiplayer with a trusted host**, not competitive anti-cheat: the server relays bounded host-authored outcomes rather than rerunning combat independently. Solo progress is browser-local; active rooms are server-memory-only, have a 90-minute maximum lifetime and end when the process restarts. Use one server process for this version. Future scale requires shared room coordination.

## Code boundaries

- `public/campaign.mjs`: aircraft profiles, mission content, historical notes and source links.
- `public/arena.mjs`: room configuration defaults, map construction, per-player spawns and carrier compatibility warnings.
- `public/airframes.mjs`: precomputed game-model bounds used for carrier obstacle clearance without loading rendering code into physics.
- `public/sim.mjs`: flight, combat, participants/lives, mission objectives, elapsed round time and host snapshots.
- `public/terrain.mjs`: shared surface heights, runway/deck lookup, swept collision, radar line of sight and ground-clearance prediction.
- `public/terrain-visuals.mjs`, `public/terrain-stream.mjs`, `public/terrain-worker.mjs`: shared terrain mesh and colors, ground references/shadows, coalesced worker jobs and geometry transfer.
- `public/combat-visuals.mjs`: bounded, deterministic visual effect layers and damaged-aircraft smoke used by both renderers.
- `public/nuclear-aftermath.mjs`, `public/nuclear-feedback.mjs`, `public/nuclear-feedback.css`: shared plume/exposure sampling, latched directional flash and local radiation presentation.
- `public/crisis-missions.mjs`, `public/crisis-director.mjs`: eight crisis chapters, host-owned salvos and launches, moving missile targets, escape and partial outcomes.
- `public/crisis-visuals.mjs`, `public/crisis-ui.mjs`: bounded shared target/warning geometry, campaign briefings, urgent orders and debriefs.
- `public/combat-feedback.mjs`, `public/combat-camera.mjs`, `public/combat-feedback.css`: addressed-hit deduplication, directional HUD, distance-scaled blast feedback and presentation-only camera reactions.
- `public/multiplayer-ui.mjs`, `public/arena.css`: score formatting, spectator selection, equipment notes and multiplayer presentation.
- `public/gunship.mjs`: shared station definitions, bounded crew input and quaternion-based sight/muzzle frames.
- `public/crew-aircraft.mjs`: aircraft crew profiles, station roles, traverse limits and shared input/action validation.
- `public/crew-config.mjs`: shared canonical difficulty and pilot-style choices, descriptions and difficulty multipliers.
- `public/crew-missions.mjs`, `public/crew-director.mjs`: four staged sorties, occupied-seat duties, bounded reinforcements, moving ground contacts, physical extraction and full/partial/failed outcomes.
- `public/crew-simulation.mjs`, `public/crew-pilot.mjs`: assigned-seat authority, simultaneous crew duties, human-pilot priority and Safe/Balanced/Reckless AI steering.
- `public/crew-ui.mjs`, `public/crew-flight.css`: crew briefing choices, phase progress, pause-menu orders, debriefs and role-specific flight presentation.
- `public/gunner-controls.mjs`: independent gunner keyboard, mouse and two-thumb input.
- `public/gunship-views.mjs`, `public/gunship-scenery.mjs`: first-person station interiors and shared compound geometry.
- `public/orientation.mjs`: shared aircraft attitude, body axes and quaternion rotation/interpolation.
- `public/camera-pose.mjs`: aircraft-relative cockpit eye, forward and up directions.
- `public/presentation.mjs`: fixed simulation clock and render-only pose interpolation.
- `public/renderer.mjs`: Three.js scene, terrain, effects and cameras.
- `public/models.mjs`, `public/aircraft-classic.mjs`, `public/aircraft-modern.mjs`, `public/aircraft-gunship.mjs`: aircraft model selection, distinct airframe builders and animation.
- `public/model-parts.mjs`, `public/model-batching.mjs`, `public/aircraft-lighting.mjs`: reusable geometry, material/vertex batching and generated surface reflections.
- `public/cockpit-models.mjs`: shared cockpit layouts, physical dashboards, cached instrument art and live telemetry.
- `public/software.mjs`, `public/software-terrain.mjs`, `public/software-aircraft.mjs`: automatic Canvas 2D compatibility renderer, shared-edge terrain mesh and bounded depth-buffered aircraft rasterizer.
- `public/controls.mjs`: touch and keyboard input with pointer cancellation.
- `public/audio.mjs`, `public/combat-audio.mjs`: gesture-unlocked audio, cached layered combat sounds, stereo placement, ducking and bounded voice mixing.
- `public/settings.mjs`: bounded, fault-tolerant preferences and local progress.
- `public/app.mjs`, `index.html`, `style.css`: hangar, campaign, HUD, briefings, settings and integration.
- `public/network.mjs`, `server.mjs`: room transport, interpolation, relay and static hosting.

## Verification and limits

Focused Node tests cover simulation/objective behavior, control cancellation and simultaneous pointers, storage failure, real WebSocket room/protocol cases, render interpolation, and flight/input equivalence at different frame rates. Flight regressions check banked/inverted pitch and yaw, pilot-right roll, full loops and rolls, gravity and rotated hover thrust, smooth recovery, and vertical remote weapons. Graphics regressions cover both cockpit cameras, terrain boundaries and shared canyon diagonals, runway/deck geometry, effect lifetime/budgets, worker request coalescing, coverage and buffer resizing. Model and cockpit/raster tests cover finite geometry, independent animation, wheel contact, open intake cavities, live telemetry, intersecting surfaces, transparent occlusion, near clipping and bounded reusable buffers.

Arena tests exercise per-aircraft equipment, permitted carrier attempts, terrain-masked radar and missiles, ground collision, host death with continuing play, per-pilot mission lives, respawn generations, duplicate damage protection and final standings. Real WebSocket integration runs actual guest gunfire through the host simulation, confirms kill/death attribution and both pilots' respawns, preserves score during authenticated recovery, and rejects old-run or old-life messages. Timer regressions distinguish elapsed round time from capped physics stepping. Lobby coverage includes all flyable aircraft, all three supported round lengths, readiness changes, same-room replay and return to lobby.

Combat-feedback regressions cover addressed damage receipts, event-tail recovery, duplicate and old-life suppression, shared AC-130 identity, inverted and camera-relative bearings, distance attenuation, reduced motion, noncumulative camera kicks, bounded smoke/effect pools, and audio waveform/mixing limits. App-level checks exercise the actual damage HUD and the brief fatal-destruction interval before debrief. These checks do not establish loudness, speaker reproduction or sustained rendering performance on a particular device.

Browser checks in an environment without a WebGL context exercise the real interface and the software renderer, including phone-sized portrait/landscape layouts; they do not verify the WebGL image. Geometry, shader-compilation and Canvas tests also do not establish sustained GPU performance. Actual GPU output, extended hardware sessions, physical iPhone/Safari controls and performance, and multiplayer over independent internet connections still require device testing. The diagnostics report the active backend and measured session frame rate rather than promising a fixed frame rate.

Gunship regressions additionally cover station/body-frame alignment through inversion, initial target visibility, independent cadence/stores, swept shell hits, terrain occlusion, bounded subframe presses, interruption safety, shared snapshots and an entire eight-target mission flown with continuous pilot controls and physical shells. Real WebSocket tests cover crew capacity/roles, input validation, authority, replay/reconnect handling and shared damage.

Generalized crew tests cover AI-pilot solo launches for all four aircraft, unique station assignment, action permissions, invalid configuration, human-pilot requirements and guest-pilot recovery. A four-client B-17 integration runs the actual simulation with a host bombardier, guest pilot and two independent turrets, then verifies separate ammunition and one shared aircraft in every snapshot. Role-specific app tests exercise the same source used by the browser.

This release uses stylized procedural scenery, simplified cockpit systems and flight dynamics, a trusted flight lead, and browser-local campaign progress. It is designed to grow into richer terrain, more detailed handling, stronger mission scripting and more robust multiplayer without replacing the whole game.

## Third-party licenses

Three.js r160.1: MIT, `public/vendor/THREE-LICENSE.txt`.

ws 8.18.3: MIT, `vendor/ws/LICENSE`.
