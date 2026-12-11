import test from 'node:test';
import assert from 'node:assert/strict';
import { createInput, DEFAULT_BINDINGS, DEFAULT_BINDINGS_P2, normalizeBindings } from '../public/input.mjs';

class Surface extends EventTarget {
  constructor(bounds = { left: 0, top: 0, width: 100, height: 100 }) {
    super();
    this.bounds = bounds;
    this.captures = new Set();
    this.classes = new Set();
    this.style = { setProperty(key, value) { this[key] = value; } };
    this.dataset = {};
    this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value), contains: value => this.classes.has(value) };
  }
  getBoundingClientRect() {
    return Object.fromEntries(Object.entries(this.bounds).map(([key, value]) => [key, Number.parseFloat(this.style[key]) || value]));
  }
  setPointerCapture(id) { this.captures.add(id); }
  releasePointerCapture(id) { if (this.captures.delete(id)) pointer(this, 'lostpointercapture', id); }
  setAttribute(key, value) { this[key] = value; }
}

function pointer(surface, type, pointerId, x, y, extra = {}) {
  const event = new Event(type, { cancelable: true });
  const rect = surface.getBoundingClientRect();
  Object.assign(event, {
    pointerId, pointerType: 'touch', button: 0,
    clientX: x ?? rect.left + rect.width / 2,
    clientY: y ?? rect.top + rect.height / 2,
    ...extra,
  });
  surface.dispatchEvent(event);
  return event;
}

function key(target, type, code, extra = {}) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { code, repeat: false, ...extra });
  target.dispatchEvent(event);
  return event;
}

function harness({ width = 390, height = 844, settings = {}, activePlayers = () => 2 } = {}) {
  const win = new Surface();
  win.innerWidth = width;
  win.innerHeight = height;
  const doc = new Surface();
  doc.defaultView = win;
  doc.hidden = false;
  const canvas = new Surface();
  canvas.ownerDocument = doc;
  const root = new Surface({ left: 0, top: 0, width, height });
  root.ownerDocument = doc;
  const names = ['#move-pad', '#move-knob', '#touch-block', '#touch-slip', '#touch-recover', ...['A', 'B', 'X', 'Y'].map(s => `[data-slot="${s}"]`)];
  const elements = Object.fromEntries(names.map(name => [name, new Surface()]));
  root.querySelector = name => name === '#touch-recover' ? null : elements[name];
  doc.querySelector = name => name === '#touch-recover' ? elements[name] : null;
  let active = true, unlocks = 0;
  const pauses = [];
  const input = createInput({ canvas, touchRoot: root, settings, activePlayers, isEnabled: () => active, onUnlock: () => unlocks++, onPause: reason => pauses.push(reason) });
  return { input, win, doc, root, elements, pauses, get unlocks() { return unlocks; }, setActive(value) { active = value; } };
}

test('movement, guard and punches retain independent pointer ownership', () => {
  const { input, elements } = harness();
  const move = elements['#move-pad'], block = elements['#touch-block'], jab = elements['[data-slot="A"]'];
  const rect = move.getBoundingClientRect();
  pointer(move, 'pointerdown', 10, rect.left + rect.width * .86, rect.top + rect.height / 2);
  pointer(block, 'pointerdown', 20);
  assert.equal(input.read().block, true);
  assert.equal(input.read().recover, true);
  pointer(block, 'pointercancel', 99);
  pointer(move, 'pointerup', 99);
  pointer(move, 'pointerdown', 99, rect.left, rect.top);
  assert.equal(input.touch.snapshot.movePointer, 10);
  assert.equal(input.read().block, true);
  pointer(jab, 'pointerdown', 30);
  const first = input.read();
  assert.equal(first.x, 1);
  assert.equal(first.block, false, 'punch deliberately lowers toggled guard');
  assert.equal(first.jab, true);
  assert.equal(input.read().jab, false, 'punch is consumed once');
  pointer(jab, 'pointerup', 30);
  pointer(block, 'pointerup', 20);
  assert.equal(input.read().x, 1);
  assert.equal(input.read().block, false);
  pointer(move, 'pointercancel', 10);
  assert.equal(input.read().x, 0);
  input.destroy();
});

test('touch guard stays on after a tap, clears for attacks or reset, and keyboard guard stays held', () => {
  const { input, elements, win } = harness();
  const guard = elements['#touch-block'];
  const tapGuard = id => { pointer(guard, 'pointerdown', id); pointer(guard, 'pointerup', id); };
  tapGuard(1);
  assert.equal(input.read().block, true);
  assert.equal(guard.textContent, 'GUARD ON');
  assert.equal(guard['aria-pressed'], 'true');
  assert.equal(guard.classList.contains('active'), true);
  tapGuard(2);
  assert.equal(input.read().block, false);
  assert.equal(guard.textContent, 'GUARD');
  assert.equal(guard['aria-pressed'], 'false');
  tapGuard(3);
  pointer(elements['#touch-slip'], 'pointerdown', 4);
  assert.equal(input.read().slip, true);
  assert.equal(input.read().block, false);
  pointer(elements['#touch-slip'], 'pointerup', 4);
  tapGuard(5);
  input.reset();
  assert.equal(input.read().block, false);
  assert.equal(guard.classList.contains('active'), false);
  pointer(guard, 'pointerdown', 6);
  pointer(guard, 'pointercancel', 999);
  assert.equal(input.read().block, true, 'unrelated cancellation cannot clear the guard');
  pointer(guard, 'pointercancel', 6);
  assert.equal(input.read().block, false, 'owning cancelled gesture clears its toggle');
  key(win, 'keydown', 'Space');
  pointer(elements['[data-slot="A"]'], 'pointerdown', 7);
  assert.equal(input.read().block, true, 'touch attacks do not release the held keyboard guard');
  key(win, 'keyup', 'Space');
  assert.equal(input.read().block, false);
  input.destroy();
});

test('the recovery button outside touch-controls remains a held action with capture cancellation', () => {
  const { input, elements } = harness();
  const recovery = elements['#touch-recover'];
  pointer(recovery, 'pointerdown', 20);
  assert.equal(input.read().recover, true);
  assert.equal(input.read().recover, true, 'recovery stays held between simulation ticks');
  pointer(recovery, 'pointercancel', 99);
  assert.equal(input.read().recover, true);
  pointer(recovery, 'pointerup', 20);
  assert.equal(input.read().recover, false);
  pointer(recovery, 'pointerdown', 21);
  input.reset();
  assert.equal(input.read().recover, false);
  assert.equal(recovery.captures.size, 0);
  assert.equal(recovery.classList.contains('dfe-touch-button'), false, 'recovery retains its in-flow panel styling');
  input.destroy();
});

test('cancelling an owning punch before polling removes its pending action', () => {
  const { input, elements } = harness();
  const hook = elements['[data-slot="Y"]'];
  pointer(hook, 'pointerdown', 7);
  pointer(hook, 'pointercancel', 7);
  assert.equal(input.read().hook, false);
  pointer(hook, 'pointerdown', 8);
  pointer(hook, 'pointerup', 8);
  assert.equal(input.read().hook, true, 'a quick normal tap is retained until read');
  assert.equal(input.read().hook, false);
  input.destroy();
});

test('tap punches fire once and synthetic clicks do not double fire', () => {
  const { input, elements } = harness();
  const cross = elements['[data-slot="B"]'];
  pointer(cross, 'pointerdown', 1);
  pointer(cross, 'pointerup', 1);
  pointer(cross, 'click', 1, undefined, undefined, { detail: 1 });
  assert.equal(input.read().cross, true);
  assert.equal(input.read().cross, false);
  input.destroy();
});

test('reset releases all captures and cancels pending punches and held inputs', () => {
  const { input, elements, win } = harness();
  const move = elements['#move-pad'], block = elements['#touch-block'], body = elements['[data-slot="X"]'];
  pointer(move, 'pointerdown', 1);
  pointer(block, 'pointerdown', 2);
  pointer(body, 'pointerdown', 3);
  key(win, 'keydown', 'KeyD');
  input.reset();
  assert.equal(input.read().x, 0);
  assert.equal(input.read().block, false);
  assert.equal(input.read().body, false);
  for (const surface of [move, block, body]) {
    assert.equal(surface.captures.size, 0);
    assert.equal(surface.classList.contains('pressed'), false);
  }
  pointer(move, 'pointermove', 1, 1, 1);
  key(win, 'keydown', 'KeyD', { repeat: true });
  assert.equal(input.read().x, 0, 'resume requires fresh input');
  key(win, 'keyup', 'KeyD');
  key(win, 'keydown', 'KeyD');
  assert.equal(input.read().x, 1);
  input.destroy();
});

test('keyboard repeats cannot spam punches and both players have independent maps', () => {
  const { input, win } = harness();
  key(win, 'keydown', 'KeyJ');
  key(win, 'keydown', 'Numpad3');
  key(win, 'keydown', 'KeyW');
  key(win, 'keydown', 'KeyD');
  key(win, 'keydown', 'ArrowLeft');
  assert.equal(input.read(0).jab, true);
  assert.equal(input.read(1).hook, true);
  key(win, 'keydown', 'KeyJ', { repeat: true });
  assert.equal(input.read(0).jab, false);
  assert.ok(Math.abs(Math.hypot(input.read(0).x, input.read(0).y) - 1) < 1e-8);
  assert.equal(input.read(1).x, -1);
  assert.equal(input.read(1).y, 0);
  input.destroy();
});

test('inactive player two cannot steal a solo jab through its pause binding', () => {
  let count = 1;
  const { input, win, pauses } = harness({
    activePlayers: () => count,
    settings: { bindingsP2: { ...DEFAULT_BINDINGS_P2, pause: 'KeyJ' } },
  });
  key(win, 'keydown', 'KeyD');
  key(win, 'keydown', 'KeyJ');
  assert.equal(pauses.length, 0);
  assert.equal(input.read(1).x, 0);
  const solo = input.read(0);
  assert.equal(solo.jab, true);
  assert.equal(solo.x, 1, 'polling an inactive player does not reset player one');
  key(win, 'keyup', 'KeyJ');
  input.reset();
  count = 2;
  key(win, 'keydown', 'KeyJ');
  assert.deepEqual(pauses, ['key'], 'the second player pause binding works in Local 2P');
  input.destroy();
});

test('rebindings apply immediately and settings changes release current pointers', () => {
  const { input, win, elements } = harness();
  pointer(elements['#touch-block'], 'pointerdown', 1);
  input.setSettings({ bindings: { ...DEFAULT_BINDINGS, jab: 'KeyF' }, touch: { opacity: .7 } });
  assert.equal(input.read().block, false);
  assert.equal(elements['#touch-block'].captures.size, 0);
  key(win, 'keydown', 'KeyJ');
  assert.equal(input.read().jab, false);
  key(win, 'keydown', 'KeyF');
  assert.equal(input.read().jab, true);
  assert.equal(input.bindings.jab, 'KeyF');
  assert.equal(input.bindingsP2.cross, DEFAULT_BINDINGS_P2.cross);
  assert.equal(input.touchSettings.opacity, .7);
  input.destroy();
});

test('loss of focus, visibility, pause, resize, and disabling leave no held action', () => {
  for (const reason of ['blur', 'hidden', 'pause', 'resize', 'disabled']) {
    const h = harness();
    key(h.win, 'keydown', 'Space');
    key(h.win, 'keydown', 'KeyD');
    if (reason === 'hidden') { h.doc.hidden = true; h.doc.dispatchEvent(new Event('visibilitychange')); }
    else if (reason === 'pause') key(h.win, 'keydown', 'Escape');
    else if (reason === 'disabled') h.setActive(false);
    else h.win.dispatchEvent(new Event(reason));
    const current = h.input.read();
    assert.equal(current.block, false, reason);
    assert.equal(current.x, 0, reason);
    if (reason !== 'disabled') assert.ok(h.pauses.length, reason);
    h.input.destroy();
  }
});

test('invalid stored mappings and sports preferences recover without losing valid values', () => {
  const { input } = harness({ settings: { bindings: { jab: 'KeyF', cross: null, block: '<script>' }, touch: { opacity: .67, buttonSize: 'bad', moveSize: 999, leftHanded: true } } });
  assert.equal(input.bindings.jab, 'KeyF');
  assert.equal(input.bindings.cross, 'KeyK');
  assert.equal(input.bindings.block, 'Space');
  assert.equal(input.touchSettings.opacity, .67);
  assert.equal(input.touchSettings.moveSize, 160);
  assert.equal(input.touchSettings.buttonSize, 62);
  assert.equal(input.touchSettings.leftHanded, true);
  assert.deepEqual(normalizeBindings(null), DEFAULT_BINDINGS);
  input.destroy();
});

test('mobile adapter lays out seven separate usable controls across size and position extremes', () => {
  const viewports = [[320, 568], [390, 844], [428, 746], [844, 390], [1280, 720]];
  for (const [width, height] of viewports) {
    for (const leftHanded of [false, true]) {
      for (const touch of [
        {},
        { buttonSize: 44, moveSize: 72, inset: 0, lift: 8 },
        { buttonSize: 80, moveSize: 160, inset: 64, lift: 120 },
      ]) {
        const h = harness({ width, height, settings: { touch: { ...touch, leftHanded } } });
        const rects = Object.values(h.input.geometry.controls);
        assert.equal(h.input.geometry.fitsViewport, true);
        for (const rect of rects) {
          assert.ok(rect.width >= 44 && rect.height >= 44, `${width}×${height}: minimum target`);
          assert.ok(rect.left >= 0 && rect.top >= 64, `${width}×${height}: safe top`);
          assert.ok(rect.left + rect.width <= width + .01 && rect.top + rect.height <= height + .01, `${width}×${height}: bounds`);
        }
        for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i], b = rects[j];
          const overlap = a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
          assert.equal(overlap, false, `${width}×${height}: controls ${i}/${j}`);
        }
        const y = h.input.geometry.controls.through, x = h.input.geometry.controls.lob;
        const b = h.input.geometry.controls.shoot, a = h.input.geometry.controls.pass;
        assert.ok(y.top < x.top && x.left < b.left && a.top > b.top, 'Y top, X left, B right, A bottom remain fixed');
        h.input.destroy();
      }
    }
  }
});
