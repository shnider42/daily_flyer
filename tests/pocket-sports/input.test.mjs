import test from "node:test";
import assert from "node:assert/strict";
import {
  Input,
  matchControlsActive,
} from "../../daily_flyer/themes/pocket_sports_assets/core/input.js";
import { DEFAULT_SETTINGS } from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";
class Element {
  constructor() {
    this.listeners = {};
    this.style = {};
    this.classes = new Set();
    this.captures = new Set();
    this.classList = {
      add: (name) => this.classes.add(name),
      remove: (name) => this.classes.delete(name),
      contains: (name) => this.classes.has(name),
    };
  }
  addEventListener(t, f) {
    (this.listeners[t] ??= []).push(f);
  }
  setPointerCapture(id) { this.captures.add(id); }
  hasPointerCapture(id) { return this.captures.has(id); }
  releasePointerCapture(id) {
    if (this.captures.delete(id)) this.fire("lostpointercapture", { pointerId: id });
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 100 };
  }
  fire(t, e = {}) {
    for (const f of this.listeners[t] || [])
      f({ type: t, preventDefault() {}, target: { tagName: "BODY" }, ...e });
  }
}
function fixture(options = {}) {
  globalThis.window = new Element();
  globalThis.document = new Element();
  const els = Object.fromEntries(
    ["stick", "knob", "shoot", "pass", "lob", "through", "sprint", "switcher"].map((k) => [
      k,
      new Element(),
    ]),
  );
  const actions = [];
  let active = true;
  const i = new Input({
    ...els,
    settings: structuredClone(DEFAULT_SETTINGS),
    ...options.input,
    active: () => active && (options.active?.() ?? true),
    onAction: (...v) => {
      actions.push(v);
      options.onAction?.(...v);
    },
    onPause() {},
  });
  return {
    i,
    els,
    actions,
    deactivate() {
      active = false;
    },
  };
}
test("second thumb can act while the first owns movement", () => {
  const { i, els, actions } = fixture();
  els.stick.fire("pointerdown", {
    pointerId: 1,
    clientX: 50,
    clientY: 0,
    pointerType: "touch",
    isPrimary: true,
  });
  els.pass.fire("pointerdown", {
    pointerId: 2,
    pointerType: "touch",
    isPrimary: false,
  });
  assert.equal(actions.length, 1);
  assert.equal(actions[0][0], "pass");
  assert.ok(actions[0][1].y < -0.9);
  assert.ok(i.vector().y < -0.9);
});
test("compatibility mouse click does not send a duplicate pass", () => {
  const { els, actions } = fixture();
  els.pass.fire("pointerdown", { pointerId: 1, pointerType: "touch" });
  els.pass.fire("pointerup", { pointerId: 1 });
  els.pass.fire("click", { detail: 1 });
  assert.equal(actions.length, 1);
});
test("pointer cancellation clears movement and never fires a charged shot", () => {
  const { i, els, actions } = fixture();
  els.stick.fire("pointerdown", { pointerId: 1, clientX: 95, clientY: 50 });
  els.shoot.fire("pointerdown", { pointerId: 2 });
  els.shoot.fire("pointercancel", { pointerId: 2 });
  els.stick.fire("pointercancel", { pointerId: 1 });
  assert.equal(i.vector().x, 0);
  assert.equal(actions.length, 0);
  assert.equal(i.chargeStart, null);
});
test("key remapping and keyboard activation keep pointer buttons usable", () => {
  const { i, actions } = fixture();
  i.settings.keys.pass = "KeyL";
  window.fire("keydown", { code: "KeyL", target: { tagName: "BUTTON" } });
  assert.equal(actions.length, 1);
  window.fire("keyup", { code: "KeyL" });
  window.fire("keydown", { code: "KeyJ" });
  assert.equal(actions.length, 1);
});
test("blur clears held sprint and movement", () => {
  const { i, els } = fixture();
  window.fire("keydown", { code: "KeyW" });
  els.sprint.fire("pointerdown", { pointerId: 2 });
  assert.ok(i.vector().sprint);
  window.fire("blur");
  assert.deepEqual(i.vector(), { x: 0, y: 0, sprint: false });
});
test("paused input cannot leak actions", () => {
  const f = fixture();
  f.els.shoot.fire("pointerdown", { pointerId: 2 });
  f.deactivate();
  f.els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(f.actions.length, 0);
});

test("another pointer cannot release or cancel the charged shot", () => {
  const { i, els, actions } = fixture();
  els.shoot.fire("pointerdown", { pointerId: 2 });
  const started = i.chargeStart;
  els.shoot.fire("pointerdown", { pointerId: 3 });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"])
    els.shoot.fire(t, { pointerId: 3 });
  assert.equal(i.chargeStart, started);
  assert.equal(actions.length, 0);
  els.shoot.fire("pointerup", { pointerId: 2 });
  els.shoot.fire("lostpointercapture", { pointerId: 2 });
  assert.equal(actions.length, 1);
  assert.equal(actions[0][0], "shoot");
});
test("movement, sprint and shot retain independent pointer ownership", () => {
  const { i, els, actions } = fixture();
  els.stick.fire("pointerdown", { pointerId: 1, clientX: 90, clientY: 50 });
  els.sprint.fire("pointerdown", { pointerId: 2 });
  els.shoot.fire("pointerdown", { pointerId: 3 });
  els.sprint.fire("pointercancel", { pointerId: 99 });
  els.shoot.fire("pointerup", { pointerId: 3 });
  assert.ok(i.vector().x > 0.9);
  assert.ok(i.vector().sprint);
  assert.equal(actions.length, 1);
  els.sprint.fire("pointerup", { pointerId: 2 });
  assert.equal(i.vector().sprint, false);
  assert.ok(i.vector().x > 0.9);
});
test("keyboard release cannot cancel a touch-owned charge or held touch sprint", () => {
  const { i, els, actions } = fixture();
  els.shoot.fire("pointerdown", { pointerId: 2 });
  els.sprint.fire("pointerdown", { pointerId: 3 });
  window.fire("keyup", { code: "Space" });
  window.fire("keyup", { code: "KeyK" });
  assert.notEqual(i.chargeStart, null);
  assert.ok(i.vector().sprint);
  assert.equal(actions.length, 0);
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 1);
});
test("dead-ball phases accept a new left thumb and preserve its heading", () => {
  const game = { phase: "play" };
  const { i, els, actions } = fixture({
    active: () => matchControlsActive(game),
  });
  els.stick.fire("pointerdown", { pointerId: 1, clientX: 50, clientY: 5 });
  els.shoot.fire("pointerdown", { pointerId: 2 });
  for (const phase of ["goal", "break", "restart", "restart_ready", "play"]) {
    game.phase = phase;
    i.cancelShot();
    assert.equal(i.pointer, 1);
    assert.ok(i.vector().y < -0.9);
  }
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 0);
  els.stick.fire("pointerup", { pointerId: 1 });
  game.phase = "restart";
  els.stick.fire("pointerdown", { pointerId: 4, clientX: 95, clientY: 50 });
  assert.ok(i.vector().x > 0.9);
  game.phase = "play";
  assert.ok(i.vector().x > 0.9);
});
test("manual pause clears ownership so a fresh press works after resume", () => {
  const { i, els, actions } = fixture();
  els.shoot.fire("pointerdown", { pointerId: 2 });
  els.sprint.fire("pointerdown", { pointerId: 3 });
  i.clear();
  assert.equal(i.chargeStart, null);
  assert.equal(i.sprinting, false);
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 0);
  els.shoot.fire("pointerdown", { pointerId: 5 });
  els.shoot.fire("pointerup", { pointerId: 5 });
  assert.equal(actions.length, 1);
  assert.equal(matchControlsActive({ phase: "restart" }, true), false);
  assert.equal(matchControlsActive({ phase: "play" }, false, true), false);
});

test("gameplay input selects touch assistance without unrelated keys disabling it", () => {
  const modes = [];
  const { i, els } = fixture({ input: { onControlMode: (mode) => modes.push(mode) } });
  els.pass.fire("pointerdown", { pointerId: 1, pointerType: "touch" });
  els.pass.fire("pointerup", { pointerId: 1 });
  assert.equal(i.controlMode, "touch");
  window.fire("keydown", { code: "KeyZ" });
  window.fire("keyup", { code: "Space" });
  assert.equal(i.controlMode, "touch");
  window.fire("keydown", { code: "KeyW" });
  assert.equal(i.controlMode, "keyboard");
  els.pass.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  assert.deepEqual(modes, ["touch", "keyboard", "touch"]);
});

test("a full touch stride frees the right thumb to pass while sprinting", () => {
  const { i, els, actions } = fixture({ input: { autoSprint: () => true } });
  i.settings.sensitivity = 1.6;
  els.stick.fire("pointerdown", {
    pointerId: 1, pointerType: "touch", clientX: 70, clientY: 50,
  });
  assert.equal(i.vector().sprint, false, "sensitivity alone must not start a sprint");
  els.stick.fire("pointermove", {
    pointerId: 1, pointerType: "touch", clientX: 90, clientY: 50,
  });
  assert.equal(i.vector().sprint, true);
  els.pass.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  els.pass.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 1);
  assert.equal(actions[0][1].sprint, true);
  assert.ok(i.vector().x > 0.9);
  assert.equal(i.vector().sprint, true);
  els.stick.fire("pointermove", {
    pointerId: 1, pointerType: "touch", clientX: 68, clientY: 50,
  });
  assert.equal(i.vector().sprint, false, "easing the thumb back must stop sprinting");
  els.stick.fire("pointercancel", { pointerId: 1 });
  assert.deepEqual(i.vector(), { x: 0, y: 0, sprint: false });
});

test("touch sprint can be disabled and never grants automatic keyboard or mouse sprint", () => {
  let enabled = false;
  const { i, els } = fixture({ input: { autoSprint: () => enabled } });
  els.stick.fire("pointerdown", {
    pointerId: 1, pointerType: "touch", clientX: 95, clientY: 50,
  });
  assert.equal(i.vector().sprint, false);
  enabled = true;
  assert.equal(i.vector().sprint, true);
  window.fire("keydown", { code: "KeyW" });
  assert.equal(i.vector().sprint, false);
  els.stick.fire("pointerup", { pointerId: 1 });
  els.stick.fire("pointerdown", {
    pointerId: 2, pointerType: "mouse", button: 0, clientX: 95, clientY: 50,
  });
  assert.equal(i.vector().sprint, false);
  window.fire("keydown", { code: "KeyK" });
  assert.equal(i.vector().sprint, true, "explicit sprint remains available");
});

test("a defensive press tackles immediately and cannot shoot after possession changes", () => {
  let attacking = false;
  const { i, els, actions } = fixture({ input: { canChargeShot: () => attacking } });
  els.shoot.fire("pointerdown", { pointerId: 1, pointerType: "touch" });
  assert.equal(actions.length, 1, "the tackle must happen before pointerup");
  assert.equal(actions[0][0], "shoot");
  assert.equal(i.chargeStart, null);
  attacking = true;
  els.shoot.fire("pointerup", { pointerId: 1 });
  els.shoot.fire("lostpointercapture", { pointerId: 1 });
  assert.equal(actions.length, 1, "winning the ball must not turn release into a shot");
});

test("losing the ball cancels an attacking hold instead of tackling on release", () => {
  let attacking = true;
  const { i, els, actions } = fixture({ input: { canChargeShot: () => attacking } });
  els.shoot.fire("pointerdown", { pointerId: 1, pointerType: "touch" });
  assert.notEqual(i.chargeStart, null);
  attacking = false;
  i.syncShotContext();
  attacking = true;
  els.shoot.fire("pointerup", { pointerId: 1 });
  assert.equal(actions.length, 0, "regaining possession cannot revive the old charge");
});

test("a charged shot belongs to its receiver and cannot transfer across a pass", () => {
  let owner = { id: 4 };
  const { i, els, actions } = fixture({ input: { shotContext: () => owner } });
  els.shoot.fire("pointerdown", { pointerId: 1, pointerType: "touch" });
  owner = { id: 7 };
  els.shoot.fire("pointerup", { pointerId: 1 });
  assert.equal(actions.length, 0);
  assert.equal(i.chargeStart, null);
  els.shoot.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 1, "a deliberate new press still shoots");
});

test("soccer face buttons send distinct grounded, lofted and through passes", () => {
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => false },
  });
  els.stick.fire("pointerdown", {
    pointerId: 1, pointerType: "touch", clientX: 90, clientY: 50,
  });
  for (const [button, pointerId] of [["pass", 2], ["lob", 3], ["through", 4]]) {
    els[button].fire("pointerdown", { pointerId, pointerType: "touch" });
    els[button].fire("pointerup", { pointerId });
    els[button].fire("click", { detail: 1 });
  }
  assert.deepEqual(actions.map(([name]) => name), ["pass", "lob", "through"]);
  assert.ok(actions.every(([, v]) => v.x > 0.9));
  assert.ok(i.vector().x > 0.9, "the moving thumb remains independent");
});

test("defensive A switches once while separate contain and Y holds keep their own pointers", () => {
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => true },
  });
  els.stick.fire("pointerdown", { pointerId: 1, pointerType: "touch", clientX: 90, clientY: 50 });
  els.pass.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  assert.deepEqual(actions.map(([name]) => name), ["pass"], "contextual A switches on the press edge");
  assert.equal(i.vector().contain, false, "A must not also start contain");
  els.switcher.fire("pointerdown", { pointerId: 3, pointerType: "touch" });
  els.through.fire("pointerdown", { pointerId: 4, pointerType: "touch" });
  assert.equal(i.vector().contain, true);
  assert.equal(i.vector().keeperRush, true);
  assert.equal(actions.length, 1, "contain and keeper rush are held input, not switch commands");
  els.switcher.fire("pointerup", { pointerId: 4 });
  els.through.fire("pointercancel", { pointerId: 3 });
  assert.equal(i.vector().contain, true, "Y's finger cannot release contain");
  assert.equal(i.vector().keeperRush, true, "contain's finger cannot cancel Y");
  els.pass.fire("pointerup", { pointerId: 2 });
  els.pass.fire("lostpointercapture", { pointerId: 2 });
  els.pass.fire("click", { detail: 1 });
  assert.equal(actions.length, 1, "A release and compatibility click must not switch again");
  els.switcher.fire("pointerup", { pointerId: 3 });
  assert.equal(i.vector().contain, false);
  assert.equal(i.vector().keeperRush, true);
  els.through.fire("lostpointercapture", { pointerId: 4 });
  assert.equal(i.vector().keeperRush, false);
  assert.ok(i.vector().x > 0.9, "neither action may reset the movement thumb");
  assert.equal(actions.length, 1);
});

test("defensive X slides on contact once rather than on release", () => {
  const { els, actions } = fixture({
    input: { footballControls: () => true, defending: () => true },
  });
  els.lob.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  assert.deepEqual(actions.map(([name]) => name), ["slide"]);
  els.lob.fire("pointerup", { pointerId: 2 });
  els.lob.fire("click", { detail: 1 });
  assert.equal(actions.length, 1);
});

test("winning possession cancels defensive holds without firing an attacking action", () => {
  let defence = true;
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => defence },
  });
  els.switcher.fire("pointerdown", { pointerId: 2 });
  els.through.fire("pointerdown", { pointerId: 3 });
  defence = false;
  i.syncShotContext();
  assert.equal(i.vector().contain, false);
  assert.equal(i.vector().keeperRush, false);
  defence = true;
  assert.equal(i.vector().contain, false, "a later turnover cannot revive an old hold");
  assert.equal(i.vector().keeperRush, false);
  els.switcher.fire("pointerup", { pointerId: 2 });
  els.through.fire("pointerup", { pointerId: 3 });
  assert.equal(actions.length, 0);
  defence = false;
  els.pass.fire("pointerdown", { pointerId: 4 });
  assert.equal(actions.at(-1)[0], "pass", "a fresh A press uses current possession");
  els.switcher.fire("pointerdown", { pointerId: 5 });
  assert.equal(i.vector().contain, false, "contain pressed in possession must do nothing");
  defence = true;
  assert.equal(i.vector().contain, false, "a hold begun in attack cannot arm itself on a later turnover");
  els.switcher.fire("pointerup", { pointerId: 5 });
  assert.equal(actions.length, 1, "the separate contain control must never send a switch action in soccer");
});

test("soccer defensive keyboard holds coexist with touches and ignore repeats", () => {
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => true },
  });
  i.settings.keys.lob = "KeyL";
  i.settings.keys.through = "KeyI";
  els.switcher.fire("pointerdown", { pointerId: 2 });
  window.fire("keydown", { code: "KeyQ" });
  window.fire("keydown", { code: "KeyJ" });
  window.fire("keydown", { code: "KeyJ", repeat: true });
  window.fire("keydown", { code: "KeyI" });
  window.fire("keydown", { code: "KeyL" });
  window.fire("keydown", { code: "KeyL", repeat: true });
  assert.equal(i.vector().contain, true);
  assert.equal(i.vector().keeperRush, true);
  assert.deepEqual(actions.map(([name]) => name), ["pass", "slide"]);
  window.fire("keyup", { code: "KeyJ" });
  window.fire("keyup", { code: "KeyQ" });
  assert.equal(i.vector().contain, true, "keyboard release preserves the touch hold");
  els.switcher.fire("pointerup", { pointerId: 2 });
  assert.equal(i.vector().contain, false);
  window.fire("keyup", { code: "KeyI" });
  assert.equal(i.vector().keeperRush, false);
});

test("pausing or hiding cancels face-button holds and allows fresh presses", () => {
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => true },
  });
  els.switcher.fire("pointerdown", { pointerId: 2 });
  els.through.fire("pointerdown", { pointerId: 3 });
  document.hidden = true;
  document.fire("visibilitychange");
  assert.equal(i.vector().contain, false);
  assert.equal(i.vector().keeperRush, false);
  document.hidden = false;
  els.switcher.fire("pointerup", { pointerId: 2 });
  els.through.fire("pointerup", { pointerId: 3 });
  assert.equal(actions.length, 0);
  els.switcher.fire("pointerdown", { pointerId: 4 });
  assert.equal(i.vector().contain, true);
  i.clear();
  assert.equal(i.vector().contain, false);
});

test("leaving live defence for a restart invalidates old contain and Y holds", () => {
  let live = true;
  const { i, els, actions } = fixture({
    input: { footballControls: () => true, defending: () => live },
  });
  els.switcher.fire("pointerdown", { pointerId: 2 });
  els.through.fire("pointerdown", { pointerId: 3 });
  live = false;
  i.syncShotContext();
  live = true;
  assert.equal(i.vector().contain, false);
  assert.equal(i.vector().keeperRush, false);
  els.switcher.fire("pointerup", { pointerId: 2 });
  els.through.fire("pointerup", { pointerId: 3 });
  assert.equal(actions.length, 0);
});

test("hockey keeps its original pass and separate switch actions and ignores soccer-only buttons", () => {
  const { i, els, actions } = fixture({
    input: { footballControls: () => false, defending: () => true },
  });
  for (const [button, pointerId] of [["pass", 2], ["lob", 3], ["through", 4]]) {
    els[button].fire("pointerdown", { pointerId });
    els[button].fire("pointerup", { pointerId });
  }
  els.switcher.fire("pointerdown", { pointerId: 5 });
  els.switcher.fire("pointerup", { pointerId: 5 });
  assert.deepEqual(actions.map(([name]) => name), ["pass", "switch"]);
  assert.deepEqual(i.vector(), { x: 0, y: 0, sprint: false });
});

function hockeyFixture() {
  const state = { playable: true, actor: 5, context: "5:possession:1" };
  const f = fixture({ input: {
    hockeyControls: () => true,
    hockeyActor: () => state.actor,
    canChargeShot: () => state.playable,
    shotContext: () => state.context,
  } });
  return { ...f, state };
}

test("hockey face actions use the controlled skater's puck context", () => {
  const { els, actions, state } = hockeyFixture();
  els.pass.fire("pointerdown", { pointerId: 1 });
  els.pass.fire("pointerup", { pointerId: 1 });
  els.lob.fire("pointerdown", { pointerId: 2 });
  els.lob.fire("pointerup", { pointerId: 2 });
  state.playable = false;
  els.lob.fire("pointerdown", { pointerId: 3 });
  els.shoot.fire("pointerdown", { pointerId: 4 });
  assert.deepEqual(actions.map(([name]) => name), ["hockey-pass", "hockey-saucer", "hockey-poke", "hockey-hit"]);
  els.shoot.fire("pointerup", { pointerId: 4 });
  assert.equal(actions.length, 4, "releasing a hit cannot create a shot");
});

test("B sends a shot hold to authority and releases with a bounded power", () => {
  const { i, els, actions } = hockeyFixture();
  els.shoot.fire("pointerdown", { pointerId: 2 });
  assert.equal(i.vector().shotHeld, true);
  i.chargeStart -= 600;
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(i.vector().shotHeld, false);
  assert.equal(actions[0][0], "hockey-shot");
  assert.ok(actions[0][2] > 0.5 && actions[0][2] <= 1);
  assert.ok(actions[0][3].heldSeconds >= 0.6);
});

test("Y charges a dump independently while the left thumb keeps moving", () => {
  const { i, els, actions } = hockeyFixture();
  els.stick.fire("pointerdown", { pointerId: 1, pointerType: "touch", clientX: 95, clientY: 50 });
  els.through.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  i.hockeyHold.started -= 1100;
  assert.equal(i.vector().dumpHeld, true);
  assert.equal(i.vector().fightHeld, false);
  els.through.fire("pointerup", { pointerId: 3 });
  assert.equal(actions.length, 0, "a different finger cannot release the dump");
  assert.equal(i.hockeyProgress().kind, "dump");
  els.through.fire("pointerup", { pointerId: 2 });
  assert.equal(actions[0][0], "hockey-dump");
  assert.ok(actions[0][2] >= 0.75 && actions[0][2] <= 1);
  assert.ok(i.vector().x > 0.9);
});

test("Y's off-puck gesture remains held input instead of a client-timed fight", () => {
  const { i, els, actions, state } = hockeyFixture();
  state.playable = false;
  els.through.fire("pointerdown", { pointerId: 2 });
  i.hockeyHold.started -= 3200;
  assert.equal(i.vector().fightHeld, true);
  assert.equal(i.vector().dumpHeld, false);
  assert.equal(i.hockeyProgress().power, 1);
  assert.equal(actions.length, 0, "the simulation must measure the three-second hold");
  els.through.fire("pointerup", { pointerId: 2 });
  assert.equal(i.vector().fightHeld, false);
  assert.equal(actions.length, 0);
});

test("losing the puck cannot turn a held dump into a fight attempt", () => {
  const { i, els, actions, state } = hockeyFixture();
  els.through.fire("pointerdown", { pointerId: 2 });
  state.playable = false;
  i.syncShotContext();
  assert.equal(i.vector().dumpHeld, false);
  assert.equal(i.vector().fightHeld, false);
  state.playable = true;
  els.through.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 0);
});

test("winning the puck cannot turn a held fight gesture into a dump", () => {
  const { i, els, actions, state } = hockeyFixture();
  state.playable = false;
  els.through.fire("pointerdown", { pointerId: 2 });
  state.playable = true;
  i.syncShotContext();
  state.playable = false;
  assert.equal(i.vector().fightHeld, false);
  els.through.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 0);
});

test("switching skaters invalidates hockey holds even if the next skater can play the puck", () => {
  const { i, els, actions, state } = hockeyFixture();
  els.shoot.fire("pointerdown", { pointerId: 2 });
  els.through.fire("pointerdown", { pointerId: 3 });
  state.actor = 4;
  state.context = "4:possession:2";
  i.syncShotContext();
  els.shoot.fire("pointerup", { pointerId: 2 });
  els.through.fire("pointerup", { pointerId: 3 });
  assert.equal(actions.length, 0);
  assert.equal(i.vector().shotHeld, false);
  assert.equal(i.vector().dumpHeld, false);
});

test("pointer cancellation and blur never release hockey shots or dumps", () => {
  const { i, els, actions } = hockeyFixture();
  els.through.fire("pointerdown", { pointerId: 2 });
  els.through.fire("pointercancel", { pointerId: 2 });
  assert.equal(actions.length, 0);
  els.through.fire("pointerdown", { pointerId: 3 });
  els.shoot.fire("pointerdown", { pointerId: 4 });
  window.fire("blur");
  assert.equal(i.vector().dumpHeld, false);
  assert.equal(i.vector().shotHeld, false);
  assert.equal(actions.length, 0);
});

test("keyboard Y release cannot end a touch-owned dump", () => {
  const { i, els, actions } = hockeyFixture();
  els.through.fire("pointerdown", { pointerId: 2 });
  window.fire("keyup", { code: i.settings.keys.through });
  assert.equal(i.vector().dumpHeld, true);
  assert.equal(actions.length, 0);
  els.through.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 1);
});

test("shared ownership rejects a pointer reused across surfaces and keeps stick feedback accurate", () => {
  const { i, els, actions } = fixture();
  els.stick.fire("pointerdown", { pointerId: 1, clientX: 90, clientY: 50 });
  els.pass.fire("pointerdown", { pointerId: 1 });
  assert.equal(actions.length, 0, "an owned movement contact cannot also pass");
  for (const name of ["pressed", "held"]) assert.equal(els.stick.classList.contains(name), true);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    els.stick.fire(type, { pointerId: 2 });
  assert.equal(i.pointer, 1);
  assert.ok(i.vector().x > .9);
  assert.equal(els.stick.classList.contains("held"), true);
  els.shoot.fire("pointerdown", { pointerId: 2 });
  els.pass.fire("pointerdown", { pointerId: 2 });
  assert.equal(actions.length, 0, "one shot contact cannot pass simultaneously");
  i.clear();
  for (const control of [els.stick, els.shoot]) {
    assert.equal(control.captures.size, 0);
    for (const name of ["pressed", "held"]) assert.equal(control.classList.contains(name), false);
  }
  els.shoot.fire("pointerup", { pointerId: 2 });
  assert.equal(actions.length, 0, "clearing the shared owner cannot release a shot");
});

test("Soccer movement dead zone and sensitivity apply without changing physical sprint travel", () => {
  const { i, els } = fixture({ input: { footballControls: () => true, autoSprint: () => true } });
  i.settings.sensitivity = 1.6;
  i.settings.soccerTouch = { moveDeadZone: .3, sensitivity: 1 };
  els.stick.fire("pointerdown", { pointerId: 1, pointerType: "touch", clientX: 58, clientY: 50 });
  assert.equal(i.vector().x, 0);
  assert.equal(els.knob.style.transform, "translate(8px,0px)", "the knob still follows travel inside the neutral zone");
  els.stick.fire("pointermove", { pointerId: 1, pointerType: "touch", clientX: 67, clientY: 50 });
  assert.ok(Math.abs(i.vector().x - 2 / 7) < 1e-12);
  assert.equal(i.vector().sprint, false);
  i.settings.soccerTouch.sensitivity = 2;
  els.stick.fire("pointermove", { pointerId: 1, pointerType: "touch", clientX: 67, clientY: 50 });
  assert.equal(i.vector().x, 1);
  assert.equal(i.vector().sprint, false, "sensitivity does not invent full physical stick travel");
  els.stick.fire("pointermove", { pointerId: 1, pointerType: "touch", clientX: 50, clientY: 15 });
  assert.equal(i.vector().y, -1, "screen-relative up retains its sign");
  assert.equal(i.vector().sprint, true);
});

test("Hockey ignores Soccer touch dead zone and sensitivity preferences", () => {
  const { i, els } = hockeyFixture();
  i.settings.sensitivity = 1;
  i.settings.soccerTouch = { moveDeadZone: .4, sensitivity: 2 };
  els.stick.fire("pointerdown", { pointerId: 1, clientX: 67, clientY: 50 });
  assert.ok(Math.abs(i.vector().x - (.5 - .12) / .88) < 1e-12);
  assert.equal(els.knob.style.transform, "translate(17px,0px)");
});

for (const type of ["pagehide", "resize", "orientationchange"]) {
  test(`${type} cancels movement, sprint and shot without a late release action`, () => {
    const { i, els, actions } = fixture();
    els.stick.fire("pointerdown", { pointerId: 1, clientX: 95, clientY: 50 });
    els.sprint.fire("pointerdown", { pointerId: 2 });
    els.shoot.fire("pointerdown", { pointerId: 3 });
    window.fire(type);
    assert.deepEqual(i.vector(), { x: 0, y: 0, sprint: false });
    for (const name of ["stick", "sprint", "shoot"]) {
      assert.equal(els[name].captures.size, 0);
      assert.equal(els[name].classList.contains("held"), false);
      assert.equal(els[name].classList.contains("pressed"), false);
    }
    els.shoot.fire("pointerup", { pointerId: 3 });
    assert.equal(actions.length, 0);
    els.shoot.fire("pointerdown", { pointerId: 4 });
    els.shoot.fire("pointerup", { pointerId: 4 });
    assert.equal(actions.length, 1, "a deliberate new press works after layout changes");
  });
}

test("assistive button clicks remain usable without duplicate pointer clicks", () => {
  const { els, actions } = fixture();
  els.pass.fire("click", { detail: 0 });
  assert.equal(actions.length, 1);
  els.pass.fire("pointerdown", { pointerId: 2, pointerType: "touch" });
  els.pass.fire("pointerup", { pointerId: 2, pointerType: "touch" });
  els.pass.fire("click", { detail: 1 });
  els.pass.fire("click", { detail: 0, pointerType: "touch" });
  assert.equal(actions.length, 2);
  els.shoot.fire("click", { detail: 0 });
  assert.equal(actions.at(-1)[0], "shoot");
  assert.equal(actions.length, 3);
});
