import test from "node:test";
import assert from "node:assert/strict";
import { SoccerRooms, RoomError, safeSoccerInput, INPUT_TTL } from "../../server/pocket-sports/rooms.mjs";
import { SoccerNetwork, soccerShotContext } from "../../daily_flyer/themes/pocket_sports_assets/core/soccer-network.js";
import { HockeyNetwork, networkVector } from "../../daily_flyer/themes/pocket_sports_assets/core/hockey-network.js";
import { Input, matchControlsActive } from "../../daily_flyer/themes/pocket_sports_assets/core/input.js";
import { DEFAULT_SETTINGS } from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";
import { SPORTS } from "../../daily_flyer/themes/pocket_sports_assets/sports/rules.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

// Use the real authority and JSON serialization at the transport boundary.
// Manual scheduling keeps latency, dropped replies and expiry deterministic.
async function fixture(t, { start = true } = {}) {
  let clock = 100000;
  const rooms = new SoccerRooms({ now: () => clock });
  const sent = [], clients = [];
  const fetchImpl = async (url, options) => {
    assert.ok(url.startsWith("/api/v1/soccer/rooms/"));
    const body = JSON.parse(options.body), route = url.split("/").at(-1);
    sent.push({ url, body, method: options.method, credentials: options.credentials });
    const message = ["create", "join"].includes(route)
      ? { ...body, op: route } : { ...body, code: route };
    try {
      const result = JSON.parse(JSON.stringify(rooms.request(message)));
      return { ok: true, status: 200, json: async () => result };
    } catch (error) {
      if (!(error instanceof RoomError)) throw error;
      return { ok: false, status: error.status,
        json: async () => ({ ok: false, error: error.message, code: error.code }) };
    }
  };
  const makeClient = (storage = memoryStorage()) => {
    const errors = [], scheduled = [];
    const client = new SoccerNetwork({ now: () => clock, storage, fetchImpl,
      onError: error => errors.push(error) });
    client.schedule = delay => scheduled.push(delay);
    Object.assign(client, { errors, scheduled });
    clients.push(client);
    return client;
  };
  const home = makeClient(), away = makeClient();
  t.after(() => clients.forEach(client => client.stop()));
  await home.create({ homeTeamId: "ars", awayTeamId: "liv", name: "Home" });
  await away.join(home.room.code, { name: "Away" });
  const room = rooms.rooms.get(home.room.code);
  const sync = () => Promise.all([home.flush(), away.flush()]);
  if (start) {
    await home.ready(); await away.ready(); await home.start(); await sync();
  }
  return { rooms, room, home, away, clients, sent, fetchImpl, makeClient, sync,
    now: () => clock,
    advance: (ms, tick = false) => { clock += ms; if (tick) rooms.step(1 / 60); },
    reply: client => JSON.parse(JSON.stringify(rooms.request({ op: "poll", code: room.code, token: client.token }))),
  };
}

function giveBall(f, side) {
  const game = f.room.game;
  const controller = game.controllers.find(seat => seat.side === side);
  let actor = game.players[controller.playerId];
  if (actor.keeper) {
    actor = game.players.find(player => player.side === side && !player.keeper);
    controller.playerId = actor.id;
  }
  game.phase = "play"; game.restartData = null;
  game.ball.owner = actor.id; game.ball.x = actor.x; game.ball.y = actor.y;
  game.ball.vx = game.ball.vy = game.ball.z = game.ball.vz = 0;
  game.soccerBallEpoch++;
  actor.stun = 0; actor.slideTimer = 0; actor.vx = actor.vy = 0;
  return actor;
}

class Element {
  constructor() {
    this.listeners = new Map(); this.style = {};
    this.classList = { add() {}, remove() {} };
    this.captures = new Set();
  }
  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) || [];
    listeners.push(listener); this.listeners.set(type, listeners);
  }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  fire(type, event = {}) {
    for (const listener of this.listeners.get(type) || [])
      listener({ preventDefault() {}, target: { tagName: "BODY" }, ...event });
  }
}

function controls(t, network) {
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  globalThis.window = new Element(); globalThis.document = new Element();
  const elements = Object.fromEntries(["stick", "knob", "shoot", "pass", "lob", "through", "sprint", "switcher"]
    .map(name => [name, new Element()]));
  const actions = [];
  const input = new Input({ ...elements, settings: structuredClone(DEFAULT_SETTINGS),
    footballControls: () => true,
    defending: () => network.game?.phase === "play" && !network.game.hasBall,
    canChargeShot: () => {
      const game = network.game;
      return game?.phase === "play" ? game.hasBall
        : ["restart", "restart_ready"].includes(game?.phase) && game.restartData?.side === game.localSide;
    },
    shotContext: () => soccerShotContext(network.game),
    active: () => network.connected && network.room?.status === "playing" && matchControlsActive(network.game),
    onAction: (...action) => { actions.push(action); network.action(...action); },
    onPause() {},
  });
  t.after(() => {
    input.clear();
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
  });
  return { input, elements, actions };
}

test("two soccer clients hydrate the same 22-player match with their own team and possession", async t => {
  const f = await fixture(t);
  giveBall(f, 1); await f.sync();
  for (const [side, client] of [f.home, f.away].entries()) {
    assert.equal(client.game.sport, "soccer");
    assert.equal(client.game.rules, SPORTS.soccer);
    assert.equal(client.game.rules.width, SPORTS.soccer.width);
    assert.equal(client.game.rules.height, SPORTS.soccer.height);
    assert.equal(client.game.rules.count, 11);
    assert.equal(client.game.players.length, 22);
    assert.equal(client.game.localSide, side);
    assert.equal(client.game.user.side, side);
    assert.equal(client.game.localControllerId, client.seatId);
    assert.equal(client.game.hasBall, side === 1);
  }
  assert.notEqual(f.home.game.controlled, f.away.game.controlled);
  assert.equal(f.home.matchId, f.away.matchId);
  const game = f.away.game, actor = game.user;
  await f.away.flush();
  assert.equal(f.away.game, game, "a snapshot does not reset the camera's game identity");
  assert.equal(f.away.game.user, actor, "stable footballers retain identity between snapshots");
  const replay = game.snapshot();
  assert.equal(replay.controlled, actor.id);
  assert.equal(replay.players[replay.controlled].side, 1);
});

test("local movement prediction cannot advance either match clock or invent a score", async t => {
  const f = await fixture(t), authority = giveBall(f, 1);
  authority.x = SPORTS.soccer.width / 2; authority.y = SPORTS.soccer.height / 2;
  f.room.game.ball.x = authority.x; f.room.game.ball.y = authority.y;
  await f.sync();
  const game = f.away.game, time = game.time, remaining = game.remaining;
  const authorityPosition = { x: authority.x, y: authority.y };
  const otherPositions = game.players.filter(player => player.id !== game.controlled).map(player => [player.x, player.y]);
  f.away.setInput({ x: 1 });
  for (let i = 0; i < 12; i++) f.away.step(1 / 60);
  game.step(60, { x: 1, y: 1, score: [99, 99] });
  assert.ok(game.user.x > authority.x, "the away player gets immediate movement feedback");
  assert.deepEqual({ x: authority.x, y: authority.y }, authorityPosition);
  assert.deepEqual(game.players.filter(player => player.id !== game.controlled).map(player => [player.x, player.y]), otherPositions);
  assert.equal(game.time, time); assert.equal(game.remaining, remaining);
  assert.deepEqual(game.score, [0, 0]); assert.deepEqual(f.room.game.score, [0, 0]);
  await f.away.flush();
  assert.equal(f.room.game.time, time, "polling submits input; only authority ticks advance play");
});

test("authoritative goals and full-time outcomes synchronize on both clients without side reversal", async t => {
  const f = await fixture(t);
  giveBall(f, 1); await f.sync();
  const oldReply = f.reply(f.away);
  f.room.game.goal(1); f.rooms.collectEvents(f.room);
  await f.sync();
  for (const client of [f.home, f.away]) {
    assert.deepEqual(client.game.score, [0, 1]);
    assert.equal(client.game.nextSide, 0);
    assert.equal(client.game.events.at(-1).side, 1);
    assert.ok(client.game.events.at(-1).networkId > 0);
  }
  assert.equal(f.home.game.events.at(-1).networkId, f.away.game.events.at(-1).networkId);
  f.away.accept(oldReply);
  assert.deepEqual(f.away.game.score, [0, 1], "a delayed pre-goal reply cannot undo the score");
  f.room.game.finish(); f.rooms.step(1 / 60); await f.sync();
  assert.equal(f.home.room.status, "finished"); assert.equal(f.away.room.status, "finished");
  assert.equal(f.home.game.winner === f.home.game.localSide, false);
  assert.equal(f.away.game.winner === f.away.game.localSide, true);
});

test("soccer hold edges poll immediately and carry contain and keeper rush through the real authority", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 0); await f.sync();
  n.scheduled.length = 0;
  n.setInput({ contain: true });
  n.setInput({ contain: true, keeperRush: true });
  n.setInput({ contain: true, keeperRush: true });
  assert.deepEqual(n.scheduled, [0, 0], "each changed hold is urgent; an unchanged frame does not reschedule");
  await n.flush();
  assert.deepEqual(f.room.players.find(seat => seat.id === n.seatId).input, safeSoccerInput({ contain: true, keeperRush: true }));
  assert.deepEqual(networkVector({ contain: 1, keeperRush: "true", x: Infinity }, "soccer"), safeSoccerInput({}));
  n.clearInput(); await n.flush();
  assert.deepEqual(n.input, safeSoccerInput({}));
  assert.deepEqual(f.room.players.find(seat => seat.id === n.seatId).input, safeSoccerInput({}));
});

test("expired input releases all server holds and stale snapshots freeze local prediction", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  n.setInput({ x: 1, shotHeld: true, contain: true, keeperRush: true });
  await n.flush(); n.step(1 / 60);
  f.advance(INPUT_TTL + 1, true);
  const seat = f.room.players.find(player => player.id === n.seatId);
  assert.deepEqual(seat.input, safeSoccerInput({}));
  assert.deepEqual(seat.holds, {});
  f.advance(801);
  const positions = n.game.players.map(player => [player.x, player.y]);
  const ball = [n.game.ball.x, n.game.ball.y], time = n.game.time;
  n.step(0.05);
  assert.deepEqual(n.game.players.map(player => [player.x, player.y]), positions);
  assert.deepEqual([n.game.ball.x, n.game.ball.y], ball);
  assert.equal(n.game.time, time);
});

test("a failed poll freezes prediction without manufacturing goals or finishing the match", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  n.fetchImpl = async () => { throw new TypeError("connection lost"); };
  n.setInput({ x: 1, keeperRush: true }); await n.flush();
  assert.equal(n.connected, false); assert.equal(n.errors.length, 1);
  const x = n.game.user.x, time = n.game.time;
  n.step(0.05);
  assert.equal(n.game.user.x, x); assert.equal(n.game.time, time);
  assert.deepEqual(n.game.score, [0, 0]); assert.equal(n.game.phase, "play");
});

for (const phase of ["restart", "restart_ready"]) {
  test(`both clients display authoritative taker and defender positions throughout ${phase}`, async t => {
    const f = await fixture(t), game = f.room.game;
    game.time = 1; // Mid-match restarts walk into position instead of using opening placement.
    game.restart("THROW-IN", 1, 0, game.rules.height / 2);
    game.phase = phase;
    const taker = game.players[game.restartData.taker];
    const defender = game.players[game.controllers.find(seat => seat.side === 0).playerId];
    taker.x = phase === "restart" ? 80 : game.restartData.x;
    taker.y = game.restartData.y;
    defender.x = game.rules.width / 2; defender.y = game.rules.height / 2 + 100;
    defender.vx = defender.vy = 0;
    f.home.setInput({ x: 1 }); await f.sync();
    for (let sample = 0; sample < 3; sample++) {
      const priorTakerX = taker.x, priorDefenderX = defender.x;
      for (let tick = 0; tick < 2; tick++) f.advance(1000 / 60, true);
      assert.equal(game.phase, phase, "the test stays within one dead-ball phase across replies");
      assert.ok(defender.x > priorDefenderX, "the home player can move to mark an away throw-in");
      if (phase === "restart") assert.ok(taker.x < priorTakerX, "the away taker walks toward the throw-in");
      await f.sync();
      for (const client of [f.home, f.away]) {
        client.step(1 / 60);
        for (const player of [taker, defender]) {
          const visible = client.game.players[player.id];
          assert.deepEqual([visible.x, visible.y], [player.x, player.y],
            `${phase}: ${player === taker ? "taker" : "defender"} must not freeze between snapshots`);
        }
        assert.deepEqual(client.history, [], "dead-ball snapshots discard live-play prediction history");
      }
    }
  });
}

test("soccer reconnect credentials use a separate tab-storage namespace and never enter URLs", async t => {
  const f = await fixture(t, { start: false }), storage = f.away.storage;
  const code = f.room.code, token = f.away.token, seatId = f.away.seatId;
  storage.setItem("dfe.hockey.room.active", "HOCKEY");
  storage.setItem(`dfe.hockey.room.${code}`, JSON.stringify({ token: "hockey-token", seatId: "hockey-seat" }));
  assert.equal(SoccerNetwork.savedRoom(storage), code);
  assert.equal(HockeyNetwork.savedRoom(storage), "HOCKEY");
  f.away.stop();
  const reconnected = f.makeClient(storage);
  await reconnected.join(code.toLowerCase());
  assert.equal(reconnected.token, token); assert.equal(reconnected.seatId, seatId);
  assert.equal(reconnected.room.players.find(seat => seat.id === seatId).side, 1);
  assert.equal(reconnected.room.players.length, 2);
  const request = f.sent.at(-1);
  assert.equal(request.url, "/api/v1/soccer/rooms/join");
  assert.equal(request.body.token, token);
  assert.equal(request.method, "POST"); assert.equal(request.credentials, "same-origin");
  assert.ok(f.sent.every(entry => !entry.url.includes(token)));
  reconnected.forget();
  assert.equal(SoccerNetwork.savedRoom(storage), null);
  assert.equal(HockeyNetwork.savedRoom(storage), "HOCKEY");
  assert.equal(JSON.parse(storage.getItem(`dfe.hockey.room.${code}`)).token, "hockey-token");
});

test("a lost action acknowledgement retries one real away pass without executing it twice", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  let loseReply = true;
  n.fetchImpl = async (...args) => {
    const response = await f.fetchImpl(...args);
    if (loseReply && JSON.parse(args[1].body).actions?.length) {
      loseReply = false;
      throw new TypeError("reply lost after authority accepted the action");
    }
    return response;
  };
  n.action("ground", { x: 1, y: 0 }, 0.65);
  const sequence = n.actions[0].seq;
  await n.flush();
  assert.equal(n.actions.length, 1, "unacknowledged input remains queued for retry");
  f.rooms.step(1 / 60);
  assert.equal(f.room.game.stats[1].passes, 1);
  await n.flush(); f.rooms.step(1 / 60);
  assert.equal(n.connected, true); assert.equal(n.actions.length, 0);
  assert.equal(f.room.game.stats[1].passes, 1);
  const transmissions = f.sent.filter(entry => entry.body.actions?.some(action => action.seq === sequence));
  assert.equal(transmissions.length, 2);
});

test("an away restart charge survives serialized snapshots and releases exactly once through Input", async t => {
  const f = await fixture(t), n = f.away, game = f.room.game;
  game.restart("GOAL KICK", 1, game.rules.width / 2, 55);
  const taker = game.players[game.restartData.taker];
  taker.x = game.restartData.x; taker.y = game.restartData.y;
  await f.sync();
  const { input, elements, actions } = controls(t, n);
  elements.shoot.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  assert.equal(input.vector().shotHeld, true);
  n.setInput(input.vector()); await n.flush();
  const started = input.chargeStart, context = soccerShotContext(n.game);
  let previousRestart = n.game.restartData;
  for (let i = 0; i < 4; i++) {
    f.advance(100);
    if (i === 2) game.phase = "restart_ready";
    await n.flush();
    assert.notEqual(n.game.restartData, previousRestart, "the transport replaces JSON restart objects");
    previousRestart = n.game.restartData;
    input.syncShotContext();
    assert.equal(soccerShotContext(n.game), context);
    assert.equal(input.chargeStart, started);
    assert.equal(input.vector().shotHeld, true);
  }
  elements.shoot.fire("pointerup", { pointerId: 2 });
  elements.shoot.fire("lostpointercapture", { pointerId: 2 });
  elements.shoot.fire("click", { detail: 1 });
  assert.equal(actions.length, 1); assert.equal(actions[0][0], "shoot");
  assert.equal(input.vector().shotHeld, false); assert.equal(n.input.shotHeld, false);
  assert.equal(n.actions[0].input.shotHeld, false);
  await n.flush();
  const command = f.room.players.find(seat => seat.id === n.seatId).commands[0];
  assert.equal(command.details.heldSeconds, 0.4);
  assert.ok(command.power > 0.47 && command.power < 0.48, "power uses authority hold time across snapshots");
  f.rooms.step(1 / 60);
  assert.equal(game.phase, "play");
  assert.equal(game.ball.owner, null); assert.ok(game.ball.vz > 0, "away keeper punts the charged goal kick");
});

test("changing possession during a real Input charge cancels it instead of firing a late tackle", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  const { input, elements, actions } = controls(t, n);
  elements.shoot.fire("pointerdown", { pointerId: 4, pointerType: "touch" });
  const before = soccerShotContext(n.game);
  n.setInput(input.vector()); await n.flush();
  giveBall(f, 0); await f.sync(); input.syncShotContext();
  assert.notEqual(soccerShotContext(n.game), before);
  assert.equal(input.chargeStart, null); assert.equal(input.vector().shotHeld, false);
  elements.shoot.fire("pointerup", { pointerId: 4 });
  assert.equal(actions.length, 0);
  n.setInput(input.vector()); await n.flush();
  assert.deepEqual(f.room.players.find(seat => seat.id === n.seatId).holds, {});
});

test("an away Input restart charge is canceled when a different set piece replaces it", async t => {
  const f = await fixture(t), n = f.away, game = f.room.game;
  game.restart("THROW-IN", 1, 0, game.rules.height / 2); await f.sync();
  const { input, elements, actions } = controls(t, n);
  elements.shoot.fire("pointerdown", { pointerId: 5, pointerType: "touch" });
  const before = soccerShotContext(n.game);
  game.restart("CORNER", 1, game.rules.width, game.rules.height); await f.sync();
  input.syncShotContext();
  assert.notEqual(soccerShotContext(n.game), before);
  assert.equal(input.chargeStart, null);
  elements.shoot.fire("pointerup", { pointerId: 5 });
  assert.equal(actions.length, 0);
});

test("an unseen turnover and recollection by the same player invalidates their old Input charge", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  const { input, elements, actions } = controls(t, n);
  elements.shoot.fire("pointerdown", { pointerId: 6, pointerType: "touch" });
  const owner = n.game.ball.owner, before = soccerShotContext(n.game);
  n.setInput(input.vector()); await n.flush();
  giveBall(f, 0);
  giveBall(f, 1);
  await f.sync();
  assert.equal(n.game.ball.owner, owner, "both possession changes happened between received snapshots");
  assert.notEqual(soccerShotContext(n.game), before, "the authority's possession epoch distinguishes recollection");
  input.syncShotContext();
  assert.equal(input.chargeStart, null);
  elements.shoot.fire("pointerup", { pointerId: 6 });
  assert.equal(actions.length, 0);
});

test("a replacement restart with the same type and taker still requires a fresh charge", async t => {
  const f = await fixture(t), n = f.away, game = f.room.game;
  game.restart("GOAL KICK", 1, game.rules.width / 2, 55); await f.sync();
  const { input, elements, actions } = controls(t, n);
  elements.shoot.fire("pointerdown", { pointerId: 7, pointerType: "touch" });
  const taker = n.game.restartData.taker, before = soccerShotContext(n.game);
  game.restart("GOAL KICK", 1, game.rules.width / 2, 55); await f.sync();
  assert.equal(n.game.restartData.taker, taker);
  assert.notEqual(soccerShotContext(n.game), before);
  input.syncShotContext();
  assert.equal(input.chargeStart, null);
  elements.shoot.fire("pointerup", { pointerId: 7 });
  assert.equal(actions.length, 0);
});

test("a rematch replaces both client games and drops old prediction, held input and unsent actions", async t => {
  const f = await fixture(t), n = f.away;
  giveBall(f, 1); await f.sync();
  n.setInput({ x: 1, shotHeld: true, contain: true, keeperRush: true });
  n.step(1 / 60);
  n.action("ground", { x: 1, shotHeld: true }, 0.65);
  assert.equal(n.actions.length, 1); assert.ok(n.history.length > 0);
  const oldHome = f.home.game, oldAway = n.game, oldMatch = n.matchId;
  f.room.game.goal(1); f.room.game.finish(); f.rooms.step(1 / 60);
  await f.sync();
  await f.home.ready(); await n.ready(); await f.home.start(); await n.flush();
  assert.notEqual(f.home.game, oldHome); assert.notEqual(n.game, oldAway);
  assert.notEqual(n.matchId, oldMatch); assert.equal(n.matchId, f.home.matchId);
  assert.deepEqual(n.game.score, [0, 0]); assert.deepEqual(f.home.game.score, [0, 0]);
  assert.deepEqual(n.history, []); assert.equal(n.correction, null);
  assert.deepEqual(n.actions, [], "an action queued at full time must not reach the rematch");
  assert.deepEqual(n.input, safeSoccerInput({}), "previous-match held buttons need a fresh press");
  f.rooms.step(1 / 60);
  assert.equal(f.room.game.stats[1].passes, 0);
});
