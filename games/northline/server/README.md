# Northline online server

Node 22+ runs the same stock-car physics and ordered checkpoint rules used by the game. The only runtime dependency is `ws`. Room state lives in memory; a process restart closes existing rooms. No account service or persistent multiplayer database is required.

```sh
npm --prefix server ci
node server/index.mjs --host 127.0.0.1 --port 4173
```

The server serves `../dist` in the Sites checkout and `../public` in the DailyFlyer repository. `GET /healthz` returns health JSON. WebSocket traffic uses `/ws`. `--strictPort` is accepted; binding already fails if a port is occupied.

## Render configuration

- Runtime: Node; Node 22 or newer.
- Build: `npm --prefix games/northline/server ci --omit=dev`
- Start: `node games/northline/server/index.mjs`
- Health check: `/healthz`
- `PORT`: supplied by Render. Default is 3000 when absent.
- `ALLOWED_ORIGINS`: optional comma-separated exact browser origins. Set it to the published game origins in production. Non-browser clients can omit Origin; it is a browser boundary, not room authentication.
- `MAX_ROOMS`: concurrent room cap, default 16; use 8 on the initial small instance for headroom. Each room holds at most six drivers.

The host chooses a circuit and 1, 3, or 5 laps, or a shared city cruise. Host readiness is automatic; every connected guest must be ready before starting. A circuit race needs two connected drivers. City cruise can start with one, and friends can join later. Circuit races reject new joins until the host returns to the lobby.

A disconnected seat is reserved for 30 seconds using a random private resume token, which is sent only to that driver. Host authority moves immediately to another connected driver. Cars brake safely after 350 ms without fresh controls. Browser menus park the driver's car while the room continues. The server ignores client positions, lap counts, and finish claims; only bounded driving inputs are accepted.

Races finish when all drivers finish or retire, after 30 seconds following the first finisher, or after eight minutes. Recovery returns to the last ordered checkpoint and adds four seconds. Final order includes recovery penalties. Online results do not modify solo garage credits or licenses. Idle lobbies close after 30 minutes; city cruises have a two-hour session limit.

`node --test tests/server*.test.mjs` from the project root runs the server tests. They exercise real WebSocket clients, authoritative races on all three authored circuits, recovery, host migration, reconnection, room capacity, stale input parking, payload/rate limits, static file boundaries, and preview CLI arguments.
