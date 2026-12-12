# Random Operations

Version 1.27.0 adds a generated scenario mode alongside Chalk's authored campaign and standalone missions.

## Start a battle

1. Select **Random operations** from the main briefing.
2. Choose Street contact, Combined arms, Night recovery, Crossing defense, Structural demolition, 4v4 match or Watch a battle. Adjust any of the settings below.
3. Use **Reroll map** to change the terrain, or **Reroll orders** to retain the map and reroll the scenario type, lighting and scenario seed. **Surprise me** starts from a randomized preset.
4. Check the map preview and stated win/defeat conditions. Deploy locally, or create a private room and share its room link. A saved setup link is separate from a live room invitation.

The last configuration is stored on the device. **Copy setup link** includes both seeds and every supported modifier. Paste a setup link or code into the builder to restore it. Map geometry depends only on the map seed, terrain type and map size, so changing forces or objectives does not move the walls.

## Modes and teams

| Setting | Behavior |
| --- | --- |
| Solo with computers | Control one of your team's four soldiers and switch using the existing squad cards or bindings. The opposing side is computer controlled. |
| Co-op against computers | One to four human seats on the selected Blue or Red side. |
| Two teams | One to four human seats per side; at most eight humans in one private room. |
| Computers only | Both sides run the same authoritative simulation. Select a friendly soldier to follow or open the overview map. |
| Computer teammates | Fills unclaimed playable slots. If disabled, unused slots stay out until a human deploys into them. Opposing computer forces remain available in solo/co-op. |
| Additional squads | Zero to three independent three-person squads on each side. The Blue/Red labels are absolute, regardless of which side the player chooses. |

Human players can select only an available soldier on their own team. A reconnect retains the same soldier's health, ammunition and crew state; it does not revive a casualty. Team changes are allowed in the versus lobby. A shared match continues when a player opens a menu. Campaign co-op remains two humans.

## Goals and end conditions

All modes can also end when a playable team has no standing soldier and no recoverable casualty or scheduled replacement. Friendly independent medics can preserve a recoverable team while they can reach and treat its casualties. Both teams exhausting themselves in the same authoritative step is a draw.

| Game type | Objective and result |
| --- | --- |
| Elimination | Exhaust the opposing playable squad and its available replacement tickets. A timer expiring without elimination produces a draw. |
| Sector control | Capture and hold A, B and C. Uncontested capture changes ownership; owned, uncontested sectors produce points. Reach the configured score or lead at the deadline. Equal scores at the deadline draw. |
| Recover & extract | Hold Assist near the case for two seconds, carry it home and hold Assist at your extraction for four seconds. Computer carriers perform the same physical actions. The enemy carrier's exact location requires team sight. No extraction before the deadline is a draw. |
| Hold out | Blue defends, Red attacks. Red wins by holding the defense area without a Blue defender for twenty seconds; Blue wins by lasting through the timer. The timer is at least one minute. |
| Demolition | Blue destroys the marked building with heavy ordnance or holds Assist near the objective for six seconds to plant a charge. The charge has a twenty-five-second fuse; Red can spend six seconds defusing it before detonation. Blue wins after the structure actually collapses. Red wins if the time limit expires first. Destruction and collapse stay enabled for this mode. |

Time limits range from zero (unlimited where permitted) to sixty minutes. Sector targets range from 5 to 300. Replacement tickets range from zero to thirty per team and are separate from reserve fireteam call-ins.

## Map, equipment and modifiers

Town blocks, fields/farmhouses, industrial yards and river crossings have different terrain and cover. Several permanent river crossings preserve connected infantry and armor routes. Map widths range from 1,800 to 4,200 world units in 200-unit increments; height is 80% of width. Existing world scale is eight units per displayed game metre.

Each team can have zero to two tanks/APCs. Vehicles use physical driving, finite ammunition, crew seats, oriented hull collision and component damage. Generated computer armor routes follow connected road centerlines instead of cutting diagonally through buildings.

Balanced, Assault, Recon, Combined arms and Random equipment presets use the existing eight roles. **Choose each loadout** configures all four slots independently for both sides. The modifier controls also cover dawn/day/dusk/night, zero to twenty-four civilians, friendly fire, near-miss suppression, revives, fog of war and dynamic events.

Computer civilians seek shelter in response to nearby firing. Civilian losses are recorded and penalized; there is no separate configurable civilian-loss defeat threshold in this release.

## Off-map support and orders

Open the existing desktop orders panel or **Squad / Radio** on mobile. Choose a support type, then choose its destination on the overview map. The panel shows remaining commitments and the shared twelve-second radio cooldown. A marker shows the team's accepted incoming request and arrival countdown.

| Support | Budget and action |
| --- | --- |
| Artillery | Enable/disable and zero to ten missions per team. Each mission fires three shells at the selected area, beginning after four seconds. |
| Airstrike | Enable/disable; two strikes per team when enabled. |
| Smoke screen | Three requests per team; a temporary smoke screen after the request delay. |
| Supply drop | Two crates per team, eight uses per crate. Hold Assist beside a crate to restore limited rifle ammunition and a medical charge. |
| Reinforcements | Enable/disable and zero to five reserve fireteams per side. Each request brings three computer soldiers through that team's deployment area after eight seconds; they do not appear at the clicked target. |

Artillery and airstrike targets require current team sight. Dynamic events let fully computer-controlled teams use the same finite support budgets; they do not create unlimited ammunition or hidden omniscient strike targets. Existing move, follow, hold, assist, tactical ping and vehicle-hold commands remain available. This is a bounded call-in system, not a simulated distant strategic front.

## Destruction and collapse

Destruction and whole-building collapse have separate switches. Building durability ranges from 0.5× to 2×. Timber, masonry and reinforced structures respond differently to explosives. Distributed fictional support bays require damage in several areas; continuing to strike an already-destroyed bay alone does not flatten the building. Small-arms fire and ordinary fragmentation do not substitute for suitable heavy ordnance.

Rockets, tank cannon, artillery, airstrikes and demolition can damage the supports. A destabilized building shows structural damage and gives a short warning (1.6 seconds) before collapse. Anyone still inside its footprint dies, including downed people, civilians and vehicle occupants. People who get clear before the collapse remain outside its lethal footprint. The casualty system cleans up crew seats, drops carried objectives, records civilian consequences and spends applicable replacement tickets once.

Collapsed walls stop blocking movement and sight. Persistent rubble and revised geometry are shared with late-joining clients. Long walls, hedges and other cover are split into bounded destructible sections; wood, metal, stone, sandbag and concrete cover have different resistance. The same structural module is integrated into Chalk's authored missions.

## What carries over from The Long Reckoning

The Reckoning review informed material-dependent damage, visible deterioration, physical shelter routes, navigation/visibility revisions, repeatable standalone battle fixtures and completed physical objectives. The seeded generator, configurable two-team simulation, structural support/collapse model, off-map budgets and generated armor routing are new Chalk work. The complete Reckoning ambient rolling-barrage scheduler was not imported.

## Validation and limits

The release gates cover the existing campaign, crew controls and networking plus generated route connectivity, determinism, all five objective rules, physical collapse casualties, team visibility, snapshot reconstruction and bounded state. The network integration uses eight actual local WebSocket clients with independent movement, four seats per side, capacity rejection, reconnect and stale-input checks. Browser checks cover two opposing clients, setup sharing, map-preserving rerolls, Red solo, computer-only play, return to the campaign and portrait/landscape phone-sized layouts.

State is bounded: 400 bullets, 180 effects, 180 scenario bodies, 20 smoke clouds, 32 pending support events, 96 sound events (also expired after three seconds) and 20 radio messages. Initial forces, finite reserves, replacement tickets and fixed supply allowances bound the other populations.

Physical iPhone Safari, perceived audio balance and eight human players over separate internet connections have not been measured. Host-side CPU measurements are not browser frame-rate results. The mode has private rooms and fixed objective templates; public matchmaking, arbitrary condition scripting, procedural multi-mission campaigns and the older design document's lane/relay economy remain future work.
