import test from 'node:test';
import assert from 'node:assert/strict';
import { scenarioDisciplineProfile, scenarioCivilianFireClear } from '../public/scenario-fire-discipline.mjs';
import { planScenarioTactics } from '../public/scenario-tactics.mjs';
import { normalizeScenarioConfig, generateScenario } from '../public/scenario-generator.mjs';

const soldier = (id = 1, extra = {}) => ({ id, life: 0, faction: 'blue', x: 100, y: 100, hp: 120, maxHp: 120,
  alive: true, role: 'rifleman', ammo: 30, magSize: 30, reserve: 90, suppression: 0, ...extra });
const target = { id: 90, x: 600, y: 100, lastSeenAt: 0, confidence: 1 };
const civilian = { id: 70, x: 360, y: 100, alive: true, radius: 11 };

test('soldier traits reproduce from scenario seed without consuming game randomness', () => {
  const a = soldier(), before = structuredClone(a), first = scenarioDisciplineProfile(a, 161);
  assert.deepEqual(a, before);
  assert.deepEqual(first, scenarioDisciplineProfile(soldier(), 161));
  assert.notDeepEqual(first, scenarioDisciplineProfile(soldier(2), 161));
  assert.notDeepEqual(first, scenarioDisciplineProfile(soldier(), 162));
  assert.strictEqual(first, scenarioDisciplineProfile(a));
  const traits = Array.from({ length: 40 }, (_, id) => scenarioDisciplineProfile(soldier(id + 1), 161));
  assert.ok(new Set(traits.map(p => p.reaction.toFixed(3))).size > 20);
  for (const p of traits) {
    assert.ok(p.reaction >= .28 && p.reaction <= .7);
    assert.ok(p.spread >= .9 && p.spread <= 1.22);
    assert.ok(p.scan >= .15 && p.scan <= .27);
  }
});

test('a newly crossing visible civilian interrupts a burst after bounded human recognition', () => {
  const actor = soldier();
  const check = time => scenarioCivilianFireClear(actor, target, { time, seed: 42, civilians: [civilian], canSee: () => true });
  assert.equal(check(1), true, 'a crossing is not recognized in zero time');
  assert.equal(check(1.4), false, 'a recognized civilian blocks the shot');
  assert.equal(check(2), false, 'holding fire persists while the lane is occupied');
  const away = { ...civilian, y: 240 };
  assert.equal(scenarioCivilianFireClear(actor, target, { time: 2.4, seed: 42, civilians: [away], canSee: () => true }), true);
});

test('hidden civilians cannot alter decisions and visibility work is staggered per soldier', () => {
  const actor = soldier(); let calls = 0;
  const check = time => scenarioCivilianFireClear(actor, target, { time, seed: 42, civilians: [civilian], canSee: () => { calls++; return false; } });
  for (let i = 0; i < 60; i++) assert.equal(check(i / 60), true);
  assert.ok(calls >= 3 && calls <= 7, `visibility queries stay bounded (${calls}/second)`);
  assert.equal(scenarioCivilianFireClear(soldier(2, { human: true }), target, { time: 100, civilians: [civilian], canSee: () => true }), true, 'player fire is not controlled by AI');
});

test('civilian perception never supplies a combat target or resets existing fire discipline', () => {
  const actor = soldier(), world = { width: 1800, height: 1440, walls: [], streetSolids: [], structuralSolids: [], geometryRevision: 0 };
  const ctx = { actor, world, seed: 42, goal: actor, order: 'hold', friends: [actor], squadmates: [actor],
    vehicles: [], perception: { visible: [], remembered: [], hazards: [], threat: null } };
  for (const time of [0, .2, 1, 3]) {
    scenarioCivilianFireClear(actor, target, { time, civilians: [civilian], canSee: () => true });
    const result = planScenarioTactics({ ...ctx, time });
    assert.equal(result.target, null); assert.equal(result.fire, false);
  }
});

test('nearby exposed casualty is dragged only toward body-clear real shelter', () => {
  const actor = soldier(1, { x: 440, y: 500, smokes: 1, medkits: 2 });
  const casualty = soldier(3, { x: 480, y: 500, hp: 0, downed: true });
  const threat = { ...target, x: 960, y: 500, lastSeenAt: 1 };
  const ctx = { actor, goal: casualty, casualty, time: 1, friends: [actor, casualty], squadmates: [actor, casualty],
    world: { width: 1800, height: 1440, walls: [{ x: 500, y: 390, w: 60, h: 80 }], streetSolids: [], structuralSolids: [], geometryRevision: 0 },
    order: 'assist', vehicles: [], perception: { visible: [threat], remembered: [], hazards: [], threat: null } };
  const plan = planScenarioTactics(ctx);
  assert.equal(plan.tactic, 'drag'); assert.equal(plan.drag, true); assert.equal(plan.fire, false);
  assert.ok(plan.moveTarget.x < 486 && plan.moveTarget.y < 470, 'cover lies behind the wall without crossing it');
  const noCover = planScenarioTactics({ ...ctx, actor: soldier(8, { ...actor, id: 8 }), world: { ...ctx.world, walls: [] } });
  assert.notEqual(noCover.tactic, 'drag');
});

test('civilian perspective survives share config normalization only for computer battles', () => {
  const config = normalizeScenarioConfig({ playMode: 'spectate', observerMode: 'civilian', civilians: false, fogOfWar: false });
  assert.equal(config.observerMode, 'civilian'); assert.equal(config.civilians, false);
  assert.equal(generateScenario(config).config.observerMode, 'civilian');
  for (const playMode of ['solo', 'coop', 'versus']) assert.equal(normalizeScenarioConfig({ playMode, observerMode: 'civilian' }).observerMode, 'free');
  assert.equal(normalizeScenarioConfig({ playMode: 'spectate', observerMode: { mode: 'civilian' } }).observerMode, 'free');
});
