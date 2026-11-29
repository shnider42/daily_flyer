import test from 'node:test';
import assert from 'node:assert/strict';
import { equipmentFor, normalizeEquipment, EquipmentSelection, EquipmentWheelSteps } from '../public/equipment.mjs';
import { createGame } from '../public/sim.mjs';

const originalSquad = createGame({ seed: 41 }).squad;
const extraSquad = createGame({ seed: 42, squadRoles: ['sniper', 'heavy', 'medic', 'grenadier'] }).squad;
const actors = [...originalSquad, ...extraSquad];
const actorFor = role => structuredClone(actors.find(actor => actor.role === role));
const ids = actor => equipmentFor(actor).map(item => item.id);

test('equipment uses each actual loadout rather than soldier identity or commander status', () => {
  const basic = ['primary', 'frag', 'flashbang', 'smoke', 'medkit'];
  for (const role of ['rifleman', 'medic', 'support', 'heavy']) assert.deepEqual(ids(actorFor(role)), basic);
  assert.deepEqual(ids(actorFor('grenadier')), ['primary', 'launcher', 'frag', 'flashbang', 'smoke', 'binoculars', 'medkit']);
  assert.deepEqual(ids(actorFor('sniper')), ['primary', 'frag', 'flashbang', 'smoke', 'scope', 'medkit']);
  const grenadier = actorFor('grenadier'); grenadier.name = 'Hale'; grenadier.commander = true;
  assert.ok(ids(grenadier).includes('launcher'));
  assert.ok(ids(grenadier).includes('binoculars'));
  const heavy = actorFor('heavy'); heavy.name = 'Mercer'; heavy.commander = false;
  assert.ok(!ids(heavy).includes('launcher'));
  for (const actor of actors) for (const unsupported of ['rocket', 'sidearm', 'flare']) assert.ok(!ids(actor).includes(unsupported));
  assert.deepEqual(equipmentFor(null), []);
});

test('stock and firearm descriptions come from the actor without refilling or mutating inventory', () => {
  for (const actor of actors) {
    const before = structuredClone(actor), entries = equipmentFor(actor);
    const primary = entries.find(item => item.id === 'primary');
    assert.equal(primary.quantity, actor.ammo); assert.equal(primary.reserve, actor.reserve);
    assert.equal(entries.find(item => item.id === 'medkit').quantity, actor.medkits);
    for (const entry of entries.filter(item => item.inventory)) assert.equal(entry.quantity, actor[entry.inventory]);
    assert.deepEqual(actor, before);
  }
  assert.equal(equipmentFor(actorFor('grenadier'))[0].label, 'Carbine');
  assert.equal(equipmentFor(actorFor('medic'))[0].label, 'Carbine');
  assert.equal(equipmentFor(actorFor('support'))[0].label, 'M249 SAW');
  const empty = actorFor('rifleman'); empty.ammo = 0; empty.reserve = 0; empty.frags = 0; empty.flashbangs = NaN; empty.smokes = -3;
  const entries = equipmentFor(empty);
  assert.equal(entries[0].available, true, 'the primary remains selectable when empty');
  for (const id of ['frag', 'flashbang', 'smoke']) {
    const item = entries.find(entry => entry.id === id);
    assert.equal(item.quantity, 0); assert.equal(item.available, false); assert.equal(item.detail, 'Empty');
  }
});

test('normalization retains owned empty items and only unsupported selections fall back to the primary', () => {
  const actor = actorFor('grenadier'); actor.frags = 0; actor.grenades = 0;
  assert.equal(normalizeEquipment(actor, 'frag'), 'frag');
  assert.equal(normalizeEquipment(actor, 'launcher'), 'launcher');
  assert.equal(normalizeEquipment(actor, 'rocket'), 'primary');
  assert.equal(normalizeEquipment(actorFor('rifleman'), 'launcher'), 'primary');
  assert.equal(normalizeEquipment(actorFor('rifleman'), 'scope'), 'primary');
  assert.equal(normalizeEquipment(actor, null), 'primary');
});

test('holding and cycling previews gear with bidirectional wrap, and commit only returns a choice', () => {
  const actor = actorFor('grenadier'), before = structuredClone(actor), selector = new EquipmentSelection();
  assert.equal(selector.begin(actor, 'primary'), true);
  assert.equal(selector.cycle(actor, 1), 'launcher');
  assert.equal(selector.begin(actor, 'primary'), false, 'keyboard repeat cannot restart the selector');
  assert.equal(selector.highlightedId, 'launcher');
  assert.equal(selector.cycle(actor, -2), 'medkit');
  assert.equal(selector.cycle(actor, 7), 'medkit', 'full turns wrap');
  assert.equal(selector.cycle(actor, -7000001), 'binoculars', 'large step counts stay bounded by the item list');
  assert.equal(selector.commit(actor), 'binoculars');
  assert.equal(selector.active, false);
  assert.deepEqual(actor, before, 'previewing and committing never use ammunition or supplies');
  assert.equal(selector.commit(actor), null, 'release cannot commit twice');
});

test('cycling skips empty supplies but leaves their entries visible and respects an empty starting selection', () => {
  const actor = actorFor('grenadier'); actor.grenades = 0; actor.frags = 0; actor.flashbangs = 0; actor.smokes = 0; actor.medkits = 0;
  assert.equal(equipmentFor(actor).length, 7);
  const selector = new EquipmentSelection(); selector.begin(actor, 'primary');
  assert.equal(selector.cycle(actor, 1), 'binoculars');
  assert.equal(selector.cycle(actor, 1), 'primary');
  assert.equal(selector.cycle(actor, -1), 'binoculars');
  selector.cancel(); selector.begin(actor, 'frag');
  assert.equal(selector.highlightedId, 'frag', 'opening does not silently equip another item');
  assert.equal(selector.cycle(actor, 1), 'binoculars');
  selector.cancel(); selector.begin(actor, 'frag');
  assert.equal(selector.cycle(actor, -1), 'primary');
});

test('depletion during selection preserves the original item instead of selecting another explosive', () => {
  const actor = actorFor('grenadier'), selector = new EquipmentSelection();
  selector.begin(actor, 'primary'); assert.equal(selector.cycle(actor, 2), 'frag');
  actor.frags = 0;
  assert.equal(selector.commit(actor), 'primary');
  selector.begin(actor, 'frag');
  assert.equal(selector.commit(actor), 'frag', 'an already equipped empty grenade remains inert until the player changes it');
  selector.begin(actor, 'frag'); assert.equal(selector.cycle(actor, 1), 'flashbang');
  actor.flashbangs = 0;
  assert.equal(selector.commit(actor), 'frag', 'failed preview returns the original selection, never the next available explosive');
});

test('cancellation, actor changes, role changes and casualties cannot commit a stale pending choice', () => {
  const actor = actorFor('grenadier'), selector = new EquipmentSelection();
  selector.begin(actor); selector.cycle(actor, 1); selector.cancel();
  assert.equal(selector.commit(actor), null);
  for (const changed of [{ ...actor, id: actor.id + 99 }, { ...actor, role: 'rifleman' }, { ...actor, alive: false }, { ...actor, downed: true }, null]) {
    selector.begin(actor); selector.cycle(actor, 1);
    assert.equal(selector.validFor(changed), false);
    assert.equal(selector.commit(changed), null);
    assert.equal(selector.active, false);
  }
  selector.begin(actor); selector.cycle(actor, 1);
  assert.equal(selector.cycle({ ...actor, role: 'sniper' }, 1), null);
  assert.equal(selector.active, false);
  assert.equal(selector.begin({ ...actor, downed: true }), false);
});

test('equipment wheel normalizes notches across devices and accumulates fine gestures without zoom semantics', () => {
  for (const [deltaMode, amount] of [[0, 100], [1, 3], [2, 1]]) {
    const wheel = new EquipmentWheelSteps();
    assert.equal(wheel.apply({ deltaY: amount, deltaMode }), 1);
    assert.equal(wheel.apply({ deltaY: -amount, deltaMode }), -1);
  }
  const wheel = new EquipmentWheelSteps();
  for (let i = 0; i < 9; i++) assert.equal(wheel.apply({ deltaY: 10, timeStamp: i * 10 }), 0);
  assert.equal(wheel.apply({ deltaY: 10, timeStamp: 90 }), 1);
  assert.equal(wheel.apply({ deltaY: -10000, timeStamp: 100 }), -6, 'a single extreme event is bounded');
  assert.equal(wheel.apply({ deltaY: 100, timeStamp: 110 }), 1, 'reversing responds immediately');
  assert.equal(wheel.apply({ deltaY: 100, shiftKey: true }), 1, 'sprinting does not disable selection');
});

test('equipment wheel fractions reset on direction changes, idle, cancellation and unhandled browser gestures', () => {
  const wheel = new EquipmentWheelSteps();
  assert.equal(wheel.apply({ deltaY: 90, timeStamp: 0 }), 0);
  assert.equal(wheel.apply({ deltaY: 20, timeStamp: 300 }), 0);
  assert.equal(wheel.apply({ deltaY: -90, timeStamp: 310 }), 0);
  assert.equal(wheel.apply({ deltaY: -10, timeStamp: 320 }), -1);
  wheel.apply({ deltaY: 90, timeStamp: 330 }); wheel.reset();
  assert.equal(wheel.apply({ deltaY: 20, timeStamp: 340 }), 0);
  for (const excluded of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { defaultPrevented: true }, { deltaX: 200 }, { deltaY: 0 }, { deltaY: NaN }, { deltaY: Infinity }, { deltaMode: 7 }]) {
    wheel.apply({ deltaY: 90 });
    assert.equal(wheel.apply({ deltaY: 100, ...excluded }), null);
    assert.equal(wheel.apply({ deltaY: 20 }), 0);
    wheel.reset();
  }
  assert.equal(wheel.apply(null), null);
});
