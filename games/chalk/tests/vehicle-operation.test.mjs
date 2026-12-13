import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLE_PROFILES, profileForTeam, getVehicleProfile, vehicleSeats, applyVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation, requestVehicleOperation, vehicleOperationPermissions, advanceVehicleOperation,
  vehicleDriveStep, takeVehicleShot, vehicleSeatVision, publicVehicleOperation, syncVehicleAmmo } from '../public/vehicle-operation.mjs';
import { initializeTankDamage, tankCapabilities, advanceTankDamage } from '../public/tank-damage.mjs';
import { damageVehicle, publicVehicleView, repairVehicle } from '../public/armored-vehicles.mjs';

function arena({ id = 'blue-medium', difficulty = 'hardcore', seat = 'driver', vehicleId = 10 } = {}) {
  const vehicle = { id: vehicleId, profileId: id, x: 500, y: 500, angle: 0, turretAngle: 0, team: 'ally', crewEnabled: true };
  applyVehicleProfile(vehicle); initializeTankDamage(vehicle); initializeVehicleOperation(vehicle, { difficulty });
  vehicle.crew = Object.fromEntries(vehicleSeats(vehicle).map(key => [key, null])); vehicle.crew[seat] = 1;
  const actor = { id: 1, alive: true, downed: false, vehicleId, vehicleSeat: seat };
  const state = { seed: 42, time: 0, playerId: 1, humanIds: [1], squad: [actor], vehicles: [vehicle] };
  return { state, vehicle, actor };
}
function run(game, seconds, options = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30); frame++) {
    game.state.time += 1 / 30; advanceVehicleOperation(game.state, game.vehicle, 1 / 30, options);
  }
}
const action = (game, kind, payload = {}) => requestVehicleOperation(game.state, game.vehicle, game.actor, kind, payload);

test('ten fictional profiles provide four armor roles and an APC on each side with real tradeoffs', () => {
  assert.equal(Object.keys(VEHICLE_PROFILES).length, 10);
  for (const team of ['blue', 'red']) {
    const roles = ['recon', 'light', 'medium', 'heavy', 'apc'].map(role => profileForTeam(team, role));
    assert.equal(new Set(roles.map(p => p.id)).size, 5);
    assert.ok(roles[0].forwardSpeed > roles[1].forwardSpeed && roles[1].forwardSpeed > roles[2].forwardSpeed && roles[2].forwardSpeed > roles[3].forwardSpeed);
    assert.ok(roles[3].armor.front > roles[2].armor.front && roles[2].armor.front > roles[1].armor.front);
    assert.ok(roles.every(p => p.gears >= 3 && p.gears <= 6 && p.trait && p.weakness));
    assert.ok(roles[0].ammo.FLARE > 0 && roles.slice(1).every(p => p.ammo.FLARE === 0));
  }
  assert.ok(VEHICLE_PROFILES['red-heavy'].apDamage > VEHICLE_PROFILES['blue-heavy'].apDamage);
  assert.ok(VEHICLE_PROFILES['red-heavy'].reloadSeconds > VEHICLE_PROFILES['blue-heavy'].reloadSeconds);
  assert.equal(vehicleSeats({ profileId: 'blue-apc' }).length, 9);
  assert.equal(vehicleSeats({ profileId: 'red-apc' }).length, 11);
  assert.deepEqual(vehicleSeats({ kind: 'tank' }), ['driver', 'gunner']);
  assert.equal(getVehicleProfile('__proto__'), null);
});

test('Hardcore requires an engine start, explicit gears and a real shift delay', () => {
  const game = arena(), { vehicle } = game;
  run(game, 3, { driverActive: true, automaticDriver: false, throttle: 1 });
  assert.equal(vehicle.engineRunning, false);
  assert.equal(vehicleDriveStep(vehicle, .1, { throttle: 1 }).travel, 0);
  assert.equal(action(game, 'engine').ok, true); assert.equal(vehicle.engineRunning, false);
  run(game, 1); assert.equal(vehicle.engineRunning, false);
  run(game, 1); assert.equal(vehicle.engineRunning, true);
  assert.equal(vehicleDriveStep(vehicle, .1, { throttle: 1 }).travel, 0, 'neutral has no power');
  assert.equal(action(game, 'gear_up').ok, true);
  assert.equal(action(game, 'gear_up').ok, false, 'a shift in progress cannot be skipped');
  assert.equal(vehicle.operation.gear, 0);
  run(game, .3); assert.equal(vehicle.operation.gear, 0);
  run(game, 1); assert.equal(vehicle.operation.gear, 1);
  assert.ok(vehicleDriveStep(vehicle, .1, { throttle: 1 }).travel > 0);
  vehicle.speed = 30;
  assert.equal(action(game, 'gear_down').ok, true); run(game, 1.1);
  assert.equal(vehicle.operation.gear, 0);
  assert.equal(action(game, 'gear_down').ok, false, 'must brake before engaging reverse');
  vehicle.speed = 0; assert.equal(action(game, 'gear_down').ok, true); run(game, 1.1);
  assert.equal(vehicle.operation.gear, -1);
  assert.ok(vehicleDriveStep(vehicle, .1, { throttle: 1 }).travel < 0, 'W in R drives backwards');
});

test('Basic and Medium assist engine/gears while retaining distinct mass and fuel', () => {
  for (const difficulty of ['basic', 'medium']) {
    const game = arena({ difficulty }), options = { driverActive: true, automaticDriver: true, throttle: 1 };
    for (let frame = 0; frame < 300; frame++) {
      advanceVehicleOperation(game.state, game.vehicle, 1 / 30, options);
      vehicleDriveStep(game.vehicle, 1 / 30, { throttle: 1 });
    }
    assert.equal(game.vehicle.engineRunning, true);
    assert.ok(game.vehicle.operation.gear > 1);
    assert.ok(game.vehicle.speed > 25);
    assert.ok(game.vehicle.operation.fuel < game.vehicle.operation.maxFuel);
  }
  const light = arena({ id: 'blue-light' }).vehicle, heavy = arena({ id: 'blue-heavy' }).vehicle;
  for (const vehicle of [light, heavy]) { vehicle.engineRunning = true; vehicle.operation.gear = getVehicleProfile(vehicle).gears; }
  for (let i = 0; i < 30; i++) { vehicleDriveStep(light, 1 / 30, { throttle: 1 }); vehicleDriveStep(heavy, 1 / 30, { throttle: 1 }); }
  assert.ok(light.speed > heavy.speed * 2, 'heavy acceleration is materially slower');
});

test('engine shutdown/neutral preserve inertia and a heavy vehicle takes longer to brake', () => {
  const light = arena({ id: 'blue-light' }).vehicle, heavy = arena({ id: 'blue-heavy' }).vehicle;
  for (const v of [light, heavy]) { v.speed = 45; v.operation.gear = 0; v.engineRunning = false; }
  const drift = vehicleDriveStep(heavy, .1);
  assert.ok(drift.travel > 4 && heavy.speed > 40, 'engine-off does not instantly stop the hull');
  light.speed = heavy.speed = 45;
  for (let i = 0; i < 10; i++) { vehicleDriveStep(light, .1, { throttle: -1 }); vehicleDriveStep(heavy, .1, { throttle: -1 }); }
  assert.equal(light.speed, 0); assert.ok(heavy.speed > 0);
});

test('component damage progressively reduces motion and zero engine/track prevents movement or restart', () => {
  const game = arena(), v = game.vehicle;
  v.engineRunning = true; v.operation.gear = 5;
  vehicleDriveStep(v, .2, { throttle: 1 }); const healthy = v.speed;
  v.speed = 0; v.tankDamage.components.engine = 30;
  vehicleDriveStep(v, .2, { throttle: 1 }); assert.ok(v.speed < healthy * .6);
  v.engineRunning = false; v.tankDamage.components.engine = 0;
  assert.equal(action(game, 'engine').ok, false); assert.equal(vehicleDriveStep(v, .1, { throttle: 1 }).travel, 0);
  v.tankDamage.components.engine = 100; v.tankDamage.components.leftTrack = 0;
  assert.equal(vehicleDriveStep(v, .1, { throttle: 1 }).travel, 0);
  v.tankDamage.components.leftTrack = 100; v.operation.fuel = 0;
  assert.equal(action(game, 'engine').ok, false);
});

test('Basic solo combines controls without taking another human or reconnect reservation', () => {
  const game = arena({ difficulty: 'basic' }), { vehicle, actor, state } = game;
  assert.deepEqual(vehicleOperationPermissions(state, vehicle, actor), { canDrive: true, canFire: true, canSpot: false, combined: true });
  vehicle.crew.gunner = 2; state.humanIds.push(2);
  assert.equal(vehicleOperationPermissions(state, vehicle, actor).canFire, false);
  state.humanIds = [1]; state.reservedHumanIds = [2];
  assert.equal(vehicleOperationPermissions(state, vehicle, actor).canFire, false);
  state.reservedHumanIds = []; assert.equal(vehicleOperationPermissions(state, vehicle, actor).canFire, true, 'unclaimed AI station can be assisted');
  state.playerId = 3; state.humanIds = [3];
  assert.equal(vehicleOperationPermissions(state, vehicle, actor).combined, false, 'AI cannot seize another AI station');
  state.playerId = 1; vehicle.operation.difficulty = 'medium';
  assert.equal(vehicleOperationPermissions(state, vehicle, actor).canFire, false);
  actor.vehicleSeat = 'passenger1'; vehicle.crew.passenger1 = actor.id; vehicle.crew.driver = null;
  assert.equal(action(game, 'engine').ok, false); assert.equal(action(game, 'reload').ok, false);
});

test('Hardcore selected, loading and chambered ammunition remain distinct and finite', () => {
  const game = arena({ seat: 'gunner' }), { vehicle } = game;
  const initial = vehicle.ammo.cannon;
  assert.equal(takeVehicleShot(game.state, vehicle), null, 'empty breech cannot shoot');
  assert.equal(action(game, 'reload').ok, true);
  assert.equal(vehicle.operation.inventory.AP, getVehicleProfile(vehicle).ammo.AP - 1);
  assert.equal(vehicle.ammo.cannon, initial, 'starting load reserves rather than duplicates a shell');
  run(game, 1); assert.equal(takeVehicleShot(game.state, vehicle), null);
  const remaining = vehicle.operation.loadRemaining;
  run(game, 1, { gunnerActive: false }); assert.equal(vehicle.operation.loadRemaining, remaining, 'empty station cannot continue loading');
  run(game, 6, { gunnerActive: true }); assert.equal(vehicle.operation.chamberedAmmo, 'AP');
  assert.equal(action(game, 'ammo', { ammoType: 'he' }).ok, true);
  assert.equal(vehicle.operation.selectedAmmo, 'HE'); assert.equal(vehicle.operation.chamberedAmmo, 'AP');
  const shot = takeVehicleShot(game.state, vehicle, { actorId: game.actor.id });
  assert.equal(shot.ammoType, 'AP'); assert.equal(shot.actorId, game.actor.id);
  assert.equal(vehicle.ammo.cannon, initial - 1);
  assert.equal(takeVehicleShot(game.state, vehicle), null);
  run(game, 7, { gunnerActive: true, automaticGunner: false }); assert.equal(vehicle.operation.chamberedAmmo, null);
  assert.equal(action(game, 'load').ok, true); run(game, 6);
  assert.equal(vehicle.operation.chamberedAmmo, 'HE');
  assert.equal(action(game, 'unload').ok, true); run(game, 2);
  assert.equal(vehicle.operation.chamberedAmmo, null); assert.equal(vehicle.operation.inventory.HE, getVehicleProfile(vehicle).ammo.HE);
  assert.equal(vehicle.ammo.cannon, initial - 1, 'unloading returns the exact shell once');
});

test('loading a different shell unloads first and cannot be skipped by changing selection mid-load', () => {
  const game = arena({ seat: 'gunner' });
  action(game, 'reload'); action(game, 'ammo', { ammoType: 'HE' }); run(game, 6);
  assert.equal(game.vehicle.operation.chamberedAmmo, 'AP', 'reserved loading shell keeps its type');
  assert.equal(action(game, 'reload').ok, true);
  run(game, .5); assert.equal(game.vehicle.operation.chamberedAmmo, 'AP');
  assert.equal(takeVehicleShot(game.state, game.vehicle), null, 'unloading cannot fire');
  run(game, 8); assert.equal(game.vehicle.operation.chamberedAmmo, 'HE');
  assert.equal(game.vehicle.operation.inventory.AP, getVehicleProfile(game.vehicle).ammo.AP);
});

test('damaged gun/turret slow loading and zero disables fire without consuming a shell', () => {
  const game = arena({ seat: 'gunner' }), v = game.vehicle;
  v.tankDamage.components.gun = 40; action(game, 'reload');
  assert.ok(v.operation.loadRemaining > getVehicleProfile(v).reloadSeconds * 1.4);
  run(game, 10); const rounds = v.ammo.cannon;
  v.tankDamage.components.turret = 0;
  assert.equal(tankCapabilities(v).canFireCannon, false);
  assert.equal(takeVehicleShot(game.state, v), null); assert.equal(v.ammo.cannon, rounds);
  v.tankDamage.components.turret = 50; assert.ok(tankCapabilities(v).traverseScale < .7);
  v.tankDamage.components.gun = 0; assert.equal(takeVehicleShot(game.state, v), null);
});

test('utility shots conserve inventory and cannot produce damaging HE metadata', () => {
  const game = arena({ id: 'blue-recon', seat: 'gunner' });
  for (const type of ['SMOKE', 'FLARE']) {
    assert.equal(action(game, 'ammo', { ammoType: type }).ok, true);
    action(game, 'reload'); run(game, 4);
    const shot = takeVehicleShot(game.state, game.vehicle);
    assert.equal(shot.ammoType, type); assert.equal(shot.damage, 0); assert.equal(shot.blastRadius, 0);
    assert.equal(shot.structuralDamage, 0); assert.ok(shot.range > 0);
    assert.equal(game.vehicle.operation.inventory[type], getVehicleProfile(game.vehicle).ammo[type] - 1);
  }
  const heavy = arena({ id: 'blue-heavy', seat: 'gunner' });
  assert.equal(action(heavy, 'ammo', { ammoType: 'FLARE' }).ok, false);
});

test('seat vision is local to hull/turret; spotter has all-around plus longer directed sight', () => {
  const { vehicle } = arena({ id: 'blue-apc' }); vehicle.angle = .7; vehicle.turretAngle = 2; vehicle.operation.spotterAngle = 4;
  const driver = vehicleSeatVision(vehicle, 'driver'), gunner = vehicleSeatVision(vehicle, 'gunner'), spotter = vehicleSeatVision(vehicle, 'spotter');
  assert.equal(driver.angle, .7); assert.equal(gunner.angle, 2); assert.equal(spotter.angle, 4);
  assert.ok(driver.cone < Math.PI && gunner.cone < driver.cone);
  assert.ok(spotter.peripheralRadius > 0 && spotter.radius > gunner.radius);
  assert.equal(vehicleSeatVision(vehicle, 'passenger1').blind, true);
  vehicle.operation.difficulty = 'basic'; assert.equal(vehicleSeatVision(vehicle, 'driver').cone, Math.PI * 2);
});

test('AP penetration distinguishes heavy frontal armor, flank shots and medium armor', () => {
  const hit = (id, facing) => {
    const game = arena({ id }), v = game.vehicle;
    const l = v.hullLength / 2, w = v.hullWidth / 2;
    const point = facing === 'front' ? { x: v.x + l, y: v.y, angle: Math.PI } : facing === 'rear' ? { x: v.x - l, y: v.y, angle: 0 } : { x: v.x, y: v.y + w, angle: -Math.PI / 2 };
    return damageVehicle(game.state, v, { kind: 'cannon', direct: true, damage: 88, ammoType: 'AP', caliber: 57, penetration: 143, ...point });
  };
  const heavyFront = hit('red-heavy', 'front'), heavyRear = hit('red-heavy', 'rear'), mediumFront = hit('red-medium', 'front');
  assert.equal(heavyFront.penetrated, false); assert.ok(heavyFront.damage < 2);
  assert.equal(heavyRear.penetrated, true); assert.ok(heavyRear.damage > heavyFront.damage * 30);
  assert.equal(mediumFront.penetrated, true); assert.ok(mediumFront.damage > 70);
  assert.ok(hit('blue-medium', 'side').mobilityDamage > hit('blue-medium', 'front').mobilityDamage * 3);
});

test('APC has repairable components and public snapshots include seats without private control state', () => {
  const game = arena({ id: 'blue-apc' }), v = game.vehicle;
  assert.ok(v.tankDamage); v.tankDamage.components.engine = 0; v.disabled = true;
  assert.equal(repairVehicle(game.state, v.id, 'engine'), true); assert.equal(v.tankDamage.components.engine, 100);
  v.crew.passenger2 = 4; v.route = [{ x: 1, y: 2 }]; v.operation.secretTarget = 99;
  const snapshot = publicVehicleView(v);
  assert.equal(snapshot.profileId, 'blue-apc'); assert.equal(snapshot.crew.passenger2, 4);
  assert.equal(snapshot.route, undefined); assert.equal(snapshot.operation.secretTarget, undefined);
  assert.notEqual(snapshot.operation.inventory, v.operation.inventory);
  snapshot.operation.inventory.AP = 1000; assert.notEqual(v.operation.inventory.AP, 1000);
});

test('profiled engine fires are seeded chances and cookoffs consume every explosive round once', () => {
  const outcomes = new Set(); let burning;
  for (let id = 1; id <= 70; id++) {
    const game = arena({ vehicleId: id }), v = game.vehicle;
    damageVehicle(game.state, v, { kind: 'cannon', direct: true, damage: 180, ammoType: 'AP', caliber: 100,
      penetration: 300, x: v.x - v.hullLength / 2, y: v.y, angle: 0 });
    outcomes.add(v.tankDamage.fire); if (v.tankDamage.fire === 'burning') burning = game;
  }
  assert.ok(outcomes.has('burning') && outcomes.has('none'), 'same contact can ignite or stay damaged according to deterministic chance');
  const events = [];
  for (let i = 0; i < 200; i++) { burning.state.time += .1; events.push(...advanceTankDamage(burning.state, burning.vehicle, .1)); }
  assert.equal(events.filter(event => event.type === 'cookoff-started').length, 1);
  assert.ok(events.filter(event => event.type === 'cookoff-burst').length <= 4);
  assert.equal(burning.vehicle.ammo.cannon, 0);
  syncVehicleAmmo(burning.vehicle); assert.equal(burning.vehicle.ammo.cannon, 0, 'synchronizing cannot recreate cooked rounds');
  assert.equal(burning.vehicle.operation.inventory.AP, 0); assert.equal(burning.vehicle.operation.inventory.HE, 0);
});

test('immediate ammunition detonation clears an in-flight shell reservation before snapshot projection', () => {
  let detonated;
  for (let id = 1; id <= 30 && !detonated; id++) {
    const game = arena({ vehicleId: id, seat: 'gunner' }), v = game.vehicle;
    action(game, 'ammo', { ammoType: 'HE' }); assert.equal(action(game, 'load').ok, true);
    const total = v.ammo.cannon;
    v.tankDamage.components.ammoRack = 1;
    const result = damageVehicle(game.state, v, { kind: 'cannon', direct: true, damage: 130, ammoType: 'AP', caliber: 130,
      penetration: 400, x: v.x - v.hullLength * .05, y: v.y + v.hullWidth / 2, angle: -Math.PI / 2 });
    const event = result.events.find(event => event.type === 'ammo-detonation');
    if (event) detonated = { game, event, total };
  }
  assert.ok(detonated, 'the deterministic sample includes an ammunition detonation');
  const { vehicle: v } = detonated.game;
  assert.equal(detonated.event.roundsSpent, detonated.total);
  assert.equal(v.ammo.cannon, 0); assert.equal(v.operation.inventory.AP, 0); assert.equal(v.operation.inventory.HE, 0);
  assert.equal(v.operation.loadingAmmo, null); assert.equal(v.operation.chamberedAmmo, null);
  assert.equal(v.operation.loadRemaining, 0); assert.equal(v.operation.loadAction, null);
  const snapshot = JSON.parse(JSON.stringify(publicVehicleView(publicVehicleView(v))));
  initializeVehicleOperation(snapshot); syncVehicleAmmo(snapshot);
  assert.equal(snapshot.ammo.cannon, 0); assert.equal(snapshot.cannonReload, 0);
  run(detonated.game, 10, { gunnerActive: true, automaticGunner: true });
  assert.equal(v.ammo.cannon, 0); assert.equal(takeVehicleShot(detonated.game.state, v), null);
});

test('a wreck cancels utility loading without refunding its reserved shell or inventing explosive ammunition', () => {
  for (const type of ['SMOKE', 'FLARE']) for (const mode of ['hull', 'ammo-detonation']) {
    let wreck;
    for (let id = 1; id <= 30 && !wreck; id++) {
      const game = arena({ id: 'blue-recon', vehicleId: id, seat: 'gunner' }), v = game.vehicle;
      assert.equal(action(game, 'ammo', { ammoType: type }).ok, true); assert.equal(action(game, 'load').ok, true);
      const reserve = v.operation.inventory[type], rounds = v.ammo.cannon;
      if (mode === 'hull') v.hp = 1; else v.tankDamage.components.ammoRack = 1;
      damageVehicle(game.state, v, { kind: 'cannon', direct: true, damage: mode === 'hull' ? 20 : 130,
        ammoType: 'AP', caliber: 130, penetration: 400,
        x: v.x - v.hullLength * (mode === 'hull' ? .5 : .05),
        y: v.y + (mode === 'hull' ? 0 : v.hullWidth / 2), angle: mode === 'hull' ? 0 : -Math.PI / 2 });
      if (v.tankDamage.destruction === mode) wreck = { game, reserve, rounds };
    }
    assert.ok(wreck, `${type} / ${mode}`);
    const v = wreck.game.vehicle;
    assert.equal(v.operation.inventory[type], wreck.reserve, 'discarding the interrupted shell never refills the reserve');
    assert.equal(v.operation.loadingAmmo, null); assert.equal(v.operation.loadRemaining, 0); assert.equal(v.operation.loadAction, null);
    const clone = JSON.parse(JSON.stringify(publicVehicleView(v)));
    initializeVehicleOperation(clone); syncVehicleAmmo(clone);
    assert.equal(clone.cannonReload, 0); assert.equal(clone.operation.inventory[type], wreck.reserve);
    assert.equal(clone.ammo.cannon, mode === 'ammo-detonation' ? 0 : wreck.rounds);
  }
});

test('public operation preserves gearbox/ammo timers and future logistics state only through an allowlist', () => {
  const game = arena(); action(game, 'engine'); action(game, 'gear_up');
  game.vehicle.operation.repairParts = 2; game.vehicle.operation.serviceProgress = .5;
  const view = publicVehicleOperation(game.vehicle);
  assert.ok(view.engineStartRemaining > 0 && view.shiftRemaining > 0); assert.equal(view.repairParts, 2);
  assert.equal(view.serviceProgress, .5); assert.equal(view.reloadAfterUnload, undefined);
});
