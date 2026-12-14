# CHALK

Version **1.35.1** fixes AI armor movement and crew assignment in civilian battles, following the original articulated people and casualty artwork in 1.35.0. CHALK is a standalone Daily Flyer top-down squad game with a four-chapter campaign inspired by the Battle of Mogadishu, 3–4 October 1993, and fifteen explicitly fictional standalone operations. The four-person squad, dialogue, outcomes and generated operations are fictionalized.

## Armor in civilian battles: version 1.35.1

AI drivers now pass their route waypoints instead of braking just outside the arrival distance. They still brake for turns and the final destination, and the entire hull remains collision checked. The same driver logic applies to solo observation and shared battles.

At an online deployment, only a faction with human soldiers reserves its first vehicle as a crew pickup. Forces without human soldiers receive actual AI drivers and gunners in every enabled vehicle, including rooms containing only civilians or spectators. This assignment happens when the battle starts; a disconnect or a dead crew does not create replacement crew. Normal human boarding and reconnect reservations remain intact.

The **Civilian observer** preset now includes one armored vehicle per side. **Shared crossfire** includes two per side, providing computer armor support even when both teams have human soldiers and reserve one vehicle for them. Vehicle class and count remain configurable; an explicitly saved Vehicles-off setup stays infantry-only. Select the preset again to adopt its new defaults. Protocol remains **20**.

## People and aftermath: version 1.35.0

Living soldiers and civilians now share a jointed anatomy with their wounded and fallen counterparts. Shaped shoulders, sleeves, hands, knees and boots replace the old oval torso and thick-line limbs. Military kit includes webbing, pouches, role equipment, cloth shading, smaller shaped helmets and distinct weapon silhouettes. Civilians keep unarmed clothing, individual skin and hair, and separate walking, running and sheltering postures. The Long Reckoning informed the level of anatomy and material detail; Chalk’s geometry and equipment are newly authored.

A living casualty uses a guarded pose and retains the existing aid and sidearm rules. Permanent bodies have six asymmetrical poses, different limb bends and dropped equipment. Skin, clothing, build and headwear retain the original person’s cosmetic identity after actor cleanup or a co-op snapshot; Random Operations preserves it through each recipient’s friendly/hostile projection. Blood uses smaller, muted irregular stains, and the existing blood toggle, treatment wraps and reduced-motion setting remain respected.

Static torso, head, weapon and corpse artwork is cached with explicit memory limits. Movement, aiming, collision radius, damage, visibility and authority remain unchanged. Protocol remains **20**; cosmetic identity is an optional presentation field and older snapshots have a fallback. See [People artwork](docs/people-art.md) for the rendering boundaries and verification. Earlier sections below describe their respective historical versions.

## Mixed civilian rooms: version 1.34.0

Choose **Random Operations → Shared crossfire** for a starting setup with two combatant places per side, or choose **Civilian observer → Play with friends** to create a room as a civilian. In the connection form and room briefing, each person selects **Blue**, **Red**, **Civilian**, or **Spectator**. A room has **eight total places** across all roles; each combat side has its own configured limit of one to four humans. The host can take any role. Asymmetric teams, several civilians, and rooms containing only civilians or spectators are supported with computer soldiers enabled. Campaign co-op retains its existing two-human limit.

Each civilian controls a separate unarmed body with movement and Run, personal sight and hearing, and the existing collision and casualty systems. Death moves only that person's view to the spectator camera while the battle continues; their chosen civilian role is retained for the next deployment. Disconnects reserve the same body during reconnect grace. Role/team changes happen in the briefing. Online menus and spectator controls do not pause or change the speed of the shared battle.

Protocol **20** requires open clients to refresh after the update. Automated coverage checks mixed ownership, recipient-specific visibility, denied civilian combat commands, death, reconnect, lobby changes, and spectator presentation. Real WebSocket and browser-emulation checks passed for the four-civilian/two-per-side composition, with desktop, touch-emulated phone, and 1440p layouts. This establishes the connected behavior, not performance on eight physical devices. See [Mixed civilian rooms](docs/mixed-rooms.md) for setup, limits, and verification scope. Earlier sections below describe their respective historical versions.

## Foreground frame timing: version 1.33.1

The performance display now retains frame intervals longer than one second, so sustained foreground stalls produce useful measurements instead of an endless “Measuring” label. Low frame rates show a decimal place. Visibility changes and scene transitions still reset the sample window; simulation pacing and combat are unchanged.

## Open terrain and longer-range fire: version 1.33.0

**Random Operations → Map & atmosphere → Map layout** selects Scattered villages, Organic old town, Spokes & broken rings, Valley & side passes, Braided river, or Compounds & yards. Terrain and building style remain independent choices. The default selects a suitable family for the terrain; Surprise me can select any family. Separate map and orders seeds, saved settings and setup links retain the layout choice.

Curved road centerlines drive the preview, battlefield, minimap, reserved building clearance and vehicle route graph. Polygon banks define the actual water boundary for infantry, vehicles and co-op prediction; bridge gaps remain traversable. Infantry passages and vehicle-width routes are distinct. Authored campaign maps retain their mission-specific layouts. Buildings retain real axis-aligned interiors and doors; valley terrain does not introduce simulated height or shooting over ridges. River crossings remain permanent.

Ordinary rifle/SAW rounds now travel up to **1,800 world units** (previously 600), with full damage through their effective range and smooth damage falloff beyond it. Compact weapons, assault kits, pistols and scoped rifles use separate curves. AI sight and engagement ranges remain independent from physical projectile flight. AP/HE vehicle shells can travel 3,000 units; AP penetration weakens at extended range while HE blast payload stays intact. Utility ammunition retains its existing ranges. Projectiles stop on actual cover, and a bounded admission limit prevents overload without deleting older live rounds or spending ammo for an unspawned shot.

A shared wall index avoids distant line-of-sight and projectile collision work; vehicle movement rejects distant objects before exact hull checks. These optimizations preserve collision and destruction invalidation. **Settings → Video → Performance display** includes browser FPS and frame timing, plus ping, snapshot age and aggregate server tick timing in co-op. `/health` exposes the same aggregate server timings; it contains no room identifiers or player positions. Server timing measures elapsed simulation/snapshot work, not CPU allocation or browser FPS.

Protocol is **19** so clients reconstruct the same new terrain as the authority. Reload both players' tabs after updating. Existing campaign saves remain valid; older Random Operations setup links select the terrain's default new layout. See [Open terrain, ballistics and performance](docs/open-terrain.md) for the implementation boundaries and validation.

## Armored operations: version 1.32.0

Start with **Random Operations → Armor field trial**. Choose **Basic**, **Medium**, or **Hardcore** vehicle controls independently of enemy difficulty, then select a class or a varied force. Each team has a distinct recon, light, medium, heavy and APC profile. Mass, acceleration, braking, 3–6 gears, turret traverse, caliber, directional armor and finite ammunition create different strengths and weaknesses. APCs carry six or eight passengers.

Basic can combine driving and gunnery for one human; Medium separates the stations while assisting engine, gearbox and loading; Hardcore adds timed engine start, sequential R/N/forward gears, manual shell loading/unloading and individual seat vision. A spotter keeps an independent look direction, a longer observation cone, nearby all-around sight and crew pings. Enclosed Hardcore APC passengers have no exterior view. The bottom compass shows the hull, gun and observation bearings. Every operation is available from the Crew panel, with contextual touch controls and rebindable desktop keys.

AP, HE, Smoke and recon Flares have separate effects and finite inventories. Shell selection never changes an already chambered round. Recon reveals exposed outdoor contacts; people inside buildings produce diffuse, frozen, anonymous last-known dots, including friendlies and civilians. Flares do not convert those dots into exact AI targets. Heavy vehicles can break suitable walls with sufficient momentum; reinforced walls remain obstacles and light HE may need multiple impacts.

Engine, gun, turret, left/right tracks or wheels and ammunition-rack damage scale capability. Zero health disables the corresponding system. Rear and side hits matter; penetration, fire and finite ammunition cookoff use the actual projectile. A carried extinguisher can stop a recoverable fire. Field repairs use carried parts; team depots have finite ammo, parts and fuel and require six stationary seconds with the engine off. AI armor has real crew, observes through occupied stations, and returns for service when it needs supplies.

Protocol is **18**. Board/seat/exit operations refresh ownership; ordinary vehicle controls retain the epoch and are validated and deduplicated by the host. An occupied or reconnect-reserved human station cannot be borrowed by Basic assistance. The authored campaign retains its established vehicles while Random Operations exercises the shared foundation. Full mechanics, design references and extension boundaries are in [Vehicle operations](docs/vehicle-operations.md).

## Civilian observation and casualty care: version 1.31.0

**Settings → Interface → Combat controls & HUD opacity** controls battle HUD and touch-control opacity from 15% to 100%. The setting saves on the device; pause/settings dialogs and the observer UI restore button stay readable. **Hide UI** in spectator mode removes panels and tactical world annotations, including wounded labels, unit rings, objectives, pings and aiming cues. **Show UI** remains in a 44px-or-larger safe-corner button.

In **Random Operations → Computers only → Observer perspective**, choose **Free camera** or **Civilian**. The new Civilian observer preset supplies a starting setup. A civilian is a real unarmed actor with normal collision, movement and a hold-to-run control. Personal sight honors walls, smoke, darkness and flash exposure; it never borrows squad sight or military radio. Sound follows the civilian's actual position. A wounded civilian can bleed out; death returns to the free observer camera and leaves the actual team battle running. This perspective is local only, and does not occupy a human squad slot or grant command/weapon authority. Free-camera sound stays at the rendered camera center.

Wounded soldiers can be dragged by holding **Assist and movement**. Stop moving while holding Assist to treat them; release Assist to put them down. Both bodies use real swept collision. Generated-battle AI can pull a nearby exposed casualty toward reachable cover based on its own known threat. Appropriate severe blast wounds can remove a leg; stabilization stops bleeding without restoring that limb or returning the casualty to the fight. Conscious downed soldiers have a finite seven-round emergency pistol, no reload, and cannot fire while being dragged or after losing consciousness. Civilian actors never receive that weapon. Bleeding progressively blurs/desaturates the battlefield and darkens the edges; reduced-motion and blood preferences are preserved.

Generated infantry have seeded differences in reaction, aim settling, spread and burst recovery. They recognize visible civilians crossing a firing lane with bounded perception/reaction delay and then hold fire. They never select civilians as combat targets; existing projectile collision means crossfire remains dangerous. The observer's full map knowledge does not enter these decisions. Details and validation scope: [Civilian observation and casualty care](docs/observer-casualties.md). Protocol remains **17**; this release adds no client authority or combat-input fields.

## Observer sound follow-up: version 1.30.1

Battle audio now listens from the observer camera, including Red units, vehicles and free camera. Changing the followed target drops pending sounds from the previous viewpoint. The viewer has no soldier health, flash or crew state, and does not borrow Blue’s first soldier’s hearing. Ordinary gameplay and online player audio retain their existing listener rules.

## Battle observer and player command: version 1.30.0

Computer-only battles have their own viewing controls. **Units** lists both teams, the main squads, independent squads and armor; the team selector filters that list without changing battlefield visibility. Follow a unit, cycle with the arrow buttons, drag to pan, pinch or scroll to zoom, and press **Follow** to return. The existing map button opens the full overview: selecting a unit follows it, while selecting empty ground jumps the free camera there. Downed soldiers remain selectable; an actual loss selects another survivor, preferably from the same squad.

**Pause battle** stops the local simulation while leaving the camera and roster usable. **0.5× / 1× / 2×** alter the number of fixed simulation steps, not the step duration. Observer zoom is independent of saved gameplay zoom. Both teams' scores and standing/downed counts are visible. The observer sees the battlefield, but AI contacts and fog remain private to each soldier; viewing never transfers human ownership. Online rooms retain their player-only projection.

Ordinary mobile play now frames actual terrain at the map edges instead of leaving a large unused area outside the world. The soldier stays clear of the HUD, and transient radio text or hints no longer shift the entire usable camera area. Desktop framing and scoped aiming retain their existing behavior.

Random Operations now starts a human-led main squad following its commander. Explicit orders replace stale tactical intentions; soldiers sent ahead no longer wait for the stationary commander solely because of the autonomous cohesion rule. Cover, suppression and other immediate survival needs remain active. Independent support squads retain their own objectives. See [Observer and command controls](docs/observer-and-command.md) for behavior and validation scope. Protocol stays **17**.

## Squad approaches: version 1.29.0

Computer infantry retain useful routes instead of replacing them on a one-second timer. A mission route survives a temporary move into cover or a casualty response. Changed goals, blocked upcoming segments and a sustained lack of progress can request a replacement. Longer searches share a bounded work allowance across simulation steps, and failed searches wait before retrying. A clear short move into nearby cover remains immediately available.

Each squad receives a stable **Direct**, **Cautious** or **Wide** route preference for the round. These preferences can select different connected approaches when the terrain permits them; they do not change the objective or invent a passage through an obstacle. Individual soldiers retain their own cover choices, firing decisions and spacing. Precise orders, interaction work and emergency withdrawal take priority over route style. A small roster label names the own-side squad's preference without exposing enemy routes or private observations.

This is a navigation foundation for more independent squads. It does not add a separate commander intelligence system or trained player-behavior models. See [Squad navigation](docs/squad-navigation.md) for the rules, performance measurements and remaining limits. Protocol remains **17**.

## Tactical awareness: version 1.28.0

Computer soldiers now react to a firefight before continuing their objective. They seek a reachable wall or friendly vehicle hull that actually blocks the known threat, reserve separate shelter positions, settle before firing and use role-specific bursts. Suppression, injury and reloading can interrupt an advance. Squads keep a common sector assignment; nearby teammates separate while walking, and soldiers check their friendly firing lane even when friendly damage is disabled. These changes apply to the authoritative Random Operations simulation, including solo, computer battles and AI-filled online rooms.

Contacts require personal sight through the existing visibility system. Losing sight preserves a copied last-known point with declining confidence and growing uncertainty. Nearby teammates pass delayed reports; hidden gunfire produces coarse anonymous cues. Recently witnessed fire, impacts, injuries and casualties add a bounded, decaying cost to local cover and movement choices. This is within-match observation memory, not trained AI or a persistent profile of a player. Weapon damage and soldier health are unchanged.

The roster shows short own-side behavior labels such as **Taking cover**, **Covering**, **Pinned down**, **Reloading in cover** and **Checking contact**. On a phone in a computer battle, **Follow squad** opens the roster and changes the followed soldier without taking control. Campaign controls and the existing authored-mission AI remain separate. Protocol stays **17**.

See [Tactical awareness](docs/tactical-awareness.md) for the behavioral rules, knowledge limits and verification. The last-seen-point pattern comes from The Long Reckoning; the delayed local reports, anonymous hearing and decaying danger memory are Chalk extensions.

## Random Operations and structural collapse: version 1.27.0

Choose **Random operations** in the main briefing, start from one of seven presets, and adjust the controls. The preview states the objective and end conditions before deployment. Separate map and orders seeds let you keep the terrain while changing the scenario; a setup link reproduces both seeds and every modifier. The last setup stays on the device without changing campaign progress.

| Area | Available choices |
| --- | --- |
| Players | Solo, computers only, or private rooms with up to eight participants: Blue/Red combatants, individual civilians and spectators; up to four combatants per side, optional AI fill, and roles chosen in the briefing |
| Objectives | Elimination, three-sector control, case recovery and extraction, timed defense, structural demolition |
| Terrain | Town blocks, fields and farmhouses, industrial quarter, river crossings; width 1,800–4,200 world units, height 80% of width |
| Forces | Up to three additional three-person squads and two vehicles per side; tanks, APCs or mixed armor; eight existing soldier roles with individual loadouts |
| Conditions | Dawn/day/dusk/night, up to 24 civilians, fog, friendly fire, suppression, revives, dynamic events, time/score limits and replacement tickets |
| Support | Finite artillery missions, airstrikes, smoke screens, supplies and reserve fireteams; strike positions require current team sight |
| Destruction | Separate breaching and collapse toggles, 0.5–2× building durability, material-dependent cover and structural damage |

Campaign co-op keeps its existing two-human format. Random Operations has a separate two-team authoritative simulation and shares Chalk's terrain, navigation, roles, equipment, vehicle damage, visibility, renderer and controls. The current client and authoritative service use **protocol 20** for mixed rooms; reload open tabs after updating.

Timber, masonry and reinforced structures have distributed support damage. Suitable heavy ordnance can destabilize them after damage at several support zones. Cracks and a short warning precede collapse; surviving walls are removed, rubble persists and occupants die, including mounted soldiers and civilians. A demolition objective completes only after the actual collapse. Long cover features have bounded destructible sections, so opening a hedge or wall changes navigation and sight locally. The structural system also applies to the authored missions through the shared destruction module.

The Long Reckoning audit informed material damage, visible damage stages, physical evacuation and objective completion, stable geometry revisions and retained alternative routes. Seeded generation, the two-team simulation, building support/collapse, configurable call-ins and generated armor routes were built for Chalk. The detailed rules and verified limits are in [Random Operations](docs/random-operations.md). Earlier versus design notes remain in [the design archive](docs/squad-versus-squad-design.md); unimplemented proposals there are not current gameplay promises.

Validation includes the existing campaign/crew regression gates, seeded route checks, actual collapse/casualty accounting, all-sector markers and team visibility, eight real local WebSocket clients, and native Chromium browser checks at 1440 × 900, 2560 × 1440, 430 × 932 and 932 × 430. Physical-phone Safari, perceived audio balance and eight humans playing over separate internet connections remain unmeasured. Current counts and scope are recorded in `public/release.json`.

## Tank systems and destruction: version 1.26.0

All tanks use the same authoritative component model, including the squad tank, allied support and hostile armor. Actual shell contact on the oriented hull determines the affected game zone. Directional hull armor, real projectiles, finite ammunition and physical wreck cover remain part of combat. These are fictional vehicle silhouettes and damage zones, not specifications for a named real tank.

| Damage | What changes in play | What the player sees and hears |
| --- | --- | --- |
| Left or right track | The tank stops moving; intact weapons still work | Broken tread, hanging links, an exposed running wheel and a mechanical tear |
| Engine | Mobility and engine sound stop; a penetrating rear hit can start a fire | Damaged rear deck, localized exhaust and smoke, engine seizure and fire |
| Main gun | Cannon fire stops; intact turret traverse still works; AI can use its intact MG against infantry | Ruptured barrel and a distinct metal report, with the cannon fault in the HUD |
| Turret traverse | The turret stays fixed relative to the hull; a working driver can turn the hull to aim | Damaged turret ring, stopped traverse and grinding metal |
| Optics | Mounted sight, fog reveal and AI acquisition shrink; independent soldiers on foot keep their own sight | Shattered sight head, dead glass and a restrained damaged-sight border |
| Ammunition stowage | A destructive direct hit can detonate the ammunition that is actually aboard | Abrupt internal blast, debris, displaced turret and a heavy report |

### Three different ways to lose a tank

An ordinary **hull loss** leaves a heavy, inert wreck without inventing an ammunition explosion. An **engine fire** develops at the rear deck; after eight seconds an untreated loaded tank begins a **cookoff**, with separate venting flashes and up to four ammunition bursts. Those bursts consume the remaining cannon and MG ammunition and can injure exposed people nearby; walls and other hulls remain cover. A direct **ammunition detonation** is immediate, with a larger pressure/dust event and displaced turret. Empty tanks cannot detonate ammunition they do not carry.

The allied angular turret and hostile rounded turret now have distinct silhouettes, detailed running gear, recoil sleeves, engine grilles, hatches, stowage, sight heads and coax housings. Failures remain visible on the vehicle after the initial impact. Damage reports use separate cached sounds for tracks, engine, gun, traverse, optics, fire, cookoff and detonation. Effects use the existing blast-strength, armor-volume and reduced-motion settings, with bounded particles and active sounds.

### Escape and repair

Unowned AI crew stop and leave a burning tank through legal exits, then walk clear of its ammunition. Human and reconnect-reserved soldiers retain control of their own stations. Burning tanks reject new boarding and station changes while allowing a stopped safe exit. **J**, **K**, **L**, **O**, **U**, **1–4** and **Q** retain their rebindable crew functions.

Hold **Aid** beside a stopped tank to work on the component named in the prompt. Extinguishing takes **four seconds**; each component repair takes **six seconds**. Putting out a fire and repairing the engine are separate jobs. Repair progress resets when the component changes, and repairs never restore hull health or replenish ammunition. A repaired cannon requires a fresh trigger release before firing. The compact fault label stays visible even in Expert guidance; Crew shows the individual faults and next repair.

Mission-ending destruction gets a bounded eight-second visual and sound continuation. This presentation does not advance the world, apply extra damage or change the mission outcome. Menu, pause, focus and sound controls retain their normal cancellation behavior.

### Co-op and verification

Co-op **protocol 16** shares public component health, repair identity and stable damage-event IDs. Fire deadlines, burst budgets, AI routes and targets remain private. Repeated snapshots do not replay the same damage effect or sound. Refresh both players' tabs for this version.

Focused checks cover real projectile hits, component independence, mounted optics and shared sight, legal AI bailout, human/reconnect ownership, one-component repairs, finite cookoff damage and physical cover, direct detonation versus inert wrecks, snapshot reconstruction, held-trigger recovery and terminal presentation. All four large battlefields complete under Standard combat using normal controls, finite ammunition, component repairs and casualty aid. Native Canvas views are inspected at 1280 × 720 and 2560 × 1440; these are visual checks, not physical-phone performance measurements. The release gates pass **871/871 tests** overall, **837/837** in the frontend build and **464/464** on the authoritative server; these suites overlap. A real two-client WebSocket check passes physical driving, finite cannon fire, ownership, reconnect and fresh-trigger behavior under protocol 16. Results are recorded in `public/release.json`.

## Crew regrouping and keyboard controls: version 1.25.1

Mounted crew now have a complete return to infantry duty. When the player leaves a stopped vehicle and walks away on a foot task, a lone AI crewman can dismount through a clear hatch and rejoin. Infantry and rescued people follow the active foot group instead of waiting beside a parked, mounted AI commander. An explicit **Regroup / Ready** call can recall a full AI crew for infantry work; a complete crew otherwise stays aboard to provide cover. Vehicle Hold remains deliberate, and human or reconnect-reserved stations remain protected. A required item stays with its actual carrier; an AI carrying it aboard can dismount and walk to the handover when the foot team reaches the receiving point.

### Crew controls

| Action | Default key |
| --- | --- |
| Board / dismount | **J** |
| Driver station or its current AI occupant | **K** |
| Gunner station or its current AI occupant | **L** |
| AI driver Hold / Follow route | **O** |
| Expand / collapse crew controls | **U** |
| Select the four original soldiers | **1–4** |
| Regroup / Ready; contextually Regroup crew | **Q** |

The new actions use the existing two-slot rebinding under **Settings → Aim & controls → Vehicle crew**. Saved custom controls retain priority, and button hints reflect rebound keys. Clicking the companion checkbox no longer prevents gameplay shortcuts from working. Bringing an approaching companion makes that soldier walk to the stopped vehicle and board through the normal physical checks; no extra actor or remote boarding is created.

### What completes a point

Foot recovery, delivery, recon and rescue use an eligible soldier on foot. The tank's drive and cover stages require the appropriate crew and vehicle position. Final extraction requires the actual vehicle at its pickup marker and every surviving squad member nearby; **mounted soldiers count**. Pine Line also needs its living, treated forester. Progress now separates the tank's arrival from the squad count, shows how many are counted aboard and names missing soldiers.

The return trip also fixes two physical navigation stalls: squad spacing no longer pushes followers off a clear doorway path, and vehicle clearance is reciprocal for hulls at different angles. The new regressions exercise the five crew missions through normal movement and station actions, item delivery after switching soldiers, physical companion boarding, held and reserved crews, foot-team and survivor following, and extraction with two aboard and two on foot. Existing complete mission and combat checks remain release gates. Version 1.25.1 passes **820/820 tests** overall, **786/786** in the frontend build and **446/446** on the authoritative server; these suites overlap. A real two-client WebSocket check also passes driving, finite cannon fire, ownership, reconnect and fresh-trigger behavior. Protocol **15** is unchanged.

## Larger battlefields and tank crews: version 1.25.0

Choose **Large battlefields · Tank crews** in the briefing to jump to the new operations. Each map is **4,800 × 3,800 world units**, or **600 × 475 displayed game metres**: twice the previous width and height, and four times the area. The existing fifteen missions keep their authored sizes and identities. These are fictional combined-arms scenarios, with terrain and tasks designed around infantry working alongside armor.

| Operation | Terrain and routes | Infantry and armor tasks |
| --- | --- | --- |
| Hedgerow | Thick hedges, crop fields, orchards, farm lanes and a village junction | Search the farmstead, scout the next lane, deliver liaison papers to release a second tank, then cover the village approach |
| Pine Line | Dense forest copses, crosscut trails, connected clearings and a winding logging road | Restore the cabin radio, bring a second tank forward, rescue a wounded forester and protect the slower group on the way to the mill |
| River Hammer | A broad river, one tank causeway and two narrow infantry footbridges | Recover the engineer report, bring friendly armor to the west bank, establish a bridgehead and deliver the report to the far-bank relay |
| Iron Junction | Ruined blocks, workshops, freight cars, rail crossings and service avenues | Recover a power unit on foot, restore the signal to release allied armor, scout the avenue and cover the terminal push |

Each battlefield includes **four physical tanks**: a crewable squad tank, a separate allied support tank, and two hostile tanks on authored routes. Support advances when its mission task is completed. Water, hedges, dense copses, walls and freight cars affect movement and fire; the narrow river bridges admit infantry while excluding the full tank hull. Objective parking, turning circles and real hatch exits are checked against those same obstacles.

### Crew the tank or fight beside it

Board with two of the original four soldiers. Play as driver with an AI gunner, gunner with an AI driver, or split the two stations with a co-op partner. You can also switch to a soldier on foot and leave both original crew members under AI control. The AI driver follows the current objective route, parks for infantry tasks and accepts Hold / Follow route. Empty stations remain empty, and every soldier keeps their own health and equipment.

The human tank gunner uses the ordinary aim/fire controls for a **finite cannon with a six-second reload**. The HUD shows shells and reload progress. An AI tank gunner chooses cannon targets and uses the mounted machine gun against suitable infantry. The APC in Motor Pool retains its mounted MG. The new tanks have stronger frontal protection and more vulnerable sides and rear; side hits can damage their tracks. Hull damage persists, mobility repair does not replenish health or ammunition, and losing a required squad tank fails its operation.

### Larger-world simulation and rendering

Navigation grids, movement limits, cover searches, grenade targets and projectile retirement now follow each mission's actual dimensions. Co-op **protocol 15** supports aiming and actions across the expanded maps while keeping navigation, routes and AI targeting private on the authority. Both clients must refresh after the update.

Map textures remain bounded at the previous **2,400 × 1,900** pixel budget rather than scaling memory with world area. Viewport cropping scales correctly; soldiers, hulls, aiming and collision retain full world precision. The four environments have distinct terrain, building treatments and named map landmarks. These changes do not increase the co-op player count: CHALK still has two human seats in the same four-person squad.

### Verification

The release gates cover older missions, the expanded map boundaries, all authored tank routes and turning hulls, reachable infantry objectives, both bridge widths, finite cannon ammunition and damage, co-op reconstruction and bounded rendering. Complete mission drivers use real movement, boarding, dismounting and interaction; quiet traversal checks are separate from normal Standard combat checks. Native Canvas renders were inspected at 1280 × 720 and 2560 × 1440. The final gates pass **780/780 tests** overall, **747/747** in the frontend build and **420/420** on the authoritative server; these suites overlap. A real two-client WebSocket check verifies tank stations, movement, finite cannon fire, expanded coordinates and reconnect with the same soldier and reload. Details are recorded in `public/release.json`; these checks do not establish physical-phone performance.

The current authoring contract is in [Vehicle crew](docs/vehicle-crew.md). The release notes below describe earlier versions.

## Playable APC crew: version 1.24.0

**Motor Pool** puts two of the existing four soldiers into a generic APC. Board as driver or gunner, bring a named nearby AI companion or let a co-op partner take the other seat, then drive and cover a workshop. Dismount to recover a replacement component inside, carry it back to repair the carrier, and extract with the vehicle and every surviving soldier. The carrier is damageable throughout; destroying it fails the mission clearly. The other two squad members remain on foot.

### Controls and mobile UI

On mobile the existing **Gear** dock becomes **Board** near the APC and **Crew** while mounted. The smaller left stick drives; releasing it brakes and pulling behind the hull reverses. At the gunner station, the larger right stick aims and fires at the existing outer threshold; its aim-only region is unchanged. The gunner cannot steer and the driver cannot fire. Crew includes stopped dismount, station selection and Hold here / Follow route for an AI driver. There is no permanent mobile crew roster or added fire button.

Desktop uses the existing movement and mouse aiming controls with a contextual Crew panel. Select an occupied AI station to control that soldier, or choose another soldier through the usual roster/shortcuts. Boarding, station changes, dismounting and reconnect clear stale inputs and require released fire before a new shot. The normal carried inventory, optics and grenade controls return on foot without replenishing supplies.

### Physical crew and combat

Stations contain original actors, preserving identity, health, equipment and squad command. No empty seat drives or fires, no remote companion teleports aboard, and no disconnect creates replacement crew. The full hull collides with walls, water, vehicles, people and casualties. Safe side/rear exits are checked against those same obstacles. The mounted MG has finite ammunition, a turning turret, physical projectiles and ordinary cover/damage/sound rules. Explosive hull hits injure actual occupants; wreck ejection preserves injuries and requires legal geometry.

The controlled hull is outlined and shows a forward marker and station label. The HUD separates soldier health from driver hull condition or gunner ammunition. The engine follows actual driver occupancy; existing track and turret audio follows physical movement.

### Co-op and rollout

Protocol **14** authenticates vehicle actions, rejects stale or forged requests, deduplicates transitions and anchors rendered crew to the interpolated vehicle. Disconnect hands the same reserved actor to AI; reconnect returns to that actor and station. Solo human-driver/AI-gunner, solo human-gunner/AI-driver and two-human station play share the same simulation.

Only Motor Pool opts into crew control in this release. Existing required convoys remain on their verified AI routes. The shared authoring contract and backport gates are documented in [Vehicle crew](docs/vehicle-crew.md). Named Abrams/Bradley vehicles, commander/spotter stations and competitive squad-versus-squad play remain future work.

### Validation

The frozen release passes **746/746 tests** overall, **713/713** in the frontend build and **392/392** in the server gate (these suites overlap). Browser checks cover 375 × 667 portrait, 812 × 375 landscape and 1024 × 768 desktop CSS viewports. Release details are recorded in `public/release.json`. New tests cover the actual input handlers, physical driving and gunfire, hatch geometry, crew injury, a full mission with ordinary controls and normal combat, and two real network clients including ownership, disconnect and reconnect. Browser viewport checks do not replace physical-phone multitouch or speaker/headphone playtesting.

## Scope, explosions and armor sound: version 1.23.0

### Longer, smoother scoped aim

**Settings → Aim & controls** now has independent **Scoped sensitivity** (10–200%, default **50%**), **Scope smoothing** (0–300 ms, default **120 ms**) and **Scoped viewing distance** (25–225 game metres, default **150 m**). Desktop cursor motion changes the scoped bearing and distance; the right mobile stick steers the scope while retaining its existing deliberate outer firing ring. Camera and reticle move together. Fire and scoped pings use the displayed world target on both input types, including the frame in which the soldier moves. Zoom still offers **2× / 4× / 6×** and preserves the aimed point.

The playable squad's sniper projectile range is now **2,400 world units**, with scoped daylight sight reaching **1,800 / 2,200 / 2,400** units at 2× / 4× / 6×. Night reach is **1,400 / 1,700 / 2,000**. Eight world units equal one displayed game metre; these are fictional balance distances. Enemy sniper range and acquisition are unchanged. Walls, hulls, smoke, flash blindness and the narrower high-power sight cone remain effective. The scoped ray stops at the district edge without changing bearing; turning inland restores the requested range. This prevents empty off-map views and co-op aim-coordinate clipping.

### Wider visual controls

| Setting | Range |
| --- | --- |
| Desktop camera zoom | 50–200% |
| Mobile camera zoom | 45–160% |
| Look toward aim | 0–200% |
| Crosshair size | 50–300% |
| Desktop panel size | 65–180% |
| Mobile HUD size | 65–150% |
| Left stick size | 40–160% |
| Right stick size | 60–250% |
| Battlefield brightness | 60–160% |
| Battlefield contrast | 60–180% |
| Explosion effects | 0–150% |

Render resolution adds 50%, 125% and 150% choices alongside Auto, 75% and 100%, retaining bounded render buffers. Brightness/contrast affect the battlefield canvas; HUD readability and actual sight rules remain separate. Fog density retains its full 0–100% range and original **25%** default. Ordinary camera, stick and HUD defaults remain unchanged. Large desktop panels and sticks fit available screen space without rewriting the saved preference. Mobile Gear placement reserves the real weapon/status height, including the 44-pixel scope-power button.

### Blast presentation and wall strikes

Real frag, launcher, rocket and tank-shell detonations now drive a brief warm core and pressure front, then expanding dust, lingering smoke and flying fragments. Wall strikes use the actual contact position, material and outward normal captured before breach geometry changes. Canonical wall openings gain persistent seeded rubble; a non-breaching frag still produces a surface impact without becoming a masonry-demolition weapon.

Cosmetic smoke does not become tactical smoke or alter damage, cover, collision or simulation randomness. Effects require a visible origin and keep the existing sight, wall, roof and smoke gates. Event IDs prevent repeated co-op snapshots from replaying an explosion. Active blasts are capped at ten, or six in Performance mode, with lower particle budgets in that mode. Reduced motion suppresses added blast flashes and flying chips. **Settings → Video → Explosion effects** adjusts presentation independently of combat.

### Nearby shots and armored vehicles

**Settings → Audio → Nearby gunfire** defaults to **200% of the previous direct report level** and ranges from 50–300%. Own fire and shots within 80 world units receive the full boost, which smoothly returns to the original mix by 480 units. Distant reports and reflection feeds retain their previous levels and processing. The existing limiter and voice budgets remain; the numerical gain is not a claim of twice the perceived loudness.

**Armored vehicles** has its own 0–100% slider, defaulting to 100%. Tanks and APCs have distinct cached engine beds, movement-driven tracks and turret servos. At most two known nearby hulls contribute, with up to three mechanical layers each. Movement uses authoritative pose changes and simulation timestamps, preserving continuity between co-op snapshots and stopping stale motion. Wrecks and unknown enemy vehicles do not create these loops. Tanks/APCs replace their generic engine bed; trucks retain it. Actual cannon shots have a deeper pressure/recoil body and mechanical tail, and hull strikes produce material resonance within the established impact/voice limits. Pause, mute, removal and transport resets clear the appropriate sounds.

### Tank status

In version 1.23, armor was **AI-operated**. Existing vehicles have solid moving hulls, independent turrets, finite ammunition, physical shells, weapon-dependent damage, mobility failures, six-second mobility repairs, wreck cover and commander's Hold armor / Resume route orders. Night Relief has friendly APCs; Breakwater and Gatehouse have friendly tanks; Split Channel has a hostile tank; Freight Line has a recovery carrier and hostile tank. Cordon and Dead Engine use trucks. These scenarios share the same vehicle foundation.

Named **Abrams / Bradley** chassis and a **commander/spotter** station remain proposals in [Combined-arms roles](docs/combined-arms-roles.md). They are not offered as empty loadouts. Version 1.24 now supplies a generic APC with driver/gunner stations; see the current release section above. Competitive squad play remains [design only](docs/squad-versus-squad-design.md).

### Validation

The version 1.23 suite passed **705/705 tests**; its frontend build passed syntax checks and **678/678 tests**; its authoritative server gate passed **365/365 tests** (these suites overlap). Release validation is recorded in `public/release.json`. Automated coverage exercises the actual input handlers, target/camera transforms, long-range physical projectile hits and cover, event visibility/deduplication, settings migration and slider endpoints, audio routing/budgets and repeated co-op snapshots. Browser layout checks include 375 × 667 portrait, 812 × 375 landscape and 1024 × 768 desktop, including enlarged panels and scoped Gear placement. A 1280 × 720 preview also verified an actual launcher wall strike and the persistent breach rubble through ordinary Gear controls. Physical-phone multitouch and speaker/headphone listening remain outside these checks.

## Specialist loadouts and optics: version 1.22.0

**Squad loadouts** now offers eight roles for each of the four named soldiers. The new anti-tank and night kits share the existing solo/co-op role configuration and inventory. Command still belongs to Hale independently of his kit. These are fictional balance profiles, not simulations of the real-world equipment's performance.

### Sniper

Raise the scope with **B** (or the rebound Optics / night vision action), the equipment selector, or **Gear → Scope** on mobile. The scope now magnifies the actual world at **2×, 4×, or 6×**. Scroll while scoped to change power; **hold V + scroll** still takes priority for equipment selection. Lowering the scope restores normal wheel zoom and the saved ordinary camera setting. Mobile shows a 44-pixel magnification button only while scoped; tap it to cycle power, and use the existing right stick to aim/fire. Changing power keeps the aimed world point under the reticle through the zoom transition, while ordinary desktop pointer aiming remains free.

The reticle reports magnification, distance to the aimed ground point, and the authoritative **MOVING / SETTLING / STEADY / RELOADING** state. **BLOCKED** and a visible obstruction marker warn when cover stops the shot. It is not a target lock. Stationary aim settles; moving, turning quickly, changing power, reloading, or firing disturbs precision. Suppression prevents perfect steadiness. The five-round rifle has limited reserves, a slow shot cycle, poor moving/unscoped accuracy, and lower health/mobility than a rifleman. Higher power narrows the observation cone; walls, smoke, night range and flash blindness still apply. A small origin bearing helps when the scoped view leaves the soldier offscreen.

### Anti-tank

The **Anti-tank** loadout carries a carbine and **two rockets**, with slower movement and less rifle reserve ammunition. Rockets are physical projectiles that stop at the first obstruction; their blast respects cover and can harm friendly troops and vehicles. A direct hit can disable a tank's mobility, and multiple hits can destroy it. The launcher has a 4.6-second shot interval and no automatic ammunition refill. AI specialists use their finite rockets only against hostile armor with a clear firing lane and a safe blast area.

On desktop, equip **Rocket launcher** through the held equipment selector, then use a fresh Fire press for each rocket. On mobile, **Gear → Rocket** equips it without firing; aim with the right stick and cross the outer firing ring to launch once. The thumb must actually move inward or release before another launch. Suppressed firing during Aid/throwing does not rearm the launcher. Gear returns to the carbine. An empty launcher stays selected, so a held trigger never unexpectedly becomes rifle fire.

The launch has a separate cached ignition/exhaust sound. Its visible body and short exhaust stay on the actual projectile path and obey the usual visibility gates.

### Night specialist

The **Night specialist** carries a compact 24-round carbine and goggles, trading weapon range, reserve ammunition and peripheral awareness for useful directional night sight. Use **B**, the goggles in the equipment selector, or **Gear → NVG**. Selecting the goggles does not toggle them until used. Once on, they stay on when returning to the carbine. They have no daytime sight advantage and do not grant thermal vision, stealth, or wall penetration.

At night, their forward sight reaches farther while peripheral sight is narrower. The green light gain uses the operator's existing sight polygon, clipped by walls, vehicles and smoke; actors still pass normal visibility checks. Flash blindness remains effective. AI night specialists use their goggles automatically on night missions.

### Future crew and opposing teams

Player-operated Abrams/Bradley vehicles and competitive play remain **design proposals**. No empty driver, gunner or spotter classes are offered in the live selector. The [crew design](docs/combined-arms-roles.md) defines driver/engineer, gunner and commander/spotter stations, existing squad actors as occupants, AI filling assigned living crew, safe boarding/exiting, and separate chassis identities. The [two-sided battle design](docs/squad-versus-squad-design.md) uses route pressure, finite NPC fireteams/reserves, a relay side objective, and contested recovery/extraction. It also specifies team-specific visibility/audio filtering before competitive deployment.

### Freight Line opening and reconnaissance

The disabled carrier now starts behind real warehouse cover instead of in the hostile patrol’s opening cannon lane. It remains vulnerable to damage and crosses the inner lane after repair. Reconnaissance can inspect the visible near face of a vehicle or wreck occupying the observation point. If a wreck blocks the authored viewpoint, an AI leader seeks a nearby reachable vantage with genuine line of sight; smoke and walls still prevent observation.

### Validation

Protocol **13** carries bounded scope power, desired night vision and latched rocket input. Clients must refresh together. Combat, inventory and precision stay authoritative. Regression coverage includes real projectiles/armor impacts, sight clipping and flash blindness, loadout migration, co-op input backpressure/cancellation, scope camera transforms, and production mobile/desktop input handlers. The final full suite passes **665/665 tests**; the frontend build passes syntax checks and **638/638 tests**, and the authoritative server gate passes **359/359 tests** (these suites overlap). Browser checks covered 375 × 667 portrait, 812 × 375 landscape and 1280 × 720 desktop, including magnification, normal wheel zoom after lowering the scope, NVG and safe mobile rocket selection. Physical-phone and speaker/headphone playtesting remain outside these checks.

## Desktop equipment and camera controls: version 1.21.0

Hold **V** to open carried equipment beside the controlled soldier. Scroll down or up to preview the next or previous available item, then release V to equip it. **Left mouse** fires or uses the selected item: hold for a primary weapon, scoped rifle or medical assistance; press once for a grenade, launcher round or binocular toggle. Equipping binoculars or the scope raises the view. **Esc** cancels the preview. Movement remains available while selecting, but firing, throwing, reloading and interaction are suppressed. Closing the selector never uses an item, and a trigger held during selection must be released before it can use the newly equipped item.

The selector uses each soldier's actual role and remaining inventory: primary weapon, frag/flash/smoke grenades, medical supplies, the grenadier's 40 mm launcher and binoculars, or the sniper's scope. Empty entries remain visible and deliberate scrolling skips them. Spending the last item leaves that empty item selected; it never silently changes to a gun or another explosive. Sidearms, rocket launchers, flare guns and a separate rifle grenade are not implemented in this release. Medical use follows the existing contextual assistance rules; the dedicated Help / interact binding remains available even without supplies.

**Settings → Aim & controls → Equipment selector** changes the held key or mouse button, including an alternate binding. Saved bindings for the former immediate launcher action migrate to this selector, preserving custom and explicitly unbound choices. Help and the popup display the current binding. The previous grenade and optics shortcuts remain available, and touch controls keep their existing Gear interaction. Co-op retains protocol 12: the selected item maps to existing authoritative actions, and opening or cancelling the selector explicitly clears queued projectile inputs.

Scroll **up** over the battlefield to zoom in and **down** to zoom out. The wheel changes the existing desktop camera setting in 5% steps between 80% and 140%, using the camera's existing smooth follow of the controlled soldier and HUD-clearance safeguard. Switching soldiers keeps the chosen zoom. Fine trackpad deltas accumulate; pixel, line and page wheel devices share the same direction. Reversing at either limit responds immediately.

While the equipment key is held, the wheel selects equipment and leaves zoom unchanged. Otherwise the Settings → Video slider and percentage stay synchronized with wheel zoom. Preference writes are debounced during a zoom burst and flushed when leaving or hiding the page. Wheel input leaves menus, modal dialogs, the overview map, destination/ping placement and touch controls alone; browser shortcut chords and horizontal scrolling are not consumed. Zoom follows the controlled soldier, does not change aim coordinates, and does not rebuild HUD layout or clear held gameplay input.

Validation: the frontend build passes syntax checks and **600 tests**, including **9 equipment-model tests**, **11 production equipment-control integration tests**, **15 desktop pointer/wheel tests**, **13 mobile-control tests**, and **55 renderer tests**. The controls tests execute the shipped event listeners and frame-input mapping with simulated event surfaces; the camera checks use the production renderer with a stub Canvas context at 1280 × 720 and 2560 × 1440. These automated checks do not constitute physical-device or hardware performance measurements.

## Desktop visibility: version 1.20.1

During desktop mission play, routine HUD backgrounds use a 14% tint. Hovering a panel restores a 96% background; keyboard focus does the same. Text and health/ammunition bars retain their opacity and gain a small shadow. Casualty cards, urgent warnings, the introduction, and opened radio decisions remain readable without hovering. Pause screens, settings, the overview map and touch controls retain their existing presentation. Reduced motion disables the short color transition.

Hover uses the panels' cached screen rectangles, so passive HUD space still passes aiming, firing and ground orders to the battlefield. Only the existing buttons intercept clicks. The map-edge camera safeguard also considers nearby living squadmates, including downed soldiers, with bounded extra framing and a controlled-soldier fallback when the formation cannot fit. Distant or lost squad members do not pull the view away. Prepared frames keep the same camera transform used for mouse aiming.

Validation: the frontend build passes syntax checks and **561 tests**, including **53 renderer tests**. Camera regressions exercise the actual four-soldier Cordon insertion with every selected soldier at **1280 × 720** and **2560 × 1440**, bounded framing, casualty inclusion, distant-member exclusion, no camera drift, and unchanged prepared-frame mouse mapping. These automated camera checks use a stub Canvas context rather than a browser screenshot or hardware performance measurement.

## Roles, armor and four new operations: version 1.20

### Build the four-person squad

Open **Squad loadouts** in the briefing to choose any of six roles for Hale, Mercer, Ames and Webb. The co-op host makes the same choices before deployment. Soldier identity and command stay separate: Hale can carry a sniper rifle and still command; changing controlled soldiers never refills their ammunition or supplies. Defaults remain rifleman, grenadier, medic and machine gunner.

| Role | Capability | Cost |
| --- | --- | --- |
| Rifleman | Mobile carbine and a flexible general-purpose loadout | No launcher, scope or medical specialization |
| Grenadier | Four launcher rounds and directional binoculars | Slower movement; binocular observation blocks firing |
| Medic | Six medical supplies and faster casualty recovery | Gives up a heavy weapon or long-range specialist |
| Machine gunner | 100-round belt and sustained covering fire | Long reload and reduced mobility |
| Sniper | Five-shot scoped rifle, long reach and precise stationary scoped fire | Slow cycling, little reserve ammunition, lower health/mobility and poor moving/hip accuracy |
| Armored assault | 60-round automatic weapon, extra health and reduced bullet damage | Much slower movement, shorter practical range and a long reload; blast damage bypasses its bullet protection |

Armored assault is the infantry “tank” role. Actual tanks are separate AI-operated vehicles. On mobile, **Gear → Scope** uses the existing observation control; the sniper can still fire with the deliberate outer-ring gesture. Binoculars retain their firing block. The independent left/right stick sizes and compact mobile HUD from 1.19 remain.

### More activity with finite forces

The new **Atlas** group adds three independent friendlies, including a medic who can assist other groups. A second hostile cell can leave connected building interiors and move to its own street assignment. Their staggered departures let patrols, defenders and the playable squad meet as their routes intersect. They use real ammunition, cover, movement, projectiles and casualty aid.

The field-system ceiling is eight ordinary friendlies, or eleven including Relief; up to nine hostiles share the normal enemy budget. Total living enemy caps are 13/19/23 for Story/Standard/Veteran, with separate weighted weapon limits. These are limits, not a promise to fill every slot on every seed. Reinforcements are finite authored groups. Cordon and the four new operations can have a safe, reachable three-person Relief reserve. Existing casualty recovery, finite supplies, withdrawal and support requests remain relevant; friendlies do not gain invulnerability.

Enemy contact and advance calls are rare, nonverbal sounds from actual alert soldiers. Individual, group and global cooldowns prevent a constant chorus. Tank cannons have a distinct report and mounted machine guns use the support-weapon sound treatment. These events use the established distance, travel-delay, cover and reflection rules, including fights elsewhere in the district. An unseen blast may be heard without drawing a blast behind a wall. Voice and pending-arrival limits remain bounded. The two reused enemy-call recordings are credited in `public/audio/CREDITS.txt`; no new spoken-language dialogue is claimed.

### Adjustable fog

**Settings → Video → Fog of war density** runs from 0% to 100%. **25% · Original** is the default and exactly restores the original light overlay. Higher values make unseen ground darker. Zero removes the cosmetic terrain overlay while leaving actual shared sight, hidden actors, walls, smoke, vehicle occlusion and night lighting active. The setting applies immediately, including while paused, without clearing explored terrain.

### Four distinct maps

| Operation | Layout | Armor and objectives |
| --- | --- | --- |
| Breakwater | L-shaped waterfront, quay and warehouse yards | Restore a beacon route and work with a friendly tank supporting the approach |
| Split Channel | A channel with three separated crossings | Reconnaissance and a stranded team, with an enemy tank covering the causeway and other approaches available |
| Gatehouse | Connected courtyards inside a perimeter avenue | Recover isolated people while friendly armor provides cover on the wider outer route |
| Freight Line | Nighttime freight yard with parallel warehouses and rail lanes | Retrieve a replacement drive assembly, repair and escort a carrier, and avoid a hostile armor patrol |

The four original campaign chapters and six earlier side operations remain available, for 14 missions total. The new scenarios stay outside chronological campaign continuation. They use authored terrain, water boundaries, doorways, navigation, civilian/field routes and objective anchors, rather than another rearrangement of the old street grid.

### Physical armor

Tank, APC and truck hulls stop people and shots, move only where the full vehicle fits, and stop for living people. AI pedestrians clear active lanes, and squad followers route around stopped columns. Turrets turn independently; cannons have visible preparation, bounded cadence, physical shells, finite ammunition and safety checks for exposed friendlies/civilians. Small arms do little or no damage to heavy armor. Explosives can disable mobility; a nearby soldier can perform a six-second mobility repair, while scenario-specific component/restart work remains required. Repairs do not restore hull health. Wrecks remain cover, and destroying a required convoy vehicle fails the mission clearly.

The commander can **Hold armor** or **Resume route** through the existing squad-orders panel once the mission permits movement. These vehicles are not player-driven. Older convoy vehicles share the new collision, damage and repair foundation; independent tanks are placed only in scenarios with authored routes and suitable space.

The role, field-AI, fog, sound, collision and network systems are shared across missions. New mission authors use the same contracts and completion checks described in [Mission authoring](docs/mission-authoring.md). Co-op protocol **12** carries validated compositions, stable command identity and only permitted public armor state; private routes and targeting remain on the authority.

### Competitive multiplayer remains a proposal

[Squad versus squad design](docs/squad-versus-squad-design.md) outlines two four-soldier squads, one or two humans per side, a short contested-case/extraction round, and separate server-authoritative team sight. It identifies loadout balance, finite casualty recovery, touch/mouse fairness, hidden audio information and reconnect behavior as prototype gates. Tanks are deferred from the first competitive experiment. This release does not implement a competitive mode or add network seats.

Version 1.20 validation: **585 full-suite tests**, **558 frontend build tests**, and **334 authoritative server tests** pass (the suites overlap). Objective-completion drivers use ordinary movement and interaction with combat disabled; separate tests cover firing, damage, combat AI and sight. The release record is in `public/release.json`. Browser checks cover 375 × 667 portrait, 812 × 375 landscape and 1280 × 720 desktop, including loadouts, scope controls, armor orders and fog extremes. Automated tests exercise real mission movement, co-op authority, collision, sight and audio-event rules. Physical-phone multitouch, mobile Safari and subjective speaker/headphone balance still require device playtesting.

## Independent mobile stick sizes: version 1.19

The movement stick now defaults to **80%** size and the aiming stick to **150%**, relative to the former 100 px circle. **Settings → Aim & controls** has independent **Left stick size** (60–120%) and **Right stick size** (100–200%) sliders alongside **Distance to fire**. Existing saved preferences gain the new defaults without changing previous aim, HUD, camera or mission settings.

The right stick changes actual thumb travel as well as appearance: at the default 150 px diameter, firing starts at 44.88 px of displacement with the existing 88% threshold. The left stick retains a padded pickup area and both sticks still begin neutral at the actual touchdown. Size changes release both gestures before applying new geometry. Narrow screens fit the controls to available space while preserving the saved size preferences; portrait uses a vertical Squad/Gear dock in the gap, and landscape keeps a horizontal dock. Reload, Regroup, equipment, Assist and panels move with the resolved geometry.

Version 1.19 validation: **493 full-suite tests**, **466 frontend build tests**, and **253 authoritative server tests** pass (the suites overlap). Browser checks exercised **375 × 667 portrait** and **812 × 375 landscape** at defaults and maximum stick preferences, including roster and equipment panels. Geometry tests cover narrower portrait viewports and notched landscape safe areas. Physical-phone calibration remains untested.

## Minimal mobile HUD and deliberate aiming: version 1.18

Mobile soldier cards now live in **Squad** / **Radio**, alongside orders, pings and relief support. They no longer occupy the top of the battlefield. The same roster remains permanently visible on desktop, and switching touch controls restores it to the correct location. The mobile panel remains available when the current soldier is wounded, so a standing, unclaimed soldier can still be selected. Current health and ammunition stay visible in a small equipment panel; objective details expand on demand and radio messages remain transient.

**Regroup** has a dedicated compact button beside Reload. It becomes **Ready** when following the leader. Leaders can still tap visible battlefield ground to move the squad immediately; the overview map and explicit Ping command continue to mark locations without changing orders. The two thumbsticks retain their existing footprints and actual-touch pickup origins.

The right stick keeps its 12% aiming dead zone. Firing now starts at 88% of travel rather than 56%, with a visible boundary and distinct AIM / FIRE feedback. After firing starts, easing back below 78% stops it; the gap prevents small thumb movements from repeatedly switching the trigger. **Settings → Aim & controls → Distance to fire** adjusts the start point from 72% to 96% and is saved independently of HUD size and desktop preferences. Releasing or cancelling the gesture, opening a blocking panel, changing soldiers or resizing clears the held input. No separate fire button or extra finger is required.

Version 1.18 validation: **485 full-suite tests**, **458 frontend build tests**, and **253 authoritative server tests** pass (the suites overlap). Browser layout checks covered **375 × 667 portrait**, **812 × 375 landscape**, and **1280 × 720 desktop**, including the compact roster tray, role switching, direct Ready control, saved firing-distance setting, and restoration of the desktop roster. Automated tests execute the shipped gesture handlers with independent pointers and verify hysteresis, release/cancel, blocked input, resize, and role-aware commands. Physical-phone multitouch and mobile Safari remain untested.

## Reserve staging repair: version 1.17.1

Relief starts at real rear-western positions selected for free space, separation from the opening defenders, no unobstructed hostile firing exposure, and a navigable route out. The actors, home posts, staging point, and return route use those same selected positions. The reserve can be visible near CHALK at the start through the ordinary sight rules. It remains vulnerable once the operation develops. This fixes layouts where the backup team became unavailable within the first few seconds. A repeated 24-seed, 15-second Standard Cordon opening check went from three early unavailable reserves to zero; this is an opening-availability check, not a full-mission survival result. Mobile help now names **Radio** when following Hale and describes explicit Move targeting correctly.

Version 1.17.1 validation: **475 full-suite tests**, **448 frontend build tests**, and **250 authoritative server tests** pass (the suites overlap). A separate initial-placement check found all three reserve members present across 66 combinations of seed and difficulty. The opening fire observation keeps all initial combatants durable so NPC casualties cannot truncate its firing checks; the original shot thresholds and separate exact firing-cadence tests remain intact.

## Support and gunplay: version 1.17

**Cordon** now has a three-person **Relief** detachment, including a medic, stationed in the western staging area. This brings that operation to eight independent friendlies; the other missions retain five. Open **Squad** on mobile (**Radio** when following Hale) or use the desktop orders panel, choose **Request support here**, and select a location on the map. Relief physically travels to a reachable position near the request, covers the area and helps nearby wounded, then returns to staging. One support deployment is available for the operation; a friendly squad's emergency request can claim the same reserve. Reports describe acceptance, delay, arrival, withdrawal and completion. Eligibility depends on the detachment's actual health and available people. Ordinary pings continue to leave orders unchanged.

Independent friendly casualties now have a 70-second recovery opportunity. A suitable buddy can approach under cover and use a finite medical supply; the player can hold **Assist** near a visible wounded ally. Treatment takes three seconds for a medic or 4.5 seconds for another soldier, restores partial health, and sends the recovered ally back with their group. Each group has a limited smoke opportunity for casualty aid: a real canister travels, collides and waits for its fuse before creating the shared smoke obstruction. Supplies do not replenish automatically. These soldiers remain separate from the four playable squad members and the extraction requirements.

Friendly groups reconsider their assignment after critical wounds, casualties or sustained suppression. Fallback selection checks reachable cover and previously reached stops against recent known threats. Groups can bandage, regroup and resume, or return to an on-map staging position. Raven finishes one route check and returns instead of repeating it indefinitely. Later enemy placement also respects independent allies' occupied positions and unobstructed sight. Neither this placement rule nor support reports grants player vision; co-op exposes only visible allied actors and a compact public support status.

**Gunplay visuals** use actual shot, projectile, impact and victim-hit events. Weapon families have distinct flashes and brief shoulder recoil; short tapered streaks stay within actual projectile travel. Concrete chips, metal sparks, wood splinters and softer dust use the struck surface and direction. Small casing and powder effects have fixed budgets and short lifetimes. Effects respect current sight, smoke, walls and roofs, and repeated co-op packets cannot replay them. Reduce motion retains quieter muzzle and impact information while suppressing the added weapon/body animation, casings and powder motion. This is presentation feedback: mobile aim/fire mapping, thumbstick pickup and desktop aiming are unchanged.

**Gunfire audio** retains the existing credited recordings and applies broad playback EQ to distinguish weapon families. Continuing automatic rounds retain their recorded attacks and duration, with restrained gain and reflection-feed changes to limit buildup. Own fire and close incoming reports receive priority when several groups fight. Actual supersonic near passes retain their collision-derived timing and gain a clearer lateral cue. Cached procedural surface contacts distinguish concrete, stone, metal, wood and rubber, with a legacy body-contact fallback; each contact uses one bounded voice. These effects do not add projectile ricochet physics. Source timestamps, distance propagation, obstruction and existing room/street responses remain in use. No new recorded material is introduced; attribution and processing notes remain in `public/audio/CREDITS.txt`.

Bounded visual checks used the production renderer and actual simulation-derived rifle/concrete and SAW/metal contacts at **390 × 844**, **844 × 390** and **2560 × 1440**, plus a magnified inspection crop. The backend was a native Canvas2D CPU rasterizer. These establish rendered appearance, not physical-phone behavior or hardware frame rates. Automated coverage includes effect bounds and expiry, visibility clipping, unchanged aim coordinates, finite aid and support, actual smoke flight/fuse, and solo/co-op consistency.

Version 1.17 validation: **474 full-suite tests**, **447 frontend build tests**, and **249 authoritative server tests** pass (the suites overlap). Browser layout checks exercised the support tray and map targeting at 375 × 667 portrait and 844 × 390 landscape; duplicate map instructions were removed. Protocol **11** carries the finite support request and public report and requires both clients and the service to update together. Physical-phone multitouch, frame rate, and speaker/headphone balance remain separate checks.

## Mobile HUD repair: version 1.16.1

A portrait-only CSS regression in 1.16 placed both visible thumbsticks 50 CSS pixels above and to the left of their touch pads. The old phone media rule and the new shared touch rule each applied centering. The redundant rule is removed, and portrait/landscape now share one explicit center calculation. The objective remains in its own grid row. A second obsolete high-specificity landscape rule was covering the Throw button with grenade-type controls for soldiers without specialist gear; removing it restores separate, reachable Gear columns. Optional FPS diagnostics now sit above Reload instead of covering it.

Both sticks begin neutral where the thumb lands. Their visual centers remain inside the touch pads, and movement/aim continue to use the original pickup point for the whole gesture. Releasing, cancellation, pausing, or resizing clears the held input. This repair does not change desktop bindings, combat, squad AI, sound rules, or the co-op protocol.

The stylesheet and changed entrypoint are versioned so a returning browser requests this repair. `public/layout-check.html` is an unlinked developer fixture for viewing the actual game at 375/390/430 px portrait, 812/844/932 px landscape, and 1280 × 720 desktop viewports. It preserves the running mission when resized. It checks browser layout and single-pointer controls; it does not simulate physical phone hardware, safe-area insets, or multitouch.

## A living district: version 1.16

Two independent friendly groups, **Raven** and **Hammer**, can patrol the north route and relieve an eastern crossing. Their five soldiers remain separate from the player's four-person chalk. Up to six additional hostile patrol and building-guard members use the existing difficulty budget; this does not increase the overall hostile cap. Story missions can omit extra groups when their opening threats already fill that budget.

These groups follow their own routes, halt, regroup when scattered, react to current contacts or nearby actual reports, and return to their assignments after losing contact. Heavy losses can make a mobile group withdraw. Cohesion varies between groups and seeds: some hostile groups are loose, while building defenders can hold their approaches effectively. The implementation is a bounded assignment system, not a strategic campaign or a simulation of the historical units.

Building guards begin at real interior posts connected to actual doorways. They occupy different sides of rooms and use the existing navigation, sight, cover, suppression, reload and projectile rules. Independent squads can fight each other before the player arrives. A field group has at most one automatic frag opportunity, requiring a current close contact, clear travel and safe distance from bystanders. Casualties persist through the existing body system. These troops never add an extraction requirement or a kill-all objective. Their offscreen kills and accidental civilian damage do not become the player's statistics or campaign penalties; harm caused by the playable chalk still counts.

Independent friendlies do **not** contribute to shared sight. They render only while the playable squad can see them, with a muted blue broken ring distinct from the squad's green rings. Desktop leader labels show a callsign and, in Simple guidance, the current assignment. Co-op sends only visible allied actors and strips private routes, posts, targets and navigation fields. Client terrain reconstruction also discards locally seeded field orders. Protocol **10** requires both clients and the service to update together.

### Hearing the district

Mission battle sounds now come from real simulation events. Random background gunfire/explosions have been retired; ordinary city ambience remains. Shots and explosions are audible across the district with travel delay, distance filtering, cover attenuation and the established room/street responses. Beyond 650 world units, a separate distant-shot budget permits a four-shot burst and refills at eight shots per second. Nearby reports retain priority, so several remote automatic weapons cannot drown out immediate danger or grow an unbounded audio queue.

There are **25 complete human voice recordings**, up from 14: 15 clean recordings and 10 additional radio-only performances. The new radio bank covers contextual ammunition, contact, movement, perimeter and extraction calls. Its baked-in radio treatment is used only for actual radio traffic. Independent friendly speech is physical sound at the soldier, with no fallback onto the player's radio if they are distant or blocked. Short field callout text varies with moving, contact, holding, regrouping and withdrawal. Nearby NPC footsteps use the existing surface and priority rules.

The shared **60-second routine-order cooldown**, **180-second ordinary phrase cooldown**, single intelligible phrase limit, natural nearby squad speech, seamless same-recording local/radio transitions, separate voice volume and existing music remain. The retired “All right, let's move out” recording stays excluded. Asset sources, license terms and reproducible preparation steps are in `public/audio/CREDITS.txt` and `tools/prepare-field-radio.py`.

### People and mobile handling

People have stable variations in clothing, headwear, skin, gear and build, with clearer boots, shoulder seams, hands, packs, radios and role equipment. Gait phases vary by person; stationary actors no longer walk in place simply because they have a movement-speed statistic. Small idle motion and reload gestures respect Reduce motion. Cosmetic variation changes no collision or combat statistics.

Mobile now keeps a compact **Squad / Gear** dock alongside the thumb controls. Reload stays immediately reachable; Assist appears when relevant. Gear opens grenade selection and deliberate drag-to-throw, plus the grenadier's binoculars and launcher. The equipment tray clears during the drag and closes after a completed throw. Squad, Gear and expanded radio panels close each other. The closed control band is 140 CSS pixels plus the safe bottom inset in portrait, or 124 in short landscape.

The objective title/progress remain compact, with an expansion button for the full explanation. **Squad → Ping a place**, or a tap on the overview map, marks a place for either role without moving the squad. Leader battlefield taps retain movement orders. Touch destinations require a completed tap, and the aiming stick starts where the thumb actually lands, avoiding an aim/fire jump on off-center pickup. Settings and help remain in the pause menu. Desktop bindings and the existing Simple/Moderate/Expert guidance remain available.

Version 1.16 validation: **433 full-suite tests**, **408 frontend build tests**, and **232 authoritative server tests** pass (the suites overlap). Coverage includes independent combat and collateral attribution, all mission/difficulty population budgets and usable building posts, fog and private co-op state, finite NPC grenades, speech and distant-report budgets, real asset boundaries, mobile destination cancellation, thumb pickup, pings and panel lifecycle. The production Canvas renderer was inspected at 2560 × 1440, 390 × 844 and 844 × 390 using a native CPU rasterizer; those are rendering checks, not physical-device frame-rate measurements.

## Guidance, controls, and field operations: version 1.15

**Simple** uses larger desktop type and plain explanations across the objective, squad, health, ammunition, orders, radio, settings, and field guide. A six-step introduction teaches actual movement, safe aiming, a ping, opening/closing the map, regrouping or readying, and reading the current objective. No shooting or grenade throw is required. Steps can be skipped, revisited, dismissed, or replayed from Settings. Completion and dismissal are saved separately from mission progress. **Moderate** keeps readable labels and concise contextual help; **Expert** remains compact. Guidance is independent of Story/Standard/Veteran combat difficulty.

Context help prioritizes wounded soldiers, flash recovery, low health, reloading, ammunition, suppression, nearby interactions, and radio choices. The current objective is explained without revealing later stages. Stored key bindings are used everywhere in the desktop help, tutorial, equipment prompts, map instructions, and order buttons.

**Middle mouse or P** places a tactical ping on the battlefield or map. Pings are blue, named, visible to both humans, and expire after eight seconds. Each soldier can have one marker, with a short cooldown. A ping does not change orders, paths, AI targets, or fog visibility. It remains usable while another mouse button is held to fire. Right mouse/T still give movement orders by default.

In **Settings → Aim & controls**, any gameplay action accepts up to two keyboard or mouse shortcuts. Conflicts identify the action that would lose the binding and require an explicit replacement. Clear individual slots or restore all default controls. Escape always remains available for cancel/menu, even when that action is rebound. Input is neutralized before editing, switching soldiers, pausing, losing focus, or reconnecting.

The mission catalog now contains **ten missions**: the unchanged four-chapter campaign and six standalone operations. The additions are:

| Standalone operation | Setting | Different objective rhythm |
| --- | --- | --- |
| Lantern Search | Night | Search separate interiors, follow clues, stabilize a missing courier, then escort them back south. |
| Dead Engine | Late afternoon | Restart a stalled two-truck convoy, escort its route, clear a later obstruction, and protect loading. |
| Crossing Guard | Day | Observe and cover a crossing, call three healthy residents out of shelter, then escort the slower group through covered stops. |
| Watchline | Dawn | Observe three approaches, transmit the route report, and withdraw along another route. No kill-all gate. |

Each operation has its own seeded district identity, authored route, and finite encounter groups. Clues appear only after the relevant search is completed. Gathered residents remain vulnerable people in the world; they are not inventory. Campaign continuation still ends at Dawn Mile.

**Co-op soldier selection** works directly in the briefing roster, live squad cards, pause picker, and the same rebound soldier shortcuts. Each human can choose any standing unclaimed soldier. The other person’s soldier is labelled and reserved even during a reconnect window. Health, ammunition, inventory, position, and mission state remain intact when control changes. AI takes over the released soldier; delayed input from the previous assignment is discarded. Room-host privileges remain separate from Hale’s squad-command role.

**Fog of war** now clearly separates current shared sight, remembered terrain, and unseen ground. A cool charcoal overlay shades remembered terrain by about 31% in daytime and unseen ground by about 63%; the district map uses 34% and 70%. Night keeps its own balanced treatment. Doorways and corners shape the visible area, while squad and known objective markers remain readable. The change retains the existing three low-resolution masks, 8 Hz sight refresh, and single cropped fog composite per frame. It adds no blur or extra sight rays.

Both the frontend and authoritative co-op service use **protocol 9**. Both players should refresh after the update.

Version 1.15 validation: the static build passes syntax checks and **382 tests**; the authoritative server suite passes **220 tests** (the suites overlap). Coverage includes binding conflicts and persistence, simultaneous desktop mouse buttons, accepted-action tutorial progression, pings independent of orders, arbitrary co-op soldier assignments, and all ten missions. Each new mission also completes through real navigation and interaction without teleporting or skipping objectives. Native Canvas checks cover day and night fog at 1280 × 720 and 2560 × 1440, plus the overview map; these are rendering checks, not hardware frame-rate measurements.

Live desktop browser checks at **1363 × 936** covered the six-step introduction, middle-mouse battlefield and map pings, keyboard and mouse rebinding with conflict confirmation, saved bindings after reload, Moderate help, and co-op soldier selection from the briefing, live cards, shortcuts, and field menu. Two real production clients also verified occupied/reserved soldier rejection, ammunition and mission continuity through reassignment, shared pings without changed orders, eight-second marker expiry, and authenticated reconnect. The map hides battlefield panels to leave more terrain visible and includes a plain explanation of its three sight states. Tutorial layout keeps the optional frame-rate readout clear of the coach.

## Play

For solo play, select any mission and choose **Lead the squad** or **Follow the leader**. Solo play continues to run locally without a multiplayer connection. Story, Standard, and Veteran change combat pressure; Simple, Moderate, and Expert change guidance. Simple adds a small directional aim assist to touch controls. Mission completions and preferences are stored locally in this browser. Reloading restarts a solo mission; an online session attempts to reconnect to its room.

| Operation | Place in the game | Objective flow |
| --- | --- | --- |
| Cordon | Campaign · afternoon | Retrieve an interior field radio, observe the market approach, cover collection, guide the loaded transport, and deliver the radio before extraction. |
| First Crash | Campaign · late afternoon | Inspect the wreck approach, stabilize two crew members, escort them along the west route, and observe the pickup street before withdrawing together. |
| Night Relief | Campaign · night | Observe a junction, accompany the relief vehicles, clear an obstruction, restart the stalled lead carrier, reconnect the loading-point radio, and cover casualty loading. |
| Dawn Mile | Campaign · dawn | Observe the route, retrieve a medical satchel, escort two stragglers through covered stops, deliver the supplies, and reach extraction. |
| Signal House | Fictional standalone · night | Retrieve a battery, inspect the avenue, reconnect an isolated radio, and withdraw while its transmission finishes. |
| Courtyard Evacuation | Fictional standalone · late afternoon | Stabilize residents in two separate houses and escort both through sheltered crossings to collection. |
| Lantern Search | Fictional standalone · night | Search three interiors, follow the clues, stabilize the courier, and escort them back south. |
| Dead Engine | Fictional standalone · late afternoon | Restart and accompany a two-truck convoy, clear a later obstruction, and protect loading. |
| Crossing Guard | Fictional standalone · day | Observe a crossing, gather three sheltered residents, and escort them through covered stops to the aid point. |
| Watchline | Fictional standalone · dawn | Observe three approaches, transmit the report, and withdraw along a different route. |

The operations use a compact city with seeded variation in blocks, alleys, courtyards, and frontage. Their longer stage sequences combine movement and observation with physical work, transport, and protection. Holding an area remains part of collection or casualty loading. Vehicles follow authored routes and wait for the squad; Night Relief includes a contextual carrier restart. General combat damage, towing, and free vehicle control are not implemented.

**Continue operation** follows Cordon → First Crash → Night Relief → Dawn Mile, carrying bounded consequences between those four chapters. The campaign ends after Dawn Mile. The six standalone operations are independent fictional situations, not additional claims about the historical sequence.

## Squad speech and hand grenades: version 1.14

The repeated **“All right, let’s move out”** clip is retained as a source asset but is no longer selected in missions or on the menu. Fourteen complete human performances provide movement, hold, cover, reload, medic, suppression, contact, sniper, frag, and general warning cues. These are licensed game performances, not historical recordings. The menu keeps its background radio texture.

**Routine orders share a 60-second speech cooldown.** Changing from Move to Hold, Regroup, Assist, or a smoke movement call cannot bypass it; the command itself executes immediately. Three actual movement recordings rotate, and ordinary exact phrases rest for at least 180 seconds. Urgent warnings have separate bounded opportunities. Only one intelligible squad phrase plays at a time. Narrative radio text is not replaced with a generic line that might contradict it. A separate **Squad voices** slider can silence spoken cues without affecting orders or gunfire.

Nearby squad speech is positioned at the speaker and feeds the existing room/street acoustic responses. Clear speech enters local hearing within roughly 30 game metres, with a wider leave threshold to prevent mode chatter at the boundary. A short actual doorway path can carry softer, filtered speech. Distant or blocked squadmates use radio. A **single running recording crossfades** between the two paths as either soldier moves; it does not start the sentence again. Speech reverberation has its own volume path so muting voices does not cut weapon tails. Death, pause, backgrounding, and listener changes discard stale speech.

Each soldier carries **two frags and two flashbangs**, separate from smoke and Mercer's four 40 mm launcher rounds. Hand grenades travel in a short arc, stop at solid cover, settle, and finish their fuse. Exposed squadmates, civilians, and survivors can be harmed by a frag; walls shield blast damage. Hand frags do not cut masonry. The existing 40 mm remains the tool for localized wall openings. Bounce and roll physics are not implemented.

Flashbangs do **no direct health, blood, death, or structural damage**. Actual clear line of sight and distance determine exposure; a clear shared room receives a stronger effect. Walls and closed corners shield it, and teammates and the thrower can be affected. Strongly blinded AI stops firing and moving; its aim recovers continuously. Affected soldiers stop contributing fresh shared sight until they recover, while unaffected squadmates still share what they can see. Previously explored terrain remains remembered.

The controlled soldier receives one smooth visual veil, muffled sound, and brief restrained ringing. **Reduce motion** uses a dark veil instead of the bright wash, without rapid strobing. **Flashbang ringing** has its own slider, including zero; vision and gameplay impairment remain. Hearing recovery continues even if Effects is muted during the flash.

| Platform | Controls |
| --- | --- |
| Desktop | Select **Frag / Flash / Smoke** in the equipment panel, or cycle with **Y**. Aim and press **N** to throw. **G** still throws smoke; **V** still fires Mercer's 40 mm. |
| Mobile | Tap the grenade type to cycle; **drag Throw to aim and release to throw**. Returning to the button or cancelling the gesture does not throw. Quick squad orders remain available. |

Both players must refresh for **protocol 8**. The authoritative server owns inventory and flash exposure. Each pending throwable retains its own release aim through network backpressure and packet coalescing. Pause/input cancellation explicitly discards pending throws; a later aim update cannot redirect a grenade already released. Two humans still leave two AI squadmates.

Version 1.14 validation: the required static build passes syntax checks and **330 tests**; the authoritative server suite passes **194 tests** (the suites overlap). New checks cover nonlethal LOS flash exposure, original-wall blast shielding, finite inventories, AI recovery and shared sight, captured mobile gestures, co-op per-action aim preservation/cancellation, sixty-second speech suppression, line rotation, local/radio routing, and audio lifecycle cleanup. Browser checks exercised the actual desktop throw key, flash veil and hearing, plus the real app at **414 × 896 portrait** and **896 × 414 landscape**. A tap did not throw; a captured drag consumed one flashbang and left the squad order unchanged.

Five actual Chromium OfflineAudioContext fixtures rendered **48 kHz stereo PCM** for local→radio→local speech, indoor speech, outdoor speech, mixed rifle/speech/flash audio, and hearing recovery with Effects muted. All checks passed; all 16 loaded audio assets were ready, all output was finite, and there were no full-scale samples. The highest measured sample magnitude was **0.504**. The transition used the same continuous recording source. These are integration and signal checks; they do not replace physical headphone, speaker, or phone listening. The remote browser's frame scheduling remained variable, so this release makes no new hardware frame-rate claim.

## A fuller city and less isolated fighting: version 1.13

The six mission seeds now produce distinct district arrangements. Parked sedans, pickups and vans, damaged finishes, handcarts, laundry, workshop freight, cinderblock stacks, tires and smaller household details break up the streets. Vehicles and material stacks supply actual collision and cover shared by movement, bullets, sight, AI navigation and co-op prediction. Road centers, doors, casualty access and at least one usable side breach approach per house remain clear. Static detail is baked into the existing map cache. At most three positioned ambient fires use bounded flames/smoke, wall-clipped cached light fans and the existing fog overlay. Cars remain static; this does not add driving, general vehicle damage or whole-building collapse.

Authored encounters now concentrate finite groups around connected approaches instead of scattering a few solitary actors across several blocks. The next approach can populate before its objective is reached, with independent placement retries and a short expiration window; it cannot spawn onto observed ground or turn into an endless ring of reinforcements. Support gunners and the AI SAW use bounded 12-round strings, weapon cadence, pauses and reloads. AI soldiers use local building/vehicle cover and reload refuges; nearby group contact reports expire. Squad followers take wider travel-oriented positions and stagger movement, with explicit move/regroup orders staying responsive. AI squad shots recheck clear sight and a civilian-safe dispersion corridor before firing. Followers must clear a doorway before settling on an exterior position, including after the movement that first reaches the arrival radius.

Daytime sound adds a stronger city horizon, spatial distant battle clusters and rumbles, intermittent helicopter and transport passes, occasional work-yard metal, sparse residential dogs and local fire crackle. The night everyday bed is 42% of the day bed, with different timing and filtering; actual combat reports keep their level. The director has its own seeded state, uses real district/map-edge anchors, and never spawns actors or causes damage. Ambient one-shots occupy at most eight of the shared 32 voices and yield to actual combat. Commands and the controlled weapon briefly duck the ambience. Pause, mute, backgrounding and role changes discard stale activity.

Footsteps now use six recorded stone and six recorded sand contacts by Fantozzi (CC0), one quiet source per contact, rather than paired synthetic clicks. Other soldiers' feet are limited to nearby listening range and filtered by actual walls. Offline fallbacks remain cached and quiet. The dog recording is by Brandon Morris (submitted by HaelDB), used under CC0; these generic contemporary effects are not claimed to be historical recordings. Full licensing and editing notes are in `public/audio/CREDITS.txt`; all previous recordings and music remain.

An outdoor shot no longer loses its echo when the listener crosses a doorway. The same exterior convolver and pending facade returns continue, with smooth attenuation and a low-pass filter **after** convolution so sound already in flight becomes muffled. New indoor shots keep the established room/indirect response. Deliberate pause, mute and listener changes still clear history to prevent stale replay.

Client and authoritative server use **protocol 7**, because older clients would otherwise predict movement through the new parked cover. Both players should refresh before joining. The playable squad remains four people, with two AI members when two humans connect. The broader soundscape and finite encounters present this fictional element within a larger battle; they do not claim to simulate the complete historical force. A U.S. Army veterans' account describes separate elements, obstructed streets, vehicles, intense building/alley fire, and helicopter support through the night: [Mogadishu rescue reflections](https://www.army.mil/article/113311/we_didnt_leave_anybody_behind_10th_mountain_division_veterans_reflect_on_mogadishu_rescue_missi).

Version 1.13 validation: the required static build passes syntax checks and **295 tests**; the authoritative server suite passes **169 tests** (the suites overlap). Coverage includes coherent finite encounters, sustained bursts, civilian-safe firing, real parked-cover collision/LOS/navigation, all six missions’ stage/convoy/door/room/alleys, co-op reconstruction, every house retaining a usable side breach, and full-party doorway clearance. Asset preparation reproduces the shipped WAVs byte for byte.

Browser PCM checks at 48 kHz confirmed the doorway tail remains after crossing without changing the direct-shot peak. A six-contact stone-footstep capture fell from 0.012627 to 0.005263 peak and from 0.000538 to 0.000317 overall RMS relative to 1.12. The busy 35-second day/night captures each included 27 actual weapon reports, loaded all 15 recordings, and produced no clipped or invalid samples (peaks below 0.541). These measure signals, not physical headphone/speaker quality. Day and night visuals were inspected at actual Canvas 2D buffers of **1366×900** and **2560×1440**. The remote browser’s animation-frame scheduling was heavily throttled and is not a credible hardware FPS benchmark; no desktop frame-rate guarantee is inferred from the much shorter measured game work.

## Longer outdoor resonance and contextual echoes: version 1.12

Clear outdoor gunfire now feeds a separate **2.8-second diffuse response**, with its level shaped by the buildings around the source and listener. Built-up streets retain a softer ring after the report; empty open ground gets no added exterior layer. The existing room and indirect-street responses remain unchanged. The original 1.12 release cleared that outdoor tail at a doorway; version 1.13 replaces the cutoff with continuous, smoothly muffled decay.

A clear outgoing and return path to a sufficiently large, more distant facade can also produce **one distinct late echo**, arriving 0.18–0.55 seconds after the direct report. Wall position determines its timing and direction. Open doors, blast openings, and intervening walls affect eligibility. Up to two early reflections remain; the combined facade plan is capped at three returns. The late return is quieter and darker, with a shared 0.24-second spacing and at most two pending/active late-echo voices so sustained SAW fire cannot reserve the mix for delayed echoes.

**Settings → Audio → Room & street reflections** controls both additions. Direct reports, weapon recordings, indoor balance, sound-travel timing, and the 32-voice limit remain. This is a bounded game-acoustics model; it does not claim to reconstruct the actual city's sound field.

Version 1.12 validation: the static build passes syntax checks and **266 regression tests**. Tests preserve the previous room/street waveform hashes, verify selective doorway flushing, and exercise late-echo geometry, actual breach removal, cancellation, spacing, and the two-voice pending cap. Deterministic Chromium audio renders confirmed the longer exterior tail and a separate approximately 459 ms facade return on a real First Crash layout. Indoor and obstructed renders matched 1.11 within floating-point rounding. A 36-shot, four-weapon mix at maximum reflections stayed at 25 active voices with no clipped or invalid samples. These are signal and integration checks, not physical headphone or speaker calibration.

## Recorded weapon reports and street echoes: version 1.11

The SAW and carbine now use separately shaped banks of three recorded single shots, with short lead-ins and controlled decay. Both banks adapt Baelphazoar's M249 range recording under **CC BY 4.0**. The carbine treatment uses the same source with different filtering and envelope shaping; it is not a separately recorded M16. The prior additional mechanical and synthetic body-noise layers have been removed from recorded gunfire. All earlier recordings and music assets remain. [Full sound credits and processing notes](public/audio/CREDITS.txt) identify the source, license, and adaptations.

Clear outdoor shots can produce up to **two early facade echoes**. Their paths use remaining exterior wall sections, so wall position, obstructions, doorways, and explosive openings affect the result. Each return has its own travel delay, direction, level, and filtering, supplementing the existing later street response. This is a bounded approximation of the district's geometry, not measured historical acoustics or a full sound-wave simulation.

The existing room response, indirect hearing, distance filtering, and source-to-listener sound delay remain. **Settings → Audio → Room & street reflections** still controls the reflected layer independently of direct gunfire. The mixer retains its **32 active-voice budget**; the new returns have lower priority than direct shots. Missing recordings use a cached procedural fallback.

Version 1.11 validation: the static build passes syntax checks and **257 regression tests**, including actual PCM bank boundaries, prompt attacks, decay between SAW rounds, reflection geometry, cancellation, and voice priority. Chromium OfflineAudioContext renders of sustained SAW fire, a four-weapon mix, street, room, obstructed, and distant reports produced finite output without full-scale samples. The busiest checked mix used 25 voices. A playable mission check confirmed the recorded SAW bank and all 12 audio assets loading. These are signal and integration checks; listening on physical headphones, speakers, and phones remains part of further balance work.

## More breachable walls and stronger night flashes: version 1.10

Explosives can open more of the existing district. Smaller houses and shallow rooms can accept narrower, soldier-clear side-wall gaps; suitable north/south frontage sections can break into an existing doorway to widen it. Each blast opens at most one section, with up to **four localized cuts per building**. Isolated openings use 80, 56, or 48 world units; doorway extensions remove 36–80 units when they retain a usable passage. Corner supports, interior partitions, remaining walls, and roofs remain. Whole-building collapse is still outside this model.

In a fixed seed-17 coverage sweep across all six operations, buildings with a usable sampled breach increased from **125/148 to 148/148**, and breachable exterior faces from **228/592 to 360/592**. North/south frontages increased from **0/296 to 86/296**. These figures describe that sampled layout set; very short jambs and obstructed sections remain solid. All generated passages in the sweep cleared the full 17-unit soldier radius. Navigation, sight, aiming, projectiles, acoustics, roof approaches, and co-op prediction continue to use the resulting wall geometry.

Night shots now have a **1.65× longer, 1.45× wider muzzle core** and a brighter warm local light pool. A short full-intensity peak survives the first few frames, then decays within the existing rifle/support/sniper shot lifetime. The brighter cue remains visible at the default 75% mobile zoom. Daylight tuning stays as before; **Reduce motion** retains the gentler core without surrounding light. Shot events drive the effect, one light per actor and at most 24 active lights, with cached sprites and walls/roofs/smoke still limiting visibility.

Version 1.10 validation: **262 automated tests** pass; the static build passes syntax checks and **244 regression tests**. New checks exercise actual AI passage through a narrow opening, late-join reconstruction and prediction, a real authoritative launcher impact into a new frontage, reconnect/restart, canonical-data rejection, continuous roof approaches, and night/reduced-motion flash behavior. Browser checks confirmed a real launcher-made frontage opening, changed sight, actual walk-through, and continuous doorway artwork with the roof closed or open. Side-by-side actual-shot renders confirmed stronger night flashes at desktop scale and a 390 × 844 mobile view at 75% zoom.

Foreground Linux Chromium, Standard Cordon, Canvas 2D and Balanced/Auto with audio enabled measured approximately **60 FPS at 1280 × 720 viewport/buffer** and **51 FPS at 2560 × 1440 viewport / 1920 × 1080 buffer**. These are scene-specific environment checks, not a hardware benchmark or a guaranteed frame rate.

**Client and authoritative server use protocol 7** so an older client cannot join and reconstruct the new openings as intact walls. Both players should refresh before creating or joining a room. Private co-op remains two humans and two AI squad mates.

## Operations, navigation, and atmosphere: version 1.9

### Work with people and objects in the world

Field radios, a medical satchel, and a replacement battery occupy actual positions inside buildings. Hold **E / Assist** beside an item to collect it, then bring its carrier to the receiving point. The bag follows that soldier. If the carrier is incapacitated, the item drops at their position and another standing squad member can recover it. Delivery checks the actual carrier; changing the selected soldier does not teleport the equipment. AI leadership can perform the core mission work while the human stays with the squad.

Reconnaissance asks the squad to reach a useful vantage and look toward a particular approach, with a clear line of sight. Face the indicated sector and hold **E / Assist**, or observe with Mercer's binoculars. Rescued crew and residents then have to move through the route with the squad. Night Relief's restart is an authored interruption: hold **E / Assist** beside the stalled lead carrier while the others provide cover. It does not imply a general vehicle damage simulation.

### Encounters at recognizable approaches

Enemies come from finite groups assigned to mission stages and places. They no longer replenish from a random ring around the player. Groups retain population and role budgets, minimum separation, and actual sight checks; unsafe placements are delayed or skipped rather than moved to an arbitrary angle. Clearing an approach has a lasting effect within that operation.

First Crash, Dawn Mile, and Signal House include deliberate sniper encounters. The existing aimed-shot warning, one-sniper cap, slower shot cycle, and ability to interrupt aim with walls or smoke remain. A sniper is an encounter the player can identify and respond to, not a promise of an unavoidable shot.

### Routes and civilian reactions

Squad mates, rescued people, and civilians use clearance-aware routes through doorways, room openings, and breaches. Reachable destinations, route recovery, and local movement handling address doorway jams and followers stranded on the wrong side of a wall. Nearby shots, incoming fire, and explosions cause mobile civilians to seek reachable shelter and remain there while the danger persists. Injured residents who cannot move cower instead. Their bent or crouched posture remains visibly unarmed.

### Muzzle light and environmental sound

Rifle, SAW/support, and sniper shots produce brief flashes at the weapon's actual muzzle. At night the flash adds a small local light patch; support fire and sniper reports have distinct shapes and timing. Walls, roofs, and smoke gate the effect. An observable distant source may flash without revealing its owner's silhouette or adding a contact marker. Cached sprites, bounded effect counts, and geometry computed for each shot avoid a full-screen lighting pass. **Reduce motion** keeps a dimmer muzzle core and removes the surrounding glow.

The sound mixer now separates compact room reflections from the later, more widely spaced returns of an urban street. Both the source and the listener affect the result: firing indoors, hearing a shot from another room, and listening from an open street can produce different balances. Doors and explosive openings change the geometry used by that approximation. The two reusable stereo responses are procedurally designed, not measurements of historical buildings, and the mixer does not trace every sound wave.

**Settings → Audio → Room & street reflections** controls the reflected layer independently. At zero, direct shots and other dry effects remain audible. Propagation delay, near-pass cracks, impacts, existing command/rotor/radio ambience, and the separate distress mix remain. No earlier recording or music asset has been removed.

### A clearer mobile view

During live touch play, the controlled soldier stays centered in the usable area between the HUD and thumb controls, including at the map edges, during zoom changes, and while using binoculars. The camera can extend beyond the map into a matching ground margin. The overview map retains its fitted view, and desktop camera behavior remains unchanged.

On touch, healthy name and role labels appear only in **Simple** guidance. **Moderate** and **Expert** use the squad cards for that information; **Expert** also removes routine objective labels and coaching. Necessary target markers, actionable Assist, and critical casualty cues remain. Routine labels near the controlled body are suppressed across touch guidance levels.

Version 1.9 validation: **255 automated tests** pass, and the static build passes syntax checks and **237 selected regression tests**. Coverage includes physical pickup/delivery and casualty drops, campaign boundaries, authored encounters, civilian shelter/navigation, source-aware room/street audio, muzzle visibility, and mobile camera behavior. Browser checks also confirmed an AI-carried item can be handed over through Assist and that the authored eight-second carrier restart resumes convoy movement.

Version 1.9 browser checks in foreground Linux Chromium, Standard Cordon, Canvas 2D, Balanced/Auto with audio running measured **59 FPS at a 1280 × 720 viewport/buffer** and **46 FPS at a 2560 × 1440 viewport / 1920 × 1080 buffer**. These are measurements of that environment and scene, not a guarantee for another device. A real-shot night fixture showed the muzzle core and local light; all 11 audio samples loaded; room/street transitions and a zero-reflections mix were checked. At **390 × 844** and **844 × 390**, actual Expert-touch movement to map edges preserved centering and removed routine world labels. Physical phones, multitouch hardware, and headphone tuning remain untested.

**The current client and authoritative server use protocol 8.** Refresh both players before joining or continuing an online room. Private co-op remains two humans in a four-person squad, with two AI squad mates when both humans are connected.

## Breaches, sound propagation, and enemy variety: version 1.8

Mercer's **V / 40 mm** launcher can now open a soldier-wide gap in a qualifying section of a house's perimeter. The opening changes movement, AI routes, bullet collision, line of sight, the aim obstruction cue, and co-op prediction. Approach it to lift the roof, then walk through normally. Broken edges and persistent rubble mark the opening; only the affected house texture is refreshed. Initial blast damage uses the wall that existed at detonation, then the new geometry applies to subsequent movement and fire.

The original 1.8 release allowed at most **two openings per house**; version 1.10 expands this to four localized cuts and permits suitable frontage sections to widen existing doors. Corner supports, interior partitions, and remaining walls stay intact. Short or obstructed sections remain solid when they cannot produce a usable passage. This is local gameplay destruction; structural collapse and arbitrary whole-building demolition are future work.

Combat sounds now have source times and positions. Muzzle reports, real projectile near-passes, impacts, and detonations arrive separately using a reference **343 m/s at eight world units per metre**. Game-tuned bullets travel faster than sound while retaining their existing finite ranges. A distant nearby strike can therefore arrive before its muzzle report. Only a real, sufficiently close supersonic trajectory generates the listener's pass sound. Weapon-specific recording/procedural mixes distinguish the carbine, SAW, opposing support gun, sniper, and launcher. Existing recordings and music assets remain; the credits identify reused samples and synthesized layers.

Sound still uses a bounded approximation: stereo direction, distance attenuation, high-frequency roll-off, and building/interior muffling. It does not trace every acoustic reflection or model weather. Pending arrivals cap at 96 and active voices at 32. Pause, mute, hidden tabs, mission resets, and transport changes clear obsolete playback. Co-op uses authoritative source times and a bounded presentation-time estimate; real network latency still limits exact timing.

| Enemy | Behavior |
| --- | --- |
| Rifleman | Short bursts and ordinary advance/fire behavior. |
| Support gunner | Braces before longer suppressive bursts, pauses between bursts, and reloads a larger magazine. Suppression and lost sight interrupt the firing position. |
| Flanker | Chooses reachable lateral positions, moves faster, pauses to fire, and pursues only observed or briefly remembered positions. |
| Sniper | Existing deliberate aimed shot and visible warning, with one active sniper at a time. |

Live enemy limits are **10 / 16 / 20** for Story / Standard / Veteran, with additional weighted threat and role caps. Reinforcements avoid actual squad sight, including binoculars and newly opened walls, and maintain minimum separation. Target checks and path replanning are staggered. Persistent bodies do not consume live encounter slots.

The authoritative server sends the stable breach records; clients reconstruct geometry before predicting movement. Restarting the mission restores the original walls. **Both players should refresh for the current protocol 8.** The current room still supports two humans and two AI squad mates; four-human co-op is a separate proposed expansion.

Version 1.8 validation: **219 automated tests** pass, and the static build passes syntax checks and **202 regression tests**. Coverage includes real launcher collision and damage ordering, movement/LOS/aim agreement, AI passage through rebuilt navigation, co-op reconnect/restart and hydration order, enemy behavior and spawn limits, range-clipped projectile timestamps, and bounded/cancelled audio arrivals. Browser QA confirmed a visible launcher-made opening, actual passage, automatic roof cutaway, and the localized blast sound arriving through the scheduler. Foreground Linux Chromium, Balanced/Auto with sound on, measured 60 FPS at a 1280 × 720 viewport/buffer and approximately 42–48 FPS in the Standard Cordon scene at a 2560 × 1440 viewport / 1920 × 1080 buffer. These are environment-specific measurements, not a 60 FPS guarantee on every desktop. Physical phone/headphone calibration and high-latency co-op listening remain untested.

See [EXPANSION.md](EXPANSION.md) for the proposed next systems: casualty dragging/carrying, nearby supply handoffs, bounding pairs, a carefully telegraphed rocket threat, uncertain route reports, general vehicle damage and towing, richer interiors, and four-human co-op. These are a design roadmap, not shipped features.

## Decisions, consequences, and casualties: version 1.7

The four chapters now reveal changing orders through radio updates. The raid begins with a planned ground pickup; helicopter losses and blocked routes change the operation. The squad, dialogue, decision points, resident encounters, compressed geography, and outcomes are fictional composites. The historical context panel distinguishes that fiction from the real battle and links to Army accounts of the original extraction plan and multinational relief.

| Chapter | Decision and concrete effects |
| --- | --- |
| Cordon | Keep the original, farther pickup and add one fatigue step for later chapters, or hold eight seconds longer while vehicles move to a closer street. |
| First Crash | Preserve smoke for withdrawal, or expend one actual squad round on a twenty-second screen at the wreck. Visibility changes for both sides. |
| Night Relief | Keep the assigned load, or take two additional wounded residents with twelve more seconds of exposed loading and added fatigue. The debrief reports how many actually survived to board. |
| Dawn Mile | Use the shorter market route with more corners, or the longer, open eastern avenue. The choice changes a real rally position; approaching the eastern route can itself communicate the request. |

Open the compact **Radio** chip or press **C**, then choose **Z / X**. The mission continues. The standing plan takes effect if nobody answers before the displayed deadline. A controlled squad mate can recommend; a human leader retains the final decision, and an AI leader acknowledges an accepted recommendation. Dead and incapacitated soldiers cannot issue story choices. The leader card shows a partner's current recommendation.

Each chapter includes an injured resident near the route. Squad sight discovers the opportunity; it is not marked across unexplored streets. Move within reach and hold **E / Assist** to provide aid. It takes one of that soldier's finite medical supplies and six seconds (4.5 for the medic), with nearby downed squad mates and core rescue/route work taking priority. Helping allows the resident to reach cover; it does not guarantee intelligence or a combat advantage. Passing them leaves their later condition uncertain. Civilian harm quiets distant calls for help and requires closer observation; it does not summon extra enemies as a punishment.

After a win, **Continue operation** carries bounded medical/smoke supply costs, fatigue, and civilian consequences to the next chronological chapter. Fatigue adds two seconds per level to later regroup stages. The carry is capped and validated, and affects actual supplies and durations. Solo continuation is saved on this device; a separately selected mission can still start independently. **Start this mission fresh** clears the saved carry. Replaying uses the chapter's initial carry, so failed attempts do not stack penalties. Each chapter creates a fresh actor state; this is not continuous soldier permadeath or a mid-mission save system. In co-op, only the host can continue, the server computes the carry, and the two human seats remain assigned. Both clients should refresh for the current protocol 8.

True deaths now leave stable prone bodies, with distinct poses and dropped equipment, for the rest of that mission. Living casualties keep their aid indicators and can still be recovered. Dead soldiers are labelled Lost. Bodies do not block movement or hold roofs open; unknown deaths remain hidden until actual squad sight discovers them. Previously observed bodies remain as inert terrain memory. A new mission or restart clears the remains.

Bullet and blast damage produces a short blood spurt and a small persistent ground mark; bodies have restrained side pools. No dismemberment is depicted. Blood respects walls, smoke, sight, and roof visibility. **Settings → Video → Blood marks** hides blood while retaining bodies. **Reduce motion** suppresses the animated spurt while retaining static stains. Ground marks merge by cell and cap at 512; bodies remain for the full mission. Cached sprites and viewport culling keep these details cheap to draw.

Performed pain reactions and fear/startle calls use four short CC0 recordings by EZduzziteh and HaelDB. **Settings → Audio → Distress voices** starts at 65% and controls those voices without muting the physical impact layer or commands. Pain and fear react to actual simulation events, with per-person and global spacing, distance/panning, interior muffling, and no speech from the dead. Wreck-fire ambience follows the crash location, night ambience is reduced, and commands and hits briefly lower the ambient bed. Existing recordings and any music assets are retained. These are edited game performances, not recordings of the historical battle.

Version 1.7 validation: the complete suite passes **185 tests** and the static build passes syntax validation and **169 regression tests**. Foreground Linux Chromium Cordon/Story checks with sound enabled measured approximately **60 FPS** at a **1280 × 720 viewport and buffer**, and **51 FPS** at a **2560 × 1440 viewport / 1920 × 1080 buffer**, using Canvas 2D, Balanced/Auto. These are environmental measurements, not guarantees for a particular device. Radio choices and blood/body settings were checked visually; phone-layout checks at 390 × 844 and 844 × 390 confirmed the expanded decision panel leaves the thumb controls accessible. Two local browser clients verified a member recommendation appearing on the leader’s card, the leader selecting a different option, synchronized resolution, exactly two AI squad mates, and all 11 audio samples loading. Physical multi-touch and mobile Safari remain untested.

## Squad and field control: version 1.6

| Soldier | Specialty | Gameplay difference |
| --- | --- | --- |
| Hale | Squad lead | Gives Move, Regroup, Hold, and Assist orders. AI Hale leads toward objectives when a different soldier is selected. |
| Mercer | Grenadier | Carbine, four launcher rounds, and binoculars. Moves at 80% of baseline speed; observation slows movement further and prevents firing. |
| Ames | Medic | Carbine, six medical supplies, and a 2.6-second revive versus the ordinary 4-second revive. |
| Webb | Machine gunner | M249 SAW, a 100-round belt, and sustained suppressive fire. Reloads take longer. |

These are fictional gameplay loadouts and balance values, not a reconstruction of an actual four-man team. In solo, click or tap a soldier's HUD card or use **1–4** to take control immediately. The pause menu also has a four-soldier picker. The soldier retains health, ammunition, equipment, and position; the previous soldier returns to AI. Downed or lost soldiers cannot be selected. If your controlled soldier is incapacitated, select another standing squad member to continue.

On mobile, **tap visible ground as Hale to move the squad there**. No map or command menu is required. A tap is separate from the joystick pointers, and immediate ground orders leave held movement intact. Drags, long holds, and cancelled touches do not place destinations. **Regroup** and **Hold** are always one tap away; other soldiers have immediate Ready and Wait requests. The map remains available for distant destinations, and the Squad/Radio panel retains additional commands.

As Mercer, use **B** or **Binos** to observe, and **V** or **40 mm** to launch toward the current aim. The launcher is manually controlled, consumes finite ammunition, has a reload interval, and does not fire while binoculars are raised. The blast can harm squad members and civilians; walls block its reach. Binoculars extend sight in the facing direction, with a wider camera view and unobtrusive framing. They do not reveal enemies through buildings or smoke. The medic and machine gunner use their specialties under AI as well as human control.

Squad spacing is wider on open streets and compresses inside buildings. Paths use reachable navigation points on the actor's side of a wall, which prevents the wider formation from pulling followers through blocked corners. The full squad and rescued crew still need to reach mission/extraction areas together.

Each mission starts with a fresh deterministic layout seed. Residential frontage, alleys, courtyards, building setbacks, footprints, and decorative district details vary, while main roads, mission anchors, convoy paths, and the first Cordon doorway remain stable. Co-op clients rebuild the same layout from the authoritative seed.

Occasional enemy snipers have a slower shot cycle and a visible aim-charge glint when the squad has a clear sight line. Only one can be active at a time. Their aim resets when sight is broken; walls and smoke remain useful cover. The sniper's sound has a distinct opposing-fire report and tail.

Shared squad sight now has a light terrain overlay that distinguishes current observation from remembered and unseen terrain. Daylight terrain remains readable. Walls, doors, and smoke shape visibility, and out-of-sight enemies are hidden rather than frozen in place on the map. The overlay uses cached, low-resolution masks refreshed at 8 Hz; drawing still uses the existing bounded Canvas 2D buffer. Night retains its existing darker treatment.

The co-op seats remain Hale and Mercer, with Ames and Webb under AI control when both humans are connected. Solo selection does not steal a partner's soldier. Protocol 7 includes the map, movement, narrative, remains, destruction, and physical mission-object contract: after the update, both people should refresh before joining the same room. Existing music and all earlier audio assets are retained; new launcher/blast cues use the existing bounded audio mixer.

Foreground Linux Chromium checks of Cordon/Story with audio off measured approximately 60 FPS at a 1280 × 720 viewport and buffer, and 53 FPS at a 2560 × 1440 viewport with a 1920 × 1080 buffer, using Balanced/Auto. These are measurements of this browser environment, not guarantees for a physical desktop or phone. F3 exposes the same diagnostics during play.

## Houses, mobile framing, and ambience: version 1.5

Every ordinary house is enterable: walk through an open doorway without an interaction button. Roofs lift on a doorway approach or friendly occupancy and close after the squad leaves. Interiors contain masonry walls, wider houses have two connected rooms, and small furnishings are decorative. Doors and internal passages are wide enough for the complete squad and rescued crew. The overview map shows floor plans and the minimap shows the openings.

Movement, AI navigation, bullets, sight lines, aim obstruction cues, and co-op prediction share the same deterministic wall geometry. Walls also prevent reviving or rescuing someone from the other side. Doorways remain exposed. Both the frontend and authoritative co-op server require this release; the current network protocol is 7.

Mobile now defaults to **75% camera zoom**, **85% HUD size**, and **Compact** detail. These preferences are independent of desktop settings and are added automatically to existing saves. Camera zoom ranges from 60% to 125%, and mobile HUD size from 75% to 115%. Compact keeps the current objective, mission stage, squad health, and ammunition. Touch buttons and thumbsticks retain their full hit areas. The camera safe area follows the smaller panels and the contextual Assist control in portrait and landscape.

The menu uses a sparse ambient scene: recorded wind, moving helicopter passes, filtered human radio fragments, short performed commands, and distant synthesized impact/rumble tails. The first click or tap enables browser audio; **Enable sound** also starts it directly. Voices have gaps between them and lower the menu wind/rotor bed while they play. There is no continuous music bed. The scene crossfades into mission audio, stops on pause or a hidden tab, and respects mute and the Ambience slider. Entering a house smoothly softens outdoor wind, rotors, and engine noise, with a restrained increase in room reflections.

During a mission, existing movement and regroup radio events can play a recorded move-out call, and smoke/route-open movement events can play a short Go call. Hold and casualty messages do not trigger contradictory movement speech. These calls are a small initial voice vocabulary, not a full voiced dialogue system. Action volume controls nearby effects and squad calls; Ambience controls the background mix. Recordings and their edits are credited in `public/audio/CREDITS.txt`; none is presented as archival audio from the battle.

Browser checks for this release covered walking into and out of a house with the squad, menu audio assets loading, scene transitions, volume controls, and mobile layouts at 390 × 844 and 844 × 390, including the largest mobile HUD setting. In a foreground Linux Chromium Cordon scene, Balanced Auto measured about 60 FPS at 1280 × 720 (1280 × 720 buffer) and 59 FPS at 2560 × 1440 (1920 × 1080 buffer). These are checks in the test environment, not guarantees for a particular phone or desktop. Physical mobile speaker/headphone and Safari testing remain separate.

Roofs remain baked into the district cache. Only revealed houses add small cached interior patches, so entering a house does not rebuild the map. The wider mobile camera retains the existing bounded render resolution and fixed simulation step.

## Desktop update: version 1.4

The camera is prepared before mouse coordinates are converted into the world, and drawing uses that same transform. Human weapon spread affects the projectile without moving the soldier's requested facing. There is one custom reticle; the native cursor returns in menus and on interface controls. Immediate Regroup, Hold, and Assist commands preserve held movement and fire. Camera lookahead defaults off. Near map edges, the followed soldier is kept clear of the desktop HUD with bounded extra framing.

**Settings** is available in field orders, the desktop top bar, and the pause/field menu. Changes apply immediately and persist on this device. Reset retains mission completion, role, difficulty, and callsign.

| Category | Controls |
| --- | --- |
| Video | Performance / Balanced / High effects; Automatic / 75% / 100% rendering; 60 / 120 / uncapped frame limit; camera zoom; reduced motion; blood marks; performance display |
| Aim & controls | Camera lookahead; cross / ring / dot reticle; reticle size and color; optional wall obstruction cue; reload on empty; touch controls |
| Audio | Separate master, effects, ambience, distress-voice, and room/street-reflection levels; the Sound switch mutes without losing the mix |
| HUD | HUD size from 85% to 130%; Standard / Compact detail; guidance level |

The aim path uses the simulation's solid-wall intersection math. It indicates cover, not hit probability, bullet range, or actor hits. Disabling **Reload when empty** stops the client from requesting an idle reload; pressing R or firing an empty magazine still starts a reload. Input is absolute mouse aim, so there is no artificial mouse-sensitivity multiplier or smoothing slider.

**F3** toggles actual rendered FPS, frame time, p95 frame time, the Canvas 2D backend, and backing-buffer dimensions. The frame cap does not change the simulation's fixed step or the co-op server's timing. Menus and paused rendering are capped at 30 FPS, and hidden-page drawing stops. A lower canvas resolution does not lower HUD text resolution or change cursor-to-world mapping.

Automatic rendering limits the pixel budget to about 1.6 million in Performance, 2.07 million in Balanced, or 5.3 million in High. At a 2560 × 1440 viewport and device-pixel ratio 1, Balanced Auto draws a 1920 × 1080 battlefield; 100% draws the full 2560 × 1440. The effects quality and explicit resolution controls are independent. Native DPR is bounded at 2, and the minimum render density is 0.5.

Rendering reuses the baked district, samples only the visible map rectangle, caches smoke and light textures, and reduces decorative particles by quality. Full-screen CSS grain compositing and backdrop blur were removed. Squad rows are retained, and unchanged HUD text and health values no longer rebuild the panel. Smoke visibility, night visibility, injury cues, actors, and objectives remain at every quality.

### Desktop verification

The 1.4 pass was compared with the published 1.3 build in the same foreground Linux Chromium test browser, using a Cordon/Story/leader scene with audio off. The 2560 × 1440 iframe had a genuine 2560 × 1440 layout and was scaled for inspection; the 1280 × 720 iframe was unscaled. These are browser-environment measurements, not a benchmark of the user's computer. Samples were taken after loading and settling; ordinary variation is expected.

| Viewport | Build / settings | Actual canvas buffer | Observed FPS |
| --- | --- | --- | --- |
| 2560 × 1440 | 1.3 baseline | 2560 × 1440 | 14.2 |
| 2560 × 1440 | 1.4 Balanced, full resolution | 2560 × 1440 | 30.1 |
| 2560 × 1440 | 1.4 Balanced, 75% (same density as new Auto) | 1920 × 1080 | 50.7 |
| 2560 × 1440 | 1.4 Performance, Auto | 1687 × 949 | 60.0 |
| 1280 × 720 | 1.3 baseline | 1280 × 720 | 54.5 |
| 1280 × 720 | 1.4 Balanced, Auto | 1280 × 720 | 60.0 |

Browser checks also covered scaled/compact HUD layout, changing settings and resetting them, mouse aiming and firing, holding movement while issuing Regroup, and portrait/landscape touch layouts. The desktop test does not establish high-refresh performance on a physical 120 Hz display or Internet co-op latency.

## Private two-player co-op

1. Choose **Create co-op squad** and enter a callsign.
2. Share the six-character room code or use **Copy invite link**. Your friend opens the link or chooses **Join squad** and enters the code.
3. In the briefing, the room host chooses the mission and difficulty. Use **Swap player roles** to decide who leads, then choose **Deploy squad**.

The squad always contains exactly four soldiers:

| Soldier | Role | With two connected players |
| --- | --- | --- |
| Hale | Squad leader | Human; gives squad orders |
| Mercer | Grenadier | Human; moves and fights independently; launcher and binoculars |
| Ames | Medic | Computer-controlled |
| Webb | Machine gunner / M249 SAW | Computer-controlled |

The room host manages deployment, mission settings, restarts, and role swaps. Hosting is separate from leading: the host can play Mercer while the invited player controls Hale. **Swap player roles** is available to the host in the briefing and the mission's field menu, and changes the assigned soldiers without restarting the mission. Squad-command permissions follow Hale, regardless of who hosts.

A room can deploy with one person, and a friend can join an available seat during the mission. AI fills an unoccupied Hale or Mercer position, so there are three computer-controlled soldiers with one human and two with both humans connected. Rally progression and convoy movement account for both living human players; extraction still requires the surviving squad to assemble. Either human can stabilize crew or clear an obstruction.

### Connection recovery and room lifetime

Once the server detects a disconnection, AI takes over that soldier with the same health, ammunition, and position. The disconnected player's seat is reserved for **30 seconds**, during which the client attempts to reconnect with its saved session credentials. After the reservation expires, the player must join again using the room code if a seat is available. Stale movement and fire inputs become neutral after 500 ms, even before the connection is declared lost.

If the host disconnects, the remaining player becomes host after **5 seconds** without changing their squad role. These timers start when the server detects the disconnect. Explicitly leaving releases the seat immediately and promotes the remaining player immediately.

Rooms exist only in server memory. With no connected humans, mission simulation stops; a disconnected empty room expires after one minute, and inactive rooms expire after 15 minutes. Explicitly leaving the final seat closes the room. A server restart also clears rooms, so reconnecting is temporary session recovery, not a saved mission checkpoint. Session credentials are kept in the current browser tab's session storage; no account is required.

**Opening the field menu, map, or help does not pause an online mission.** Local held input is released while the other player and the shared world continue. Solo pause retains its existing behavior.

## Roles and controls

As **Hale**, command Move, Regroup, Hold, and Assist. As any other soldier, request Ready, Wait, or Need help. When Hale is computer-controlled, he navigates mission objectives and waits if you fall behind; with a human Hale, that person leads. Solo players select any standing soldier from the HUD or pause menu without restarting. In co-op, the room host swaps the two players' assignments from the briefing or field menu.

| Input | Action |
| --- | --- |
| WASD or arrows | Move |
| Mouse / left button | Aim / fire |
| Shift | Sprint; firing is disabled while sprinting |
| E, held | Assist, stabilize, clear an obstruction, or bandage yourself |
| R | Reload |
| G | Throw smoke toward your aim |
| 1–4 | Select Hale / Mercer / Ames / Webb in solo |
| B / V | Mercer: toggle binoculars / launch a grenade toward aim |
| Right click or T | Place a squad destination in leader mode |
| Q / H / F | Regroup / Hold / Assist; member mode uses Ready / Wait / Need help |
| M | Battlefield map |
| Escape | Pause in solo; open the field menu in co-op |
| F3 | Toggle frame-rate and render-resolution display |

Touch uses a full-screen battlefield with translucent controls. Both sticks begin neutral where the thumb lands. Drag the left stick gently to walk and farther to sprint. A light right-stick drag aims, and pushing farther fires. Sprint stops while aiming or assisting. By default, an empty magazine reloads automatically when ammunition remains; Settings can disable the idle reload request. Reload stays above the movement stick. **Gear** opens grenades and specialist equipment; contextual **Assist** appears for nearby wounded people, rescue work, route obstructions, or self-bandaging. As Hale, tap visible ground to move the squad; the dedicated **Regroup** button brings them back. **Squad** opens soldier selection, Move targeting, Hold, Assist, pings, and support. When following Hale, the dedicated button becomes **Ready** and the menu is named **Radio**, with Ready, Wait, and Need help requests. **Ping a place**, or a normal overview-map tap, marks a location without changing movement orders. Mercer also has Binos and 40 mm controls. Opening the map or field menu, changing touch mode, rotating the phone, or switching soldier releases held input. The field menu can enable touch controls manually. Landscape and portrait layouts are supported. Reduce motion suppresses the drifting atmosphere.

Audio starts only after a user gesture, and can be disabled. Rifle and opposing-fire reports use distinct recorded samples, processed for distance and stereo position. A helicopter pass fades after the Cordon insertion. Recorded wind, footsteps, reload handling, and convoy engines remain quieter than nearby shots. Samples total approximately 530 KB and load asynchronously, with procedural fallback.

Squad members navigate around buildings and through open doorways, fire at visible armed opponents, and help downed teammates. The medic can recover either human player. Ammunition, launcher rounds, smoke, and bandages are limited. Squad members who are down for too long can be lost. In solo, a standing teammate remains selectable after your current soldier is lost; in co-op, the surviving player can continue after the other is lost. The shared mission fails when the whole squad is incapacitated or neither co-op player soldier can recover. Mission results emphasize survival, rescues, civilian harm, and completion time rather than kills.

## Historical framing

The setting is grounded in the October 1993 battle and its shift from raid to rescue. Names, dialogue, squad composition, maps, compressed timing, and outcomes are fictional. The game acknowledges U.S., Malaysian, and Pakistani participation in the relief effort and distinguishes Somali civilians from armed fighters. Civilians are unarmed, seek shelter, are excluded from AI targets, and can be injured by player fire; that harm is recorded in the debrief. No film dialogue, likenesses, music, or art is used.

Primary references are included in the game's **Historical context** panel:

- [U.S. Army Center of Military History: The U.S. Army in Somalia, 1992–1994](https://history.army.mil/portals/143/Images/Publications/catalog/70-81-1.pdf)
- [U.S. Army veteran accounts of the Mogadishu rescue](https://www.army.mil/article/113311/we_didnt_leave_anybody_behind_10th_mountain_division_veterans_reflect_on_mogadishu_rescue_missi)
- [U.S. Army: veterans reflect on the raid plan and battle](https://www.army.mil/article/156778/veterans_reflect_on_battle_of_mogadishu)
- [U.S. Department of State: Somalia, 1992–1993](https://history.state.gov/milestones/1993-2000/somalia)

## Run and validate

Requires Node 22 or later. Install the locked dependencies before starting the development server or running the complete test suite:

```sh
npm ci --prefix games/chalk --ignore-scripts
npm start --prefix games/chalk
```

Both `npm start` and `npm run dev` use `server/index.mjs`, which serves the browser assets and the WebSocket endpoint together. The local server defaults to port 3000, accepts `PORT` or `--port`, and supports `--host`. Local browser sessions connect to the same server's `/ws` endpoint. Use separate browser sessions to exercise two independent players; refreshing an existing tab resumes its saved session where possible.

Validation commands, run from the repository root:

```sh
npm run build --prefix games/chalk
npm test --prefix games/chalk
npm run test:server --prefix games/chalk
```

The static `build` checks browser-module syntax and runs the simulation, operations, navigation/civilian, input, guidance, renderer, settings, frame-pacing, client, and server-assignment tests. It excludes actual WebSocket transport tests and does not require installing the server's `ws` dependency. The six APC crew protocol/transport tests remain mandatory in both the full suite and `test:server`. `npm test` runs the complete suite, including actual WebSocket connections. `test:server` runs the backend and simulation regression tests used by the backend deployment.

The simulation is deterministic and independent of the DOM. The suite covers solo and co-op simulation, role/combat behavior, touch and desktop input, client and server transport, renderer/camera behavior, shared visibility, world variation, settings, frame pacing, building interiors, narrative consequences, casualty persistence, blood, and audio scenes. Coverage includes all ten operation definitions, physical equipment and delivery, reconnaissance, escorted residents, campaign boundaries, civilian shelter behavior, doorway navigation, independent human movement, two remaining AI squad mates, command permissions, role exchange, AI recovery of either human, shared interaction progress, cohesion and extraction, disconnect takeover, authenticated reconnect, host promotion, expired rooms, stale controls, one-shot actions, snapshot recovery, and WebSocket/HTTP boundaries. Earlier co-op release checks covered two separate browser sessions, four-person rosters, a member hosting while their friend leads, role swaps, field menus, invite links, reload recovery, and the deployed service with two real clients. Version 1.6 adds automated protocol, finite launcher ownership, observation cancellation, and seeded map reconstruction checks. Two separate browser tabs also verified the local current-version service: a grenadier host and leader guest, exactly two AI soldiers, binocular controls, launcher ammunition changing from four to three, and a role exchange retaining those three rounds. Browser QA covers direct ground orders, all four solo selections, binocular/launcher controls, and portrait/landscape layouts at 390 × 844 and 844 × 390. These checks do not include physical multi-touch hardware or iPhone/Safari.

## Farwake reuse and networking

The co-op transport reuses code from Daily Flyer's `feat/farwake-galaxy` branch at [commit `756fee9ba7456b028fda0dc714829edf33a713ed`](https://github.com/shnider42/daily_flyer/commit/756fee9ba7456b028fda0dc714829edf33a713ed):

- `public/snapshot-delta.mjs` reuses Farwake's lossless snapshot-delta codec.
- `server/timing.mjs` reuses Farwake's fixed-step scheduler.
- The room server adapts Farwake's authoritative simulation, authenticated session recovery, command validation, bounded input handling, and backpressure rules to private two-person CHALK rooms. A skipped send does not advance a client's delta baseline.
- The client adapts input coalescing, bounded local movement prediction, remote interpolation, and full-snapshot recovery to CHALK's movement, mission state, and role changes.

The server advances the shared simulation at 30 Hz, accepts controls at 30 Hz, and sends snapshots at 10 Hz. Combat, ammunition, AI, objectives, and role assignments remain server-owned; local prediction only smooths movement. Static city geometry is generated from the shared mission seed, while snapshots carry the current actors, objectives, and mutable world props. Online rooms are temporary and limited to two humans; public matchmaking, voice/text chat, and persistent remote saves are outside this version.

Files:

- `public/sim.mjs`: collision, navigation, combat, squad AI, and mission progression.
- `public/mission-definitions.mjs`, `operations.mjs`: six operation sequences, campaign boundaries, physical cargo, observation, and mission interactions.
- `public/encounters.mjs`: finite authored enemy groups and deliberate sniper positions.
- `public/civilian-behavior.mjs`: civilian danger reactions, reachable shelter, cowering, and shelter retention.
- `public/building-geometry.mjs`: deterministic doorways, walls, rooms, and shared solid geometry.
- `public/world-variation.mjs`: deterministic district footprints, alleys, courtyards, and decoration.
- `public/squad-roles.mjs`: shared role loadouts, movement, and directional observation ranges.
- `public/visibility.mjs`: wall/smoke sight polygons, shared contact checks, and cached terrain memory.
- `public/renderer.mjs`: original Canvas 2D artwork, cached city/interiors, roof cutaways, camera, effects, and map.
- `public/app.mjs`, `touch-input.mjs`, `desktop-input.mjs`, `index.html`, `style.css`: menus, input, HUD, and debrief.
- `public/settings.mjs`, `performance.mjs`: validated local preferences, rendering budgets, frame pacing, and diagnostics.
- `public/audio.mjs`: menu/mission audio scenes, recorded rifle, helicopter, wind and command/radio samples, with procedural foley and distant impacts. Source credits and CC0 licenses are in `public/audio/CREDITS.txt`.
- `public/audio-environments.mjs`: cached procedural room/street responses and bounded source/listener geometry for reflection routing.
- `public/coop-client.mjs`: client connection, session recovery, state hydration, movement prediction, and interpolation.
- `public/destruction.mjs`, `combat-profiles.mjs`, `acoustics.mjs`: deterministic wall damage, shared threat/ballistic profiles, and propagation timing.
- `public/coop-protocol.mjs`, `snapshot-delta.mjs`: shared wire contract, input cleaning, and snapshot codec.
- `public/network-config.mjs`: same-origin local WebSocket selection and the production backend address.
- `server/index.mjs`: combined local HTTP/WebSocket server and production backend entry point.
- `server/rooms.mjs`, `protocol.mjs`, `timing.mjs`: room lifecycle, authoritative simulation, session verification, and scheduling.
- `server.mjs`: legacy static preview server; the package scripts now use `server/index.mjs`.

No accounts, analytics, chat, user uploads, or durable remote saved games are used.

## Deployment

Repository: `shnider42/daily_flyer`, dedicated branch `feat/chalk-mogadishu`.

The existing `dfe-chalk` static site serves the browser game. The separate `dfe-chalk-coop` Node web service runs private rooms on Render's free plan in Virginia. Keep unrelated DFE branches and services unchanged.

| Setting | Static frontend | Co-op backend |
| --- | --- | --- |
| Service | `dfe-chalk` | `dfe-chalk-coop` |
| Branch | `feat/chalk-mogadishu` | `feat/chalk-mogadishu` |
| Build command | `npm run build --prefix games/chalk` | `npm ci --prefix games/chalk --ignore-scripts && npm run test:server --prefix games/chalk` |
| Publish directory | `games/chalk/public` | — |
| Start command | — | `node games/chalk/server/index.mjs` |
| Health endpoint | — | `/health` |
| Node version | `NODE_VERSION=22` | `NODE_VERSION=22` |
| Automatic dependency installation | `SKIP_INSTALL_DEPS=true` | `SKIP_INSTALL_DEPS=true`; the build command installs explicitly |

Set `CHALK_ALLOWED_ORIGINS=https://dfe-chalk.onrender.com` on the backend. The browser's configured production endpoint is `wss://dfe-chalk-coop.onrender.com/ws`; solo play does not depend on this service. Render supplies `PORT`, and the server binds to `0.0.0.0`. Deploy compatible client and server protocol versions together. Rooms are held in one process, so restarts clear them and additional backend instances require a shared room-routing design.
