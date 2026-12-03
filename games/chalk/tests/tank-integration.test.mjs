import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, rebuildNavigationGrid, requestVehicleAction, getMissionInteraction, setHumanPlayers, combatLOS } from '../public/sim.mjs';
import { initializeArmoredVehicles, pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { tankCapabilities, tankRepairPlan } from '../public/tank-damage.mjs';
import { observerVisionRange, squadCanSeePoint, sightPolygon } from '../public/visibility.mjs';
import { CoopRooms } from '../server/rooms.mjs';
import { CoopStateHydrator } from '../public/coop-client.mjs';
import { PROTOCOL } from '../public/coop-protocol.mjs';

function arena(existing, extra = {}) {
  const state = existing || createGame({ mission: 0, seed: 81 });
  state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
  state.maxEnemies = 0; state.spawnTimer = 1e9; state.convoyVehicleIds = [];
  Object.assign(state.world, { walls: [], buildings: [], streetSolids: [], structuralSolids: [], navigationSolids: [], props: [] });
  state.world.geometryRevision++; rebuildNavigationGrid(state); state.story.opportunities = [];
  state.stages = [{ id: 'field', kind: 'interact', title: 'Field task', description: '', x: 1900, y: 1500, radius: 55, duration: 1e6, action: 'activate' }];
  state.stageIndex = 0; state.stageCount = 1; state.phaseTime = 0;
  state.operation = { version: 1, items: [], objects: [], completed: [], observed: [], transmission: null, crewPrompt: null };
  for (const [i, person] of state.squad.entries()) Object.assign(person, { x: 100 + i * 40, y: 800, angle: 0, cooldown: 0, vehicleId: null, vehicleSeat: null });
  const vehicle = { id: ++state.nextId, kind: 'tank', armorKey: 'damage-test', name: 'Test tank', team: 'ally', x: 500, y: 500,
    angle: 0, turretAngle: 0, hp: 2000, maxHp: 2000, mobility: 100, crewEnabled: true, directionalArmor: true,
    ammo: { cannon: 8, mg: 32 }, ...extra };
  state.vehicles = [vehicle]; delete state.armorControl; initializeArmoredVehicles(state);
  state.order = { type: 'hold', x: 100, y: 800, label: 'Hold' };
  return { state, vehicle, player: state.squad[0], buddy: state.squad[1] };
}
function run(state, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds * 30) && state.status === 'playing'; i++) step(state, input, 1 / 30);
}
// Real swept shells enter from beyond the hull; damage/effects happen only on
// collision in step(), including the front/side/rear armor factors.
function shell(state, vehicle, localX, localY, amount = 145) {
  const front = Math.abs(localX) >= 47, dx = front ? Math.sign(localX) : 0, dy = front ? 0 : Math.sign(localY);
  const x = vehicle.x + localX + dx * 12, y = vehicle.y + localY + dy * 12;
  state.bullets.push({ id: ++state.nextId, owner: 999999, team: 'enemy', weapon: 'tank-cannon', x, y, px: x, py: y,
    vx: -dx * 1150, vy: -dy * 1150, damage: amount, blastRadius: 112, ttl: 1, rangeRemaining: 1000, firedAt: state.time });
  step(state, {}, .05);
}
function board({ state, player, buddy, vehicle }) {
  Object.assign(player, { x: 480, y: 565 }); Object.assign(buddy, { x: 480, y: 435 });
  assert.equal(requestVehicleAction(state, player.id, { action: 'board', vehicleId: vehicle.id, seat: 'gunner', withCompanion: true }).ok, true);
}

test('real shells create distinct component events and functional faults for both teams', () => {
  for (const team of ['ally', 'enemy']) for (const scenario of [
    { x: 34, y: -28, amount: 170, component: 'leftTrack', failed: 'canMove', intact: 'canFireCannon' },
    { x: 47, y: 0, amount: 230, component: 'gun', failed: 'canFireCannon', intact: 'canMove' },
    { x: 10, y: 28, amount: 160, component: 'turret', failed: 'canTraverse', intact: 'canFireCannon' },
  ]) {
    const { state, vehicle } = arena(null, { team });
    shell(state, vehicle, scenario.x, scenario.y, scenario.amount);
    assert.equal(vehicle.tankDamage.components[scenario.component], 0);
    assert.equal(tankCapabilities(vehicle)[scenario.failed], false);
    assert.equal(tankCapabilities(vehicle)[scenario.intact], true);
    const event = state.effects.find(effect => effect.tankEventType === 'component-failed' && effect.component === scenario.component);
    assert.ok(event); assert.equal(event.type, 'tank-damage'); assert.equal(event.vehicleId, vehicle.id);
    assert.match(event.eventId, /^tank:/); assert.equal('blast' in event, false);
    assert.ok(state.soundEvents.some(sound => sound.type === 'tank_damage' && sound.tankEventId === event.eventId));
    assert.equal(vehicle.wreck, false);
  }
});

test('shattered mounted optics constrain authority, stale contact checks and the fog polygon while foot observers retain real sight', () => {
  const game = arena(), { state, vehicle, player, buddy } = game; board(game);
  for (const person of state.squad.slice(2)) person.alive = false;
  const point = { x: 780, y: 500 };
  const before = observerVisionRange(state, player, point); assert.equal(squadCanSeePoint(state, point), true);
  shell(state, vehicle, 47, -12, 145);
  assert.equal(vehicle.tankDamage.components.optics, 0);
  assert.ok(observerVisionRange(state, player, point) < before / 4);
  assert.equal(combatLOS(state, player, point), false);
  assert.equal(squadCanSeePoint(state, point, { ignoreRange: true }), false, 'old visible contacts cannot bypass a destroyed lens');
  const distant = state.squad[2]; Object.assign(distant, { alive: true, x: 2200, y: 500 });
  assert.equal(squadCanSeePoint(state, point, { ignoreRange: true }), false, 'a distant foot observer cannot launder an old contact outside their actual sight');
  const polygon = sightPolygon(state, player);
  assert.ok(polygon.points.every(p => Math.hypot(p.x - player.x, p.y - player.y) <= observerVisionRange(state, player, p) + .1));
  assert.equal(requestVehicleAction(state, player.id, { action: 'exit', vehicleId: vehicle.id }).ok, true);
  assert.equal(squadCanSeePoint(state, point), true, 'an actual dismounted observer shares their independent sight');
  assert.equal(buddy.vehicleId, vehicle.id);
});

test('Aid extinguishes first, then repairs exactly one component without replenishing hull or ammunition', () => {
  const { state, vehicle, player } = arena();
  shell(state, vehicle, -47, 0, 145);
  assert.equal(vehicle.tankDamage.fire, 'burning');
  Object.assign(player, { x: 500, y: 570 });
  const hp = vehicle.hp, ammo = { ...vehicle.ammo }, interaction = getMissionInteraction(state, player.id);
  assert.equal(interaction.component, 'fire'); assert.match(interaction.label, /Extinguish/);
  assert.equal(interaction.duration, 4); assert.match(interaction.detail, /4 seconds/);
  run(state, 4.05, { interact: true });
  assert.equal(vehicle.tankDamage.fire, 'none'); assert.equal(vehicle.tankDamage.components.engine, 0);
  assert.equal(vehicle.hp, hp); assert.deepEqual(vehicle.ammo, ammo);
  assert.equal(tankRepairPlan(vehicle).component, 'engine');
  run(state, 5.8, { interact: true }); assert.equal(vehicle.tankDamage.components.engine, 0, 'extinguishing progress does not carry into engine repair');
  run(state, .3, { interact: true }); assert.equal(vehicle.tankDamage.components.engine, 100);
  assert.equal(vehicle.hp, hp); assert.deepEqual(vehicle.ammo, ammo);
  assert.ok(state.radio.some(message => /engine repaired/.test(message.text)));
});

test('unowned AI physically bail out of a burning hull and clear its blast area while human and reserved seats retain control', () => {
  for (const reserved of [false, true]) {
    const game = arena(), { state, vehicle, player, buddy } = game; board(game);
    if (reserved) { setHumanPlayers(state, [player.id]); state.reservedHumanIds = [buddy.id]; }
    shell(state, vehicle, -47, 0, 145); step(state, {}, 1 / 30);
    assert.equal(player.vehicleId, vehicle.id, 'fire warns the human without moving their soldier');
    if (reserved) assert.equal(buddy.vehicleId, vehicle.id, 'a disconnected human retains their station during grace');
    else {
      assert.equal(buddy.vehicleId, null);
      const start = { x: buddy.x, y: buddy.y };
      assert.equal(pointBlockedByVehicle(state, buddy.x, buddy.y, buddy.radius), false);
      run(state, 2.5);
      assert.ok(Math.hypot(buddy.x - vehicle.x, buddy.y - vehicle.y) > 170, 'AI walks out of the ammunition danger area');
      assert.ok(Math.hypot(buddy.x - start.x, buddy.y - start.y) > 100);
      assert.equal(pointBlockedByVehicle(state, buddy.x, buddy.y, buddy.radius), false);
    }
  }
});

test('delayed cookoff consumes finite rounds, damages exposed actors and preserves physical wall cover', () => {
  const { state, vehicle, player, buddy } = arena();
  shell(state, vehicle, -47, 0, 145);
  const ammo = { ...vehicle.ammo };
  assert.equal(vehicle.wreck, false); assert.equal(vehicle.tankDamage.fire, 'burning');
  Object.assign(player, { x: 500, y: 555 }); Object.assign(buddy, { x: 500, y: 445 });
  for (const person of state.squad.slice(2)) person.alive = false;
  setHumanPlayers(state, [player.id, buddy.id]);
  state.world.walls = [{ id: 'shield', x: 465, y: 458, w: 70, h: 5 }];
  state.world.geometryRevision++; rebuildNavigationGrid(state);
  const hp = player.hp, shieldedHp = buddy.hp, events = new Map();
  for (let i = 0; i < 13 * 30; i++) {
    step(state, {}, 1 / 30);
    for (const event of state.soundEvents.filter(e => e.type === 'tank_damage')) events.set(event.tankEventId, event);
  }
  assert.equal(vehicle.wreck, true); assert.equal(vehicle.tankDamage.destruction, 'cookoff');
  assert.equal(vehicle.tankDamage.fire, 'burned-out');
  assert.deepEqual(vehicle.ammo, { cannon: 0, mg: 0 }); assert.ok(ammo.cannon > 0);
  assert.equal([...events.values()].filter(e => e.tankEventType === 'cookoff-started').length, 1);
  assert.equal([...events.values()].filter(e => e.tankEventType === 'cookoff-burst').length, 4);
  assert.ok(player.hp < hp, 'secondary bursts cause actual injury outside their own wreck');
  assert.equal(buddy.hp, shieldedHp, 'a wall remains cover against every secondary burst');
  assert.equal(state.soundEvents.some(e => e.type === 'explosion'), false, 'cookoff is not a repeated generic explosion');
});

test('direct ammunition detonation and inert hull loss have different event histories and collateral', () => {
  for (const loaded of [true, false]) {
    const { state, vehicle, player } = arena(null, { ammo: { cannon: loaded ? 6 : 0, mg: 0 } });
    Object.assign(player, { x: 390, y: 500 }); const hp = player.hp;
    shell(state, vehicle, 0, 28, 250);
    if (loaded) {
      assert.equal(vehicle.tankDamage.destruction, 'ammo-detonation'); assert.equal(vehicle.wreck, true);
      assert.ok(player.hp < hp, 'the ammunition blast reaches beyond the original shell radius');
      assert.equal(state.soundEvents.filter(e => e.tankEventType === 'ammo-detonation').length, 1);
    } else {
      assert.equal(vehicle.wreck, false); assert.equal(player.hp, hp);
      vehicle.hp = 5; shell(state, vehicle, 47, 0, 145);
      assert.equal(vehicle.tankDamage.destruction, 'hull'); assert.equal(vehicle.wreck, true);
      assert.equal(state.soundEvents.some(e => e.tankEventType === 'ammo-detonation'), false);
      assert.ok(state.effects.some(e => e.tankEventType === 'hull-destroyed'));
    }
  }
});

test('co-op snapshots and reconstruction retain public faults and stable event IDs without private cookoff schedules', () => {
  const rooms = new CoopRooms({ seed: () => 81 }), peer = { bufferedAmount: 0, send: () => true, sendRaw: () => true };
  rooms.handle(peer, { type: 'create', protocol: PROTOCOL, name: 'Host', mission: 0, difficulty: 'standard' });
  const room = rooms.rooms.get(peer.roomCode), { state, vehicle } = arena(room.game);
  shell(state, vehicle, -47, 0, 145);
  const snapshot = rooms.snapshotFor(room, room.players[0]), exposed = snapshot.state.vehicles.find(item => item.id === vehicle.id);
  assert.equal(exposed.tankDamage.fire, 'burning'); assert.equal(exposed.tankDamage.components.engine, 0);
  for (const key of ['heatingUntil', 'nextBurstAt', 'burstsLeft', 'sourceId', 'queue', 'armorControl']) assert.equal(JSON.stringify(exposed).includes(`\"${key}\"`), false, key);
  const hydrator = new CoopStateHydrator(), { game } = hydrator.apply(snapshot, room.players[0].id);
  assert.deepEqual(game.vehicles.find(item => item.id === vehicle.id).tankDamage, exposed.tankDamage);
  const ids = game.effects.filter(effect => effect.type === 'tank-damage').map(effect => effect.eventId);
  const next = structuredClone(snapshot); next.tick++;
  hydrator.apply(next, room.players[0].id);
  assert.deepEqual(game.effects.filter(effect => effect.type === 'tank-damage').map(effect => effect.eventId), ids);
  assert.equal('armorControl' in game, false);
});

test('an immediate ammunition loss injures mounted crew once before legal ejection', () => {
  const game = arena(), { state, vehicle, player, buddy } = game; board(game);
  const before = [player, buddy].map(actor => actor.hp);
  shell(state, vehicle, 0, 28, 250);
  assert.equal(vehicle.tankDamage.destruction, 'ammo-detonation');
  for (const [index, actor] of [player, buddy].entries()) {
    assert.equal(actor.vehicleId, null); assert.equal(before[index] - actor.hp, 90);
    assert.equal(state.soundEvents.filter(event => event.type === 'victim_hit' && event.victimId === actor.id).length, 1);
    assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
  }
});
