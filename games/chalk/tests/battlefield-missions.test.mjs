import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, requestVehicleAction, requestArmorOrder, selectSquadMember, hasLineOfSight } from '../public/sim.mjs';
import { getVehicleCrewStatus } from '../public/vehicle-crew.mjs';
import { pointBlockedByVehicle, vehicleRepairTarget } from '../public/armored-vehicles.mjs';
import { tankRepairPlan } from '../public/tank-damage.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { quietMission, navigationInput } from './mission-navigation-helper.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const standing = actor => actor.alive && !actor.downed;

// The human is the tank gunner; an explicitly boarded existing squadmate
// drives the physical authored route. Foot tasks use regular navigation and
// Assist, and mounted transitions use the actual game action. Quiet cases
// remove combat actors/ammunition; Standard cases retain normal combat.
function playBattlefield(state, { seconds = 480, combat = false } = {}) {
  let actor = state.squad.find(soldier => soldier.id === state.playerId);
  const tank = state.vehicles.find(vehicle => vehicle.crewEnabled && vehicle.kind === 'tank');
  const identities = state.squad.map(soldier => soldier.id), reached = new Set(), trace = [];
  let previousStage = -1, boarded = 0, dismounted = 0, shots = 0, footWorker = null;
  for (let frame = 0; frame < seconds * 30 && state.status === 'playing'; frame++) {
    const phase = state.stages[state.stageIndex];
    reached.add(phase.id);
    if (state.stageIndex !== previousStage) {
      trace.push(`${phase.id}@${state.time.toFixed(1)}s hull:${tank.x.toFixed(0)},${tank.y.toFixed(0)} hp:${tank.hp.toFixed(0)} shells:${tank.ammo.cannon}`);
      previousStage = state.stageIndex;
    }
    // In live fire a two-person tank needs its gunner while another squad
    // member does the foot task. Use the game's ordinary squad selection;
    // the abandoned gunner remains the same living AI crew member.
    const repair = combat && tankRepairPlan(tank);
    const gunner = state.squad.find(soldier => soldier.id === tank.crew?.gunner && standing(soldier));
    const footAvailable = state.squad.some(soldier => soldier.vehicleId == null && standing(soldier));
    const armorThreat = state.vehicles.some(vehicle => vehicle.team === 'enemy' && !vehicle.wreck && vehicle.visible && distance(vehicle, tank) < 1150);
    const casualty = combat && (footAvailable || !armorThreat) && [...state.squad, ...state.survivors.filter(person => person.stabilized)]
      .find(person => person.alive && person.downed && person.vehicleId == null);
    // A stopped tank can need several separate repairs even after its tracks
    // work again. Hold through the full Aid plan, then use the actual current
    // crew stations: a bailout and reboarding can swap the original roles.
    if ((repair || casualty) && !tank.holdPosition) {
      if (gunner && actor !== gunner && selectSquadMember(state, gunner.id)) actor = gunner;
      requestArmorOrder(state, 'hold', actor.id);
    }
    if (combat && gunner) {
      if (!phase.crewTask || repair || casualty) {
        if (!footWorker || !standing(footWorker) || footWorker.vehicleId != null) footWorker = state.squad.find(soldier => soldier.vehicleId == null && standing(soldier));
        if (footWorker && standing(footWorker) && actor !== footWorker && selectSquadMember(state, footWorker.id)) actor = footWorker;
      } else if (actor !== gunner && selectSquadMember(state, gunner.id)) actor = gunner;
    }
    let input = {};
    if (repair) {
      if (actor.vehicleId != null && getVehicleCrewStatus(state, actor.id).canExit) {
        requestVehicleAction(state, actor.id, { action: 'exit', vehicleId: tank.id }); dismounted++;
      }
      if (actor.vehicleId == null) input = navigationInput(state, actor, vehicleRepairTarget(state, actor) || { ...tank, kind: 'repair' });
    } else if (casualty) {
      // Recover the real casualty through Aid. If both foot soldiers are down,
      // the gunner waits for the armor contact to clear before dismounting.
      if (actor.vehicleId != null && getVehicleCrewStatus(state, actor.id).canExit) {
        if (requestVehicleAction(state, actor.id, { action: 'exit', vehicleId: tank.id }).ok) dismounted++;
      }
      if (actor.vehicleId == null) {
        // A stabilized permanent injury needs physical transport rather than
        // repeated treatment. Use the ordinary Assist + movement input and
        // bring the actual casualty into the authored extraction circle.
        const transporting = casualty.injury?.stabilized && ['extract', 'escort'].includes(phase.kind) && distance(actor, casualty) < 63;
        input = navigationInput(state, actor, transporting ? state.objective : casualty, { stopDistance: transporting ? 12 : 35 });
      }
    } else if (phase.crewTask) {
      if (actor.vehicleId == null) {
        if (distance(actor, tank) <= 111) {
          const result = requestVehicleAction(state, actor.id, { action: 'board', vehicleId: tank.id, seat: 'gunner', withCompanion: true });
          if (result.ok) boarded++;
        }
        if (actor.vehicleId == null) input = navigationInput(state, actor, { ...tank, kind: 'vehicle-crew' }, { stopDistance: 10 });
      }
    } else {
      if (actor.vehicleId != null && getVehicleCrewStatus(state, actor.id).canExit) {
        assert.equal(requestVehicleAction(state, actor.id, { action: 'exit', vehicleId: tank.id }).ok, true);
        assert.equal(pointBlockedByVehicle(state, actor.x, actor.y, actor.radius), false);
        dismounted++;
      }
      if (actor.vehicleId == null) input = navigationInput(state, actor, state.objective);
    }
    if (combat && (actor.vehicleId == null || actor.vehicleSeat === 'gunner')) {
      // Reserve the mounted main gun for observed armor. Spending the ready
      // cannon on a rifleman can leave this two-person crew reloading when an
      // armored patrol enters sight. Foot soldiers and the AI gunner still fight
      // infantry; their ammunition, damage and visibility remain unchanged.
      const targets = actor.vehicleId != null ? state.vehicles.filter(vehicle => vehicle.team === 'enemy' && !vehicle.wreck && vehicle.visible) : state.enemies.filter(standing);
      const target = targets.filter(enemy => enemy.visible && distance(actor, enemy) < (actor.vehicleId ? 1150 : 560) && hasLineOfSight(state, actor, enemy) &&
        (actor.vehicleId == null || distance(actor, enemy) > 220 && [...state.squad, ...state.allies, ...state.survivors, ...state.civilians].every(friendly => !friendly.alive || distance(friendly, enemy) > 150)))
        .sort((a, b) => (a.kind === 'tank' ? -600 : 0) - (b.kind === 'tank' ? -600 : 0) + distance(actor, a) - distance(actor, b))[0];
      if (target) {
        const desired = Math.atan2(target.y - tank.y, target.x - tank.x);
        const aimError = Math.abs(Math.atan2(Math.sin(desired - tank.turretAngle), Math.cos(desired - tank.turretAngle)));
        // Wait for the reticle to settle on the target rather than spending a
        // finite shell at the edge of the controller's permissive aim cone.
        // Periodic releases also re-arm the trigger after a repaired weapon.
        input = { ...input, aimX: target.x, aimY: target.y, fire: frame % 20 !== 0 && (actor.vehicleId == null || aimError < .018), reload: !actor.ammo && actor.reserve > 0 };
      }
      if (actor.vehicleSeat === 'gunner') {
        const stopForArmor = repair || casualty || target?.kind === 'tank';
        if (tank.holdPosition !== !!stopForArmor) requestArmorOrder(state, stopForArmor ? 'hold' : 'advance', actor.id);
      }
    }
    const beforeAmmo = tank.ammo.cannon;
    step(state, input, 1 / 30);
    shots += Math.max(0, beforeAmmo - tank.ammo.cannon);
    assert.deepEqual(state.squad.map(soldier => soldier.id), identities, 'the same four squad actors persist through crew and infantry tasks');
  }
  return { actor, tank, reached, trace, boarded, dismounted, shots };
}

function resultDetail(state, played) {
  const people = state.squad.map(actor => `${actor.name}:${actor.x.toFixed(0)},${actor.y.toFixed(0)} ${actor.vehicleSeat || 'foot'} hp${actor.hp.toFixed(0)}`).join('; ');
  const control = state.armorControl.units.find(unit => unit.vehicleId === played.tank.id);
  const closePeople = [...state.squad, ...state.civilians, ...state.survivors].filter(actor => actor.alive && actor.vehicleId == null && distance(actor, played.tank) < 170).map(actor => ({ name: actor.name, x: actor.x, y: actor.y, r: actor.radius }));
  const closeSolids = getMovementSolids(state.world).filter(rect => played.tank.x >= rect.x - 100 && played.tank.x <= rect.x + rect.w + 100 && played.tank.y >= rect.y - 100 && played.tank.y <= rect.y + rect.h + 100);
  const closeVehicles = state.vehicles.filter(vehicle => vehicle !== played.tank && distance(vehicle, played.tank) < 200).map(vehicle => ({ name: vehicle.name, x: vehicle.x, y: vehicle.y, angle: vehicle.angle, moving: vehicle.moving }));
  const battle = state.vehicles.map(vehicle => ({ name: vehicle.name, x: Math.round(vehicle.x), y: Math.round(vehicle.y), hp: Math.round(vehicle.hp), ammo:vehicle.ammo, visible:vehicle.visible, lastWeapon:vehicle.lastWeapon }));
  return `${state.mission.title} ${state.status} stage${state.stageIndex} ${state.objective.title}; time${state.time.toFixed(1)}; tank${played.tank.x.toFixed(0)},${played.tank.y.toFixed(0)} angle${played.tank.angle.toFixed(2)} speed${played.tank.speed.toFixed(2)} route${control.routeIndex}; ${people}; trace:${played.trace.join(' / ')}; nearby:${JSON.stringify({target:control.driveTarget,people:closePeople,vehicles:closeVehicles,solids:closeSolids})}; combat:${JSON.stringify(battle)}; ${state.endReason || ''}`;
}

for (const mission of [15, 16, 17, 18]) {
  test(`large battlefield ${mission} completes every crew and infantry phase with a human gunner and AI driver`, () => {
    const state = quietMission(createGame({ mission, seed: 17, difficulty: 'standard', role: 'leader' }));
    assert.equal(state.missionIndex, mission, 'the requested new mission resolves without falling back to the campaign');
    const played = playBattlefield(state);
    assert.equal(state.status, 'won', resultDetail(state, played));
    assert.equal(played.reached.size, state.stages.length, 'every authored task runs');
    assert.equal(state.stats.objectives, state.stages.length);
    assert.ok(played.boarded >= 2 && played.dismounted >= 1, 'the operation includes an actual infantry dismount and reboarding');
    assert.equal(state.squad.filter(standing).length, 4, 'all four original soldiers reach extraction');
    assert.ok(distance(played.tank, state.stages.at(-1)) <= state.stages.at(-1).vehicleRadius, 'the physical required tank reaches extraction');
    assert.ok(state.time < 480, 'the larger mission finishes without an indefinite travel or waiting loop');
    if (mission === 16) assert.ok(state.survivors.some(actor => actor.alive && actor.stabilized && !actor.downed && distance(actor, state.stages.at(-1)) <= state.stages.at(-1).radius), 'the rescued forester physically reaches extraction');
  });
}

for (const mission of [15, 16, 17, 18]) {
  test(`large battlefield ${mission} can complete under standard combat through normal crew and infantry controls`, () => {
    const state = createGame({ mission, seed: 17, difficulty: 'standard', role: 'leader' });
    const played = playBattlefield(state, { combat: true });
    assert.equal(state.status, 'won', resultDetail(state, played));
    assert.ok(played.shots > 0, 'the tank cannon participates in normal combat');
  });
}
