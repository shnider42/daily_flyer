import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewState, normalizeState, dispatchEvent, getActiveQuest, getStats, getSkills, spendSkill, canTravel, getDialogue, calculateDamage, QUESTS} from '../dist/progression.mjs';

const event = (s, e) => dispatchEvent(s, e).state;
const repeat = (s, n, e) => {for (let i = 0; i < n; i++) s = event(s, typeof e === 'function' ? e(i) : e); return s;};
function toPiccolo() {
  let s = createNewState('Test');
  s = event(s, {type: 'talk', id: 'roshi'});
  s = repeat(s, 3, i => ({type: 'defeat', kind: 'dummy', id: `dummy-${i}`}));
  s = event(s, {type: 'talk', id: 'roshi'});
  s = repeat(s, 3, i => ({type: 'defeat', kind: 'saibaman', id: `seed-${i}`}));
  s = event(s, {type: 'talk', id: 'piccolo'});
  s = event(s, {type: 'charge', seconds: 4});
  s = repeat(s, 3, {type: 'blast'});
  return s;
}

test('fresh player starts small, on Earth, with healing and no flight', () => {
  const s = createNewState();
  assert.equal(s.level, 1); assert.equal(getStats(s).power, 24);
  assert.equal(getActiveQuest(s).id, 'first-lesson');
  assert.equal(canTravel(s, 'earth'), true); assert.equal(canTravel(s, 'namek'), false);
  assert.equal(s.unlocks.flight, false); assert.equal(s.inventory.senzu, 2);
});

test('full first-session route unlocks flight and distinct worlds without grinding', () => {
  let s = toPiccolo();
  assert.equal(getActiveQuest(s).id, 'piccolo-trial');
  assert.equal(s.unlocks.kiBlast, true); assert.equal(s.unlocks.flight, false);
  assert.equal(s.level, 4); assert.equal(canTravel(s, 'kaio'), true);
  s = event(s, {type: 'defeat', kind: 'piccolo'});
  assert.equal(s.unlocks.flight, true); assert.equal(getActiveQuest(s).id, 'saiyan-arrival');
  assert.equal(canTravel(s, 'namek'), false);
  s = event(s, {type: 'defeat', kind: 'raditz'});
  assert.equal(canTravel(s, 'namek'), true); assert.equal(s.unlocks.beam, true);
  s = event(s, {type: 'travel', world: 'namek'});
  assert.deepEqual(s.position, {x: 0, z: 65});
  s = event(s, {type: 'talk', id: 'dende'});
  s = repeat(s, 4, i => ({type: 'defeat', kind: 'scout', id: `scout-${i}`}));
  s = event(s, {type: 'talk', id: 'elder'});
  s = repeat(s, 3, i => ({type: 'collect', kind: 'dragonball', id: `namek-ball-${i}`}));
  assert.equal(s.questIndex, QUESTS.length); assert.equal(getActiveQuest(s).complete, true);
  assert.equal(s.inventory.namekDragonballs.length, 3); assert.equal(s.inventory.dragonballs.length, 0);
  assert.ok(s.level >= 7); assert.ok(s.level <= 10);
});

test('talking once cannot skip the return-to-Roshi step', () => {
  let s = createNewState();
  s = event(s, {type: 'talk', id: 'roshi'});
  s = repeat(s, 3, {type: 'defeat', kind: 'dummy'});
  assert.equal(getActiveQuest(s).id, 'return-to-roshi');
  assert.equal(getActiveQuest(s).progress, 0); assert.equal(getActiveQuest(s).target, 1);
  assert.equal(s.unlocks.kiBlast, false);
  s = event(s, {type: 'talk', id: 'roshi'});
  assert.equal(s.unlocks.kiBlast, true);
});

test('repeating Roshi conversation during dummy training cannot pre-complete the return', () => {
  let s = createNewState();
  s = repeat(s, 6, {type: 'talk', id: 'roshi'});
  s = repeat(s, 3, {type: 'defeat', kind: 'dummy'});
  assert.equal(getActiveQuest(s).id, 'return-to-roshi');
  assert.equal(s.unlocks.kiBlast, false);
  s = event(s, {type: 'talk', id: 'roshi'});
  assert.equal(s.unlocks.kiBlast, true);
});

test('exploration before quest assignment does not create dead ends', () => {
  let s = createNewState();
  s = repeat(s, 3, i => ({type: 'defeat', kind: 'dummy', id: `early-dummy-${i}`}));
  s = repeat(s, 3, i => ({type: 'defeat', kind: 'saibaman', id: `early-seed-${i}`}));
  s = event(s, {type: 'defeat', kind: 'piccolo'});
  s = event(s, {type: 'defeat', kind: 'raditz'});
  assert.equal(s.questIndex, 0);
  s = event(s, {type: 'talk', id: 'roshi'});
  assert.equal(getActiveQuest(s).id, 'return-to-roshi');
  s = event(s, {type: 'talk', id: 'roshi'});
  assert.equal(getActiveQuest(s).id, 'mountain-master');
  s = event(s, {type: 'talk', id: 'piccolo'});
  s = event(s, {type: 'charge', seconds: 4}); s = repeat(s, 3, {type: 'blast'});
  assert.equal(getActiveQuest(s).id, 'another-sky'); assert.equal(s.unlocks.flight, true); assert.equal(s.unlocks.namek, true);
});

test('ki practice requires charging AND actual unlocked blasts', () => {
  let s = createNewState();
  s = repeat(s, 10, {type: 'blast'}); s = event(s, {type: 'charge', seconds: 30});
  assert.equal(s.totals.blasts, 0); assert.equal(s.totals.chargeSeconds, 0);
  s = toPiccolo(); s.questIndex = 5; s.totals.blasts = 0; s.completedQuests = s.completedQuests.slice(0, 5);
  s = event(s, {type: 'charge', seconds: 4});
  assert.equal(getActiveQuest(s).id, 'quiet-force');
  s = repeat(s, 3, {type: 'blast'});
  assert.equal(getActiveQuest(s).id, 'piccolo-trial');
});

test('duplicate collectible and boss events cannot farm rewards', () => {
  let s = event(createNewState(), {type: 'collect', kind: 'dragonball', id: 'earth-ball-1'});
  const xp = s.xp;
  let result = dispatchEvent(s, {type: 'collect', kind: 'dragonball', id: 'earth-ball-1'});
  assert.equal(result.success, false); assert.equal(result.state.xp, xp); assert.equal(result.state.inventory.dragonballs.length, 1);
  s = event(s, {type: 'defeat', kind: 'raditz'});
  result = dispatchEvent(s, {type: 'defeat', kind: 'raditz'});
  assert.equal(result.success, false); assert.deepEqual(result.state, s);
});

test('all seven Earth balls grant a single durable wish', () => {
  let s = createNewState();
  s = repeat(s, 7, i => ({type: 'collect', kind: 'dragonball', id: `earth-ball-${i}`}));
  assert.equal(s.wishes, 1); assert.equal(s.inventory.senzu, 5);
  const stats = getStats(s), points = s.skillPoints;
  s = event(normalizeState(JSON.stringify(s)), {type: 'collect', kind: 'dragonball', id: 'earth-ball-6'});
  assert.equal(s.wishes, 1); assert.equal(s.skillPoints, points); assert.deepEqual(getStats(s), stats);
  s = event(s, {type: 'collect', kind: 'dragonball', id: 'earth-ball-impossible-eighth'});
  assert.equal(s.inventory.dragonballs.length, 7);
});

test('malformed and partially older saves recover with bounded values', () => {
  assert.deepEqual(normalizeState('{bad'), createNewState());
  const s = normalizeState({name: '<script>Ax</script>', level: Infinity, xp: -3, skillPoints: -9, allocations: {body: 400, ki: '2'}, inventory: {dragonballs: ['a', 'a', null]}, world: 'namek', position: {x: Infinity, z: 1e99}, unlocks: null, totals: {kills: null}});
  assert.equal(s.level, 1); assert.equal(s.xp, 0); assert.equal(s.skillPoints, 0);
  assert.equal(s.allocations.body, 5); assert.equal(s.allocations.ki, 2);
  assert.deepEqual(s.inventory.dragonballs, ['a']); assert.equal(s.world, 'earth');
  assert.deepEqual(s.position, {x: 10, z: 60}); assert.equal(s.name.includes('<'), false);
  assert.ok(Number.isFinite(getStats(s).maxHp));
});

test('save normalization is idempotent and events never mutate caller state', () => {
  const s = toPiccolo(), snapshot = JSON.stringify(s);
  const n = normalizeState(s);
  assert.deepEqual(normalizeState(n), n);
  dispatchEvent(s, {type: 'defeat', kind: 'piccolo'});
  assert.equal(JSON.stringify(s), snapshot);
});

test('skill costs, rank limits, and beam prerequisite work', () => {
  let s = createNewState();
  assert.equal(spendSkill(s, 'body').success, false);
  s.level = 5; s.skillPoints = 8;
  s = spendSkill(s, 'ki').state; assert.equal(s.unlocks.beam, false);
  s = spendSkill(s, 'ki').state; assert.equal(s.unlocks.beam, true); assert.equal(s.skillPoints, 6);
  for (let i = 0; i < 4; i++) s = spendSkill(s, 'ki').state;
  assert.equal(s.allocations.ki, 5); assert.equal(s.skillPoints, 3);
  assert.equal(getSkills(s).find(k => k.id === 'ki').available, false);
  assert.equal(spendSkill(s, 'invented').success, false);
});

test('locked travel, training payments, and Senzu consumption are enforced', () => {
  let s = createNewState();
  assert.equal(dispatchEvent(s, {type: 'travel', world: 'namek'}).success, false);
  assert.equal(dispatchEvent(s, {type: 'train', stat: 'body'}).success, false);
  s.inventory.zeny = 100;
  s = event(s, {type: 'train', stat: 'body'}); assert.equal(s.inventory.zeny, 65); assert.equal(s.training.body, 1);
  s = event(s, {type: 'buy-senzu'}); assert.equal(s.inventory.senzu, 3); assert.equal(s.inventory.zeny, 5);
  s = repeat(s, 3, {type: 'use-senzu'}); assert.equal(s.inventory.senzu, 0);
  assert.equal(dispatchEvent(s, {type: 'use-senzu'}).success, false);
});

test('dialogue exposes sparring only after the required ki practice', () => {
  const s = toPiccolo();
  assert.equal(getDialogue(s, 'piccolo').action, 'spar');
  assert.equal(getDialogue(createNewState(), 'piccolo').action, undefined);
  assert.equal(getDialogue(s, 'king-kai').action, 'training');
});

test('defensive damage and dodge windows have deterministic effects', () => {
  assert.equal(calculateDamage({base: 30}), 30);
  assert.equal(calculateDamage({base: 30, blocking: true, guardReduction: .6}), 12);
  assert.equal(calculateDamage({base: 30, dodging: true}), 0);
  assert.equal(calculateDamage({base: 5, defense: 100}), 1);
});

test('Kaio training orbs restore ki through one-time adapter rewards', () => {
  const start = createNewState();
  let r = dispatchEvent(start, {type: 'collect', kind: 'ki', id: 'kaio-orb-1'});
  assert.ok(r.rewards.some(x => x.type === 'restore-ki' && x.amount === 35));
  assert.equal(r.state.xp, 12);
  r = dispatchEvent(r.state, {type: 'collect', kind: 'ki', id: 'kaio-orb-1'});
  assert.equal(r.success, false); assert.equal(r.rewards.length, 0); assert.equal(r.state.xp, 12);
});
