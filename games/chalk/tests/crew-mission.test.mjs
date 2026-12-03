import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, stepCoop, setHumanPlayers, requestVehicleAction, getMissionInteraction, findPath, hasLineOfSight } from '../public/sim.mjs';
import { missionLayoutDefinition } from '../public/mission-layouts.mjs';
import { buildingAt } from '../public/building-geometry.mjs';
import { damageVehicle, findArmoredVehicle, pointBlockedByVehicle, vehiclePoseClear } from '../public/armored-vehicles.mjs';
import { getVehicleCrewStatus } from '../public/vehicle-crew.mjs';
import { navigationInput, quietMission } from './mission-navigation-helper.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const carrierOf = state => findArmoredVehicle(state, 'motor-pool-carrier');
const alive = actor => actor.alive && !actor.downed;

/** A player-style route driver. Only regular input and authoritative crew
 * actions advance the mission: never stage changes, actor teleports, forced
 * objectives or immunity. Other humans keep their own gunner controls. */
function playOperation(state, { duo = false, humanSeat = 'driver', combat = false, seconds = 180 } = {}) {
  const primary = state.squad.find(actor => actor.id === state.playerId);
  const humans = duo ? state.squad.slice(0, 2) : [primary];
  if (duo) setHumanPlayers(state, humans.map(actor => actor.id));
  const reached = new Set(), transitions = [], mountShots = new Set();
  let lastStage = -1, mountedBefore = false, dismountedForPart = false, repaired = false;
  const initialIds = state.squad.map(actor => actor.id);
  for (let frame = 0; frame < 30 * seconds && state.status === 'playing'; frame++) {
    const phase = state.stages[state.stageIndex], vehicle = carrierOf(state), inputs = {};
    reached.add(state.stageIndex);
    if (state.stageIndex !== lastStage) {
      transitions.push({ id: phase.id, time: state.time, x: vehicle.x, y: vehicle.y });
      lastStage = state.stageIndex;
    }
    for (const [index, actor] of humans.entries()) {
      const seat = duo ? index ? 'gunner' : 'driver' : humanSeat;
      const worker = actor === primary;
      let input = {};
      // Everyone uses the same board action. A solo player explicitly asks a
      // nearby existing AI soldier to take the complementary station.
      if (!actor.vehicleId && (phase.crewTask || !worker)) {
        if (distance(actor, vehicle) <= 111) {
          requestVehicleAction(state, actor.id, { action: 'board', vehicleId: vehicle.id, seat, withCompanion: !duo });
        }
        if (!actor.vehicleId) input = navigationInput(state, actor, { ...vehicle, kind: 'vehicle-crew' }, { stopDistance: 10 });
      }
      if (worker && actor.vehicleId && !phase.crewTask) {
        const status = getVehicleCrewStatus(state, actor.id);
        if (status.canExit) {
          const result = requestVehicleAction(state, actor.id, { action: 'exit', vehicleId: vehicle.id });
          assert.equal(result.ok, true, 'a stopped carrier has a legal physical hatch');
          assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false, 'dismount stays outside the hull');
          dismountedForPart ||= phase.id === 'motor-part';
        }
      }
      if (actor.vehicleId) {
        mountedBefore = true;
        if (actor.vehicleSeat === 'driver' && ['drive', 'cover', 'extract'].includes(phase.crewTask)) {
          const length = distance(vehicle, phase);
          if (length > (phase.stopRadius || 30)) input = { moveX: (phase.x - vehicle.x) / length, moveY: (phase.y - vehicle.y) / length };
        }
      } else if (worker && !phase.crewTask) {
        input = navigationInput(state, actor, state.objective);
      }
      if (combat && (!actor.vehicleId || actor.vehicleSeat === 'gunner')) {
        const target = state.enemies.filter(enemy => alive(enemy) && enemy.visible && distance(actor, enemy) < 560 && hasLineOfSight(state, actor, enemy))
          .sort((a, b) => distance(actor, a) - distance(actor, b))[0];
        if (target) input = { ...input, aimX: target.x, aimY: target.y, fire: frame % 20 !== 0, reload: !actor.ammo && actor.reserve > 0 };
      }
      inputs[actor.id] = input;
    }
    if (duo) stepCoop(state, inputs, 1 / 30);
    else step(state, inputs[primary.id], 1 / 30);
    for (const sound of state.soundEvents) if (sound.weapon === 'vehicle-mg' && sound.actorId === vehicle.id) mountShots.add(sound.id);
    repaired ||= state.operation.items.find(item => item.id === 'motor-drive-assembly')?.status === 'delivered';
    assert.deepEqual(state.squad.map(actor => actor.id), initialIds, 'the four original squad actors persist through every transition');
  }
  return { reached, transitions, mountedBefore, dismountedForPart, repaired, mountShots };
}

function assertFinished(state, played) {
  const positions = state.squad.map(actor => `${actor.name}:${Math.round(actor.x)},${Math.round(actor.y)} ${actor.vehicleSeat || 'foot'} hp${Math.round(actor.hp)}`).join('; ');
  assert.equal(state.status, 'won', `stage ${state.stageIndex}: ${state.objective.title}; ${state.objective.detail}; ${positions}`);
  assert.equal(played.reached.size, state.stages.length, 'every authored task ran');
  assert.equal(state.stats.objectives, state.stages.length);
  assert.equal(played.mountedBefore, true); assert.equal(played.dismountedForPart, true); assert.equal(played.repaired, true);
  assert.equal(state.squad.filter(alive).length, 4, 'all four original soldiers reach extraction');
  assert.ok(state.time < 120, 'the complete crew loop remains a short, bounded operation');
  assert.equal(carrierOf(state).mobility, carrierOf(state).maxMobility, 'the carried assembly restores actual mobility');
  assert.ok(distance(carrierOf(state), state.stages.at(-1)) < state.stages.at(-1).vehicleRadius, 'the required physical APC reaches extraction');
}

test('Motor Pool opts in one generic carrier and has a connected infantry-only workshop', () => {
  for (let mission = 0; mission < 14; mission++) assert.equal(missionLayoutDefinition(mission)?.armor.some(vehicle => vehicle.crewEnabled) || false, false, 'older convoy behavior remains opt-in');
  for (const seed of [1, 17, 638948011]) {
    const state = createGame({ mission: 14, seed }), carrier = carrierOf(state);
    assert.equal(carrier.crewEnabled, true); assert.deepEqual(carrier.crew, { driver: null, gunner: null });
    assert.equal(state.mission.category, 'side'); assert.match(state.mission.time, /FICTIONAL/);
    assert.equal(carrier.hp, 220); assert.equal(carrier.mobility, 65); assert.equal(carrier.repairLocked, false);
    assert.ok(distance(state.squad[0], carrier) < 120, 'the carrier is immediately visible and a brief walk away');
    const pickup = state.stages.find(stage => stage.id === 'motor-part'), building = buildingAt(state.world, pickup);
    assert.equal(building?.id, 'motor-workshop'); assert.ok(findPath(state, state.squad[0], pickup).length);
    for (const door of building.doors) {
      assert.ok(findPath(state, door.outside, door.inside).length, 'a soldier can pass the actual threshold');
      assert.equal(vehiclePoseClear(state, carrier, { x: door.x, y: door.y, angle: Math.PI / 2 }), false, 'the APC cannot fit through the pedestrian threshold');
    }
    assert.deepEqual(state.world.missionLayout.anchors, createGame({ mission: 14, seed: 999 }).world.missionLayout.anchors, 'replay changes dressing, not the physical route');
  }
});

test('a single occupant cannot complete the two-person boarding task', () => {
  const state = quietMission(createGame({ mission: 14, seed: 17 })), actor = state.squad[0], carrier = carrierOf(state);
  // Walk the few units required by the user-facing board range.
  for (let frame = 0; frame < 12; frame++) step(state, { moveX: 1, moveY: -.4 }, 1 / 30);
  assert.equal(requestVehicleAction(state, actor.id, { action: 'board', vehicleId: carrier.id, seat: 'driver' }).ok, true);
  for (let frame = 0; frame < 60; frame++) step(state, {}, 1 / 30);
  assert.equal(state.stageIndex, 0); assert.equal(state.phaseTime, 0); assert.equal(carrier.crew.gunner, null);
  assert.equal(getMissionInteraction(state, actor.id), null, 'mounted infantry cannot use a foot interaction');
});

test('the unpaused default insertion survives normal combat while the player reads the crew briefing', () => {
  for (const seed of [17, 638948011]) {
    const state = createGame({ mission: 14, seed, difficulty: 'standard' }), carrier = carrierOf(state);
    for (let frame = 0; frame < 30 * 60 && state.status === 'playing'; frame++) step(state, {}, 1 / 30);
    assert.equal(state.status, 'playing'); assert.equal(state.stageIndex, 0);
    assert.equal(state.squad.filter(alive).length, 4);
    assert.equal(carrier.hp, 220); assert.equal(carrier.mobility, 65, 'the damaged carrier remains usable without immunity or scripted damage');
  }
});

test('a solo driver completes every Motor Pool task under normal combat', () => {
  const state = createGame({ mission: 14, seed: 17, difficulty: 'standard' });
  const played = playOperation(state, { combat: true });
  assertFinished(state, played);
  assert.ok(carrierOf(state).ammo.mg < 240, 'the actual mounted gun participates in the combat');
  assert.ok(played.mountShots.size > 0, 'mounted fire emits actual spatial sound events');
});

test('a human gunner with an AI driver completes Motor Pool with specialist infantry loadouts', () => {
  const state = quietMission(createGame({ mission: 14, seed: 63, role: 'member', difficulty: 'standard',
    squadRoles: ['sniper', 'night', 'anti_tank', 'heavy'] }));
  assertFinished(state, playOperation(state, { humanSeat: 'gunner' }));
});

test('two humans drive and cover independently, then complete the real infantry repair and extraction', () => {
  const state = createGame({ mission: 14, seed: 638948011, difficulty: 'standard' });
  const played = playOperation(state, { duo: true, combat: true });
  assertFinished(state, played);
  assert.equal(state.squad.filter(actor => actor.human).length, 2);
  assert.ok(carrierOf(state).ammo.mg < 240);
  assert.ok(played.mountShots.size > 0);
});

test('destruction of the required crew carrier fails explicitly instead of leaving an impossible task', () => {
  const state = createGame({ mission: 14, seed: 17 }), carrier = carrierOf(state);
  const hit = damageVehicle(state, carrier, { damage: 300, weapon: 'tank-cannon' });
  assert.equal(hit.destroyed, true);
  step(state, {}, 1 / 30);
  assert.equal(state.status, 'lost'); assert.match(state.endReason, /Required vehicle destroyed/);
});
