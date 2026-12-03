# Tight Lines

A 2D top-down fishing game for Daily Flyer, with six waters, distinct fishing methods, tackle upgrades, a catch journal, and both solo and online competitions. Walk the bank or steer a boat, aim a cast, work the bait, strike at the bite, then manage tension while bringing the fish in.

All locations and one starter rod per method are available immediately in solo play. Catches earn credits for upgraded tackle. Fish are logged and released. Progress and settings stay in the current browser. Online rooms do not require accounts.

## Fish with friends

Open **Online**, choose a nickname, and create a room. Share its invitation link or six-character code. Up to six anglers can join the same water and see each other's movement, casts, bobbers, and fights. The host chooses waters and starts competitions. Host duties pass to another connected angler when the current host leaves or disconnects.

The Node server runs movement, fishing, catches, and event scoring. Clients send controls rather than scores or fish. Online rooms provide every rod so everyone has access to the same tackle; this does not unlock purchased rods in solo play. Verified online catches and event rewards merge into the local journal once, including after a short reconnect.

Opening a menu releases your controls while other players and the event clock continue. A disconnected player's place is held for 90 seconds. Leaving a room restores the solo location and loadout. Rooms and active tournaments are in memory and end when the server restarts. Browser-local journals remain available; there is no cross-device account sync.

## Waters and methods

| Water | Starting method | Other available method |
| --- | --- | --- |
| Pinewater Lake | Spin fishing | Float fishing |
| Alder Run | Fly fishing | Spin fishing |
| Cape Breakwater | Surf fishing | Spin fishing |
| Willow Marsh | Float fishing | Fly fishing |
| Northstar Fjord | Deep-water jigging | — |
| Bluewater Shelf | Offshore trolling | Deep-water jigging |

Spin fishing rewards working the lure. Fly fishing has current and line mending. Surf fishing settles bait beyond the breakers. Float fishing focuses on bite timing around cover. Jigging has a native depth slider and a marked fish depth. Trolling moves the boat with the line out and allows pace changes.

The initial collection has **24 fish species, 12 rods, and 14 baits and lures**. Gear changes casting reach, line strength, fight control, and which fish a bait attracts. These values are game tuning, not verified real-world tackle specifications.

## Competitions

Six events use five scoring formats: best three fish by combined weight, total length, heaviest single fish, number of different species, and total weight. Some events restrict the fishing method. Only actual landed catches contribute to the player's score; an event cannot award a prize without a catch.

Solo opponents are explicitly simulated, and menus pause the clock. Online competitions require at least two connected anglers, start after a shared five-second countdown, and use only the room's real players. Everyone retrieves their line before the room changes water or starts an event. Late arrivals can fish but join the next tournament. Equal scores share the same rank. Ending an event early awards no event prizes.

## Controls

| Desktop control | Action |
| --- | --- |
| WASD / arrow keys | Walk or steer |
| Mouse | Aim cast and rod |
| Hold click or Space, then release | Charge and cast |
| Press click or Space at the bite | Hook fish |
| Hold click or Space during a fight | Reel; release to ease tension |
| E | Current method's technique |
| R | Retrieve line or abandon a fight |
| M / T / J / C | Waters / tackle / journal / competitions |
| O | Online room |
| Escape | Pause and resume |

Touch uses the DFE two-stick organization: left movement, right cast/rod aiming, a deliberate Cast/Hook/Reel control beside the aiming stick, and three utility actions. Directional casting and rod steering are the gameplay reasons for the aiming profile. The primary control also accepts dragging while held, so the same thumb can adjust direction before release. An ordinary aiming-stick gesture does not cast. A canceled gesture does not release a cast.

Settings include complete-control opacity, movement/aiming stick sizes, action button size, edge spacing, vertical position, movement dead zone, handedness, camera zoom, reduced motion, and sound. Native sliders remain usable while adjusting settings. Menus, blur, hidden pages, rotation, resizing, and settings changes clear held input.

## Development

The source lives on its own `feat/tight-lines` branch. The Node server serves `public/` and the `/ws` WebSocket endpoint on one port. Node 20 or newer is required. The sole runtime dependency is pinned in the lockfile. Opening `public/index.html` directly as a filesystem URL will not reliably load ES modules.

From the Daily Flyer repository root:

```sh
npm ci --prefix games/tight-lines --ignore-scripts
node scripts/sync-mobile-controls.mjs games/tight-lines
npm test --prefix games/tight-lines
npm run check --prefix games/tight-lines
npm start --prefix games/tight-lines
```

The default local URL is `http://localhost:10000`; set `PORT` to change it. `npm run dev --prefix games/tight-lines` watches server modules. The server's health endpoint is `/healthz` and exposes aggregate counts without room codes or player tokens.

Modules separate game data, terrain, simulation, rendering, procedural audio, shared input adaptation, online transport, and the interface. Server tests use actual HTTP and WebSocket clients as well as deterministic simulation checks. Network tests cover reconnection and progress receipts. Shared-control tests cover phone and desktop layouts.

For a separate static frontend, add `<meta name="tight-lines-server" content="https://YOUR-SERVICE.onrender.com">` to its HTML and put that frontend's exact origin in the server's comma-separated `ALLOWED_ORIGINS` environment variable. Invitations from that frontend point to the public game server. Same-origin deployments need neither setting.

## Shared touch controls

The shared baseline is `chore/dfe-mobile-controls-standard` at `2a1eba314ef06e3aaaa63c11d708ab4dcbb0ad33`, based directly on `master` at `df215bcf003a8a5cf53fd16b56bd0c44bc5e3673`. Read [`docs/mobile-game-controls.md`](../../docs/mobile-game-controls.md) before editing the interface.

Authoritative pointer ownership, layout, preference normalization, and control styles are in `shared/mobile-controls/`. Served copies in `public/dfe-controls/` are generated by the sync script. Edit shared source deliberately and regenerate; do not hand-edit those copies. Adopting these files in this game does not change any other game's branch or deployment.

## Render hosting

| Setting | Value |
| --- | --- |
| Repository | `shnider42/daily_flyer` |
| Branch | `feat/tight-lines` |
| Service type | Node web service |
| Plan / region | Free / Virginia |
| Build/check command | `npm ci --prefix games/tight-lines --ignore-scripts && npm test --prefix games/tight-lines && npm run check --prefix games/tight-lines` |
| Start command | `npm start --prefix games/tight-lines` |
| Bind address | `0.0.0.0:$PORT` |
| Health endpoint | `/healthz` |
| Database / persistent disk | None |

For this Render monorepo service, `SKIP_INSTALL_DEPS=true` avoids installing unrelated root dependencies. `NODE_ENV=production` selects normal production behavior. Automatic deploys track only `feat/tight-lines`; master and other games remain independent. Free instances can sleep when idle, so the first visit after inactivity can take about a minute. There is no external keepalive job.

See [QA.md](QA.md) for observed checks and their limits.
