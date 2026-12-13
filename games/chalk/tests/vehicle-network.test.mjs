import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopRooms } from '../server/rooms.mjs';
import { PROTOCOL, cleanInput, cleanVehicleAction } from '../public/coop-protocol.mjs';
import { SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { applyVehicleProfile, getVehicleProfile, vehicleSeats } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation, vehicleOperationPermissions } from '../public/vehicle-operation.mjs';
import { initializeTankDamage } from '../public/tank-damage.mjs';
import { deployVehicleFlare } from '../public/vehicle-recon.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';

class Peer {
  messages = []; states = []; bufferedAmount = 0; decoder = new SnapshotDeltaDecoder();
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw(raw) { const packet = this.decoder.decode(JSON.parse(raw)); assert.ok(packet); this.states.push(packet); return true; }
  close() {}
  get session() { return this.messages.find(packet => packet.type === 'joined')?.session; }
  get latest() { return this.states.at(-1); }
  get result() { return this.messages.at(-1); }
}

function setup({ difficulty = 'hardcore', vehicleClass = 'medium' } = {}) {
  let now = 100000, serial = 0;
  const rooms = new CoopRooms({ now: () => now }), host = new Peer();
  const config = { playMode: 'versus', humansPerTeam: 4, aiFill: false, seed: 66, mapSeed: 144, mapSize: 1800,
    alliedSquads: 0, enemySquads: 0, civilians: false, dynamicEvents: false, vehicles: false,
    vehicleDifficulty: difficulty, gameType: 'sectors', fogOfWar: true, artillery: false, timeLimit: 0, scoreLimit: 300 };
  rooms.handle(host, { type: 'create', protocol: PROTOCOL, name: 'Driver', team: 'blue', scenario: config });
  const room = rooms.rooms.get(host.session.code);
  const join = (team, name) => { const peer = new Peer(); rooms.handle(peer, { type: 'join', protocol: PROTOCOL, code: room.code, team, name }); assert.ok(peer.session); return peer; };
  const gunner = join('blue', 'Gunner'), spotter = join('blue', 'Spotter'), opponent = join('red', 'Other team');
  const command = (peer, type, args = {}) => {
    const packet = { type, id: `vehicle-net-${++serial}`, epoch: room.epoch, ...args };
    rooms.handle(peer, packet); return packet;
  };
  command(host, 'start');
  const state = room.game;
  for (const key of ['walls', 'buildings', 'streetSolids', 'navigationSolids', 'structuralSolids', 'props']) state.world[key] = [];
  state.world.geometryRevision++; rebuildNavigationGrid(state);
  state.allies = []; state.civilians = []; state.enemies = []; state.smokes = [];
  for (const actor of state.squad) {
    Object.assign(actor, { x: actor.faction === 'blue' ? 400 : 1550, y: 400, angle: 0, path: [], moving: false, vehicleId: null, vehicleSeat: null, suppression: 0 });
  }
  const vehicle = { id: ++state.nextId, faction: 'blue', team: 'ally', x: 400, y: 400, angle: 0, turretAngle: 0,
    hp: 1, crewEnabled: true, collidable: true, active: true, holdPosition: true, wreck: false, destroyed: false, disabled: false };
  applyVehicleProfile(vehicle, `blue-${vehicleClass}`);
  vehicle.crew = Object.fromEntries(vehicleSeats(vehicle).map(seat => [seat, null]));
  initializeTankDamage(vehicle); initializeVehicleOperation(vehicle, { difficulty }); state.vehicles = [vehicle];
  const actorFor = peer => state.squad[room.players.find(player => player.id === peer.session.playerId).slot];
  const board = (peer, seat) => { command(peer, 'vehicle_action', { action: 'board', vehicleId: vehicle.id, seat }); assert.equal(peer.result.ok, true, peer.result.reason); };
  const snapshot = peer => rooms.snapshotFor(room, room.players.find(player => player.id === peer.session.playerId));
  const advance = seconds => { for (let i = 0; i < Math.ceil(seconds * 30); i++) { now += 1000 / 30; rooms.step(1 / 30); } };
  return { rooms, room, state, host, gunner, spotter, opponent, vehicle, command, actorFor, board, snapshot, advance };
}

test('vehicle wire input accepts bounded intent and rejects forged ownership or arbitrary drivetrain state', () => {
  assert.ok(PROTOCOL >= 18);
  assert.deepEqual(cleanVehicleAction({ action: 'ammo', ammoType: 'smoke', vehicleId: 12, inventory: { SMOKE: 999 }, chamberedAmmo: 'AP' }),
    { action: 'ammo', vehicleId: 12, ammoType: 'SMOKE' });
  assert.deepEqual(cleanVehicleAction({ action: 'gear_up', targetGear: 99, speed: 999, engineRunning: true }), { action: 'gear_up' });
  assert.deepEqual(cleanVehicleAction({ action: 'board', vehicleId: 12, seat: 'passenger8' }), { action: 'board', vehicleId: 12, seat: 'passenger8' });
  for (const invalid of [{ action: 'engine', actorId: 2 }, { action: 'load', vehicleId: Infinity },
    { action: 'gear_up', vehicleId: '12' }, { action: 'ammo', ammoType: 'NUKE' }, { action: 'board', seat: 'passenger9' }]) assert.equal(cleanVehicleAction(invalid), null);
  const input = cleanInput({ vehicleThrottle: 99, vehicleSteer: -99, engineRunning: true, gear: 5, actorId: 7, inventory: { AP: 999 } });
  assert.equal(input.vehicleThrottle, 1); assert.equal(input.vehicleSteer, -1);
  for (const key of ['actorId', 'engineRunning', 'gear', 'inventory']) assert.equal(key in input, false);
  const malformed = cleanInput({ vehicleThrottle: NaN, vehicleSteer: Infinity });
  assert.equal('vehicleThrottle' in malformed, false); assert.equal('vehicleSteer' in malformed, false);
});

test('authenticated rooms enforce seat roles and team ownership; engine commands do not reset crew epoch', () => {
  const t = setup(); t.board(t.host, 'driver'); t.board(t.gunner, 'gunner'); t.board(t.spotter, 'spotter');
  const epoch = t.room.epoch;
  t.command(t.host, 'vehicle_action', { action: 'engine', vehicleId: t.vehicle.id, actorId: t.actorFor(t.gunner).id });
  assert.equal(t.host.result.ok, false); assert.equal(t.vehicle.operation.engineStartRemaining, 0);
  t.command(t.opponent, 'vehicle_action', { action: 'engine', vehicleId: t.vehicle.id }); assert.equal(t.opponent.result.ok, false);
  t.command(t.gunner, 'vehicle_action', { action: 'engine' }); assert.equal(t.gunner.result.ok, false);
  t.command(t.host, 'vehicle_action', { action: 'load' }); assert.equal(t.host.result.ok, false);
  t.command(t.spotter, 'vehicle_action', { action: 'ammo', ammoType: 'HE' }); assert.equal(t.spotter.result.ok, false);
  const packet = t.command(t.host, 'vehicle_action', { action: 'engine' });
  assert.equal(t.host.result.ok, true); assert.ok(t.vehicle.operation.engineStartRemaining > 0); assert.equal(t.room.epoch, epoch);
  const remaining = t.vehicle.operation.engineStartRemaining;
  t.rooms.handle(t.host, packet); assert.equal(t.host.result.ok, true); assert.equal(t.vehicle.operation.engineStartRemaining, remaining);
  assert.equal(t.room.epoch, epoch, 'retrying an engine start cannot change crew authority');
});

test('repeated network loading and unloading commands conserve rounds and require completed transitions', () => {
  const t = setup(); t.board(t.gunner, 'gunner');
  const profile = getVehicleProfile(t.vehicle), epoch = t.room.epoch;
  const packet = t.command(t.gunner, 'vehicle_action', { action: 'load' });
  assert.equal(t.gunner.result.ok, true); assert.equal(t.vehicle.operation.inventory.AP, profile.ammo.AP - 1);
  t.rooms.handle(t.gunner, packet); assert.equal(t.gunner.result.ok, true);
  assert.equal(t.vehicle.operation.inventory.AP, profile.ammo.AP - 1);
  t.command(t.gunner, 'vehicle_action', { action: 'load' }); assert.equal(t.gunner.result.ok, false);
  t.command(t.gunner, 'vehicle_action', { action: 'unload' }); assert.equal(t.gunner.result.ok, false);
  assert.equal(t.room.epoch, epoch);
  t.advance(profile.reloadSeconds + Math.max(0, t.actorFor(t.gunner).vehicleReadyAt - t.state.time) + .2);
  assert.equal(t.vehicle.operation.chamberedAmmo, 'AP');
  t.command(t.gunner, 'vehicle_action', { action: 'ammo', ammoType: 'HE' }); assert.equal(t.gunner.result.ok, true);
  assert.equal(t.vehicle.operation.chamberedAmmo, 'AP', 'selection cannot transmute the chambered shell');
  const unload = t.command(t.gunner, 'vehicle_action', { action: 'unload' }); assert.equal(t.gunner.result.ok, true);
  t.rooms.handle(t.gunner, unload); t.advance(profile.unloadSeconds + .2);
  assert.equal(t.vehicle.operation.chamberedAmmo, null); assert.equal(t.vehicle.operation.inventory.AP, profile.ammo.AP);
  assert.equal(t.vehicle.operation.inventory.HE, profile.ammo.HE);
});

test('network shifting advances one gear at a time and retries cannot skip shift delay', () => {
  const t = setup(); t.board(t.host, 'driver');
  const profile = getVehicleProfile(t.vehicle), epoch = t.room.epoch;
  const first = t.command(t.host, 'vehicle_action', { action: 'gear_up', targetGear: 99 });
  assert.equal(t.host.result.ok, true); assert.equal(t.vehicle.operation.gear, 0); assert.equal(t.vehicle.operation.targetGear, 1);
  const remaining = t.vehicle.operation.shiftRemaining;
  t.rooms.handle(t.host, first); assert.equal(t.vehicle.operation.shiftRemaining, remaining);
  t.command(t.host, 'vehicle_action', { action: 'gear_up' }); assert.equal(t.host.result.ok, false);
  assert.equal(t.vehicle.operation.targetGear, 1); assert.equal(t.room.epoch, epoch);
  t.advance(profile.shiftSeconds + .1); assert.equal(t.vehicle.operation.gear, 1);
  t.command(t.host, 'vehicle_action', { action: 'gear_up' }); assert.equal(t.host.result.ok, true);
  assert.equal(t.vehicle.operation.gear, 1); assert.equal(t.vehicle.operation.targetGear, 2);
});

test('Basic assistance cannot take another human or reconnect-reserved gunner station', () => {
  const t = setup({ difficulty: 'basic' }); t.board(t.host, 'driver'); t.board(t.gunner, 'gunner');
  const driver = t.actorFor(t.host), gunner = t.actorFor(t.gunner);
  assert.equal(vehicleOperationPermissions(t.state, t.vehicle, driver).canFire, false);
  t.command(t.host, 'vehicle_action', { action: 'load' }); assert.equal(t.host.result.ok, false);
  t.rooms.disconnect(t.gunner);
  assert.ok(t.state.reservedHumanIds.includes(gunner.id)); assert.equal(gunner.human, false);
  assert.equal(vehicleOperationPermissions(t.state, t.vehicle, driver).canFire, false);
  t.command(t.host, 'vehicle_action', { action: 'seat', seat: 'gunner' }); assert.equal(t.host.result.ok, false);
  t.command(t.host, 'vehicle_action', { action: 'load' }); assert.equal(t.host.result.ok, false);
  assert.equal(t.vehicle.crew.gunner, gunner.id);
  const resumed = new Peer(); t.rooms.handle(resumed, { type: 'resume', protocol: PROTOCOL, ...t.gunner.session });
  assert.ok(resumed.session); assert.equal(resumed.latest.actorId, gunner.id); assert.equal(t.vehicle.crew.gunner, gunner.id);
});

for (const ammoType of ['SMOKE', 'FLARE']) test(`${ammoType} fired through network input consumes one round without explosive health damage`, () => {
  const t = setup({ vehicleClass: 'recon' }); t.board(t.gunner, 'gunner');
  const target = t.actorFor(t.opponent), profile = getVehicleProfile(t.vehicle);
  Object.assign(target, { x: 600, y: 400 });
  const beforeHp = target.hp, beforeRounds = t.vehicle.operation.inventory[ammoType];
  t.command(t.gunner, 'vehicle_action', { action: 'ammo', ammoType }); assert.equal(t.gunner.result.ok, true);
  t.command(t.gunner, 'vehicle_action', { action: 'load' }); assert.equal(t.gunner.result.ok, true);
  t.advance(profile.reloadSeconds + Math.max(0, t.actorFor(t.gunner).vehicleReadyAt - t.state.time) + .2);
  assert.equal(t.vehicle.operation.chamberedAmmo, ammoType);
  t.rooms.handle(t.gunner, { type: 'input', epoch: t.room.epoch, seq: 1, input: { fire: false, aimX: target.x, aimY: target.y } });
  t.advance(.05);
  t.rooms.handle(t.gunner, { type: 'input', epoch: t.room.epoch, seq: 2, input: { fire: true, aimX: target.x, aimY: target.y } });
  t.advance(.8);
  assert.equal(target.hp, beforeHp); assert.equal(target.downed, false);
  assert.equal(t.vehicle.operation.chamberedAmmo, null);
  assert.equal(t.vehicle.operation.inventory[ammoType], beforeRounds - 1);
  if (ammoType === 'SMOKE') assert.ok(t.state.smokes.some(smoke => Math.hypot(smoke.x - target.x, smoke.y - target.y) < 40));
  else assert.equal(t.state.vehicleRecon?.flares.length, 1);
});

test('driver, gunner and spotter receive different sight packets instead of a union of crew vision', () => {
  const t = setup(); t.board(t.host, 'driver'); t.board(t.gunner, 'gunner'); t.board(t.spotter, 'spotter');
  t.vehicle.angle = 0; t.vehicle.turretAngle = -Math.PI / 2; t.vehicle.operation.spotterAngle = Math.PI;
  const enemies = t.state.squad.filter(actor => actor.faction === 'red');
  [[650, 400], [400, 150], [180, 400], [1550, 1300]].forEach(([x, y], index) => Object.assign(enemies[index], { x, y, alive: true, active: true, downed: false, hp: 100 }));
  const ids = peer => t.snapshot(peer).state.enemies.map(actor => actor.id);
  const driver = ids(t.host), gunner = ids(t.gunner), spotter = ids(t.spotter);
  assert.ok(driver.includes(enemies[0].id)); assert.ok(!driver.includes(enemies[1].id)); assert.ok(!driver.includes(enemies[2].id));
  assert.ok(gunner.includes(enemies[1].id)); assert.ok(!gunner.includes(enemies[0].id)); assert.ok(!gunner.includes(enemies[2].id));
  assert.ok(spotter.includes(enemies[0].id)); assert.ok(spotter.includes(enemies[1].id)); assert.ok(spotter.includes(enemies[2].id));
  for (const peer of [t.host, t.gunner, t.spotter]) {
    const packet = t.snapshot(peer);
    assert.equal('reservedHumanIds' in packet.state, false);
    assert.equal('vehicleRecon' in packet.state, false, 'only sanitized team recon belongs in scenarioState');
  }
});

test('a Hardcore APC passenger receives neither direct contacts nor flare snapshot dots', () => {
  const t = setup({ vehicleClass: 'apc' }); t.board(t.host, 'passenger1'); t.board(t.gunner, 'gunner'); t.board(t.spotter, 'spotter');
  const enemies = t.state.squad.filter(actor => actor.faction === 'red');
  Object.assign(enemies[0], { x: 650, y: 400, alive: true, active: true, hp: 100 });
  Object.assign(enemies[1], { x: 650, y: 600, alive: true, active: true, hp: 100 });
  t.state.world.buildings.push({ id: 1000, x: 600, y: 550, w: 150, h: 150, enterable: true });
  deployVehicleFlare(t.state, { x: 650, y: 450 }, { faction: 'blue', owner: t.vehicle.id });
  const passenger = t.snapshot(t.host).state;
  assert.equal(passenger.enemies.length, 0); assert.equal(passenger.civilians.length, 0);
  assert.deepEqual(passenger.scenarioState.vehicleRecon, { flares: [], contacts: [] });
  assert.ok(t.snapshot(t.spotter).state.scenarioState.vehicleRecon.contacts.length > 0);
});
