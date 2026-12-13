import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareBuildingInteriors, getMovementSolids } from '../public/building-geometry.mjs';
import { createDestructionState, syncBuildingDamage } from '../public/destruction.mjs';
import { vehiclePoseClear } from '../public/armored-vehicles.mjs';
import { applyVehicleProfile, getVehicleProfile } from '../public/vehicle-profiles.mjs';
import { initializeVehicleOperation } from '../public/vehicle-operation.mjs';
import { ramVehicleWall, vehicleImpactEnvironment } from '../public/vehicle-breaching.mjs';
import { hasLineOfSight } from '../public/sim.mjs';

function arena(material = 'masonry', { durability = 1, destruction = true } = {}) {
  const world = prepareBuildingInteriors({ width: 1000, height: 900,
    buildings: [{ id: 'house', x: 200, y: 200, w: 160, h: 320, tone: .3, material }],
    // Exercise the cached merged movement list as well as the raw wall array.
    streetSolids: [{ id: 'cover', x: 800, y: 750, w: 30, h: 30 }],
    navigationSolids: [{ id: 'water', x: 800, y: 800, w: 40, h: 40 }], props: [], roads: [] });
  world.destructionOptions = { enabled: destruction, collapse: false, durability };
  return { time: 1, world, destruction: createDestructionState(),
    scenarioConfig: { destruction, buildingDurability: durability }, vehicles: [], squad: [], allies: [], enemies: [], civilians: [] };
}
function shell(s, profileId = 'blue-light') {
  const p = getVehicleProfile(profileId);
  return vehicleImpactEnvironment(s, { x: 199, y: 300, wallId: 'house:west', radius: p.blastRadius,
    structuralDamage: p.structuralDamage, weapon: 'tank-cannon', ammoType: 'HE', time: s.time, sourceTeam: 'blue' });
}
function tank(s, profileId = 'blue-heavy') {
  const v = { id: 1, profileId, faction: 'blue', x: 142, y: 300, angle: 0, turretAngle: 0 };
  applyVehicleProfile(v); initializeVehicleOperation(v); v.speed = 40; s.vehicles.push(v); return v;
}

test('masonry takes two light HE shells or one heavy HE shell through the actual shared wall geometry', () => {
  for (const faction of ['blue', 'red']) {
    const light = arena();
    const intact = structuredClone(light.world.walls);
    assert.equal(shell(light, `${faction}-light`).created.length, 0);
    assert.equal(light.destruction.breaches.length, 0);
    assert.deepEqual(light.world.walls, intact, 'one light HE hit damages structure but leaves the facade solid');
    assert.equal(shell(light, `${faction}-light`).created.length, 1);
    assert.equal(light.destruction.breaches.length, 1);
    const heavy = arena();
    assert.equal(shell(heavy, `${faction}-heavy`).created.length, 1);
  }
});

test('material inheritance and durability affect real generated walls, including steel and timber', () => {
  const timber = arena('wood');
  assert.equal(timber.world.walls[0].material, undefined, 'generated walls carry material on their owning building');
  assert.equal(shell(timber).created.length, 1);
  for (const material of ['concrete', 'reinforced', 'steel']) {
    const fortified = arena(material);
    assert.equal(shell(fortified, 'blue-heavy').created.length, 0, material);
    assert.equal(shell(fortified, 'blue-heavy').created.length, 1, material);
  }
  const strong = arena('masonry', { durability: 2 });
  for (let i = 0; i < 3; i++) assert.equal(shell(strong).created.length, 0);
  assert.equal(shell(strong).created.length, 1);
});

test('reinforced building walls cannot be rammed, including generated walls without inline material', () => {
  for (const material of ['concrete', 'reinforced', 'steel']) {
    const s = arena(material), v = tank(s), original = structuredClone(s.world.walls);
    const pose = { x: 144, y: 300, angle: 0 };
    assert.equal(vehiclePoseClear(s, v, pose), false);
    assert.equal(ramVehicleWall(s, v, pose), false, material);
    assert.deepEqual(s.world.walls, original); assert.equal(s.destruction.revision, 0);
    assert.equal(v.speed, 40, 'rejected rams do not manufacture a successful collision response');
  }
});

test('ram strength separates light timber breaching from heavy masonry breaching and requires momentum', () => {
  for (const [profileId, material, speed, allowed] of [
    ['blue-light', 'wood', 40, true], ['blue-light', 'masonry', 40, false],
    ['blue-heavy', 'masonry', 40, true], ['blue-heavy', 'masonry', 15, false],
    ['blue-recon', 'wood', 60, false],
  ]) {
    const s = arena(material), v = tank(s, profileId); v.speed = speed;
    const pose = { x: 205 - (v.hullLength / 2 + 5), y: 300, angle: 0 };
    assert.equal(ramVehicleWall(s, v, pose), allowed, `${profileId} / ${material} / ${speed}`);
    assert.equal(s.destruction.breaches.length, allowed ? 1 : 0);
    if (allowed) assert.ok(v.speed < speed / 2, 'the wall absorbs impact speed');
  }
});

test('a heavy ram makes one collision-consistent opening that a fresh snapshot reconstructs identically', () => {
  const s = arena(), remote = arena(), v = tank(s), pose = { x: 144, y: 300, angle: 0 };
  const before = { x: 175, y: 300 }, after = { x: 235, y: 300 };
  const solids = getMovementSolids(s.world);
  assert.equal(vehiclePoseClear(s, v, pose), false); assert.equal(hasLineOfSight(s, before, after), false);
  assert.equal(ramVehicleWall(s, v, pose), true);
  assert.equal(s.destruction.breaches.length, 1);
  assert.equal(s.world.buildings[0].breaches[0].width, 80);
  assert.equal(vehiclePoseClear(s, v, pose), true);
  assert.equal(vehiclePoseClear(s, v, { x: 240, y: 300, angle: 0 }), true, 'the hull fits the physical gap');
  assert.equal(vehiclePoseClear(s, v, { x: 240, y: 230, angle: 0 }), false, 'the facade outside the cut remains solid');
  assert.equal(hasLineOfSight(s, before, after), true);
  assert.notEqual(getMovementSolids(s.world), solids, 'geometry revision invalidates cached collision');
  assert.equal(syncBuildingDamage(remote.world, JSON.parse(JSON.stringify(s.destruction))).changed, true);
  assert.deepEqual(getMovementSolids(remote.world), getMovementSolids(s.world));
  assert.equal(vehiclePoseClear(remote, v, pose), true);
  assert.equal(vehiclePoseClear(remote, v, { x: 240, y: 230, angle: 0 }), false);
  assert.equal(syncBuildingDamage(remote.world, structuredClone(s.destruction)).changed, false, 'repeated snapshots cannot widen the opening');
  assert.equal(ramVehicleWall(s, v, pose), false, 'one contact cannot repeat during the ram cooldown');
});

test('disabled destruction never banks wall damage for a later enabled impact', () => {
  const s = arena('masonry', { destruction: false });
  assert.equal(shell(s).changed, false); assert.equal(shell(s).changed, false);
  const v = tank(s); assert.equal(ramVehicleWall(s, v, { x: 144, y: 300, angle: 0 }), false);
  s.world.destructionOptions.enabled = true; s.scenarioConfig.destruction = true;
  assert.equal(shell(s).created.length, 0);
  assert.equal(shell(s).created.length, 1);
});
