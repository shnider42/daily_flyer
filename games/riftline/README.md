# RIFTLINE

An original DFE top-down 3v3 MOBA. Six playable heroes, three lanes, a jungle, and a complete core-destruction match. Version 0.1.0.

## Play

Choose a hero, enter a display name, and select **Play with bots** for a local match. Choose **Play online** to create a six-character room code or join an invitation. The room host starts the game; bots fill every open slot. Players can choose a side and hero before the match. A teammate cannot choose an already selected hero on that side. The same hero can appear on the opposing team.

Online games run on one authoritative server. A disconnected player immediately becomes a bot and can reclaim that hero within 60 seconds. Browser session credentials stay in sessionStorage; only the public room code appears in the invite URL. No account or email is required. Matches live in server memory and do not survive a server restart. There is no ranked matchmaking, persistent inventory, or account progression in this version.

## Match rules

- Three lanes: Foundry, Riftway, and Lowlands.
- One tower per lane per team. Destroying any enemy tower exposes the enemy core; destroying the core wins.
- Creep waves every 18 seconds, with melee and ranged creeps; every third wave includes a siege unit.
- Four respawning neutral camps. The Rift Warden appears after 90 seconds and grants 45 seconds of empowered creeps to the team that defeats it.
- Nearby defeated enemies grant XP and gold. Last hits earn bonus gold. Ultimates unlock at level four; maximum level is ten.
- Weapon, Circuit, and Plating gear each have three purchasable ranks. Buy while alive at your fountain, which also restores health and mana.
- Recall is a four-second channel, interrupted by movement, attacks, abilities, or damage. Hero deaths have a timed respawn.
- Relaxed, Standard, and Veteran adjust enemy bot reactions, aiming error, and ability decisions. They do not increase enemy damage.

| Hero | Role | Abilities | Ultimate |
| --- | --- | --- | --- |
| Rook | Vanguard | Shock Ram, Breach, Bulwark | Faultbreaker |
| Vesper | Marksman | Railshot, Sidestep, Trip Flare | Long Watch |
| Volt | Arcanist | Arc Bolt, Static Field, Overcharge | Storm Well |
| Briar | Warden | Thornline, Mend, Brambles | Sanctuary |
| Shade | Duelist | Fan of Knives, Riftstep, Smoke Veil | Execution Line |
| Forge | Engineer | Scrap Cannon, Sentry, Repair Pulse | Siege Rig |

## Controls

| Action | Default |
| --- | --- |
| Move | WASD |
| Aim | Mouse |
| Basic attack | Hold left mouse |
| Skills | Q / E / F |
| Ultimate | R |
| Dash | Left Shift |
| Recall | B |
| Gear | I |
| Scoreboard | Tab |
| Settings / pause | Escape |
| Follow hero | Space |
| Zoom | Mouse wheel or Settings |

Every keyboard/mouse gameplay action can be rebound in Settings; occupied bindings swap. Browser-reserved shortcuts remain subject to browser behavior. Touch uses DFE's shared pointer ownership and shooter layout primitives: left movement stick, right aiming stick with deliberate outer-zone firing, three ordinary skills above the aim stick, ultimate beside it, and a dash above movement. Aim direction persists when the right thumb releases to tap an ability. Recall, gear, scores, and settings remain accessible.

Touch opacity, sizes, lift, and movement dead zone are configurable and saved locally. Layout fitting preserves 44px minimum action targets. Menus, loss of focus, resize, orientation changes, and settings changes clear held input. Offline Settings/Help pause the match; online menus do not pause the shared match. Gear and score views continue running.

## Run and verify

From the repository root:

```sh
npm ci --prefix games/riftline --ignore-scripts
npm test --prefix games/riftline
npm run check --prefix games/riftline
npm start --prefix games/riftline
```

The server defaults to port 3000 and binds to 0.0.0.0. Set `PORT` in hosted environments. Local development also accepts `--host` and `--port` flags. `/health` returns readiness information. `/ws` is the WebSocket endpoint. The public directory is the only served filesystem root.

## Architecture

- `public/data.mjs`: roster, ability descriptions, map paths, camps, gear.
- `public/sim.mjs`: deterministic, JSON-safe gameplay rules used by both offline and server matches.
- `server.mjs`: static HTTP server, room management, 30Hz authoritative simulation, 15Hz snapshots, input validation, lifecycle handling.
- `public/network.mjs`: connection state, room API, session restoration, reconnect, latency reporting.
- `public/renderer.mjs`: cached Canvas2D terrain, original procedural portraits and animated models, projectiles, telegraphs, effects, minimap.
- `public/controls.mjs`: keyboard/mouse bindings and game-specific adapter over the shared DFE pointer controller.
- `public/audio.mjs`: original synthesized, distance-attenuated combat effects.
- `public/app.mjs`: menus, HUD, interpolation, local loop, match progression UI.

Shared mobile sources were adopted explicitly from DFE revision `376ad0f`. Packaged copies are generated with `node scripts/sync-mobile-controls.mjs games/riftline`; never edit the generated copies directly. This branch does not modify other game branches or merge shared changes into master.

## Deployment

Use a single free Render Node web service on branch `feat/riftline`.

- Build: `npm ci --prefix games/riftline --ignore-scripts && npm test --prefix games/riftline && npm run check --prefix games/riftline`
- Start: `node games/riftline/server.mjs`
- Health: `/health`
- Region: Virginia, consistent with the existing DFE game services.

Free hosting may take time to wake after inactivity. No keep-alive automation is included.

## Initial release boundaries

The requested match loop and online rooms are implemented. Terrain trees and rocks are visual dressing, not a full navigable collision mesh. This version has no fog of war, ranked queue, accounts, or cross-match progression. Six-client automated network tests and desktop/phone-sized browser checks are not substitutes for testing six people on different home networks or physical iPhone Safari comfort. See `QA.md` for recorded evidence.
