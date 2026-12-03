import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { WEAPONS } from '../public/content.mjs';
import { createWeaponModel } from '../public/weapons.mjs';

test('all 20 firearm models have finite bounded geometry and a forward muzzle', () => {
  assert.equal(WEAPONS.length, 20);
  for (const weapon of WEAPONS) {
    const model = createWeaponModel(weapon);
    let meshes = 0, triangles = 0;
    model.group.traverse(object => {
      if (!object.isMesh) return;
      meshes++;
      triangles += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3;
      for (const value of object.geometry.attributes.position.array) assert.ok(Number.isFinite(value), `${weapon.id} has nonfinite geometry`);
    });
    assert.ok(meshes > 5 && meshes < 60, `${weapon.id}: unexpected draw-call count ${meshes}`);
    if (['akm','mp5','fal','trg42','marlin1895'].includes(weapon.id)) assert.ok(triangles < 8500, `${weapon.id}: expanded beyond its authored geometry budget`);
    assert.equal(model.scoped, !!weapon.scope, `${weapon.id}: model and simulation disagree about its optic`);
    assert.ok(model.muzzle.position.z < -.15, `${weapon.id}: muzzle does not point forward`);
    assert.ok(Number.isFinite(model.sightHeight) && model.sightHeight > 0);
    const size = model.bounds.getSize(new THREE.Vector3());
    assert.ok(size.z > .3 && size.z < 2.5, `${weapon.id}: implausible length ${size.z}`);
    model.update(1 / 60, { cycle: .5, loading: .5, recoil: .5, condition: .7, aiming: 1, actionOpen: true, feedAttached: false });
    model.group.traverse(object => {
      for (const value of [...object.position.toArray(), ...object.quaternion.toArray()]) assert.ok(Number.isFinite(value));
    });
    model.dispose();
  }
});

test('switching away never disposes shared resources used by the next weapon', () => {
  const previous = createWeaponModel(WEAPONS.find(w => w.id === 'remington700'));
  const next = createWeaponModel(WEAPONS.find(w => w.id === 'cz457'));
  const nextResources = new Set();
  next.group.traverse(object => {
    if (!object.isMesh) return;
    nextResources.add(object.geometry);
    nextResources.add(object.material);
    for (const value of Object.values(object.material)) if (value?.isTexture) nextResources.add(value);
  });
  let disposedWhileInUse = 0;
  for (const resource of nextResources) resource.addEventListener('dispose', () => { disposedWhileInUse++; });
  previous.dispose();
  previous.dispose();
  assert.equal(disposedWhileInUse, 0);
  next.update(1 / 60, { aiming: 1, cycle: .4 });
  assert.ok(next.group.children.length > 0);
  next.dispose();
});

test('mechanism animation preserves controller transforms and persistent open/feed state', () => {
  const model = createWeaponModel(WEAPONS.find(w => w.id === 'boys'));
  model.group.position.set(.28, -.27, -.38);
  model.group.rotation.set(.03, -.1, .02);
  const beforePosition = model.group.position.clone(), beforeRotation = model.group.quaternion.clone();
  const boltRest = model.parts.bolt.position.z;
  model.update(1 / 60, { actionOpen: true, feedAttached: false, condition: .45 });
  assert.ok(model.parts.bolt.position.z > boltRest);
  assert.equal(model.parts.magazine.visible, false);
  assert.ok(model.group.position.equals(beforePosition));
  assert.ok(model.group.quaternion.equals(beforeRotation));
  assert.equal(model.adsOffset.x, -model.sightOffsetX);
  assert.ok(model.adsOffset.x > .05, 'Boys sights must clear the top magazine');
  for (let i = 0; i < 60; i++) model.update(1 / 60, { actionOpen: false, feedAttached: true });
  assert.equal(model.parts.bolt.position.z, boltRest);
  assert.equal(model.parts.magazine.visible, true);
  model.dispose();
});


test('open, hold and close stay within one mechanism stroke without reopening', () => {
  for (const [id, partName, coordinate, fullStroke] of [
    ['remington700', 'bolt', 'z', .105],
    ['glock17', 'bolt', 'z', .042],
    ['barrett', 'bolt', 'z', .065],
    ['remington870', 'pump', 'z', .13],
    ['winchester94', 'lever', 'x', -.92],
    ['red-ryder', 'lever', 'x', -.92],
    ['akm', 'bolt', 'z', .105],
    ['mp5', 'chargingHandle', 'z', .095],
    ['fal', 'chargingHandle', 'z', .105],
    ['trg42', 'bolt', 'z', .125],
    ['marlin1895', 'lever', 'x', -.92],
  ]) {
    const model = createWeaponModel(WEAPONS.find(w => w.id === id));
    const part = model.parts[partName], transform = partName === 'lever' ? part.rotation : part.position;
    const rest = transform[coordinate], progress = () => (transform[coordinate] - rest) / fullStroke;
    let previous = 0;
    // Match the controller: the timer starts at one and counts down after an
    // Open command, while the simulation immediately exposes actionOpen=true.
    for (let i = 0; i <= 60; i++) {
      model.update(1 / 60, { actionOpen: true, cycle: Math.max(0, 1 - i / 36), recoil: id === 'glock17' ? .5 : 0 });
      const current = progress();
      assert.ok(current >= previous - 1e-10, `${id}: opening reversed direction`);
      assert.ok(current <= 1 + 1e-10, `${id}: exceeded a full stroke`);
      previous = current;
    }
    assert.ok(Math.abs(progress() - 1) < 1e-8, `${id}: did not stay open`);
    // A close command uses the same root timer; it must only close, never
    // start another open/close pulse part-way through the transition.
    for (let i = 0; i <= 60; i++) {
      model.update(1 / 60, { actionOpen: false, cycle: Math.max(0, 1 - i / 36) });
      const current = progress();
      assert.ok(current <= previous + 1e-10, `${id}: closing reopened the mechanism`);
      assert.ok(current >= -1e-10, `${id}: traveled beyond closed rest`);
      previous = current;
    }
    assert.ok(Math.abs(progress()) < 1e-8, `${id}: did not return closed`);
    // A later ordinary cycle from closed still performs a complete pulse.
    model.update(1 / 60, { actionOpen: false, cycle: .5 });
    assert.ok(Math.abs(progress() - 1) < 1e-8, `${id}: ordinary cycle was suppressed`);
    model.update(1 / 60, { actionOpen: false, cycle: 0 });
    assert.ok(Math.abs(progress()) < 1e-8);
    model.dispose();
  }
});
