import test from 'node:test';
import assert from 'node:assert/strict';
import { Controls } from '../public/input.js';
import { HoopsAudio } from '../public/audio.js';
import { normalizeTouchLayout, assignTouchAction } from '../public/touch-layout.js';
import { FixedClock } from '../public/vendor/math.js';
import { normalizeBindings, assignBinding } from '../public/desktop-bindings.js';

class Surface {
  constructor() {
    this.listeners = new Map();
    this.attributes = new Map();
    this.captured = new Set();
    this.style = {};
    this.classList = { add() {}, remove() {} };
  }
  addEventListener(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
  }
  removeEventListener(name, fn) { this.listeners.get(name)?.delete(fn); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 120 }; }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) { this.captured.delete(id); }
  emit(type, values = {}) {
    const event = { type, target: this, cancelable: true, detail: 1, pointerType: 'touch',
      button: 0, preventDefault() { this.defaultPrevented = true; }, ...values };
    for (const handler of this.listeners.get(type) || []) handler(event);
    return event;
  }
}

function setup({ context, onAction, pace, bindings, onShortcut } = {}) {
  const win = globalThis.window = new Surface();
  const doc = globalThis.document = new Surface();
  doc.hidden = false;
  const nodes = Object.fromEntries(['stick','knob','shoot','pass','sprint','steal','block','switcher','through','screen']
    .map((name) => [name, new Surface()]));
  const actions = [];
  const state = { active: true, pauses: 0 };
  const input = new Controls({ ...nodes, context, pace, bindings, onShortcut, onAction: (name, payload) => {
    actions.push({ name, payload }); onAction?.(name, payload);
  },
    onPause: () => state.pauses++, active: () => state.active });
  return { win, doc, ...nodes, input, actions, state };
}

// The app moves these existing semantic button nodes into the chosen face
// positions. Resolve the same node identities here; never recreate listeners.
function faceSurfaces(harness, layout) {
  return Object.fromEntries(Object.entries(normalizeTouchLayout(layout))
    .map(([letter, action]) => [letter, harness[action]]));
}

test('default X holds sprint while B charges and releases a shot on the actual Controls surfaces', () => {
  const h = setup(), face = faceSurfaces(h);
  assert.equal(face.Y, h.through);
  assert.equal(face.X, h.sprint); assert.equal(face.B, h.shoot);
  face.X.emit('pointerdown', { pointerId: 11 });
  face.B.emit('pointerdown', { pointerId: 12 });
  assert.equal(h.input.read().sprint, true); assert.equal(h.input.charging, true);
  h.win.emit('pointerup', { pointerId: 12 });
  assert.deepEqual(h.actions.map(a => a.name), ['shoot']);
  assert.equal(h.input.charging, false); assert.equal(h.input.read().sprint, true);
  h.win.emit('pointerup', { pointerId: 11 });
  assert.equal(h.input.read().sprint, false);
});

test('the shot meter follows the court pace and a paused pace change cannot release an old shot', t => {
  let wallTime = 0, pace = .8, simulationTime = 0;
  t.mock.method(globalThis.performance, 'now', () => wallTime);
  const h = setup({ pace: () => pace });
  const clock = new FixedClock(dt => { simulationTime += dt; });
  const advance = frames => { for (let i = 0; i < frames; i++) { wallTime += 1000 / 60; clock.advance(pace / 60); } };
  h.shoot.emit('pointerdown', { pointerId: 41 });
  advance(60);
  assert.ok(Math.abs(simulationTime - .8) <= 1 / 60 + 1e-9);
  assert.ok(Math.abs(h.input.charge - 2 / 3) < 1e-9, 'one real second advances the 1.2s meter by .8 simulation seconds');
  h.win.emit('pointerup', { pointerId: 41 });
  assert.ok(Math.abs(h.actions[0].payload.timing - 2 / 3) < 1e-9);

  h.shoot.emit('pointerdown', { pointerId: 42 });
  advance(10);
  h.state.active = false; h.input.clear(); clock.reset(); pace = .6;
  h.state.active = true;
  h.win.emit('pointerup', { pointerId: 42 });
  assert.equal(h.actions.length, 1, 'an old held press is cancelled when pace changes in a menu');
  h.shoot.emit('pointerdown', { pointerId: 43 });
  advance(78);
  h.win.emit('pointerup', { pointerId: 43 });
  assert.ok(Math.abs(h.actions[1].payload.timing - .65) < 1e-9, 'a fresh release in green uses the new pace');
});

test('close finishes accept a tap and use the short meter on touch and keyboard', t => {
  let wallTime = 0;
  t.mock.method(globalThis.performance, 'now', () => wallTime);
  for (const [type, chargeMs, source] of [['layup', 420, 'touch'], ['dunk', 320, 'keyboard']]) {
    const h = setup({ pace: () => .8, context: () => ({ offense: true, canShoot: true,
      token: 'at-rim', shotProfile: { type, chargeMs, ideal: .65, quickFinish: true } }) });
    const down = () => source === 'touch' ? h.shoot.emit('pointerdown', { pointerId: 81 }) :
      h.win.emit('keydown', { key: ' ', code: 'Space' });
    const up = () => source === 'touch' ? h.win.emit('pointerup', { pointerId: 81 }) :
      h.win.emit('keyup', { key: ' ', code: 'Space' });
    down(); wallTime += 65; up();
    assert.equal(h.actions.length, 1, 'a normal short tap releases one finish');
    assert.equal(h.actions[0].payload.shotType, type);
    assert.equal(h.actions[0].payload.quickFinish, true);
    assert.ok(h.actions[0].payload.timing < .2, 'the engine receives the actual early release for forgiving finish grading');
    down(); wallTime += chargeMs * .65 / .8;
    assert.ok(Math.abs(h.input.charge - .65) < 1e-9);
    up();
    assert.ok(Math.abs(h.actions[1].payload.timing - .65) < 1e-9);
    assert.ok(chargeMs * .65 / .8 < 350, 'optional green release is under 350 ms at default game pace');
    h.input.destroy();
  }
});

test('a held shot keeps its starting meter when the carrier moves across finish range', t => {
  let wallTime = 0;
  t.mock.method(globalThis.performance, 'now', () => wallTime);
  const context = { offense: true, canShoot: true, token: 'same-possession',
    shotProfile: { type: 'layup', chargeMs: 420, ideal: .65, quickFinish: true } };
  const h = setup({ pace: () => .8, context: () => context });
  h.shoot.emit('pointerdown', { pointerId: 82 });
  context.shotProfile.type = 'jumper'; context.shotProfile.chargeMs = 1200; context.shotProfile.quickFinish = false;
  h.input.syncContext(); wallTime = 341.25;
  assert.equal(h.input.shotProfile.type, 'layup', 'profile was copied at press, not retained as mutable context');
  assert.ok(Math.abs(h.input.charge - .65) < 1e-9);
  h.win.emit('pointerup', { pointerId: 82 });
  assert.equal(h.actions[0].payload.shotType, 'layup');
  assert.equal(h.actions[0].payload.quickFinish, true);
  assert.ok(Math.abs(h.actions[0].payload.holdMs - 273) < 1e-9);
  assert.equal(h.actions[0].payload.chargeMs, 420);
  assert.equal(h.input.shotProfile.type, 'jumper', 'released meter returns to the current opportunity');

  h.shoot.emit('pointerdown', { pointerId: 83 });
  context.shotProfile = { type: 'dunk', chargeMs: 320, ideal: .65, quickFinish: true };
  wallTime += 975;
  assert.ok(Math.abs(h.input.charge - .65) < 1e-9, 'a jumper hold does not suddenly become an overheld dunk');
  h.win.emit('pointerup', { pointerId: 83 });
  assert.equal(h.actions[1].payload.shotType, 'jumper');
  assert.equal(h.actions[1].payload.quickFinish, false);
  h.input.destroy();
});

test('a quick meter preserves the full held duration after its needle reaches the end', t => {
  let wallTime = 0;
  t.mock.method(globalThis.performance, 'now', () => wallTime);
  const h = setup({ pace: () => .8, context: () => ({ offense: true, canShoot: true,
    token: 'same-possession', shotProfile: { type: 'layup', chargeMs: 420, ideal: .65, quickFinish: true } }) });
  h.shoot.emit('pointerdown', { pointerId: 87 });
  wallTime = 1500;
  assert.equal(h.input.charge, 1);
  h.win.emit('pointerup', { pointerId: 87 });
  assert.equal(h.actions[0].payload.holdMs, 1200, 'release grading can distinguish a long hold from 420 ms');
  assert.equal(h.actions[0].payload.chargeMs, 420);
  h.input.destroy();
});

test('a short finish press cannot survive a possession change or a fall and recovery', t => {
  let wallTime = 0;
  t.mock.method(globalThis.performance, 'now', () => wallTime);
  let context = { offense: true, canShoot: true, token: 'rim/standing', possessionEpoch: 8,
    shotProfile: { type: 'layup', chargeMs: 420, ideal: .65, quickFinish: true } };
  const h = setup({ context: () => context });
  h.shoot.emit('pointerdown', { pointerId: 84 });
  wallTime = 80;
  context = { ...context, canShoot: false, token: 'rim/fallen' };
  h.input.syncContext();
  context = { ...context, canShoot: true, token: 'rim/standing' };
  h.input.syncContext();
  h.win.emit('pointerup', { pointerId: 84 });
  assert.deepEqual(h.actions, [], 'standing back up requires a fresh shot press');
  h.shoot.emit('pointerdown', { pointerId: 85 });
  context = { ...context, token: 'new-possession', possessionEpoch: 9 };
  h.win.emit('pointerup', { pointerId: 85 });
  assert.deepEqual(h.actions, [], 'finish timing does not weaken possession ownership');
  h.shoot.emit('pointerdown', { pointerId: 86 });
  wallTime += 80;
  h.win.emit('pointerup', { pointerId: 86 });
  assert.equal(h.actions.length, 1);
  assert.equal(h.actions[0].payload.possessionEpoch, 9);
  h.input.destroy();
});

test('swapped X shoot and B sprint retain their listeners and the held-steal possession safeguard', () => {
  let context = { offense: false, canShoot: false, token: 'defending', possessionEpoch: 1 };
  const h = setup({ context: () => context, onAction(name) {
    if (name === 'steal') context = { offense: true, canShoot: false, token: 'won', possessionEpoch: 2 };
  } });
  const face = faceSurfaces(h, assignTouchAction(undefined, 'X', 'shoot'));
  assert.equal(face.X, h.shoot); assert.equal(face.B, h.sprint);
  face.B.emit('pointerdown', { pointerId: 21 });
  face.X.emit('pointerdown', { pointerId: 22 });
  assert.deepEqual(h.actions.map(a => a.name), ['steal']);
  assert.equal(h.input.charging, false); assert.equal(h.input.read().sprint, true);
  context.canShoot = true; h.input.syncContext();
  h.win.emit('pointerup', { pointerId: 22 });
  assert.deepEqual(h.actions.map(a => a.name), ['steal'], 'the remapped held face must not become a shot');
  face.X.emit('pointerdown', { pointerId: 23 });
  assert.equal(h.input.charging, true);
  h.win.emit('pointerup', { pointerId: 23 });
  assert.deepEqual(h.actions.map(a => a.name), ['steal', 'shoot']);
  assert.equal(h.actions.at(-1).payload.possessionEpoch, 2);
  h.win.emit('pointerup', { pointerId: 21 });
  assert.equal(h.input.read().sprint, false);
});

test('changing layout in a menu cancels both old holds and requires fresh inputs at the new faces', () => {
  const h = setup(); let layout = normalizeTouchLayout(), face = faceSurfaces(h, layout);
  face.X.emit('pointerdown', { pointerId: 31 });
  face.B.emit('pointerdown', { pointerId: 32 });
  assert.equal(h.input.read().sprint, true); assert.equal(h.input.charging, true);

  h.state.active = false;
  h.input.clear();
  layout = assignTouchAction(layout, 'B', 'sprint');
  face = faceSurfaces(h, layout);
  assert.equal(face.B, h.sprint); assert.equal(face.X, h.shoot);
  h.state.active = true;
  h.win.emit('pointerup', { pointerId: 32 });
  h.win.emit('pointerup', { pointerId: 31 });
  h.shoot.emit('click', { detail: 1 });
  h.sprint.emit('click', { detail: 1 });
  assert.deepEqual(h.actions, [], 'old releases and compatibility clicks cannot shoot or swipe');
  assert.equal(h.input.charging, false); assert.equal(h.input.read().sprint, false);

  face.B.emit('pointerdown', { pointerId: 33 });
  face.X.emit('pointerdown', { pointerId: 34 });
  assert.equal(h.input.read().sprint, true); assert.equal(h.input.charging, true);
  h.win.emit('pointerup', { pointerId: 34 });
  assert.deepEqual(h.actions.map(a => a.name), ['shoot']);
  assert.equal(h.input.read().sprint, true);
  h.win.emit('pointerup', { pointerId: 33 });
  assert.equal(h.input.read().sprint, false);
});

test('shooting thumb releases without stopping movement held by the other thumb', () => {
  const { win, stick, shoot, input, actions } = setup();
  stick.emit('pointerdown', { pointerId: 11, clientX: 110, clientY: 60 });
  shoot.emit('pointerdown', { pointerId: 12 });
  assert.equal(input.charging, true);
  win.emit('pointerup', { pointerId: 12 });
  assert.equal(actions.filter((event) => event.name === 'shoot').length, 1);
  assert.equal(input.charging, false);
  assert.equal(input.read().x, 1);
  win.emit('pointerup', { pointerId: 11 });
  assert.equal(input.read().x, 0);
});

test('releasing movement or a third-finger pass does not release the held shot', () => {
  const { win, stick, shoot, pass, input, actions } = setup();
  stick.emit('pointerdown', { pointerId: 1, clientX: 60, clientY: 100 });
  shoot.emit('pointerdown', { pointerId: 2 });
  pass.emit('pointerdown', { pointerId: 3 });
  win.emit('pointerup', { pointerId: 3 });
  win.emit('pointerup', { pointerId: 1 });
  assert.equal(input.charging, true);
  assert.deepEqual(actions.map((event) => event.name), ['pass']);
  win.emit('pointerup', { pointerId: 2 });
  assert.deepEqual(actions.map((event) => event.name), ['pass', 'shoot']);
});

test('pointer cancellation, blur and hidden tabs cancel shots without firing', () => {
  const { win, doc, shoot, input, actions } = setup();
  shoot.emit('pointerdown', { pointerId: 2 });
  win.emit('pointercancel', { pointerId: 2 });
  win.emit('keydown', { key: ' ', code: 'Space' });
  win.emit('blur');
  win.emit('keyup', { key: ' ', code: 'Space' });
  shoot.emit('pointerdown', { pointerId: 3 });
  doc.hidden = true;
  doc.emit('visibilitychange');
  win.emit('pointerup', { pointerId: 3 });
  assert.equal(input.charging, false);
  assert.deepEqual(actions, []);
});

test('screen coordinates use positive down and diagonal movement is normalized', () => {
  const { win, input, stick } = setup();
  win.emit('keydown', { key: 'ArrowDown' });
  assert.equal(input.read().y, 1);
  win.emit('keydown', { key: 'd' });
  assert.ok(Math.abs(Math.hypot(input.read().x, input.read().y) - 1) < 1e-9);
  input.clear();
  stick.emit('pointerdown', { pointerId: 1, clientX: 60, clientY: 115 });
  assert.equal(input.read().y, 1);
});

test('opening a menu clears movement, sprint and charging without releasing a shot', () => {
  const { win, sprint, shoot, input, actions, state } = setup();
  win.emit('keydown', { key: 'w' });
  sprint.emit('pointerdown', { pointerId: 2 });
  shoot.emit('pointerdown', { pointerId: 3 });
  state.active = false;
  assert.deepEqual(input.read(), { x: 0, y: 0, sprint: false, contain: false });
  state.active = true;
  win.emit('pointerup', { pointerId: 3 });
  assert.equal(input.charging, false);
  assert.equal(input.read().sprint, false);
  assert.deepEqual(actions, []);
});

test('cancelShot preserves joystick and sprint while preventing a later release from firing', () => {
  const { win, stick, sprint, shoot, input, actions } = setup();
  stick.emit('pointerdown', { pointerId: 1, clientX: 115, clientY: 60 });
  sprint.emit('pointerdown', { pointerId: 2 });
  shoot.emit('pointerdown', { pointerId: 3 });
  assert.equal(input.charging, true);
  input.cancelShot();
  assert.equal(input.charging, false);
  assert.equal(input.read().x, 1);
  assert.equal(input.read().sprint, true);
  win.emit('pointerup', { pointerId: 3 });
  assert.equal(input.read().x, 1);
  assert.equal(input.read().sprint, true);
  assert.deepEqual(actions, []);
});

test('game buttons ignore compatibility clicks but retain assistive clicks', () => {
  const { pass, shoot, win, actions } = setup();
  pass.emit('pointerdown', { pointerId: 1 });
  pass.emit('click', { detail: 1 });
  pass.emit('click', { detail: 0 });
  shoot.emit('pointerdown', { pointerId: 2 });
  win.emit('pointerup', { pointerId: 2 });
  shoot.emit('click', { detail: 1 });
  shoot.emit('click', { detail: 0 });
  assert.deepEqual(actions.map((event) => event.name), ['pass','pass','shoot','shoot']);
  assert.equal(actions.at(-1).payload.timing, 0.65);
});

test('keyboard mappings act once and holding sprint is independent of movement', () => {
  const { win, input, actions, state } = setup();
  for (const key of ['j','e','q','Tab','l','t','1','4']) win.emit('keydown', { key });
  win.emit('keydown', { key: 'j', repeat: true });
  assert.deepEqual(actions.map((event) => event.name), ['pass','steal','switch','switch','through','timeout','play','play']);
  assert.deepEqual(actions.slice(-2).map((event) => event.payload.index), [0, 3]);
  win.emit('keydown', { key: 'Shift' });
  win.emit('keydown', { key: 'a' });
  assert.equal(input.read().sprint, true);
  win.emit('keyup', { key: 'a' });
  assert.equal(input.read().sprint, true);
  win.emit('keydown', { key: 'Escape' });
  assert.equal(state.pauses, 1);
  assert.equal(input.read().sprint, false);
});

test('the same pass key and touch surface switch on defense, with block kept separate', () => {
  let context = { offense: true, canShoot: true, token: 'offense', possessionEpoch: 2 };
  const { win, pass, block, through, actions } = setup({ context: () => context });
  through.emit('pointerdown', { pointerId: 9 });
  win.emit('keydown', { key: 'j' });
  win.emit('keyup', { key: 'j' });
  context = { offense: false, canShoot: false, token: 'defense', possessionEpoch: 3 };
  win.emit('keydown', { key: 'j' });
  win.emit('keyup', { key: 'j' });
  pass.emit('pointerdown', { pointerId: 1 });
  block.emit('pointerdown', { pointerId: 2 });
  through.emit('pointerdown', { pointerId: 10 });
  win.emit('keydown', { key: 'r' });
  assert.deepEqual(actions.map(a => a.name), ['through', 'pass', 'switch', 'switch', 'block', 'block', 'block']);
  assert.equal(actions[1].payload.possessionEpoch, 2);
  assert.equal(actions[2].payload.possessionEpoch, 3);
});

test('L and a migrated through-pass surface follow possession without release or repeat actions', () => {
  let context = { offense: true, canShoot: true, token: 'offense', possessionEpoch: 6 };
  const h = setup({ context: () => context });
  const face = faceSurfaces(h, { Y: 'pass', X: 'screen', B: 'sprint', A: 'shoot' });
  assert.equal(face.X, h.through, 'the saved screen position now owns through-pass');
  face.X.emit('pointerdown', { pointerId: 41 });
  face.X.emit('click', { detail: 1 });
  h.win.emit('keydown', { key: 'l' });
  h.win.emit('keydown', { key: 'l', repeat: true });
  assert.deepEqual(h.actions.map(a => a.name), ['through', 'through']);

  context = { offense: false, canShoot: false, token: 'defense', possessionEpoch: 7 };
  h.input.syncContext();
  h.win.emit('keyup', { key: 'l' });
  face.X.emit('pointerup', { pointerId: 41 });
  assert.equal(h.actions.length, 2, 'an earlier through press is not reinterpreted on release');
  h.win.emit('keydown', { key: 'l' });
  h.win.emit('keydown', { key: 'r' });
  face.X.emit('click', { detail: 0 });
  assert.deepEqual(h.actions.map(a => a.name), ['through', 'through', 'block', 'block', 'block']);
  assert.deepEqual(h.actions.map(a => a.payload.possessionEpoch), [6, 6, 7, 7, 7]);

  h.state.active = false; h.input.clear();
  face.X.emit('pointerdown', { pointerId: 42 });
  h.win.emit('keydown', { key: 'l' });
  h.state.active = true;
  face.X.emit('pointerup', { pointerId: 42 });
  h.win.emit('keyup', { key: 'l' });
  assert.equal(h.actions.length, 5, 'menu presses never queue an action for return to play');
});

test('a touch steal acts on press and its held thumb cannot shoot after winning the ball', () => {
  let context = { offense: false, canShoot: false, token: 'defense', possessionEpoch: 1 };
  const { win, stick, sprint, shoot, input, actions } = setup({ context: () => context,
    onAction(name) {
      if (name === 'steal') context = { offense: true, canShoot: false, token: 'won', possessionEpoch: 2 };
    }
  });
  stick.emit('pointerdown', { pointerId: 1, clientX: 115, clientY: 60 });
  sprint.emit('pointerdown', { pointerId: 2 });
  shoot.emit('pointerdown', { pointerId: 3 });
  assert.deepEqual(actions.map(a => a.name), ['steal']);
  assert.equal(input.charging, false);
  context.canShoot = true; // The settling period expires while the thumb remains down.
  input.syncContext();
  assert.equal(input.charging, false);
  win.emit('pointerup', { pointerId: 3 });
  assert.deepEqual(actions.map(a => a.name), ['steal']);
  assert.equal(input.read().x, 1);
  assert.equal(input.read().sprint, true);
  shoot.emit('pointerdown', { pointerId: 4 });
  assert.equal(input.charging, true);
  win.emit('pointerup', { pointerId: 4 });
  assert.deepEqual(actions.map(a => a.name), ['steal', 'shoot']);
});

test('held Space and keyboard repeat cannot turn a steal into a shot', () => {
  let context = { offense: false, canShoot: false, token: 'defense', possessionEpoch: 1 };
  const { win, input, actions } = setup({ context: () => context });
  win.emit('keydown', { key: ' ', code: 'Space' });
  assert.deepEqual(actions.map(a => a.name), ['steal']);
  context = { offense: true, canShoot: true, token: 'won', possessionEpoch: 2 };
  input.syncContext();
  win.emit('keydown', { key: ' ', code: 'Space', repeat: true });
  win.emit('keydown', { key: ' ', code: 'Space', repeat: false });
  win.emit('keyup', { key: ' ', code: 'Space' });
  assert.deepEqual(actions.map(a => a.name), ['steal']);
  win.emit('keydown', { key: ' ', code: 'Space' });
  win.emit('keyup', { key: ' ', code: 'Space' });
  assert.deepEqual(actions.map(a => a.name), ['steal', 'shoot']);
});

test('a press during the shooting guard is discarded, never queued for its expiry', () => {
  const context = { offense: true, canShoot: false, token: 'won', possessionEpoch: 4 };
  const { win, shoot, input, actions } = setup({ context: () => context });
  shoot.emit('pointerdown', { pointerId: 1 });
  assert.equal(input.charging, false);
  context.canShoot = true;
  input.syncContext();
  win.emit('pointerup', { pointerId: 1 });
  assert.deepEqual(actions, []);
  shoot.emit('pointerdown', { pointerId: 2 });
  win.emit('pointerup', { pointerId: 2 });
  assert.deepEqual(actions.map(a => a.name), ['shoot']);
});

test('losing and regaining possession invalidates an old shot even with the same player', () => {
  let context = { offense: true, canShoot: true, token: '1/player0', possessionEpoch: 1 };
  const { win, shoot, input, actions } = setup({ context: () => context });
  shoot.emit('pointerdown', { pointerId: 1 });
  assert.equal(input.charging, true);
  // Both turnovers can happen before the next input read; the epoch preserves them.
  context = { offense: true, canShoot: true, token: '3/player0', possessionEpoch: 3 };
  win.emit('pointerup', { pointerId: 1 });
  assert.equal(input.charging, false);
  assert.deepEqual(actions, []);
});

test('changing controlled players cancels the held shot without clearing movement', () => {
  let context = { offense: true, canShoot: true, token: 'player0' };
  const { win, input, actions } = setup({ context: () => context });
  win.emit('keydown', { key: 'w' });
  win.emit('keydown', { key: 'Shift' });
  win.emit('keydown', { key: ' ', code: 'Space' });
  context = { offense: true, canShoot: true, token: 'player1' };
  input.syncContext();
  win.emit('keyup', { key: ' ', code: 'Space' });
  assert.deepEqual(actions, []);
  assert.equal(input.read().y, -1);
  assert.equal(input.read().sprint, true);
});

test('assistive clicks follow possession and respect the shot guard', () => {
  let context = { offense: false, canShoot: false, token: 'defense' };
  const { pass, shoot, actions } = setup({ context: () => context });
  pass.emit('click', { detail: 0 });
  shoot.emit('click', { detail: 0 });
  context = { offense: true, canShoot: false, token: 'won' };
  shoot.emit('click', { detail: 0 });
  context.canShoot = true;
  shoot.emit('click', { detail: 0 });
  assert.deepEqual(actions.map(a => a.name), ['switch', 'steal', 'shoot']);
});

test('audio defaults muted and visibility restoration alone cannot create an AudioContext', () => {
  const { doc } = setup();
  let contexts = 0;
  const previousAudio = globalThis.AudioContext;
  globalThis.AudioContext = class { constructor() { contexts++; } };
  try {
    const audio = new HoopsAudio();
    assert.equal(audio.enabled, false);
    audio.update(1, { phase: 'live', ball: { owner: 1 } });
    audio.event('net');
    audio.setEnabled(true);
    doc.hidden = true;
    doc.emit('visibilitychange');
    doc.hidden = false;
    doc.emit('visibilitychange');
    assert.equal(contexts, 0);
  } finally { globalThis.AudioContext = previousAudio; }
});

test('dribble audio accepts player id zero and stays silent for a loose ball', () => {
  const { doc } = setup();
  const audio = new HoopsAudio();
  const events = [];
  audio.enabled = true;
  audio.ctx = { state: 'running' };
  audio.event = (name) => events.push(name);
  audio._noise = () => {};
  audio.update(0.016, { phase: 'live', ball: { owner: 0 } });
  assert.ok(events.includes('dribble'));
  events.length = 0;
  audio._dribbleTimer = 0;
  audio.update(0.016, { phase: 'live', ball: { owner: null }, carrier() { return null; } });
  assert.ok(!events.includes('dribble'));
  doc.hidden = true;
  audio.update(0.016, { phase: 'live', ball: { owner: 0 } });
  assert.ok(!events.includes('dribble'));
});

test('desktop E/R actions stay close to movement and follow offense and defense', () => {
  const context = { offense: true, canShoot: true, token: 'offense' };
  const h = setup({ bindings: normalizeBindings(), context: () => context });
  const press = code => { h.win.emit('keydown', { code }); h.win.emit('keyup', { code }); };
  press('KeyE'); press('KeyR'); press('KeyF'); press('KeyX');
  assert.deepEqual(h.actions.map(action => action.name), ['pass', 'through', 'block', 'steal']);
  context.offense = false; context.canShoot = false; context.token = 'defense';
  press('KeyE'); press('KeyR'); press('Space');
  assert.deepEqual(h.actions.slice(-3).map(action => action.name), ['switch', 'block', 'steal']);
  const tab = h.win.emit('keydown', { code: 'Tab', key: 'Tab' });
  assert.equal(tab.defaultPrevented, undefined, 'Tab remains available for normal focus navigation');
  h.input.destroy();
});

test('remapped physical keys move and sprint on a different keyboard layout without diagonal speed gain', () => {
  let bindings = normalizeBindings();
  bindings = assignBinding(bindings, 'up', 'KeyI');
  bindings = assignBinding(bindings, 'right', 'KeyO');
  bindings = assignBinding(bindings, 'sprint', 'ShiftRight');
  const h = setup({ bindings });
  h.win.emit('keydown', { code: 'KeyW', key: 'w' });
  assert.equal(h.input.read().y, 0, 'the replaced movement key no longer moves');
  h.win.emit('keydown', { code: 'KeyI', key: 'ı' });
  h.win.emit('keydown', { code: 'KeyO', key: 'o' });
  h.win.emit('keydown', { code: 'ShiftRight', key: 'Shift' });
  const movement = h.input.read();
  assert.ok(movement.x > 0 && movement.y < 0);
  assert.ok(Math.abs(Math.hypot(movement.x, movement.y) - 1) < 1e-9);
  assert.equal(movement.sprint, true);
  h.win.emit('keyup', { code: 'KeyI', key: 'I' });
  assert.equal(h.input.read().y, 0, 'shifted characters cannot leave movement stuck');
  h.input.destroy();
});

test('custom shot keys release once and other aliases cannot release their owner', () => {
  const bindings = normalizeBindings({ ...normalizeBindings(), shoot: ['KeyZ', 'KeyU'] });
  const h = setup({ bindings });
  h.win.emit('keydown', { code: 'KeyZ', key: 'z' });
  h.win.emit('keydown', { code: 'KeyU', key: 'u' });
  h.win.emit('keyup', { code: 'KeyU', key: 'u' });
  assert.equal(h.input.charging, true);
  assert.equal(h.actions.length, 0);
  h.win.emit('keydown', { code: 'KeyZ', repeat: true });
  h.win.emit('keyup', { code: 'KeyZ', key: 'Z' });
  assert.deepEqual(h.actions.map(action => action.name), ['shoot']);
  h.win.emit('keyup', { code: 'KeyZ', key: 'Z' });
  assert.equal(h.actions.length, 1);
  h.input.destroy();
});

test('a live binding change discards held movement and shots before an old key release', () => {
  let bindings = normalizeBindings();
  const h = setup({ bindings: () => bindings });
  h.win.emit('keydown', { code: 'KeyW' });
  h.win.emit('keydown', { code: 'Space' });
  assert.equal(h.input.charging, true);
  bindings = assignBinding(bindings, 'shoot', 'KeyZ');
  h.win.emit('keyup', { code: 'Space' });
  assert.equal(h.actions.length, 0);
  assert.equal(h.input.read().y, 0);
  h.win.emit('keydown', { code: 'KeyZ' });
  h.win.emit('keyup', { code: 'KeyZ' });
  assert.deepEqual(h.actions.map(action => action.name), ['shoot']);
  h.input.destroy();
});

test('browser modifier shortcuts do not pass, shoot, call plays or leave movement held', () => {
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    const h = setup({ bindings: normalizeBindings() });
    h.win.emit('keydown', { code: 'KeyW' });
    h.win.emit('keydown', { code: 'Space' });
    const shortcut = h.win.emit('keydown', { code: 'KeyR', [modifier]: true });
    h.win.emit('keyup', { code: 'Space', [modifier]: true });
    assert.equal(shortcut.defaultPrevented, undefined);
    assert.deepEqual(h.actions, []);
    assert.equal(h.input.read().y, 0);
    assert.equal(h.input.charging, false);
    h.input.destroy();
  }
});

test('native buttons, editable fields and dialogs retain keyboard activation and cancel prior holds', () => {
  const h = setup({ bindings: normalizeBindings() });
  for (const selector of ['button', 'input', 'dialog']) {
    h.win.emit('keydown', { code: 'KeyW' });
    h.win.emit('keydown', { code: 'Space' });
    const target = { closest: query => query.includes(selector) ? {} : null };
    h.doc.emit('focusin', { target });
    const space = h.win.emit('keydown', { target, code: 'Space', key: ' ' });
    h.win.emit('keyup', { target, code: 'Space', key: ' ' });
    assert.equal(space.defaultPrevented, undefined);
    if (selector !== 'button') {
      const escape = h.win.emit('keydown', { target, code: 'Escape', key: 'Escape' });
      assert.equal(escape.defaultPrevented, undefined);
    }
    assert.equal(h.input.charging, false);
    assert.equal(h.input.read().y, 0);
  }
  assert.deepEqual(h.actions, []);
  assert.equal(h.state.pauses, 0);
  h.input.destroy();
});

test('Escape pauses from a focused court button or link while native keys and dialog dismissal stay native', () => {
  const h = setup({ bindings: normalizeBindings() });
  for (const selector of ['button', 'a[href]']) {
    const target = { closest: query => query.includes(selector) ? {} : null };
    const handled = h.win.emit('keydown', { target, code: 'Escape', defaultPrevented: true });
    assert.equal(h.state.pauses, selector === 'button' ? 0 : 1, 'already handled events do not pause again');
    assert.equal(handled.defaultPrevented, true);
    const nativePause = h.win.emit('keydown', { target, code: 'KeyP' });
    assert.equal(nativePause.defaultPrevented, undefined, 'P retains its normal focused-control behavior');
    const escape = h.win.emit('keydown', { target, code: 'Escape', key: 'Escape' });
    assert.equal(escape.defaultPrevented, true);
    h.win.emit('keydown', { target, code: 'Escape', repeat: true });
    h.win.emit('keyup', { target, code: 'Escape' });
  }
  assert.equal(h.state.pauses, 2);
  const dialogButton = { closest: query => /button|dialog/.test(query) ? {} : null };
  const dialogEscape = h.win.emit('keydown', { target: dialogButton, code: 'Escape' });
  assert.equal(dialogEscape.defaultPrevented, undefined);
  assert.equal(h.state.pauses, 2, 'the native dialog alone handles Escape, avoiding a second close');
  h.input.destroy();
});

test('camera, fullscreen and help shortcuts fire once, work when remapped and stop while inactive', () => {
  const shortcuts = [];
  const bindings = assignBinding(normalizeBindings(), 'camera', 'KeyB');
  const h = setup({ bindings, onShortcut: action => shortcuts.push(action) });
  h.win.emit('keydown', { code: 'KeyB' });
  h.win.emit('keydown', { code: 'KeyB', repeat: true });
  h.win.emit('keydown', { code: 'KeyG' });
  h.win.emit('keydown', { code: 'KeyH' });
  assert.deepEqual(shortcuts, ['camera', 'fullscreen', 'help']);
  h.state.active = false; h.input.clear();
  h.win.emit('keydown', { code: 'KeyB' });
  assert.equal(shortcuts.length, 3);
  h.win.emit('keydown', { code: 'Escape' });
  assert.equal(h.state.pauses, 1, 'Escape can resume when the canvas still has focus');
  h.input.destroy();
});

test('mouse holds share timing and possession ownership without cancelling keyboard movement', () => {
  let context = { offense: true, canShoot: true, token: 'offense' };
  const h = setup({ bindings: normalizeBindings(), context: () => context });
  h.win.emit('keydown', { code: 'KeyW' });
  assert.equal(h.input.beginShot('court:7'), true);
  assert.equal(h.input.beginShot('court:8'), false);
  assert.equal(h.input.endShot('court:8'), false);
  assert.equal(h.input.charging, true);
  h.input.endShot('court:7');
  assert.deepEqual(h.actions.map(action => action.name), ['shoot']);
  assert.equal(h.input.read().y, -1);
  h.input.beginShot('court:9');
  context = { offense: false, canShoot: false, token: 'lost-ball' };
  h.input.syncContext();
  h.input.endShot('court:9');
  assert.equal(h.actions.length, 1, 'mouse release does not fire after losing possession');
  h.input.beginShot('court:10');
  assert.equal(h.actions.at(-1).name, 'steal', 'defensive mouse action occurs at press');
  context = { offense: true, canShoot: true, token: 'won-ball' };
  h.input.endShot('court:10');
  assert.equal(h.actions.length, 2, 'winning the ball does not convert an old mouse hold into a shot');
  h.input.beginShot('court:11');
  h.win.emit('blur');
  h.input.endShot('court:11');
  assert.equal(h.actions.length, 2);
  assert.equal(h.input.read().y, 0);
  h.input.destroy();
});
