import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVehicleProfile, vehicleSeats } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation } from '../public/vehicle-operation.mjs';
import { initializeTankDamage } from '../public/tank-damage.mjs';
import { updateScenarioVehicles } from '../public/scenario-vehicle-control.mjs';
import { updateScenarioPerception } from '../public/scenario-awareness.mjs';
import { initializeVehicleLogistics, updateVehicleLogistics } from '../public/vehicle-logistics.mjs';
import { vehiclePoseClear } from '../public/armored-vehicles.mjs';

function arena({ difficulty = 'basic', stations = ['driver'], humans = [1], profileId = 'blue-medium' } = {}) {
  const v = { id: 100, profileId, faction: 'blue', team: 'ally', x: 500, y: 500, angle: 0, turretAngle: 0,
    crewEnabled: true, crew: {}, collidable: true, active: true, disabled: false, wreck: false };
  applyVehicleProfile(v); initializeTankDamage(v); initializeVehicleOperation(v, { difficulty });
  v.crew = Object.fromEntries(vehicleSeats(v).map(seat => [seat, null]));
  const crew = stations.map((seat, i) => ({ id: i + 1, faction: 'blue', team: 'squad', alive: true, active: true, downed: false,
    hp: 100, maxHp: 100, radius: 13, role: 'rifleman', x: v.x, y: v.y, angle: 0, human: humans.includes(i + 1),
    vehicleId: v.id, vehicleSeat: seat, vehicleReadyAt: 0, name: `Crew ${i + 1}` }));
  for (const a of crew) v.crew[a.vehicleSeat] = a.id;
  const s = { time: 0, seed: 42, scenario: true, scenarioConfig: { friendlyFire: false }, status: 'playing', coop: true,
    playerId: humans[0], humanIds: humans, reservedHumanIds: [], squad: crew, allies: [], enemies: [], civilians: [], survivors: [],
    smokes: [], soundEvents: [], vehicles: [v], spawns: { blue: [{ x: 500, y: 500 }], red: [{ x: 1900, y: 500 }] },
    world: { width: 2400, height: 1800, walls: [], buildings: [], roads: [{ x: 0, y: 410, w: 2400, h: 180 }, { x: 1110, y: 0, w: 180, h: 1800 }], geometryRevision: 0 } };
  const shots = [], sounds = [], hooks = { goal: () => ({ x: 1700, y: 500 }), fire: (vehicle, target, shot) => shots.push(shot),
    sound: (type, vehicle, details) => sounds.push({ type, vehicleId: vehicle.id, ...details }) };
  return { s, v, crew, shots, sounds, hooks };
}
function run(g, seconds, inputs = {}, after = () => {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30); frame++) {
    g.s.time += 1 / 30; updateScenarioPerception(g.s); updateScenarioVehicles(g.s, inputs, 1 / 30, g.hooks); after();
  }
}
function enemy(g, x = 950, y = 500) {
  const a = { id: 90, alive: true, active: true, hp: 100, maxHp: 100, faction: 'red', team: 'squad', role: 'rifleman',
    x, y, angle: Math.PI, radius: 13, human: false }; g.s.squad.push(a); return a;
}

test('a parked empty vehicle cannot drive, acquire targets or fire on its own', () => {
  const g = arena({ stations: [], humans: [] }); enemy(g);
  run(g, 15);
  assert.equal(g.v.x, 500); assert.equal(g.v.y, 500); assert.equal(g.v.speed, 0);
  assert.equal(g.v.engineRunning, false); assert.equal(g.shots.length, 0);
  assert.equal(g.v.operation.chamberedAmmo, null);
});

test('Basic solo driver can drive and gun; Medium requires the occupied gunner station', () => {
  const g = arena();
  run(g, .2, { 1: { aimX: 1000, aimY: 500 } });
  run(g, 7, { 1: { vehicleThrottle: 1, vehicleSteer: 0, aimX: 1800, aimY: 500, fire: true } });
  assert.ok(g.v.x > 600); assert.ok(g.shots.length > 0);
  assert.equal(g.shots[0].actorId, 1); assert.equal(g.shots[0].ammoType, 'AP');
  assert.ok(g.shots.every(shot => Number.isFinite(shot.x) && Number.isFinite(shot.angle)));
  const medium = arena({ difficulty: 'medium' });
  run(medium, 8, { 1: { vehicleThrottle: 1, aimX: 1800, aimY: 500, fire: true } });
  assert.ok(medium.v.x > 500); assert.equal(medium.shots.length, 0);
});

test('Basic stationary steering pivots the hull without world-relative movement', () => {
  const g = arena();
  run(g, 1.5, { 1: { moveX: 1, moveY: 0 } });
  assert.ok(g.v.angle > .4); assert.equal(g.v.x, 500); assert.equal(g.v.y, 500);
});

test('human crew input is isolated by station and a reserved gunner never becomes combined fire', () => {
  const g = arena({ stations: ['driver', 'gunner'], humans: [1, 2] });
  run(g, .2, { 1: { aimX: 950, aimY: 500 }, 2: { aimX: 950, aimY: 500 } });
  run(g, 7, { 1: { fire: true, aimX: 950, aimY: 500 }, 2: { fire: false, aimX: 950, aimY: 500, vehicleThrottle: 1 } });
  assert.equal(g.shots.length, 0, 'driver cannot fire a separately occupied human gun');
  assert.equal(g.v.x, 500, 'gunner cannot drive a separately occupied human driver');
  g.s.humanIds = [1]; g.crew[1].human = false; g.s.reservedHumanIds = [2];
  run(g, 2, { 1: { fire: true, aimX: 950, aimY: 500 } });
  assert.equal(g.shots.length, 0, 'reserved station cannot be commandeered by Basic controls');
});

test('held fire across boarding/authority change needs a release, while loading state survives handoff', () => {
  const g = arena({ stations: ['gunner'] }), trigger = { aimX: 950, aimY: 500, fire: true };
  run(g, 7, { 1: trigger }); assert.equal(g.shots.length, 0);
  run(g, .1, { 1: { ...trigger, fire: false } }); run(g, .2, { 1: trigger });
  assert.equal(g.shots.length, 1);
  const spent = g.v.ammo.cannon;
  g.crew[0].vehicleReadyAt = g.s.time + .5; g.v.operation.fireAuthority = null;
  run(g, 7, { 1: trigger }); assert.equal(g.shots.length, 1); assert.equal(g.v.ammo.cannon, spent);
  run(g, .1, { 1: { ...trigger, fire: false } }); run(g, .2, { 1: trigger }); assert.equal(g.shots.length, 2);
});

test('human driver cannot move in Hardcore without starting engine and choosing a gear', () => {
  const g = arena({ difficulty: 'hardcore' });
  run(g, 4, { 1: { vehicleThrottle: 1, vehicleSteer: 1 } });
  assert.equal(g.v.x, 500); assert.equal(g.v.angle, 0); assert.equal(g.v.engineRunning, false);
  g.v.engineRunning = true; g.v.operation.gear = 1;
  run(g, 1, { 1: { vehicleThrottle: 1, vehicleSteer: 0 } }); assert.ok(g.v.x > 500);
});

test('physical substeps stop at a thin wall; ram may clear real geometry and retry without teleporting', () => {
  const g = arena(); g.s.world.walls = [{ x: 554, y: 300, w: 5, h: 400 }];
  g.v.engineRunning = true; g.v.operation.gear = 5; g.v.speed = 100;
  run(g, .2, { 1: { vehicleThrottle: 1 } });
  assert.ok(g.v.x + g.v.hullLength / 2 + 3 <= 555);
  let calls = 0; g.hooks.ram = () => { calls++; g.s.world.walls = []; return true; };
  g.v.speed = 100; run(g, .2, { 1: { vehicleThrottle: 1 } });
  assert.equal(calls, 1); assert.ok(g.v.x > 510 && g.v.x < 550);
});

test('barrel overlap cannot spend a round through a wall', () => {
  const g = arena({ stations: ['gunner'] }); g.s.world.walls = [{ x: 550, y: 350, w: 5, h: 300 }];
  run(g, 7, { 1: { aimX: 950, aimY: 500 } }); const rounds = g.v.ammo.cannon;
  run(g, 1, { 1: { aimX: 950, aimY: 500, fire: true } });
  assert.equal(g.shots.length, 0); assert.equal(g.v.ammo.cannon, rounds);
});

test('real AI crew uses roads and finite loaded shells, while an absent AI gunner cannot shoot', () => {
  const g = arena({ stations: ['driver', 'gunner'], humans: [] }); enemy(g, 1000, 500);
  g.hooks.goal = () => ({ x: 700, y: 500 }); run(g, 18);
  assert.ok(g.v.x > 530); assert.ok(g.shots.length > 0);
  assert.ok(g.shots.some(shot => shot.ammoType === 'HE'), 'subsequent loads select HE after identifying infantry; an already-loading AP shell keeps its type');
  const empty = arena({ stations: ['driver'], humans: [] }); enemy(empty, 1000, 500);
  run(empty, 12); assert.equal(empty.shots.length, 0);
});

test('AI respects friendly lanes and visible civilian blast clearance', () => {
  for (const civilian of [false, true]) {
    const g = arena({ stations: ['driver', 'gunner'], humans: [] }); enemy(g, 950, 500); g.v.holdPosition = true;
    const bystander = { id: 91, alive: true, active: true, hp: 100, faction: civilian ? null : 'blue', team: civilian ? 'civilian' : 'allied',
      x: 950, y: 525, angle: 0, radius: 13, role: 'rifleman' };
    (civilian ? g.s.civilians : g.s.allies).push(bystander);
    run(g, 12); assert.equal(g.shots.length, 0);
  }
});

test('spotter look does not slew the turret and jammed traverse turns with the hull', () => {
  const g = arena({ stations: ['driver', 'gunner', 'spotter'], humans: [1, 2, 3] });
  run(g, 1, { 2: { aimX: 950, aimY: 500 }, 3: { aimX: 500, aimY: 100 } });
  assert.ok(Math.abs(g.v.operation.spotterAngle + Math.PI / 2) < .01);
  assert.equal(g.v.turretAngle, 0);
  g.v.tankDamage.components.turret = 0; const relative = g.v.turretAngle - g.v.angle;
  run(g, 1, { 1: { vehicleSteer: 1 }, 2: { aimX: 200, aimY: 500 } });
  assert.ok(g.v.angle > 0); assert.ok(Math.abs(g.v.turretAngle - g.v.angle - relative) < 1e-8);
});

test('AI returns to finite depot service, pauses fire, and resumes after resupply', () => {
  const g = arena({ stations: ['driver', 'gunner'], humans: [] });
  initializeVehicleLogistics(g.s); g.v.operation.fuel = 5;
  const depot = g.s.vehicleLogistics.depots.find(d => d.faction === 'blue'), fuelBefore = depot.supplies.fuel;
  run(g, 1, {}, () => updateVehicleLogistics(g.s, 1 / 30));
  assert.ok(g.v.operation.serviceDepotId); assert.equal(g.v.engineRunning, false); assert.equal(g.shots.length, 0);
  run(g, 9, {}, () => updateVehicleLogistics(g.s, 1 / 30));
  assert.equal(g.v.operation.serviceDepotId, null); assert.ok(g.v.operation.fuel > 60);
  assert.ok(depot.supplies.fuel < fuelBefore); assert.ok(g.v.x > 500);
});

test('AI can engage gear from neutral and turn a perpendicular hull onto its road route', () => {
  const g = arena({ stations: ['driver'], humans: [], difficulty: 'hardcore' });
  g.v.angle = Math.PI / 2; g.hooks.goal = () => ({ x: 1100, y: 500 });
  run(g, 15);
  assert.ok(g.v.x > 530, 'the AI starts the engine, engages first gear, turns and advances');
  assert.ok(Math.abs(g.v.angle) < .3);
});

test('AI passes the former stopping band, turns at an intersection, and stays stopped at its destination', () => {
  const g = arena({ stations: ['driver', 'gunner'], humans: [] });
  g.v.x = 1100;
  const goal = { x: 1200, y: 800 };
  g.hooks.goal = () => goal;
  let maximumTurn = 0, crossedIntersection = false;
  run(g, 35, {}, () => {
    maximumTurn = Math.max(maximumTurn, Math.abs(g.v.angle));
    crossedIntersection ||= g.v.y > 550;
    assert.ok(vehiclePoseClear(g.s, g.v, g.v), 'turning hull stays on legal ground');
  });
  assert.ok(crossedIntersection, 'driver consumes the intersection waypoint and follows the next road');
  assert.ok(maximumTurn > 1, 'driver makes the perpendicular road turn');
  assert.ok(Math.hypot(g.v.x - goal.x, g.v.y - goal.y) < 15, 'driver reaches the final arrival radius');
  assert.equal(g.v.speed, 0, 'final route completion applies the brake');
  const stopped = { x: g.v.x, y: g.v.y, angle: g.v.angle };
  run(g, 3);
  assert.deepEqual({ x: g.v.x, y: g.v.y, angle: g.v.angle }, stopped, 'completed route does not restart or drift');
});

test('engine sounds use bounded periodic events and discrete operation IDs', () => {
  const g = arena(); run(g, 4, { 1: { vehicleThrottle: 1 } });
  const discrete = g.sounds.filter(e => e.type === 'tank_damage');
  assert.ok(discrete.some(e => e.tankEventType === 'engine-starting'));
  assert.ok(discrete.some(e => e.tankEventType === 'engine-started'));
  assert.equal(new Set(discrete.map(e => e.tankEventId)).size, discrete.length);
  assert.ok(g.sounds.filter(e => e.type === 'vehicle_engine').length <= 4);
});
