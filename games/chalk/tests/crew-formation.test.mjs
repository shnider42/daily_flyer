import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, stepCoop, setHumanPlayers, issueCoopOrder, requestVehicleAction, requestArmorOrder, selectSquadMember } from '../public/sim.mjs';
import { getVehicleCrewStatus } from '../public/vehicle-crew.mjs';
import { navigationInput, quietMission } from './mission-navigation-helper.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const standing = actor => actor.alive && !actor.downed;
const selected = state => state.squad.find(actor => actor.id === state.playerId);
const crewVehicle = state => state.vehicles.find(vehicle => vehicle.crewEnabled);
const detail = state => `${state.mission.title}/${state.stages[state.stageIndex]?.id}: ` + state.squad.map(actor => `${actor.name}:${Math.round(actor.x)},${Math.round(actor.y)} ${actor.vehicleSeat || 'foot'}`).join('; ');

// Reach real authored stages with the ordinary gunner/AI-driver arrangement.
// Quiet mode removes enemy fire only; no stage, position or crew state is set.
function playUntil(state, predicate, seconds = 240) {
  for (let frame = 0; frame < seconds * 30 && state.status === 'playing'; frame++) {
    if (predicate(state)) return true;
    const actor = selected(state), vehicle = crewVehicle(state), phase = state.stages[state.stageIndex];
    let input = {};
    if (phase.crewTask) {
      if (actor.vehicleId == null) {
        if (distance(actor, vehicle) <= 111) requestVehicleAction(state, actor.id,
          { action: 'board', vehicleId: vehicle.id, seat: 'gunner', withCompanion: true });
        if (actor.vehicleId == null) input = navigationInput(state, actor, { ...vehicle, kind: 'vehicle-crew' }, { stopDistance: 10 });
      }
    } else {
      if (actor.vehicleId != null && getVehicleCrewStatus(state, actor.id).canExit) requestVehicleAction(state, actor.id,
        { action: 'exit', vehicleId: vehicle.id });
      if (actor.vehicleId == null) input = navigationInput(state, actor, state.objective);
    }
    step(state, input, 1 / 30);
  }
  return predicate(state);
}

for (const mission of [14, 15, 16, 17, 18]) {
  test(`Follow the leader foot team accompanies Mercer after the first vehicle stop in mission ${mission}`, () => {
    const state = quietMission(createGame({ mission, seed: 17, difficulty: 'standard', role: 'member' }));
    const mercer = selected(state), hale = state.squad[0], vehicle = crewVehicle(state);
    assert.equal(mercer.slotId, 'mercer');
    assert.equal(playUntil(state, current => !current.stages[current.stageIndex].crewTask), true, detail(state));
    assert.equal(hale.vehicleId, vehicle.id, 'Hale genuinely boarded as the AI driver');
    const destination = { ...state.objective };
    for (let frame = 0; frame < 90 && !getVehicleCrewStatus(state, mercer.id).canExit; frame++) step(state, {}, 1 / 30);
    assert.equal(requestVehicleAction(state, mercer.id, { action: 'exit', vehicleId: vehicle.id }).ok, true);
    let regrouped = false;
    for (let frame = 0; frame < 30 * 35 && state.status === 'playing'; frame++) {
      // The player walks to the actual foot task. No extra selection, crew
      // exit command, order override or manual NPC movement is necessary.
      step(state, { ...navigationInput(state, mercer, destination), interact: false }, 1 / 30);
      const footTeam = state.squad.filter(actor => ['ames', 'webb'].includes(actor.slotId));
      if (distance(mercer, destination) < 45 && footTeam.every(actor => standing(actor) && actor.vehicleId == null && distance(actor, mercer) < 200)) {
        regrouped = true; break;
      }
    }
    assert.equal(regrouped, true, `The foot team must accompany its human instead of waiting at the parked commander. ${detail(state)}`);
    assert.equal(state.playerId, mercer.id, 'fixing formation does not silently transfer human control');
    assert.equal(hale.commander, true, 'Hale retains squad-command identity');
  });
}

test('the rescued forester follows the active foot group while two AI crew hold the tank', () => {
  const state = quietMission(createGame({ mission: 16, seed: 17, difficulty: 'standard', role: 'member' }));
  assert.equal(playUntil(state, current => current.stages[current.stageIndex]?.id === 'pine-casualty'), true, detail(state));
  const vehicle = crewVehicle(state), gunner = selected(state), hale = state.squad[0];
  assert.equal(gunner.vehicleId, vehicle.id);
  assert.equal(requestArmorOrder(state, 'hold', gunner.id), true, 'ordinary Hold keeps the full AI crew at its cover point');
  // Nearby companion choice can legitimately change after earlier footwork.
  // Put the commander in the driver station through normal selection, hatch
  // exit, walking and boarding so this specifically tests a mounted Hale.
  if (hale.vehicleId !== vehicle.id) {
    const priorDriver = state.squad.find(actor => actor.id === vehicle.crew.driver);
    assert.ok(priorDriver, 'the route has a real AI driver before changing stations');
    assert.equal(selectSquadMember(state, priorDriver.id), true);
    for (let frame = 0; frame < 90 && !getVehicleCrewStatus(state, priorDriver.id).canExit; frame++) step(state, {}, 1 / 30);
    assert.equal(requestVehicleAction(state, priorDriver.id, { action: 'exit', vehicleId: vehicle.id }).ok, true);
    assert.equal(selectSquadMember(state, hale.id), true);
    for (let frame = 0; frame < 30 * 35 && hale.vehicleId == null; frame++) {
      if (getVehicleCrewStatus(state, hale.id).canBoard) {
        const result = requestVehicleAction(state, hale.id, { action: 'board', vehicleId: vehicle.id, seat: 'driver', withCompanion: false });
        assert.equal(result.ok, true, result.reason);
      } else step(state, { ...navigationInput(state, hale, vehicle, { stopDistance: 10 }), interact: false }, 1 / 30);
    }
  }
  assert.equal(hale.vehicleId, vehicle.id, `Hale occupies the driver station after physically boarding. ${detail(state)}`);
  assert.equal(hale.vehicleSeat, 'driver');
  const worker = state.squad.find(actor => actor.slotId === 'ames');
  assert.equal(worker.vehicleId == null, true);
  assert.equal(selectSquadMember(state, worker.id), true, 'the player chooses an existing foot soldier without ejecting the crew');
  const casualty = state.survivors[0];
  for (let frame = 0; frame < 30 * 45 && !casualty.stabilized && state.status === 'playing'; frame++) {
    step(state, navigationInput(state, worker, state.objective), 1 / 30);
  }
  assert.equal(casualty.stabilized, true, `The actual rescue task completes. ${detail(state)}`);
  const footRally = { x: 2860, y: 1480, radius: 60 };
  for (let frame = 0; frame < 30 * 25 && state.status === 'playing'; frame++) {
    step(state, { ...navigationInput(state, worker, footRally), interact: false }, 1 / 30);
  }
  assert.ok(distance(worker, footRally) < 40, 'the foot soldier reaches a real clearing outside the tank parking area');
  assert.ok(distance(casualty, worker) < 160, `The forester follows the foot group; forester=${Math.round(casualty.x)},${Math.round(casualty.y)} worker=${Math.round(worker.x)},${Math.round(worker.y)}`);
  assert.ok(distance(casualty, vehicle) > 400, 'the forester does not return to the parked command hull');
  assert.equal(hale.vehicleId, vehicle.id); assert.equal(gunner.vehicleId, vehicle.id);
  assert.equal(vehicle.holdPosition, true, 'following infantry does not override the deliberate armor Hold order');
});

test('Motor Pool extraction counts both occupants aboard with the two soldiers on foot', () => {
  const state = quietMission(createGame({ mission: 14, seed: 17, difficulty: 'standard', role: 'member' }));
  assert.equal(playUntil(state, current => current.status === 'won'), true, detail(state));
  const vehicle = crewVehicle(state), extraction = state.stages.at(-1);
  assert.equal(state.status, 'won');
  assert.equal(state.squad.filter(standing).length, 4);
  assert.equal(state.squad.filter(actor => actor.vehicleId === vehicle.id).length, 2, 'driver and gunner do not need to dismount for extraction');
  assert.equal(state.squad.filter(actor => actor.vehicleId == null).length, 2);
  assert.ok(distance(vehicle, extraction) < extraction.vehicleRadius);
  assert.ok(state.squad.every(actor => distance(actor, extraction) < extraction.radius), 'crew aboard are physically present at the hull position');
});

test('co-op infantry follows the foot worker beside a mounted human commander without transferring command authority', () => {
  const state = quietMission(createGame({ mission: 15, seed: 17, difficulty: 'standard', role: 'member' }));
  assert.equal(playUntil(state, current => !current.stages[current.stageIndex].crewTask), true, detail(state));
  const [hale, mercer, ames, webb] = state.squad, vehicle = crewVehicle(state), destination = { ...state.objective };
  assert.equal(hale.vehicleId, vehicle.id);
  setHumanPlayers(state, [hale.id, mercer.id]);
  for (let frame = 0; frame < 90 && !getVehicleCrewStatus(state, mercer.id).canExit; frame++) stepCoop(state, {}, 1 / 30);
  assert.equal(requestVehicleAction(state, mercer.id, { action: 'exit', vehicleId: vehicle.id }).ok, true);
  assert.equal(issueCoopOrder(state, mercer.id, 'follow'), false, 'the foot worker cannot issue the commander’s orders');
  let regrouped = false;
  for (let frame = 0; frame < 30 * 35 && state.status === 'playing'; frame++) {
    stepCoop(state, { [mercer.id]: { ...navigationInput(state, mercer, destination), interact: false } }, 1 / 30);
    if (distance(mercer, destination) < 45 && [ames, webb].every(actor => actor.vehicleId == null && distance(actor, mercer) < 200)) {
      regrouped = true; break;
    }
  }
  assert.equal(regrouped, true, `AI infantry accompanies the on-foot human while Hale crews the tank. ${detail(state)}`);
  assert.equal(hale.vehicleId, vehicle.id, 'AI regroup never dismounts a human commander');
  assert.equal(state.playerId, hale.id, 'co-op canonical control remains with the commander');
  assert.equal(state.role, 'leader');
  assert.equal(requestVehicleAction(state, hale.id, { action: 'exit', vehicleId: vehicle.id }).ok, true);
  const commandPosition = { x: hale.x, y: hale.y };
  for (let frame = 0; frame < 30 * 20; frame++) stepCoop(state, {}, 1 / 30);
  assert.deepEqual({ x: hale.x, y: hale.y }, commandPosition, 'a human on foot remains input-controlled');
  assert.ok(distance(hale, mercer) > 350, 'the two humans remain deliberately separated for the authority check');
  assert.ok([ames, webb].every(actor => distance(actor, hale) < 200), `A human commander back on foot resumes the formation anchor. ${detail(state)}`);
  assert.deepEqual(state.humanIds, [hale.id, mercer.id]);
});
