# Battle co-op · 1.7

This version implements private online battles for one to three human players. Each human owns one of the existing three physical soldier positions. AI fills unclaimed positions. The ten base campaign actions, eight wider-front operations and eleven isolated field tests are available directly from the co-op battle picker.

## Player flow

Open **Co-op · host or join** on the title screen. Enter a field name and either host a selected battle or join with its six-character room code. The host can copy an invitation containing only the room code. Each connected player marks ready; the host starts the action. Empty AI positions do not prevent starting.

In the first two 1918 battles, the three players start at distinct positions along the trench and follow the NPC commander. The third battle introduces section command. Other battles retain their authored era, equipment, terrain, objectives and historical context. Alternate solo desertion missions are not added to this catalog: those require authored cooperative roles before becoming a shared campaign route.

Each participant has their own camera, movement, aim, ammunition, health, smoke, controls, graphics, sound and accessibility settings. The section leader can give move, follow, hold and assist orders to AI companions. Human players keep their own controls. A free standing AI soldier can be selected without replenishing health or ammunition. Another player's soldier, including a reserved reconnect position, cannot be taken over.

Any standing human can operate a mission task or help a downed squadmate. Additional helpers cannot multiply revival or objective time. A single downed player does not end the action. If all humans are down but an AI soldier remains, it attempts to reach and assist a casualty. The team loses when no member of the three-soldier roster remains standing.

Opening settings, the map, orders or a session panel neutralizes that player's controls. It does not pause the shared world. The menu labels state this explicitly. Closing a menu cannot replay an old smoke or reload action. The same neutralization applies to blur, hidden tabs, lost sockets and ownership changes.

The host can also use **Menu → Room & invitation → End action & choose battle** or **Restart for everyone** during an action, including field tests without a completion condition. After a completed action, everyone receives the same result. The host can retry or return the room to the battle picker for another action. The co-op run never writes to the solo campaign checkpoint, journal choices or interwar visit.

## Reconnect and room lifetime

A disconnected soldier returns to AI. Its assignment is reserved for 30 seconds, with an authenticated reconnect credential in that tab's session storage. The server stores only a hash of that credential. The reconnect token is never part of an invitation URL or public room state. A second tab normally joins as another player instead of stealing the first tab's seat.

The host's room-management authority is separate from control of the section leader. If the host disconnects, another connected human becomes room host after five seconds. Explicitly leaving promotes a new host immediately. No human means the simulation stops. Disconnected empty rooms expire after a minute; idle rooms expire after fifteen minutes. Explicitly leaving the last seat ends the room.

Rooms are temporary, in one server process. A server restart, redeploy or free-service spin-down ends them. There are no cloud campaign saves, accounts, public matchmaking, voice chat, shared interwar scenes or synchronized narrative decisions in this version. The [continuing campaign design](co-op-campaign.md) describes that later work.

## Reused CHALK implementation

Transport source: `games/chalk` at `bd9645a7165734be638777783f1832f0221631f7`, descended from Farwake transport at `756fee9ba7456b028fda0dc714829edf33a713ed`.

Reused mechanisms include the fixed-step clock, WebSocket service structure, payload/rate/origin controls, heartbeat, handshake deadline, random codes and player IDs, hashed reconnect credentials, ownership epochs, neutral-input cancellation, command acknowledgements/deduplication, snapshot deltas, baseline recovery and bounded reconnect scheduling.

Reckoning changes the capacity to three humans and three physical actors, validates a historical battle catalog, and runs its own CombatGame simulation. The renderer consumes authoritative snapshots and predicts only local movement. It never runs a second damage, AI, artillery, destruction or objective simulation. `epoch` rejects controls for a previous assignment; `roundId` identifies a newly constructed battle independently of joins and reconnects.

The server runs at 30 simulation steps per second, accepts controls at 30 Hz and publishes snapshots at 10 Hz. Inputs expire after 500 ms. Discrete actions are latched until consumed. Snapshot deltas preserve a baseline only when sending succeeds; missing baselines request a full state. Static geometry and destruction use the same authoritative world and revision. Enemy rendering retains the local game's sight checks and fog presentation.

Sound events have monotonic identities and world source positions. Each listener computes their own direction, distance, solid-cover filtering and trajectory-linked bullet cracks. Snapshot updates do not replay past shots. Incoming artillery cues omit impact coordinates; shells are absent from the presentation snapshot until confirmed impacts exist.

## Runtime and deployment

The frontend remains the existing Render static site at `https://dfe-the-long-reckoning.onrender.com/`. The independent Node service is `dfe-reckoning-coop`, deployed from `feat/reckoning-interwar-slice` alongside the preview and using `wss://dfe-reckoning-coop.onrender.com/ws`. Local development uses the same HTTP server for static assets, `/ws` and `/health`.

```sh
npm ci --prefix games/reckoning --ignore-scripts
npm run dev --prefix games/reckoning
```

Open `http://localhost:4178` in two or three tabs or browsers and join the same room. Development and production use the same simulation and wire protocol.

Backend build:

```sh
npm ci --prefix games/reckoning --ignore-scripts && npm run test:server --prefix games/reckoning
```

Backend start:

```sh
node games/reckoning/server/index.mjs
```

Use Node 22, `SKIP_INSTALL_DEPS=true`, and `RECKONING_ALLOWED_ORIGINS=https://dfe-the-long-reckoning.onrender.com,https://dfe-reckoning-interwar-preview.onrender.com`. Bind `0.0.0.0` and Render's `PORT`. `/health` returns the active protocol, git revision and connected room/player counts, with no credentials. The service defaults to three simultaneous private rooms (up to nine humans), adjustable through `RECKONING_MAX_ROOMS`, and uses one instance. Multiple instances would require room routing or shared authority, not just increasing the instance count.

The initial hobby service follows CHALK's free Virginia configuration. A cold connection can take about a minute, and the UI retains its connection attempt while it wakes. This is not a guaranteed low-latency service or a persistent campaign store. Frontend and backend must be promoted together when their protocol or battle definitions change.

## Verification

The server tests use actual WebSockets with three players, independent movement and fire, shared objective outcomes, authenticated reconnect, host transfer, AI takeover, late-join destruction/casualties, room isolation and malformed/unauthorized messages. Engine tests cover world advancement, multi-human tasks, revives, team failure and presentation-only hydration. Client tests cover input cancellation, backpressure, stale epochs, command acknowledgements, reconnect credentials and delta recovery. Presentation tests cover room-to-battle transitions and listener-relative sound.

Useful direct battle-picker checks are **Squad spacing**, **1944 · weapon comparison**, **Walls, breaches & visibility**, **1918 · occupied trench**, and **1944 · ruined streets**. These require no campaign progression and exercise the same live co-op path as full battles.
