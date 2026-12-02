import test from "node:test";
import assert from "node:assert/strict";
import { SoccerRooms, HockeyRooms, RoomError, safeSoccerInput, INPUT_TTL, CONNECTION_TTL, RECONNECT_TTL } from "../../server/pocket-sports/rooms.mjs";

function fixture({ start = true, ...options } = {}) {
  let clock = 100000;
  const rooms = new SoccerRooms({ now: () => clock, ...options });
  const host = rooms.request({ op: "create", homeTeamId: "ars", awayTeamId: "liv", name: "Host", side: 1, mode: "skater" });
  const guest = rooms.request({ op: "join", code: host.room.code, name: "Guest", side: 0, mode: "skater" });
  const room = rooms.rooms.get(host.room.code);
  const call = (seat, op, extra = {}) => rooms.request({ op, code: room.code, token: seat.token, ...extra });
  if (start) { call(host, "ready"); call(guest, "ready"); call(host, "start"); }
  return { rooms, host, guest, room, call, now: () => clock,
    advance: (ms, tick = false) => { clock += ms; if (tick) rooms.step(1 / 60); } };
}
const invalid = (fn, status, code) => assert.throws(fn, error => error instanceof RoomError &&
  error.status === status && (code == null || error.code === code));
function grantBall(f, side = 0) {
  const game = f.room.game, actor = game.players[game.controllers.find(c => c.side === side).playerId];
  game.phase = "play";
  game.ball.owner = actor.id;
  game.ball.x = actor.x; game.ball.y = actor.y;
  game.soccerBallEpoch++;
  actor.stun = 0; actor.decision = 0;
  return actor;
}

test("soccer rooms assign two opposing team controllers and reject additional players", () => {
  const f = fixture({ start: false });
  assert.equal(f.rooms.request({ op: "health" }).maxPlayers, 2);
  assert.equal(f.host.room.sport, "soccer");
  assert.deepEqual(f.room.players.map(p => [p.side, p.mode]), [[0, "team"], [1, "team"]]);
  assert.equal(f.room.lineups.length, 22);
  invalid(() => f.rooms.request({ op: "join", code: f.room.code }), 409);
  invalid(() => f.call(f.guest, "configure", { side: 0 }), 409, "FIXED_TEAM");
  invalid(() => f.call(f.host, "configure", { mode: "skater" }), 409, "FIXED_TEAM");
  invalid(() => f.call(f.host, "configure", { playerId: 11 }), 409, "FIXED_TEAM");
  assert.deepEqual(f.room.players.map(p => p.side), [0, 1]);
});

test("soccer startup requires both players and ready votes; only the host can kick off", () => {
  const f = fixture({ start: false });
  invalid(() => f.call(f.guest, "start"), 403);
  invalid(() => f.call(f.host, "start"), 409);
  f.call(f.host, "ready"); f.call(f.guest, "ready");
  const result = f.call(f.host, "start");
  assert.equal(result.state.sport, "soccer");
  assert.equal(result.state.players.length, 22);
  assert.deepEqual(result.state.controllers.map(c => c.side), [0, 1]);
  assert.equal(result.state.controlled, -1);
  assert.equal(f.room.game.touchProfile, null, "both players receive the same multiplayer rules");
});

test("invalid clubs and protocol versions are rejected before a room can be created", () => {
  const rooms = new SoccerRooms();
  invalid(() => rooms.request({ op: "create", homeTeamId: "bos", awayTeamId: "mtl" }), 400);
  invalid(() => rooms.request({ op: "create", homeTeamId: "ars", awayTeamId: "ars" }), 400);
  invalid(() => rooms.request({ op: "create", homeTeamId: "ars", awayTeamId: "liv", protocol: 99 }), 409, "VERSION_MISMATCH");
  assert.equal(rooms.rooms.size, 0);
});

test("soccer tokens stay private and hockey room codes cannot address a soccer room", () => {
  const f = fixture(), hockey = new HockeyRooms();
  const publicReply = f.call(f.guest, "poll");
  assert.equal(JSON.stringify(publicReply).includes(f.host.token), false);
  assert.equal(JSON.stringify(publicReply).includes(f.guest.token), false);
  invalid(() => f.rooms.request({ op: "poll", code: f.room.code, token: "wrong" }), 403, "INVALID_TOKEN");
  invalid(() => f.rooms.request({ op: "join", code: f.room.code, token: "é".repeat(32) }), 403, "INVALID_TOKEN");
  invalid(() => hockey.request({ op: "join", code: f.room.code, token: f.host.token }), 404, "ROOM_ENDED");
});

test("movement and defensive holds are bounded; forged score and position data is ignored", () => {
  const f = fixture();
  const before = f.room.game.players.map(p => [p.x, p.y]);
  const input = safeSoccerInput({ x: Infinity, y: NaN, contain: 1, keeperRush: "yes", score: 99 });
  assert.deepEqual(input, safeSoccerInput({}));
  f.call(f.guest, "poll", { seq: 10, input: { x: -99, y: 99, contain: true, keeperRush: true, shotHeld: true },
    state: { score: [0, 99], players: [{ id: 21, x: 0 }] } });
  const value = f.room.players[1].input;
  assert.equal(Math.hypot(value.x, value.y), 1);
  assert.equal(value.contain, true); assert.equal(value.keeperRush, true);
  assert.deepEqual(f.room.game.players.map(p => [p.x, p.y]), before);
  assert.deepEqual(f.room.game.score, [0, 0]);
  f.call(f.guest, "poll", { seq: 9, input: { x: 1 } });
  assert.ok(f.room.players[1].input.x < 0, "reordered inputs cannot reverse a newer direction");
});

test("soccer shots charge on server time for either side; forged power and action replay do not apply", () => {
  for (const side of [0, 1]) {
    const f = fixture(), seat = side ? f.guest : f.host, executed = [];
    grantBall(f, side);
    f.call(seat, "poll", { seq: 0, input: { shotHeld: true } });
    f.advance(425);
    const actions = [{ seq: 0, name: "shoot", power: 999, details: { heldSeconds: 999 } }, { seq: 1, name: "hockey-fight" }];
    f.call(seat, "poll", { seq: 1, input: {}, actions });
    f.call(seat, "poll", { seq: 2, input: {}, actions });
    f.room.game.controllerAction = (...args) => executed.push(args);
    f.rooms.step(1 / 60);
    assert.equal(executed.length, 1);
    assert.equal(executed[0][0], seat.seatId);
    assert.equal(executed[0][1], "shoot");
    assert.equal(executed[0][3], 0.5);
    assert.equal(executed[0][4].heldSeconds, 0.425);
    assert.equal(f.call(seat, "poll").actionAck, 1);
  }
});

test("queued shot charge cannot transfer to another player or possession", () => {
  const f = fixture(), executed = [];
  grantBall(f, 1);
  f.call(f.guest, "poll", { seq: 0, input: { shotHeld: true } });
  f.advance(300);
  f.call(f.guest, "poll", { seq: 1, input: {}, actions: [{ seq: 0, name: "shoot" }] });
  f.room.game.soccerBallEpoch++;
  f.room.game.controllerAction = (...args) => executed.push(args);
  f.rooms.step(1 / 60);
  assert.equal(executed.length, 0);
});

test("actions queued before a pause are cleared and cannot replay after both players resume", () => {
  const f = fixture(), executed = [];
  grantBall(f);
  const actions = [{ seq: 0, name: "ground" }];
  f.call(f.host, "poll", { seq: 0, input: { x: 1, contain: true }, actions });
  assert.equal(f.room.players[0].commands.length, 1);
  f.call(f.guest, "pause");
  assert.equal(f.room.players[0].commands.length, 0);
  assert.deepEqual(f.room.players[0].input, safeSoccerInput({}));
  const time = f.room.game.time;
  f.rooms.step(1 / 60);
  assert.equal(f.room.game.time, time);
  assert.equal(f.call(f.host, "resume").room.status, "paused");
  assert.equal(f.call(f.guest, "resume").room.status, "playing");
  f.call(f.host, "poll", { seq: 1, actions });
  f.room.game.controllerAction = (...args) => executed.push(args);
  f.rooms.step(1 / 60);
  assert.equal(executed.length, 0);
});

test("stale input releases all soccer holds and reconnect preserves the reserved team", () => {
  const f = fixture();
  f.call(f.guest, "poll", { seq: 0, input: { x: 1, shotHeld: true, contain: true, keeperRush: true } });
  f.advance(INPUT_TTL + 1, true);
  assert.deepEqual(f.room.players[1].input, safeSoccerInput({}));
  assert.deepEqual(f.room.players[1].holds, {});
  f.advance(CONNECTION_TTL + 1, true);
  assert.equal(f.room.status, "paused");
  const rejoined = f.rooms.request({ op: "join", code: f.room.code, token: f.guest.token });
  assert.equal(rejoined.seatId, f.guest.seatId);
  assert.equal(rejoined.room.players.find(p => p.id === f.guest.seatId).side, 1);
  invalid(() => f.rooms.request({ op: "join", code: f.room.code }), 409);
  f.rooms.request({ op: "join", code: f.room.code, token: f.host.token });
  f.call(f.host, "resume"); f.call(f.guest, "resume");
  assert.equal(f.room.status, "playing");
  f.advance(CONNECTION_TTL + 1, true); f.advance(RECONNECT_TTL + 1, true);
  invalid(() => f.call(f.guest, "poll"), 404, "ROOM_ENDED");
});

test("both players can rematch in the same room with fresh scores and no old actions", () => {
  const f = fixture(), oldMatch = f.room.matchId;
  f.room.game.score = [2, 1]; f.room.game.finish();
  f.rooms.step(1 / 60);
  assert.equal(f.room.status, "finished");
  invalid(() => f.call(f.host, "start"), 409);
  f.call(f.host, "ready"); f.call(f.guest, "ready");
  const again = f.call(f.host, "start");
  assert.equal(again.room.code, f.host.room.code);
  assert.notEqual(again.matchId, oldMatch);
  assert.deepEqual(again.state.score, [0, 0]);
  assert.deepEqual(again.state.controllers.map(c => c.side), [0, 1]);
  assert.ok(f.room.players.every(p => p.commands.length === 0 && p.input.x === 0));
});

test("lobby departures transfer host, replacements take the vacant team, and live departure ends the match", () => {
  const f = fixture({ start: false, maxRooms: 1 });
  invalid(() => f.rooms.request({ op: "create", homeTeamId: "ars", awayTeamId: "liv" }), 503, "ROOMS_BUSY");
  f.call(f.host, "leave");
  assert.equal(f.room.hostId, f.guest.seatId);
  const replacement = f.rooms.request({ op: "join", code: f.room.code });
  assert.deepEqual(f.room.players.map(p => p.side), [1, 0]);
  f.call(f.guest, "ready"); f.call(replacement, "ready"); f.call(f.guest, "start");
  f.call(replacement, "leave");
  invalid(() => f.call(f.guest, "poll"), 404, "ROOM_ENDED");
});

test("the authority waits for the away player's kickoff and executes their real shot", () => {
  const f = fixture(), g = f.room.game;
  g.restart("KICK-OFF", 1, g.rules.width / 2, g.rules.height / 2);
  for (let i = 0; i < 120; i++) {
    if (i % 6 === 0) {
      f.call(f.host, "poll", { seq: i, input: {} });
      f.call(f.guest, "poll", { seq: i, input: {} });
    }
    f.advance(1000 / 60, true);
  }
  assert.equal(g.phase, "restart_ready", "away human team is not auto-kicked by AI");
  f.call(f.host, "poll", { seq: 121, actions: [{ seq: 0, name: "pass" }] });
  f.rooms.step(1 / 60);
  assert.equal(g.phase, "restart_ready", "home cannot take away's restart");
  f.call(f.guest, "poll", { seq: 121, actions: [{ seq: 0, name: "pass", input: { x: 1, y: 0 } }] });
  f.rooms.step(1 / 60);
  assert.equal(g.phase, "play");
  assert.equal(g.stats[1].passes, 1);
  const actor = grantBall(f, 1);
  actor.x = g.rules.width / 2; actor.y = g.rules.height - 260; actor.fy = 1;
  g.ball.x = actor.x; g.ball.y = actor.y;
  f.call(f.guest, "poll", { seq: 122, input: { shotHeld: true } });
  f.advance(200);
  f.call(f.guest, "poll", { seq: 123, input: {}, actions: [{ seq: 1, name: "shoot", input: { x: 0, y: 1 } }] });
  f.rooms.step(1 / 60);
  assert.equal(g.stats[1].shots, 1);
  assert.equal(g.ball.shooter, 1);
  assert.equal(g.ball.owner, null);
});
