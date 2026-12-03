import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as THREE from '../dist/vendor/three.module.js';
import {createWorld, WORLD_META} from '../dist/world.mjs';
import {createActor, createAura, createEffects} from '../dist/actors.mjs';
import {createNewState, dispatchEvent, getActiveQuest, getDialogue, WORLD_DESTINATIONS, QUESTS} from '../dist/progression.mjs';

// World construction needs only a text-label canvas. No renderer, browser engine,
// layout, WebGL, or visual appearance is simulated by this small label stub.
const originalDocument = globalThis.document;
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas');
    return {width: 1, height: 1, getContext() {return {clearRect() {}, fillRect() {}, fillText() {}};}};
  },
};
const built = new Map();
function world(id) {
  if (!built.has(id)) built.set(id, createWorld(new THREE.Scene(), id, {quality: 'low'}));
  return built.get(id);
}
after(() => {
  for (const w of built.values()) w.dispose();
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
});
const act = (s, e) => dispatchEvent(s, e).state;

test('each available travel destination builds a distinct world with a usable spawn', () => {
  const groups = new Set();
  for (const destination of WORLD_DESTINATIONS) {
    const w = world(destination.id);
    assert.equal(w.id, destination.id);
    assert.equal(WORLD_META[destination.id].radius, w.radius);
    assert.deepEqual(w.spawn, destination.spawn);
    assert.ok(Math.hypot(w.spawn.x, w.spawn.z) < w.radius - 3);
    assert.ok(w.getHeight(w.spawn.x, w.spawn.z) > w.waterLevel);
    assert.ok(w.group.children.length > 0);
    assert.ok(!w.colliders.some(c => Math.hypot(c.x - w.spawn.x, c.z - w.spawn.z) < c.r + .45), `${w.id}: spawn inside collision geometry`);
    groups.add(w.group.uuid);
  }
  assert.equal(groups.size, WORLD_DESTINATIONS.length);
});

test('the actual deployed enemy and pickup rosters can finish every story objective', () => {
  const earth = world('earth'), namek = world('namek');
  let s = createNewState();
  assert.ok(earth.landmarks.some(n => n.id === 'roshi'));
  s = act(s, {type: 'talk', id: 'roshi'});
  for (const e of earth.enemySpawns.filter(e => e.type === 'dummy')) s = act(s, {type: 'defeat', kind: e.type, id: e.id});
  assert.equal(getActiveQuest(s).id, 'return-to-roshi', 'Earth must provide three distinct training dummies');
  s = act(s, {type: 'talk', id: 'roshi'});
  for (const e of earth.enemySpawns.filter(e => e.type !== 'dummy' && !e.boss)) s = act(s, {type: 'defeat', kind: e.type, id: e.id});
  assert.equal(getActiveQuest(s).id, 'mountain-master', 'Earth must provide enough recognized Saibamen to unlock Piccolo');
  assert.ok(earth.landmarks.some(n => n.id === 'piccolo'));
  s = act(s, {type: 'talk', id: 'piccolo'});
  s = act(s, {type: 'charge', seconds: 4});
  for (let i = 0; i < 3; i++) s = act(s, {type: 'blast'});
  assert.equal(getDialogue(s, 'piccolo').action, 'spar');
  // Piccolo becomes a combatant through dialogue rather than a hostile world spawn.
  s = act(s, {type: 'defeat', kind: 'piccolo', id: 'piccolo-spar'});
  const raditz = earth.enemySpawns.find(e => e.type === 'raditz');
  assert.ok(raditz, 'Earth needs its chapter-ending boss');
  s = act(s, {type: 'defeat', kind: raditz.type, id: raditz.id});
  s = act(s, {type: 'travel', world: 'namek'});
  assert.ok(namek.landmarks.some(n => n.id === 'dende'));
  s = act(s, {type: 'talk', id: 'dende'});
  for (const e of namek.enemySpawns.filter(e => e.type === 'scout')) s = act(s, {type: 'defeat', kind: e.type, id: e.id});
  assert.equal(getActiveQuest(s).id, 'namek-elder', 'Namek must provide four ordinary scouts');
  assert.ok(namek.landmarks.some(n => n.id === 'elder'));
  s = act(s, {type: 'talk', id: 'elder'});
  for (const p of namek.pickups.filter(p => p.type === 'dragonball')) s = act(s, {type: 'collect', kind: p.type, id: p.id});
  assert.equal(s.questIndex, QUESTS.length);
  assert.equal(getActiveQuest(s).complete, true);
});

test('world collectibles have globally unique IDs and can be approached within the play boundary', () => {
  const ids = new Set();
  for (const destination of WORLD_DESTINATIONS) {
    const w = world(destination.id);
    for (const p of w.pickups) {
      assert.ok(!ids.has(p.id), `Duplicate persistent pickup ID: ${p.id}`); ids.add(p.id);
      assert.ok(Math.hypot(p.x, p.z) < w.radius - 3, `${p.id} outside player boundary`);
      assert.ok(Number.isFinite(w.getHeight(p.x, p.z)), `${p.id} has invalid height`);
      assert.ok(w.getHeight(p.x, p.z) > w.waterLevel - 2.3, `${p.id} is too deep to collect without diving`);
      // The pickup has a 1.6-unit collection radius. A large solid that encloses
      // the entire interaction disc would make the persistent reward unreachable.
      assert.ok(!w.colliders.some(c => c.r + .45 - Math.hypot(c.x - p.x, c.z - p.z) > 1.6), `${p.id} buried inside solid geometry`);
    }
  }
  assert.equal(world('earth').pickups.filter(p => p.type === 'dragonball').length, 7);
  assert.equal(world('namek').pickups.filter(p => p.type === 'dragonball').length, 3);
});

test('all deployed combat types resolve to intentional animated models', () => {
  const types = new Set(['hero', 'piccolo', 'roshi', 'dende', 'elder', 'kingkai']);
  for (const destination of WORLD_DESTINATIONS) for (const e of world(destination.id).enemySpawns) types.add(e.type === 'captain' ? 'scout' : e.type);
  for (const kind of types) {
    const actor = createActor(kind);
    assert.equal(actor.group.name, `actor:${kind}`, `${kind} silently fell back to a generic hero`);
    assert.ok(actor.height > 0 && Number.isFinite(actor.height));
    for (const pose of [{moving: 1}, {attacking: .5}, {charging: true}, {blocking: true}, {flying: true}, {dead: true}]) {
      actor.update(.016, {time: 1, ...pose}); actor.group.updateMatrixWorld(true);
      actor.group.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${kind} produced an invalid pose`));
    }
    actor.dispose();
  }
});

test('ki effects accept world-space endpoints and remain finite through expiry', () => {
  const scene = new THREE.Scene(), actor = createActor('hero'), effects = createEffects(scene), aura = createAura(actor.group);
  effects.burst(new THREE.Vector3(10, 5, 20), 0x80dfff, 2);
  effects.beam(new THREE.Vector3(10, 5, 20), new THREE.Vector3(-10, 9, -25), 0x80dfff, .5, .6);
  for (let i = 0; i < 90; i++) {effects.update(1 / 60, i / 60); aura.update(1 / 60, i / 60, i < 45 ? 1 : 0);}
  scene.updateMatrixWorld(true);
  scene.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  effects.dispose(); aura.dispose(); actor.dispose();
});

test('relative module imports remain inside the deployed asset directory and exist', async () => {
  const root = fileURLToPath(new URL('../dist/', import.meta.url)), seen = new Set();
  async function check(file) {
    if (seen.has(file)) return; seen.add(file);
    await access(file);
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;
      const dependency = path.resolve(path.dirname(file), specifier);
      assert.ok(dependency.startsWith(root), `${file} imports outside the published directory`);
      await check(dependency);
    }
  }
  await check(path.join(root, 'app.mjs'));
  assert.ok(seen.size >= 8, 'Expected game, rendering, audio, RPG and touch-control modules');
});
