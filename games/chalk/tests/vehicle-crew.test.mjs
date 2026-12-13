import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, stepCoop, setHumanPlayers, selectSquadMember, requestVehicleAction, requestArmorOrder, getMissionInteraction, rebuildNavigationGrid } from '../public/sim.mjs';
import { initializeArmoredVehicles, pointBlockedByVehicle, vehiclePoseClear, publicVehicleView } from '../public/armored-vehicles.mjs';
import { getVehicleCrewStatus, vehicleForActor, vehicleExitPoint } from '../public/vehicle-crew.mjs';
import { segmentSolidEntry, solidContainsPoint } from '../public/terrain-geometry.mjs';

function arena({ companion = false, mg = 24 } = {}) {
  const state = createGame({ mission: 0, seed: 71, squadRoles: ['rifleman', 'grenadier', 'medic', 'support'] });
  state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
  state.maxEnemies = 0; state.spawnTimer = 1e9; state.convoyVehicleIds = [];
  state.world.walls = []; state.world.buildings = []; state.world.streetSolids = []; state.world.structuralSolids = []; state.world.navigationSolids = []; state.world.props = [];
  state.world.geometryRevision++; rebuildNavigationGrid(state);
  state.story.opportunities = [];
  state.stages = [{ id: 'crew-test', kind: 'rally', title: 'Test perimeter', description: '', x: 2100, y: 500, radius: 40, duration: 1e8 }];
  state.stageIndex = 0; state.stageCount = 1;
  const actor = state.squad[0], buddy = state.squad[1];
  Object.assign(actor, { x: 450, y: 555, hp: 120, maxHp: 120, angle: 0, cooldown: 0 });
  for (const other of state.squad.slice(1)) other.alive = false;
  Object.assign(buddy, { alive: companion, x: 450, y: 445, hp: 120, maxHp: 120, angle: 0 });
  const vehicle = { id: ++state.nextId, kind: 'apc', name: 'Test carrier', armorKey: 'test-carrier', team: 'ally',
    x: 500, y: 500, angle: 0, hp: 260, mobility: 100, crewEnabled: true, ammo: { cannon: 0, mg } };
  state.vehicles = [vehicle]; delete state.armorControl; initializeArmoredVehicles(state);
  return { state, actor, buddy, vehicle };
}
function run(state, seconds, input = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30) && state.status === 'playing'; frame++) {
    if (state.coop) stepCoop(state, typeof input === 'function' ? input() : input, 1 / 30);
    else step(state, typeof input === 'function' ? input() : input, 1 / 30);
  }
}
function board({ state, actor, vehicle }, seat = 'driver', withCompanion = false) {
  const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat, withCompanion });
  assert.equal(result.ok, true, result.reason); return result;
}
const supplies = actor => Object.fromEntries(['ammo', 'reserve', 'grenades', 'rockets', 'frags', 'flashbangs', 'smokes', 'medkits'].map(key => [key, actor[key]]));
function enemy(state, x = 800, y = 500) {
  const target = { id: ++state.nextId, team: 'enemy', name: 'Test fighter', kind: 'sniper', x, y,
    angle: Math.PI, hp: 100, maxHp: 100, alive: true, downed: false, radius: 13, cooldown: 1e5, reloadTimer: 0,
    ammo: 5, magSize: 5, reserve: 0, suppression: 0, path: [], pathTimer: 0, home: { x, y }, senseTimer: 0, visible: true };
  state.enemies.push(target); return target;
}
function rocket(state, vehicle, armorDamage) {
  state.bullets.push({ id: ++state.nextId, owner: 99999, team: 'enemy', weapon: 'rocket', x: vehicle.x + 180, y: vehicle.y,
    vx: -900, vy: 0, ttl: 1, rangeRemaining: 900, damage: 90, armorDamage, blastRadius: 72 });
  run(state, .3);
}

test('boarding validates physical proximity, clear approach, stopped hull and authority; occupants retain identity and supplies', () => {
  const game = arena({ companion: true }), { state, actor, buddy, vehicle } = game;
  const inventory = supplies(actor), buddyInventory = supplies(buddy), sameActor = actor;
  assert.equal(requestVehicleAction(state, buddy.id, { action: 'board', vehicleId: vehicle.id }).ok, false, 'AI actor cannot impersonate a human request');
  actor.x = 200;
  assert.match(requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id }).reason, /closer/);
  actor.x = 450; vehicle.speed = 12; vehicle.moving = true;
  assert.match(requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id }).reason, /stop/);
  vehicle.speed = 0; vehicle.moving = false;
  state.world.walls = [{ x: 470, y: 515, w: 9, h: 100 }];
  assert.match(requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id }).reason, /open side/);
  state.world.walls = [];
  const result = board(game, 'driver', true);
  assert.equal(result.companionId, buddy.id);
  assert.deepEqual(vehicle.crew, { driver: actor.id, gunner: buddy.id });
  assert.equal(state.squad[0], sameActor); assert.equal(state.squad.length, 4);
  assert.equal(vehicleForActor(state, actor), vehicle);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id }).ok, false);
  assert.deepEqual(supplies(actor), inventory); assert.deepEqual(supplies(buddy), buddyInventory);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  assert.equal(actor.vehicleId, null); assert.equal(vehicle.crew.driver, null);
  assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
  assert.deepEqual(supplies(actor), inventory);
});

test('crew-up never moves a remote, downed or actively human-controlled companion into the APC', () => {
  for (const reason of ['remote', 'downed', 'human']) {
    const game = arena({ companion: true }), { state, actor, buddy, vehicle } = game;
    if (reason === 'remote') buddy.x = 1400;
    if (reason === 'downed') buddy.downed = true;
    if (reason === 'human') setHumanPlayers(state, [actor.id, buddy.id]);
    const before = { x: buddy.x, y: buddy.y };
    board(game, 'driver', true);
    assert.equal(vehicle.crew.gunner, null, reason);
    assert.deepEqual({ x: buddy.x, y: buddy.y }, before, reason);
  }
});

test('empty stations disable both route movement and gunfire', () => {
  const { state, vehicle } = arena(); enemy(state);
  state.armorControl.units[0].route = [{ x: 1000, y: 500 }];
  run(state, 2);
  assert.equal(vehicle.x, 500); assert.equal(vehicle.ammo.mg, 24);
  assert.equal(vehicle.engineRunning, false);
  assert.equal(state.bullets.some(bullet => bullet.owner === vehicle.id), false);
});

test('human driving accelerates, brakes, reverses and steers the complete hull without consuming infantry equipment', () => {
  const game = arena(), { state, actor, vehicle } = game, inventory = supplies(actor);
  board(game);
  run(state, 1, { moveX: 1, aimX: 900, aimY: 500, fire: true, frag: true, flashbang: true, grenade: true, rocket: true, smoke: true, interact: true, reload: true, observe: true, nightVision: true });
  assert.ok(vehicle.x > 530); assert.ok(vehicle.speed > 60);
  assert.equal(actor.x, vehicle.x); assert.equal(actor.y, vehicle.y);
  assert.deepEqual(supplies(actor), inventory); assert.equal(state.grenades.length, 0); assert.equal(state.smokes.length, 0);
  assert.equal(getMissionInteraction(state, actor.id), null); assert.equal(actor.observing, false);
  assert.equal(vehicle.ammo.mg, 24, 'driver has no gunner weapon');
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, false);
  run(state, .7); const stoppedAt = vehicle.x;
  assert.equal(vehicle.speed, 0); assert.equal(getVehicleCrewStatus(state, actor.id).canExit, true);
  run(state, 1.2, { moveX: -1 });
  assert.ok(vehicle.x < stoppedAt - 30); assert.ok(vehicle.speed < -30); assert.ok(Math.abs(vehicle.angle) < .001, 'reverse does not instantly flip the hull');
  run(state, 2, { moveY: -1 });
  assert.ok(Math.abs(vehicle.angle) > .5, 'steering rotates the physical hull');
  assert.deepEqual(supplies(actor), inventory);
});

test('full hull collision stops at thin terrain, other hulls and real people without crush damage', () => {
  for (const kind of ['wall', 'water', 'vehicle', 'person', 'casualty']) {
    const game = arena(), { state, actor, vehicle } = game; board(game);
    let obstacle;
    if (kind === 'wall') state.world.walls = [{ x: 620, y: 300, w: 3, h: 400 }];
    if (kind === 'water') state.world.navigationSolids = [{ x: 620, y: 300, w: 3, h: 400 }];
    if (kind === 'vehicle') state.vehicles.push({ id: ++state.nextId, kind: 'truck', x: 660, y: 500, angle: .35, hullLength: 76, hullWidth: 40, hp: 180 });
    if (kind === 'person' || kind === 'casualty') {
      obstacle = state.squad[1]; Object.assign(obstacle, { alive: true, downed: kind === 'casualty', hp: 80, x: 650, y: 500, radius: 13, bleed: 0 });
      // A human standing in the lane is not silently moved out of the way.
      setHumanPlayers(state, [actor.id, obstacle.id]);
    }
    run(state, 3, state.coop ? { [actor.id]: { moveX: 1 }, [obstacle.id]: {} } : { moveX: 1 });
    assert.ok(vehicle.x < 600, kind);
    assert.equal(vehicle.speed, 0, kind);
    assert.equal(vehiclePoseClear(state, vehicle, vehicle), true, kind);
    if (obstacle) { assert.equal(obstacle.hp, 80, kind); assert.equal(obstacle.x, 650, kind); }
  }
});

test('safe exits reject a fully blocked hatch area and station swaps preserve one occupant', () => {
  const game = arena(), { state, actor, vehicle } = game; board(game);
  state.world.navigationSolids = [{ x: 410, y: 452, w: 160, h: 20 }, { x: 410, y: 528, w: 160, h: 20 }, { x: 414, y: 470, w: 35, h: 60 }];
  assert.equal(vehicleExitPoint(state, vehicle, actor), null);
  assert.equal(getVehicleCrewStatus(state, actor.id).canExit, false);
  assert.match(requestVehicleAction(state, actor.id, { action: 'exit' }).reason, /blocked/);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'seat', seat: 'gunner' }).ok, true);
  assert.deepEqual(vehicle.crew, { driver: null, gunner: actor.id });
  assert.equal(actor.vehicleSeat, 'gunner');
  state.world.navigationSolids = [];
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  assert.deepEqual(vehicle.crew, { driver: null, gunner: null });
  assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
});

test('boarding and dismounting use the dry side of a sloping river rather than its bounding box', () => {
  const game = arena(), { state, actor, vehicle } = game;
  const river = { x: 450, y: 200, w: 450, h: 500,
    points: [{ x: 450, y: 200 }, { x: 550, y: 200 }, { x: 900, y: 700 }, { x: 800, y: 700 }] };
  state.world.navigationSolids = [river]; state.world.geometryRevision++;
  assert.equal(segmentSolidEntry(actor, vehicle, river, actor.radius), Infinity);
  board(game);
  const exit = vehicleExitPoint(state, vehicle, actor);
  assert.ok(exit, 'the physically dry hatch is usable inside the enclosing AABB');
  assert.equal(solidContainsPoint(river, exit, actor.radius), false);
  assert.equal(segmentSolidEntry(vehicle, exit, river, actor.radius), Infinity);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  assert.equal(solidContainsPoint(river, actor, actor.radius), false);
});

test('human gunner requires a fresh trigger, aims independently and actual finite MG projectiles hit the target', () => {
  const game = arena({ mg: 5 }), { state, actor, vehicle } = game; const target = enemy(state), inventory = supplies(actor);
  board(game, 'gunner');
  const trigger = { fire: true, aimX: target.x, aimY: target.y, moveX: 1 };
  run(state, .5, trigger);
  assert.equal(vehicle.ammo.mg, 5, 'entering with fire held is inert');
  run(state, .1, { aimX: target.x, aimY: target.y });
  run(state, 2, trigger);
  assert.equal(vehicle.ammo.mg, 0); assert.ok(target.hp < 100, 'common projectile collision applies target damage');
  assert.equal(vehicle.x, 500, 'empty driver seat stays still even with gunner movement input');
  assert.equal(state.stats.shots, 5); assert.ok(state.stats.hits > 0);
  assert.equal(state.soundEvents.filter(event => event.type === 'shot' && event.weapon === 'vehicle-mg').length, 5);
  assert.deepEqual(supplies(actor), inventory);
});

test('MG rounds strike cover physically, and a barrel cannot spawn a shot through a close wall', () => {
  for (const wallX of [650, 545]) {
    const game = arena({ mg: 3 }), { state, vehicle } = game; const target = enemy(state);
    board(game, 'gunner'); state.world.walls = [{ x: wallX, y: 400, w: 5, h: 200 }];
    run(state, .1, { aimX: 800, aimY: 500 }); run(state, 1, { fire: true, aimX: 800, aimY: 500 });
    assert.equal(target.hp, 100);
    assert.equal(vehicle.ammo.mg, wallX === 650 ? 0 : 3);
    if (wallX === 650) assert.ok(state.soundEvents.some(event => event.type === 'impact' && event.material === 'concrete'));
  }
});

test('two human occupants drive and gun independently; disconnect and selection hand over the same living actors', () => {
  const game = arena({ companion: true }), { state, actor, buddy, vehicle } = game;
  setHumanPlayers(state, [actor.id, buddy.id]); board(game);
  assert.equal(requestVehicleAction(state, buddy.id, { action: 'board', vehicleId: vehicle.id, seat: 'gunner' }).ok, true);
  run(state, .1, { [actor.id]: {}, [buddy.id]: { aimX: 1000, aimY: 500 } });
  run(state, 1, { [actor.id]: { moveX: 1, fire: true }, [buddy.id]: { fire: true, aimX: 1000, aimY: 500, moveY: -1 } });
  assert.ok(vehicle.x > 530); assert.equal(vehicle.y, 500); assert.ok(vehicle.ammo.mg < 24);
  assert.equal(requestArmorOrder(state, 'hold', buddy.id), false, 'a gunner cannot override a human driver');
  const driverBefore = actor, gunnerBefore = buddy, ammo = vehicle.ammo.mg;
  setHumanPlayers(state, [buddy.id]);
  state.stages[0] = { ...state.stages[0], crewTask: 'drive', vehicleId: vehicle.id, x: 900, y: 500, stopRadius: 30 };
  const start = vehicle.x; run(state, 1, { [buddy.id]: {} });
  assert.ok(vehicle.x > start + 30, 'disconnected driver becomes the same AI driver');
  assert.equal(requestArmorOrder(state, 'hold', buddy.id), true);
  run(state, .7, { [buddy.id]: {} }); assert.equal(vehicle.speed, 0);
  const heldAt = vehicle.x; run(state, .5, { [buddy.id]: {} }); assert.equal(vehicle.x, heldAt);
  assert.equal(requestArmorOrder(state, 'advance', buddy.id), true);
  setHumanPlayers(state, [actor.id, buddy.id]);
  run(state, .1, { [actor.id]: {}, [buddy.id]: {} });
  assert.equal(state.squad[0], driverBefore); assert.equal(state.squad[1], gunnerBefore);
  assert.deepEqual(vehicle.crew, { driver: actor.id, gunner: buddy.id }); assert.equal(vehicle.ammo.mg, ammo);
  state.coop = false; state.playerId = actor.id;
  assert.equal(selectSquadMember(state, buddy.id), true); assert.equal(buddy.vehicleSeat, 'gunner'); assert.equal(actor.vehicleSeat, 'driver');
});

test('an occupied AI gunner obeys sight and emptiness; changing to human requires release again', () => {
  const game = arena({ companion: true, mg: 12 }), { state, actor, buddy, vehicle } = game; const target = enemy(state);
  board(game, 'driver', true);
  state.world.walls = [{ x: 650, y: 400, w: 8, h: 200 }]; run(state, 1);
  assert.equal(vehicle.ammo.mg, 12, 'AI cannot acquire through walls');
  state.world.walls = []; run(state, .5);
  assert.ok(vehicle.ammo.mg < 12); assert.ok(target.hp < 100);
  assert.equal(selectSquadMember(state, buddy.id), true);
  const ammo = vehicle.ammo.mg; run(state, .4, { fire: true, aimX: 900, aimY: 500 }); assert.equal(vehicle.ammo.mg, ammo);
  run(state, .1); run(state, .3, { fire: true, aimX: 900, aimY: 500 }); assert.ok(vehicle.ammo.mg < ammo);
  run(state, .3); assert.equal(requestVehicleAction(state, buddy.id, { action: 'exit' }).ok, true);
  const afterExit = vehicle.ammo.mg; run(state, .4); assert.equal(vehicle.ammo.mg, afterExit, 'empty gunner station cannot fire');
  assert.equal(actor.vehicleId, vehicle.id);
});

test('an on-foot commander cannot mark a human-driven carrier held or interrupt its infantry yielding', () => {
  const { state, actor, buddy, vehicle } = arena({ companion: true });
  setHumanPlayers(state, [actor.id, buddy.id]);
  assert.equal(requestVehicleAction(state, buddy.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver' }).ok, true);
  assert.equal(requestArmorOrder(state, 'hold', actor.id), false);
  assert.equal(vehicle.holdPosition, false);
  run(state, 1, { [actor.id]: {}, [buddy.id]: { moveX: 1 } });
  assert.ok(vehicle.x > 530);
  assert.equal(vehicle.holdPosition, false);
});

test('penetrating physical rockets wound real crew, disable mobility, then a wreck ejects the same injured actors safely', () => {
  const game = arena({ companion: true }), { state, actor, buddy, vehicle } = game; const firstInventory = supplies(actor);
  board(game, 'driver', true);
  rocket(state, vehicle, 210);
  assert.equal(vehicle.disabled, true); assert.equal(vehicle.wreck, false); assert.equal(vehicle.speed, 0);
  assert.ok(actor.hp > 0 && actor.hp < 120); assert.ok(buddy.hp > 0 && buddy.hp < 120);
  assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
  const injuredHp = actor.hp;
  rocket(state, vehicle, 100);
  assert.equal(vehicle.wreck, true); assert.equal(vehicle.engineRunning, false);
  assert.equal(actor.vehicleId, null); assert.equal(buddy.vehicleId, null); assert.deepEqual(vehicle.crew, { driver: null, gunner: null });
  assert.ok(actor.hp < injuredHp); assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
  assert.equal(pointBlockedByVehicle(state, buddy.x, buddy.y, buddy.radius), false);
  assert.ok(Math.hypot(actor.x - buddy.x, actor.y - buddy.y) > actor.radius + buddy.radius);
  assert.equal(state.squad[0], actor); assert.equal(state.squad[1], buddy); assert.deepEqual(supplies(actor), firstInventory);
});

test('a burning wreck with every physical hatch blocked cannot teleport its crew through impassable terrain', () => {
  const game = arena(), { state, actor, vehicle } = game; board(game);
  state.world.navigationSolids = [{ x: 410, y: 452, w: 160, h: 20 }, { x: 410, y: 528, w: 160, h: 20 }, { x: 414, y: 470, w: 35, h: 60 }];
  rocket(state, vehicle, 300);
  assert.equal(vehicle.wreck, true); assert.equal(actor.alive, false); assert.equal(actor.vehicleId, null);
  assert.ok(state.radio.some(entry => /exits were blocked/.test(entry.text)));
});

test('public crew state contains only station identities, hull movement and finite ammo', () => {
  const game = arena({ companion: true }), { state, vehicle } = game; board(game, 'driver', true);
  run(state, .2, { moveX: 1 });
  const view = publicVehicleView(vehicle);
  assert.deepEqual(view.crew, { driver: state.squad[0].id, gunner: state.squad[1].id });
  assert.equal(view.engineRunning, true); assert.ok(view.speed > 0);
  assert.equal(view.triggerArmed, undefined); assert.equal(view.gunnerAuthority, undefined); assert.equal(view.driveTarget, undefined);
  assert.equal(view.route, undefined); assert.equal(view.targetId, undefined);
});
