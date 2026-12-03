import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, getWeapon } from '../public/content.mjs';
import { TARGET_TYPES, STEEL_THICKNESSES, STEEL_GRADES, MAX_TARGET_HOLES, PROJECTILE_PROFILES, getTargetDefinition, createTargetDamage, resolveTargetImpact, applyTargetDamage, pointInTargetHole } from '../public/target-response.mjs';

const steel = (thicknessMm = 8, grade = 'mild') => ({ material: 'steel', thicknessMm, grade, width: .62, height: .62 });
const resolve = (id, spec, context = {}, state) => resolveTargetImpact(getWeapon(id), spec, context, state);

test('the target catalog contains nine distinct material sets and retains existing ids', () => {
  assert.equal(TARGET_TYPES.length, 9);
  assert.equal(new Set(TARGET_TYPES.map(t => t.id)).size, 9);
  assert.equal(new Set(TARGET_TYPES.map(t => t.material)).size, 9);
  for (const id of ['paper', 'steel', 'bottles', 'cardboard', 'cans', 'clays', 'wood', 'concrete', 'jugs']) {
    const item = getTargetDefinition(id);
    assert.equal(item.id, id); assert.ok(item.label && item.description && item.count > 0);
    assert.ok(Object.isFrozen(item));
  }
  assert.equal(getTargetDefinition('missing').id, 'paper');
  assert.deepEqual(STEEL_THICKNESSES, [3, 8, 16]);
  assert.deepEqual(STEEL_GRADES.map(g => g.id), ['mild', 'hardened']);
  for (const weapon of WEAPONS) assert.ok(Object.isFrozen(PROJECTILE_PROFILES[weapon.id]), weapon.id);
});

test('a BB plinks off steel while a heavy rifle perforates it with a different audible response', () => {
  const bb = resolve('red-ryder', steel()), heavy = resolve('barrett', steel());
  assert.equal(bb.outcome, 'plink'); assert.equal(bb.damage, 0); assert.equal(bb.holeRadius, 0); assert.equal(bb.perforated, false);
  assert.equal(heavy.outcome, 'perforate'); assert.ok(heavy.damage > 0); assert.ok(heavy.holeRadius > .006); assert.ok(heavy.perforated);
  assert.ok(heavy.strength > bb.strength * 3); assert.ok(heavy.debris > bb.debris); assert.ok(heavy.impulse > bb.impulse);
  assert.ok(heavy.ring < bb.ring, 'perforated steel should have a shorter, duller resonant contribution');
});

test('thickness and grade change the outcome rather than merely scaling the decal', () => {
  assert.equal(resolve('remington700', steel(3, 'mild')).outcome, 'perforate');
  assert.equal(resolve('remington700', steel(3, 'hardened')).outcome, 'dent');
  assert.equal(resolve('barrett', steel(8, 'mild')).outcome, 'perforate');
  assert.equal(resolve('barrett', steel(16, 'hardened')).outcome, 'dent');
  assert.ok(resolve('boys', steel(3)).impulse > resolve('boys', steel(16)).impulse);
  assert.equal(resolve('barrett', steel(16, 'hardened')).perforated, false);
});

test('the Boys has a modestly larger authored opening and a visibly broader torn zone than the Barrett', () => {
  for(const thickness of [3,8]){
    const barrett=resolve('barrett',steel(thickness)),boys=resolve('boys',steel(thickness));
    assert.equal(barrett.perforated,true);assert.equal(boys.perforated,true);
    assert.ok(boys.holeRadius/barrett.holeRadius>1.25&&boys.holeRadius/barrett.holeRadius<1.5);
    assert.ok(boys.tearRadius/barrett.tearRadius>1.6&&boys.tearRadius/barrett.tearRadius<2);
    assert.ok(boys.tearStrength>barrett.tearStrength);assert.ok(boys.tearRadius>boys.holeRadius);
    assert.ok(boys.retainedImpulse>barrett.retainedImpulse);
  }
  const stopped=resolve('boys',steel(16,'hardened')),through=resolve('boys',steel(3));
  assert.equal(stopped.perforated,false);assert.equal(stopped.tearRadius,0);assert.ok(stopped.retainedImpulse>through.retainedImpulse,'a through-shot retained all of its impulse in the target');
});

test('five new projectile profiles preserve rifle, pistol and broad slow-bullet response differences',()=>{
  const expected={akm:700,mp5:400,fal:830,trg42:880,marlin1895:580};
  for(const [id,speed]of Object.entries(expected)){assert.ok(Object.isFrozen(PROJECTILE_PROFILES[id]));assert.equal(PROJECTILE_PROFILES[id].speed,speed);}
  const response=id=>resolveTargetImpact({id,velocity:expected[id]},steel(3));
  assert.equal(response('mp5').projectileFamily,'pistol');assert.equal(response('mp5').perforated,false);
  assert.equal(response('akm').perforated,true);assert.equal(response('fal').perforated,true);assert.ok(response('trg42').holeRadius>response('fal').holeRadius);
  assert.equal(response('marlin1895').projectileFamily,'large-bore');assert.equal(response('marlin1895').perforated,false);assert.ok(response('marlin1895').strength>response('mp5').strength);
});

test('retained projectile speed and oblique incidence can prevent a penetration', () => {
  const full = resolve('barrett', steel(), { velocity: { x: 0, y: 0, z: -850 }, normal: { x: 0, y: 0, z: 1 } });
  const slow = resolve('barrett', steel(), { velocity: { x: 0, y: 0, z: -200 }, normal: { x: 0, y: 0, z: 1 } });
  const oblique = resolve('barrett', steel(), { velocity: { x: 840, y: 0, z: -100 }, normal: { x: 0, y: 0, z: 1 } });
  assert.ok(full.perforated); assert.equal(slow.perforated, false); assert.equal(oblique.perforated, false);
  assert.ok(slow.strength < full.strength); assert.ok(oblique.incidence < .2);
  assert.equal(full.impactSpeed, 850);
});

test('the broad round ball tears soft targets without inheriting a rifle penetration profile', () => {
  const musket = resolve('brown-bess', { material: 'paper' }), rifle = resolve('remington700', { material: 'paper' });
  assert.equal(musket.projectileFamily, 'round-ball'); assert.equal(musket.outcome, 'tear');
  assert.ok(musket.holeRadius > rifle.holeRadius);
  assert.equal(resolve('brown-bess', steel(3)).outcome, 'dent');
  assert.equal(resolve('remington700', steel(3)).outcome, 'perforate');
});

test('a shotgun contact uses one pellet and cannot borrow the energy of all nine pellets', () => {
  const weapon = getWeapon('remington870'), spec = steel(3);
  const one = resolveTargetImpact({ ...weapon, pellets: 1 }, spec), many = resolveTargetImpact({ ...weapon, pellets: 99 }, spec);
  assert.deepEqual(one, many); assert.equal(one.projectileFamily, 'pellet'); assert.equal(one.perforated, false);
  assert.ok(one.strength < resolve('glock17', spec).strength);
});

test('fragile and soft targets distinguish punctures, cracks, splinters and ruptures', () => {
  const examples = [
    ['paper', 'puncture', 'tear'], ['cardboard', 'puncture', 'tear'],
    ['tin', 'dent', 'split'], ['glass', 'crack', 'shatter'],
    ['ceramic', 'crack', 'shatter'], ['wood', 'thud', 'split'],
    ['concrete', 'thud', 'crack'], ['water', 'leak', 'burst'],
  ];
  for (const [material, weakOutcome, strongOutcome] of examples) {
    const light = resolve('red-ryder', { material }), heavy = resolve('barrett', { material });
    assert.equal(light.outcome, weakOutcome, `${material} light contact`);
    assert.equal(heavy.outcome, strongOutcome, `${material} heavy contact`);
    assert.ok(heavy.damage > light.damage, `${material} damage strength`);
    assert.ok(heavy.debris > light.debris, `${material} debris strength`);
  }
});

test('repeated weak BB strikes cannot erode hardened steel into a fictitious hole', () => {
  const state = createTargetDamage();
  for (let i = 0; i < 5000; i++) {
    const response = resolve('red-ryder', steel(16, 'hardened'), {}, state);
    applyTargetDamage(state, response, { x: (i % 9) * .02, y: 0 });
  }
  assert.equal(state.integrity, 1); assert.equal(state.destroyed, false);
  assert.equal(state.holes.length, 0); assert.equal(state.perforations, 0); assert.equal(state.scuffs, 5000);
  const hard = createTargetDamage();
  for (let i = 0; i < 500; i++) applyTargetDamage(hard, resolve('boys', steel(16, 'hardened'), {}, hard), { x: 0, y: 0 });
  assert.ok(hard.integrity >= .45); assert.equal(hard.destroyed, false); assert.equal(hard.holes.length, 0);
});

test('real perforations reduce remaining plate resonance and retain physical openings', () => {
  const state = createTargetDamage(), rings = [];
  for (const x of [-.18, 0, .18]) {
    const response = resolve('barrett', steel(), { localX: x, localY: 0 }, state);
    rings.push(response.ring); applyTargetDamage(state, response, { x, y: 0 });
  }
  assert.equal(state.perforations, 3); assert.equal(state.holes.length, 3);
  assert.ok(state.integrity < 1 && state.integrity > 0);
  assert.ok(rings[2] < rings[1] && rings[1] < rings[0]);
  assert.ok(pointInTargetHole(state, -.18, 0)); assert.equal(pointInTargetHole(state, -.09, 0), false);
});

test('a shot through an existing opening creates no second contact, damage or scoreable hit', () => {
  const state = createTargetDamage(), spec = steel();
  const hit = resolve('barrett', spec, {}, state); applyTargetDamage(state, hit, { x: .04, y: .03 });
  const before = structuredClone(state), passage = resolve('barrett', spec, { localX: .04, localY: .03 }, state);
  assert.equal(passage.outcome, 'pass-through'); assert.equal(passage.contact, false); assert.equal(passage.strength, 0); assert.equal(passage.damage, 0);
  applyTargetDamage(state, passage, { x: .04, y: .03 }); assert.deepEqual(state, before);
  // Even a stale response cannot be applied into the already open centre.
  applyTargetDamage(state, hit, { x: .04, y: .03 }); assert.deepEqual(state, before);
});

test('overlapping openings keep their exact collision union and contained marks do not multiply', () => {
  const state = createTargetDamage();
  const response = { contact: true, perforated: true, holeRadius: .02, remainingIntegrity: .9, outcome: 'perforate' };
  applyTargetDamage(state, response, { x: 0, y: 0 });
  applyTargetDamage(state, { ...response, remainingIntegrity: .8 }, { x: .03, y: 0 });
  assert.equal(state.holes.length, 2); assert.equal(pointInTargetHole(state, .015, .025), false);
  assert.ok(pointInTargetHole(state, .015, 0));
  applyTargetDamage(state, { ...response, holeRadius: .06, remainingIntegrity: .7 }, { x: .055, y: 0 });
  assert.equal(state.holes.length, 2, 'contained second circle is removed while the partly covered first is retained');
  assert.ok(state.holes.some(hole => hole.radius === .06));
});

test('damage histories stay bounded and a fresh target removes all damage and openings', () => {
  const state = createTargetDamage();
  for (let i = 0; i < 2000; i++) {
    const point = { x: (i % 40) * .025 - .5, y: Math.floor(i / 40) * .025 - .5 };
    const response = resolve('red-ryder', { material: 'paper' }, { localX: point.x, localY: point.y }, state);
    applyTargetDamage(state, response, point);
  }
  assert.ok(state.holes.length <= MAX_TARGET_HOLES); assert.ok(state.hits <= MAX_TARGET_HOLES);
  assert.equal(state.destroyed, true); assert.equal(state.integrity, 0);
  const fresh = createTargetDamage(); assert.equal(fresh.integrity, 1); assert.equal(fresh.holes.length, 0); assert.equal(fresh.hits, 0); assert.equal(fresh.destroyed, false);
});

test('responses are pure and remain finite for every roster/material and malformed kinematics', () => {
  const numeric = ['strength', 'damage', 'remainingIntegrity', 'ring', 'debris', 'impulse', 'retainedImpulse', 'tearStrength'];
  for (const weapon of WEAPONS) for (const target of TARGET_TYPES) {
    const state = createTargetDamage(), before = structuredClone(state);
    for (const speed of [0, .01, .5, 1, 100]) {
      const response = resolveTargetImpact(weapon, { ...target, thicknessMm: Infinity, width: NaN }, { velocity: { x: 0, y: 0, z: -weapon.velocity * speed }, normal: { x: 0, y: 0, z: 1 } }, state);
      for (const key of numeric) assert.ok(Number.isFinite(response[key]) && response[key] >= 0 && response[key] <= 1, `${weapon.id}/${target.id}/${key}`);
      assert.ok(Number.isFinite(response.holeRadius) && response.holeRadius >= 0 && response.holeRadius <= .085);
      assert.ok(Number.isFinite(response.tearRadius)&&response.tearRadius>=0&&response.tearRadius<=.136);
      assert.deepEqual(state, before);
    }
  }
  const malformed = resolve('barrett', steel(), { velocity: { x: NaN, y: 0, z: Infinity } });
  assert.equal(malformed.contact, false); assert.equal(malformed.strength, 0); assert.equal(malformed.damage, 0);
});
