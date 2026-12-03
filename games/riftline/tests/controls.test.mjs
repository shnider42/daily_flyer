import test from 'node:test';
import assert from 'node:assert/strict';
import { GameInput, DEFAULT_BINDINGS, loadSettings, normalizeBindings, rebind, touchLayout } from '../public/controls.mjs';
import { TOUCH_DEFAULTS, TOUCH_LIMITS } from '../public/dfe-controls/layout.mjs';

// Exercise the production adapter and its shared TouchController through the same
// pointer listeners the browser dispatches. This does not claim physical Safari QA.
class FakeElement {
  constructor(left, top, width = 112, height = width) {
    this.bounds = { left, top, width, height };
    this.listeners = new Map(); this.captures = new Set(); this.classes = new Set();
    this.classList = { add: name => this.classes.add(name), remove: name => this.classes.delete(name) };
    this.knob = { style: {} };
  }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  getBoundingClientRect() { return this.bounds; }
  querySelector(selector) { assert.equal(selector, '.dfe-touch-knob'); return this.knob; }
  setPointerCapture(id) { this.captures.add(id); }
  releasePointerCapture(id) { this.captures.delete(id); }
  dispatch(type, id, x = this.bounds.left + this.bounds.width / 2, y = this.bounds.top + this.bounds.height / 2) {
    const event = { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, preventDefault() {}, stopPropagation() {} };
    for (const fn of this.listeners.get(type) || []) fn(event);
  }
}

function harness() {
  const controls = {
    move: new FakeElement(22, 500, 104), look: new FakeElement(270, 500),
    q: new FakeElement(220, 430, 44), e: new FakeElement(272, 430, 44), f: new FakeElement(324, 430, 44),
    r: new FakeElement(210, 540, 52), dash: new FakeElement(48, 438, 52)
  };
  let enabled = true;
  const actions = [], input = new GameInput({ enabled: () => enabled, onAction: action => actions.push(action) });
  input.bindTouch(controls, () => TOUCH_DEFAULTS);
  return { input, controls, actions, setEnabled: value => { enabled = value; } };
}
function startMove(h, id = 1) { h.controls.move.dispatch('pointerdown', id, 113, 552); }
function startAim(h, id = 2) { h.controls.look.dispatch('pointerdown', id, 326, 556); h.controls.look.dispatch('pointermove', id, 370, 532); }
function neutral(input) {
  const value = input.read(); assert.equal(value.mx, 0); assert.equal(value.my, 0); assert.equal(value.attack, false);
  assert.deepEqual(value.cast, []); assert.equal(value.dash, false); assert.equal(value.recall, false); assert.equal(value.buy, -1);
}

test('movement and deliberate outer-zone aim firing retain independent captured pointers', () => {
  const h = harness(); startMove(h); startAim(h);
  const value = h.input.read(); assert.ok(value.mx > .95); assert.ok(Math.abs(value.my) < .01); assert.equal(value.attack, true);
  assert.ok(value.ax > .8); assert.ok(value.ay < -.4);
  assert.equal(h.input.touch.snapshot.movePointer, 1); assert.equal(h.input.touch.snapshot.lookPointer, 2);
  assert.ok(h.controls.move.captures.has(1)); assert.ok(h.controls.look.captures.has(2));
});

test('third pointer cannot steal, move, cancel, or release either occupied thumb', () => {
  const h = harness(); startMove(h); startAim(h); const before = h.input.read();
  for (const control of [h.controls.move, h.controls.look]) {
    control.dispatch('pointerdown', 3, 0, 0); control.dispatch('pointermove', 3, 0, 0);
    control.dispatch('pointercancel', 3); control.dispatch('pointerup', 3); control.dispatch('lostpointercapture', 3);
  }
  const after = h.input.read(); assert.equal(after.mx, before.mx); assert.equal(after.my, before.my);
  assert.equal(after.ax, before.ax); assert.equal(after.ay, before.ay); assert.equal(after.attack, true);
  assert.equal(h.input.touch.snapshot.movePointer, 1); assert.equal(h.input.touch.snapshot.lookPointer, 2);
});

test('releasing movement preserves aim and fire; cancelling aim then stops firing', () => {
  const h = harness(); startMove(h); startAim(h); h.controls.move.dispatch('pointerup', 1);
  const aiming = h.input.read(); assert.equal(aiming.mx, 0); assert.equal(aiming.attack, true); assert.equal(h.input.touch.snapshot.lookPointer, 2);
  h.controls.look.dispatch('pointercancel', 2); neutral(h.input);
  assert.equal(h.input.touch.snapshot.lookPointer, null); assert.equal(h.controls.look.captures.size, 0);
});

test('small aim movement only aims; farther push fires; lost capture stops the owned gesture', () => {
  const h = harness(); h.controls.look.dispatch('pointerdown', 2, 326, 556);
  h.controls.look.dispatch('pointermove', 2, 342, 556);
  const aimOnly = h.input.read(); assert.ok(aimOnly.ax > .99); assert.equal(aimOnly.attack, false);
  h.controls.look.dispatch('pointermove', 2, 369, 556); assert.equal(h.input.read().attack, true);
  h.controls.look.dispatch('lostpointercapture', 2); neutral(h.input);
});

test('an independent ability pointer casts once without interrupting movement or aiming', () => {
  const h = harness(); startMove(h); startAim(h);
  h.controls.q.dispatch('pointerdown', 3); h.controls.q.dispatch('pointerdown', 4);
  const first = h.input.read(); assert.deepEqual(first.cast, [0]); assert.ok(first.mx > .9); assert.equal(first.attack, true);
  assert.deepEqual(h.input.read().cast, []);
  h.controls.q.dispatch('pointerup', 4); assert.equal(h.input.touch.snapshot.actions.length, 1);
  h.controls.q.dispatch('pointercancel', 3); assert.deepEqual(h.input.read().cast, []);
  h.controls.q.dispatch('pointerdown', 5); assert.deepEqual(h.input.read().cast, [0]);
});

test('menu/lifecycle reset cancels all captures, held keyboard input, queued actions, and visuals', () => {
  const h = harness(); startMove(h); startAim(h); h.controls.e.dispatch('pointerdown', 3);
  h.input.press('KeyW'); h.input.press('KeyR'); h.input.buy(1);
  h.input.reset(); neutral(h.input);
  assert.deepEqual(h.input.touch.snapshot, { movePointer: null, lookPointer: null, firing: false, actions: [] });
  for (const control of Object.values(h.controls)) { assert.equal(control.captures.size, 0); assert.equal(control.classes.has('pressed'), false); }
  assert.equal(h.controls.move.knob.style.transform, 'translate(0%,0%)');
  assert.equal(h.controls.look.knob.style.transform, 'translate(0%,0%)');
  // Old contacts may finish after the menu closes; they do not revive input.
  h.controls.look.dispatch('pointermove', 2, 395, 556); h.controls.move.dispatch('pointerup', 1); neutral(h.input);
  startMove(h, 6); assert.ok(h.input.read().mx > .9);
});

test('disabled controls reject new gestures and cancel existing gestures on their next move', () => {
  const h = harness(); h.setEnabled(false); startMove(h); startAim(h); h.controls.q.dispatch('pointerdown', 3); neutral(h.input);
  h.setEnabled(true); startMove(h); startAim(h); h.setEnabled(false);
  h.controls.move.dispatch('pointermove', 1, 114, 552); neutral(h.input);
  assert.equal(h.input.touch.snapshot.movePointer, null); assert.equal(h.input.touch.snapshot.lookPointer, null);
});

test('keyboard directions and attacks remain held; casts/dash/recall/buy are consumed once', () => {
  const input = new GameInput();
  for (const key of ['KeyW', 'KeyD', 'Mouse0', 'KeyQ', 'KeyQ', 'ShiftLeft', 'KeyB']) input.press(key);
  input.buy(2); const first = input.read();
  assert.ok(Math.abs(Math.hypot(first.mx, first.my) - 1) < 1e-10); assert.ok(first.my < 0); assert.equal(first.attack, true);
  assert.deepEqual(first.cast, [0]); assert.equal(first.dash, true); assert.equal(first.recall, true); assert.equal(first.buy, 2);
  const next = input.read(); assert.equal(next.mx, first.mx); assert.equal(next.attack, true); assert.deepEqual(next.cast, []);
  assert.equal(next.dash, false); assert.equal(next.recall, false); assert.equal(next.buy, -1);
  input.release('KeyQ'); input.press('KeyQ'); assert.deepEqual(input.read().cast, [0]);
  input.reset(); neutral(input);
});

test('mixing keyboard and touch cannot exceed unit movement speed', () => {
  const h = harness(); startMove(h); h.input.press('KeyD'); h.input.press('KeyW');
  const input = h.input.read(); assert.ok(Math.abs(Math.hypot(input.mx, input.my) - 1) < 1e-10);
});

test('rebinding swaps occupied actions and survives settings normalization', () => {
  const swapped = rebind(DEFAULT_BINDINGS, 'q', 'KeyE'); assert.equal(swapped.q, 'KeyE'); assert.equal(swapped.e, 'KeyQ');
  assert.deepEqual(normalizeBindings(swapped), swapped);
  const changed = rebind(swapped, 'attack', 'Mouse2'); const input = new GameInput({ bindings: changed });
  input.press('Mouse0'); assert.equal(input.read().attack, false); input.press('Mouse2'); assert.equal(input.read().attack, true);
  input.press('KeyE'); assert.deepEqual(input.read().cast, [0]);
});

test('settings retain valid preferences and unrelated fields while repairing invalid values', () => {
  const saved = { zoom: 1.3, volume: -5, ranges: false, customPreference: 'retain', touch: { opacity: .72, moveSize: 120, buttonSize: 1 }, bindings: { ...DEFAULT_BINDINGS, q: 'Digit1' } };
  const storage = { getItem: () => JSON.stringify(saved) }; const settings = loadSettings(storage);
  assert.equal(settings.zoom, 1.3); assert.equal(settings.volume, 0); assert.equal(settings.ranges, false); assert.equal(settings.customPreference, 'retain');
  assert.equal(settings.touch.opacity, .72); assert.equal(settings.touch.moveSize, 120); assert.equal(settings.touch.buttonSize, 44); assert.equal(settings.bindings.q, 'Digit1');
});

test('corrupt or null stored settings sections recover without preventing boot', () => {
  for (const stored of ['not JSON', 'null', '{"touch":null}', '{"bindings":null}', '{"touch":null,"bindings":null}']) {
    const settings = loadSettings({ getItem: () => stored });
    assert.equal(settings.touch.opacity, TOUCH_DEFAULTS.opacity, stored);
    assert.equal(settings.bindings.up, DEFAULT_BINDINGS.up, stored);
  }
});

const extrema = index => Object.fromEntries(Object.entries(TOUCH_LIMITS).map(([key, values]) => [key, values[index]]));
const profiles = {
  default: TOUCH_DEFAULTS, minimum: extrema(0), maximum: extrema(1),
  largeButtons: { ...TOUCH_DEFAULTS, buttonSize: 80, moveSize: 84, lookSize: 84, rightInset: 64, rightLift: 120 },
  largeSticks: { ...TOUCH_DEFAULTS, buttonSize: 44, moveSize: 160, lookSize: 168, rightInset: 0, rightLift: 8 }
};
const viewports = [
  { width: 320, height: 568, safe: { top: 20, bottom: 0 } },
  { width: 390, height: 844, safe: { top: 47, bottom: 34 } },
  { width: 428, height: 746, safe: { top: 47, bottom: 34 } },
  { width: 844, height: 390, safe: { left: 44, right: 44, bottom: 21 } }
];
function overlap(a, b) { return a.left < b.left + b.width - 1e-6 && a.left + a.width > b.left + 1e-6 && a.top < b.top + b.height - 1e-6 && a.top + a.height > b.top + 1e-6; }
for (const viewport of viewports) for (const [name, settings] of Object.entries(profiles)) {
  test(`touch layout ${viewport.width}×${viewport.height}, ${name}: safe, separated, at least 44px`, () => {
    const { width, height, safe } = viewport, controls = Object.entries(touchLayout(width, height, settings, safe));
    for (const [key, r] of controls) {
      assert.ok(r.width >= 44 && r.height >= 44, `${key} minimum target`);
      assert.ok(r.left >= (safe.left || 0) && r.top >= (safe.top || 0), `${key} upper bounds`);
      assert.ok(r.left + r.width <= width - (safe.right || 0) + 1e-6, `${key} right bound`);
      assert.ok(r.top + r.height <= height - (safe.bottom || 0) + 1e-6, `${key} bottom bound`);
    }
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      assert.equal(overlap(controls[i][1], controls[j][1]), false, `${controls[i][0]} overlaps ${controls[j][0]}`);
    }
  });
}
