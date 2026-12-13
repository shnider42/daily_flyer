import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVehicleProfile, getVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation, requestVehicleOperation, advanceVehicleOperation, syncVehicleAmmo } from '../public/vehicle-operation.mjs';
import { initializeTankDamage, syncTankFailures, tankRepairPlan } from '../public/tank-damage.mjs';
import { initializeVehicleLogistics, requestVehicleService, updateVehicleLogistics, publicVehicleLogistics, tryFieldVehicleRepair } from '../public/vehicle-logistics.mjs';
import { generateScenario } from '../public/scenario-generator.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';

function fixture() {
  const vehicle = { id: 5, faction: 'blue', x: 160, y: 200, angle: 0, hp: 1, crew: { driver: 1, gunner: null }, speed: 0, moving: false, engineRunning: false };
  applyVehicleProfile(vehicle, 'blue-medium');
  initializeTankDamage(vehicle);
  initializeVehicleOperation(vehicle, { difficulty: 'hardcore' });
  const actor = { id: 1, faction: 'blue', x: 160, y: 200, hp: 100, alive: true, vehicleId: 5, vehicleSeat: 'driver' };
  const red = { id: 2, faction: 'red', x: 160, y: 200, hp: 100, alive: true };
  const state = { time: 0, world: { width: 2000, height: 1600, buildings: [], walls: [], roads: [] },
    spawns: { blue: [{ x: 160, y: 200 }], red: [{ x: 1840, y: 200 }] }, vehicles: [vehicle], squad: [actor, red], allies: [], enemies: [] };
  initializeVehicleLogistics(state);
  return { state, vehicle, actor, red, depot: state.vehicleLogistics.depots[0] };
}
function advance(state, seconds = 6.1) {
  for (let elapsed = 0; elapsed < seconds; elapsed += .1) { state.time += .1; updateVehicleLogistics(state, .1); }
}

test('depots are finite, team-private copies and initialize without replenishing spent supplies', () => {
  const { state, vehicle, depot } = fixture();
  assert.equal(state.vehicleLogistics.depots.length, 2);
  depot.supplies.ammo = 7; vehicle.operation.repairParts = 0;
  initializeVehicleLogistics(state);
  assert.equal(depot.supplies.ammo, 7); assert.equal(vehicle.operation.repairParts, 0);
  const own = publicVehicleLogistics(state, 'blue');
  assert.equal(own.depots.length, 1); assert.equal(own.depots[0].faction, 'blue');
  own.depots[0].supplies.ammo = 900;
  assert.equal(depot.supplies.ammo, 7);
  assert.deepEqual(publicVehicleLogistics(state, 'spectator'), { depots: [] });
});

test('each generated map type places depots beside clear deployment lanes', () => {
  for (const mapType of ['urban', 'rural', 'industrial', 'river']) {
    const generated = generateScenario({ mapType, seed: 52, mapSeed: 52, mapSize: 1800 });
    const state = { world: generated.world, spawns: generated.spawns, vehicles: [] };
    initializeVehicleLogistics(state);
    assert.equal(state.vehicleLogistics.depots.length, 2, mapType);
    for (const depot of state.vehicleLogistics.depots) {
      const spawn = state.spawns[depot.faction][0];
      assert.ok(Math.hypot(depot.x - spawn.x, depot.y - spawn.y) < 700, `${mapType}: near the team deployment`);
      assert.equal(getMovementSolids(state.world).some(w => depot.x + 72 > w.x && depot.x - 72 < w.x + w.w && depot.y + 72 > w.y && depot.y - 72 < w.y + w.h), false, `${mapType}: full service footprint is clear`);
    }
  }
});

test('service enforces actor faction, proximity, depot, engine and hull state', () => {
  const { state, vehicle, actor, red } = fixture();
  assert.equal(requestVehicleService(state, vehicle, red).ok, false);
  assert.equal(requestVehicleService(state, vehicle, { ...actor }).ok, false);
  vehicle.engineRunning = true;
  assert.match(requestVehicleService(state, vehicle, actor).reason, /engine off/);
  vehicle.engineRunning = false; vehicle.speed = 10;
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
  vehicle.speed = 0; vehicle.tankDamage.fire = 'burning';
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
  vehicle.tankDamage.fire = 'none'; vehicle.x = 900;
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
  vehicle.x = 160; vehicle.wreck = true;
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
});

test('service spends supplies, restores a zero engine legally, caps ammunition and respects the chamber', () => {
  const { state, vehicle, actor, depot } = fixture(), p = getVehicleProfile(vehicle);
  vehicle.operation.inventory.AP = 0; vehicle.operation.chamberedAmmo = 'AP';
  vehicle.operation.inventory.HE = 0; vehicle.operation.fuel = 10;
  vehicle.tankDamage.components.engine = 0; syncTankFailures(vehicle);
  const before = structuredClone(depot.supplies);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
  advance(state);
  assert.equal(vehicle.tankDamage.components.engine, 100); assert.equal(vehicle.disabled, false);
  assert.equal(vehicle.engineRunning, false); assert.equal(vehicle.operation.chamberedAmmo, 'AP');
  assert.equal(vehicle.operation.inventory.AP + 1, p.ammo.AP);
  assert.equal(vehicle.operation.inventory.HE, p.ammo.HE);
  assert.ok(vehicle.operation.fuel > 10 && vehicle.operation.fuel <= vehicle.operation.maxFuel);
  assert.ok(depot.supplies.ammo < before.ammo); assert.ok(depot.supplies.parts < before.parts); assert.ok(depot.supplies.fuel < before.fuel);
  assert.equal(vehicle.operation.serviceProgress, 1);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
  advance(state);
  assert.equal(vehicle.operation.inventory.AP + 1, p.ammo.AP);
});

test('loading or unloading across service never duplicates a round', () => {
  const { state, vehicle, actor } = fixture(), p = getVehicleProfile(vehicle);
  actor.vehicleSeat = 'gunner'; vehicle.crew.driver = null; vehicle.crew.gunner = actor.id;
  assert.equal(requestVehicleOperation(state, vehicle, actor, 'load').ok, true);
  assert.equal(vehicle.operation.loadingAmmo, 'AP');
  vehicle.operation.inventory.HE = 0;
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
  advance(state);
  assert.equal(vehicle.operation.inventory.AP, p.ammo.AP - 1);
  for (let i = 0; i < 60; i++) advanceVehicleOperation(state, vehicle, .1);
  assert.equal(vehicle.operation.chamberedAmmo, 'AP');
  assert.equal(requestVehicleOperation(state, vehicle, actor, 'unload').ok, true);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
  advance(state);
  for (let i = 0; i < 20; i++) advanceVehicleOperation(state, vehicle, .1);
  assert.equal(vehicle.operation.chamberedAmmo, null); assert.equal(vehicle.operation.inventory.AP, p.ammo.AP);
});

test('movement, firing, engine restart, damage and lost requester each interrupt service without spending supplies', () => {
  const changes = [
    v => { v.x += 5; }, v => { v.shotAt = 1; }, v => { v.engineRunning = true; },
    v => { v.hp -= 1; }, v => { v.tankDamage.components.engine -= 1; },
    v => { v.tankDamage.lastImpact = { id: 'impact-during-service' }; },
    v => { v.ammo.mg -= 1; },
    (v, a) => { a.alive = false; },
  ];
  for (const change of changes) {
    const { state, vehicle, actor, depot } = fixture();
    vehicle.operation.inventory.AP = 0; const supplies = structuredClone(depot.supplies);
    assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
    advance(state, 2); change(vehicle, actor); advance(state);
    assert.equal(vehicle.operation.serviceProgress, 0);
    assert.equal(vehicle.operation.inventory.AP, 0);
    assert.deepEqual(depot.supplies, supplies);
  }
});

test('a shot cannot hide behind an unchanged timestamp and service reports finished repairs accurately', () => {
  const { state, vehicle, actor, depot } = fixture();
  vehicle.shotAt = 0; vehicle.operation.fuel = 50;
  const before = structuredClone(depot.supplies);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true);
  vehicle.operation.inventory.AP--; vehicle.shotAt = 0;
  advance(state);
  assert.equal(vehicle.operation.serviceProgress, 0); assert.deepEqual(depot.supplies, before);
  assert.match(vehicle.operation.serviceStatus, /firing/);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true); advance(state);
  assert.equal(vehicle.operation.serviceStatus, 'Service complete');
});

test('insufficient stock produces only affordable shells; repeated requests cannot create stock', () => {
  const { state, vehicle, actor, depot } = fixture();
  for (const key of Object.keys(vehicle.operation.inventory)) vehicle.operation.inventory[key] = 0;
  syncVehicleAmmo(vehicle);
  depot.supplies = { ammo: 3, parts: 0, fuel: 0 };
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true); advance(state);
  assert.equal(vehicle.operation.inventory.AP, 1); assert.equal(vehicle.operation.inventory.HE, 0);
  assert.equal(depot.supplies.ammo, 1);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true); advance(state);
  assert.equal(vehicle.operation.inventory.AP, 1); assert.equal(depot.supplies.ammo, 1);
});

test('field repair uses finite carried parts and never repairs a wreck', () => {
  const { state, vehicle } = fixture();
  for (let i = 0; i < 3; i++) {
    vehicle.tankDamage.components.engine = 0; syncTankFailures(vehicle);
    assert.equal(tryFieldVehicleRepair(state, vehicle, tankRepairPlan(vehicle).component), true);
  }
  assert.equal(vehicle.operation.repairParts, 0);
  vehicle.tankDamage.components.engine = 0;
  assert.equal(tryFieldVehicleRepair(state, vehicle, 'engine'), false);
  vehicle.operation.repairParts = 3; vehicle.wreck = true; vehicle.hp = 0;
  assert.equal(tryFieldVehicleRepair(state, vehicle, 'engine'), false);
  assert.equal(vehicle.operation.repairParts, 3);
});

test('onboard extinguisher restocking costs a real part and cannot overlap suppression', () => {
  const { state, vehicle, actor, depot } = fixture();
  vehicle.operation.extinguisherCharges = 0; vehicle.operation.extinguishRemaining = 1;
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
  vehicle.operation.extinguishRemaining = 0; depot.supplies = { ammo: 0, parts: 1, fuel: 0 };
  assert.equal(requestVehicleService(state, vehicle, actor).ok, true); advance(state);
  assert.equal(vehicle.operation.extinguisherCharges, 1); assert.equal(depot.supplies.parts, 0);
  assert.equal(requestVehicleService(state, vehicle, actor).ok, false);
});
