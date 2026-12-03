import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, findPath, rebuildNavigationGrid, placePing, issueOrder, segmentRectEntry } from '../public/sim.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { cleanInput, PROTOCOL } from '../public/coop-protocol.mjs';
import { CoopStateHydrator } from '../public/coop-client.mjs';
import { CoopRooms } from '../server/rooms.mjs';
import { explainObjective } from '../public/guidance.mjs';
import { operationWork, updateOperations } from '../public/operations.mjs';

const missions = [15, 16, 17, 18];

function flatFarWorld() {
  const state = createGame({ mission: 15, seed: 41, difficulty: 'story' });
  assert.equal(state.missionIndex, 15, 'selects the actual new mission');
  for (const key of ['enemies', 'allies', 'civilians', 'survivors', 'vehicles', 'bullets', 'grenades']) state[key] = [];
  for (const key of ['walls', 'buildings', 'streetSolids', 'structuralSolids', 'navigationSolids', 'props']) state.world[key] = [];
  state.world.geometryRevision++;
  rebuildNavigationGrid(state);
  state.maxEnemies = 0;
  state.mission = { ...state.mission, requiredVehicleIds: [] };
  state.armorControl = { units: [] };
  state.convoyVehicleIds = [];
  state.story.opportunities = [];
  state.stages = [{ id: 'far-range', kind: 'rally', x: 400, y: 400, radius: 20, duration: 1e8, title: 'Far range', description: '' }];
  state.stageIndex = 0;
  state.operation = { items: [], objects: [], completed: [], observed: [] };
  state.squad.forEach((actor, index) => Object.assign(actor, { x: 4200 - index * 60, y: 3280 + index * 60, cooldown: 0, path: [], pathTimer: 0 }));
  state.order = { type: 'hold', x: 4050, y: 3450 };
  return state;
}

test('far-side infantry, bullets, smoke and squad orders use the full battlefield', () => {
  const state = flatFarWorld(), actor = state.squad[0];
  const start = actor.x;
  step(state, { moveX: 1, aimX: 4650, aimY: 3280, fire: true }, 1 / 30);
  assert.ok(actor.x > start, 'movement works beyond the old east/south boundaries');
  assert.ok(state.bullets.some(bullet => bullet.owner === actor.id && bullet.x > 4200 && bullet.y > 1900), 'actual rifle projectile survives the old bounds');
  step(state, { smoke: true, aimX: 4590, aimY: 3280 }, 1 / 30);
  assert.ok(state.smokes.some(smoke => smoke.x > 4200 && smoke.y > 1900), 'smoke cover appears beyond the old boundary');
  step(state, { frag: true, aimX: 4590, aimY: 3280 }, 1 / 30);
  const grenade = state.grenades.find(item => item.owner === actor.id);
  assert.ok(grenade, 'hand grenade throws from the far battlefield');
  assert.ok(grenade.targetX > 4200 && grenade.targetY > 1900, 'throw target remains near the shooter');
  assert.equal(placePing(state, { x: 4620, y: 3560 }), true);
  assert.equal(issueOrder(state, 'move', { x: 4620, y: 3560 }), true);
  assert.equal(state.order.x, 4620);
  assert.equal(placePing(state, { x: state.world.width + 1, y: 3560 }), false);
});

test('large-grid paths route around far-side obstacles and rebuild after geometry changes', () => {
  const state = flatFarWorld();
  const wall = { id: 'far-wall', x: 4370, y: 3020, w: 45, h: 500, kind: 'perimeter', material: 'stone' };
  state.world.structuralSolids = [wall];
  state.world.geometryRevision++;
  rebuildNavigationGrid(state);
  const from = { x: 4220, y: 3280 }, to = { x: 4590, y: 3280 };
  const route = findPath(state, from, to);
  assert.ok(route.length > 1, 'the expanded navigation grid resolves a real detour');
  let previous = from;
  for (const next of route) {
    assert.ok(getMovementSolids(state.world).every(solid => !Number.isFinite(segmentRectEntry(previous, next, solid, 13))), 'every segment clears the physical wall');
    previous = next;
  }
  assert.deepEqual(route.at(-1), to);
  state.world.structuralSolids = [];
  state.world.geometryRevision++;
  rebuildNavigationGrid(state);
  assert.deepEqual(findPath(state, from, to), [to], 'removing the obstacle invalidates the old edge result');
});

test('network sanitization retains far-world aims and individual throwable targets while rejecting nonfinite input', () => {
  const input = cleanInput({ aimX: 4650, aimY: 3550, throwAimX: 4480, throwAimY: 3450,
    throwTargets: { frag: { x: 4520, y: 3500 }, rocket: { x: 4700, y: 3350 } } });
  assert.equal(input.aimX, 4650); assert.equal(input.aimY, 3550);
  assert.deepEqual(input.throwTargets.frag, { x: 4520, y: 3500 });
  assert.deepEqual(input.throwTargets.rocket, { x: 4700, y: 3350 });
  assert.equal(input.throwAimX, 4480); assert.equal(input.throwAimY, 3450);
  const unsafe = cleanInput({ aimX: Infinity, aimY: 1e30, throwTargets: { frag: { x: NaN, y: 3000 } } });
  assert.equal(unsafe.aimX, null); assert.equal(unsafe.aimY, 9600);
  assert.equal(unsafe.throwTargets.frag, undefined);
});

class Peer {
  messages = []; bufferedAmount = 0;
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw() { return true; }
  close() {}
  get session() { return this.messages.find(packet => packet.type === 'joined')?.session; }
}

test('every large battlefield reconstructs identical geometry through authoritative co-op snapshots', () => {
  for (const mission of missions) {
    const rooms = new CoopRooms({ seed: () => 93 }), host = new Peer();
    rooms.handle(host, { type: 'create', protocol: PROTOCOL, name: 'Map check', mission, difficulty: 'story' });
    assert.ok(host.session, `mission ${mission} accepted by the authority`);
    const room = rooms.rooms.get(host.session.code), state = room.game;
    const tank = state.vehicles.find(vehicle => vehicle.crewEnabled && vehicle.kind === 'tank');
    assert.ok(tank);
    tank.cannonReload = 4.25;
    const packet = rooms.snapshotFor(room, room.players[0]);
    const hydrator = new CoopStateHydrator(), local = hydrator.apply(packet, host.session.playerId).game;
    assert.equal(local.world.width, 4800); assert.equal(local.world.height, 3800);
    assert.deepEqual(local.world.terrain, state.world.terrain);
    assert.deepEqual(local.world.structuralSolids, state.world.structuralSolids);
    assert.deepEqual(local.grid, state.grid);
    assert.equal(local.vehicles.find(vehicle => vehicle.id === tank.id).cannonReload, 4.25);
    assert.equal('armorControl' in local, false, 'private patrol targets stay on the server');
    const originalWorld = local.world;
    hydrator.apply(rooms.snapshotFor(room, room.players[0]), host.session.playerId);
    assert.equal(hydrator.game.world, originalWorld, 'ordinary snapshots reuse the cached map');
  }
});

test('tank instructions describe the actual mounted vehicle without changing the APC guide', () => {
  const objective = { crewTask: 'drive', vehicleKind: 'tank', kind: 'rally', title: 'Take the crossing' };
  assert.match(explainObjective(objective), /Drive the tank/);
  assert.match(explainObjective({ ...objective, vehicleKind: 'apc' }), /Drive the APC/);
});

test('Pine Line cannot extract without the living treated forester physically present', () => {
  const state = createGame({ mission: 16, seed: 41, difficulty: 'story' });
  const phase = state.stages.at(-1), forester = state.survivors.find(actor => actor.name === 'Forester');
  const tank = state.vehicles.find(vehicle => vehicle.crewEnabled);
  assert.ok(forester, 'the authored rescue supplies the required person');
  state.stageIndex = state.stages.length - 1;
  state.phaseTime = 0;
  Object.assign(tank, { x: phase.x, y: phase.y, speed: 0 });
  for (const actor of state.squad) Object.assign(actor, { x: phase.x, y: phase.y, alive: true, downed: false });
  Object.assign(forester, { alive: true, downed: false, stabilized: true, missionWait: false, x: phase.x - phase.radius - 100, y: phase.y });
  let advances = 0;
  const hooks = { advance: () => { advances++; } };
  operationWork(state, {}, phase.duration + 1, hooks);
  assert.equal(advances, 0, 'tank and squad arrival cannot abandon a living escort');
  assert.match(state.operation.crewPrompt, /People 0\/1/);
  forester.x = phase.x;
  operationWork(state, {}, phase.duration + 1, hooks);
  assert.equal(advances, 1, 'the treated escort must actually arrive');
  forester.alive = false;
  updateOperations(state, 1 / 30, {});
  assert.equal(state.status, 'lost');
  assert.match(state.endReason, /Forester could not be brought to safety/);
});

test('extraction progress separates the tank marker from squad arrival and counts mounted soldiers', () => {
  const state = createGame({ mission: 15, seed: 41, difficulty: 'story' });
  const phase = state.stages.at(-1), tank = state.vehicles.find(vehicle => vehicle.crewEnabled);
  state.stageIndex = state.stages.length - 1;
  state.phaseTime = 0;
  Object.assign(tank, { x: phase.x + phase.vehicleRadius + 5, y: phase.y, speed: 0 });
  for (const actor of state.squad) Object.assign(actor, { x: phase.x, y: phase.y, alive: true, downed: false });
  for (const [index, seat] of ['driver', 'gunner'].entries()) {
    const actor = state.squad[index];
    tank.crew[seat] = actor.id;
    Object.assign(actor, { vehicleId: tank.id, vehicleSeat: seat, x: tank.x, y: tank.y });
  }
  let advances = 0;
  const hooks = { advance: () => { advances++; } };
  operationWork(state, {}, 0.1, hooks);
  assert.match(state.operation.crewPrompt, /Tank must move closer to pickup/);
  assert.match(state.operation.crewPrompt, /Squad 4\/4 · 2 counted aboard/);
  assert.equal(advances, 0, 'squad arrival does not bypass the vehicle arrival marker');

  tank.x = phase.x;
  state.squad[0].x = state.squad[1].x = tank.x;
  const missing = state.squad[3];
  missing.x = phase.x + phase.radius + 40;
  operationWork(state, {}, 0.1, hooks);
  assert.match(state.operation.crewPrompt, /Tank at pickup · Squad 3\/4 · 2 counted aboard/);
  assert.ok(state.operation.crewPrompt.includes(`Waiting: ${missing.name}`), 'the player can identify the absent infantry soldier');
  assert.equal(advances, 0);

  missing.x = phase.x;
  operationWork(state, {}, phase.duration + 0.1, hooks);
  assert.equal(advances, 1, 'the complete squad can extract with the original crew still aboard');
  assert.equal(state.squad.filter(actor => actor.vehicleId === tank.id).length, 2);
});
