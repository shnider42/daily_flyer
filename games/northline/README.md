# Northline — Street & Circuit

An original DailyFlyer 2D top-down driving game. Driver-inspired city jobs and pursuits connect to a Gran Turismo-inspired garage, driving school, and circuit career. Cars, maps, visual assets, and sound are original.

## Play

- **City free drive:** explore Northline Harbor with traffic and no time limit.
- **Special delivery:** complete ordered checkpoints before the 70-second deadline.
- **Lose the tail:** survive the opening pursuit, then stay out of patrol sight for six seconds. Stopping while boxed in lets police catch you.
- **Circuit races:** six cars and three laps at Harbor Ring, Pine Ridge, and Westfield Airfield.
- **Driving school:** timed B, A, and S license laps, with bronze/silver/gold targets. Licenses open later venues.

You start with a Fable Metro 1.6 and 5,000 credits. Five more fictional cars cover rear-drive coupes, V8 muscle, AWD rally, a lightweight roadster, and a GT car. Fit three stages of engine, tire, brake, and weight upgrades. Tune handling balance and final gearing; paint changes are free. Front-, rear-, and all-wheel-drive cars have different responses to throttle and handbrake.

Solo traffic, racers, and police run locally. Solo progress is saved in browser localStorage under `northline.career.v1`; it does not sync across devices. Settings includes save export and import. Changing hostnames creates a separate browser save unless you export/import it. Online rooms use a shared authoritative game server, described below.

## Online multiplayer

Open **Online** or **Drive with friends** at https://dfe-northline.onrender.com/.

1. Choose a driver name and any of the six stock loaner cars.
2. Create a room and share its six-character code or **Copy invite link**.
3. Friends join, choose their cars, and select **Ready to drive**.
4. The host chooses a circuit and 1, 3, or 5 laps, then starts the race. Races need 2–6 connected players.

**City cruise** can start alone and accepts friends after the drive starts. All players share the same eight traffic cars. Circuit grids close once the race begins. The host can end a drive and return everybody to the lobby; another connected driver becomes host if the host leaves or disconnects.

Online races use stock cars, automatic gears, and server-validated ordered checkpoints. All six cars are available without solo unlocks. Vehicle performance differs between models; use the same model for a matching-car race. Recovery returns to the last confirmed checkpoint and adds four seconds to the final time. Once the first driver finishes, the others have 30 seconds to finish. There is also an eight-minute race limit. Online results do not award or spend solo career credits.

Opening menus parks your car; **the online world keeps running**. Input stops after a stale connection. A disconnected seat is held for 30 seconds and the client retries automatically. After a page reload, open Online and select **Reconnect to previous room** promptly. Resume tokens stay in tab-scoped sessionStorage and are not included in invitation links. Names and car selections are device preferences, not accounts.

Rooms live in server memory. Server restarts/deployments close existing rooms; create a new room afterward. The initial backend uses Render's free instance, so an idle server may take about a minute to start. The connection panel displays its progress and allows cancellation/retry. There is no public matchmaking, account login, persistent leaderboard, chat, or cloud garage save.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Accelerate | W / Up | B / Gas |
| Brake, then reverse | S / Down | A / Brake |
| Steer | A/D or Left/Right | Left steering stick |
| Handbrake | Space | X / Slide |
| Recover car | R | Y / Reset |
| Pause | Esc / P | Pause button |
| Manual shift | E up / Q down | Automatic transmission |
| Cycle camera zoom | C | Settings |

Touch controls use the existing DFE pointer-ownership primitives. The fixed diamond is Y top, X left, B right, A bottom. Settings includes whole-control opacity, steering-stick size, button size, edge distance, vertical lift, dead zone, sensitivity, handedness, and optional automatic throttle. Hit targets fit the viewport with a 44px minimum. HUD opacity is separate from touch-control opacity.

Recovering costs four seconds during timed events; free drive has no penalty. All ordered course gates must be passed forward. Crossing the finish line backward or cutting directly across the center does not complete a lap.

## Development

The frontend uses plain ES modules and Canvas 2D with no build step or external art. Solo play can still be served from `public/` as a static site. The multiplayer backend is a separate Node package using pinned `ws`.

```sh
npm --prefix server ci
npm run dev
```

Open the printed local server address (default port 3000). The Node server serves `public/` and accepts WebSockets at `/ws` on the same port. It also accepts `--host` / `--port` CLI arguments for managed previews. Run `npm test` for physics, career, mobile input, authored routes, pursuit, room authority, transport, prediction, and live two-client protocol checks. Run `npm run check` for syntax checks.

`public/online-config.mjs` holds the published WebSocket endpoint; localhost automatically uses its own `/ws`. GitHub stores frontend files in `games/northline/public/`, and the server detects either this layout or the local `public/` layout. See [server/README.md](server/README.md) for deployment commands, resource limits, origin policy, and environment configuration.

| Module | Responsibility |
| --- | --- |
| `app.mjs` | UI, event state, fixed-step simulation, HUD, camera, saves |
| `physics.mjs` | Vehicle dynamics, drivetrains, upgrades, collision response, route driving |
| `world.mjs` | Authored city/circuit geometry and procedural Canvas artwork |
| `race-rules.mjs` | Ordered gates, laps, ranking, grid placement |
| `pursuit.mjs` | Road-graph pursuit routing and visibility |
| `career.mjs` | Economy, ownership, license unlocks, save validation |
| `controls.mjs` | Keyboard and DFE touch adapter with fitted geometry |
| `audio.mjs` | Procedural engine, tires, road noise, and event cues |
| `online-client.mjs` | Room protocol, tab sessions, retry/cancellation, input transport |
| `online-driving.mjs` | Local prediction, reconciliation, remote interpolation |
| `online-ui.mjs` / `online.css` | Create/join, ready grid, room controls, results |
| `server/game.mjs` | Authoritative rooms, physics, traffic, scoring, host/reconnect lifecycle |
| `server/index.mjs` | HTTP/WebSocket service, limits, heartbeat, static serving |

Shared touch source is under `shared/mobile-controls/`; served copies are under `public/dfe-controls/`. Sync these copies together when changing a shared primitive. The source was adopted from the DFE mobile-controls guide and primitives available in the `dfe-tight-lines` working copy on December 2, 2026. Adoption here does not change another game.

## Validation and limits

The automated suite covers economy constraints, duplicate payouts, corrupt saves, all six cars on all three circuits, ordered lap scoring, collision response, route continuity, offset traffic lanes, and pursuit replanning. All driving events were also exercised through the main application functions in a Node DOM harness. The keyboard acceleration, pause/resume, workshop purchase, and saved upgrade were checked in Chromium.

Browser QA used actual game iframes at 320×568, 390×844, and 844×390. Synthetic simultaneous PointerEvents went through the game's real controls and moved the car. Checks covered third-pointer interference, independent release, pause cancellation, rendered target sizes, hit-testing, and a saved opacity slider. This is browser emulation, not a physical iPhone Safari comfort or performance test.

Multiplayer validation adds actual WebSocket clients creating/joining rooms, readiness, synchronized movement, recovery penalties, host transfer, automatic reconnection, and city late joins with shared traffic. Server tests drive two simulated human entrants through every authored circuit. Client tests exercise delayed snapshots, prediction reconciliation, interpolation, stale controls, and retry cleanup. Application tests check online/solo transitions and confirm that online results do not mutate the solo career.

Two Chromium tabs were exercised through the real create/join UI, a copied invite link, readiness, race start, driving, pause, page-reload reconnection, switching to city cruise, leaving, and host transfer. Lobby layout fixtures using the actual HTML/CSS/UI module passed at 320×568, 390×844, 844×390, and 1366×768, including 44px targets, hit tests, overflow, and safe rendering of driver names. These are browser and protocol tests, not a physical-phone or geographically distributed human race test.

The game uses fictional cars, one city, three circuits, and time-based license challenges. It does not include licensed manufacturer models, a story campaign, or an advanced tire/temperature simulation. Handling, collision feel under high latency, and room capacity should be tuned from human play feedback.
