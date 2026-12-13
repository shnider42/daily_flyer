import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario } from '../public/scenario-combat.mjs';
import { generateScenario, SCENARIO_MAP_TYPES, SCENARIO_PRESETS, isScenarioPointWalkable } from '../public/scenario-generator.mjs';
import { CREW_LIMITS, vehicleExitPoint, requestVehicleAction, crewBoardTarget, updateCrewRegroup } from '../public/vehicle-crew.mjs';
import { pointBlockedByVehicle, segmentVehicleEntry } from '../public/armored-vehicles.mjs';
import { getVehicleProfile, vehicleSeats, VEHICLE_CLASSES, VEHICLE_AMMO_TYPES } from '../public/vehicle-profiles.mjs';

const training = SCENARIO_PRESETS.find(preset => preset.id === 'armor-training').config;
const roster = state => [...state.squad, ...state.allies];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const realCrew = (state, vehicle) => roster(state).filter(actor => actor.alive && actor.active !== false && !actor.downed && actor.hp > 0 &&
  actor.faction === vehicle.faction && actor.vehicleId === vehicle.id && vehicle.crew[actor.vehicleSeat] === actor.id);

function assertDeployment(state, generated, label) {
  const actors = roster(state), mounted = actors.filter(actor => actor.vehicleId != null);
  assert.equal(generated.summary.combatants, actors.length, `${label}: summary counts actual people`);
  assert.equal(generated.summary.combatants - 8 - (state.scenarioConfig.alliedSquads + state.scenarioConfig.enemySquads) * 3,
    mounted.length, `${label}: every extra crew member is a real actor`);
  assert.equal(new Set(actors.map(actor => actor.id)).size, actors.length, `${label}: unique people`);
  for (const actor of [...actors, ...state.civilians]) {
    if (actor.vehicleId != null) {
      const vehicle = state.vehicles.find(item => item.id === actor.vehicleId);
      assert.ok(vehicle, `${label}: occupied vehicle exists`);
      assert.equal(vehicle.crew[actor.vehicleSeat], actor.id, `${label}: one authoritative station`);
      assert.equal(vehicle.faction, actor.faction, `${label}: friendly crew`);
      assert.equal(segmentVehicleEntry(vehicle, actor, actor), 0, `${label}: mounted person is carried by the hull`);
      assert.equal(distance(actor, vehicle), 0, `${label}: mounted pose follows the hull`);
    } else {
      assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false, `${label}: foot actor ${actor.id} outside hulls`);
      assert.ok(isScenarioPointWalkable(state.world, actor, actor.radius), `${label}: foot actor ${actor.id} on free ground`);
    }
  }
}

function assertPickup(state, label) {
  const actor = state.squad.find(person => person.id === state.playerId);
  const vehicle = state.vehicles.find(item => item.faction === actor.faction && item.fleetIndex === 0);
  assert.ok(distance(actor, vehicle) <= CREW_LIMITS.boardRange, `${label}: main pickup is within boarding range`);
  assert.ok(vehicleSeats(vehicle).every(seat => vehicle.crew[seat] == null), `${label}: human pickup is unoccupied`);
  const hatch = vehicleExitPoint(state, vehicle, actor);
  assert.ok(hatch, `${label}: usable hatch`);
  assert.equal(pointBlockedByVehicle(state, hatch.x, hatch.y, actor.radius), false, `${label}: hatch is outside hulls`);
  const entered = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver' });
  assert.equal(entered.ok, true, `${label}: actual board action: ${entered.reason}`);
  assert.equal(vehicle.crew.driver, actor.id);
  const exited = requestVehicleAction(state, actor.id, { action: 'exit', vehicleId: vehicle.id });
  assert.equal(exited.ok, true, `${label}: actual exit action: ${exited.reason}`);
  assert.equal(actor.vehicleId, null);
  assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
}

test('the unmodified Armor field trial preset starts with an accessible tank on either team', () => {
  for (const team of ['blue', 'red']) {
    const config = { ...training, team }, state = createScenarioGame({ config });
    assertDeployment(state, generateScenario(config), `preset/${team}`);
    assertPickup(state, `preset/${team}`);
  }
});

for (const template of ['preset', 'normal']) for (const { id: mapType } of SCENARIO_MAP_TYPES) {
  test(`${template} deployment works for all five chassis and both factions on ${mapType}`, () => {
    for (const vehicleClass of VEHICLE_CLASSES) for (const team of ['blue', 'red']) {
      const config = { ...(template === 'preset' ? training : { vehicles: true, vehicleCount: 2 }),
        mapType, vehicleClass, team, playMode: 'solo', seed: 20261213, mapSeed: 20261213 };
      const label = `${template}/${mapType}/${vehicleClass}/${team}`, state = createScenarioGame({ config });
      assertDeployment(state, generateScenario(config), label);
      assertPickup(state, label);
    }
  });
}

test('crew counts match generated summaries in solo, cooperative, versus and spectator deployment', () => {
  for (const playMode of ['solo', 'coop', 'versus', 'spectate']) for (const team of ['blue', 'red']) for (const vehicleCount of [1, 2]) {
    const config = { ...training, playMode, team, vehicleCount, vehicleClass: 'apc' }, state = createScenarioGame({ config });
    assertDeployment(state, generateScenario(config), `${playMode}/${team}/${vehicleCount}`);
    for (const vehicle of state.vehicles) {
      const reserved = playMode !== 'spectate' && vehicle.fleetIndex === 0 && (playMode === 'versus' || vehicle.faction === team);
      assert.equal(realCrew(state, vehicle).length, reserved ? 0 : 2, 'reserved pickup or two real AI crew');
    }
  }
});

function companionScenario(team) {
  const state = createScenarioGame({ config: { seed: 4401, mapSeed: 4401, mapType: 'rural', mapSize: 2600,
    vehicles: true, vehicleCount: 1, vehicleClass: 'medium', vehicleDifficulty: 'medium', team, playMode: 'solo',
    alliedSquads: 0, enemySquads: 0, civilians: false, artillery: false, dynamicEvents: false, reinforcements: false } });
  const actor = state.squad.find(person => person.id === state.playerId), vehicle = state.vehicles.find(item => item.faction === team);
  const companion = state.squad.find(person => person !== actor && person.faction === team);
  const hostile = state.squad.find(person => person.faction !== team);
  for (const person of state.squad) if (person !== actor && person !== companion && person.faction === team)
    Object.assign(person, { alive: false, active: false });
  // Keep the approach distant while choosing physical ground; generated cover
  // may now occupy the old hardcoded point beside the assembly route.
  const approach = [0, -40, 40, -80, 80].map(offset => ({ x: vehicle.x + offset, y: vehicle.y + 300 }))
    .find(point => isScenarioPointWalkable(state.world, point, companion.radius) &&
      !pointBlockedByVehicle(state, point.x, point.y, companion.radius));
  assert.ok(approach, 'companion starts on reachable ground outside every hull');
  Object.assign(companion, approach);
  // Both are outside instant boarding range. The closer, standing opponent must
  // never become a requested companion. It is inactive so this is a recruitment
  // regression rather than an incidental firefight; the other opponents remain.
  Object.assign(hostile, { x: vehicle.x, y: vehicle.y + 170, active: false });
  return { state, actor, vehicle, companion, hostile };
}

for (const team of ['blue', 'red']) {
  test(`${team} companion recruitment selects a friendly who walks to and boards the real hatch`, () => {
    const { state, actor, vehicle, companion, hostile } = companionScenario(team);
    const start = { x: companion.x, y: companion.y };
    const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver', withCompanion: true });
    assert.equal(result.ok, true); assert.equal(result.companionId, null);
    assert.equal(result.pendingCompanionId, companion.id);
    assert.equal(companion.vehicleId ?? null, null, 'request does not remotely teleport a passenger');
    assert.equal(crewBoardTarget(state, hostile), null); assert.ok(crewBoardTarget(state, companion));
    // Deployment gives infantry a brief, deterministic readiness delay. Observe
    // a real approach after that delay, while still well outside the hatch.
    for (let frame = 0; frame < 10; frame++) stepScenario(state, {}, .05);
    assert.equal(companion.vehicleId ?? null, null, 'distant companion remains on foot');
    assert.ok(distance(start, companion) > 0, 'scenario infantry AI follows the boarding approach');
    for (let frame = 0; frame < 190 && companion.vehicleId == null; frame++) stepScenario(state, {}, .05);
    assert.equal(companion.vehicleId, vehicle.id); assert.equal(companion.vehicleSeat, 'gunner');
    assert.equal(vehicle.crew.gunner, companion.id); assert.equal(distance(companion, vehicle), 0);
    assert.equal(hostile.vehicleId ?? null, null); assert.equal(crewBoardTarget(state, companion), null);
  });

  test(`${team} pending requests are cancelled when the selected companion changes faction`, () => {
    const { state, actor, vehicle, companion } = companionScenario(team);
    const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver', withCompanion: true });
    assert.equal(result.pendingCompanionId, companion.id);
    const target = crewBoardTarget(state, companion); assert.ok(target);
    companion.faction = team === 'blue' ? 'red' : 'blue';
    assert.equal(crewBoardTarget(state, companion), null, 'invalid pending request is removed');
    Object.assign(companion, target); updateCrewRegroup(state);
    assert.equal(vehicle.crew.gunner, null, 'arrival cannot revive the invalid request');
    assert.equal(companion.vehicleId ?? null, null);
  });

  test(`${team} crew-up leaves a seat empty when only hostile candidates remain`, () => {
    const { state, actor, vehicle, companion } = companionScenario(team);
    companion.alive = false;
    const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver', withCompanion: true });
    assert.equal(result.ok, true); assert.equal(result.companionId, null); assert.equal(result.pendingCompanionId, null);
    assert.equal(vehicle.crew.gunner, null);
  });
}

const simulations = [
  { difficulty: 'basic', vehicleClass: 'recon', mapType: 'urban', seed: 4101 },
  { difficulty: 'basic', vehicleClass: 'apc', mapType: 'rural', seed: 4102 },
  { difficulty: 'medium', vehicleClass: 'light', mapType: 'industrial', seed: 4103 },
  { difficulty: 'medium', vehicleClass: 'medium', mapType: 'river', seed: 4104 },
  { difficulty: 'hardcore', vehicleClass: 'heavy', mapType: 'river', seed: 4105 },
  { difficulty: 'hardcore', vehicleClass: 'recon', mapType: 'rural', seed: 4106 },
];

for (const setting of simulations) test(`60 seconds of real ${setting.difficulty} ${setting.vehicleClass} crews on ${setting.mapType}`, t => {
  const state = createScenarioGame({ config: { vehicles: true, vehicleCount: 2, vehicleClass: setting.vehicleClass,
    vehicleDifficulty: setting.difficulty, mapType: setting.mapType, mapSize: 2600, playMode: 'spectate', seed: setting.seed,
    mapSeed: setting.seed, alliedSquads: 1, enemySquads: 1, artillery: false, dynamicEvents: false,
    timeLimit: 600, scoreLimit: 300, tickets: 4, reinforcements: false, civilians: true, civilianCount: 4 } });
  assert.equal(roster(state).length, 22); assert.equal(state.vehicles.reduce((sum, v) => sum + realCrew(state, v).length, 0), 8);
  let shots = 0, travel = 0, emptyFrames = 0;
  for (let frame = 0; frame < 1200; frame++) {
    if (frame === 600) {
      // An explicit mid-battle crew casualty tests the full scenario authority
      // handoff. The live hull may coast, but nobody remains to power or fire it.
      for (const actor of realCrew(state, state.vehicles[0])) Object.assign(actor, { hp: 0, alive: false, active: false });
    }
    const before = state.vehicles.map(vehicle => ({ x: vehicle.x, y: vehicle.y, speed: vehicle.speed, shotAt: vehicle.shotAt,
      empty: realCrew(state, vehicle).length === 0 }));
    stepScenario(state, {}, .05);
    for (const [index, vehicle] of state.vehicles.entries()) {
      const previous = before[index], profile = getVehicleProfile(vehicle), operation = vehicle.operation;
      for (const key of ['x', 'y', 'angle', 'turretAngle', 'speed', 'hp', 'mobility'])
        assert.ok(Number.isFinite(vehicle[key]), `${vehicle.name} finite ${key} at ${state.time}`);
      for (const key of ['fuel', 'gear', 'targetGear', 'shiftRemaining', 'engineStartRemaining', 'loadRemaining'])
        assert.ok(Number.isFinite(operation[key]), `${vehicle.name} finite operation ${key}`);
      assert.ok(vehicle.x >= 0 && vehicle.x <= state.world.width && vehicle.y >= 0 && vehicle.y <= state.world.height);
      assert.ok(operation.gear >= -1 && operation.gear <= profile.gears);
      assert.ok(operation.fuel >= 0 && operation.fuel <= operation.maxFuel);
      for (const type of VEHICLE_AMMO_TYPES) {
        const carried = operation.inventory[type] + Number(operation.chamberedAmmo === type) + Number(operation.loadingAmmo === type);
        assert.ok(Number.isInteger(carried) && carried >= 0 && carried <= profile.ammo[type], `${vehicle.name} bounded ${type}`);
      }
      for (const actor of realCrew(state, vehicle)) assert.equal(distance(actor, vehicle), 0, 'actual crew rides the physical hull');
      const moved = distance(previous, vehicle); travel += moved;
      assert.ok(moved <= Math.max(Math.abs(previous.speed), Math.abs(vehicle.speed)) * .05 + 1e-6, 'hull cannot teleport');
      if (vehicle.shotAt !== previous.shotAt) shots++;
      if (previous.empty && realCrew(state, vehicle).length === 0) {
        emptyFrames++;
        assert.ok(Math.abs(vehicle.speed) <= Math.abs(previous.speed) + 1e-8, 'empty hull cannot accelerate');
        assert.equal(vehicle.shotAt, previous.shotAt, 'empty hull cannot fire');
        if (Math.abs(previous.speed) < 1e-8) assert.ok(moved < 1e-8, 'stopped empty hull cannot start moving');
      }
    }
  }
  assert.ok(Math.abs(state.time - 60) < 1e-7, 'battle remains live for the entire bounded simulation');
  assert.ok(travel > 10, 'actual AI drivers start engines, engage gears and move');
  assert.ok(emptyFrames >= 600, 'crew loss was exercised for at least 30 seconds');
  t.diagnostic(JSON.stringify({ difficulty: setting.difficulty, vehicleClass: setting.vehicleClass, mapType: setting.mapType,
    simulatedSeconds: 60, ticks: 1200, initialCombatants: 22, initialCrew: 8, hulls: 4, shots,
    travelUnits: Math.round(travel), emptyHullTicks: emptyFrames, status: state.status }));
});
