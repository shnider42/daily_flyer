import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeArmoredVehicles, damageVehicle, updateArmoredVehicles, repairVehicle, vehicleRepairTarget, publicVehicleView, moveVehicleToward } from '../public/armored-vehicles.mjs';
import { tankCapabilities, tankDamageStatus, tankRepairPlan, tankVisionScale, tankImpactZone, TANK_DAMAGE_LIMITS } from '../public/tank-damage.mjs';

function arena({ team = 'ally', crew = false, cannon = 8, mg = 40, angle = 0 } = {}) {
  const tank = { id: 10, kind: 'tank', name: 'Test tank', team, x: 500, y: 500, angle, turretAngle: angle,
    hp: 2000, maxHp: 2000, mobility: 100, maxMobility: 100, directionalArmor: true, ammo: { cannon, mg },
    crewEnabled: crew, ...(crew ? { crew: { driver: 1, gunner: 2 } } : {}) };
  const squad = crew ? [1, 2].map((id, index) => ({ id, name: index ? 'Mercer' : 'Hale', team: 'squad', x: 500, y: 500, alive: true, downed: false, hp: 100,
    vehicleId: 10, vehicleSeat: index ? 'gunner' : 'driver' })) : [];
  const state = { missionIndex: 0, time: 0, nextId: 10, playerId: crew ? 2 : 1, world: { width: 2400, height: 1900, walls: [], buildings: [] },
    vehicles: [tank], squad, allies: [], enemies: [], civilians: [], survivors: [] };
  initializeArmoredVehicles(state);
  return { state, tank };
}
function hit(state, tank, x, y, damage, extra = {}) {
  const angle = tank.angle || 0;
  return damageVehicle(state, tank, { kind: 'cannon', direct: true, damage,
    x: tank.x + x * Math.cos(angle) - y * Math.sin(angle), y: tank.y + x * Math.sin(angle) + y * Math.cos(angle), ...extra });
}
function run(state, seconds, hooks = {}) {
  for (let index = 0; index < seconds * 30; index++) { state.time += 1 / 30; updateArmoredVehicles(state, 1 / 30, hooks); }
}

test('component hit zones rotate with the actual hull and are identical for both sides', () => {
  const zones = [[47, 0, 'gun'], [47, -12, 'optics'], [-47, 0, 'engine'], [34, -28, 'leftTrack'], [34, 28, 'rightTrack'], [10, 28, 'turret'], [0, 28, 'ammoRack']];
  for (const team of ['ally', 'enemy']) for (const angle of [0, Math.PI / 3, Math.PI]) {
    const { state, tank } = arena({ team, angle });
    for (const [x, y, expected] of zones) {
      const world = { x: tank.x + x * Math.cos(angle) - y * Math.sin(angle), y: tank.y + x * Math.sin(angle) + y * Math.cos(angle), direct: true };
      assert.equal(tankImpactZone(tank, world).zone, expected);
    }
    hit(state, tank, 47, -12, 140);
    assert.equal(tank.tankDamage.components.optics, 0);
    assert.ok(tankVisionScale(tank, 'gunner') < .2);
    assert.ok(tankVisionScale(tank, 'driver') > tankVisionScale(tank, 'gunner'));
  }
});

test('a track failure immobilizes without detonating, disabling the gun or destroying the hull', () => {
  for (const y of [-28, 28]) {
    const { state, tank } = arena();
    const result = hit(state, tank, 34, y, 170);
    assert.equal(tank.tankDamage.components[y < 0 ? 'leftTrack' : 'rightTrack'], 0);
    assert.equal(tank.disabled, true); assert.equal(tank.wreck, false);
    assert.equal(tankCapabilities(tank).canFireCannon, true);
    assert.equal(result.events.some(event => event.blast), false);
    assert.equal(moveVehicleToward(state, tank, { x: 800, y: 500 }, 50, 1), false);
    assert.ok(tankDamageStatus(tank).some(row => /track/.test(row.label)));
  }
});

test('cannon and turret failures have independent human and AI weapon consequences', () => {
  for (const crew of [false, true]) {
    const { state, tank } = arena({ crew });
    const target = { id: 90, x: 900, y: 500, alive: true, hp: 100, team: 'enemy' };
    state.enemies = [target];
    hit(state, tank, 47, 0, 220);
    assert.equal(tank.tankDamage.components.gun, 0);
    assert.equal(tankCapabilities(tank).canMove, true);
    const shots = [];
    if (crew) {
      run(state, .4, { inputFor: () => ({ aimX: 900, aimY: 800 }) });
      assert.ok(tank.turretAngle > .1, 'a broken cannon does not prevent the human using intact traverse');
    }
    run(state, .1, { inputFor: () => ({ aimX: 900, aimY: 500 }), combatLOS: () => true, fire: (...args) => shots.push(args[3]) });
    run(state, 15, { inputFor: () => ({ aimX: 900, aimY: 500, fire: true }), combatLOS: () => true, fire: (...args) => shots.push(args[3]) });
    assert.equal(shots.some(shot => shot.weapon === 'tank-cannon'), false);
    if (!crew) assert.ok(shots.some(shot => shot.weapon === 'vehicle-mg'), 'AI may still use an intact coaxial gun against infantry');
  }
  const { state, tank } = arena({ crew: true });
  hit(state, tank, 10, 28, 160);
  assert.equal(tank.tankDamage.components.turret, 0);
  const originalRelative = tank.turretAngle - tank.angle;
  state.playerId = 1;
  run(state, .5, { inputFor: () => ({ moveX: 0, moveY: 1 }), combatLOS: () => true });
  assert.ok(tank.angle > 0);
  assert.ok(Math.abs((tank.turretAngle - tank.angle) - originalRelative) < 1e-8, 'jammed traverse stays fixed to the turning hull');
});

test('shattered optics reduce AI acquisition without removing working weapons', () => {
  for (const team of ['ally', 'enemy']) {
    const { state, tank } = arena({ team });
    const targets = [{ id: 90, x: 900, y: 500, alive: true, hp: 100, vehicleId: null }];
    if (team === 'enemy') state.squad = targets; else state.enemies = targets;
    hit(state, tank, 47, -12, 140);
    assert.equal(tankCapabilities(tank).canFireCannon, true);
    let shots = 0;
    run(state, 15, { combatLOS: () => true, fire: () => shots++ });
    assert.equal(shots, 0, 'an AI with broken optics cannot acquire distant targets');
    targets[0].x = 580;
    run(state, 5, { combatLOS: () => true, fire: () => shots++ });
    assert.ok(shots > 0, 'nearby emergency vision still supports close defense');
  }
});

test('untreated engine fire heats ammunition, then consumes it over separate timed cookoff bursts', () => {
  const { state, tank } = arena();
  const initial = hit(state, tank, -47, 0, 120);
  assert.equal(tank.tankDamage.fire, 'burning'); assert.equal(tank.wreck, false);
  assert.equal(initial.events.some(event => event.blast), false);
  assert.equal(tankCapabilities(tank).canMove, false); assert.equal(tankCapabilities(tank).canFireCannon, false);
  const events = [];
  run(state, TANK_DAMAGE_LIMITS.fireSeconds - .1, { tankEvent: (s, v, event) => events.push(event) });
  assert.equal(tank.wreck, false); assert.deepEqual(tank.ammo, { cannon: 8, mg: 40 });
  run(state, .3, { tankEvent: (s, v, event) => events.push(event) });
  assert.equal(tank.wreck, true); assert.equal(tank.tankDamage.destruction, 'cookoff');
  assert.deepEqual(tank.ammo, { cannon: 8, mg: 40 }, 'starting cookoff does not erase ammunition instantly');
  run(state, .4, { tankEvent: (s, v, event) => events.push(event) });
  assert.ok(tank.ammo.cannon > 0 && tank.ammo.cannon < 8);
  run(state, 8, { tankEvent: (s, v, event) => events.push(event) });
  const bursts = events.filter(event => event.type === 'cookoff-burst');
  assert.equal(bursts.length, 4);
  assert.equal(new Set(events.map(event => event.id)).size, events.length);
  assert.equal(bursts.reduce((sum, event) => sum + event.roundsSpent, 0), 8);
  assert.equal(bursts.reduce((sum, event) => sum + event.mgSpent, 0), 40);
  assert.ok(bursts.at(-1).at - bursts[0].at >= 3.5);
  assert.deepEqual(tank.ammo, { cannon: 0, mg: 0 }); assert.equal(tank.tankDamage.fire, 'burned-out');
  assert.equal(repairVehicle(state, tank.id), false);
});

test('a destructive ammunition hit detonates immediately only when ammunition remains', () => {
  for (const armed of [true, false]) {
    const { state, tank } = arena({ cannon: armed ? 8 : 0, mg: armed ? 40 : 0 });
    const result = hit(state, tank, 0, 28, 240);
    const explosion = result.events.find(event => event.type === 'ammo-detonation');
    assert.equal(!!explosion, armed);
    assert.equal(tank.wreck, armed);
    if (armed) { assert.ok(explosion.blast.radius > 100); assert.equal(tank.tankDamage.destruction, 'ammo-detonation'); }
    assert.deepEqual(tank.ammo, { cannon: 0, mg: 0 });
  }
});

test('ordinary hull destruction and distant splash do not invent internal ammunition explosions', () => {
  const { state, tank } = arena();
  const splash = hit(state, tank, -47, 0, 120, { direct: false });
  assert.equal(splash.events[0].zone, 'hull'); assert.equal(tank.tankDamage.components.engine, 100);
  assert.equal(tank.tankDamage.fire, 'none');
  const result = damageVehicle(state, tank, { kind: 'cannon', damage: 5000 });
  assert.equal(result.destroyed, true); assert.equal(tank.tankDamage.destruction, 'hull');
  assert.equal(result.events.some(event => event.blast), false);
});

test('extinguishing and component repair remain separate and never restore hull health or ammunition', () => {
  const { state, tank } = arena(); hit(state, tank, -47, 0, 120);
  const actor = { id: 99, x: 500, y: 590, alive: true, downed: false };
  const hp = tank.hp, ammo = { ...tank.ammo };
  assert.equal(vehicleRepairTarget(state, actor).component, 'fire');
  assert.equal(tankRepairPlan(tank).duration, 4);
  assert.equal(repairVehicle(state, tank.id, 'engine'), false, 'a component repair cannot skip extinguishing');
  assert.equal(repairVehicle(state, tank.id, 'fire'), true);
  assert.equal(tank.tankDamage.fire, 'none'); assert.equal(tank.disabled, true);
  const events = []; run(state, 10, { tankEvent: (s, v, event) => events.push(event) });
  assert.equal(tank.wreck, false); assert.equal(events.filter(event => event.type === 'fire-out').length, 1);
  assert.equal(repairVehicle(state, tank.id, 'engine'), true);
  assert.equal(tank.disabled, false); assert.equal(tank.hp, hp); assert.deepEqual(tank.ammo, ammo);
});

test('a repaired human cannon requires a new release after the repair revision', () => {
  const { state, tank } = arena({ crew: true });
  hit(state, tank, 47, 0, 220);
  const neutral = { aimX: 900, aimY: 500 }, trigger = { ...neutral, fire: true }, shots = [];
  const hooks = input => ({ inputFor: () => input, fire: (s, v, target, shot) => shots.push(shot) });
  run(state, 8, hooks(neutral));
  const before = tank.tankDamage.weaponRevision;
  const mobility = tank.mobility;
  assert.equal(repairVehicle(state, tank.id, 'gun'), true);
  assert.equal(tank.mobility, mobility, 'a gun repair cannot also repair damaged running gear');
  assert.equal(repairVehicle(state, tank.id, 'gun'), false, 'repeating a completed repair cannot refill aggregate mobility');
  assert.equal(tank.mobility, mobility);
  assert.ok(tank.tankDamage.weaponRevision > before);
  run(state, 1, hooks(trigger)); assert.equal(shots.length, 0, 'neutral input while broken does not arm repaired fire');
  run(state, .1, hooks(neutral)); run(state, .3, hooks(trigger));
  assert.equal(shots.filter(shot => shot.weapon === 'tank-cannon').length, 1);
});

test('empty ammunition permits an engine fire to burn out without a cookoff and public state excludes private schedules', () => {
  const { state, tank } = arena({ cannon: 0, mg: 0 }); hit(state, tank, -47, 0, 120);
  const events = []; run(state, 20, { tankEvent: (s, v, event) => events.push(event) });
  assert.equal(tank.wreck, false); assert.equal(tank.tankDamage.fire, 'burned-out');
  assert.equal(events.some(event => event.blast || event.type === 'cookoff-started'), false);
  tank.heatingUntil = 1234; tank.tankDamage.nextBurstAt = 12;
  tank.tankDamage.lastImpact.nextBurstAt = 99; tank.tankDamage.lastEvent.heatingUntil = 1234;
  const view = publicVehicleView(tank);
  assert.equal(view.heatingUntil, undefined); assert.equal(view.tankDamage.nextBurstAt, undefined);
  assert.equal(view.tankDamage.lastImpact.nextBurstAt, undefined); assert.equal(view.tankDamage.lastEvent.heatingUntil, undefined);
  assert.notEqual(view.tankDamage.components, tank.tankDamage.components);
  assert.deepEqual(view.tankDamage.components, tank.tankDamage.components);
});
