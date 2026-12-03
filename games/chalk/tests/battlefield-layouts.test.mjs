import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, createGame, findPath, hasLineOfSight, segmentRectEntry } from '../public/sim.mjs';
import { buildMissionLayout, missionLayoutDefinition } from '../public/mission-layouts.mjs';
import { BATTLEFIELD_ENCOUNTERS } from '../public/battlefield-layouts.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { findArmoredVehicle, moveVehicleToward, vehiclePoseClear } from '../public/armored-vehicles.mjs';

const indices = [15, 16, 17, 18];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clear = (state, point, radius = 13) => getMovementSolids(state.world).every(rect => !Number.isFinite(segmentRectEntry(point, point, rect, radius)));
function assertConnected(state, from, to, label) {
  assert.ok(clear(state, to), `${label}: destination is walkable`);
  const route = findPath(state, from, to);
  assert.ok(route.length, `${label}: connected nav route`);
  let previous = from;
  for (const point of route) {
    assert.ok(getMovementSolids(state.world).every(rect => !Number.isFinite(segmentRectEntry(previous, point, rect, 13))), `${label}: physical route clearance`);
    previous = point;
  }
  assert.ok(distance(previous, to) < .01, `${label}: reaches exact destination`);
}

test('four larger battlefields preserve the campaign and have distinct physical terrain and mission rhythms', () => {
  assert.deepEqual(MISSIONS.slice(15).map(mission => mission.id), ['hedgerow', 'pine-line', 'river-hammer', 'iron-junction']);
  assert.deepEqual(MISSIONS.slice(0, 4).map(mission => mission.id), ['cordon', 'first-crash', 'night-relief', 'dawn-mile']);
  const environments = new Set(), topologies = new Set(), rhythms = new Set();
  for (const index of indices) {
    const state = createGame({ mission: index, seed: 17 });
    assert.equal(state.world.width, 4800); assert.equal(state.world.height, 3800);
    assert.equal(state.world.width * state.world.height / (2400 * 1900), 4);
    assert.equal(state.mission.battlefield, true); assert.equal(state.mission.category, 'side');
    environments.add(state.world.environment); topologies.add(state.world.missionLayout.topology);
    rhythms.add(state.stages.map(stage => `${stage.kind}:${stage.crewTask || stage.action || ''}`).join('>'));
    assert.ok(state.world.structuralSolids.length > 0);
    assert.ok(state.world.missionLayout.landmarks.length >= 4);
    assert.equal(state.vehicles.length, 4);
    assert.equal(state.vehicles.filter(vehicle => vehicle.crewEnabled && vehicle.kind === 'tank').length, 1);
    assert.equal(state.vehicles.filter(vehicle => vehicle.team === 'enemy' && vehicle.kind === 'tank').length, 2);
    for (const encounter of BATTLEFIELD_ENCOUNTERS[index - 15]) assert.ok(state.stages.some(stage => stage.id === encounter.stageId), `${encounter.id}: authored stage exists`);
  }
  assert.equal(environments.size, 4); assert.equal(topologies.size, 4); assert.equal(rhythms.size, 4);
  for (const index of [0, 10, 14]) {
    const state = createGame({ mission: index, seed: 17 });
    assert.equal(state.world.width, 2400); assert.equal(state.world.height, 1900);
  }
});

test('battlefield insertions, objectives, doors and observation lines are connected across replay seeds', () => {
  for (const mission of indices) for (const seed of [1, 17, 63]) {
    const state = createGame({ mission, seed }), start = state.squad[0], label = `${mission}/${seed}`;
    for (const actor of state.squad) assert.ok(clear(state, actor), `${label}: legal insertion`);
    assert.deepEqual(buildMissionLayout({ missionIndex: mission, seed }).missionLayout.anchors,
      buildMissionLayout({ missionIndex: mission, seed: 999 }).missionLayout.anchors);
    for (const stage of state.stages) {
      assertConnected(state, start, stage, `${label}/${stage.id}`);
      if (stage.kind === 'recon') assert.ok(hasLineOfSight(state, stage, stage.lookAt), `${label}/${stage.id}: real observation line`);
    }
    for (const building of state.world.buildings) for (const door of building.doors) {
      assertConnected(state, start, door.outside, `${label}/${building.id}/${door.side}`);
      assertConnected(state, door.outside, door.inside, `${label}/${building.id}/${door.side}/threshold`);
    }
  }
});

test('all armored routes fit real hulls and corner rotations without crossing terrain solids', () => {
  for (const mission of indices) {
    const state = createGame({ mission, seed: 17 });
    state.squad = []; state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
    const vehicles = state.vehicles;
    for (const definition of missionLayoutDefinition(mission).armor) {
      const vehicle = vehicles.find(vehicle => vehicle.armorKey === definition.key), control = state.armorControl.units.find(unit => unit.vehicleId === vehicle.id);
      // This verifies authored terrain clearance; moving combatants and other
      // vehicles are covered by playthrough and traffic/yield integration tests.
      state.vehicles = [vehicle];
      assert.ok(vehiclePoseClear(state, vehicle, vehicle), `${mission}/${definition.key}: initial hull clearance`);
      const path = definition.loop ? [...control.route, control.route[0]] : control.route;
      for (const target of path) {
        for (let frame = 0; frame < 30 * 120 && distance(vehicle, target) > 5; frame++) moveVehicleToward(state, vehicle, target, 80, 1 / 30);
        assert.ok(distance(vehicle, target) <= 5, `${mission}/${definition.key}: reaches ${target.x},${target.y} from ${vehicle.x.toFixed(0)},${vehicle.y.toFixed(0)}`);
      }
    }
  }
});

test('river crossings create a real infantry flank and an armor-only wide-road constraint', () => {
  const state = createGame({ mission: 17, seed: 17 }), tank = findArmoredVehicle(state, 'river-hammer');
  for (const y of [904, 3024]) {
    assertConnected(state, { x: 2120, y }, { x: 2680, y }, `infantry footbridge ${y}`);
    assert.equal(vehiclePoseClear(state, tank, { x: 2400, y, angle: 0 }), false, 'tank hull cannot fit narrow footbridge');
  }
  assertConnected(state, { x: 2120, y: 1680 }, { x: 2680, y: 1680 }, 'stone causeway');
  assert.equal(vehiclePoseClear(state, tank, { x: 2400, y: 1680, angle: 0 }), true);
  assert.equal(clear(state, { x: 2400, y: 2200 }), false, 'open water cannot be walked');
  assert.equal(hasLineOfSight(state, { x: 2120, y: 2200 }, { x: 2680, y: 2200 }), true, 'water does not create an opaque wall');
});

test('squad armor starts sheltered with nearby boarding and stages stop at authored route points', () => {
  for (const mission of indices) {
    const state = createGame({ mission, seed: 17 }), profile = missionLayoutDefinition(mission);
    const definition = profile.armor.find(vehicle => vehicle.crewEnabled), vehicle = findArmoredVehicle(state, definition.key);
    assert.ok(state.squad.every(actor => distance(actor, vehicle) <= 112));
    for (const enemy of state.vehicles.filter(other => other.team === 'enemy')) assert.ok(distance(enemy, vehicle) > 1500, `${mission}: no immediate armor crossfire at insertion`);
    for (const stage of state.stages.filter(stage => stage.crewTask)) assert.ok(definition.route.some(point => distance(point, stage) < .01), `${mission}/${stage.id}: exact authored tank stop`);
  }
});
