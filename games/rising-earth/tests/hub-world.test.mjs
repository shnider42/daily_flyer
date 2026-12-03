import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createWorld} from '../dist/world.mjs';
import {SIDE_OBJECTS} from '../dist/side-stories.mjs';

// Only text-label canvas calls are stubbed. Geometry and world/collider data are
// the actual game modules; this does not simulate browser layout or rendering.
const originalDocument = globalThis.document;
globalThis.document = {createElement: () => ({width: 1, height: 1, getContext: () => ({clearRect() {}, fillRect() {}, fillText() {}})})};
const worlds = new Map();
function world(id, quality = 'low') {
  const key = `${id}:${quality}`;
  if (!worlds.has(key)) worlds.set(key, createWorld(new THREE.Scene(), id, {quality}));
  return worlds.get(key);
}
after(() => {
  for (const w of worlds.values()) w.dispose();
  if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
});
function sceneCounts(w) {
  let meshes = 0, instanced = 0, triangles = 0, hubTriangles = 0, hubSurfaces = 0;
  w.group.traverse(o => {
    if (!o.isMesh) return;
    meshes++; instanced += Number(!!o.isInstancedMesh);
    const n = ((o.geometry.index?.count || o.geometry.attributes.position?.count || 0) / 3) * (o.isInstancedMesh ? o.count : 1);
    triangles += n;
    if (o.material?.name?.startsWith('hub-')) hubTriangles += n;
    if (o.material?.name === 'hub-surfaces') hubSurfaces++;
  });
  return {meshes, instanced, triangles, hubTriangles, hubSurfaces};
}

test('Capsule, Turtle School and Namek hubs contain specific role-based activity spaces', () => {
  const earth = world('earth'), namek = world('namek');
  const capsule = earth.hubDetails.find(h => h.id === 'capsule-workshop');
  const turtle = earth.hubDetails.find(h => h.id === 'turtle-training-camp');
  const expedition = namek.hubDetails.find(h => h.id === 'namek-science-camp');
  for (const [h, required] of [[capsule, ['bulma-workbench', 'capsule-supplies', 'diagnostic-cart', 'service-cables']], [turtle, ['weights', 'weighted-shells', 'conditioning-bag', 'meal-table', 'turtle', 'coastal-boat']], [expedition, ['namek-workbench', 'namek-supply-rack', 'survey-sensor', 'expedition-shuttle', 'expedition-cot']]]) {
    assert.ok(h);
    assert.ok(h.authoredParts >= 100, `${h.id} contains actual authored detail, not just a renamed landmark`);
    for (const id of required) assert.ok(h.features.some(f => f.id === id), `${h.id} is missing ${id}`);
  }
  assert.deepEqual(world('kaio').hubDetails, [], 'this pass does not expand the gravity-training planet');
});

test('hub details preserve campaign coordinates and leave mentors approachable', () => {
  const expected = {
    earth: {roshi: [0, 42], krillin: [20, 44], capsule: [75, 35], piccolo: [-65, -65], raditz: [90, -115]},
    namek: {dende: [5, 50], elder: [0, -65], 'namek-capsule': [0, 65]},
  };
  for (const [id, landmarks] of Object.entries(expected)) {
    const w = world(id);
    for (const [npcId, pos] of Object.entries(landmarks)) {
      const npc = w.landmarks.find(n => n.id === npcId); assert.ok(npc);
      assert.deepEqual([npc.x, npc.z], pos);
      assert.ok(!w.colliders.some(c => Math.hypot(c.x - npc.x, c.z - npc.z) < c.r + .8), `${npcId} is blocked at its original location`);
      let approaches = 0;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2, x = npc.x + Math.sin(a) * 2.7, z = npc.z + Math.cos(a) * 2.7;
        if (!w.colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + .45)) approaches++;
      }
      assert.ok(approaches >= 4, `${npcId} lost usable conversation approaches`);
    }
  }
  const bulma = world('earth').landmarks.find(n => n.id === 'capsule');
  assert.equal(bulma.npc, 'Bulma'); assert.equal(bulma.activity, 'radar'); assert.ok(Number.isFinite(bulma.facing));
  assert.equal(world('earth').landmarks.find(n => n.id === 'roshi').activity, 'teaching');
  assert.equal(world('earth').landmarks.find(n => n.id === 'piccolo').activity, 'meditating');
});

test('every optional field objective keeps dry ground and at least 2.3 meters of solid clearance', () => {
  for (const quality of ['low', 'high']) for (const objective of SIDE_OBJECTS) {
    const w = world(objective.world, quality);
    assert.ok(w.getHeight(objective.x, objective.z) > w.waterLevel + .2, `${objective.id} is submerged`);
    assert.ok(!w.colliders.some(c => Math.hypot(c.x - objective.x, c.z - objective.z) < c.r + 2.3), `${objective.id} is blocked at ${quality} quality`);
  }
});

test('new hub geometry and animated highlights stay finite and within scene complexity budgets', t => {
  for (const id of ['earth', 'namek', 'kaio']) {
    const w = world(id);
    for (let i = 0; i < 180; i++) w.update(1 / 60, i / 60);
    w.group.updateMatrixWorld(true);
    w.group.traverse(o => {
      assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${id}: invalid transform on ${o.name}`);
      if (!o.geometry) return;
      for (const name of ['position', 'normal', 'color', 'uv']) if (o.geometry.attributes[name]) {
        assert.ok(Array.from(o.geometry.attributes[name].array).every(Number.isFinite), `${id}: invalid ${name} on ${o.name}`);
      }
    });
    for (const collider of w.colliders) {
      assert.ok(['x', 'z', 'r', 'height'].every(key => Number.isFinite(collider[key])), `${id}: invalid solid collision data`);
      assert.ok(collider.r > 0, `${id}: a solid collider must have positive radius`);
    }
    const counts = sceneCounts(w); t.diagnostic(`${id} scene objects (not GPU frame timing): ${JSON.stringify(counts)}`);
    assert.ok(counts.meshes <= (id === 'earth' ? 60 : id === 'namek' ? 42 : 32));
    assert.ok(counts.hubTriangles <= (id === 'earth' ? 25000 : id === 'namek' ? 12000 : 0));
    if (id !== 'kaio') assert.equal(counts.hubSurfaces, 1, 'all static colored hub surfaces should share a merged draw');
  }
});

test('hub scenery retains the persistent breakable roster and protected world spawns', () => {
  for (const [id, count] of [['earth', 15], ['namek', 7], ['kaio', 0]]) {
    const w = world(id);
    assert.equal(w.destructibles.length, count);
    assert.ok(!w.colliders.some(c => Math.hypot(c.x - w.spawn.x, c.z - w.spawn.z) < c.r + .8));
    for (const pickup of w.pickups) assert.ok(!w.colliders.some(c => c.r + .45 - Math.hypot(c.x - pickup.x, c.z - pickup.z) > 1.6), `${pickup.id} became unreachable`);
  }
});
