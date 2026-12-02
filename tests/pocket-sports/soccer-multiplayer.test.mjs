import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Match } from "../../daily_flyer/themes/pocket_sports_assets/core/engine.js";
import { planAction } from "../../daily_flyer/themes/pocket_sports_assets/core/ballistics.js";
import { footballContainAxes, footballRushTarget } from "../../daily_flyer/themes/pocket_sports_assets/sports/football-controls.js";

const teams = JSON.parse(readFileSync(new URL("../../daily_flyer/themes/pocket_sports_assets/data/teams-soccer.json", import.meta.url))).teams;
const neutral = { x: 0, y: 0, sprint: false };
function online(local = null) {
  const g = new Match({ sport: "soccer", home: teams[0], away: teams[1], seed: 481, controlMode: "touch" });
  g.setControllers([{ id: "home", side: 0, mode: "team" }, { id: "away", side: 1, mode: "team" }], local);
  return g;
}
const seat = (g, side) => g.controllers.find((p) => p.side === side);
const actor = (g, side) => g.players[seat(g, side).playerId];
const advance = (g, seconds, inputs = {}) => {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.step(1 / 60, neutral, inputs);
};
function possession(g, side) {
  g.phase = "play"; g.restartData = null; g.time = 1; g.cooldown = 50;
  for (const p of g.players) { p.vx = p.vy = 0; p.stun = 0; p.decision = 50; }
  const p = actor(g, side);
  p.x = g.rules.width / 2; p.y = side ? 700 : 900;
  Object.assign(g.ball, { x: p.x, y: p.y, owner: p.id, lock: 0, shot: false,
    vx: 0, vy: 0, z: 0, vz: 0, airTime: 0, firstTouch: 0 });
  return p;
}

test("soccer assigns one team controller per side with no privileged authority player", () => {
  const g = online();
  assert.deepEqual(g.controllers.map((p) => p.side), [0, 1]);
  assert.equal(g.controlled, -1);
  assert.equal(g.user, undefined);
  assert.equal(g.touchProfile, null, "solo home assistance cannot advantage one online team");
  g.setControllers([{ id: "home", side: 0 }, { id: "duplicate", side: 0 }]);
  assert.equal(g.controllers.length, 1);
  assert.equal(g.controllers[0].mode, "team");
});

test("simultaneous home and away inputs move different players and neutral input never becomes AI", () => {
  const g = online();
  const h = possession(g, 0), a = actor(g, 1);
  h.x = 200; h.y = 1000; a.x = 680; a.y = 400;
  const before = [h.x, a.x];
  advance(g, 0.25, { home: { x: 1, y: 0 }, away: { x: -1, y: 0 } });
  assert.ok(h.x > before[0] + 5);
  assert.ok(a.x < before[1] - 5);
  h.vx = h.vy = a.vx = a.vy = 0;
  const stopped = [h.x, h.y, a.x, a.y];
  advance(g, 0.1);
  assert.deepEqual([h.x, h.y, a.x, a.y], stopped);
  assert.equal(g.controlled, -1);
});

test("each controller can switch only their own team's current player", () => {
  const g = online(); possession(g, 0); g.ball.owner = null;
  const homeId = seat(g, 0).playerId, awayId = seat(g, 1).playerId;
  assert.equal(g.controllerAction("away", "switch"), true);
  assert.notEqual(seat(g, 1).playerId, awayId);
  assert.equal(actor(g, 1).side, 1);
  assert.equal(seat(g, 0).playerId, homeId);
  const nextAway = seat(g, 1).playerId;
  assert.equal(g.controllerAction("home", "pass"), true);
  assert.notEqual(seat(g, 0).playerId, homeId);
  assert.equal(seat(g, 1).playerId, nextAway);
  assert.equal(g.controllerAction("unknown", "switch"), false);
});

for (const side of [0, 1]) {
  for (const action of ["ground", "through", "lob", "shoot"]) {
    test(`${side ? "away" : "home"} human can ${action} with its own possession`, () => {
      const g = online(), p = possession(g, side);
      assert.equal(g.controllerAction(seat(g, side).id, action, { x: 0, y: side ? 1 : -1 }, 0.75), true);
      assert.equal(g.ball.owner, null);
      assert.equal(g.lastTouch, side);
      assert.ok(Math.hypot(g.ball.vx, g.ball.vy) > 0);
      if (action === "shoot") { assert.equal(g.ball.shooter, side); assert.equal(g.stats[side].shots, 1); }
      else { assert.equal(g.players[g.ball.receiver].side, side); assert.notEqual(g.ball.receiver, p.id); }
    });
  }

  test(`${side ? "away" : "home"} human automatically controls the teammate collecting a loose ball`, () => {
    const g = online(); possession(g, 1 - side);
    const p = g.players.find((p) => p.side === side && !p.keeper && p.id !== seat(g, side).playerId);
    for (const q of g.players) { q.x = 30; q.y = q.side ? 100 : 1300; q.stun = 2; }
    p.x = 440; p.y = 700; p.stun = 0;
    Object.assign(g.ball, { owner: null, x: p.x, y: p.y, vx: 0, vy: 0, lock: 0, shot: false,
      restartKicker: null, passerLock: 0, flight: 0 });
    const otherId = seat(g, 1 - side).playerId;
    g.step(1 / 60);
    assert.equal(g.ball.owner, p.id);
    assert.equal(seat(g, side).playerId, p.id);
    assert.equal(seat(g, 1 - side).playerId, otherId);
    assert.equal(g.controlled, -1);
  });

  for (const type of ["KICK-OFF", "THROW-IN", "CORNER", "GOAL KICK", "KEEPER BALL"]) {
    test(`${side ? "away" : "home"} ${type} waits for that player's action and returns control to its outfield team`, () => {
      const g = online(); g.time = 1;
      g.restart(type, side, type === "THROW-IN" || type === "CORNER" ? 0 : 440,
        type === "CORNER" ? (side ? 1400 : 0) : side ? 160 : 1240);
      const r = g.restartData, seconds = g.remaining;
      assert.equal(seat(g, side).playerId, r.taker);
      advance(g, 4);
      assert.equal(g.phase, "restart_ready");
      assert.equal(g.remaining, seconds);
      assert.equal(g.ball.owner, null);
      g.controllerAction(seat(g, 1 - side).id, "ground", { x: 1 });
      assert.equal(g.phase, "restart_ready", "opponent cannot take or queue this restart");
      assert.equal(r.pending, null);
      assert.equal(g.controllerAction(seat(g, side).id, "pass", { x: 0, y: side ? 1 : -1 }), true);
      assert.equal(g.phase, "play");
      assert.equal(g.lastTouch, side);
      assert.equal(g.ball.restartKicker, r.taker);
      assert.equal(actor(g, side).side, side);
      assert.equal(actor(g, side).keeper, false);
    });
  }

  test(`${side ? "away" : "home"} defender moves freely during an opposing throw-in`, () => {
    const g = online(); g.time = 1;
    g.restart("THROW-IN", 1 - side, 0, 700);
    const p = actor(g, side); p.x = 440; p.y = 700; p.vx = p.vy = 0;
    advance(g, 0.25, { [seat(g, side).id]: { x: 1, y: 0 } });
    assert.ok(p.x > 445);
    assert.equal(g.restartData.pending, null);
  });

  test(`${side ? "away" : "home"} defending keeper rush belongs only to that player's goal`, () => {
    const g = online(); const carrier = possession(g, 1 - side);
    carrier.x = 440; carrier.y = side ? 155 : 1245;
    g.ball.x = carrier.x; g.ball.y = carrier.y;
    const keeper = g.players.find((p) => p.side === side && p.keeper);
    const otherKeeper = g.players.find((p) => p.side !== side && p.keeper);
    const original = keeper.y;
    advance(g, 0.1, { [seat(g, side).id]: { keeperRush: true } });
    assert.equal(keeper.keeperRushing, true);
    assert.equal(otherKeeper.keeperRushing, false);
    assert.ok(side ? keeper.y > original : keeper.y < original);
    const target = footballRushTarget(g, side);
    assert.ok(side ? target.y < 220 : target.y > 1180);
    g.step(1 / 60, neutral, {});
    assert.equal(keeper.keeperRushing, false);
  });

  test(`${side ? "away" : "home"} defender can slide, while the attacking side cannot`, () => {
    const g = online(); possession(g, 1 - side);
    assert.equal(g.controllerAction(seat(g, side).id, "slide"), true);
    assert.ok(actor(g, side).slideTimer > 0);
    assert.equal(g.controllerAction(seat(g, 1 - side).id, "slide"), false);
  });
}

test("contain aims toward each defender's own goal and does not activate for the attacking seat", () => {
  const g = online(), carrier = possession(g, 1);
  carrier.x = 440; carrier.y = 700; carrier.vx = carrier.vy = 0;
  const home = actor(g, 0); home.x = 440; home.y = 700;
  assert.ok(footballContainAxes(g, home, { x: 0, y: 0 }).y > 0);
  g.ball.owner = home.id;
  const away = actor(g, 1); away.x = 440; away.y = 700;
  assert.ok(footballContainAxes(g, away, { x: 0, y: 0 }).y < 0);
  g.step(1 / 60, neutral, { home: { contain: true }, away: { contain: true } });
  assert.equal(home.containing, false);
  assert.equal(away.containing, true);
});

test("a queued away restart uses the away player's latest aim, and the opponent cannot replace it", () => {
  const g = online(); g.time = 1; g.restart("THROW-IN", 1, 0, 700);
  g.controllerAction("away", "ground", { x: -1 });
  g.controllerAction("home", "lob", { x: -1 });
  assert.equal(g.restartData.pending.name, "ground");
  for (let i = 0; i < 180 && g.phase !== "play"; i++)
    g.step(1 / 60, neutral, { away: { x: 1, y: 0 }, home: { x: -1, y: 0 } });
  assert.equal(g.phase, "play");
  assert.ok(g.ball.vx > 0);
  assert.equal(g.lastTouch, 1);
});

test("second-half kick-off belongs to the away human and never auto-starts", () => {
  const g = online(); possession(g, 0); g.remaining = 0.001;
  g.step(1 / 60);
  assert.equal(g.phase, "break");
  advance(g, 6);
  assert.equal(g.period, 2);
  assert.equal(g.phase, "restart_ready");
  assert.equal(g.restartData.side, 1);
  assert.equal(seat(g, 1).playerId, g.restartData.taker);
  assert.equal(g.controllerAction("away", "pass"), true);
});

test("shot-charge contexts expire on release and restarts while remaining stable during preparation", () => {
  const g = online();
  const p = actor(g, 0), preparing = g.soccerControlContext(p);
  assert.ok(preparing);
  advance(g, 1);
  assert.equal(g.soccerControlContext(p), preparing);
  assert.equal(g.controllerAction("home", "pass"), true);
  assert.equal(g.soccerControlContext(p), null);
  possession(g, 0);
  const playing = g.soccerControlContext(actor(g, 0));
  assert.ok(playing);
  g.controllerAction("home", "shoot");
  assert.equal(g.soccerControlContext(actor(g, 0)), null);
  g.restart("KICK-OFF", 0, 440, 700);
  assert.notEqual(g.soccerControlContext(actor(g, 0)), preparing);
});

test("an away local view follows its own possession and snapshot controller data is independent", () => {
  const g = online("away"); possession(g, 1);
  assert.equal(g.user.side, 1);
  assert.equal(g.hasBall, true);
  const homeId = seat(g, 0).playerId;
  g.ball.owner = null;
  g.action("switch");
  assert.equal(g.user.side, 1);
  assert.equal(seat(g, 0).playerId, homeId);
  g.restart("GOAL KICK", 1, 440, 0);
  assert.equal(g.user.keeper, true);
  const snapshot = g.snapshot();
  assert.equal(snapshot.controllers.length, 2);
  assert.equal(snapshot.restartData.side, 1);
  snapshot.controllers[1].blockedDefensiveHolds.contain = true;
  snapshot.restartData.targets[g.restartData.taker].x = 999;
  assert.equal(g.controllers[1].blockedDefensiveHolds.contain, false);
  assert.notEqual(g.restartData.targets[g.restartData.taker].x, 999);
});

test("online home and away players have equal shooting uncertainty for both humans and AI teammates", () => {
  for (const human of [false, true]) {
    const values = [0, 1].map((side) => {
      const g = online(); possession(g, side);
      for (const q of g.players) q.stun = 10;
      const p = human ? actor(g, side) : g.players.find((q) => q.side === side && q.slot === 1);
      Object.assign(p, { x: 440, y: side ? 1100 : 300, vx: 0, vy: 0, stun: 0, stamina: 1,
        ratings: { passing: 80, crossing: 80, shooting: 80, lofting: 80 } });
      return planAction(g, p, "shoot", { x: 0, y: side ? 1 : -1 }, 0.65).uncertaintyRadius;
    });
    assert.equal(values[0], values[1], human ? "human shot accuracy" : "AI teammate shot accuracy");
  }
});
