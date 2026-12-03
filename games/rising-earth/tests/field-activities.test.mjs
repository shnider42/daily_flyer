import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createFieldActivities} from '../dist/field-activities.mjs';
import {SIDE_OBJECTS} from '../dist/side-stories.mjs';
import {createNewState, dispatchEvent, normalizeState} from '../dist/progression.mjs';

const terrain = (x, z) => 3 + x * .02 + z * .01;
function fixture(id = 'earth', state = createNewState()) {
  const scene = new THREE.Scene();
  const world = {id, getHeight: terrain};
  return {scene, world, fields: createFieldActivities(scene, world, state)};
}
function targetSegment(a, b, extension = 8) {
  const direction = b.clone().sub(a).normalize();
  return [a.clone().addScaledVector(direction, -extension), b.clone().addScaledVector(direction, extension)];
}

test('field equipment uses the current world and terrain height without moving authored objectives', t => {
  for (const worldId of ['earth', 'namek', 'kaio']) {
    const {fields} = fixture(worldId);
    try {
      const definitions = SIDE_OBJECTS.filter(o => o.world === worldId);
      assert.deepEqual(fields.objects.map(o => o.id), definitions.map(o => o.id));
      for (const object of fields.objects) {
        const definition = definitions.find(o => o.id === object.id);
        assert.deepEqual([object.pos.x, object.pos.y, object.pos.z], [definition.x, terrain(definition.x, definition.z), definition.z]);
        assert.equal(object.center.x, definition.x);
        assert.equal(object.center.z, definition.z);
        assert.ok(object.center.y > object.pos.y, 'contact centers must be above terrain, not at the global origin');
      }
      let meshes = 0, triangles = 0; const materials = new Set(), geometries = new Set();
      fields.root.traverse(o => {
        if (!o.isMesh) return;
        meshes++; triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3;
        materials.add(o.material); geometries.add(o.geometry);
      });
      t.diagnostic(`${worldId} field equipment: ${JSON.stringify({objects: fields.objects.length, meshes, triangles, materials: materials.size, geometries: geometries.size})}`);
      assert.ok(geometries.size <= 4, 'equipment should share bounded reusable geometry');
    } finally {fields.dispose();}
  }
});

test('a fast projectile crosses both precision targets without tunneling and carries sortable hit distances', () => {
  const {fields} = fixture();
  try {
    const targets = fields.objects.filter(o => o.kind === 'precision');
    const [a, b] = targetSegment(targets[0].center, targets[1].center);
    const shot = {kind: 'disc', enemy: false, hitEquipment: new Set()};
    const hits = fields.contacts(a, b, shot).sort((left, right) => left.t - right.t);
    assert.deepEqual(hits.map(h => h.object.id), targets.map(o => o.id));
    assert.ok(hits.every(h => h.kind === 'equipment' && h.t > 0 && h.t < 1));
    assert.ok(hits[0].t < hits[1].t);
    const reverse = fields.contacts(b, a, shot).sort((left, right) => left.t - right.t);
    assert.deepEqual(reverse.map(h => h.object.id), targets.map(o => o.id).reverse());
    shot.hitEquipment.add(targets[0].id);
    assert.deepEqual(fields.contacts(a, b, shot).map(h => h.object.id), [targets[1].id]);
    assert.deepEqual(fields.contacts(a, b, {...shot, enemy: true}), [], 'enemy projectiles cannot advance practice');
  } finally {fields.dispose();}
});

test('precision contact volume follows the elevated target, with a wider disc allowance and clear misses', () => {
  const {fields} = fixture();
  try {
    const frame = fields.objects.find(o => o.kind === 'precision');
    const segment = offset => [frame.center.clone().add(new THREE.Vector3(0, offset, -3)), frame.center.clone().add(new THREE.Vector3(0, offset, 3))];
    assert.equal(fields.contacts(...segment(0), {enemy: false}).length, 1);
    assert.equal(fields.contacts(...segment(.8), {kind: 'disc', enemy: false}).length, 1);
    assert.equal(fields.contacts(...segment(.8), {kind: 'blast', enemy: false}).length, 0);
    assert.equal(fields.contacts(...segment(1.1), {kind: 'disc', enemy: false}).length, 0);
    assert.equal(fields.contacts(new THREE.Vector3(-2, 1, 0), new THREE.Vector3(2, 1, 0), {kind: 'disc', enemy: false}).length, 0);
    assert.equal(fields.contacts(frame.center.clone(), frame.center.clone(), {kind: 'disc', enemy: false})[0].t, 0, 'starting inside a target is an immediate contact');
  } finally {fields.dispose();}
});

test('progress sync hides recovered components but keeps recorded precision frames reusable after save reload', () => {
  let state = createNewState();
  state.unlocks.kiBlast = true;
  state = dispatchEvent(state, {type: 'talk', id: 'krillin'}).state;
  const {fields} = fixture('earth', state);
  try {
    const component = fields.objects.find(o => o.kind === 'component');
    const frame = fields.objects.find(o => o.kind === 'precision');
    state = dispatchEvent(state, {type: 'side-collect', world: 'earth', id: component.id}).state;
    state = dispatchEvent(state, {type: 'side-technique-hit', world: 'earth', technique: 'disc', id: frame.id}).state;
    const snapshot = JSON.stringify(state);
    fields.sync(state);
    assert.equal(JSON.stringify(state), snapshot, 'render sync must not mutate saved progression');
    assert.equal(component.done, true); assert.equal(component.group.visible, false);
    assert.equal(frame.done, true); assert.equal(frame.group.visible, true); assert.equal(frame.marker.visible, false);
    const [a, b] = [frame.center.clone().add(new THREE.Vector3(0, 0, -3)), frame.center.clone().add(new THREE.Vector3(0, 0, 3))];
    assert.ok(fields.contacts(a, b, {kind: 'disc', enemy: false}).some(h => h.object.id === frame.id));
    const reload = fixture('earth', normalizeState(JSON.parse(snapshot))).fields;
    try {
      assert.equal(reload.objects.find(o => o.id === component.id).group.visible, false);
      assert.equal(reload.objects.find(o => o.id === frame.id).group.visible, true);
      assert.equal(reload.objects.find(o => o.id === frame.id).done, true);
    } finally {reload.dispose();}
  } finally {fields.dispose();}
});

test('distance culling hides distant equipment without disabling in-flight precision contacts', () => {
  const {fields} = fixture();
  try {
    const component = fields.objects.find(o => o.kind === 'component');
    const frame = fields.objects.find(o => o.kind === 'precision');
    fields.sync({sideStories: {collected: [component.id], precision: [frame.id]}});
    const near = new THREE.Vector3(frame.x + 74.9, 1000, frame.z);
    fields.update(1 / 60, 1, near);
    assert.equal(frame.group.visible, true, 'render distance is horizontal even during high flight');
    assert.equal(frame.marker.visible, false, 'recorded practice remains visibly complete');
    assert.equal(component.group.visible, false, 'nearby recovered objects must not reappear');
    const far = near.clone(); far.x = frame.x + 75.1;
    fields.update(1 / 60, 2, far);
    assert.equal(frame.group.visible, false);
    const a = frame.center.clone().add(new THREE.Vector3(0, 0, -3));
    const b = frame.center.clone().add(new THREE.Vector3(0, 0, 3));
    assert.ok(fields.contacts(a, b, {kind: 'disc', enemy: false}).some(hit => hit.object.id === frame.id), 'an already flying disc still hits after its owner moves out of visual range');
    fields.update(1 / 60, 3, frame.pos);
    assert.equal(frame.group.visible, true, 'reusable equipment returns when approached');
    fields.update(1 / 60, 4, component.pos);
    assert.equal(component.group.visible, false);
  } finally {fields.dispose();}
});

test('field animation stays finite and disposing a world releases every shared resource exactly once', () => {
  const {scene, fields} = fixture();
  const foreignGeometry = new THREE.BoxGeometry(), foreignMaterial = new THREE.MeshBasicMaterial();
  const foreignMesh = new THREE.Mesh(foreignGeometry, foreignMaterial); scene.add(foreignMesh);
  const resources = new Map(); let foreignDisposals = 0;
  foreignGeometry.addEventListener('dispose', () => foreignDisposals++);
  foreignMaterial.addEventListener('dispose', () => foreignDisposals++);
  fields.root.traverse(o => {
    for (const resource of [o.geometry, o.material]) if (resource && !resources.has(resource)) {
      resources.set(resource, 0);
      resource.addEventListener('dispose', () => resources.set(resource, resources.get(resource) + 1));
    }
  });
  for (const object of fields.objects) if (object.kind === 'precision') fields.hit(object);
  for (let i = 0; i < 240; i++) fields.update(1 / 60, i / 60);
  fields.root.updateMatrixWorld(true);
  fields.root.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `invalid equipment transform: ${o.name}`));
  assert.ok(fields.objects.every(o => Number.isFinite(o.flash) && o.flash >= 0));
  fields.dispose();
  assert.equal(fields.root.parent, null);
  assert.ok([...resources.values()].every(count => count === 1), 'shared resources must be disposed once per ownership group');
  assert.equal(foreignDisposals, 0, 'equipment disposal must not touch unrelated scene resources');
  assert.equal(foreignMesh.parent, scene);
  foreignGeometry.dispose(); foreignMaterial.dispose();
});
