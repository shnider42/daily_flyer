# SKYWARD module contract · v0.16.0

Shared source: `games/skyward/public`. ES modules (`.mjs`), no build step; Three.js r160.1 is vendored at `vendor/three.module.js`. Units are meters, seconds, radians and meters/second. All ranges and flight performance are game abstractions.

v0.16.0 adds eight crisis operations, host-owned strategic launches and Crown Array salvos, and persistent nuclear presentation in WebGL and Canvas. Nuclear lifetimes are 150/240/360 simulation seconds; exposure, warhead classes, trajectories and distances are fictional game rules, not physical yields, dosimetry or real safe distances. Rendering and accessibility preferences do not change mission clocks, weapon damage or the fixed simulation step.

v0.15.0 adds staged Crew Flight missions, occupied-seat primary duties, difficulty selection, configurable AI steering and physical recovery with full/partial/failed outcomes. The accepted briefing configuration, current-flight command state and host-owned mission progress have separate contracts below. Legacy Nightwatch retains its existing objective and protocol.

## Coordinates and content

Aircraft models use **+Z forward, +Y up, pilot-right −X and port/left +X**. Heading zero points +Z. Positive legacy heading turns toward +X; positive pitch raises the nose; positive legacy roll banks left. Legacy pose fields encode Euler YXZ rotation `(-pitch,heading,-roll)`. The normalized `orientation` quaternion is authoritative. Use `orientation.mjs` helpers (`orientationOf`, `basis`, `deriveEuler`, `integrateBodyRotation`, `slerp`) rather than reconstructing axes. Named positive flight inputs mean pitch up, yaw right and roll right around aircraft-local axes.

`campaign.mjs` exports `AIRCRAFT` (keyed object), `MISSIONS` (ordered 18-sortie campaign), `SPECIAL_MISSIONS`, `getMission(id)` and `getAircraft(id)`. `getMission` resolves special-operation IDs as well as campaign IDs/numbers. Mission shape: `{id,number?,title,year,era,location,aircraft,kind,biome,description,briefing:[strings],lesson,duration,weather:{wind,cloudBase,cloudTop,fog,timeOfDay},start:{x,y,z,heading,speed,airborne},runways:[{x,z,y,length,width,heading,label,carrier}],waypoints:[{x,y,z,radius,label}],enemies:[{id,type,aircraft,x,y,z,heading,speed,health}],targets:[{id,type,x,y,z,health,label}],goal:{...},historicalNote,sources:[urls]}`.

`gunship-nightwatch` is Nightwatch Basin: `kind:'gunship'`, `aircraft:'ac130'`, one pilot and one gunner, eight ground objectives, night weather. Its `orbit:{x,z,radius,altitude,direction}` supplies the basin marker. Special missions have no campaign number and do not alter campaign progress. The AC-130 also supports ordinary free-flight handling; its shared weapon stations belong to the crew operation.

`crew-missions.mjs` exports `CREW_MISSIONS`, `getCrewMission(id)` and `createCrewMission(aircraft,pilotMode='ai',options={})`. The four mission IDs are `crew-ac130`, `crew-b17`, `crew-c47` and `crew-f14`, each `kind:'crew'` with `crewAircraft`, `crewPilotMode`, `crewDifficulty`, `pilotStyle` and `goal:{type:'crew',task,duration,count,egress:25,...}`. The builder clones authored content, applies normalized crew choices and scales initial opposition, drop radii and the overall task deadline. It must receive the accepted room config at launch. `getCrewMission` returns `null` for unknown IDs. The app resolves these before campaign/operation lookup. They do not add campaign numbers or operation medals. The old `gunship-nightwatch` mission remains unchanged for legacy clients.

Each crew mission has `crewPlan:{exitDistance,zoneIds?,stages}` with five authored stages. A stage is `{id,label,description,duration,minDuration,flightMode,fraction?,route?,routeKind?,requireRoute?,orbit?,zoneId?,enemyWave?,groundWave?}`. Flight modes are `route`, `orbit`, `intercept` and `egress`; route points use `{x,y,z}`. `duration:'8–12 min'` is a planning estimate, not an automatic success timer. Phase deadlines, minimum durations, task thresholds, route progress and physical return determine the actual duration. The AC-130 adds a moving supply column and interceptor, the B-17 adds successive raiders and an eastern rail diversion, the C-47 visits Blue and Amber by a dogleg route, and the F-14 handles successive raids and a fleet-cover phase.

Aircraft shape: {id,name,shortName,era,model,color,accent,maxSpeed,cruise,stallSpeed,acceleration,turnRate,climbRate,rollRate,health,gun,missiles,bombs,radar,stealth,vtol,role,summary}. Numeric speeds are simulation m/s. All twenty flyable profiles keep their own equipment and performance in independent multiplayer. The AC-130's three gun stations require crew mode.

The `b767` profile has `passenger:true` and a bounded `passengerCapacity`; every weapon store remains empty. Its game airframe envelope, cockpit eye and chase framing account for its large mesh. Passenger-only excess-power handling makes steep climbs spend airspeed while retaining body-axis flight.

## Independent operations and local flight records

`operations.mjs` exports `OPERATIONS` and `getOperation(id)`, returning `null` for an unknown ID. These are twenty-three standalone mission objects, passed directly to the simulation. They have no historical campaign `number`. The nine original challenges/passenger services remain solo; the six theater/boss IDs and eight crisis IDs are also accepted mission-squadron room IDs. Each carries `operation:{id,category,medals:{gold:{time,health},silver:{time,health}}}`, fixed `weatherPreset:'authored'`, and `goal:{type:'operation',task:'route'|'courier'|'air'|'ground'|'passenger'|'theater'|'boss'|'crisis',...}`. Medal time is total simulation seconds and health is percent. Changing authored rules changes the record condition key.

For the original operations, `sim.operationState` holds task/return/delivery/complete stage, delivery leg/unload timer, completed-task time, landing counts, and the one-time reinforcement flag. `navigationTarget.runwayIndex` identifies the actual destination for renderer approach cues. Recovery requires a new safe landing after the task, on the correct runway, at idle thrust and a braked stop. Courier stops reset their unloading dwell when movement resumes. `requireHover` verifies the actual landing's hover flag. Crisis operations use their dedicated director and airborne exit gates below. Operation state travels in snapshots; existing campaign goal rules remain separate.

Passenger operations use `goal:{type:'operation',task:'passenger',departureRunway,destinationRunway,holdSeconds:4,stopSpeed:3}`, `passengers`, and `passengerRoute:{flightNumber,cruiseAltitude,fix,arrivalDistance}`. They require a real departure from the source runway before destination recovery and disembarkation. The route fix is advisory; no mandatory racing ring is drawn. `sim.passengerState` exposes aboard/capacity/delivered/departed/fixPassed. Stages distinguish departure, cruise, arrival and completion. The existing NAV line shows the manifest; no new flight overlay is added. Passenger results preserve `{total,delivered,flightNumber,departure,arrival}` in optional `report.passenger`, including a save/reload cycle without replacing older logbook records.

`sim.sortieStats` exposes `{airTime,distance,damageTaken,landings,lastLanding,airKills,groundKills,gatesReached}`. Time is seconds, distance is metres; airborne path distance excludes taxiing. `lastLanding` contains `{runwayIndex,safe,speed,sinkRate,quality,hover,time}`. Damage is accumulated from accepted receipts and terrain impacts; repair is not negative damage. Presentation inherits these read-only fields. Configured guest aircraft do not inherit the host's flight totals.

`sim.groundService` is `{active,progress,duration:8,runwayIndex,completed}` and is available in solo freeflight or at the captured Breakwater airfield. Safe stationary runway contact, brake, idle thrust, and no active weapon/blast hazard are required. Completion restores the selected role loadout, components and defensive stores, with no ability to change its payload type or role. Movement or firing clears the service timer. Its status appears through the existing objective/hint path.

`logbook.mjs` exports `loadLogbook`, `saveLogbook`, `buildSortieReport`, `recordSortie`, `operationRecord`, and normalization/scoring helpers. The new `dfe.skyward.flights.v1` key is independent of the existing campaign key. The app generates a run ID once at launch and reuses it when recording; repeat debrief/exit events cannot double-count it. Recent history is bounded to 24 flights, records to 96, and seen IDs to 128. Records require successful operations, unchanged handling and no resumed checkpoint; condition identity includes aircraft, role loadout, assist, auto-level, payload, weather and medal rules. Older records normalize to the standard loadout. Empty/blocked/malformed storage recovers to a safe in-memory record. No network API receives local flight-log data.

`operations-ui.mjs` supplies escaped board, briefing, route-map, debrief and logbook markup. `operations.css` styles only planning/results screens and home menu integration. Flight HUD layout continues to belong to `mobile-flight.css`.

Runways may set `airport:true` or `airfieldType:'airport'` for passenger-airport scenery and bounded apron terrain shaping. Solo passenger free-flight land runways are enlarged before selecting the spawn; carrier geometry retains its existing dimensions.

`airfield-scenery.mjs` supplies shared local-coordinate scenery, roof triangles, wind-driven windsocks and terrain/deck arrival cues. Fixed geometry and lamp budgets bound each field. WebGL batches static surfaces by material and instances emissive lamps; software uses the same placements and draws lamps above runway paint. These decorations do not add hidden collision obstacles.

### Crisis campaign

`crisis-missions.mjs` exports `CRISIS_OPERATIONS` and `getCrisisOperation(id)`. The eight ordered A Quiet Horizon chapters use `goal.task:'crisis'`, `operation.category:'Crisis campaign'`, `operation.previousId/nextId` and `crisis:{chapter,campaign,scenario,...}`. All chapters remain selectable for practice through Operations and Mission squadron; the solo success action follows `nextId`. They do not renumber the historical campaign. The sequence includes conventional defense/reconnaissance, the Crown Array, uncertain cargo, preventable launches, a forced escape, relief beside an existing plume and a multiple-launch finale.

`crisis-director.mjs` exports `initializeCrisis(sim)`, `advanceCrisis(sim,dt)` and `updateCrisisObjective(sim)`. The host advances mission decisions at 10 Hz. `sim.crisisState` carries phase, elapsed time, launch records, hazards, mission events, outcome and per-pilot extraction progress through snapshots/checkpoints. Bounded state permits four launches, two simultaneous salvos, twelve recent events and ten controlled aircraft. Guests display accepted host state; rendering never advances salvos, missiles or deadlines. Completion requires an eligible living pilot to dwell at the authored exit, including any required pressure-wave passage; crisis recovery does not require landing. Authored secondary losses can produce partial recovery.

Static objectives use `crisisTarget:true` and `crisisRole:'array-gun'|'array-power'|'array-radar'|'silo'|'command'`. Gun/power dependencies cancel dependent salvos; radar loss weakens the remaining battery. `crisisState.hazards` entries carry `{id,sourceId,x,y,z,radius,phase:'charging'|'burst',remaining,warningSeconds,age}` and retain an authoritative, fixed warning volume while charging. Strategic missiles are normal damageable `sim.targets` with `crisisMissile:true`, `airborne:true`, `type:'strategic-missile'`, actual world position/velocity and `flightPhase:'boost'|'cruise'|'terminal'`. They can be stopped before launch or hit by ordinary weapons in flight; authored impacts use conventional damage or the shared nuclear detonation path.

`crisis-ui.mjs` supplies briefing, urgent flight-order/countdown and debrief helpers. Urgent orders remain outside the collapsible phone NAV tray. Mission text distinguishes escape instructions from interception opportunities; deadlines derive from simulation state, never display animation.

## Arena and launch construction

`arena.mjs` exports:

| Export | Contract |
| --- | --- |
| `ARENA_MAPS` | `canyon` / Razorback Canyons and `islands` / Open Ocean Islands |
| `ROUND_DURATIONS` | `[180,300,600,1200]` seconds |
| `ARENA_RESPAWN_DELAY`, `MISSION_RESPAWN_DELAY` | Four and five simulation seconds respectively |
| `normalizeArenaConfig(config)` | Bounded local defaults for `{mode,mapId,durationSeconds,lives}` |
| `createArenaMission(config,aircraft='f16')` | Creates an arena or co-op mission from its mode and map. Both maps include a runway and carrier |
| `prepareMissionStarts(mission,players)` | Returns a cloned mission with carrier infrastructure where selected starts require it |
| `ensureCarrier(mission)` | Convenience wrapper adding carrier infrastructure |
| `spawnForPlayer(mission,aircraft,index=0,startMode='airborne',lifeId=1)` | Deterministic initial/respawn position and startup state for the selected aircraft |
| `carrierCompatibility(aircraft,runway={width:40,length:310})` | Warning metadata, including `{level,label,warning,supported,allowed:true,assisted,takeoffSpeed,deckLength,halfSpan,laneClearance,wingClearance,oversized}`; never an aircraft-selection gate |
| `aircraftChoice(id)` | A known flyable aircraft ID, with the arena fallback for an unknown value |

Room modes are `squadron`, `crew`, `freeflight`, `dogfight`, `team-dogfight` and `coop`. Team dogfight and co-op require exactly four connected, ready pilots. Generalized crew rooms add accepted `config:{crewAircraft,pilotMode:'human'|'ai',crewDifficulty:'rookie'|'standard'|'veteran',pilotStyle:'safe'|'balanced'|'reckless'}` and support one to four humans subject to aircraft/station capacity. Human mode requires a connected pilot seat; AI mode excludes that seat from human selection. The legacy crew room without `crewAircraft` still requires two people and retains its previous config shape. Other modes support two to four. `mapId` is `canyon` or `islands`. Both dogfight modes use durations of 180, 300, 600 or 1200 seconds, while co-op and mission squadron allow 1, 3 or 5 lives. A team dogfight assigns two pilots each to `blue` and `red`, allows the host to pick a wingmate in the lobby, and publishes the winning side at round end. Co-op maps use `coop-canyon` and `coop-islands` and share PvE objectives across the group.

Each independent roster entry carries `aircraft`, supported `loadout:'balanced'|'intercept'|'strike'|'recon'` and `startMode:'airborne'|'high'|'runway'|'carrier'`, and `payload:'conventional'|'atomic'|'hydrogen'|'tsar'`. The accepted choices apply to ordinary missions as well as arena modes and remain fixed until another sortie. High starts are 6,500 game metres AGL at the normal airborne horizontal spawn. Multiplayer runway starts are hot; solo free-flight setup can request a cold runway start. `lifeId` changes deterministic respawn placement and separates a replacement from its predecessor. All twenty aircraft can attempt a carrier departure under the modeled assistance and risk.

## Theater, boss and aircraft system extensions

`theater-operations.mjs` and `boss-operations.mjs` supply the six new authored missions through `OPERATIONS`. `regionId` selects one of `coastal`, `alpine`, `industrial`, `desert`, `arctic`; `theater-regions.mjs` defines the shared landforms and palettes. Near terrain uses the same 64-metre grid and triangle diagonal for drawing, collision and terrain masking. Regions are available in solo free flight and are carried by their authored squadron missions; arena map IDs retain their existing meanings.

`battlefield.mjs` owns `initializeBattlefield`, `advanceBattlefield` and `updateTheaterObjective`. Host-only ground decisions run at 10 Hz with bounded forces. Moving units stay in `sim.targets`, identified by `battlefield`, `faction`, `role`, route and order fields. Special moving aircraft use `theaterControlled:true` so the ordinary fighter loop does not also move them. `sim.battlefield` contains phase, objective availability, jamming, events, capture/outcome and per-pilot recovery dwell. Radar dependencies set `hazardDisabled`; independent launchers retain their seeker profile. NPC damage never credits a player. Recovery uses host-derived safe landing receipts and live runway availability.

`bosses.mjs` owns `initializeBosses`, `advanceBosses`, `damageBossComponent` and `updateBossObjective`. `sim.bosses` holds a bounded platform array with position, full attitude, phase, finite escort reserve and components. Every component also has a `sim.targets` entry with `bossId`, `componentId`, `hitRadius` and the same world position. Local X is minus the canonical right vector. Components cannot be damaged after withdrawal/destruction. `sim.bossState` publishes defended-object health, interference, descent/evacuation state, outcome and recovery. Physical component hits change behavior; destroying controls during Undertow requests a channel diversion, but a full diversion outcome requires the wreck to reach water.

`aircraft-systems.mjs` supplies `availableLoadouts`, `normalizeLoadout`, `loadoutStores`, `createAircraftSystems`, `aircraftPerformance`, `damageAircraftSystems`, `advanceAircraftSystems`, `operateLandingGear`, `repairAircraftSystems`, `countermeasureChoice`, `deployCountermeasure`, `tryDecoyMissile` and UI status helpers. `player.systems.components` stores bounded engine/controls/radar/gear condition. Aircraft performance consumes those values in actual thrust, hover, handling and lock behavior. `player.controlInput` is bounded animation metadata, not additional authority over other pilots.

A projectile's seeker is `heat` or `radar`. Flare, chaff and ECM timers/inventory are host-owned. Decoying sets `seekerLost`/`decoyedBy`; it never deletes the projectile or provides general invulnerability. Smart defense uses the same pure `countermeasureChoice` policy as button readiness. Relay poses cannot supply systems or defensive stores; accepted room loadouts remain fixed through the sortie and respawns.

`getSnapshot()` publishes battlefield, boss, participant and systems state. `world-snapshot.mjs` reserves a 60 KiB / 5,600-node world budget inside the relay's 64 KiB / 6,000-node message limits. It removes cosmetic effects, then bullet samples, then distant non-nuclear projectile samples only if necessary. Actual host entities and all participant, target and mission outcomes remain intact. Active nuclear presentation survives the initial visual cap. Target visibility is tested against the useful sensor envelope before expensive terrain rays.

`sim.canRestoreCheckpoint` and `sim.restoreCheckpoint()` expose solo checkpoint recovery. Phase requests save full local state using `getSnapshot({complete:true})`, aircraft stores/condition, random and entity counters, timers and active blast bookkeeping. Restore mutates the same simulation object, restores effect references and once-per-life blast receipts, and sets `checkpointRestored:true`. It is unavailable in multiplayer/shared crew flights. `buildSortieReport` enforces checkpoint ineligibility independently of the UI flag.

`theater-visuals.mjs` shares bounded landmark, ground-unit and boss descriptors between WebGL and Canvas. Rendering never advances mission rules. Static decorative landmark occlusion may be cached with bounded queries; aircraft, moving units and bosses retain current terrain masking. `systems-ui.mjs` presents component health, role choices and battlefield/boss summaries; phone layouts keep a quick defense action available beside the flight controls.

## Simulation

`sim.mjs` exports `FlightSimulation`, `advancePlayer(player,input,dt,aircraft,mission,settings)` and re-exports `terrainHeight`, `surfaceHeight`, `runwayAt`, `runwayCoordinates`, `segmentTerrainTime`, `lineOfSight`, `terrainClearance` and `carrierObstacleTime` from the shared terrain module. `new FlightSimulation(mission,settings)` accepts an object or ID. `.player` carries quaternion `orientation`, position, Euler pose, speed, throttle, health, fuel, gear/flaps/brake, engine/startup state, aircraft ID, vertical speed, stall state and stores. Multiplayer adds `lifeId`, `alive`, `targetId` and `radarOn`. `.step(dt,{roll,pitch,yaw,throttle,fire})` advances flight. `.action(name)` supports startup, gear, flaps, brake, level, target, missile, payload, fire, countermeasure, flare, chaff, ecm, radar, hover, abort and respawn.

World properties: `.enemies`, `.targets`, `.projectiles`, `.effects`, `.paratroopers`, `.waypointIndex`, `.status` (`flying`/`success`/`failed`), `.objective`, `.hint`, `.progress`, `.time`, `.score`, `.events`, `.targetId`, `.lockProgress`, `.radarOn`, `.threat` and `.threatWarning`. `.getSnapshot()` serializes the host world. Legacy unconfigured squadron `.applySnapshot(snapshot)` preserves the guest's own plane and applies shared damage/stores. Configured multiplayer uses the participant contract below.

`.bailoutStatus` reports `critical`, `disabled`, `descending`, `landed` or `lost` when applicable. `.action('bailout')` requests a parachute from an eligible airframe. Configured guests send a `bailout` action for the current `lifeId`. The host starts the descent, records the aircraft loss once, publishes the pilot's parachute through `.paratroopers`, and resolves recovery before a replacement can be requested.

### Handling and nuclear payloads

Aircraft profiles expose dimensionless `handlingSize`, `pitchRate`, `rollRate`, `attitudeResponse` and `recoveryScale`. Pilot angular rates ease toward input using time-based response, then integrate around the aircraft's body axes. Heavy airframes turn and recover more slowly; no bank or pitch clamp is added. Transient angular rates live outside serialized poses and reset for new aircraft/ground handling.

`payloads.mjs` exports `NUCLEAR_PAYLOADS`, `getNuclearPayload`, `normalizePayload`, `nuclearDamageAtDistance` and `expandingBlastTime`. Player-selected nuclear payloads are B-2 only; authored environmental detonations do not depend on the player's aircraft. Their profile values are fictional game balance. Selection travels as `mission.payload`, roster/participant `payload`, and `player.payload`. The relay accepts only supported loadouts and freezes them during flight, overriding pose/action payload claims with accepted roster data. Last Light requires a nuclear payload and falls back to Atomic.

A nuclear release checks actual terrain AGL and stores before creating a `type:'bomb'` projectile with `payload`, owner/life identity and the eligible life IDs captured at release. Its terrain collision creates a `type:'nuclear'` effect with shared profile radius, age/life and the same identity data. Only the host resolves the expanding wave using swept aircraft positions and a once-per-life hit set. Self-blast remains dangerous in peaceful modes, while peer damage follows existing dogfight-only rules. New lives never inherit earlier pressure-wave damage; remaining smoke and exposure presentation still exist in the world. Guests receive projectiles/effects and authoritative damage through normal snapshots.

`sim.detonateNuclearAt({x,y,z,payload,burst,owner,age})` is the host-only authored detonation entry point. Its effect records `environmental:true`, `groundY` and `burst:'surface'|'airburst'`, with eligible lives captured at detonation. An environmental enemy blast can affect squadron pilots without enabling player friendly fire. Seeding a plume with an age beyond the pressure-wave interval creates lingering aftermath without a new flash or damage wave. Atomic, Hydrogen and Tsar `effectLife` values are 150, 240 and 360 seconds; longer visuals preserve existing release floors, blast radii, wave speeds and damage balance.

`sim.nuclearThreat` returns the most relevant hazard as `{phase:'falling'|'blast',payload,distance,radius,remaining,escaped,waveRadius?}` or null. The HUD uses this for always-visible escape warnings. `nuclearRelease` records Last Light's release, detonation and original pilot life in snapshots. Release does not immediately finish the mission; the aircraft remains controllable during the escape. Abort cannot undo an already released bomb.

The shared effect sampler derives fireball, wave, ground dust, stem and canopy layers under the existing fixed budgets. Both renderers use `age × waveSpeed` for the pressure front. Combat feedback owns nuclear sound timing: `processEvents` must not directly play the `nuclear` event, because the delayed wave cue supplies the boom and reduced-motion-aware camera response.

`nuclear-aftermath.mjs` exports pure `nuclearCloudState(effect,weather)`, `sampleNuclearExposure(effects,position,weather)` and `sampleNuclearFlash(effects,eye,forward,options)`. Cloud state derives current wind drift, lift, cap growth, fade and burst residue. Exposure returns bounded `{intensity,radiation,hazard,level,nearest,sources,doseRate,clicksPerSecond}`; its nearest field identifies the dominant source, age/remaining time and moving cloud center. Sampling considers up to 32 active nuclear sources, newest first. Exposure falls with distance and time and varies with altitude, wind and burst type; airbursts have much less ground residue. `sim.radiationThreat` exposes this sampler for warning and ground-service readiness. It does not implement cumulative radiation damage, and its dose/click metadata are fictional scales.

Flash sampling returns `{intensity,afterimage,exposure,sourceId,distance,facing,remaining,flashDuration,afterimageDuration,age,payload}` from camera direction and distance. `exposure` is the pre-envelope strength only while the initial luminous pulse is active. `NuclearFeedback` latches fresh exposure once per effect ID and aircraft life, then decays it with simulation time: looking away does not erase an afterimage, and looking back at an old cloud cannot create one. Life changes, rewind/restart and suspended presentation consume stale sources without replay. The app disables the older generic nuclear wash when this controller supplies the flash.

`settings.nuclearFlashIntensity` is a local 0–100 preference, default 70. It scales the screen wash, afterimage and WebGL flash lighting; zero retains the fireball, smoke, warnings and Geiger cue. Reduced motion further attenuates brightness and steadies interference. Overlay layers have no pointer targets and sit beneath instruments and flight controls. Preferences never change physical damage or mission timing.

### Independent multiplayer state

Before the first pose or world update, call:

```js
sim.worldAuthority = team.isHost;
sim.configureMultiplayer({
  mode, config, players, playerId: team.id, hostId, runId
});
```

Use a fresh simulation for each `onStart`. Crew mode retains its shared-aircraft path and does not create an independent participant map. For other modes, accepted roster choices initialize `.participants` as a `Map` keyed by server-assigned player ID. A public participant snapshot contains at least:

```js
{
  id, name, aircraft, payload, startMode,
  lifeId, alive, health,
  livesRemaining,             // null for unlimited, otherwise remaining aircraft
  kills, deaths, damageId,    // damageId is monotonic, including across respawn
  lastDamage,               // latest life-scoped feedback receipt, or null
  respawnAt,                 // simulation time, or null while alive
  spawn, pose, connected,
  stores: { ammo, missiles, bombs, troopers, dropsRemaining }
}
```

`lifeId` starts at 1 and increases on each accepted respawn. `.localParticipant`, `.canRespawn` and `.scoreboard` expose local availability and standings. `.updateRoster(players)` updates connection/name state without granting new aircraft. `.setRemotePlayers(poses)` updates accepted remote poses; the host checks movement bounds and terrain/deck crashes and retains authoritative health and stores. Do not replace `.remotePlayers` directly when using configured multiplayer.

The host resolves guest intents through `.applyRemoteAction(action,pose,metadata)`, where metadata includes `{runId,lifeId,actionId,seq,playerId}` from the relay. Weapon actions use the accepted aircraft's equipment and host cooldowns. Radar acquisition accumulates on the host from the pilot's target, attitude, range, radar state and terrain visibility. An action cannot supply damage, stores or kill credit. `crash` is advisory and must pass the host's collision check. `respawn` calls `.requestRespawn(playerId)`, which succeeds only for a dead participant with a remaining life and an elapsed cooldown. Replaying an action identity or damage against an already-dead life cannot add another kill/death.

Each aircraft loss consumes a mission life, including the initial aircraft. Arena lives are unlimited. Free flight suppresses player-versus-player damage; dogfight credits a weapon kill to the other participating attacker. Terrain losses count as deaths without a weapon kill. A dead host continues ticking the authoritative world while respawning or spectating. Ordinary missions retain their objective rules and end for aircraft exhaustion only when every connected participant is dead with no remaining lives. Crew aircraft death can still end its shared operation.

Ordinary squadron AIR kills/deaths/K/D credits a hostile AI aircraft kill exactly once to the participant responsible for its final damage; ground-target destruction adds shared mission points without increasing participant air kills.

Configured snapshots have `version:2`, `runId`, `participants:[]` and `round:{duration,elapsed,remaining,ended}`, alongside existing world fields. Guests preserve prediction for the current living local aircraft, apply authoritative damage/stores, and replace it with the host's spawn/pose when `lifeId` increases. New-life application resets weapon/recovery state; the app clears held input and presentation interpolation. Host snapshots must reach the relay before guest poses for a new generation are accepted. Publish immediately after a respawn.

### Damage feedback receipts

Accepted aircraft damage emits an event with `{id,kind:'damage',text,targetId,targetLifeId,damageId,damage,health,maxHealth,weapon,source,position,at}`. `damage` is the health actually removed, including clamped overkill; `source` and `position` are copied `{x,y,z}` points, with `source:null` when unknown. `at` is simulation time. Gun sources use the shooter position, incoming bullet/missile sources use their pre-impact position, and flak/bombs use their blast position. Rejected PvP, invulnerability, cosmetic prediction and zero damage do not emit a receipt. Solo flak retains its existing one-health floor.

`participant.lastDamage` and `player.lastDamage` retain the same event plus `eventId:id`, allowing the UI to recover a hit after it leaves the snapshot's short event tail. This metadata never reapplies damage. Respawn clears the receipt, and local snapshot reconciliation copies it onto the predicted player. For both AC-130 seats, address feedback to `sim.player.id` and `sim.player.lifeId`: the gunner's crew snapshot copies the pilot's shared aircraft identity, which differs from the gunner's transport identity. The old untargeted solo `hit` cue is not emitted alongside the addressed event.

### Round clock

The browser host calls `.advanceRoundTime(elapsedSeconds)` once per display frame with actual elapsed time while a connected dogfight is running. This clock is separate from `.step()` and its bounded fixed-step catch-up budget. Once wall-clock mode is enabled, physics steps do not advance the round again. Direct simulation callers that do not enable it retain simulation-time timing. `advanceRoundTime` returns false for guests, untimed modes or finished rounds.

At expiry, elapsed time clamps to the selected duration, remaining reaches zero, `ended` becomes true and the simulation publishes final standings with `status:'success'`. Arena menus, score viewing and spectating do not pause the round. A browser stall can delay publication, but accumulated elapsed time is reconciled when the connected host runs again. A network connection hold is distinct from an arena menu pause; no server timer or host migration is implied.

## Shared terrain and clearance

`terrain.mjs` is the shared authority for flight, weapons, radar and rendering. It exports `TERRAIN_CELL_SIZE` (64 metres), `terrainGridHeight(x,z,mission)`, `terrainHeight(x,z,mission)`, `surfaceHeight(x,z,mission)`, `runwayCoordinates(x,z,runway)`, `runwayAt(x,z,mission,margin=0)`, `segmentTerrainTime(from,to,mission,clearance=3,includeDecks=false)`, `lineOfSight(a,b,mission,clearance=2)` and `terrainClearance(player,mission,lookAheadSeconds=2.5)`.

`terrainGridHeight` gives height at a procedural node; arbitrary canyon positions must use `terrainHeight`, which interpolates the fixed 64-metre triangles. Both near rendering meshes use the same diagonal. Negative terrain height denotes open water. `surfaceHeight` includes sea level and runway/carrier decks. Swept segment queries return the first hit fraction or `null`; water is included, and `includeDecks:true` also includes deck surfaces. Canyon queries split the segment at cell boundaries and diagonals; other biomes use bounded samples.

Radar and gun visibility require terrain line of sight. A missile loses its seeker when terrain masks the target and then follows its existing momentum. Swept terrain collision is ordered against swept target/proximity collision, so a hit behind an earlier mountain intersection cannot damage the target. Projectiles aimed at an old `targetLifeId` cannot retarget the replacement aircraft.

`terrainClearance` returns `{agl,minClearance,timeToImpact,pullUp}` from the actual velocity and a forward surface query. The HUD displays AGL rather than sea-level altitude, including deck clearance, with a clearance bar and terrain-ahead/pull-up warnings. It also distinguishes radar acquisition, completed lock and incoming missile alerts. These warnings are game aids; they do not override control input.

### Carrier obstacle geometry

`terrain.mjs` also exports `carrierLaunchLane(runway)`, `carrierIslandParts(runway)` and `carrierObstacleTime(from,to,aircraft,mission)`. The launch lane is a runway-local lateral offset, defaulting to `-0.12 * runway.width`. Island parts are deck-local records `{id,x,y,z,width,height,length,material}` shared by flight collision, WebGL and Canvas. The island, bridge, glazing, mast and radar therefore have the same placement and dimensions in the rendered scene and collision inputs.

New carrier infrastructure uses a 310-by-40-metre deck with `launchLaneX:-4.8`; existing mission carriers retain their authored dimensions. `carrierCompatibility` uses the supplied runway's lane-to-island distance and modeled half-span to report `wingClearance` and `oversized`. Pass the actual mission runway when one already exists; otherwise the default describes the newly added carrier. An overlap warning describes a physical obstacle and does not alter selection permissions or acceleration.

`airframes.mjs` exports `AIRFRAME_BOUNDS` and `modeledAirframeBounds(aircraft)`. These `{min,max}` records describe the generated game models in their aircraft-local frame, not operational aircraft measurements. `carrierObstacleTime` transforms that envelope through the aircraft attitude into the runway frame, expands the shared solid boxes by the envelope, and returns the earliest swept hit fraction or `null`. It is a conservative envelope collision, not a per-triangle airframe simulation. A stationary spawn does not fail merely because the chosen plane is large; an actual intersection on a roll, taxi or flight path causes the collision. The normal performance profile remains unchanged, with Hellcat launch assistance and Harrier hover handled by their existing flight rules.

## Shared aircraft crew

`crew-aircraft.mjs` exports `CREW_AIRCRAFT`, `CREW_STATIONS`, `getCrewAircraft(id)` (`getCrewProfile` alias), `getCrewSeat(aircraft,seat)`, `getCrewStation(id)`, `getCrewStations(aircraft)`, `crewMissionId(aircraft)`, `crewAircraftFromMission(id)`, `validateCrewInput(input,aircraft,ownedSeat)` and `validateCrewAction(action,aircraft,ownedSeat)`. Unknown aircraft/stations return `null`; invalid controls/actions return `null`. The validators strip unrelated fields and reject values outside a station's permitted shape and bounds. Roles describe fictional game duties, not a complete historical crew manifest.

| Aircraft | Station IDs | Human capacity / AI-pilot human capacity |
| --- | --- | --- |
| `ac130` | `pilot`, `25mm`, `40mm`, `105mm`, `ac130-observer` | 4 / 4 |
| `b17` | `pilot`, `b17-top`, `b17-tail`, `b17-bombardier`, `b17-observer` | 4 / 4 |
| `c47` | `pilot`, `c47-navigator`, `c47-loadmaster` | 3 / 2 |
| `f14` | `pilot`, `f14-rio` | 2 / 1 |

The profile shape is `{id,aircraft,name,description,missionId,maxPlayers,seats}`. Every seat has an `id`, gameplay `role`, label, description and allowed `actions`. Nonpilot station definitions add `kind`, aim limits, aircraft-local mount, base azimuth/elevation, normal/zoom FOV and weapon/duty metadata. The top and tail B-17 turrets have different origins and firing arcs. AC-130 stations remain port-facing. Empty stations receive no automatic gunner or specialist actions.

`sim.configureCrew({players,playerId,hostId,pilotMode})` builds the accepted crew. Roster members are `{id,name,seat,role,connected}` and station IDs are unique. `.worldAuthority` follows `playerId === hostId`, independently of the local seat; `.localCrewId` retains that browser's identity while `.player.id` is the world host's shared-aircraft identity. Local solo setup uses one member with ID `local` and `pilotMode:'ai'`. `configureMultiplayer` routes a `kind:'crew'` mission through the same crew setup. Only the authority advances the shared aircraft, weapons, AI and objective; replicas apply snapshots without predicting an additional plane.

Generalized `.crew` extends the compatible station state with `{profile,pilotMode,pilotId,members,seats,mark,markedTargets,marks,difficulty,pilotStyle,ai,pilotStatus,sortie,taskComplete,releaseReady,bombAim,lockProgress,targetId}`. `difficulty` is the runtime name for accepted `crewDifficulty`; `pilotStyle` may change for the current flight. `stations[stationId]` holds independent `{ammo,cooldown,shots}`. `seats[seatId]` records that occupant's bounded input and `memberId`. `mark` is a temporary shared world point/contact with `{x,y,z,targetId,label,by,seat,at,expiresAt}`; `marks` counts distinct contacts. The latest gunner compatibility fields do not grant a different occupant control over that station.

`sim.applyCrewInput(input,playerId,{reset:false})` validates the member's owned seat. Pilot shape is `{seat:'pilot',roll,pitch,yaw,throttle,fire}` with axes in `[-1,1]` and throttle in `[0,1]`. Other seats use `{seat,yaw,pitch,fire}` with their own traverse bounds. Independent per-member leases expire after 0.35 simulation seconds; each station keeps a bounded pending trigger press so a brief click between ticks survives. Guns support held fire. Bomb, drop, missile and observation duties act on a fresh press, not repeated held input. `sim.clearCrewInputs(playerId=null)` cancels held and pending intent. `sim.updateRoster(players)` updates connectivity and clears disconnected members.

`sim.applyCrewAction(action,playerId)` accepts only the assigned role's commands. `target` selects a valid contact; `mark` projects the current sight onto a visible contact or terrain and shares it with the crew. The host performs damage, payload motion and inventory changes rather than accepting those claims from clients.

| Role | Permitted discrete actions |
| --- | --- |
| Pilot | `startup`, `gear`, `flaps`, `brake`, `level`, `target`, `radar`, `missile`, `payload`, `fire`, `countermeasure`, `flare`, `chaff`, `ecm` |
| Gunner | `target`, `fire` |
| Bombardier / loadmaster | `target`, `payload`, `mark` |
| Observer / navigator | `target`, `mark` |
| Radar intercept officer (`rio`) | `target`, `mark`, `radar`, `missile`, `countermeasure`, `flare`, `chaff`, `ecm` |

A connected bombardier/loadmaster owns payload release, and a connected RIO owns missile release; the human pilot cannot override those occupied duties. The AI pilot only flies. It does not fire weapons, drop cargo, mark contacts or complete specialist work. Missing human-pilot input activates AI holding behavior until fresh pilot controls arrive. `crew.releaseReady` is role guidance derived from the actual predicted bomb impact or the active drop zone's position, altitude, speed and bank envelope.

### Crew configuration and AI steering

`crew-config.mjs` exports `CREW_DIFFICULTIES`, `CREW_PILOT_STYLES`, `isCrewDifficulty(value)`, `isCrewPilotStyle(value)` and `normalizeCrewOptions(value={},fallback={})`. Normalization returns exactly `{crewDifficulty,pilotStyle}`, taking valid supplied values, then valid fallback values, then `standard`/`balanced`. The relay rejects an explicitly invalid value rather than silently normalizing it. Difficulty is separate from flight assistance and fixed for the run.

| Difficulty key | Hostile damage | Fire interval | Reinforcement count | Target health | Task fraction | Drop radius | Deadline |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `rookie` | 0.62 | 1.35 | 0.75 | 0.85 | 0.65 | 1.25 | 1.20 |
| `standard` | 1 | 1 | 1 | 1 | 0.85 | 1 | 1 |
| `veteran` | 1.28 | 0.82 | 1.30 | 1.12 | 1 | 0.82 | 0.90 |

These multipliers are fictional game balance. Applicable primary quotas round up; identification of both C-47 zones and the AC-130 pilot's eight survey gates remain fixed. Reinforcements round down below the reference count and up above it, bounded to one through four aircraft per wave and the overall entity cap. The Rookie F-14 second raid omits its missile leader's missile capability.

`crew-pilot.mjs` exports `CREW_AI_HANDLING` and `crewAIPilotInput(sim,dt=1/60)`. The controller returns bounded `{roll,pitch,yaw:0,throttle,fire:false}` intentions for the normal flight physics; it cannot teleport the plane or release stores. Safe uses slower speed, gentler response and bank, a wider orbit, greater clearance and earlier/longer evasion. Reckless uses faster speed, tighter turns and orbit, lower clearance and later/shorter evasion, trading shorter sight windows and exposure for closer passes. Balanced lies between them. Every style keeps terrain lookahead, stall recovery, damaged-aircraft stabilization and cargo-release constraints. Director route/egress instructions take precedence over normal patrol or intercept selection; an egress can still evade an incoming missile. `crew.ai` carries bounded steering/navigation metadata, including desired altitude/speed, turn radius and evasion state, while `crew.pilotStatus` explains the current action. Neither grants replica authority.

Solo briefing selections persist as `settings.crewDifficulty` and `settings.pilotStyle` in the existing settings key. Lobby configuration belongs to the host; partial changes preserve omitted accepted options, and real changes reset guest readiness. Config travels through session, roster, start, reconnect and replay messages. It remains fixed during flight. `setSharedCrewPilotStyle(sim,style,playerId)` in `crew-simulation.mjs` requires world authority, a flying generalized crew and the shared host identity. It changes only `crew.pilotStyle`. The paused app applies this order locally and publishes a host snapshot, leaving the saved briefing preference, mission options and room config intact. A new solo attempt or room replay starts from the original accepted choices with fresh route/task/AI state. Fresh human pilot input always takes precedence; the style also governs AI holding after a human input interruption.

### Crew mission director and results

`crew-director.mjs` exports `crewDutyFor(aircraft,seats=[],difficulty='standard')`, `initializeCrewSortie(sim)`, `updateCrewSortieObjective(sim,dt=0)` and `requestCrewWithdrawal(sim)`. `crewDutyFor` returns `{kind,goal,label,description,primary,optional,dutyLabel,dutyText,...}`. The initial accepted occupants determine one achievable primary assignment and optional bonuses; later disconnects do not reduce it. The host is not necessarily the pilot, and duty selection does not use host identity.

| Crew composition | Primary duty |
| --- | --- |
| AC-130 with a gunner | Destroy ground installations and supply vehicles |
| AC-130 with a sensor operator and no gunner | Identify distinct contacts, including a later supply-column vehicle |
| AC-130 pilot only | Fly eight airborne survey gates over the basin and eastern supply road |
| B-17 with a bombardier or human pilot | Destroy the required quota of strike installations from the initial and diversion targets |
| B-17 with a gunner and no bombardier/pilot | Destroy raiding aircraft |
| B-17 observer only | Identify distinct contacts, including the later eastern rail junction |
| C-47 with a loadmaster or human pilot | Land the required troops in both Blue and Amber; excess at one zone cannot replace the other |
| C-47 navigator only | Mark each zone during its active task window |
| F-14 | Destroy the required raiders; a staffed RIO can add a spotting bonus |

`crew.sortie` is host-authored serializable state:

```js
{
  version: 1, index, stage, stageTitle, stageCount, stageStartedAt, stageDescription,
  completedStages: [], stageResults: [{ id, met }],
  taskKind, taskCount, taskGoal, taskLabel, dutyLabel, dutyText,
  optionalCount, optionalGoal, optionalLabel,
  patrolLeg, routeLeg, routeCompleted, routeOrigin, spawned, flightMode,
  nav, route: [], orbit,
  zoneId, zoneMarks: [], dropZones: [{ id, label, landed, marked }],
  egressStartedAt, egressOrigin, distanceToExit, withdrawn,
  outcome: null, summary, remaining, stageProgress
}
```

`outcome` is later `full`, `partial` or `failed`; `nav` uses `{x,y,z,label,radius,kind}`. `initializeCrewSortie` permits the final roster to replace the constructor's provisional roster without spawning the first stage twice. Only world authority advances stages, bounded reinforcements, moving column vehicles and duty counts. Phase progression requires its minimum time and quota/route conditions, or a deadline; a pending troop descent delays transition. Objective deadlines move the sortie onward without awarding task credit. Distinct valid marks, destroyed hostiles, physical survey crossings and safe troop landings supply counts. `crewZoneId` retains the zone associated with each dropped troop. Escaped raiders are not kills, and missed later identification cannot be replaced by extra early marks.

Normal progression or `requestCrewWithdrawal` enters the final egress stage. Withdrawal does not finish the mission, fire a weapon, unpause the app or change difficulty. The app permits only the solo authority or room host to issue it while paused and immediately publishes the resulting paused host world. Guests have no corresponding `crew-action` permission. The generated extraction gate is 7–16 km away according to mission; recovery requires at least 25 simulation seconds in egress, at least 2.5 km from its starting point, a horizontal distance within 1.1 km of the gate, altitude within 700 m of it, and an airborne aircraft. The egress deadline can expire before recovery. Merely waiting cannot win.

Recovered aircraft earn `full` when the primary quota is met, `partial` when some primary work is credited, and `failed` with no primary work; missing extraction fails regardless of work. A requested withdrawal can still receive full credit if all required primary work is complete. Aircraft destruction also fails the shared sortie. The summary records primary and optional counts, airframe percentage and elapsed time. Full completion awards 500 plus 75 per credited optional item up to its quota; partial recovery awards 150. Both full and partial recovery use simulation status `success`, distinguished by `crew.sortie.outcome`; failures use `failed`. Crew flights remain excluded from campaign advancement, operation medals and the solo logbook.

Snapshots preserve the shared aircraft, all station stores/aim, difficulty, current pilot style, director state, marks and result. The client validates the profile, pilot mode, canonical difficulty/style, member seats and finite nonnegative station stores before accepting a generalized crew snapshot. The relay still uses a 64 KiB message envelope and bounds the world to 6,000 nodes, depth 8, 512 entries per array and 80 keys per object. `boundedWorldSnapshot` reserves 60 KiB / 5,600 nodes and removes cosmetic/projectile samples when necessary; it does not remove crew state. Director air entities are capped at 12, ground entities at 24, ground additions at five per wave, and stage history at five. Runtime AI-style and withdrawal changes use the existing host world path; no new remote privilege or message type is added.

### Legacy Nightwatch state

The original `kind:'gunship'` mission retains this `.crew` shape when no generalized profile is configured:

```js
{
  seat: '25mm', yaw: 0, pitch: 0, fire: false, gunnerId: null,
  stations: {
    '25mm':  { ammo, cooldown, shots },
    '40mm':  { ammo, cooldown, shots },
    '105mm': { ammo, cooldown, shots }
  },
  lastShot: { id, seat, at },       // present after firing
  lastHit: { at, targetId, seat }   // present after a hit
}
```

The host calls `.applyCrewInput({seat,yaw,pitch,fire},playerId,{reset:false})`. It owns aircraft movement, gun cadence, ammunition, physical shells, swept target/terrain collisions, splash damage and objectives. Switching stations preserves ammunition and cooldown. A rising trigger retains at most one pending press, so a click released between physics steps still fires once when ready; a tap during reload never queues a later shot. Pass `{reset:true}` on pause/disconnect/forced stop to cancel pending fire. Held fire expires after `GUNSHIP_INPUT_TIMEOUT` (0.35 simulation seconds) without fresh input.

Gunship snapshots additionally contain the canonical `player` and `crew`. The guest applies the shared aircraft pose, health, stores and mission state. It never predicts a second plane: its `step`, flight actions and crew firing have no authority. Crew mode rejects legacy remote aircraft weapon actions.

## Gun stations and rendering

`gunship.mjs` exports `GUNSHIP_SEATS`, `GUNSHIP_STATIONS`, `GUNSHIP_AIM_LIMITS`, `GUNSHIP_INPUT_TIMEOUT`, `GUNSHIP_BASE_ELEVATION`, `getGunshipStation(id)`, `clampCrewInput(input)`, `createGunshipCrewState(aircraft=null)` and `gunshipStationPose(plane,seat,aim,groundOffset=0)`. The constants retain the three legacy AC-130 guns. `getGunshipStation` and the pose/clamping helpers resolve all defined nonpilot stations; a configured aircraft creates stores for its own stations. Passing no aircraft preserves legacy initialization.

Station IDs are `'25mm'`, `'40mm'`, `'105mm'`. Definitions hold labels, role, local mount, barrel length, normal/zoom FOV and game ammunition/cadence/damage/splash/ballistic values. Local input clamps yaw to `[-0.6,0.6]` and pitch to `[-0.6,0.55]` radians. Positive sight yaw moves screen-right toward the nose; positive pitch raises the sight above its default −0.43-radian local elevation. Network validation rejects malformed or out-of-range values instead of clamping them.

Those limits apply to the legacy AC-130 stations. New stations use their own `aimLimits`, `baseAzimuth` and `baseElevation`. The same quaternion-based pose supplies camera, muzzle and sight directions for top/rear turrets, downward bombsights, optical stations and the F-14 rear cockpit. The new renderer panels are selected by station kind and do not add simulation authority.

`gunshipStationPose` returns `{station,mount,origin,eye,position,target,direction,up,fov,yaw,pitch}`. `position` aliases the eye; `origin` is the muzzle. Both follow the aircraft quaternion. `aim.zoom` selects the configured FOV. The optional visual ground offset matches model/camera placement; authoritative shells omit it.

`renderer.mjs` exports `FlightRenderer`; `software.mjs` exports compatible `SoftwareFlightRenderer`. Both support:

```js
new FlightRenderer(canvas, settings)
renderer.loadMission(mission, aircraft)
renderer.render(sim, dt, {
  camera: 'gunner', // also 'chase', 'cockpit' or 'cinematic'
  lookX, lookY, remotePlayers: [],
  gunner: { seat: '25mm', yaw: 0, pitch: 0, zoom: false },
  player, playerId, // optional spectator focus pose and identity
  combatKick: { pitch, yaw, roll, x, y } // optional local presentation offset
})
```

Both expose `resize()`, `setSettings(settings)`, `project(x,y,z)` (screen pixels and `visible`), `renderMenu(time,aircraft)` and `dispose()`. WebGL construction may throw; the app then uses Canvas rendering. Gunner mode uses the shared station helper and first-person panels. `gunship-views.mjs` and `gunship-scenery.mjs` supply station interiors and the compound. `presentation.mjs` handles fixed-step render interpolation. `camera-pose.mjs` supplies cockpit framing and fits the rotated aircraft envelope in the chase and cinematic views. Those views take `lookX` and `lookY` in radians and `chaseZoom` as a distance multiplier from 0.8 to 1.8. `camera-input.mjs` owns the local mouse gesture and produces camera input independently of pilot controls and the gunner seat.

When `options.player` is supplied, both renderers focus that pose instead of `sim.player`; `playerId` resets camera tracking when the watched pilot changes. The renderer selects the watched aircraft's model and cockpit while leaving simulation ownership untouched. Remote/dead-aircraft filtering remains the caller's responsibility. Returning to local flight omits the override and resets presentation interpolation after a new life.

`flight-instruments.mjs` exports `flightInstrumentState(player,settings)` and `FlightInstruments(container).update(player,settings,{camera,visible})`. It derives pitch and pilot-facing bank from the quaternion basis, uses measured `verticalSpeed` (`vy` fallback, zero when grounded), and uses world Y as MSL altitude. Exactly vertical pitch marks bank undefined. The app supplies the interpolated local or watched aircraft once per presentation frame, independently of mouse look. Static SVG is mounted once; only changed transforms/text/attributes are written. No physics or network state is changed. `showAttitude`, `showPitchLadder`, `showVerticalSpeed`, `instrumentScale` (80–140) and `instrumentOpacity` (40–100) are local preferences. Both primary display toggles off hides the cluster. The gunner and parachute modes do not show it.

Camera mouse drag uses the negative of the pre-v0.13 horizontal and vertical offsets by default. `mouseLookInvertX` and `mouseLookInvertY` independently reverse those offsets; both default false, including for existing preferences without these keys. Named pilot pitch keys, touch pitch direction and gunner aiming retain their own meanings. `settings-ui.css` scopes the enlarged settings layout; Camera and Instruments resets touch only their owned keys.

### Terrain streaming and effect presentation

`terrain-visuals.mjs` exports `terrainMeshSettings(mission,quality,software)`, `buildSceneTerrain({x,z,mission,quality,software,radius,sampleHeight})`, `terrainColor(...)`, `packTerrainGeometry(mesh,mission,palette)`, `colorSoftwareTerrain(mesh,mission,palette)`, `sceneryClearance(...)`, `groundDetails(...)` and `aircraftGroundShadow(player,modelMetadata,sampleSurface)`.

`buildSceneTerrain` returns `{anchorX,anchorZ,cell,focusStep,radius,vertices,tiles,triangles,bounds}`. Near canyon faces use the authoritative cell diagonal; farther cells coarsen with distance. LOD edges share boundary vertices instead of overlapping geometry. Presentation applies small depth offsets to avoid airfield/terrain z-fighting; distant coarse faces remain an approximation of the authoritative surface. `packTerrainGeometry` produces typed `positions`, `normals`, `colors` and `indices` buffers for WebGL. Ground details are decorative scale references, not replacement collision geometry. The ground shadow samples the actual ground/deck surface.

`terrain-stream.mjs` exports `TerrainStream(WorkerClass=globalThis.Worker)` with `request(job)`, `take()` and `dispose()`. Jobs carry `{key,x,z,mission,quality,software,radius,palette}`. `request` returns false when no worker is available, allowing synchronous generation. At most one job runs and one latest pending job is retained. `take` returns the completed result once. `terrain-worker.mjs` uses the same terrain/mesh builders, returns `{key,quality,mesh,geometry?}`, and transfers GPU buffer ownership for WebGL jobs. Renderers keep their current mesh while a nearby replacement is prepared; initial terrain, large moves and worker failure have a synchronous fallback. The stream does not own terrain collision or round timing.

`combat-visuals.mjs` exports `EFFECT_BUDGET`, `sampleCombatEffects(effects,options,out)`, `sortEffectLayers(layers,eye,forward)`, `DamageSmokeTrails` and `effectViewAlpha(layer,eye)`. Effects are presentation-only and derive deterministically from each ID/seed and age. A bounded reused layer array describes crisp cores, fire lobes, dark rising smoke, impact sparks, outward embers/debris and shock rings. New explosions and impacts take priority over older smoke. `DamageSmokeTrails.sample(sim,options,out)` emits bounded world-space puffs from damaged living aircraft and clears a source across life changes. WebGL batches layers with per-instance opacity and a fixed nearby-blast light pool; Canvas draws the same recipe with depth ordering and terrain occlusion approximations. `effectViewAlpha` thins very near particles when the camera sits inside an effect. Reduced motion attenuates bright expanding elements and lowers smoke emission. Rendering never adds damage or secondary physics particles.

Nuclear clouds share those existing layer limits and use lower detail with age. They cool and drift for their full profile lifetime without allocating a persistent physics particle system. Surface dust follows the terrain; a high airburst's ground ring appears only where the expanding sphere intersects the ground. Canvas tests current canopy visibility before the origin, with at most two terrain-visibility probes per nuclear source, so a drifting plume does not vanish merely because the original blast is masked.

`crisis-visuals.mjs` exports `crisisTargetParts`, `crisisTargetKey`, `crisisMissilePose`, `crisisMissileTrail`, `crisisHazardViews` and `CRISIS_VISUAL_BUDGET`. Shared descriptors use +Z forward. Crown guns, power/radar installations, silos, command vehicles and strategic missiles remain distinct in both renderers; airborne missile pose follows actual velocity and phase changes replace cached geometry. Warning presentation keeps the host radius fixed while a smooth inner indicator fills. Fixed pools cap warning volumes at two and strategic trails at six, with at most 32 descriptor parts and 48 circle segments (24 in low-detail Canvas). Crisis city markers build the city on fighter sorties too. Low graphics and drawing-buffer limits reduce pixels/visual detail only; they never scale simulation speed, hazard ranges or deadline lengths.

### Combat feedback, camera and sound

`combat-feedback.mjs` exports `CombatFeedback`, `combatDirection(source,listener,camera)` and `explosionStrength(effect,listener)`. A controller supports `reset(sim)` and `update(sim,elapsed,{listener,camera,suspended,spectating,reducedMotion})`, returning `{hit,blast,visible,title,detail,bearing,angle,critical,kick,cues}`. Consume its cue list during that update. Hits are filtered by aircraft/life identity and deduplicated across the event and retained receipt; stale receipts older than 1.5 simulation seconds are ignored. Sortie or life changes reset feedback. Camera world axes supply bearings when available, otherwise normalized aircraft axes do; inverted and side-facing views must keep their own right/up/forward directions.

Fresh explosion IDs generate distance-scaled audio and nearby concussion; old smoke-phase effects do not replay. Overlapping bursts coalesce, and at most three new explosion cues are produced per update. A nearby explosion by itself does not produce a received-damage notice. Paused or connection-held feedback is consumed silently, preventing a burst on resume. Spectator cameras receive no kick, while the own-aircraft destruction sound can still play during the transition to a watched pilot.

`combat-camera.mjs` applies `{pitch,yaw,roll,x,y}` after the normal camera calculation in both renderers. Angular values are radians and offsets are camera-local. Every frame starts from the base camera, so the reaction cannot accumulate or modify simulation movement, targeting, aiming or collision. Reduced motion zeroes the kick and attenuates hit/blast flashes while retaining warning text, bearings and audio. The app displays an edge flash, directional mark, weapon-specific hit notice and remaining airframe percentage; critical health also emphasizes the health readout. These cues are independent of radio-caption and sound preferences.

`FlightAudio.cue(kind,details={})` accepts hit/explosion details including `{intensity,pan,weapon,distance,radius}`. `combat-audio.mjs` synthesizes and caches separate layered hit, heavy-hit, explosion and weapon buffers once per audio context. Sharp midrange impact transients, metallic debris, low body and rolling tails feed a compressed effects bus; engine/wind ambience ducks briefly during major sounds. Voice and cadence limits bound concurrent playback, and muting stops active effects. Existing master/effects/engine settings and gesture-unlock requirements apply. **Setup → Sound & view → Test hit & explosion sounds** previews a bullet hit and then an explosion using those settings.

`FlightAudio.setRadiation(level,dt,{suspended})` drives an irregular click rate from the smoothed local exposure. A cached short click buffer, short scheduling lookahead and a maximum of four scheduled clicks per update bound work. Master/effects mute, inactive or suspended presentation stop radiation voices and clear pending cadence; resuming cannot play a backlog. This instrument remains independent of nuclear flash strength and has a visual warning equivalent.

If destruction ends the local sortie (`status:'failed'` and a crashed/dead player), the app disables controls and keeps the flight view visible for 1.25 seconds before debrief. Effect age advances for presentation during that interval and behind the debrief; authoritative simulation time and failure rules do not change. Independent multiplayer death with the shared world still flying retains the immediate spectator/respawn flow.

## Input and room transport

`controls.mjs` owns pilot input. `gunner-controls.mjs` exports `GunnerControls`; `.read(dt)` returns `{seat,yaw,pitch,fire,zoom}`. Only the role's controller is active. `configure({seats,seat})` restricts available stations; generalized crew flights supply only the member's assigned seat. `setActive`, `clear`, `reset`, `selectSeat`, `toggleZoom` and `recenter` manage state. Zoom stays local.

Desktop crew aiming uses real browser pointer lock. `requestPointerLock()` is called only from a user gesture on the view or capture button; acceptance is separate from actual acquisition. `pointerLockState` and `onPointerLockChange(state)` expose `unlocked`, `requesting`, `locked` or `unavailable`. Once acquired, relative `mousemove` deltas move the sight independently of cursor coordinates. The acquisition gesture cannot perform a primary action. `releasePointerLock()` intentionally releases capture; pause, controller deactivation, reset and teardown invalidate pending acquisition. Unexpected loss clears controls and opens the station menu. Activation, resume and reconnect never acquire capture automatically. Unsupported or refused capture leaves keyboard and touch controls available; free cursor motion never aims a station.

Desktop crew defaults: click the view to capture the mouse; captured mouse movement or arrows aim. Primary mouse button while captured/Space performs the station's primary duty (held turret fire, a fresh press to mark or release a bomb, drop or missile). Z zooms, C centres, T selects the next contact, V marks where allowed, R toggles RIO radar, X deploys RIO countermeasures, and Escape/P releases capture and pauses. The 1/2/3 station shortcuts remain available only in legacy Nightwatch. `settings.gunnerBindings` is independently remappable from pilot `keyBindings` in Setup → Keyboard → Aircraft crew controls. Touch defaults to left AIM and a right station-action button; releasing AIM holds the sight. Swap thumbs reverses those sides. Zoom, centre, next contact and permitted specialist actions remain visible. Pointer cancellation, blur, resize, visibility loss and pause clear held input.

`network.mjs` exports `SquadronClient({onStatus,onRoster,onStart,onWorld,onAction,onCrewInput,onCrewAction,onLobby,onEnd,url?})`.

| Method | Purpose |
| --- | --- |
| `create(name,missionId,options={})` | Creates a room; config accepts `{mode,mapId,durationSeconds,lives,crewAircraft,pilotMode,crewDifficulty,pilotStyle}` directly or nested under `config`; options also accept loadout fields and an initial crew `seat` |
| `join(code,name,options={})` | Joins a lobby with optional `{aircraft,startMode,payload,loadout,seat}`; omitted crew seat chooses the first available station |
| `configure(config)` | Host-only lobby configuration; include `missionId` for an atomic mode/mission change |
| `setMission(id)` | Legacy host lobby mission selection |
| `setLoadout(aircraft,startMode,payload,loadout)` | Changes the caller's lobby selection; an equivalent object argument is accepted |
| `selectCrewSeat(seat)` | Reserves a unique available station in a generalized crew lobby; AI mode excludes the pilot seat |
| `ready(bool=true)` | Guest readiness in the lobby; the host remains ready |
| `start(id=this.missionId)` | Host starts/replays a sortie with a new run ID |
| `returnToLobby()` | Host returns all members to the same lobby without closing the room |
| `sendPose(player)`, `sendWorld(snapshot)` | Bounded pose and host snapshot publishing |
| `sendAction(action)` | Guest independent-aircraft intent; accepts a name string or `{name,targetId}` |
| `sendCrewInput(input,{reset:false})` | Guest pilot or assigned-station intent; the host applies its own controls locally |
| `sendCrewAction(action)` | Guest role-permitted command, as a name string or `{name,targetId}`; the host applies its own actions locally |
| `samplePlayers()`, `samplePilot()` | Interpolated independent aircraft or the crew's shared pilot pose |
| `leave()` | Leaves the room; explicit host departure ends it |

Properties include `code`, `id`, `isHost`, `connected`, `latency`, `roster`, `mode`, `role`, `seat`, `maxPlayers`, `hostId`, `missionId`, `config`, `aircraft`, `startMode`, `payload`, `loadout`, `roomState`, `paused` and `hostStale`. A roster entry is `{id,name,isHost,role,seat?,ready,connected,aircraft,startMode,payload,loadout?}`; the standard loadout and generalized seat may be omitted for legacy compatibility. Generalized `role` derives from the accepted station (`pilot`, `gunner`, `bombardier`, `observer`, `loadmaster` or `rio`). `maxPlayers` is the accepted human capacity, including the reduction when AI occupies a limited-seat aircraft's pilot position. Private reconnect tokens never appear in the roster.

Callbacks are:

```js
onStart({ missionId, seed, runId, mode, role, seat, config, players, hostId })
onRoster(players)
onWorld(snapshot)
onAction({ action, playerId, player, runId, lifeId, actionId, seq })
onCrewInput({ playerId, input, seq, reset })
onCrewAction({ playerId, seat, action, seq, actionId })
onLobby({ missionId, mode, config, players, hostId })
onEnd(message)
onStatus(status, message)
```

Read local identity from `team.id`. On the host, forward `onAction` as `sim.applyRemoteAction(data.action,data.player,data)`; spreading `data.action` is incorrect because a valid action can be a string. Forward `onCrewInput` to `sim.applyCrewInput(data.input,data.playerId,{reset:data.reset})` and `onCrewAction` to `sim.applyCrewAction(data.action,data.playerId)`. Guests apply host snapshots. `onRoster` updates accepted local role/seat before the callback; the app updates the lobby selection or calls `sim.updateRoster(players)` during flight. `onLobby` tears down the current simulation/UI and displays the room; `onStart` builds a fresh simulation from accepted config and roster. Use `configure({...config,missionId})` for an atomic mode/aircraft change.

Independent rooms need 2–4 connected, ready pilots to start, with exactly four required by team dogfight and co-op. Generalized crew rooms start with 1–4 ready humans according to profile capacity. Human pilot mode requires a connected member assigned `pilot`; AI mode reserves that position for the NPC. Station reservations remain unique, including during reconnect grace, and cannot change during flight. Changing aircraft, pilot mode, difficulty or briefing pilot style clears guest readiness; an identical accepted config does not. Changing one's station clears that guest's readiness, and a host station change clears guest readiness. The server derives roles and the common aircraft/loadout from accepted config and stations. Only the host starts a sortie, sends the shared pose or supplies world updates, even if a guest is the human pilot. Every guest uses role-owned inputs/actions and cannot submit an independent aircraft pose or combat claim. `samplePlayers()` returns no extra aircraft in crew mode; `samplePilot()` samples the host-identified shared aircraft. Legacy rooms without `crewAircraft` retain exactly two people: creator pilot and guest switching the three AC-130 guns.

Poses and sustained crew inputs send at up to 15 Hz; crew trigger edges send promptly. Host worlds send at up to 10 Hz, with a queued final update flushed even when the render loop stops publishing. Pose sampling uses 100 ms interpolation delay and at most 150 ms extrapolation. Quaternion reconstruction keeps interpolation and bounded angular prediction continuous through vertical attitudes. Pose fields include `lifeId`, target/radar state, ground/gear/hover/brake state and the validated movement/store shape; identity and accepted aircraft come from the connection/roster, not the pose.

Modern clients advertise `flightProtocol:2` alongside the existing hello protocol version. A modern/configured room requires its `runId`, per-pilot `lifeId` and monotonic pose/action/world sequences regardless of a guest's claimed capabilities. Generalized crew rooms always enforce modern run validation. Compatibility omission is restricted to old, unconfigured rooms. Crew input and crew actions require the current run ID and separate monotonic sequences; reconnect preserves both sequence floors. The relay derives station ownership from the authenticated member and validates actions against that role. It assigns accepted actions an `actionId`, strips unrelated fields and never accepts guest world/score updates. Host participant snapshots validate roster identity and nondecreasing life/damage/score state; a new generation clears the previous stored pose. Client interpolation also drops old-generation history.

Ordinary trigger release sends `fire:false` without reset, preserving one brief click until the next host physics tick. Pause, blur, pointer cancellation and controller deactivation send `sendCrewInput({...input,fire:false},{reset:true})`; reset is valid only with `fire:false`, and pilot resets zero roll/pitch/yaw. Cancellation bypasses client aim coalescing. The relay prioritizes one cancellation after an accepted press, including after its normal release, and rate-limits repeated resets. The host forwards the callback flag through `sim.applyCrewInput(input,playerId,{reset})`, cancelling both held fire and an unticked click. Server-originated disconnect, replacement and host-pause stops also set `reset:true`.

### Room lifecycle and pause

Local solo crew pause stops the simulation. In a shared-aircraft room, host pause stops the whole aircraft/world regardless of the host's seat; guest pause releases only that member's station. A guest pilot's expired input lease activates AI holding behavior until fresh controls arrive. In legacy Nightwatch the host is always the pilot, preserving the original pause behavior. Independent arena menus do not pause flight or the dogfight timer. An ordinary mission's living host can pause the shared world, while a dead/spectating host keeps ticking. Local aircraft death is a participant state change, never a transport leave or room-end operation. Guests with no remaining lives stay connected and can spectate another living, connected pilot.

Host replay creates a fresh `runId`, clears previous poses/world/action state and resets lives/score through the new simulation. `returnToLobby()` clears the active run and world, preserves room membership and loadout choices, keeps the host ready and makes guests unready. The client suspends flight traffic and cancels pending old-world sends during an outbound replay/lobby transition. A successful `start`/`lobby` acknowledgment, or an error, resolves the transition. Late fresh joins are rejected while flying; return to the lobby before adding another pilot.

The host can regroup during any mode through **Regroup in squadron room** in the pause menu, including untimed free flight. After the result screen it can replay or return the squadron to the lobby. During an active independent-aircraft sortie, guests stay in the flight/spectator flow until the host regroups them; changing to a lobby screen must not leave a frozen guest aircraft behind. A crew guest's return-to-room view releases their controls while preserving the assigned station and shared sortie; seat/config changes still require the host to regroup.

Authenticated reconnect retains accepted loadout/config, life generation, sequence floors and the latest host world. For generalized crews, that includes both original briefing options and the current snapshot's AI style and mission progress. Replay retains the briefing options and creates a fresh simulation. The default grace period is 20 seconds. A host disconnect pauses the room; failed host recovery ends it. A guest disconnect stops crew fire where applicable and updates connected state. A replacement connection closes the older connection. Crew pause/disconnect/replacement resets fire, and interruption requires a released trigger before shooting resumes. There is no host migration or public room listing.

Rooms live in one server process's memory, expire after 90 minutes and disappear on process restart. The relay bounds messages, rates and identity but does not independently simulate the host's combat or wall clock. This is private casual play with a trusted host; validated guest intentions and generation checks do not constitute competitive anti-cheat.

### Multiplayer UI helpers

`multiplayer-ui.mjs` exports `formatRoundTime`, `formatKD`, `rankedPilots`, `scoreboardMarkup`, `spectatorCandidates`, `chooseSpectator` and `aircraftLoadoutNote`. Standings sort by kills descending, deaths ascending, then callsign; the displayed K/D is a dash for zero deaths. HTML score rows escape pilot-supplied text. Spectator candidates exclude self, disconnected pilots and dead aircraft. Equipment notes describe each profile's actual weapons and warn about mission payload requirements without forbidding a selection. Carrier warning text likewise does not disable launch or modify a selected profile.

`crew-ui.mjs` exports `crewAircraftOptions`, `availableCrewSeats`, `crewSeatOptions`, `crewAircraftCards`, `crewStationList`, `crewSeatDescription`, `crewPrimaryLabel`, `crewOccupancyMarkup`, `crewDifficultyOptions`, `crewPilotStyleOptions`, `crewPilotStyleMarkup`, `crewPlanMarkup`, `crewSortieStatusMarkup` and `crewDebriefMarkup`. These helpers render solo/room choices, the stage plan, current duty/progress, AI tradeoffs and the crew outcome. They exclude the AI pilot seat and label occupied or reserved stations. The accepted roster is authoritative; disabled options and local validation do not replace relay validation. `crew-flight.css` styles the role-specific HUD/tools while the app reads shared stores, marks, bomb impact and lock/drop guidance from simulation state. The pause commands preserve the paused state and explicitly tell the player to resume to fly the extraction gate.

## Verification boundary

Run `node --test games/skyward/tests/*.test.mjs` from the repository root. The suites cover the campaign and crew regressions alongside arena equipment, terrain cover, collision, elapsed round time, lives/respawns, model and effect geometry, worker behavior, and input/UI contracts. Combat coverage includes addressed receipts, event-tail fallback, life/run deduplication, camera-relative directions, reduced-motion reactions, effect/smoke budgets, audio synthesis/mixing limits and the actual app's fatal-destruction display before debrief. Real WebSocket tests include actual host/guest simulations, weapon attribution, host death, authenticated recovery, room replay and old-run/old-life rejection.

v0.16 crisis/aftermath tests cover chapter progression, conventional and nuclear outcomes, prevention/interception/escape, environmental blast life rules, checkpoints/snapshots, size/time/distance/burst dependencies, directional flash latching, muted/paused audio, bounded visual geometry and both renderer integrations. Fixed-budget and source-level tests are not foreground device measurements. Record the active backend and actual drawing-buffer size when comparing 2560×1440 with 1280×720; no browser or hardware frame-time result is claimed for these additions.

`multicrew-network.test.mjs` covers all four aircraft's AI-pilot launch/capacity, unique seats, malformed config, required human pilot, accepted client role/seat updates, role/action validation, simultaneous crew inputs and guest-pilot recovery. It also covers canonical difficulty/style choices, rejected guest configuration, partial changes, readiness resets, reconnect and replay preservation. Its four-client B-17 test runs actual host/replica simulations with a host bombardier, guest pilot and two gunners, checking separate turret ammunition and the same host-identified aircraft in every replica. The crew director and pilot suites exercise staged progression, actual duty credits, recovery rules, difficulty scaling and steering safeguards. `crew-sortie-app.test.mjs` uses the actual app and simulation to exercise saved briefing choices, host/guest controls, current-only pause orders, physical withdrawal, restart and partial debrief. Crew simulation/UI/input suites retain station duties, aim arcs and remappable-control checks alongside legacy Nightwatch regressions. Automated coverage is not a claim that every aircraft, seat, difficulty and pilot style has been manually played end to end.

Canvas/native raster checks and browser smoke tests can verify the software path when WebGL is unavailable. They do not establish actual GPU output, sustained device performance, physical iPhone/Safari input behavior, speaker loudness/reproduction, or independent internet-connection multiplayer quality. Keep those hardware and deployment checks separate from passing source-level tests; do not infer a frame-rate promise from simulation frequency or synthetic timing.
