# Tight Lines multiplayer v1 contract

One Node web service serves public assets and a same-origin WebSocket at `/ws`. One in-memory room holds up to six anglers. Server runs FishingGame for each player at20Hz; broadcasts snapshots10Hz. Server alone determines catches, timing, equipment compatibility, movement bounds, and competition scores. No chat/account/database. Solo saves remain local; verified online catches merge into local journal without duplicate credits. All rods are available in rooms for equal tackle access.

## Client messages (JSON)

- `{type:'create', name, locationId}`
- `{type:'join', code, name}`
- `{type:'resume', code, playerId, token}`
- `{type:'input', seq, moveX, moveY, aimX, aimY}`: normalized direction vectors,20Hz max from client.
- `{type:'action', action, value?, cancelled?, requestId?}`. Whitelist actions: beginPrimary, endPrimary, technique, cancelCast, equipRod, equipBait, setDrag, setTargetDepth, releaseCatch, neutral. endPrimary uses `cancelled` bool. neutral clears movement and cancels primary.
- `{type:'travel', locationId}` host only, no active competition, requires everyone's line idle/landed.
- `{type:'startCompetition', id}` host only; >=2 connected anglers; no active tournament; requires everyone's line idle/landed; changes venue and selects compatible starter method for all; snapshots carry countdown5 seconds then active event clock (180 etc from data). Late joining spectators can free-fish but don't score until next event.
- `{type:'endCompetition'}` host only, no awards for abandoned event; clearing finished results allowed.
- `{type:'leave'}` intentional removes seat.
- `{type:'ping', t}` returns `{type:'pong',t}`.

## Server messages

- `{type:'welcome', playerId, token, room, state, save, players, events:[]}` on accepted create/join/resume. token is private owner credential NEVER broadcast to others.
- `{type:'snapshot', serverTime, ack, room, state, players, events, save?}` per socket. `state` own FishingGame state, with room competition projected onto `state.competition`; full save only on change. `state.lastCatch.id` globally unique with room/player prefix.
- `room={code,hostId,locationId,maxPlayers:6,players:[{id,name,color,connected,host,eligible}],competition:null|{id,status:'countdown'|'active'|'finished',timeRemaining,countdownRemaining,elapsed,duration,simulated:false,standings:[{id,name,score,rank,connected}],prize:ownPrize},feed:[{id,message,time}],revision}`
- `players=[{id,name,color,connected,locationId,player:{x,y,angle,boat},phase,bobber,fish,castTarget,castPower,tension,rodId,methodId,moveX,moveY,lastCatch}]` excludes recipient or client filters it.
- `events` are own sim events with unique `id`, `type,message,catch?`; competition result emits `competition-end`, `reward` and unique id; room catch feed avoids private state. Return recent own events after reconnect so client can deduplicate.
- `{type:'error',code,message,requestId?}` actionable errors. Invalid room/full/version/expired session don't silently create new room.
- `{type:'server-closing',message}` on graceful shutdown.

All authoritative input/action processing uses socket-bound player identity; supplied positions/catches/scores are rejected/ignored. Clamp vector/numeric inputs and payload sizes/rate; secure random room codes and resume tokens; cap rooms/connections; heartbeat and input stale neutralization. Disconnect gives90sec grace, neutralizes held input; host transfers to next connected player; empty rooms expire. No keeping the Render service awake without connected players.

## Frontend facade

`GameSession` in public/network.mjs wraps solo FishingGame and provides all existing methods/getters as synchronous wrappers. Root app changes construction only and uses `game.online` bool, `game.connected`, `game.connectionStatus`, `game.room`, `game.playerId`, `game.peers`, `game.isHost`. `.createRoom({name,locationId})` / `.joinRoom({name,code})` / `.resumeRoom()` return Promises; `.leaveRoom()` restores solo. `.step(dt)` solo physics or online visual interpolation only. `.serialize()` always returns persisted solo save with online verified catches merged (preserves original solo state/equipment). `.save` in online mode supplies room equipment ownership plus lifetime journal display. `.drainEvents` deduplicates. `.setSuspended(bool)` neutrals held input, disconnect after background grace, reconnection on return. `.getCompetitionStandings()` projects actual players in online mode, marks own player flag.

Root owns app/index/style lobby UI; server agent owns server/ and package.json/package-lock; network agent owns network.mjs and network tests; renderer agent owns renderer.mjs and renderer tests. Coordinate changes to this contract before implementation divergence.
