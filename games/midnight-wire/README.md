# Midnight Wire

A negotiation game for a solo player or two people in a private room. Atlas and Orion have eight minutes to sign four clauses. Tension reaching 100 breaks the talks. Each turn advances the clock one minute.

## Run

From this directory use Node.js 22 or later. Run `npm test`, then `npm start`. There are no external packages or build tools. The app listens on the provided PORT, default 3000. Use one Node instance for both the web client and the room API. A GET to `/healthz` reports readiness.

## Play

Solo supports an optional 30-second real-time limit for each reply. Keys 1–3 choose a reply and Enter advances from the result. Call a maximum of two sources per turn with six calls for the game. The local device stores sound preferences and solo win counts.

Select Multiplayer, then Co-op or Duel to host. Share the invite link or six-character code. Open the link on a second device and choose Join. The game starts as soon as both players are present.

- In co-op, the analyst calls sources and recommends a reply. Both see the reports. The diplomat has the last word. Seats switch jobs each turn.
- In a duel, both face the same offer. Each has a separate budget for identical underlying reports. Once both lock a reply the server reveals the truth and scores the two choices. A war loses immediately, otherwise most clauses wins and lower tension breaks ties.
- Each person confirms before the next turn or a rematch. To resume after a connection loss, refresh in the same tab. Leave closes the room for both seats.

## Room lifecycle

The server owns random choices, hidden reports and turn resolution. Seat tokens stay in session storage. The link fragment carries only the public room code. Short HTTP long polls return filtered views on change. Per-seat action versions reject stale input. Separate per-seat revisions signal visible changes, including reconnects. The service holds at most 500 rooms, in memory only. Rooms expire after 30 minutes without either tab contacting the service, or on server restart or redeploy.

## Assets

The world map uses simplified Natural Earth 1:110m public domain land boundaries. The source URL is in public/coast.mjs. Barlow Condensed, IBM Plex Sans and DM Mono are subset locally. See public/fonts.txt for licenses. All game art, audio and dialogue ship with the game. No analytics, remote fonts or third-party runtime calls are required.
