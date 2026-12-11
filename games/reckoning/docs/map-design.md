# Battlefield maps and environmental systems

The battlefield expansion keeps the campaign's chapter and mission identifiers. Existing saves still select the same story branch. The new optional operations are independent accounts; their historical scope and fictional viewpoints are documented in [operation-history.md](operation-history.md).

## Authored layout coverage

Every existing WWII mission and variant now selects a larger authored layout. Roads, room entrances, crossing gaps, first contact and objective stages have fixed purposes. The seed varies surface dressing rather than moving the battlefield's essential geometry.

| Existing mission | Authored terrain | World size |
| --- | --- | --- |
| `poland-bridge` | Village streets, river, stone bridge and southern ford | 2800 × 1880 |
| `france-relay` | Canal approaches, coastal fringe, damaged village and bridge | 2800 × 1880 |
| `barbarossa-relay` | Intersecting forest tracks, groves, forester's buildings and relay | 2640 × 1840 |
| `winter-withdrawal` | Snow-covered river village with two crossing routes | 2800 × 1880 |
| `rear-road-rescue` | Industrial blocks, open ruined interiors, siding and factory crossing | 2720 × 1840 |
| `deserter-road` | Forest escape route without military air events | 2640 × 1840 |
| `normandy-withdrawal` | Enclosed fields, gaps in hedges, sunken lane, farms and church | 2800 × 1920 |
| `eastern-courier` | Forest contact route and scattered civilian shelter | 2640 × 1840 |
| `continued-retreat` | French town, market crossing, church and side streets | 2720 × 1840 |
| `eastern-surrender` | Forest route to the contact point | 2640 × 1840 |
| `western-surrender` | Normandy field boundaries without a new parachute drop | 2800 × 1920 |

The three existing WWI opening maps retain their bespoke trench and village geometry. Their wire, timber, earthworks and buildings participate in the same destruction system. Isolated field tests retain their own purpose-built geometry.

Optional Dunkirk, Tobruk, Stalingrad, Kursk, Ortona, Carentan, Ardennes and Berlin operations share the material and scale conventions. They have different layouts and tasks:

- Tobruk uses a 3040 × 2040 desert plan with stone works, wire gaps, gun pits and exposed cable routes.
- Kursk uses a 3040 × 2080 field plan with drainage positions, a low ridge, dispersed armour and longer lanes.
- Stalingrad and Berlin use open ruined rooms, masonry, industrial or tram details and broken city blocks.
- Ortona uses closer streets, connected courtyards, plaster and terracotta tones.
- Carentan uses a canal crossing and a church observation position. Its airborne infantry are already on the ground.
- Ardennes has four distinct stages: approach, hold, bridge demolition and withdrawal by the southern crossing.

These are fictional local actions and compressed tactical plans, not surveyed reconstructions of the named battles.

## Destruction changes the space

`prepareBattlefield` assigns material integrity to existing obstacles. Explosions damage nearby structures according to distance from their rectangular footprint. Timber, wire and hedges are easier to breach than masonry or earthworks. Buildings can first become visibly damaged, then collapse.

When a structure collapses, its blocking rectangle is removed. Sight lines and navigation immediately use the new geometry. Bounded rubble records preserve the material and position for the cached ground painter. Rubble slows movement through `battlefieldSpeed`; it does not leave an invisible wall. Map rebuilding occurs when the damage stage changes, not for every particle or frame.

Bridges use passable spans between impassable river strips. A collapsed span adds water collision at the actual gap. It does not block projectiles or sight. Every river map retains a second crossing. Surviving actors inside a newly collapsed span are moved to the nearer bank so no actor remains trapped within impassable geometry.

The Ardennes demolition interaction is beside its actual bridge. After the charge fires, the extraction route crosses the river at the ford. Its alternate route is verified using the same pathfinder used by the game.

Armoured vehicles and lorries provide real cover and react to explosive damage. Their drawn hulls and collision rectangles share positions. This remains a top-down infantry game; it is not a vehicle physics simulation.

## Civilian and air activity

Civilians have independent positions, shelter destinations and movement. Nearby shots and explosions cause them to seek shelter. They are not counted as combat targets or rewarded as kills; combat owns the consequences when they are injured. The environment module does not secretly restore their health or prevent lethal combat damage.

Opening the Berlin passage assigns residents a route to the extraction area. The `assisted` flag records that the passage was opened for them. The `evacuated` flag is only set after they reach the destination. Ordinary autonomous sheltering does not become a player rescue statistic.

Aircraft have timed passing shadows and sound cues. The original 6 June Normandy operation includes a transport pass, visible descending parachutes and a small infantry group that joins the battlefield after landing. Carentan does not repeat a D-Day parachute drop. Escape branches do not inherit military air events from their base terrain.

## High observation positions

Church steps and the Kursk ridge use explicit `vantageZones`. These return an elevation and sight bonus to combat. Longer visibility can ignore low obstacles while full-height buildings continue to block the view. The platform's position is represented in the same top-down plane as infantry; this is a deliberate gameplay abstraction, not a claim that the current engine models multiple physical floors.

## Integration points

`theater-worlds.mjs` exports `createTheaterWorld(mission, rng, palette)`. It returns `null` for the WWI openings and isolated field tests so those continue to use their existing generators. Other WWII missions receive the normal world fields plus roads, fields, floors, water, bridges, props, landmarks, rubble, civilians, vehicles, air events and observation zones.

`battlefield.mjs` exports:

- `prepareBattlefield(world, mission)` — material integrity and vehicle collision.
- `damageBattlefield(world, blast, {actors})` — geometry mutation and damage events.
- `completeBattlefieldTask(world, task, {actors})` — demolition and civilian passage actions.
- `updateBattlefield(world, dt, context)` — civilian movement and bounded air events.
- `vantageAt(world, actor)` and `battlefieldSpeed(world, actor)` — spatial modifiers.
- `paintBattlefieldGround`, `paintBattlefieldObstacle` and `drawBattlefield` — cached and dynamic rendering.

The world painter uses authored roads rather than drawing an artificial road directly between successive objectives. Dynamic objects use the same earth, cloth, metal, masonry and vegetation colors as the static map.

## Validation

`tests/theater-worlds.test.mjs` checks all eleven existing WWII mission variants and eight optional operations for walkable spawn points, distinct objective stages and connected paths. It includes vehicle collision, valid national weapon profiles and period availability. Additional checks verify actual sight and collision changes after masonry destruction, the alternate route after bridge demolition, civilian arrival before evacuation credit, and the different air-event behavior of Normandy, Carentan and the escape branch.

These checks establish geometry and state behavior. They do not replace playtesting for tactical difficulty, mobile frame rate or the perceived balance of combat and travel.
