import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, rebuildNavigationGrid, requestVehicleAction, requestArmorOrder,
  selectSquadMember, issueOrder, setHumanPlayers } from '../public/sim.mjs';
import { initializeArmoredVehicles, pointBlockedByVehicle, vehiclePoseClear } from '../public/armored-vehicles.mjs';
import { requestCrewRegroup, updateCrewRegroup, vehicleExitPoint, crewBoardTarget, getVehicleCrewStatus } from '../public/vehicle-crew.mjs';
import { navigationInput } from './mission-navigation-helper.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inventory = actor => ({ ammo: actor.ammo, reserve: actor.reserve, rockets: actor.rockets,
  medkits: actor.medkits, smokes: actor.smokes, hp: actor.hp });

// A bounded empty field makes crew decisions observable without combat or a
// route bottleneck. All boarding, selection, walking and handover use the real
// game actions. Custom initial stages exercise the same objective contracts.
function arena(phase = {}) {
  const state = createGame({ mission: 0, seed: 81, difficulty: 'standard' });
  state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
  state.maxEnemies = 0; state.spawnTimer = 1e9; state.convoyVehicleIds = [];
  Object.assign(state.world, { walls: [], buildings: [], streetSolids: [], structuralSolids: [], navigationSolids: [], props: [] });
  state.world.geometryRevision++; rebuildNavigationGrid(state); state.story.opportunities = [];
  state.stages = [{ id: 'foot-work', kind: 'interact', title: 'Foot task', description: '',
    x: 1100, y: 500, radius: 55, duration: 1e6, action: 'activate', ...phase }];
  state.stageIndex = 0; state.stageCount = 1; state.phaseTime = 0;
  state.operation = { version: 1, items: [], objects: [], completed: [], observed: [], transmission: null, crewPrompt: null };
  const [actor, buddy, foot, fourth] = state.squad;
  for (const [person, x, y] of [[actor, 480, 565], [buddy, 480, 435], [foot, 380, 600], [fourth, 380, 650]]) {
    Object.assign(person, { x, y, hp: person.maxHp, angle: 0, cooldown: 0, rockets: 0, vehicleId: null, vehicleSeat: null });
  }
  const vehicle = { id: ++state.nextId, kind: 'tank', armorKey: 'regroup-tank', name: 'Test tank', team: 'ally',
    x: 500, y: 500, angle: 0, hp: 420, mobility: 100, crewEnabled: true, ammo: { cannon: 4, mg: 50 } };
  state.vehicles = [vehicle]; delete state.armorControl; initializeArmoredVehicles(state);
  state.order = { type: 'follow', x: actor.x, y: actor.y, label: 'Regroup on you' };
  return { state, actor, buddy, foot, fourth, vehicle };
}
function board({ state, actor, buddy, vehicle }, seat = 'gunner') {
  const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat, withCompanion: true });
  assert.equal(result.ok, true, result.reason); assert.equal(result.companionId, buddy.id);
}
function run(state, seconds, input = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30) && state.status === 'playing'; frame++) {
    step(state, typeof input === 'function' ? input() : input, 1 / 30);
  }
}
function walk(state, actor, destination, seconds = 12, interact = false) {
  run(state, seconds, () => ({ ...navigationInput(state, actor, destination), interact }));
}
function makeTwoAiCrew(game, { hold = false } = {}) {
  board(game);
  if (hold) assert.equal(requestArmorOrder(game.state, 'hold', game.actor.id), true);
  assert.equal(selectSquadMember(game.state, game.foot.id), true);
}

test('leaving one AI crew member then walking away returns that same soldier to the foot team', () => {
  const game = arena(), { state, actor, buddy, vehicle } = game;
  const original = inventory(buddy), originalIds = state.squad.map(person => person.id);
  board(game, 'driver');
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  run(state, .4);
  assert.equal(buddy.vehicleId, vehicle.id, 'the gunner keeps covering a human still beside the hull');
  walk(state, actor, state.stages[0]);
  assert.equal(buddy.vehicleId, null, 'ordinary walking requires no manual switch to the stranded AI');
  assert.ok(distance(buddy, actor) < 240, 'the dismounted AI actually follows on foot');
  assert.equal(pointBlockedByVehicle(state, buddy.x, buddy.y, buddy.radius), false);
  assert.deepEqual(inventory(buddy), original); assert.deepEqual(state.squad.map(person => person.id), originalIds);
});

test('switching to a third foot soldier preserves a complete AI crew during ordinary infantry work', () => {
  const game = arena(), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game);
  walk(state, foot, state.stages[0]);
  assert.ok(distance(foot, state.stages[0]) < 30, 'the human reaches the task through regular input');
  assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
  assert.deepEqual(vehicle.crew, { driver: buddy.id, gunner: actor.id });
});

test('a held lone crew stays for repair cover, but explicit Regroup releases it without resetting shells or reload', () => {
  const game = arena(), { state, actor, buddy, vehicle } = game;
  board(game); assert.equal(requestArmorOrder(state, 'hold', actor.id), true);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
  walk(state, actor, state.stages[0]);
  assert.equal(buddy.vehicleId, vehicle.id, 'explicit vehicle Hold protects routine distance-based release');
  const control = state.armorControl.units.find(unit => unit.vehicleId === vehicle.id);
  control.cannonIn = 4.5; vehicle.cannonReload = 4.5;
  const shells = vehicle.ammo.cannon;
  assert.equal(issueOrder(state, 'follow'), true); step(state, {}, 1 / 30);
  assert.equal(buddy.vehicleId, null, 'Regroup explicitly overrides a held vehicle on a foot task');
  assert.ok(control.cannonIn > 4.4 && control.cannonIn < 4.5, 'the existing reload only advances with time');
  assert.equal(vehicle.ammo.cannon, shells); assert.equal(vehicle.holdPosition, true);
});

test('Ready recalls both AI crew and an already separated AI commander physically rejoins the human', () => {
  const game = arena(), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game, { hold: true });
  walk(state, foot, state.stages[0]);
  assert.ok(distance(foot, vehicle) > 500); assert.equal(state.role, 'member');
  assert.equal(issueOrder(state, 'ready'), true); run(state, .1);
  assert.equal(actor.vehicleId, null); assert.equal(buddy.vehicleId, null);
  run(state, 12);
  assert.ok(distance(actor, foot) < 140, 'Hale does not get stuck behind the ordinary 290-unit human wait gate');
  assert.ok(distance(buddy, foot) < 230); assert.equal(state.playerId, foot.id);
});

test('whole-squad extraction outside the parked hull recalls AI crew and waits for their physical arrival', () => {
  const game = arena({ kind: 'extract', radius: 185, duration: .5 }), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game, { hold: true });
  let sawFootCrewOutside = false;
  for (let frame = 0; frame < 30 * 25 && state.status === 'playing'; frame++) {
    step(state, { ...navigationInput(state, foot, state.stages[0]), interact: false }, 1 / 30);
    if (actor.vehicleId == null && distance(actor, state.stages[0]) >= state.stages[0].radius) {
      sawFootCrewOutside = true; assert.equal(state.status, 'playing', 'safe dismount itself is not extraction credit');
    }
  }
  assert.equal(sawFootCrewOutside, true); assert.equal(state.status, 'won');
  assert.equal(actor.vehicleId, null); assert.equal(buddy.vehicleId, null);
  assert.ok(state.squad.every(person => distance(person, state.stages[0]) < state.stages[0].radius));
  assert.equal(vehicle.x, 500, 'a parked hull is not teleported to the foot rendezvous');
});

test('mounted squad already inside extraction counts without an unnecessary dismount', () => {
  const game = arena({ kind: 'extract', x: 500, y: 500, radius: 220, duration: .5 });
  const { state, actor, buddy, vehicle } = game;
  makeTwoAiCrew(game); run(state, 1);
  assert.equal(state.status, 'won'); assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
});

test('crew board, drive, cover and extraction objectives retain their occupied stations', () => {
  for (const crewTask of ['board', 'drive', 'cover', 'extract']) {
    const game = arena({ kind: 'extract', crewTask, x: 380, y: 600, radius: 180 });
    const { state, actor, buddy, vehicle } = game;
    makeTwoAiCrew(game);
    assert.equal(requestCrewRegroup(state), false, crewTask);
    assert.deepEqual(updateCrewRegroup(state), [], crewTask);
    assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
  }
});

test('regroup uses legal hatches, retries blocked exits, and expires instead of leaving a latent order', () => {
  const game = arena(), { state, actor, buddy, vehicle } = game;
  makeTwoAiCrew(game);
  state.world.walls = [{ x: 400, y: 400, w: 200, h: 200 }];
  assert.equal(vehicleExitPoint(state, vehicle, actor), null);
  assert.equal(requestCrewRegroup(state), true); assert.deepEqual(updateCrewRegroup(state), []);
  assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
  state.time += 13; state.world.walls = [];
  assert.deepEqual(updateCrewRegroup(state), [], 'an expired explicit order cannot eject an intact crew later');
  assert.equal(requestCrewRegroup(state), true);
  const notifications = [];
  assert.deepEqual(updateCrewRegroup(state, { onDismount: (current, person, human) => notifications.push({ current, person, human }) }).sort((a, b) => a - b), [actor.id, buddy.id].sort((a, b) => a - b));
  assert.equal(notifications.length, 2);
  for (const notice of notifications) {
    assert.equal(notice.current, state); assert.equal(notice.human.id, state.playerId);
    assert.ok(distance(notice.person, vehicle) < 90, 'the exit is at a physical hatch, not at the remote human');
    assert.equal(pointBlockedByVehicle(state, notice.person.x, notice.person.y, notice.person.radius), false);
  }
});

test('changing human control cancels an earlier crew recall', () => {
  const game = arena(), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game); assert.equal(requestCrewRegroup(state), true);
  assert.equal(selectSquadMember(state, actor.id), true);
  assert.deepEqual(updateCrewRegroup(state), []);
  assert.equal(selectSquadMember(state, foot.id), true);
  assert.deepEqual(updateCrewRegroup(state), []);
  assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
});

test('human and reconnect-reserved crew protect the whole vehicle, including a required delivery carrier', () => {
  const game = arena({ kind: 'deliver', itemId: 'report', x: 380, y: 600 }), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game);
  state.operation.items.push({ id: 'report', label: 'Report', kind: 'documents', status: 'carried', carrierId: actor.id });
  setHumanPlayers(state, [foot.id, buddy.id]);
  assert.equal(requestCrewRegroup(state, foot.id), false); assert.deepEqual(updateCrewRegroup(state), []);
  assert.equal(actor.vehicleId, vehicle.id); assert.equal(buddy.vehicleId, vehicle.id);
  state.reservedHumanIds = [buddy.id]; setHumanPlayers(state, [foot.id]);
  assert.equal(requestCrewRegroup(state, foot.id), false); assert.deepEqual(updateCrewRegroup(state), []);
  buddy.downed = true;
  assert.equal(requestCrewRegroup(state, foot.id), false, 'a reserved downed occupant also protects their station');
  assert.deepEqual(updateCrewRegroup(state), []); assert.equal(actor.vehicleId, vehicle.id);
});

test('a required item carrier safely exits a complete held crew and physically delivers after player switches soldiers', () => {
  const game = arena({ id: 'pickup', kind: 'interact', x: 480, y: 565, action: 'pickup', duration: .2,
    itemId: 'report', itemKind: 'documents', itemLabel: 'Report' });
  const { state, actor, buddy, foot, vehicle } = game;
  const delivery = { id: 'delivery', kind: 'deliver', title: 'Hand over report', description: '',
    x: 1100, y: 500, radius: 55, duration: .5, itemId: 'report', objectKind: 'radio', interactionLabel: 'Hand over report' };
  state.stages.push(delivery); state.stageCount = 2;
  state.operation.items.push({ id: 'report', label: 'Report', kind: 'documents', x: actor.x, y: actor.y, status: 'ground', carrierId: null });
  state.operation.objects = state.stages.map(phase => ({ id: phase.id, stageId: phase.id, x: phase.x, y: phase.y, completed: false }));
  run(state, .3, { interact: true });
  const item = state.operation.items[0], belongings = inventory(actor);
  assert.equal(state.stageIndex, 1); assert.equal(item.status, 'carried'); assert.equal(item.carrierId, actor.id);
  makeTwoAiCrew(game, { hold: true });
  let sawCarrierLeave = false;
  for (let frame = 0; frame < 30 * 25 && state.status === 'playing'; frame++) {
    step(state, navigationInput(state, foot, delivery), 1 / 30);
    if (actor.vehicleId == null && item.status === 'carried') {
      sawCarrierLeave = true;
      assert.equal(item.carrierId, actor.id, 'changing the selected soldier does not transfer the carried item');
      assert.equal(buddy.vehicleId, vehicle.id, 'the held noncarrier keeps covering from their station');
      assert.deepEqual(inventory(actor), belongings);
    }
  }
  assert.equal(sawCarrierLeave, true); assert.equal(state.status, 'won'); assert.equal(item.status, 'delivered');
  assert.ok(distance(actor, delivery) < delivery.radius, 'the actual item carrier walks to the receiving point');
  assert.equal(buddy.vehicleId, vehicle.id); assert.equal(state.playerId, foot.id);
});

test('carrier release uses the actual delivery object and waits until the human is nearby', () => {
  const game = arena({ kind: 'deliver', itemId: 'report', x: 1800, y: 1200 }), { state, actor, buddy, foot, vehicle } = game;
  makeTwoAiCrew(game, { hold: true });
  const item = { id: 'report', label: 'Report', kind: 'documents', status: 'carried', carrierId: actor.id };
  state.operation.items.push(item);
  assert.deepEqual(updateCrewRegroup(state), [], 'a distant delivery task does not dismiss the crew immediately');
  state.operation.objects.push({ id: 'receiver', stageId: 'foot-work', x: foot.x, y: foot.y });
  assert.deepEqual(updateCrewRegroup(state), [actor.id]);
  assert.equal(actor.vehicleId, null); assert.equal(buddy.vehicleId, vehicle.id);
  assert.equal(item.status, 'carried'); assert.equal(item.carrierId, actor.id);
});

test('bringing an approaching companion walks them around real cover and boards only after they reach the hull', () => {
  const game = arena({ crewTask: 'board' }), { state, actor, buddy, foot, fourth, vehicle } = game;
  state.stages[0].vehicleId = vehicle.id;
  Object.assign(buddy, { x: 900, y: 435 }); Object.assign(foot, { x: 1000, y: 600 }); Object.assign(fourth, { x: 1100, y: 650 });
  state.world.walls = [{ x: 650, y: 300, w: 70, h: 350 }];
  state.world.geometryRevision++; rebuildNavigationGrid(state);
  const status = getVehicleCrewStatus(state, actor.id), belongings = inventory(buddy);
  assert.equal(status.nearbyCompanion, null); assert.equal(status.boardingCompanion, buddy);
  const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'gunner', withCompanion: true });
  assert.equal(result.ok, true); assert.equal(result.companionId, null); assert.equal(result.pendingCompanionId, buddy.id);
  assert.equal(buddy.vehicleId, null); assert.ok(crewBoardTarget(state, buddy));
  let travelled = 0;
  for (let frame = 0; frame < 30 * 18 && buddy.vehicleId == null; frame++) {
    const before = { x: buddy.x, y: buddy.y }, separation = distance(buddy, vehicle);
    step(state, {}, 1 / 30);
    if (buddy.vehicleId == null) {
      const movement = distance(before, buddy); travelled += movement;
      assert.ok(movement < 6, 'the companion advances through regular walking, not a remote boarding teleport');
    } else assert.ok(separation <= 112, 'boarding waits for the real board range');
  }
  assert.equal(buddy.vehicleId, vehicle.id); assert.equal(buddy.vehicleSeat, 'driver');
  assert.ok(travelled > 400, 'the companion physically walks the detour around cover');
  assert.equal(crewBoardTarget(state, buddy), null); assert.deepEqual(inventory(buddy), belongings);
});

test('pending companion intent ends when the requesting human exits or a reconnect claim takes the candidate', () => {
  for (const change of ['exit', 'reserved', 'control', 'expire']) {
    const game = arena(), { state, actor, buddy, foot, fourth, vehicle } = game;
    Object.assign(buddy, { x: 900, y: 435 }); Object.assign(foot, { x: 1000, y: 600 }); Object.assign(fourth, { x: 1100, y: 650 });
    const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'gunner', withCompanion: true });
    assert.equal(result.pendingCompanionId, buddy.id);
    if (change === 'exit') assert.equal(requestVehicleAction(state, actor.id, { action: 'exit' }).ok, true);
    if (change === 'reserved') state.reservedHumanIds = [buddy.id];
    if (change === 'control') assert.equal(selectSquadMember(state, buddy.id), true);
    if (change === 'expire') state.time += 31;
    assert.equal(crewBoardTarget(state, buddy), null, change);
    updateCrewRegroup(state); assert.equal(buddy.vehicleId, null, change);
    assert.equal(vehicle.crew.driver, null, change);
  }
});

test('companion status and both immediate and delayed boarding exclude reconnect-reserved co-op actors', () => {
  for (const reservation of ['server', 'hydrated']) {
    const game = arena(), { state, actor, buddy, foot, vehicle } = game;
    setHumanPlayers(state, [actor.id]);
    if (reservation === 'server') state.reservedHumanIds = [actor.id, buddy.id];
    else state.multiplayer = { players: [{ actorId: actor.id, connected: true }, { actorId: buddy.id, connected: false }] };
    const status = getVehicleCrewStatus(state, actor.id);
    assert.equal(status.nearbyCompanion, null); assert.equal(status.boardingCompanion, foot);
    const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat: 'gunner', withCompanion: true });
    assert.equal(result.companionId, null); assert.equal(result.pendingCompanionId, foot.id);
    assert.equal(buddy.vehicleId, null); assert.equal(crewBoardTarget(state, buddy), null);
  }
});

test('crossing hull clearance is reciprocal at different headings so an approaching tank cannot pin a legal neighbor', () => {
  const { state, vehicle } = arena();
  for (const actor of state.squad) Object.assign(actor, { x: 200, y: 200 });
  Object.assign(vehicle, { x: 420.1047885484395, y: 609.205893794747, angle: -.010960325806683118 });
  const crossing = { ...vehicle, id: ++state.nextId, x: 500, y: 549.9333333333143, angle: -Math.PI / 2 };
  state.vehicles.push(crossing);
  // This is the exact relative pose that previously deadlocked Pine after
  // reboarding: the moving hull thought its pose legal and its neighbor did not.
  assert.equal(vehiclePoseClear(state, vehicle, vehicle), vehiclePoseClear(state, crossing, crossing));
  for (const angle of [-.04, -.01, 0, .01, .04, Math.PI / 4]) for (const separation of [78, 79, 80, 81, 82, 105]) {
    vehicle.angle = angle; crossing.x = vehicle.x + separation;
    assert.equal(vehiclePoseClear(state, vehicle, vehicle), vehiclePoseClear(state, crossing, crossing), `heading ${angle}, separation ${separation}`);
  }
  Object.assign(vehicle, { x: 500, y: 500, angle: 0 }); Object.assign(crossing, { x: 500, y: 560, angle: 0 });
  assert.equal(vehiclePoseClear(state, vehicle, vehicle), false, 'parallel hulls keep their full five-unit safety gap');
  crossing.y = 562;
  assert.equal(vehiclePoseClear(state, vehicle, vehicle), true, 'ordinary separated parallel hulls remain passable');
});
