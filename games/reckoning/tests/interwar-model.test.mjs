import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CivilianWorld, INTERWAR_MAP, INTERWAR_CHECKPOINT_VERSION,
  normalizeInterwarCheckpoint, isInterwarWalkable, repairConnections, repairIsConnected,
} from '../public/interwar-model.mjs';

const solved = [2, 0, 0, 3, 1];
const copy = value => JSON.parse(JSON.stringify(value));

function walkTo(world, point) {
  assert.equal(world.setDestination(point), true, `Route must reach ${JSON.stringify(point)}`);
  for (let frame = 0; frame < 2000; frame++) {
    world.update(1 / 60);
    const state = world.snapshot();
    assert.equal(world.isWalkable(state.player.x, state.player.y), true, 'Every movement step must remain clear of walls and furniture');
    if (!state.destination) {
      assert.ok(Math.hypot(state.player.x - point.x, state.player.y - point.y) < 2.1, 'A finished route reaches the destination');
      return;
    }
  }
  assert.fail('Navigation did not reach its destination');
}

function visit(world, key) {
  const point = INTERWAR_MAP.points[key];
  walkTo(world, point);
  assert.equal(world.interact(point.id), true, `${key} must be usable nearby`);
}

function beginRepair(world) {
  visit(world, 'workOrder'); assert.equal(world.choose('take-order'), true);
  visit(world, 'kit');
  assert.deepEqual(world.snapshot().inventory, ['Repair order', 'Tool roll']);
  visit(world, 'customer'); assert.equal(world.choose('inspect-lamp'), true);
  visit(world, 'lamp');
  assert.equal(world.snapshot().phase, 'repair');
}

function connectRepair(world) {
  solved.forEach((rotation, index) => {
    while (world.snapshot().repair.tiles[index].rotation !== rotation) assert.equal(world.rotateRepair(index), true);
  });
  assert.equal(world.snapshot().repair.connected, true);
}

function finishFirstVisit(world) {
  visit(world, 'ledger');
  assert.match(world.snapshot().dialogue.title, /1926/);
  assert.equal(world.choose('visit-1930'), true);
  assert.equal(world.snapshot().year, 1930);
  assert.match(world.snapshot().dialogue.title, /1930/);
  assert.equal(world.choose('begin-revisit'), true);
}

function finishRevisit(world) {
  visit(world, 'customer');
  assert.match(world.snapshot().dialogue.text, /still working/);
  assert.equal(world.choose('leave-appointment-open'), true);
  visit(world, 'ledger');
  assert.equal(world.choose('finish-visit'), true);
  assert.equal(world.snapshot().complete, true);
}

for (const variant of ['quiet', 'answered', 'ignored', 'declined']) {
  test(`complete civilian cycle: ${variant} visit, paid repair, dated postponement`, () => {
    const events = [];
    const completions = [];
    const world = new CivilianWorld({ seed: variant === 'quiet' ? 1926 : 1927, onEvent: event => events.push(event), onComplete: state => completions.push(state) });
    assert.equal(world.snapshot().year, 1926);
    assert.equal(world.snapshot().npcs.some(npc => npc.id === 'delivery'), false, 'An interruption is not advertised before it happens');
    beginRepair(world);
    assert.equal(world.finishRepair(), false, 'An incomplete connection cannot light the lamp');
    connectRepair(world);
    assert.equal(world.snapshot().lampOn, false, 'The completed board remains visible before the explicit switch action');
    assert.equal(world.finishRepair(), true);
    assert.equal(world.snapshot().lampOn, true);
    assert.equal(world.snapshot().paymentRecorded, true);
    assert.equal(world.choose('leave-customer'), true);
    if (variant === 'answered' || variant === 'declined') {
      visit(world, 'delivery');
      assert.equal(world.choose(variant === 'answered' ? 'answer-delivery' : 'leave-delivery'), true);
      assert.equal(world.snapshot().npcs.some(npc => npc.id === 'delivery'), false);
    }
    finishFirstVisit(world);
    assert.equal(world.snapshot().lampOn, true, 'The 1926 repair remains visible in the same room in 1930');
    finishRevisit(world);
    assert.equal(completions.length, 1);
    assert.equal(events.filter(event => event.type === 'repair-complete').length, 1);
    assert.equal(events.filter(event => event.type === 'knock').length, variant === 'quiet' ? 0 : 1);
    assert.equal(events.filter(event => event.type === 'year-transition').length, 1);
    assert.equal(events.filter(event => event.type === 'episode-complete').length, 1);
    assert.equal(world.choose('finish-visit'), false);
    assert.equal(world.finishRepair(), false);
    assert.equal(completions.length, 1, 'Completion is idempotent');
    assert.equal(Object.hasOwn(completions[0], 'flags'), false);
    assert.equal(Object.hasOwn(completions[0], 'verifyNews'), false);
  });
}

test('the spatial repair requires reciprocal connections, both terminals, and all five links', () => {
  assert.deepEqual(repairConnections('elbow', 0), ['N', 'E']);
  assert.deepEqual(repairConnections('elbow', 2), ['S', 'W']);
  assert.deepEqual(repairConnections('straight', 1), ['S', 'N']);
  assert.equal(repairIsConnected(solved), true);
  assert.equal(repairIsConnected([2, 0, 2, 3, 1]), true, 'A straight link also connects after a half turn');
  assert.equal(repairIsConnected([0, 2, 1, 1, 3]), false);
  for (const index of [0, 1, 3, 4]) {
    const broken = [...solved]; broken[index] = (broken[index] + 1) % 4;
    assert.equal(repairIsConnected(broken), false, `Broken elbow ${index} cannot connect`);
  }
  assert.equal(repairIsConnected([2, 0, 1, 3, 1]), false);
  assert.equal(repairIsConnected([]), false);
  assert.equal(repairIsConnected([2, 0, NaN, 3, 1]), false);
});

test('every authored interaction point and both room doorways are reachable from the shared street', () => {
  const world = new CivilianWorld();
  for (const point of Object.values(INTERWAR_MAP.points)) assert.equal(isInterwarWalkable(point.x, point.y), true);
  walkTo(world, { x: 830, y: 850 });
  for (const key of ['lamp', 'notice', 'workOrder', 'customer', 'kit', 'ledger']) walkTo(world, INTERWAR_MAP.points[key]);
  assert.equal(world.setDestination({ x: 800, y: 200 }), false, 'Closed facades are not destinations');
  assert.equal(world.setDestination({ x: 180, y: 370 }), false, 'A workbench is not walkable');
});

test('movement stays bounded, slides along solid walls, and diagonal input is normalized', () => {
  const base = new CivilianWorld().serialize();
  const world = new CivilianWorld({ checkpoint: { ...base, player: { x: 500, y: 450, facing: 0 } } });
  for (let i = 0; i < 100; i++) world.update(0.1, { moveX: 1, moveY: 0 });
  assert.ok(world.snapshot().player.x <= 532.01, 'The eastern wall stops the player before the doorway');
  assert.equal(world.isWalkable(world.snapshot().player.x, world.snapshot().player.y), true);
  const before = copy(world.snapshot().player);
  for (const dt of [NaN, Infinity, -1, 0]) world.update(dt, { moveX: -1 });
  assert.equal(world.snapshot().player.x, before.x);
  world.update(1000, { moveX: -1 });
  assert.ok(before.x - world.snapshot().player.x <= 19.01, 'Long interruptions cannot tunnel or leap across the map');
  const straight = new CivilianWorld(); const diagonal = new CivilianWorld();
  straight.update(0.1, { moveX: 1 }); diagonal.update(0.1, { moveX: 1, moveY: -1 });
  const displacement = player => Math.hypot(player.x - 250, player.y - 520);
  assert.ok(Math.abs(displacement(straight.snapshot().player) - displacement(diagonal.snapshot().player)) < 0.001);
});

test('interactions require proximity and cannot reach through physical objects', () => {
  const world = new CivilianWorld();
  assert.equal(world.interact('customer'), false);
  assert.equal(world.interact('work-order'), false, 'The initial order is deliberately a short walk away');
  const blocked = new CivilianWorld({ checkpoint: { ...world.serialize(), phase: 'inspect', player: { x: 1572, y: 430, facing: 0 } } });
  const lamp = INTERWAR_MAP.points.lamp;
  assert.ok(Math.hypot(lamp.x - 1572, lamp.y - 430) < 70);
  assert.equal(blocked.interact('lamp'), false, 'The table blocks a short interaction ray');
  walkTo(blocked, lamp);
  assert.equal(blocked.interact('lamp'), true);
});

test('dialogue, repair, and pause freeze movement and clear a pending walking route', () => {
  const world = new CivilianWorld();
  visit(world, 'workOrder');
  const frozen = copy(world.snapshot().player);
  world.update(1, { moveX: 1, moveY: 1 });
  assert.equal(world.snapshot().player.x, frozen.x); assert.equal(world.snapshot().player.y, frozen.y);
  assert.equal(world.setDestination(INTERWAR_MAP.points.kit), false);
  world.setPaused(true);
  assert.equal(world.choose('take-order'), false, 'Pause prevents action as well as movement');
  world.setPaused(false); assert.equal(world.choose('take-order'), true);
  assert.equal(world.setDestination(INTERWAR_MAP.points.kit), true);
  world.setPaused(true); world.setPaused(false);
  world.update(0.1); assert.equal(world.snapshot().destination, null);
  visit(world, 'kit'); visit(world, 'customer'); world.choose('inspect-lamp'); visit(world, 'lamp');
  const atLamp = copy(world.snapshot().player);
  world.update(0.1, { moveX: -1 });
  assert.equal(world.snapshot().player.x, atLamp.x);
  world.setPaused(true); assert.equal(world.rotateRepair(0), false); assert.equal(world.closeRepair(), false);
  world.setPaused(false); assert.equal(world.closeRepair(), true);
  world.update(0.1, { moveX: -1 }); assert.ok(world.snapshot().player.x < atLamp.x);
});

test('partial and connected repair checkpoints restore without replaying payment or events', () => {
  const original = new CivilianWorld({ seed: 1927 });
  beginRepair(original); original.rotateRepair(0);
  const saved = copy(original.serialize());
  const events = [];
  const restored = new CivilianWorld({ checkpoint: saved, onEvent: event => events.push(event) });
  assert.deepEqual(restored.serialize(), saved);
  assert.equal(restored.snapshot().repair.tiles[0].rotation, 1);
  assert.equal(restored.snapshot().lampOn, false);
  assert.equal(restored.resetRepair(), true);
  assert.equal(restored.snapshot().repair.tiles[0].rotation, 0);
  connectRepair(restored);
  const connected = new CivilianWorld({ checkpoint: copy(restored.serialize()), onEvent: event => events.push(event) });
  assert.equal(connected.snapshot().repair.connected, true);
  assert.equal(connected.snapshot().paymentRecorded, false);
  assert.equal(connected.finishRepair(), true);
  const eventCount = events.length;
  const paid = new CivilianWorld({ checkpoint: copy(connected.serialize()), onEvent: event => events.push(event) });
  assert.equal(paid.snapshot().paymentRecorded, true);
  assert.match(paid.snapshot().dialogue.title, /light/);
  assert.equal(paid.finishRepair(), false);
  assert.equal(events.length, eventCount, 'Rehydration does not emit reward, knock, or dialogue events');
  assert.equal(events.filter(event => event.type === 'repair-complete').length, 1);
});

test('complete checkpoints restore without callbacks and omit campaign decisions', () => {
  const calls = [];
  const seed = new CivilianWorld().serialize();
  const world = new CivilianWorld({ checkpoint: { ...seed, phase: 'complete', flags: { verifyNews: true } }, onComplete: value => calls.push(value), onEvent: value => calls.push(value), onChange: value => calls.push(value) });
  assert.equal(world.snapshot().complete, true);
  assert.deepEqual(calls, []);
  assert.equal(world.choose('finish-visit'), false); assert.equal(world.interact(), false);
  assert.equal(Object.hasOwn(world.serialize(), 'flags'), false);
});

test('checkpoint normalization rejects wrong versions and phases and sanitizes unsafe fields', () => {
  assert.equal(normalizeInterwarCheckpoint(null), null);
  assert.equal(normalizeInterwarCheckpoint({ version: 2, phase: 'order' }), null);
  assert.equal(normalizeInterwarCheckpoint({ version: 1, phase: 'arrest' }), null);
  const raw = { version: INTERWAR_CHECKPOINT_VERSION, phase: 'repair', seed: 'odd', player: { x: Infinity, y: -20, facing: NaN }, repairRotations: [9, 0, 0, 0, 0], dialogueId: '__proto__', repairOpen: true, flags: { verifyNews: true } };
  const safe = normalizeInterwarCheckpoint(raw);
  assert.deepEqual(safe.player, { ...INTERWAR_MAP.points.spawn, facing: 0 });
  assert.deepEqual(safe.repairRotations, [0, 2, 1, 1, 3]);
  assert.equal(safe.seed, 1926); assert.equal(safe.dialogueId, null); assert.equal(safe.repairOpen, true);
  assert.equal(Object.hasOwn(safe, 'flags'), false);
  const inconsistent = normalizeInterwarCheckpoint({ ...safe, phase: 'kit', dialogueId: 'ledger1930', repairOpen: true, deliveryAnswered: true });
  assert.equal(inconsistent.dialogueId, null); assert.equal(inconsistent.repairOpen, false); assert.equal(inconsistent.deliveryAnswered, false);
  assert.deepEqual(normalizeInterwarCheckpoint(copy(safe)), safe, 'Normalization is stable');
});

test('snapshot and serialized nested objects cannot mutate the live simulation', () => {
  const world = new CivilianWorld();
  const saved = world.serialize(); saved.player.x = 9999; saved.repairRotations[0] = 3;
  const snapshot = world.snapshot(); snapshot.player.x = 9999; snapshot.targets[0].x = 9999;
  assert.equal(world.snapshot().player.x, 250);
  assert.equal(world.serialize().repairRotations[0], 0);
  assert.equal(INTERWAR_MAP.points.workOrder.x, 185);
});

test('movement checkpoint callbacks are throttled while task changes save immediately', () => {
  const changes = [];
  const world = new CivilianWorld({ onChange: value => changes.push(value) });
  for (let i = 0; i < 20; i++) world.update(0.02, { moveX: 1 });
  assert.equal(changes.length, 0);
  world.setPaused(true); assert.equal(changes.length, 1, 'Pause flushes a changed position');
  world.setPaused(false);
  visit(world, 'workOrder');
  assert.equal(changes.at(-1).dialogueId, 'order');
  world.choose('take-order'); assert.equal(changes.at(-1).phase, 'kit');
});
