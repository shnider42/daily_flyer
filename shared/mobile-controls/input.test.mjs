import test from 'node:test';
import assert from 'node:assert/strict';
import { TouchController } from './input.mjs';

class Control extends EventTarget {
  constructor(bounds = { left: 0, top: 0, width: 100, height: 100 }) {
    super();
    this.bounds = bounds;
    this.captures = new Set();
    this.classes = new Set();
    this.classList = {
      add: value => this.classes.add(value),
      remove: value => this.classes.delete(value),
      contains: value => this.classes.has(value),
    };
  }
  getBoundingClientRect() { return this.bounds; }
  setPointerCapture(id) { this.captures.add(id); }
  releasePointerCapture(id) {
    if (this.captures.delete(id)) send(this, 'lostpointercapture', id);
  }
}

function send(element, type, pointerId = 1, clientX = 50, clientY = 50, extra = {}) {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { pointerId, clientX, clientY, pointerType: 'touch', button: 0, ...extra });
  element.dispatchEvent(event);
  return event;
}

function setup(options = {}) {
  const state = { enabled: true, move: [], look: [], actions: [], holds: [], unlocked: 0, positions: [] };
  const controller = new TouchController({
    enabled: () => state.enabled,
    onMove: (x, y) => state.move.push([x, y]),
    onLook: (x, y) => state.look.push([x, y]),
    onAction: action => state.actions.push(action),
    onHold: (action, value) => state.holds.push([action, value]),
    onUnlock: () => state.unlocked++,
    ...options,
  });
  const move = new Control(), look = new Control(), fire = new Control(), action = new Control();
  controller.bindMove(move, { onPosition: (x, y) => state.positions.push(['move', x, y]) });
  controller.bindLook(look, { onPosition: (x, y) => state.positions.push(['look', x, y]) });
  controller.bindLook(fire, { fire: true, onPosition: (x, y) => state.positions.push(['fire', x, y]) });
  controller.bindAction(action, 'aim');
  return { controller, state, move, look, fire, action };
}

test('two thumbs can move and intentionally fire while dragging the aim', () => {
  const { state, move, fire, controller } = setup();
  send(move, 'pointerdown', 10, 86, 50);
  send(fire, 'pointerdown', 20, 200, 200);
  send(fire, 'pointermove', 20, 212, 194);
  assert.deepEqual(state.move.at(-1), [1, 0]);
  assert.deepEqual(state.actions, ['fire']);
  assert.deepEqual(state.holds, [['fire', true]]);
  assert.deepEqual(state.look, [[12, -6]]);
  assert.deepEqual(controller.snapshot, { movePointer: 10, lookPointer: 20, firing: true, actions: [] });
  send(fire, 'pointerup', 20);
  assert.equal(controller.snapshot.movePointer, 10);
  assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
  assert.equal(move.classList.contains('pressed'), true);
});

test('ordinary look never fires; drag is real CSS displacement after initial jitter', () => {
  const { look, state } = setup({ getLookThreshold: () => 3 });
  send(look, 'pointerdown', 1, 120, 80);
  send(look, 'pointermove', 1, 121, 81);
  assert.deepEqual(state.look, []);
  send(look, 'pointermove', 1, 124, 80);
  send(look, 'pointermove', 1, 124.5, 79.5);
  assert.deepEqual(state.look, [[4, 0], [0.5, -0.5]]);
  assert.deepEqual(state.actions, []);
  assert.deepEqual(state.holds, []);
});

test('look and fire share an owner; a second pointer cannot steal or fire', () => {
  const { look, fire, state, controller } = setup();
  send(look, 'pointerdown', 1);
  send(fire, 'pointerdown', 2);
  send(look, 'pointerdown', 3);
  send(fire, 'pointermove', 2, 90, 90);
  send(look, 'pointermove', 3, 90, 90);
  send(look, 'pointermove', 1, 60, 50);
  assert.deepEqual(state.look, [[10, 0]]);
  assert.deepEqual(state.actions, []);
  assert.equal(controller.snapshot.lookPointer, 1);
  assert.equal(fire.captures.size, 0);
});

test('movement ownership survives a second contact and unrelated releases', () => {
  const { move, controller, state } = setup();
  send(move, 'pointerdown', 1, 86, 50);
  send(move, 'pointerdown', 2, 14, 50);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) send(move, type, 2);
  assert.equal(controller.snapshot.movePointer, 1);
  assert.deepEqual(state.move.at(-1), [1, 0]);
  send(move, 'pointermove', 1, 14, 50);
  assert.deepEqual(state.move.at(-1), [-1, 0]);
});

test('unrelated releases cannot stop held fire or an action button', () => {
  const { fire, action, controller, state } = setup();
  send(fire, 'pointerdown', 1);
  send(action, 'pointerdown', 2);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    send(fire, type, 3);
    send(action, type, 3);
  }
  assert.equal(controller.snapshot.firing, true);
  assert.deepEqual(controller.snapshot.actions, [{ pointerId: 2, action: 'aim' }]);
  assert.deepEqual(state.holds, [['fire', true]]);
});

for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  test(`${end} clears the owning fire gesture once and rejects stale motion`, () => {
    const { fire, state, controller } = setup();
    send(fire, 'pointerdown', 1);
    send(fire, end, 1);
    send(fire, 'pointermove', 1, 100, 100);
    send(fire, 'pointerup', 1);
    assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
    assert.deepEqual(state.look, []);
    assert.equal(controller.snapshot.lookPointer, null);
    assert.equal(fire.classList.contains('pressed'), false);
    assert.equal(fire.captures.size, 0);
    assert.deepEqual(state.positions.at(-1), ['fire', 0, 0]);
  });
}

test('reset clears all captures, holds, visuals, and ownership without stale input', () => {
  const { move, fire, action, state, controller } = setup();
  send(move, 'pointerdown', 1, 86, 50);
  send(fire, 'pointerdown', 2);
  send(action, 'pointerdown', 3);
  controller.reset();
  controller.reset();
  send(move, 'pointermove', 1, 14, 50);
  send(fire, 'pointermove', 2, 100, 100);
  assert.deepEqual(state.move.at(-1), [0, 0]);
  assert.deepEqual(state.look, []);
  assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
  assert.deepEqual(controller.snapshot, { movePointer: null, lookPointer: null, firing: false, actions: [] });
  for (const control of [move, fire, action]) {
    assert.equal(control.captures.size, 0);
    assert.equal(control.classList.contains('pressed'), false);
  }
});

test('actions invoke once per press, ignore synthetic click, and allow a fresh press', () => {
  const { action, state } = setup();
  send(action, 'pointerdown', 1);
  send(action, 'pointerdown', 1);
  send(action, 'pointerdown', 2);
  send(action, 'click', 1);
  assert.deepEqual(state.actions, ['aim']);
  send(action, 'pointerup', 1);
  send(action, 'click', 1);
  send(action, 'pointerdown', 2);
  assert.deepEqual(state.actions, ['aim', 'aim']);
});

test('disabled controls do not capture, move, fire, unlock audio, or invoke actions', () => {
  const { move, look, fire, action, state, controller } = setup();
  state.enabled = false;
  for (const [id, control] of [move, look, fire, action].entries()) {
    send(control, 'pointerdown', id + 1, 100, 100);
    send(control, 'pointermove', id + 1, 150, 150);
    assert.equal(control.captures.size, 0);
  }
  assert.deepEqual(state.move, []);
  assert.deepEqual(state.look, []);
  assert.deepEqual(state.actions, []);
  assert.deepEqual(state.holds, []);
  assert.equal(state.unlocked, 0);
  assert.equal(controller.snapshot.lookPointer, null);
});

test('disabling during a gesture clears every gesture on the next movement', () => {
  const { move, fire, state, controller } = setup();
  send(move, 'pointerdown', 1, 86, 50);
  send(fire, 'pointerdown', 2);
  state.enabled = false;
  send(fire, 'pointermove', 2, 100, 100);
  assert.deepEqual(state.look, []);
  assert.deepEqual(state.move.at(-1), [0, 0]);
  assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
  assert.equal(controller.snapshot.movePointer, null);
});

test('movement has a configurable radial dead zone and bounded diagonal magnitude', () => {
  const { move, state } = setup({ getDeadZone: () => 0.25 });
  send(move, 'pointerdown', 1, 54, 54);
  assert.deepEqual(state.move.at(-1), [0, 0]);
  send(move, 'pointermove', 1, 68, 50);
  assert.ok(Math.abs(state.move.at(-1)[0] - 1 / 3) < 1e-12);
  send(move, 'pointermove', 1, 150, 150);
  assert.ok(Math.abs(Math.hypot(...state.move.at(-1)) - 1) < 1e-12);
});

test('one pointer cannot own two different controls', () => {
  const { move, fire, action, state, controller } = setup();
  send(move, 'pointerdown', 1);
  send(fire, 'pointerdown', 1);
  send(action, 'pointerdown', 1);
  assert.equal(controller.snapshot.lookPointer, null);
  assert.deepEqual(state.actions, []);
});

test('custom held gestures retain starting context and release only their owner', () => {
  const controller = new TouchController();
  const button = new Control(), events = [];
  let context = 'player:4:attack';
  controller.bindGesture(button, {
    getContext: () => context,
    onStart: (_e, value) => events.push(['start', value]),
    onMove: (_e, value) => events.push(['move', value]),
    onRelease: (_e, value) => events.push(['release', value]),
    onCancel: (_e, value) => events.push(['cancel', value]),
  });
  send(button, 'pointerdown', 4);
  context = 'player:7:defend';
  send(button, 'pointerdown', 5);
  send(button, 'pointermove', 5);
  send(button, 'pointercancel', 5);
  send(button, 'pointermove', 4);
  send(button, 'pointerup', 4);
  send(button, 'lostpointercapture', 4);
  assert.deepEqual(events, [
    ['start', 'player:4:attack'], ['move', 'player:4:attack'], ['release', 'player:4:attack'],
  ]);
  assert.equal(button.captures.size, 0);
  assert.equal(button.classList.contains('pressed'), false);
});

for (const end of ['pointercancel', 'lostpointercapture', 'reset', 'cancel-binding', 'disabled-up']) {
  test(`custom gesture ${end} cancels without invoking a successful release`, () => {
    let enabled = true;
    const controller = new TouchController({ enabled: () => enabled });
    const button = new Control(), events = [];
    const binding = controller.bindGesture(button, {
      onStart: () => events.push('start'),
      onRelease: () => events.push('release'),
      onCancel: () => events.push('cancel'),
    });
    send(button, 'pointerdown', 6);
    if (end === 'reset') controller.reset();
    else if (end === 'cancel-binding') binding.cancel();
    else if (end === 'disabled-up') { enabled = false; send(button, 'pointerup', 6); }
    else send(button, end, 6);
    send(button, 'pointerup', 6);
    assert.deepEqual(events, ['start', 'cancel']);
    assert.equal(button.captures.size, 0);
    assert.equal(button.classList.contains('pressed'), false);
    enabled = true;
    send(button, 'pointerdown', 7);
    send(button, 'pointerup', 7);
    assert.deepEqual(events, ['start', 'cancel', 'start', 'release']);
  });
}

test('custom gestures share pointer ownership with movement and independent held actions', () => {
  const { controller, move, state } = setup();
  const sprint = new Control(), shot = new Control(), events = [];
  controller.bindGesture(sprint, {
    onStart: () => events.push('sprint-start'),
    onRelease: () => events.push('sprint-release'),
    onCancel: () => events.push('sprint-cancel'),
  });
  controller.bindGesture(shot, {
    onStart: () => events.push('shot-start'),
    onRelease: () => events.push('shot-release'),
  });
  send(move, 'pointerdown', 1, 86, 50);
  send(sprint, 'pointerdown', 1);
  send(sprint, 'pointerdown', 2);
  send(shot, 'pointerdown', 2);
  send(shot, 'pointerdown', 3);
  send(sprint, 'pointercancel', 3);
  send(shot, 'pointerup', 3);
  assert.deepEqual(events, ['sprint-start', 'shot-start', 'shot-release']);
  assert.deepEqual(state.move.at(-1), [1, 0]);
  assert.equal(move.classList.contains('pressed'), true);
  assert.equal(sprint.classList.contains('pressed'), true);
  send(sprint, 'pointercancel', 2);
  assert.equal(events.at(-1), 'sprint-cancel');
});

test('opt-in assistive clicks complete once and pointer compatibility clicks never duplicate', () => {
  const controller = new TouchController(), button = new Control(), events = [];
  controller.bindGesture(button, {
    assistiveClick: true,
    onStart: () => events.push('start'),
    onRelease: () => events.push('release'),
  });
  send(button, 'pointerdown', 1);
  send(button, 'click', 1, 50, 50, { detail: 0, pointerType: '' });
  send(button, 'pointerup', 1);
  send(button, 'click', 1, 50, 50, { detail: 1, pointerType: 'touch' });
  send(button, 'click', 1, 50, 50, { detail: 0, pointerType: 'touch' });
  assert.deepEqual(events, ['start', 'release']);
  send(button, 'click', -1, 50, 50, { detail: 0, pointerType: '' });
  assert.deepEqual(events, ['start', 'release', 'start', 'release']);
  assert.equal(button.captures.size, 0);
});

test('destroy releases active gestures and removes all listeners', () => {
  const { fire, state, controller } = setup();
  send(fire, 'pointerdown', 1);
  controller.destroy();
  send(fire, 'pointerdown', 2);
  send(fire, 'pointermove', 2, 100, 100);
  assert.deepEqual(state.actions, ['fire']);
  assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
  assert.deepEqual(state.look, []);
  assert.throws(() => controller.bindAction(new Control(), 'cycle'), /destroyed/);
});

test('aim stick uses a floating contact origin and retains its vector without look events', () => {
  const { controller, state } = setup({ getDeadZone: () => 0.25 });
  const aim = new Control(), vectors = [], positions = [];
  controller.bindAim(aim, {
    onVector: (x, y) => vectors.push([x, y]),
    onPosition: (x, y) => positions.push([x, y]),
  });
  send(aim, 'pointerdown', 4, 20, 30);
  assert.deepEqual(vectors.at(-1), [0, 0]);
  send(aim, 'pointermove', 4, 24, 34);
  assert.deepEqual(vectors.at(-1), [0, 0]);
  send(aim, 'pointermove', 4, 38, 30);
  assert.ok(Math.abs(vectors.at(-1)[0] - 1 / 3) < 1e-12);
  assert.equal(vectors.at(-1)[1], 0);
  assert.deepEqual(positions.at(-1), vectors.at(-1));
  assert.equal(controller.snapshot.lookPointer, 4);
  // A stationary thumb emits no per-frame look delta; the host retains the last vector.
  send(aim, 'click', 4);
  assert.equal(vectors.length, 3);
  assert.deepEqual(state.look, []);
  assert.deepEqual(state.actions, []);
  assert.deepEqual(state.holds, []);
});

test('aim, free look drag, and fire drag share one global right-thumb owner', () => {
  const { controller, look, fire, state } = setup();
  const aim = new Control(), vectors = [];
  controller.bindAim(aim, { onVector: (x, y) => vectors.push([x, y]) });
  send(aim, 'pointerdown', 1, 20, 20);
  send(look, 'pointerdown', 2);
  send(fire, 'pointerdown', 3);
  send(aim, 'pointerdown', 4, 80, 80);
  send(aim, 'pointerup', 4);
  send(aim, 'pointermove', 1, 56, 20);
  assert.deepEqual(vectors.at(-1), [1, 0]);
  assert.equal(controller.snapshot.lookPointer, 1);
  assert.deepEqual(state.actions, []);
  send(aim, 'pointercancel', 1);
  assert.deepEqual(vectors.at(-1), [0, 0]);
  send(fire, 'pointerdown', 3);
  send(aim, 'pointerdown', 4);
  assert.equal(controller.snapshot.lookPointer, 3);
  assert.deepEqual(state.actions, ['fire']);
});

test('reset releases a held aim vector and permits a new fire or look owner', () => {
  const { controller, fire, look, state } = setup();
  const aim = new Control(), vectors = [], positions = [];
  controller.bindAim(aim, {
    onVector: (x, y) => vectors.push([x, y]),
    onPosition: (x, y) => positions.push([x, y]),
  });
  send(aim, 'pointerdown', 1);
  send(aim, 'pointermove', 1, 100, 100);
  controller.reset();
  assert.deepEqual(vectors.at(-1), [0, 0]);
  assert.deepEqual(positions.at(-1), [0, 0]);
  assert.equal(aim.captures.size, 0);
  assert.equal(aim.classList.contains('pressed'), false);
  send(aim, 'pointermove', 1, 200, 200);
  assert.deepEqual(vectors.at(-1), [0, 0]);
  send(fire, 'pointerdown', 2);
  controller.reset();
  send(look, 'pointerdown', 3);
  send(look, 'pointermove', 3, 60, 50);
  assert.deepEqual(state.holds, [['fire', true], ['fire', false]]);
  assert.deepEqual(state.look, [[10, 0]]);
  assert.equal(controller.snapshot.lookPointer, 3);
});

test('movement and aiming can use independent dead zones', () => {
  const { controller, move, state } = setup({ getDeadZone: kind => kind === 'aim' ? 0.5 : 0.1 });
  const aim = new Control(), vectors = [];
  controller.bindAim(aim, { onVector: (x, y) => vectors.push([x, y]) });
  send(move, 'pointerdown', 1, 60, 50);
  send(aim, 'pointerdown', 2, 50, 50);
  send(aim, 'pointermove', 2, 60, 50);
  assert.ok(state.move.at(-1)[0] > 0);
  assert.deepEqual(vectors.at(-1), [0, 0]);
});
