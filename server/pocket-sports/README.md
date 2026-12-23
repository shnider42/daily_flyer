# Private Pocket Sports rooms

The Flask blueprint in `daily_flyer/sports_rooms.py` lazily starts `worker.mjs`
as a child process for each requested sport. Each worker runs the same JavaScript
`Match` engine as solo play at 60 simulation steps per second. Soccer and hockey
have separate room maps and tokens; an invitation to one cannot join the other. JSON-line RPC stays on private process
pipes; it does not expose another listening port. Render's native runtimes,
including Python, provide Node during both build and runtime:
<https://render.com/docs/native-runtimes>.

## Deployment boundary

Use the existing **one Gunicorn worker, four threads, one service instance**
deployment. The bridge serializes RPC calls across its threads. Rooms live in
that worker's memory, so deploying or restarting the service ends them. Scaling
Gunicorn to multiple workers or the service to multiple instances requires a
shared room authority and routing; it is not supported by this implementation.
No extra Python/npm dependency or separately billed service is required.

The default limit is eight rooms. Hockey accepts up to twelve seats per
room, with six per side. Soccer remains two seats. The room limit bounds
memory use and does not guarantee smooth simultaneous matches on a free
instance. Keep 6v6 experimental until testing on independent devices and
networks. Set `HOCKEY_MAX_ROOMS` after load testing (1–16).

Room codes invite players to the lobby. Each seat also has a private random
token stored in that browser tab's session storage. The client sends it in
POST bodies and keeps it out of public room and game snapshots.

## Supported play

Each team can use one switching controller and locks for individual opening
skaters or the goalie. A skater lock stays with that player through a line
change. The CPU takes the shift until the player returns, and the human can
call for a return. Both sides can also lock every position. Any unused spots
go to the CPU. Teams can be uneven or cooperate against the CPU. The host
starts after at least two people join and everyone is ready. Changing a spot
only resets that player's own ready vote in hockey.

Hockey clients poll about 13 times per second during two-player games and
9–11 times per second in larger games. The lobby and pause screens poll less.
The worker measures timer stalls and can suggest slower background updates,
up to 190 ms apart. Action edges still request immediate updates. Inputs and
commands never supply positions or scores. Puck contact, scoring, penalties,
fight timing, shift changes and shot duration stay on the server. Clients
predict their own active skater or goalie, reconcile unacknowledged movement
and smooth remote positions using bounded half-RTT extrapolation. The HUD
reports the round-trip time. Movement and holds expire after 350 ms without
fresh input. Clients acknowledge the latest clock tick, and the server
discards commands older than 42 simulation ticks on that path.

In a two-player match, a three-second connection stall pauses play for both.
Both players select Resume after reconnecting. Leaving ends the match.
In hockey matches starting with three or more players, the CPU takes over
backgrounded or stalled seats. A disconnected player can reclaim their seat
with the tab's private token within 60 seconds. Leaving or timing out releases
the position to the CPU. The match continues for everyone else, and the clock
stops while nobody is present. An explicit pause still stops the whole game.
Only connected, present players need to resume. Leaving a lobby transfers
hosting to the next player. Rooms expire after two hours at most.

## API

- `GET /api/v1/hockey/rooms/health`: protocol, engine version, capacity, authority.
- `POST /api/v1/hockey/rooms/create`: `homeTeamId`, `awayTeamId`, `difficulty`,
  `duration`, and optional seat `name`, `side`, `mode`, `playerId`.
- `POST /api/v1/hockey/rooms/join`: `code`, optional `name`/seat configuration;
  include the private `token` to reconnect to an existing seat.
- `POST /api/v1/hockey/rooms/<code>`: private `token` plus `op` of `configure`,
  `ready`, `start`, `pause`, `resume`, `leave`, or `poll`.
- `poll` sends an increasing input `seq`, `input`, and optional sequenced
  `actions`. Responses carry `ack` (last simulated input), `actionAck`,
  `replySeq` and `tick`. The first response and ordinary requests include
  public `room` metadata and the full authoritative `state`.
- Hockey polls can include `matchId`, `baseline`, `eventId` and `tick` for
  compact `frame` responses. See `core/hockey-wire.js`. A frame includes
  all changing player positions, slot identities by roster index, energy,
  control assignments, match state and unacknowledged events. A changed
  seat count or new penalty substitute triggers full synchronization.
  The Flask bridge forwards these server-encoded frames with optional gzip.
  In larger games `away: true` hands the seat to the CPU while the tab is hidden.

`HockeyNetwork` in the browser wraps that API and hydrates a renderable Match
without running client game logic. `onUpdate` receives
`{room, game, seatId, rtt, connected}`. Call `setInput()` and `step(dt)` from the
render loop; call `clearInput()` on focus loss and menu interruptions.

## Regression checks

```sh
node --test tests/pocket-sports/hockey-network.test.mjs
python -m unittest discover -s tests -p test_hockey_rooms.py -v
```

Run a local end-to-end sample against the usual one-worker Gunicorn server.
The second sample adds 50 ms each way. These checks use twelve HTTP clients
for ten seconds each and report observed tick rate, poll times, response
bytes and errors. They exclude display rendering and real Wi-Fi conditions.

```sh
# In one terminal
gunicorn web:app --bind 127.0.0.1:8000 --workers 1 --threads 4 --timeout 60
# In another
node server/pocket-sports/check-six.mjs 8000
node server/pocket-sports/check-six.mjs 8000 50
```

The Python tests include a real subprocess handshake and shared match startup,
as well as HTTP validation. The Node tests cover room combinations, token
privacy, bounds, input/action replay, charging, pauses, reconnects, and client
prediction/reconciliation boundaries.

## Pocket Soccer online 1v1

`SoccerRooms` uses the same bounded room lifecycle with the soccer catalogue,
exactly two seats, and one team controller per side. A new room assigns its
creator the home team; the second player takes the away team. Both players can
switch among their outfield players and take their team's restarts. Goalkeepers
remain AI-controlled during ordinary play, with a held keeper-rush command;
keeper distributions are assigned to the correct team's controller. Soccer does
not expose hockey's cooperative/skater-lock options.

Use `/api/v1/soccer/rooms` for `health`, `create`, `join`, and `/<code>` operations.
The request and response envelope matches hockey, with `sport: "soccer"` and
`maxPlayers: 2` in health and the sport included in public room metadata.
Soccer input permits only bounded `x`, `y`, `sprint`, `shotHeld`, `contain`, and
`keeperRush` values. Actions are `pass`, `ground`, `shoot`, `lob`, `through`,
`slide`, and `switch`. Shot charge uses time observed by the server and is tied
to the same player's possession or restart; a client cannot supply a stronger
shot by altering a power or duration field. Both sides use the same mechanics,
without solo-only touch assistance.

The room creator selects teams, CPU difficulty and match duration before
creating the invitation. Both players mark ready before the creator starts.
After full time, both can mark ready again and the creator can start a rematch
in the same room. Scores, events and queued inputs reset for the new match.
A pause or lost connection clears all held input and queued actions. Both
players must choose Resume to continue, and reconnect tokens preserve the same
team for the 60-second reservation window. A page reload can reconnect from the
same tab's private session data; an intentional departure ends a running match.

Soccer starts a separate lazy Node authority with the `soccer` worker argument.
`SOCCER_MAX_ROOMS` sets its limit (default 8, allowed 1–16). The existing
one-worker, four-thread Gunicorn command and one Render instance are sufficient;
no extra public service or npm dependency is introduced. As with hockey, rooms
are temporary and stop on service restart or redeployment.

```sh
node --test tests/pocket-sports/soccer-rooms.test.mjs tests/pocket-sports/soccer-multiplayer.test.mjs tests/pocket-sports/soccer-network.test.mjs
python -m unittest discover -s tests -p 'test_*rooms.py' -v
```
