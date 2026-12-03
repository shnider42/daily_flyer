import test from 'node:test';
import assert from 'node:assert/strict';
import {RangeEquipment, opticalFov} from '../public/equipment.mjs';

test('hearing starts off and changes only when the hand reaches the ear', () => {
  const equipment = new RangeEquipment();
  assert.equal(equipment.snapshot.hearingProtection, false);
  assert.equal(equipment.toggleHearingProtection().ok, true);
  assert.equal(equipment.snapshot.firearmBlocked, true);
  equipment.tick(.4);
  assert.equal(equipment.snapshot.hearingProtection, false);
  equipment.tick(.2);
  assert.equal(equipment.snapshot.hearingProtection, true);
  equipment.tick(.3);
  assert.equal(equipment.snapshot.hearingOperation, null);
  assert.equal(equipment.snapshot.firearmBlocked, false);
  assert.deepEqual(equipment.drainEvents().map(event => event.type), ['hearing-start', 'hearing-contact', 'hearing-end']);
});

test('interruption keeps committed protection and cancels pending movement', () => {
  for (const [elapsed, worn] of [[.2, false], [.6, true]]) {
    const equipment = new RangeEquipment();
    equipment.toggleHearingProtection(); equipment.tick(elapsed); equipment.pause(); equipment.tick(10);
    assert.equal(equipment.snapshot.hearingProtection, worn);
    assert.equal(equipment.snapshot.hearingOperation, null);
    assert.deepEqual(equipment.drainEvents(), []);
  }
});

test('binoculars occupy the hands through both transitions and preserve continuous reversal', () => {
  const equipment = new RangeEquipment();
  equipment.setBinoculars(true); equipment.tick(.2);
  const partial = equipment.snapshot.binocularBlend;
  assert.ok(partial > 0 && partial < 1);
  assert.equal(equipment.toggleHearingProtection().ok, false);
  equipment.setBinoculars(false);
  assert.equal(equipment.snapshot.binocularBlend, partial);
  assert.equal(equipment.snapshot.firearmBlocked, true);
  equipment.tick(.6);
  assert.equal(equipment.snapshot.binocularBlend, 0);
  assert.equal(equipment.snapshot.firearmBlocked, false);
});

test('equipment timings are consistent across frame rates and zoom remains bounded', () => {
  const one = new RangeEquipment(), many = new RangeEquipment();
  one.toggleHearingProtection(); many.toggleHearingProtection();
  one.tick(1); for (let i = 0; i < 120; i++) many.tick(1 / 120);
  assert.deepEqual(one.snapshot, many.snapshot);
  one.changeZoom(100); assert.equal(one.snapshot.binocularZoom, 48);
  one.changeZoom(-100); assert.equal(one.snapshot.binocularZoom, 6);
  one.changeZoom(NaN); assert.equal(one.snapshot.binocularZoom, 6);
  assert.ok(opticalFov(76, 48) < opticalFov(76, 24));
  const halfAngle = degrees => Math.tan(degrees * Math.PI / 360);
  assert.ok(Math.abs(halfAngle(opticalFov(76, 24)) / halfAngle(opticalFov(76, 48)) - 2) < 1e-10);
  assert.ok(Math.abs(opticalFov(76, 1) - 76) < 1e-10);
});
