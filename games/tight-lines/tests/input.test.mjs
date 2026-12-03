import test from 'node:test';
import assert from 'node:assert/strict';
import { bindFishingInput } from '../public/touch-adapter.mjs';
import { FishingGame } from '../public/sim.mjs';

// A DOM-like event target with target-phase capture ordering and synchronous
// lostpointercapture. Tests drive the actual game adapter and shared controller.
class Control {
  constructor(name, bounds = { left: 0, top: 0, width: 100, height: 100 }) {
    this.name = name;
    this.bounds = bounds;
    this.listeners = new Map();
    this.captures = new Set();
    this.classes = new Set();
    this.knob = { style: {} };
    this.classList = {
      add: value => this.classes.add(value),
      remove: value => this.classes.delete(value),
      contains: value => this.classes.has(value),
    };
  }
  addEventListener(type, callback, options = {}) {
    const list = this.listeners.get(type) || [];
    list.push({ callback, capture: options === true || Boolean(options.capture) });
    this.listeners.set(type, list);
  }
  removeEventListener(type, callback, options = {}) {
    const capture = options === true || Boolean(options.capture);
    this.listeners.set(type, (this.listeners.get(type) || []).filter(item =>
      item.callback !== callback || item.capture !== capture));
  }
  dispatchEvent(event) {
    const listeners = [...(this.listeners.get(event.type) || [])];
    for (const capture of [true, false]) {
      for (const item of listeners) {
        if (item.capture === capture) item.callback(event);
      }
    }
    return true;
  }
  getBoundingClientRect() { return this.bounds; }
  querySelector(selector) { return selector === '.dfe-touch-knob' ? this.knob : null; }
  setPointerCapture(id) { this.captures.add(id); }
  releasePointerCapture(id) {
    if (this.captures.delete(id)) send(this, 'lostpointercapture', id);
  }
}

function send(element, type, pointerId = 1, clientX = 50, clientY = 50, extra = {}) {
  const event = {
    type, pointerId, clientX, clientY, pointerType: 'touch', button: 0,
    preventDefault() {}, stopPropagation() {}, ...extra,
  };
  element.dispatchEvent(event);
  return event;
}

function setup(options = {}) {
  const names = ['canvas', 'move', 'aim', 'primary', 'technique', 'retrieve', 'tackle'];
  const controls = Object.fromEntries(names.map(name => [name, new Control(name)]));
  const state = {
    enabled: true, moves: [], aims: [], order: [], begins: 0, ends: [],
    techniques: 0, retrieved: 0, opened: 0, unlocked: 0, drags: [],
    phase: 'ready', casts: 0, held: false,
  };
  const game = {
    setMove(x, y) { state.moves.push([x, y]); },
    aimDirection(x, y) { state.aims.push([x, y]); },
    beginPrimary() {
      state.begins++;
      state.order.push('begin');
      state.held = true;
      state.phase = 'charging';
    },
    endPrimary(canceled) {
      state.ends.push(canceled);
      state.held = false;
      if (!canceled && state.phase === 'charging') {
        state.casts++;
        state.phase = 'fishing';
      } else state.phase = 'ready';
    },
    technique() { state.techniques++; },
    cancelCast() { state.retrieved++; state.phase = 'ready'; },
  };
  const input = bindFishingInput({
    game, ...controls,
    enabled: () => state.enabled,
    onUnlock: () => state.unlocked++,
    onTackle: () => { state.opened++; state.enabled = false; },
    onPointerAim: (x, y) => state.order.push(['point', x, y]),
    onDragAim: (x, y, element) => state.drags.push([x, y, element.name]),
    ...options,
  });
  return { ...controls, state, game, input, controller: input.controller };
}

test('movement, deliberate primary and drag aiming retain separate owners', () => {
  const { move, primary, state, controller } = setup();
  send(move, 'pointerdown', 10, 86, 50);
  send(primary, 'pointerdown', 20, 200, 200);
  send(primary, 'pointermove', 20, 212, 194);
  assert.deepEqual(state.moves.at(-1), [1, 0]);
  assert.equal(state.begins, 1, 'shared onAction must not double-start the primary');
  assert.deepEqual(state.drags, [[12, -6, 'primary']]);
  assert.deepEqual(controller.snapshot, { movePointer: 10, lookPointer: 20, firing: true, actions: [] });
  send(primary, 'pointerup', 20);
  assert.deepEqual(state.ends, [false]);
  assert.equal(state.casts, 1);
  assert.equal(controller.snapshot.movePointer, 10);
  assert.equal(move.classList.contains('pressed'), true);
});

test('third fingers and unrelated cancellation cannot steal or release a cast', () => {
  const { primary, canvas, state, controller } = setup();
  send(primary, 'pointerdown', 1);
  send(canvas, 'pointerdown', 3, 700, 600);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    send(primary, type, 3);
    send(canvas, type, 3);
  }
  assert.equal(controller.snapshot.lookPointer, 1);
  assert.equal(state.begins, 1);
  assert.deepEqual(state.order, ['begin'], 'an ignored canvas pointer cannot re-aim');
  assert.deepEqual(state.ends, []);
  send(primary, 'pointerup', 1);
  assert.deepEqual(state.ends, [false]);
  assert.equal(state.casts, 1);
});

test('ordinary owner release casts despite synchronous lostpointercapture', () => {
  const { primary, state, controller } = setup();
  send(primary, 'pointerdown', 8);
  assert.equal(primary.captures.has(8), true);
  send(primary, 'pointerup', 8);
  assert.deepEqual(state.ends, [false]);
  assert.equal(state.casts, 1);
  assert.equal(primary.captures.size, 0);
  assert.equal(controller.snapshot.lookPointer, null);
  send(primary, 'pointerup', 8);
  assert.equal(state.casts, 1, 'stale release cannot duplicate the cast');
});

for (const type of ['pointercancel', 'lostpointercapture']) {
  test(`${type} ends primary as canceled and cannot cast on a later release`, () => {
    const { primary, state, controller } = setup();
    send(primary, 'pointerdown', 5);
    send(primary, type, 5);
    send(primary, 'pointerup', 5);
    assert.deepEqual(state.ends, [true]);
    assert.equal(state.casts, 0);
    assert.equal(state.held, false);
    assert.equal(controller.snapshot.lookPointer, null);
    assert.equal(primary.classList.contains('pressed'), false);
  });
}

test('reset cancels charge, movement and knobs; resume requires a fresh press', () => {
  const { move, primary, state, input, controller } = setup();
  send(move, 'pointerdown', 1, 86, 50);
  send(primary, 'pointerdown', 2);
  input.reset();
  input.reset();
  send(primary, 'pointerup', 2);
  send(move, 'pointermove', 1, 14, 50);
  assert.deepEqual(state.ends, [true]);
  assert.equal(state.casts, 0);
  assert.deepEqual(state.moves.at(-1), [0, 0]);
  assert.equal(move.knob.style.transform, 'translate(0%, 0%)');
  assert.deepEqual(controller.snapshot, { movePointer: null, lookPointer: null, firing: false, actions: [] });
  send(primary, 'pointerdown', 2);
  send(primary, 'pointerup', 2);
  assert.equal(state.casts, 1);
});

test('a pause before release cancels the charge even without a movement event', () => {
  const { primary, state } = setup();
  send(primary, 'pointerdown', 1);
  state.enabled = false;
  send(primary, 'pointerup', 1);
  assert.deepEqual(state.ends, [true]);
  assert.equal(state.casts, 0);
});

test('disabled controls cannot aim, capture, start, unlock audio or invoke utilities', () => {
  const controls = setup();
  controls.state.enabled = false;
  for (const name of ['canvas', 'move', 'aim', 'primary', 'technique', 'retrieve', 'tackle']) {
    send(controls[name], 'pointerdown', 1, 80, 50);
    send(controls[name], 'pointermove', 1, 120, 90);
    send(controls[name], 'pointerup', 1);
    assert.equal(controls[name].captures.size, 0);
  }
  assert.equal(controls.state.begins, 0);
  assert.equal(controls.state.unlocked, 0);
  assert.equal(controls.state.techniques, 0);
  assert.equal(controls.state.retrieved, 0);
  assert.equal(controls.state.opened, 0);
  assert.deepEqual(controls.state.order, []);
  assert.deepEqual(controls.state.aims, []);
});

test('right stick aims independently of movement and never triggers primary', () => {
  const { move, aim, primary, state, controller } = setup({ getDeadZone: () => 0.25 });
  send(move, 'pointerdown', 1, 86, 50);
  send(aim, 'pointerdown', 2, 20, 30);
  send(aim, 'pointermove', 2, 38, 30);
  assert.deepEqual(state.aims.at(-1), [1 / 3, 0]);
  send(primary, 'pointerdown', 3);
  assert.equal(state.begins, 0);
  send(aim, 'pointerup', 2);
  assert.equal(controller.snapshot.movePointer, 1);
  assert.deepEqual(state.aims.at(-1), [1 / 3, 0], 'release retains cast direction');
  assert.equal(aim.knob.style.transform, 'translate(0%, 0%)');
  send(primary, 'pointerdown', 3);
  assert.equal(state.begins, 1);
});

test('canvas points before charge, then reports held drags through original surface', () => {
  const { canvas, state } = setup();
  send(canvas, 'pointerdown', 7, 450, 280, { pointerType: 'mouse' });
  send(canvas, 'pointermove', 7, 451, 280, { pointerType: 'mouse' });
  assert.deepEqual(state.drags, [], 'jitter below shared threshold is ignored');
  send(canvas, 'pointermove', 7, 460, 290, { pointerType: 'mouse' });
  assert.deepEqual(state.order, [['point', 450, 280], 'begin']);
  assert.deepEqual(state.drags, [[10, 10, 'canvas']]);
  send(canvas, 'pointerup', 7, 460, 290, { pointerType: 'mouse' });
  assert.equal(state.casts, 1);
});

test('canvas right mouse button and synthetic clicks do not cast', () => {
  const { canvas, primary, state } = setup();
  send(canvas, 'pointerdown', 1, 400, 300, { pointerType: 'mouse', button: 2 });
  send(canvas, 'pointerup', 1, 400, 300, { pointerType: 'mouse', button: 2 });
  send(canvas, 'click', 1);
  send(primary, 'click', 2);
  assert.equal(state.begins, 0);
  assert.deepEqual(state.order, []);
  assert.equal(state.casts, 0);
});

test('utility presses happen once and retrieve cancels the held primary first', () => {
  const { technique, retrieve, primary, state, controller } = setup();
  send(technique, 'pointerdown', 1);
  send(technique, 'pointerdown', 2);
  send(technique, 'click', 1);
  send(technique, 'pointerup', 1);
  assert.equal(state.techniques, 1);
  send(primary, 'pointerdown', 3);
  send(retrieve, 'pointerdown', 4);
  assert.deepEqual(state.ends, [true]);
  assert.equal(state.retrieved, 1);
  assert.equal(state.casts, 0);
  assert.equal(controller.snapshot.lookPointer, null);
  send(primary, 'pointerup', 3);
  assert.equal(state.casts, 0);
});

test('opening tackle resets every held control before the menu and closing cannot cast', () => {
  const { move, primary, tackle, state, controller } = setup();
  send(move, 'pointerdown', 1, 86, 50);
  send(primary, 'pointerdown', 2);
  send(tackle, 'pointerdown', 3);
  assert.equal(state.opened, 1);
  assert.deepEqual(state.ends, [true]);
  assert.deepEqual(state.moves.at(-1), [0, 0]);
  assert.deepEqual(controller.snapshot, { movePointer: null, lookPointer: null, firing: false, actions: [] });
  state.enabled = true;
  send(tackle, 'pointerup', 3);
  send(primary, 'pointerup', 2);
  assert.equal(state.casts, 0);
});

test('disabling during a captured drag invokes shared cancellation and clears held state', () => {
  const { canvas, state, controller } = setup();
  send(canvas, 'pointerdown', 1, 100, 100);
  state.enabled = false;
  send(canvas, 'pointermove', 1, 120, 130);
  assert.deepEqual(state.ends, [true]);
  assert.deepEqual(state.drags, []);
  assert.equal(controller.snapshot.lookPointer, null);
});

test('destroy cancels the primary and removes shared and adapter listeners', () => {
  const { primary, state, input } = setup();
  send(primary, 'pointerdown', 1);
  input.destroy();
  input.destroy();
  send(primary, 'pointerup', 1);
  send(primary, 'pointerdown', 2);
  send(primary, 'pointerup', 2);
  assert.deepEqual(state.ends, [true]);
  assert.equal(state.begins, 1);
  assert.equal(state.casts, 0);
  assert.equal([...primary.listeners.values()].reduce((total, list) => total + list.length, 0), 0);
});

test('real simulation receives a canceled charge on menu reset and a cast on deliberate release', () => {
  const game = new FishingGame({ rng: () => 0.5 });
  const primary = new Control('primary');
  const input = bindFishingInput({ game, primary });
  send(primary, 'pointerdown', 1);
  assert.equal(game.state.phase, 'casting');
  input.reset();
  send(primary, 'pointerup', 1);
  assert.equal(game.state.phase, 'ready');
  assert.equal(game.state.bobber, null);
  send(primary, 'pointerdown', 2);
  send(primary, 'pointerup', 2);
  assert.equal(game.state.phase, 'waiting');
  assert.ok(game.state.bobber);
  assert.equal(game.drainEvents().filter(event => event.type === 'cast').length, 1);
  input.destroy();
});

test('real simulation stops a held retrieve on cancellation without resetting the live cast', () => {
  const game = new FishingGame({ rng: () => 0.5 });
  const primary = new Control('primary');
  const input = bindFishingInput({ game, primary });
  send(primary, 'pointerdown', 1);
  send(primary, 'pointerup', 1);
  const bobber = game.state.bobber;
  send(primary, 'pointerdown', 2);
  assert.equal(game.state.reelHeld, true);
  send(primary, 'pointercancel', 2);
  assert.equal(game.state.reelHeld, false);
  assert.equal(game.state.phase, 'waiting');
  assert.deepEqual(game.state.bobber, bobber);
  assert.equal(game.drainEvents().filter(event => event.type === 'cast').length, 1);
  input.destroy();
});
