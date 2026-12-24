import test from "node:test";
import { GOAL_LINE } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-geometry.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Input } from "../../daily_flyer/themes/pocket_sports_assets/core/input.js";
import { Match } from "../../daily_flyer/themes/pocket_sports_assets/core/engine.js";
import { DEFAULT_SETTINGS } from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";
import { normalizeHockeyKeys, normalizeHockeyPad } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-bindings.js";
import { hockeyIcons, stepHockeyMoves } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-moves.js";

const teams = JSON.parse(fs.readFileSync(new URL("../../daily_flyer/themes/pocket_sports_assets/data/teams-hockey.json", import.meta.url))).teams;
function fixture() {
  const g = new Match({ sport: "hockey", home: teams[0], away: teams[1], practice: true, seed: 42 });
  const p = g.user;
  g.cooldown = 0;
  g.ball.owner = p.id;
  const actions = [], surface = { addEventListener() {}, classList: { add() {}, remove() {} }, style: {} };
  globalThis.window = surface;
  globalThis.document = { ...surface, hidden: false };
  const input = new Input({
    stick: surface, knob: surface, settings: structuredClone(DEFAULT_SETTINGS),
    onAction: (...args) => actions.push(args), onPause: () => input.clear(),
    active: () => true, hockeyControls: () => true,
    hockeyGame: () => g, hockeyActor: () => g.user.id,
    canChargeShot: () => g.canPlayPuck(), shotContext: () => g.puckControlContext(),
  });
  const poll = (buttons = [], axes = [0, 0, 0, 0]) => input.hockeyPad.poll({
    axes, index: 0, connected: true, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) })),
  });
  poll();
  const tap = index => { poll([index]); poll(); };
  return { g, p, input, actions, poll, tap };
}

test("Total Control triggers, special moves and D-pad actions are independent and edge-triggered", () => {
  const { g, actions, tap, poll, input } = fixture();
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15]) tap(index);
  assert.deepEqual(actions.map(a => a[0]), ["hockey-reverse", "hockey-legs", "hockey-toe", "hockey-lacrosse",
    "hockey-deke", "hockey-saucer", "hockey-vision", "hockey-pass", "hockey-forecheck", "hockey-breakout",
    "hockey-lines-d", "hockey-lines-f"]);
  actions.length = 0;
  g.ball.owner = g.players[11].id;
  for (const index of [0, 1, 2, 3, 4, 5, 7]) tap(index);
  assert.deepEqual(actions.map(a => a[0]), ["hockey-lift", "hockey-hit", "hockey-hip", "hockey-pin",
    "hockey-block", "hockey-poke", "switch"]);
  poll([10], [.6, -.8, 0, 0]);
  assert.equal(input.vector().sprint, true);
  assert.ok(input.vector().x > .5 && input.vector().y < -.7);
  poll();
  assert.equal(input.vector().sprint, false);
});

test("right stick windup releases once, cancels on bench exchange, pause or disconnect", () => {
  const { p, actions, poll, input } = fixture();
  const down = () => poll([], [0, 0, 0, .9]), up = () => poll([], [0, 0, 0, -.9]);
  up(); up(); poll();
  assert.equal(actions.length, 1);
  assert.equal(actions[0][0], "hockey-shot");
  down();
  assert.equal(input.vector().shotHeld, true);
  input.chargeStart -= 600;
  up(); up(); poll();
  assert.equal(actions.length, 2);
  assert.ok(actions[1][3].heldSeconds > .45);
  down(); p.rosterIndex = 9; up(); poll();
  down(); input.clear(); up(); poll();
  down(); input.hockeyPad.poll(null); up(); poll();
  assert.equal(actions.length, 2);
  assert.equal(input.vector().shotHeld, false);
});

test("a held trigger can select a receiver without firing the face skill or a second pass", () => {
  const { g, p, actions, poll, input } = fixture();
  poll([7]); poll([7, 2]); poll([7, 2]); poll([7]); poll();
  assert.deepEqual(actions.map(a => a[0]), ["hockey-icon-x"]);
  assert.equal(input.hockeyPad.iconReady, false);
  const expected = [...hockeyIcons(g, p)].find(([, letter]) => letter === "X")[0];
  assert.ok(g.action(actions[0][0]));
  assert.equal(g.ball.receiver, expected);
  g.players[expected].changing = true;
  assert.equal(hockeyIcons(g, p).has(expected), false);
  g.ball.owner = p.id;
  poll([7]); g.puckEpoch++; poll();
  assert.equal(actions.length, 1);
});

test("a goalie can hold butterfly, pass with possession, and poke without initiating an outfield move", () => {
  const { g, actions, tap, poll } = fixture();
  g.controlled = 0;
  tap(7); tap(5);
  poll([], [0, 0, 0, -1]); poll();
  g.ball.owner = 0; tap(7);
  assert.deepEqual(actions.map(a => a[0]), ["hockey-block", "hockey-poke", "hockey-poke", "hockey-pass"]);
});

test("custom gamepad mappings retain unique actions and legacy keys keep priority", () => {
  const { input, tap, actions } = fixture();
  input.settings.hockeyPad = normalizeHockeyPad({ a: 7, b: 7, x: -1, y: 17, pass: 0 });
  assert.equal(new Set(Object.values(input.settings.hockeyPad)).size, 16);
  tap(7); tap(0);
  assert.deepEqual(actions.map(a => a[0]), ["hockey-reverse", "hockey-pass"]);
  const keys = normalizeHockeyKeys({ a: "KeyP", b: "KeyF", x: "KeyJ" }, { ...DEFAULT_SETTINGS.keys, shoot: "KeyF" });
  assert.equal(new Set(Object.values(keys)).size, Object.keys(keys).length);
  for (const reserved of ["KeyP", "KeyF", "KeyJ"]) assert.ok(!Object.values(keys).includes(reserved));
});

test("moves depend on physical position, spend energy, recover and use the existing shot model", () => {
  const { g, p } = fixture();
  p.stamina = 1;
  assert.ok(g.action("hockey-toe", { x: 1, y: 0 }));
  assert.ok(p.vx > 100 && p.stamina < 1 && p.protectTime > 0);
  assert.equal(g.action("hockey-legs"), false, "moves cannot be stacked");
  stepHockeyMoves(g, p, 1);
  assert.equal(p.protectTime, 0);
  assert.equal(g.action("hockey-lacrosse"), false, "a close-range scoop cannot score from center");
  p.x = g.rules.width / 2 + 35; p.y = GOAL_LINE - 85;
  assert.equal(g.action("hockey-lacrosse"), false, "a scoop cannot pass through the back of the net");
  p.y = GOAL_LINE + 85;
  assert.ok(g.action("hockey-lacrosse"));
  assert.ok(g.ball.shot && g.ball.z > 0 && g.ball.vy < 0);
  assert.equal(g.stats[0].shots, 1);
});

test("close defensive moves distinguish lift, moving hip check and boards", () => {
  for (const move of ["hip", "pin", "lift"]) {
    const { g, p } = fixture();
    const q = g.players[11];
    g.ball.owner = q.id;
    p.x = 64; p.y = 400; p.vx = -120;
    q.x = 29; q.y = 400;
    assert.ok(g.action("hockey-" + move, { x: -1, y: 0 }));
    assert.equal(g.ball.owner, null);
    assert.ok(q.stun > 0);
    assert.equal(g.stats[p.side].tackles, 1);
    assert.ok(p.tackleCooldown > 0);
  }
});

test("a wrist roll can deke then shoot, but cannot turn into a hit after losing possession", () => {
  const { g, actions, poll } = fixture();
  const roll = () => poll([], [.1, 0, 1, 0]), shoot = () => poll([], [0, 0, 0, -.95]);
  roll(); shoot(); poll();
  assert.deepEqual(actions.map(a => a[0]), ["hockey-deke", "hockey-shot"]);
  roll(); g.ball.owner = null; g.ball.lock = 1; g.puckEpoch++; shoot(); poll();
  assert.equal(actions.length, 3);
  assert.equal(actions[2][0], "hockey-deke");
});
