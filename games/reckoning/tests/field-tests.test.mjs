import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../public/campaign.mjs';
import { FIELD_TEST_GROUPS, FIELD_TESTS, getFieldTest, createFieldTestMission, createFieldTestWorld } from '../public/field-tests.mjs';
import { findPath, generateMissionWorld, isWalkable, lineOfSight, seededRandom } from '../public/combat.mjs';

const worldFor = id => {
  const { mission } = getFieldTest(id);
  return createFieldTestWorld(mission, seededRandom(mission.seed), {}) ?? generateMissionWorld(mission);
};
const snapshot = ({ rng, ...world }) => structuredClone(world);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('all field tests have a real source mission and a menu group, without unlocking a campaign chapter', () => {
  const campaignBefore = structuredClone(CHAPTERS);
  const ids = new Set();
  for (const entry of FIELD_TESTS) {
    const scenario = getFieldTest(entry.id);
    const source = CHAPTERS.find(chapter => chapter.id === scenario.sourceChapterId);
    assert.ok(source?.mission, entry.id);
    assert.equal(scenario.sourceMissionId, source.mission.id);
    assert.equal(scenario.year, source.year);
    assert.ok(FIELD_TEST_GROUPS.some(group => group.id === entry.group));
    assert.ok(!ids.has(entry.id), `duplicate ${entry.id}`);
    ids.add(entry.id);
    assert.notEqual(scenario.mission.id, source.mission.id);
    assert.equal(scenario.mission.fieldTestId, entry.id);
    assert.equal(scenario.options.noObjectiveCompletion, true);
    assert.ok(entry.focus.length >= 2 && entry.checks.length >= 2);
  }
  assert.equal(ids.size, 11);
  assert.deepEqual(CHAPTERS, campaignBefore);
});

test('launch records are independent of the menu, each other and the original campaign', () => {
  const before = structuredClone(CHAPTERS);
  const first = getFieldTest('ww2-weapons-range');
  const expected = getFieldTest('ww2-weapons-range');
  first.mission.weapon = 'g98';
  first.mission.tasks.push({ kind: 'extract', x: 0, y: 0 });
  first.options.weaponChoices.push('unavailable');
  first.focus.length = 0;
  assert.deepEqual(getFieldTest('ww2-weapons-range'), expected);
  assert.deepEqual(CHAPTERS, before);
  assert.ok(Object.isFrozen(FIELD_TESTS));
  assert.ok(FIELD_TESTS.every(entry => Object.isFrozen(entry) && Object.isFrozen(entry.focus)));
  assert.deepEqual(createFieldTestMission('ww2-weapons-range'), expected.mission);
  const gallery = getFieldTest('casualty-gallery');
  gallery.options.casualtySamples[0].x = -1000;
  assert.ok(getFieldTest('casualty-gallery').options.casualtySamples[0].x > 0);
});

test('unknown launch ids and forged fixture names do not generate a test world', () => {
  for (const id of [undefined, null, '', 'constructor', '__proto__', 'missing', 0, {}, []]) {
    assert.equal(getFieldTest(id), null);
    assert.equal(createFieldTestMission(id), null);
  }
  assert.equal(createFieldTestWorld(undefined), null);
  assert.equal(createFieldTestWorld({ fieldTestFixture: 'range' }), null);
  const mission = createFieldTestMission('ww2-weapons-range');
  assert.equal(createFieldTestWorld({ ...mission, fieldTestFixture: 'ruins' }), null);
  assert.throws(() => createFieldTestWorld(mission), /seeded random/);
});

test('restart produces the same fixtures and never shares the previous run’s actors', () => {
  for (const entry of FIELD_TESTS) {
    const first = worldFor(entry.id), second = worldFor(entry.id);
    assert.deepEqual(snapshot(first), snapshot(second), `${entry.id}: layout changed on restart`);
    assert.equal(first.rng(), second.rng(), `${entry.id}: random sequence changed`);
    assert.notEqual(first.spawn, second.spawn);
    first.spawn.x = -1;
    assert.ok(second.spawn.x > 0);
    if (first.enemies.length) {
      first.enemies[0].health = 0;
      first.enemies[0].home.x = -1;
      assert.ok(second.enemies[0].health > 0);
      assert.ok(second.enemies[0].home.x > 0);
    }
  }
});

test('authored spawns, enemies and all course waypoints are reachable using the live navigation rules', () => {
  for (const entry of FIELD_TESTS) {
    const world = worldFor(entry.id);
    if (!world.testFixture) continue;
    assert.ok(isWalkable(world, world.spawn.x, world.spawn.y, 13), `${entry.id}: blocked spawn`);
    let previous = world.spawn;
    for (const checkpoint of world.testFixture.checkpoints) {
      assert.ok(isWalkable(world, checkpoint.x, checkpoint.y, 13), `${entry.id}: blocked checkpoint`);
      const path = findPath(world, previous, checkpoint, 13);
      assert.ok(path.length, `${entry.id}: no route to ${JSON.stringify(checkpoint)}`);
      assert.ok(path.every(point => isWalkable(world, point.x, point.y, 13)), `${entry.id}: route clips cover`);
      previous = checkpoint;
    }
    for (const actor of world.enemies) {
      assert.ok(isWalkable(world, actor.x, actor.y, actor.r), `${entry.id}: blocked enemy`);
      assert.equal(actor.side, 'enemy');
      assert.ok(Number.isFinite(actor.cooldown) && Number.isFinite(actor.reload));
      assert.ok(Number.isFinite(actor.health) && Number.isFinite(actor.angle));
      assert.ok(actor.home && Array.isArray(actor.path));
    }
  }
});

test('quiet movement courses contain no attacks and their doorways pass the actual pathfinder', () => {
  for (const id of ['squad-spacing', 'doorway-spacing']) {
    const scenario = getFieldTest(id), world = worldFor(id);
    assert.equal(scenario.options.enemyBehavior, 'none');
    assert.equal(scenario.mission.artillery, 0);
    assert.equal(scenario.mission.squadSize, 2);
    assert.equal(world.enemies.length, 0);
    assert.equal(world.tasks.length, 0);
    assert.equal(scenario.mission.operation, undefined);
  }
  const course = worldFor('doorway-spacing');
  for (const opening of course.testFixture.doorways) {
    assert.ok(isWalkable(course, opening.x, opening.y, 13));
    assert.ok(findPath(course, course.spawn, opening, 13).length, `doorway ${opening.x},${opening.y}`);
    assert.ok(opening.width > 26 && opening.width < 120);
  }
});

test('both rifle ranges use identical firing geometry with three unobstructed nearby targets', () => {
  const first = worldFor('ww1-rifle-range'), second = worldFor('ww2-weapons-range');
  const geometry = world => world.obstacles.map(({ seed, ...shape }) => shape);
  assert.deepEqual(first.spawn, second.spawn);
  assert.deepEqual(geometry(first), geometry(second));
  assert.deepEqual(first.enemies.map(({ x, y }) => ({ x, y })), second.enemies.map(({ x, y }) => ({ x, y })));
  for (const id of ['ww1-rifle-range', 'ww2-weapons-range']) {
    const scenario = getFieldTest(id), world = worldFor(id);
    assert.equal(scenario.options.enemyBehavior, 'stationary-targets');
    assert.equal(scenario.options.unlimitedReserve, true);
    assert.equal(scenario.mission.operation, undefined);
    assert.equal(scenario.mission.artillery, 0);
    assert.equal(scenario.mission.squadSize, 0);
    assert.equal(world.enemies.length, 3);
    for (const target of world.enemies) {
      assert.equal(target.isPracticeTarget, true);
      assert.ok(distance(world.spawn, target) >= 85 && distance(world.spawn, target) <= 220);
      assert.ok(lineOfSight(world, world.spawn, target, { cover: true }), `${id}: range target blocked`);
    }
  }
});

test('era loadouts prevent late equipment leaking into 1918 or the 1941 test', () => {
  const ww1 = FIELD_TESTS.filter(entry => entry.era === 'WWI').map(entry => getFieldTest(entry.id));
  assert.ok(ww1.every(scenario => scenario.mission.weapon === 'g98'));
  assert.deepEqual(getFieldTest('ww1-rifle-range').options.weaponChoices, ['g98']);
  for(const id of ['kar98k','g43','mp40','mg34','mg42','garand','thompson','bar'])assert.ok(getFieldTest('ww2-weapons-range').options.weaponChoices.includes(id));
  assert.equal(getFieldTest('ww2-winter-withdrawal').mission.weapon, 'kar98k');
  assert.deepEqual(getFieldTest('ww2-winter-withdrawal').options.weaponChoices, ['kar98k']);
  assert.ok(worldFor('ww2-winter-withdrawal').enemies.every(actor => actor.weaponClass === 'bolt'));
  for (const id of ['ww2-bocage-contact', 'ww2-ruins-contact']) {
    const actors = worldFor(id).enemies;
    assert.ok(actors.some(actor => actor.weaponClass === 'self-loading'));
    assert.ok(actors.some(actor => actor.weaponClass === 'automatic'));
    assert.ok(actors.every(actor => !actor.weapon && actor.nation === 'american'));
  }
});

test('WWI tests reuse the populated trench, retaining command restrictions and the real bombardment path', () => {
  const defense = getFieldTest('ww1-occupied-trench');
  const barrage = getFieldTest('ww1-rolling-barrage');
  for (const scenario of [defense, barrage]) {
    assert.equal(scenario.mission.operation, 'trench-defense');
    assert.equal(createFieldTestWorld(scenario.mission), null);
    const world = worldFor(scenario.id);
    assert.ok(world.friendlies.length >= 30);
    assert.ok(world.trenches.length);
    assert.equal(scenario.mission.squadSize, 0);
    assert.equal(scenario.mission.npcCommander, 'Feldwebel Weber');
  }
  assert.equal(barrage.mission.enemyCount, 0);
  assert.equal(barrage.options.enemyBehavior, 'none');
  assert.ok(barrage.options.initialBombardmentDelay > 0 && barrage.options.initialBombardmentDelay < 3);
  assert.ok(barrage.mission.artillery > 0);
});

test('WWII contact starts expose a shootable threat immediately and nearby cover stays accessible', () => {
  for (const id of ['ww2-bocage-contact', 'ww2-ruins-contact', 'ww2-winter-withdrawal']) {
    const scenario = getFieldTest(id), world = worldFor(id);
    assert.equal(scenario.options.enemyBehavior, 'contact');
    assert.equal(scenario.mission.squadSize, 2);
    assert.ok(world.enemies.some(actor => distance(world.spawn, actor) <= 420 && lineOfSight(world, world.spawn, actor, { cover: true })), `${id}: no immediate contact`);
    assert.ok(world.obstacles.some(cover => distance(world.spawn, { x: cover.x + cover.w / 2, y: cover.y + cover.h / 2 }) < 220), `${id}: cover is too far from entry`);
    assert.notEqual(world.terrain, 'trench');
    assert.equal(world.tasks.length, 0);
  }
});

test('casualty samples remain fixed, spaced, accessible and separate recoverable wounds from fatal blast damage', () => {
  const scenario = getFieldTest('casualty-gallery'), world = worldFor(scenario.id);
  const samples = scenario.options.casualtySamples;
  assert.deepEqual(scenario.options.casualtyModes, ['full', 'reduced']);
  assert.equal(scenario.options.enemyBehavior, 'none');
  assert.equal(world.enemies.length, 0);
  assert.equal(world.tasks.length, 0);
  for (const [index, sample] of samples.entries()) {
    assert.ok(isWalkable(world, sample.x, sample.y, 30), `${sample.id}: blocked gallery sample`);
    assert.ok(findPath(world, world.spawn, sample, 13).length);
    assert.ok(['bullet', 'blast'].includes(sample.cause));
    assert.ok(sample.severity >= 0 && sample.severity <= 1);
    assert.ok(Number.isInteger(sample.seed));
    for (const other of samples.slice(index + 1)) assert.ok(distance(sample, other) >= 150);
  }
  assert.ok(samples.some(sample => sample.cause === 'blast' && sample.severity === 1 && sample.lethal));
  assert.ok(samples.some(sample => sample.revivable && !sample.lethal));
});
