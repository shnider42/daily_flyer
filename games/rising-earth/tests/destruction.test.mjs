import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createDestructibleScenery, DEBRIS_CAP} from '../dist/destruction.mjs';
import {createWorld} from '../dist/world.mjs';

function fixture(options = {}) {
  const parent = new THREE.Group(), protectedCollider = {x: -8, z: 51, r: 6.25, height: 14.2, kind: 'building'};
  const colliders = [protectedCollider], getHeight = () => 4.4;
  const scenery = createDestructibleScenery(parent, {worldId: 'earth', colliders, getHeight, ...options});
  return {parent, protectedCollider, colliders, ...scenery};
}

test('a projectile finds intact scenery in travel order and clears its broken collider', () => {
  const s = fixture(), prop = s.destructibles.find(p => p.kind === 'crate');
  const start = new THREE.Vector3(prop.x - 4, prop.y + 1, prop.z), end = new THREE.Vector3(prop.x + 4, prop.y + 1, prop.z);
  const hit = s.hitDestructible(start, end);
  assert.equal(hit.id, prop.id);
  assert.ok(hit.t > 0 && hit.t < .5);
  assert.equal(s.hitDestructible(start.clone().add(new THREE.Vector3(0, 8, 0)), end.clone().add(new THREE.Vector3(0, 8, 0))), null, 'airborne projectiles must clear the roof of a crate');
  const count = s.colliders.length, result = s.damageDestructible(prop.id, 80, {kind: 'disc', direction: new THREE.Vector3(1, 0, 0)});
  assert.equal(result.hit, true); assert.equal(result.destroyed, true);
  assert.equal(s.colliders.length, count - 1);
  assert.ok(!s.colliders.includes(prop.collider)); assert.ok(s.colliders.includes(s.protectedCollider));
  assert.ok(!s.hitDestructible(start, end) || s.hitDestructible(start, end).id !== prop.id, 'a disc can continue through the removed obstacle');
  assert.equal(s.damageDestructible(prop.id, 100).hit, false, 'a broken prop cannot generate duplicate impacts');
});

test('partial impacts visibly damage props while retaining cover until health runs out', () => {
  const s = fixture(), prop = s.destructibles.find(p => p.kind === 'boulder'), initialHp = prop.hp;
  const first = s.damageDestructible(prop.id, 28, {kind: 'blast'});
  assert.equal(first.destroyed, false); assert.equal(prop.hp, initialHp - 28);
  assert.ok(s.colliders.includes(prop.collider));
  const color = new THREE.Color();
  s.group.getObjectByName('breakable-boulders').getColorAt(prop.index, color);
  assert.ok(color.r < 1 && color.r > .5, 'a damaged boulder visibly darkens');
  s.damageDestructible(prop.id, 22, {kind: 'melee'});
  const crackMatrix = new THREE.Matrix4();
  s.group.getObjectByName('boulder-cracks').getMatrixAt(prop.index * 3, crackMatrix);
  assert.ok(crackMatrix.elements.slice(0, 3).some(n => n !== 0), 'sufficiently damaged rock exposes cracks');
  const final = s.damageDestructible(prop.id, 80, {kind: 'disc'});
  assert.equal(final.destroyed, true); assert.equal(prop.hp, 0);
  const intactMatrix = new THREE.Matrix4();
  s.group.getObjectByName('breakable-boulders').getMatrixAt(prop.index, intactMatrix);
  assert.equal(intactMatrix.elements[0], 0, 'broken geometry no longer renders or blocks a shot');
  assert.deepEqual(s.listDestroyed(), [prop.id]);
});

test('destruction restore is idempotent, limited to authored props, and survives reconstruction', () => {
  const first = fixture(), ids = first.destructibles.slice(0, 3).map(p => p.id);
  first.restoreDestroyed([...ids, ids[0], 'roshi', 'kame-house', '__proto__']);
  assert.deepEqual(first.listDestroyed(), ids);
  const count = first.colliders.length;
  first.restoreDestroyed(ids);
  assert.equal(first.colliders.length, count);
  assert.equal(first.getDestructionStats().activeDebris, 0, 'loading a save does not replay explosions');
  assert.ok(first.colliders.includes(first.protectedCollider));
  const loaded = fixture({destroyed: first.listDestroyed()});
  assert.deepEqual(loaded.listDestroyed(), ids);
  assert.equal(loaded.colliders.length, first.colliders.length);
  assert.equal(loaded.damageDestructible('roshi', 9999).hit, false);
  assert.equal(loaded.damageDestructible('kame-house', 9999).hit, false);
});

test('invalid damage is harmless and sustained impacts keep debris bounded and finite', () => {
  const s = fixture(), prop = s.destructibles.find(p => p.kind === 'boulder'), hp = prop.hp;
  for (const amount of [NaN, Infinity, -1, 0, 'invalid']) assert.equal(s.damageDestructible(prop.id, amount).hit, false);
  assert.equal(prop.hp, hp);
  for (let i = 0; i < 100; i++) s.damageDestructible(prop.id, .1, {kind: 'blast'});
  assert.equal(s.getDestructionStats().activeDebris, DEBRIS_CAP);
  const debris = s.group.getObjectByName('scenery-debris');
  assert.equal(debris.count, DEBRIS_CAP);
  for (let i = 0; i < 240; i++) {
    s.update(1 / 60);
    assert.ok(Array.from(debris.instanceMatrix.array).every(Number.isFinite));
    assert.ok(s.getDestructionStats().activeDebris <= DEBRIS_CAP);
  }
  assert.equal(s.getDestructionStats().activeDebris, 0);
  assert.ok(Array.from(debris.geometry.attributes.debrisAlpha.array).every(n => n === 0));
});

test('authored worlds place approachable props and Krillin without moving quest solids', () => {
  const originalDocument = globalThis.document;
  globalThis.document = {createElement: () => ({width: 1, height: 1, getContext: () => ({clearRect() {}, fillRect() {}, fillText() {}})})};
  const worlds = [];
  try {
    for (const id of ['earth', 'namek', 'kaio']) {
      const w = createWorld(new THREE.Scene(), id, {quality: 'low'}); worlds.push(w);
      assert.ok(w.destructibles.length >= (id === 'earth' ? 10 : id === 'namek' ? 5 : 0), `${id} should retain its intended usable prop roster`);
      for (const p of w.destructibles) {
        assert.ok(w.colliders.includes(p.collider));
        assert.ok(!w.colliders.some(c => c !== p.collider && Math.hypot(p.x - c.x, p.z - c.z) < p.r + c.r + .3), `${p.id} overlaps another solid`);
        assert.ok(!w.landmarks.some(n => Math.hypot(p.x - n.x, p.z - n.z) < p.r + 3), `${p.id} encloses a mentor`);
      }
    }
    const earth = worlds[0], krillin = earth.landmarks.find(n => n.id === 'krillin');
    assert.deepEqual({x: krillin.x, z: krillin.z, npc: krillin.npc}, {x: 20, z: 44, npc: 'Krillin'});
    assert.ok(!earth.colliders.some(c => Math.hypot(c.x - krillin.x, c.z - krillin.z) < c.r + .8));
    const otherCounts = worlds.slice(1).map(w => w.colliders.length), solid = earth.colliders.find(c => c.kind === 'building');
    for (const p of earth.destructibles) earth.damageDestructible(p.id, 1000, {kind: 'beam'});
    assert.ok(earth.colliders.includes(solid), 'quest buildings remain intact');
    assert.deepEqual(worlds.slice(1).map(w => w.colliders.length), otherCounts, 'world collision arrays are independent');
  } finally {
    for (const w of worlds) w.dispose();
    if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
  }
});
