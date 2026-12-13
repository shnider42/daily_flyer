import test from 'node:test';
import assert from 'node:assert/strict';
import { ballisticProfile, enemyProfile } from '../public/combat-profiles.mjs';
import { roleProfile } from '../public/squad-roles.mjs';
import { MAX_ACTIVE_PROJECTILES, canSpawnProjectile, infantryBallistics, projectileFlightFields,
  projectileImpact, projectileStepTime, rangeScale, weaponEngagementRange, publicProjectileView } from '../public/projectile-ballistics.mjs';
import { projectileStreak } from '../public/gunplay-visuals.mjs';
import { createGame, step, rebuildNavigationGrid } from '../public/sim.mjs';
import { createScenarioGame, stepScenario, scenarioView, setScenarioHumans } from '../public/scenario-combat.mjs';
import { applyVehicleProfile, getVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeTankDamage } from '../public/tank-damage.mjs';
import { initializeVehicleOperation, takeVehicleShot } from '../public/vehicle-operation.mjs';

const base = { seed: 142, mapSeed: 221, mapSize: 4200, mapType: 'rural', playMode: 'versus',
  alliedSquads: 0, enemySquads: 0, civilians: false, vehicles: false, dynamicEvents: false,
  reinforcements: false, fogOfWar: true, gameType: 'elimination', timeLimit: 0, revives: false };
function clearWorld(s) {
  for (const key of ['buildings','walls','streetSolids','structuralSolids','navigationSolids','terrain','props']) s.world[key] = [];
  s.world.geometryRevision++; s.vehicles = []; s.civilians = []; s.allies = [];
  rebuildNavigationGrid(s);
}
function scenario(config = {}) {
  const s = createScenarioGame({ config: { ...base, ...config } });
  setScenarioHumans(s, s.squad.map(a => a.id)); clearWorld(s);
  s.squad.forEach((a, i) => Object.assign(a, { x: 200 + i * 300, y: 2600, hp: 1000, maxHp: 1000, cooldown: 0 }));
  return s;
}
function runScenario(s, seconds) { for (let i = 0; i < Math.ceil(seconds * 60); i++) stepScenario(s, {}, 1 / 60); }
function straightShot(s, source) {
  stepScenario(s, { [source.id]: { fire: true, aimX: source.x + 3000, aimY: source.y } }, 1 / 120);
  const shot = s.bullets.find(b => b.owner === source.id); assert.ok(shot);
  // Remove random aim dispersion to isolate authoritative range and impact.
  const speed = Math.hypot(shot.vx, shot.vy);
  Object.assign(shot, { x: source.x + shot.travelled, y: source.y, vx: speed, vy: 0 });
  return shot;
}
function round(s, extra = {}) {
  return { id: ++s.nextId, x: 200, y: 300, px: 200, py: 300, vx: 2200, vy: 0,
    team: 'squad', faction: 'blue', owner: s.squad[0].id, weapon: 'rifle', damage: 24,
    ttl: 1800 / 2200, rangeRemaining: 1800, originX: 200, originY: 300, firedAt: s.time,
    ...projectileFlightFields(ballisticProfile('rifle')), ...extra };
}

test('weapon-specific falloff is continuous, monotone and preserves close damage', () => {
  for (const weapon of ['rifle','support','hostile','hostile_support','compact','assault','pistol','sniper','vehicle-mg']) {
    const p = ballisticProfile(weapon), b = { weapon, damage: 100, ...projectileFlightFields(p) };
    assert.equal(projectileImpact(b, 0).damage, 100);
    assert.equal(projectileImpact(b, p.effectiveRange).damage, 100);
    assert.ok(Math.abs(projectileImpact(b, p.effectiveRange + .01).damage - 100) < .001);
    let previous = 100;
    for (let distance = 0; distance <= p.range; distance += 10) {
      const current = projectileImpact(b, distance).damage;
      assert.ok(Number.isFinite(current) && current > 0 && current <= previous + 1e-9, weapon); previous = current;
    }
    assert.ok(Math.abs(projectileImpact(b, p.range).damage - p.minDamageScale * 100) < 1e-8);
  }
  assert.equal(rangeScale(1200, 600, 1800, .45), .725);
  assert.equal(infantryBallistics('rifle', roleProfile('night')).range, 1200);
  assert.equal(infantryBallistics('rifle', roleProfile('heavy')).range, 1500);
  assert.equal(weaponEngagementRange(roleProfile('rifleman')), 600);
  assert.equal(enemyProfile('rifleman').range, 450);
  assert.equal(enemyProfile('sniper').range, 760);
});

test('both factions physically hit beyond old range, with reduced damage and no expanded sight', () => {
  const losses = [];
  for (const faction of ['blue', 'red']) {
    const s = scenario(), source = s.squad.find(a => a.faction === faction), target = s.squad.find(a => a.faction !== faction);
    Object.assign(source, { x: 200, y: 300 }); Object.assign(target, { x: 1400, y: 300 });
    assert.equal(scenarioView(s, faction).enemies.some(a => a.id === target.id), false);
    const shot = straightShot(s, source); assert.equal(shot.maxRange, 1800);
    runScenario(s, .65); const loss = target.maxHp - target.hp; losses.push(loss);
    assert.ok(loss > 16 && loss < 20, 'a rifle hit near 1200 units retains useful, reduced damage');
    assert.equal(scenarioView(s, faction).enemies.some(a => a.id === target.id), false, 'a hit grants no remote vision');
    assert.equal(s.bullets.includes(shot), false);
  }
  assert.equal(losses[0], losses[1]);
  const near = scenario(), source = near.squad[0], target = near.squad[4];
  Object.assign(source, { x: 200, y: 300 }); Object.assign(target, { x: 500, y: 300 });
  straightShot(near, source); runScenario(near, .2); assert.equal(target.maxHp - target.hp, 24);
});

test('a distant wall is still the first impact and navigation-only water cannot absorb bullets', () => {
  for (const wall of [false, true]) {
    const s = scenario(), source = s.squad[0], target = s.squad[4];
    Object.assign(source, { x: 200, y: 300 }); Object.assign(target, { x: 1400, y: 300 });
    s.world.navigationSolids = [{ x: 700, y: 100, w: 200, h: 500, points: [
      { x: 700, y: 100 }, { x: 900, y: 100 }, { x: 900, y: 600 }, { x: 700, y: 600 }] }];
    if (wall) s.world.walls = [{ id: 'distant-partition', x: 1000, y: 200, w: 2, h: 200 }];
    s.world.geometryRevision++;
    const shot = straightShot(s, source); runScenario(s, .7);
    assert.equal(target.hp < target.maxHp, !wall);
    if (wall) assert.ok(Math.abs(shot.x - 1000) < 1e-8);
  }
});

test('range exhaustion caps the last segment even when its remaining TTL is longer', () => {
  const s = scenario(), target = s.squad[4]; Object.assign(target, { x: 345, y: 300 });
  const b = round(s, { rangeRemaining: 100, ttl: 5 }); s.bullets = [b];
  assert.equal(projectileStepTime(b, .1), 100 / 2200);
  stepScenario(s, {}, .05);
  assert.equal(b.x, 300); assert.equal(b.travelled, 100); assert.equal(b.rangeRemaining, 0);
  assert.equal(s.bullets.length, 0); assert.equal(target.hp, target.maxHp);
});

test('a rifle AI does not acquire a distant player merely because its bullets travel farther', () => {
  const s = scenario(), source = s.squad[0], hostile = s.squad[4];
  Object.assign(source, { x: 200, y: 300 }); Object.assign(hostile, { x: 1400, y: 300 });
  setScenarioHumans(s, s.squad.filter(a => a !== hostile).map(a => a.id));
  runScenario(s, .8);
  assert.equal(s.soundEvents.some(e => e.type === 'shot' && e.actorId === hostile.id), false);
  assert.equal(hostile.ammo, hostile.magSize);
});

test('large bullet populations retain older live rounds and reject excess shots before spending ammo', () => {
  const s = scenario(), source = s.squad[0]; Object.assign(source, { x: 200, y: 1600 });
  s.bullets = Array.from({ length: 501 }, (_, i) => round(s, { x: 100 + i, vx: 100, ttl: 18 }));
  const oldest = s.bullets[0]; stepScenario(s, {}, 1 / 60);
  assert.equal(s.bullets.length, 501); assert.equal(s.bullets[0], oldest); assert.ok(oldest.x > 100);
  s.bullets = Array.from({ length: MAX_ACTIVE_PROJECTILES }, (_, i) => round(s, { x: 100 + i, vx: 100, ttl: 18 }));
  const first = s.bullets[0], ammo = source.ammo; assert.equal(canSpawnProjectile(s), false);
  stepScenario(s, { [source.id]: { fire: true, aimX: 3500, aimY: source.y } }, 1 / 60);
  assert.equal(source.ammo, ammo); assert.equal(source.cooldown, 0);
  assert.equal(s.bullets.length, MAX_ACTIVE_PROJECTILES); assert.equal(s.bullets[0], first);
});

test('one slow near pass suppresses once across ticks and never through a shielding wall', () => {
  for (const shield of [false, true]) {
    const s = scenario({ suppression: true }), target = s.squad[4]; Object.assign(target, { x: 400, y: 325 });
    if (shield) { s.world.walls = [{ x: 340, y: 311, w: 120, h: 2 }]; s.world.geometryRevision++; }
    s.bullets = [round(s, { x: 365, y: 300, vx: 200, ttl: 5, rangeRemaining: 1000 })];
    let increases = 0, prior = 0;
    for (let i = 0; i < 12; i++) { stepScenario(s, {}, 1 / 60); if (target.suppression > prior + 1e-9) increases++; prior = target.suppression; }
    assert.equal(increases, shield ? 0 : 1); assert.equal(target.hp, target.maxHp);
    assert.ok(target.suppression <= .12);
  }
});

test('visible incoming rounds do not disclose hidden shooter origins or reconstructable flight ages', () => {
  const s = scenario(), own = s.squad[0], hostile = s.squad[4];
  Object.assign(own, { x: 200, y: 300 }); Object.assign(hostile, { x: 1400, y: 300 });
  const incoming = round(s, { faction: 'red', owner: hostile.id, sourceActorId: hostile.id, x: 500, px: 510, vx: -2200,
    originX: 1400, travelled: 900, rangeRemaining: 900, ttl: 900 / 2200, nearPassIds: [own.id] });
  const outgoing = round(s, { x: 800, travelled: 600 }); s.bullets = [incoming, outgoing];
  const view = scenarioView(s, 'blue'), visible = view.bullets.find(b => b.id === incoming.id);
  assert.ok(visible); assert.equal(view.enemies.some(a => a.id === hostile.id), false);
  for (const key of ['originX','originY','owner','sourceActorId','travelled','rangeRemaining','maxRange','range','firedAt','ttl','nearPassIds','damageFalloffStart','minDamageScale','penetrationFalloffStart','minPenetrationScale']) assert.equal(Object.hasOwn(visible, key), false, key);
  assert.equal(visible.x, 500); assert.equal(visible.vx, -2200);
  assert.equal(view.bullets.find(b => b.id === outgoing.id).travelled, 600);
});

test('shared packet projection hides unseen NPC rounds, strips hidden source IDs and preserves the drawn tracer', () => {
  const b = { id: 42, x: 600, y: 300, px: 280, py: 300, vx: 6400, vy: 0, team: 'enemy', weapon: 'hostile',
    owner: 888, sourceActorId: 888, originX: 280, originY: 300, firedAt: .1, ttl: .2, travelled: 320,
    rangeRemaining: 1480, maxRange: 1800, damageFalloffStart: 600, minDamageScale: .45,
    nearPassIds: [2], privateTarget: { id: 777, x: 1800, y: 300 } };
  const original = structuredClone(b);
  assert.equal(publicProjectileView(b), null);
  assert.equal(publicProjectileView({ ...b, team: 'allied' }, { owned: false, visible: false }), null);
  const view = publicProjectileView(b, { visible: true, knownSourceIds: new Set([2]) });
  for (const key of ['owner','sourceActorId','originX','originY','firedAt','ttl','travelled','rangeRemaining','maxRange','damageFalloffStart','minDamageScale','nearPassIds','privateTarget']) assert.equal(Object.hasOwn(view, key), false, key);
  assert.equal(view.px, 552, 'only the short current tracer tail is sent');
  assert.deepEqual(projectileStreak(view), projectileStreak(b));
  assert.equal(publicProjectileView(b, { visible: true, knownSourceIds: new Set([888]) }).owner, 888);
  const own = publicProjectileView(b, { owned: true }); assert.ok(own); assert.equal(own.travelled, 320);
  assert.equal(Object.hasOwn(own, 'nearPassIds'), false); assert.deepEqual(projectileStreak(own), projectileStreak(b));
  assert.deepEqual(b, original, 'projection cannot alter authority flight state');
});

test('AP loses penetration at long range while HE payload and utility ranges remain intact', () => {
  const v = { id: 99, profileId: 'blue-recon', x: 0, y: 0, angle: 0, turretAngle: 0 };
  applyVehicleProfile(v); initializeTankDamage(v); initializeVehicleOperation(v);
  const state = { time: 0, bullets: [] }, p = getVehicleProfile(v);
  for (const type of ['AP','HE','SMOKE','FLARE']) {
    v.operation.chamberedAmmo = type; const shot = takeVehicleShot(state, v); assert.ok(shot);
    const close = projectileImpact(shot, 500), far = projectileImpact(shot, 3000);
    assert.equal(close.damage, far.damage, 'shell explosive payload does not fade with distance');
    if (type === 'AP') { assert.equal(shot.range, 3000); assert.equal(close.penetration, p.penetration); assert.ok(far.penetration < close.penetration); }
    if (type === 'HE') { assert.equal(shot.range, 3000); assert.equal(close.penetration, far.penetration); assert.equal(far.damage, p.heDamage); }
    if (type === 'SMOKE') assert.equal(shot.range, 850);
    if (type === 'FLARE') assert.equal(shot.range, 1500);
  }
  state.bullets = Array(MAX_ACTIVE_PROJECTILES).fill({}); v.operation.chamberedAmmo = 'AP';
  assert.equal(takeVehicleShot(state, v), null); assert.equal(v.operation.chamberedAmmo, 'AP');
});

test('campaign rifles use the same long-distance damage curve as generated operations', () => {
  const s = createGame({ seed: 63, difficulty: 'story', squadRoles: ['rifleman','grenadier','medic','support'] });
  const template = { ...s.enemies[0] }; clearWorld(s);
  s.enemies = []; s.survivors = []; s.maxEnemies = 0; s.spawnTimer = 1e9;
  s.convoyVehicleIds = []; s.armorControl = { version: 1, units: [] }; s.story.opportunities = [];
  const source = s.squad[0]; Object.assign(source, { x: 200, y: 300, cooldown: 0 });
  for (const a of s.squad.slice(1)) a.alive = false;
  const target = { ...template, id: ++s.nextId, x: 1400, y: 300, home: { x: 1400, y: 300 },
    hp: 1000, maxHp: 1000, alive: true, downed: false, cooldown: 1e9, defensive: true, path: [], pathTimer: 0, radius: 13 };
  s.enemies.push(target);
  step(s, { fire: true, aimX: 2000, aimY: 300 }, 1 / 120);
  const b = s.bullets.find(shot => shot.owner === source.id); assert.ok(b);
  Object.assign(b, { x: b.originX + b.travelled, y: 300, vx: 6400, vy: 0 });
  for (let i = 0; i < 18; i++) step(s, {}, 1 / 60);
  assert.ok(target.maxHp - target.hp > 16 && target.maxHp - target.hp < 20);
  assert.equal(s.bullets.includes(b), false);
});
