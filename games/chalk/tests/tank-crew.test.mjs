import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, rebuildNavigationGrid, requestVehicleAction, selectSquadMember } from '../public/sim.mjs';
import { initializeArmoredVehicles, updateArmoredVehicles, damageVehicle, publicVehicleView, vehiclePoseClear, TANK_CREW } from '../public/armored-vehicles.mjs';
import { vehicleForActor, getVehicleCrewStatus } from '../public/vehicle-crew.mjs';

function arena({ companion = false, shells = 3, mg = 12 } = {}) {
  const state = createGame({ mission: 0, seed: 81, difficulty: 'standard' });
  state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
  state.maxEnemies = 0; state.spawnTimer = 1e9; state.convoyVehicleIds = [];
  Object.assign(state.world, { walls: [], buildings: [], streetSolids: [], structuralSolids: [], navigationSolids: [], props: [] });
  state.world.geometryRevision++; rebuildNavigationGrid(state); state.story.opportunities = [];
  state.stages = [{ id: 'tank-perimeter', kind: 'rally', title: 'Test perimeter', description: '', x: 2100, y: 500, radius: 30, duration: 1e8 }];
  state.stageIndex = 0; state.stageCount = 1;
  const [actor, buddy] = state.squad;
  Object.assign(actor, { x: 480, y: 565, hp: 120, maxHp: 120, angle: 0, cooldown: 0 });
  for (const other of state.squad.slice(1)) other.alive = false;
  Object.assign(buddy, { alive: companion, x: 480, y: 435, hp: 120, maxHp: 120, angle: 0 });
  const vehicle = { id: ++state.nextId, kind: 'tank', armorKey: 'test-tank', name: 'Test tank', team: 'ally',
    x: 500, y: 500, angle: 0, hp: 420, mobility: 100, crewEnabled: true, directionalArmor: true, ammo: { cannon: shells, mg } };
  state.vehicles = [vehicle]; delete state.armorControl; initializeArmoredVehicles(state);
  return { state, actor, buddy, vehicle };
}
function board(game, seat = 'gunner', withCompanion = false) {
  const result = requestVehicleAction(game.state, game.actor.id, { action: 'board', vehicleId: game.vehicle.id, seat, withCompanion });
  assert.equal(result.ok, true, result.reason); return result;
}
function run(state, seconds, input = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30) && state.status === 'playing'; frame++) step(state, input, 1 / 30);
}
function targetTank(state, extras = {}) {
  const tank = { id: ++state.nextId, kind: 'tank', armorKey: 'target', name: 'Target tank', team: 'enemy',
    x: 1000, y: 500, angle: Math.PI, hp: 1000, maxHp: 1000, mobility: 100, maxMobility: 100,
    hullLength: 94, hullWidth: 56, armored: true, directionalArmor: true, ammo: { cannon: 0, mg: 0 }, ...extras };
  state.vehicles.push(tank); return tank;
}

// These cases exercise the same boarding, simulation, projectiles and co-op
// snapshot view used by the game. No fabricated tank-damage hook is involved.
test('a crewable tank retains the original squad actors, uses its wider hull and preserves safe transitions', () => {
  const game = arena({ companion: true }), { state, actor, buddy, vehicle } = game;
  const inventory = { ammo: actor.ammo, rockets: actor.rockets, medkits: actor.medkits };
  board(game, 'driver', true);
  assert.deepEqual(vehicle.crew, { driver: actor.id, gunner: buddy.id });
  assert.equal(vehicleForActor(state, actor), vehicle);
  assert.equal(vehicle.hullLength, 94); assert.equal(vehicle.hullWidth, 56);
  run(state, 1, { moveX: 1 }); assert.ok(vehicle.x > 520); assert.ok(vehicle.speed <= TANK_CREW.forwardSpeed);
  run(state, .5); assert.equal(vehicle.speed, 0);
  assert.equal(getVehicleCrewStatus(state, actor.id).canExit, true);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  assert.equal(actor.vehicleId, null); assert.equal(buddy.vehicleId, vehicle.id);
  assert.deepEqual({ ammo: actor.ammo, rockets: actor.rockets, medkits: actor.medkits }, inventory);
  assert.equal(state.squad[0], actor); assert.equal(state.squad[1], buddy);
});

test('human tank cannon has finite physical shells, a fresh trigger gate and an unskippable reload across seat changes', () => {
  const game = arena({ shells: 2 }), { state, actor, vehicle } = game; const target = targetTank(state);
  board(game);
  const aim = { aimX: target.x, aimY: target.y }, trigger = { ...aim, fire: true };
  run(state, .4, trigger); assert.equal(vehicle.ammo.cannon, 2, 'entering with held fire cannot shoot');
  run(state, .1, aim); run(state, .5, trigger);
  assert.equal(vehicle.ammo.cannon, 1); assert.equal(vehicle.ammo.mg, 12, 'primary fire on a tank consumes a shell');
  assert.equal(target.hp, 1000 - 145 * .65, 'a direct hull hit applies the full cannon amount before frontal armor, without splash falloff');
  assert.equal(state.stats.shots, 1); assert.ok(vehicle.cannonReload > 5);
  const hpAfter = target.hp, reloadBefore = vehicle.cannonReload;
  assert.equal(requestVehicleAction(state, actor.id, { action: 'seat', seat: 'driver' }).ok, true);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'seat', seat: 'gunner' }).ok, true);
  run(state, .2, trigger);
  assert.equal(vehicle.ammo.cannon, 1); assert.ok(vehicle.cannonReload < reloadBefore && vehicle.cannonReload > 5);
  run(state, .1, aim); run(state, 4, trigger);
  assert.equal(vehicle.ammo.cannon, 1); assert.equal(target.hp, hpAfter, 'reload survives a station swap and trigger release');
  run(state, 3, trigger);
  assert.equal(vehicle.ammo.cannon, 0); assert.ok(target.hp < hpAfter); assert.equal(state.stats.shots, 2);
  const emptyHp = target.hp; run(state, 7, trigger); assert.equal(target.hp, emptyHp);
  assert.equal(vehicle.ammo.mg, 12, 'an empty main gun does not silently change to a different weapon');
  const snapshot = publicVehicleView(vehicle);
  assert.equal(snapshot.directionalArmor, true); assert.equal(snapshot.cannonReload, 0);
  assert.equal(snapshot.gunnerAuthority, undefined); assert.equal(snapshot.route, undefined);
});

test('tank shells stop at real cover and cannot originate through a wall overlapping the barrel', () => {
  for (const wallX of [750, 550]) {
    const game = arena({ shells: 2 }), { state, vehicle } = game; const target = targetTank(state);
    board(game); state.world.walls = [{ x: wallX, y: 300, w: 8, h: 400 }];
    run(state, .1, { aimX: 1000, aimY: 500 }); run(state, 1, { fire: true, aimX: 1000, aimY: 500 });
    assert.equal(target.hp, 1000); assert.equal(vehicle.ammo.cannon, wallX === 550 ? 2 : 1);
    if (wallX === 750) assert.ok(state.soundEvents.some(event => event.type === 'explosion' && event.weapon === 'tank-cannon'));
  }
});

test('nearby cannon bursts retain distance falloff instead of receiving direct-hit damage', () => {
  const { state } = arena(), target = targetTank(state);
  state.bullets.push({ id: ++state.nextId, owner: 99999, team: 'ally', weapon: 'tank-cannon', x: 900, y: 610,
    vx: 1000, vy: 0, ttl: .1, rangeRemaining: 100, damage: 145, blastRadius: 112 });
  run(state, .2);
  assert.ok(target.hp < 1000, 'the actual nearby shell burst reaches the side of the hull');
  assert.ok(target.hp > 1000 - 145 * .5, 'a distant burst remains weaker than a direct hull impact');
});

test('occupied AI tank gunner prioritizes exposed hostile armor, while an empty gunner never fires', () => {
  const game = arena({ companion: true }), { state, buddy, vehicle } = game; const target = targetTank(state);
  // The nearer infantry does not distract a loaded tank from the opposing hull.
  state.enemies = [{ id: ++state.nextId, team: 'enemy', name: 'Distant fighter', kind: 'sniper', x: 780, y: 620,
    angle: 0, hp: 100, maxHp: 100, alive: true, downed: false, radius: 13, cooldown: 1e5, reloadTimer: 0,
    ammo: 0, magSize: 5, reserve: 0, suppression: 0, path: [], pathTimer: 0, home: { x: 780, y: 620 }, senseTimer: 0 }];
  board(game, 'driver', true); run(state, 2);
  assert.ok(target.hp < 1000); assert.equal(vehicle.lastWeapon, 'tank-cannon'); assert.equal(vehicle.ammo.cannon, 2);
  assert.equal(selectSquadMember(state, buddy.id), true); run(state, .1);
  assert.equal(requestVehicleAction(state, buddy.id, { action: 'exit' }).ok, true);
  const shells = vehicle.ammo.cannon; run(state, 8); assert.equal(vehicle.ammo.cannon, shells);
});

test('AI cannon waits when its target is inside friendly or civilian blast clearance', () => {
  for (const population of ['allies', 'civilians']) {
    const game = arena({ companion: true }), { state, vehicle } = game; targetTank(state);
    // Direct armor-controller ticks keep this protected bystander stationary.
    state[population] = [{ id: ++state.nextId, x: 1000, y: 610, alive: true }];
    board(game, 'driver', true);
    for (let i = 0; i < 180; i++) { state.time += 1 / 30; updateArmoredVehicles(state, 1 / 30, { inputFor: () => ({}), combatLOS: () => true, fire: () => assert.fail('unsafe AI shot') }); }
    assert.equal(vehicle.ammo.cannon, 3);
  }
});

test('facing armor rewards rear attacks and track hits, respects hull rotation and leaves older armor unchanged', () => {
  const impact = (angle, dx, dy, directionalArmor = true) => {
    const { state, vehicle } = arena(); Object.assign(vehicle, { angle, directionalArmor });
    return damageVehicle(state, vehicle, { kind: 'cannon', damage: 100, x: vehicle.x + dx, y: vehicle.y + dy });
  };
  const front = impact(0, 47, 0), side = impact(0, 0, 28), rear = impact(0, -47, 0);
  assert.equal(front.facing, 'front'); assert.equal(front.damage, 65); assert.equal(side.damage, 100); assert.equal(rear.damage, 140);
  assert.ok(side.mobilityDamage > front.mobilityDamage); assert.ok(side.mobilityDamage > rear.mobilityDamage);
  assert.equal(impact(Math.PI / 2, 0, 47).damage, front.damage);
  assert.equal(impact(Math.PI / 2, 0, -47).damage, rear.damage);
  assert.equal(impact(0, 47, 0, false).damage, 100); assert.equal(impact(0, -47, 0, false).damage, 100);
  const { state, vehicle } = arena(); assert.equal(damageVehicle(state, vehicle, { kind: 'bullet', damage: 10000, x: 453, y: 500 }).damage, 0);
});

test('an occupied AI driver follows authored corners around an obstacle and parks for infantry work', () => {
  const game = arena({ companion: true }), { state, vehicle } = game;
  state.world.walls = [{ x: 620, y: 380, w: 180, h: 240 }];
  const control = state.armorControl.units.find(unit => unit.vehicleId === vehicle.id);
  control.route = [{ x: 500, y: 500 }, { x: 500, y: 750 }, { x: 1000, y: 750 }, { x: 1000, y: 500 }];
  state.stages = [{ id: 'route-test', crewTask: 'drive', vehicleId: vehicle.id, x: 1000, y: 500, stopRadius: 30 }];
  board(game, 'gunner', true);
  const visited = new Set();
  for (let i = 0; i < 30 * 45; i++) {
    state.time += 1 / 30; updateArmoredVehicles(state, 1 / 30, { inputFor: () => ({}) });
    assert.equal(vehiclePoseClear(state, vehicle, vehicle), true, 'every actual hull pose remains outside the obstacle');
    control.route.forEach((point, index) => { if (Math.hypot(vehicle.x - point.x, vehicle.y - point.y) < 35) visited.add(index); });
  }
  assert.equal(visited.size, 4, 'AI visits both physical corners rather than driving through the obstacle');
  assert.ok(Math.hypot(vehicle.x - 1000, vehicle.y - 500) <= 31); assert.equal(vehicle.speed, 0);
  state.stages.push({ id: 'infantry-task', kind: 'interact', x: 1100, y: 500 }); state.stageIndex = 1;
  const before = { x: vehicle.x, y: vehicle.y };
  for (let i = 0; i < 60; i++) { state.time += 1 / 30; updateArmoredVehicles(state, 1 / 30, { inputFor: () => ({}) }); }
  assert.deepEqual({ x: vehicle.x, y: vehicle.y }, before);
});

test('AI driver resumes the current route segment after a human drives and switches to gunner', () => {
  const game = arena({ companion: true }), { state, buddy, vehicle } = game;
  const control = state.armorControl.units.find(unit => unit.vehicleId === vehicle.id);
  control.route = [{ x: 500, y: 500 }, { x: 1100, y: 500 }, { x: 1100, y: 900 }];
  state.stages[0] = { ...state.stages[0], crewTask: 'drive', vehicleId: vehicle.id, x: 1100, y: 900, stopRadius: 30 };
  board(game, 'driver', true); run(state, 5, { moveX: 1 }); run(state, .5);
  const handoffX = vehicle.x;
  assert.ok(handoffX > 800 && handoffX < 1100);
  assert.equal(selectSquadMember(state, buddy.id), true);
  let minimumX = vehicle.x;
  for (let frame = 0; frame < 30 * 20; frame++) { step(state, {}, 1 / 30); minimumX = Math.min(minimumX, vehicle.x); }
  assert.ok(minimumX >= handoffX - 2, 'AI does not backtrack to the already-completed insertion waypoint');
  assert.ok(Math.hypot(vehicle.x - 1100, vehicle.y - 900) < 31, 'the AI finishes the next real corner and stage stop');
});
