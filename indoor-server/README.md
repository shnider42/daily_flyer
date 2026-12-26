# Pocket Indoor Football rooms

The static game uses a separate Node service on the same branch. The game stays playable offline from the server in solo and local modes. The free match service runs a single process with in-memory rooms and no database.

## Run

From the repository root, run the following commands with Node 22 or newer.

```sh
npm ci --prefix indoor-server
node --test tests/pocket-indoor-football.cjs indoor-server/rooms.test.cjs
node indoor-server/server.cjs
```

Render builds and serves from the repository root so the server reads the exact same engine and field as the browser. The HTTP health check is `/healthz`, and the WebSocket path is `/match`. The static site publishes only `apps/pocket-indoor-football`.

## Behavior

The host plays blue. The guest plays red. Both select a private call and vote ready before the snap. The server advances the game at 120 Hz, sends snapshots during live plays, and discards old inputs. Only the server can award points. Rematches alternate the starting possession.

The invite includes only the code. Each tab receives its own reconnect ticket. A broken connection holds the seat for 90 seconds. Either player can pause the match, and both must agree to resume. A deliberate exit closes the room. The service drops inactive rooms after 20 minutes. Restarting or deploying the room server ends any in-progress matches.
