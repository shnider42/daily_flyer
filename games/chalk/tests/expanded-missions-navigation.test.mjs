import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, createGame, step } from '../public/sim.mjs';
import { explainObjective } from '../public/guidance.mjs';
import { navigationInput, missionNavigationTarget, quietMission } from './mission-navigation-helper.mjs';

// Exercise actual movement and mission transitions. Combat is disabled so a
// route, arrival, interaction, or escort regression cannot hide behind a death.
test('the standalone additions retain distinct task sequences', () => {
  const routes = new Set();
  for (let mission = 6; mission < MISSIONS.length; mission++) {
    const state = createGame({ mission, seed: 17 });
    routes.add(state.stages.map(stage => stage.kind).join('>'));
  }
  assert.equal(routes.size, MISSIONS.length - 6, 'each added operation uses a different sequence of player tasks');
});

test('a human following an AI leader keeps that destination during a convoy stage', () => {
  const state = quietMission(createGame({ mission: 2, seed: 63, role: 'member' }));
  state.stageIndex = state.stages.findIndex(stage => stage.kind === 'convoy');
  const leader = state.squad[0], member = state.squad[1];
  assert.equal(missionNavigationTarget(state, member, leader), leader, 'following a person must not silently become following the vehicle');
});

for (let mission = 6; mission < MISSIONS.length; mission++) {
  // Crew operations have an input driver in crew-mission.test.mjs which uses
  // real boarding, vehicle controls and dismount actions as well as walking.
  if (MISSIONS[mission].crewOperation) continue;
  test(`${MISSIONS[mission].title} finishes through human movement and every authored stage`, () => {
    const state = quietMission(createGame({ mission, seed: 17, role: 'leader', difficulty: 'story' }));
    assert.equal(state.mission.category, 'side');
    assert.match(state.mission.time, /FICTIONAL/i);
    const reached = new Set();
    for (let frame = 0; frame < 30 * 720 && state.status === 'playing'; frame++) {
      const actor = state.squad.find(soldier => soldier.id === state.playerId), objective = state.objective;
      if (!reached.has(state.stageIndex)) {
        reached.add(state.stageIndex);
        assert.ok(explainObjective(objective).length > 20, `${state.mission.title}: the current task has Simple guidance`);
      }
      const input = navigationInput(state, actor, objective);
      step(state, input, 1 / 30);
    }
    const positions = [...state.squad, ...state.survivors].filter(actor => actor.alive).map(actor => `${actor.name}@${Math.round(actor.x)},${Math.round(actor.y)}`).join('; ');
    assert.equal(state.status, 'won', `${state.mission.title}: stage ${state.stageIndex} ${state.objective.title}; ${state.objective.detail}; ${positions}`);
    assert.equal(reached.size, state.stages.length, `${state.mission.title}: every authored stage ran`);
    assert.equal(state.stats.objectives, state.stages.length);
    assert.equal(state.squad.filter(actor => actor.alive && !actor.downed).length, 4);
  });
}

test('the sheltered Freight Line recovery completes with the sniper, anti-tank, night and medic squad', () => {
  const state = quietMission(createGame({ mission: 13, seed: 638948011, role: 'leader', difficulty: 'story',
    squadRoles: ['sniper', 'anti_tank', 'night', 'medic'] }));
  const reached = new Set();
  for (let frame = 0; frame < 30 * 720 && state.status === 'playing'; frame++) {
    reached.add(state.stageIndex);
    const actor = state.squad.find(soldier => soldier.id === state.playerId);
    step(state, navigationInput(state, actor, state.objective), 1 / 30);
  }
  assert.equal(state.status, 'won', `stage ${state.stageIndex}: ${state.objective.title}; ${state.objective.detail}`);
  assert.equal(reached.size, state.stages.length);
  assert.equal(state.squad.filter(actor => actor.alive && !actor.downed).length, 4);
});

test('an AI leader finds a real recon view after its anti-tank squadmate leaves a wreck in the freight lane', () => {
  for (const seed of [638948011, 17]) {
    const state = quietMission(createGame({ mission: 13, seed, role: 'member', difficulty: 'story',
      squadRoles: ['sniper', 'night', 'anti_tank', 'medic'] }));
    // Isolate this real combat interaction: the patrol is disarmed, but the
    // anti-tank AI retains its ordinary two rockets, targeting and projectiles.
    state.squad[2].rockets = 2;
    state.stageIndex = 1; state.phaseTime = 0; state.waitUntil = 10;
    [[1150,1420],[1168,1460],[1110,1475],[1191,1494]].forEach(([x,y],index)=>Object.assign(state.squad[index],{x,y}));
    const patrol = state.vehicles.find(vehicle => vehicle.armorKey === 'freight-patrol');
    Object.assign(patrol, { x: 1140, y: 1058 });
    let wreckBeforeRecon = false;
    for (let frame = 0; frame < 30 * 100 && state.status === 'playing' && state.stageIndex < 2; frame++) {
      const human = state.squad.find(soldier => soldier.id === state.playerId);
      step(state, navigationInput(state, human, state.squad[0], { stopDistance: 47 }), 1 / 30);
      wreckBeforeRecon ||= patrol.wreck && state.stageIndex === 1;
    }
    assert.equal(wreckBeforeRecon, true, 'the AI launches real rockets before it starts inspecting the blocked approach');
    assert.equal(state.squad[2].rockets, 0);
    assert.ok(state.stageIndex >= 2, `seed ${seed}: the actual wreck must not deadlock the reconnaissance stage`);
  }
});
