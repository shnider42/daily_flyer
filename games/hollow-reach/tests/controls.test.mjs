import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTIONS, ActionInput, normalizeBindings, keyLabel, isValidBinding } from '../public/input.js';
import { TouchController } from '../public/dfe-controls/input.mjs';
import { TOUCH_DEFAULTS, TOUCH_LIMITS, fitShooterLayout, normalizeTouchSettings } from '../public/dfe-controls/layout.mjs';

const near = (a, b, message = '') => assert.ok(Math.abs(a - b) < 1e-8, `${message}: ${a} != ${b}`);
const expectedActions = [
  'forward', 'backward', 'left', 'right', 'sprint', 'fire', 'reload', 'rotate',
  'stomp', 'stasis', 'kinesis', 'weapon1', 'weapon2', 'heal', 'interact', 'map',
  'journal', 'locator', 'tools', 'zoomIn', 'zoomOut', 'fullscreen', 'pause',
];

test('Every gameplay and interface action has a labeled, unique default binding', () => {
  assert.deepEqual(ACTIONS.map(a => a.id).sort(), expectedActions.slice().sort());
  const used = new Set();
  for (const action of ACTIONS) {
    assert.ok(action.label && action.group, action.id);
    assert.equal(action.keys.length, 2, action.id);
    assert.ok(action.keys.some(Boolean), `${action.id} must be reachable`);
    for (const key of action.keys.filter(Boolean)) {
      assert.ok(!used.has(key), `${key} has two default actions`);
      used.add(key);
      const input = new ActionInput();
      assert.deepEqual(input.down(key), [action.id]);
      if (action.held) assert.equal(input.held(action.id), true);
      else assert.deepEqual([...input.consume()], [action.id]);
      input.up(key);
      assert.equal(input.held(action.id), false);
    }
  }
});

test('Binding persistence preserves valid custom and explicitly unbound slots', () => {
  const saved = { fire: ['Mouse1', 'KeyJ'], reload: ['KeyK', null], stasis: [null, 'Mouse2'], unknown: ['KeyZ'] };
  const normalized = normalizeBindings(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(normalized.fire, ['Mouse1', 'KeyJ']);
  assert.deepEqual(normalized.reload, ['KeyK', null]);
  assert.deepEqual(normalized.stasis, [null, 'Mouse2']);
  assert.deepEqual(normalized.forward, ['KeyW', 'ArrowUp']);
  assert.deepEqual(normalized.journal, [null, null], 'new journal default must not steal an existing fire binding');
  assert.equal('unknown' in normalized, false);
  assert.deepEqual(normalizeBindings(JSON.parse(JSON.stringify(normalized))), normalized);
});

test('Malformed binding slots recover independently without erasing valid neighbors', () => {
  const normalized = normalizeBindings({ forward: ['KeyZ', {}], fire: [42, 'Mouse4'], reload: 'KeyK', pause: ['Escape'] });
  assert.deepEqual(normalized.forward, ['KeyZ', 'ArrowUp']);
  assert.deepEqual(normalized.fire, ['Mouse0', 'Mouse4']);
  assert.deepEqual(normalized.reload, ['KeyR', null]);
  assert.deepEqual(normalized.pause, ['Escape', null]);
});

test('Malformed top-level binding records recover to defaults', () => {
  for (const stored of [null, undefined, '', false, 42, []]) {
    assert.deepEqual(normalizeBindings(stored), normalizeBindings());
  }
});

test('Actual extended function keys bind while nonexistent function keys are rejected', () => {
  for (const key of ['F1', 'F12', 'F13', 'F24']) {
    assert.equal(normalizeBindings({ reload: [key, null] }).reload[0], key);
  }
  for (const key of ['F0', 'F25', 'F90', 'F91', 'F92']) {
    assert.equal(normalizeBindings({ reload: [key, null] }).reload[0], 'KeyR');
  }
});

test('Repeats do not queue another one-shot action; release permits a new press', () => {
  const input = new ActionInput();
  assert.deepEqual(input.down('KeyR'), ['reload']);
  assert.deepEqual(input.down('KeyR'), []);
  assert.deepEqual([...input.consume()], ['reload']);
  assert.deepEqual([...input.consume()], []);
  input.up('KeyR');
  input.down('KeyR');
  assert.deepEqual([...input.consume()], ['reload']);
});

test('Two bindings retain a held action until both keys are released', () => {
  const input = new ActionInput();
  input.down('ShiftLeft'); input.down('ShiftRight'); input.down('KeyW');
  input.up('ShiftLeft');
  assert.equal(input.held('sprint'), true);
  assert.equal(input.held('forward'), true);
  input.up('ShiftRight');
  assert.equal(input.held('sprint'), false);
  assert.equal(input.held('forward'), true);
  assert.deepEqual([...input.consume()], []);
});

test('Opening menus or losing focus clears held and pending desktop input', () => {
  const input = new ActionInput();
  input.down('KeyW'); input.down('Mouse0'); input.down('KeyQ');
  input.clear();
  assert.equal(input.held('forward'), false);
  assert.equal(input.held('fire'), false);
  assert.equal(input.keys.size, 0);
  assert.deepEqual([...input.consume()], []);
  assert.deepEqual(input.down('Mouse0'), ['fire'], 'resume requires and accepts a fresh press');
});

test('Missing or invalid event codes cannot activate null alternate slots', () => {
  const input = new ActionInput();
  for (const code of [null, undefined, '', {}, 0, 'Unidentified']) {
    assert.deepEqual(input.down(code), [], String(code));
  }
  assert.deepEqual([...input.consume()], []);
  for (const action of ACTIONS) assert.equal(input.held(action.id), false);
});

test('Conflict reporting identifies occupied action and slot without its target slot', () => {
  const input = new ActionInput({ reload: ['KeyJ', 'KeyW'] });
  assert.deepEqual(input.conflicts('KeyW', 'reload', 1).map(c => [c.id, c.slot]), [['forward', 0]]);
  assert.deepEqual(input.conflicts('KeyJ', 'reload', 0), []);
  assert.deepEqual(input.conflicts('Mouse0', 'reload', 0).map(c => c.id), ['fire']);
  assert.deepEqual(input.conflicts('KeyZ', 'reload', 0), []);
});

test('Control hints follow saved bindings, including mouse and wheel controls', () => {
  const input = new ActionInput({ reload: ['KeyJ', null], fire: ['Mouse4', null] });
  assert.equal(input.hint('reload'), 'J');
  assert.equal(input.hint('fire'), 'Mouse 5');
  assert.equal(keyLabel('WheelDown'), 'Wheel −');
  assert.equal(keyLabel(null), '—');
});

test('Wheel bindings are rejected for held actions and retained for one-shot actions', () => {
  for (const action of ACTIONS) {
    for (const code of ['WheelUp', 'WheelDown']) {
      assert.equal(isValidBinding(code, action.id), !action.held, `${action.id}: ${code}`);
      const normalized = normalizeBindings({ [action.id]: [code, null] });
      assert.equal(normalized[action.id][0], action.held ? action.keys[0] : code);
      if (!action.held) {
        const input = new ActionInput(normalized);
        input.down(code); input.up(code);
        assert.ok(input.consume().has(action.id), `${action.id} must survive a wheel pulse`);
      }
    }
  }
});

test('Unsupported codes cannot survive binding persistence while Control and Alt remain usable', () => {
  for (const code of ['IntlBackslash', 'F90', 'Unidentified', 'NotAKeyboardCode', undefined, {}]) {
    assert.equal(isValidBinding(code, 'reload'), false);
    const persisted = JSON.parse(JSON.stringify(normalizeBindings({ reload: [code, null] })));
    assert.deepEqual(persisted.reload, ['KeyR', null]);
  }
  for (const code of ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight']) {
    assert.equal(isValidBinding(code, 'fire'), true);
    const persisted = JSON.parse(JSON.stringify(normalizeBindings({ fire: [code, null] })));
    const input = new ActionInput(persisted);
    assert.deepEqual(input.bindings.fire, [code, null]);
    assert.deepEqual(input.down(code), ['fire']);
    assert.equal(input.held('fire'), true);
    input.up(code);
    assert.equal(input.held('fire'), false);
  }
});

// DOM-like event harness. It exercises the shipped pointer listeners and their
// callbacks, not browser geometry, native hit testing or physical phone comfort.
class Surface {
  constructor(left, top, width, height = width) {
    this.bounds = { left, top, width, height };
    this.listeners = new Map(); this.captured = new Set(); this.classes = new Set();
    this.classList = { add: value => this.classes.add(value), remove: value => this.classes.delete(value) };
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  getBoundingClientRect() { return this.bounds; }
  setPointerCapture(id) { this.captured.add(id); }
  releasePointerCapture(id) { if (this.captured.delete(id)) this.dispatch('lostpointercapture', id); }
  dispatch(type, id, x = 0, y = 0, extras = {}) {
    const event = {
      pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y,
      prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; },
      ...extras,
    };
    for (const fn of this.listeners.get(type) || []) fn(event);
    return event;
  }
}

function touchHarness() {
  const move = new Surface(20, 300, 100), aim = new Surface(270, 300, 100);
  const fire = new Surface(210, 320, 52), tools = new Surface(210, 250, 44);
  const state = { enabled: true, move: [0, 0], aim: [0, 0], moveKnob: [0, 0], aimKnob: [0, 0], looks: [], holds: [], actions: [], unlocks: 0 };
  const controller = new TouchController({
    enabled: () => state.enabled,
    onMove: (x, y) => { state.move = [x, y]; },
    onLook: (x, y) => state.looks.push([x, y]),
    onHold: (action, held) => state.holds.push([action, held]),
    onAction: action => state.actions.push(action),
    onUnlock: () => state.unlocks++,
    getDeadZone: () => .14,
    getLookThreshold: () => 2,
  });
  controller.bindMove(move, { onPosition: (x, y) => { state.moveKnob = [x, y]; } });
  controller.bindAim(aim, { onVector: (x, y) => { state.aim = [x, y]; }, onPosition: (x, y) => { state.aimKnob = [x, y]; } });
  controller.bindLook(fire, { fire: true });
  controller.bindAction(tools, 'tools');
  return { controller, state, move, aim, fire, tools };
}

test('Movement and directional aim keep independent simultaneous pointer owners', () => {
  const h = touchHarness();
  h.move.dispatch('pointerdown', 11, 106, 350);
  h.aim.dispatch('pointerdown', 22, 320, 350);
  h.aim.dispatch('pointermove', 22, 320, 314);
  assert.deepEqual(h.controller.snapshot, { movePointer: 11, lookPointer: 22, firing: false, actions: [] });
  near(h.state.move[0], 1); near(h.state.move[1], 0);
  near(h.state.aim[0], 0); near(h.state.aim[1], -1);
  assert.deepEqual(h.state.actions, []);
  assert.deepEqual(h.state.holds, []);
  h.aim.dispatch('pointerup', 22);
  assert.deepEqual(h.state.aim, [0, 0]);
  near(h.state.move[0], 1);
  assert.equal(h.controller.snapshot.movePointer, 11);
  h.controller.destroy();
});

test('Aim alone remains non-firing even while dragged over the trigger area', () => {
  const h = touchHarness();
  h.aim.dispatch('pointerdown', 2, 320, 350);
  h.aim.dispatch('pointermove', 2, 230, 340);
  assert.ok(h.state.aim[0] < -.9);
  assert.deepEqual(h.state.actions, []);
  assert.deepEqual(h.state.holds, []);
  assert.equal(h.controller.snapshot.firing, false);
  h.fire.dispatch('pointerdown', 3, 230, 340);
  assert.equal(h.controller.snapshot.lookPointer, 2, 'third pointer cannot steal aim ownership');
  assert.deepEqual(h.state.actions, []);
  h.controller.destroy();
});

test('Move plus deliberate fire drag emits actual movement, fire and camera deltas', () => {
  const h = touchHarness();
  h.move.dispatch('pointerdown', 1, 70, 314);
  h.fire.dispatch('pointerdown', 2, 230, 340);
  h.fire.dispatch('pointermove', 2, 231, 340);
  assert.deepEqual(h.state.looks, [], 'initial jitter is ignored');
  h.fire.dispatch('pointermove', 2, 240, 346);
  h.fire.dispatch('pointermove', 2, 245, 344);
  assert.deepEqual(h.state.looks, [[10, 6], [5, -2]]);
  near(h.state.move[1], -1);
  assert.deepEqual(h.state.holds, [['fire', true]]);
  assert.deepEqual(h.state.actions, ['fire']);
  h.fire.dispatch('pointerup', 2);
  assert.deepEqual(h.state.holds, [['fire', true], ['fire', false]]);
  assert.equal(h.controller.snapshot.movePointer, 1);
  near(h.state.move[1], -1);
  h.controller.destroy();
});

test('A third pointer cannot steal or cancel either active thumb', () => {
  const h = touchHarness();
  h.move.dispatch('pointerdown', 1, 106, 350);
  h.fire.dispatch('pointerdown', 2, 230, 340);
  h.move.dispatch('pointerdown', 3, 20, 300);
  h.fire.dispatch('pointerdown', 3, 210, 320);
  h.move.dispatch('pointercancel', 3); h.fire.dispatch('pointercancel', 3);
  h.move.dispatch('pointerup', 2); h.fire.dispatch('lostpointercapture', 1);
  assert.equal(h.controller.snapshot.movePointer, 1);
  assert.equal(h.controller.snapshot.lookPointer, 2);
  assert.equal(h.controller.snapshot.firing, true);
  near(h.state.move[0], 1);
  assert.deepEqual(h.state.holds, [['fire', true]]);
  h.controller.destroy();
});

for (const ending of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  test(`${ending} neutralizes its owned firing gesture without queuing another attack`, () => {
    const h = touchHarness();
    h.fire.dispatch('pointerdown', 9, 230, 340);
    h.fire.dispatch(ending, 9);
    assert.equal(h.controller.snapshot.lookPointer, null);
    assert.equal(h.controller.snapshot.firing, false);
    assert.deepEqual(h.state.holds, [['fire', true], ['fire', false]]);
    assert.deepEqual(h.state.actions, ['fire']);
    assert.equal(h.fire.classes.has('pressed'), false);
    h.controller.destroy();
  });
}

test('Action sheet reset releases all captures and requires a new deliberate gesture', () => {
  const h = touchHarness();
  h.move.dispatch('pointerdown', 1, 106, 350);
  h.fire.dispatch('pointerdown', 2, 230, 340);
  h.tools.dispatch('pointerdown', 3, 225, 265);
  assert.deepEqual(h.state.actions, ['fire', 'tools']);
  h.state.enabled = false;
  h.controller.reset();
  assert.deepEqual(h.controller.snapshot, { movePointer: null, lookPointer: null, firing: false, actions: [] });
  assert.deepEqual(h.state.move, [0, 0]); assert.deepEqual(h.state.moveKnob, [0, 0]);
  for (const surface of [h.move, h.fire, h.tools]) {
    assert.equal(surface.captured.size, 0);
    assert.equal(surface.classes.has('pressed'), false);
  }
  h.state.enabled = true;
  h.move.dispatch('pointermove', 1, 106, 350);
  h.fire.dispatch('pointermove', 2, 240, 340);
  h.tools.dispatch('pointerup', 3);
  assert.deepEqual(h.state.move, [0, 0]);
  assert.deepEqual(h.state.looks, []);
  assert.deepEqual(h.state.actions, ['fire', 'tools']);
  h.fire.dispatch('pointerdown', 4, 230, 340);
  assert.deepEqual(h.state.actions, ['fire', 'tools', 'fire']);
  h.controller.destroy();
});

test('Movement dead zone and normalized diagonal magnitude match the visible stick', () => {
  const h = touchHarness();
  h.move.dispatch('pointerdown', 1, 73, 350);
  assert.deepEqual(h.state.move, [0, 0]);
  h.move.dispatch('pointermove', 1, 88, 350);
  near(h.state.move[0], (.5 - .14) / (1 - .14));
  h.move.dispatch('pointermove', 1, 106, 386);
  near(Math.hypot(...h.state.move), 1);
  near(h.state.move[0], Math.SQRT1_2);
  near(h.state.move[1], Math.SQRT1_2);
  h.controller.destroy();
});

test('Disabled controls do not capture, unlock audio or emit game actions', () => {
  const h = touchHarness(); h.state.enabled = false;
  h.move.dispatch('pointerdown', 1, 106, 350);
  h.fire.dispatch('pointerdown', 2, 230, 340);
  h.tools.dispatch('pointerdown', 3, 225, 265);
  assert.equal(h.state.unlocks, 0);
  assert.deepEqual(h.state.actions, []);
  assert.deepEqual(h.state.move, [0, 0]);
  assert.equal(h.controller.snapshot.movePointer, null);
  h.controller.destroy();
});

test('Touch preferences preserve valid stored values and repair invalid individual keys', () => {
  const raw = { opacity: .72, moveSize: 140, lookSize: '150', rightLift: 65, moveDeadZone: .21,
    buttonSize: -50, rightInset: Infinity, lookDeadZone: null, touchSensitivity: 'invalid', unrelated: 17 };
  const result = normalizeTouchSettings(raw);
  assert.equal(result.opacity, .72); assert.equal(result.moveSize, 140);
  assert.equal(result.lookSize, 150); assert.equal(result.rightLift, 65);
  assert.equal(result.moveDeadZone, .21); assert.equal(result.buttonSize, 44);
  assert.equal(result.rightInset, TOUCH_DEFAULTS.rightInset);
  assert.equal(result.lookDeadZone, TOUCH_DEFAULTS.lookDeadZone);
  assert.equal(result.touchSensitivity, TOUCH_DEFAULTS.touchSensitivity);
  assert.equal(raw.unrelated, 17, 'normalizing must not mutate the caller record');
  assert.deepEqual(normalizeTouchSettings(JSON.parse(JSON.stringify(result))), result);
});

const profiles = {
  defaults: TOUCH_DEFAULTS,
  minimum: Object.fromEntries(Object.entries(TOUCH_LIMITS).map(([k, limits]) => [k, limits[0]])),
  maximum: Object.fromEntries(Object.entries(TOUCH_LIMITS).map(([k, limits]) => [k, limits[1]])),
  largeLow: { ...TOUCH_DEFAULTS, moveSize: 160, lookSize: 168, buttonSize: 80, rightInset: 0, rightLift: 8 },
  smallHigh: { ...TOUCH_DEFAULTS, moveSize: 84, lookSize: 84, buttonSize: 44, rightInset: 64, rightLift: 120 },
};
const viewports = [
  [320, 568, { left: 0, right: 0, top: 20, bottom: 34 }],
  [390, 844, { left: 0, right: 0, top: 47, bottom: 34 }],
  [428, 746, { left: 0, right: 0, top: 47, bottom: 34 }],
  [844, 390, { left: 47, right: 47, top: 0, bottom: 21 }],
  [1440, 900, { left: 0, right: 0, top: 0, bottom: 0 }],
];
for (const [width, height, insets] of viewports) {
  for (const [profile, settings] of Object.entries(profiles)) {
    test(`Shooter layout ${width}×${height}, ${profile}: separate 44px targets inside safe viewport`, () => {
      for (const safe of [{ left: 0, right: 0, top: 0, bottom: 0 }, insets]) {
        const before = JSON.stringify(settings);
        const fitted = fitShooterLayout({ width, height, safe, settings });
        const entries = Object.entries(fitted.controls);
        assert.deepEqual(entries.map(([name]) => name).sort(), ['move', 'look', 'fire', 'tools', 'cycle', 'aim'].sort());
        for (const [name, r] of entries) {
          assert.ok(r.width >= 44 && r.height >= 44, `${name}: target too small`);
          assert.ok(r.left >= safe.left - 1e-8, `${name}: crosses left safe area`);
          assert.ok(r.top >= safe.top - 1e-8, `${name}: crosses top safe area`);
          assert.ok(r.left + r.width <= width - safe.right + 1e-8, `${name}: crosses right safe area`);
          assert.ok(r.top + r.height <= height - safe.bottom + 1e-8, `${name}: crosses bottom safe area`);
        }
        for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
          const [an, a] = entries[i], [bn, b] = entries[j];
          const overlapX = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
          const overlapY = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
          assert.ok(overlapX <= 1e-8 || overlapY <= 1e-8, `${an}/${bn} overlap by ${overlapX}×${overlapY}`);
        }
        assert.ok(fitted.controls.move.left < fitted.controls.look.left, 'thumb anchors remain ordered');
        assert.equal(JSON.stringify(settings), before, 'fitting must not overwrite saved size choices');
        const dim = fitShooterLayout({ width, height, safe, settings: { ...settings, opacity: .1 } });
        const bright = fitShooterLayout({ width, height, safe, settings: { ...settings, opacity: 1 } });
        assert.deepEqual(dim.controls, bright.controls, 'opacity must not alter hit regions');
      }
    });
  }
}

test('Packaged shared controls match the canonical source, including whole-control opacity', async () => {
  for (const name of ['input.mjs', 'layout.mjs', 'controls.css']) {
    const source = await readFile(new URL(`../../../shared/mobile-controls/${name}`, import.meta.url));
    const served = await readFile(new URL(`../public/dfe-controls/${name}`, import.meta.url));
    assert.equal(Buffer.compare(source, served), 0, `${name} is out of sync`);
  }
});
