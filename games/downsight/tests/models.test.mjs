import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { WEAPONS } from '../public/content.mjs';
import { createWeaponModel } from '../public/weapons.mjs';

test('all 25 firearm models have finite bounded geometry and a forward muzzle', () => {
  assert.equal(WEAPONS.length, 25);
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
    if (['akm','mp5','fal','trg42','marlin1895','lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic'].includes(weapon.id)) assert.ok(triangles < 8500, `${weapon.id}: expanded beyond its authored geometry budget`);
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


test('two new real bores exceed the prior .75 caliber maximum and three additions identify their fiction', () => {
  const additions = WEAPONS.slice(-5);
  assert.deepEqual(additions.map(w => w.id), ['lahti-l39','xm109','kestrel-coil','helios-plasma','vesper-sonic']);
  const real = additions.filter(w => !w.fictional), fictional = additions.filter(w => w.fictional);
  assert.equal(real.length, 2); assert.equal(fictional.length, 3);
  for (const w of real) assert.ok(w.boreMm > .75 * 25.4, `${w.id} did not exceed the old maximum bore`);
  assert.deepEqual(fictional.map(w => w.energyMode), ['coil','plasma','sonic']);
  for (const w of fictional) { assert.match(w.description, /original fictional/); assert.match(w.caliber, /fictional/); }
});

test('powered models have bespoke emitter geometry and a bounded firing response that returns to rest', () => {
  const signatures = new Set();
  for (const [id, partName] of [['kestrel-coil','inductionCoils'],['helios-plasma','thermalVents'],['vesper-sonic','resonatorRings']]) {
    const weapon = WEAPONS.find(w => w.id === id), model = createWeaponModel(weapon), part = model.parts[partName];
    assert.ok(part?.children.length, `${id} has no authored emitter part`);
    let triangles = 0; const glow = new Set();
    model.group.traverse(node => { if (node.isMesh) { triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3; if (node.material.emissiveIntensity > 0) glow.add(node.material); } });
    signatures.add(triangles); assert.ok(glow.size > 0, `${id} has no powered material`);
    const rest = part.position.clone(), rotation = part.quaternion.clone(), scale = part.scale.clone();
    const restingGlow = [...glow].map(mat => mat.emissiveIntensity);
    model.update(1/60,{recoil:1,state:{heat:.5,feedInserted:true,actionOpen:false}});
    assert.ok([...glow].some((mat,i) => mat.emissiveIntensity > restingGlow[i] + 1), `${id} firing left its emitter static`);
    assert.ok(part.position.distanceTo(rest) > .001 || part.scale.distanceTo(scale) > .01 || 1 - Math.abs(part.quaternion.dot(rotation)) > .0001, `${id} firing lacks an emitter response`);
    for(let i=0;i<200;i++) model.update(1/60,{recoil:0,state:{heat:0,feedInserted:true,actionOpen:false}});
    assert.ok(part.position.distanceTo(rest)<1e-8 && part.scale.distanceTo(scale)<1e-8, `${id} emitter drifted after firing`);
    assert.ok(Math.abs(1 - Math.abs(part.quaternion.dot(rotation))) < 1e-8);
    for(const [i,mat] of [...glow].entries()) assert.equal(mat.emissiveIntensity,restingGlow[i]);
    model.dispose();
  }
  assert.equal(signatures.size,3,'powered weapons collapsed to one geometry template');
});
