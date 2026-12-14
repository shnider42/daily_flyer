import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame } from '../public/scenario-combat.mjs';
import { scenarioVehicleRoute } from '../public/scenario-generator.mjs';
import { updateScenarioVehicles } from '../public/scenario-vehicle-control.mjs';
import { vehiclePoseClear } from '../public/armored-vehicles.mjs';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
const DT = .05;

for (const vehicleDifficulty of ['basic', 'medium', 'hardcore']) {
  const vehicleCount = vehicleDifficulty === 'basic' ? 2 : 1;
  test(`${vehicleDifficulty} AI crews pass generated urban waypoints and a road turn with ${vehicleCount} hulls per faction`, () => {
    const s = createScenarioGame({ config: { seed: 20261212, mapSeed: 20261212,
      playMode: 'spectate', observerMode: 'civilian', mapType: 'urban', mapSize: 2600,
      vehicles: true, vehicleCount, vehicleClass: 'medium', vehicleDifficulty,
      alliedSquads: 0, enemySquads: 0, civilians: false, artillery: false,
      dynamicEvents: false, reinforcements: false, timeLimit: 600, scoreLimit: 300 } });
    // Exercise the real generated hulls, road graph, solids and AI drivers.
    // Infantry combat is outside this route regression and must not block a
    // road or kill a driver before the controller reaches its first corner.
    for (const a of [...s.squad, ...s.allies]) if (a.vehicleId == null) {
      a.alive = false; a.active = false;
    }
    const records = new Map();
    for (const v of s.vehicles) {
      const goal = { x: s.world.width * .5, y: s.world.height * (v.faction === 'blue' ? .18 : .82) };
      const route = scenarioVehicleRoute(s.world, v, goal, Math.hypot(v.hullLength, v.hullWidth) / 2 + 3);
      const corner = route.findIndex((p, i) => i < route.length - 1 &&
        turn(bearing(route[i - 1] || v, p), bearing(p, route[i + 1])) > .2);
      assert.ok(corner >= 0, `${v.faction}: route contains an actual road turn`);
      assert.ok(route.length > corner + 1, `${v.faction}: route continues after the corner`);
      const crew = s.allies.filter(a => a.vehicleId === v.id);
      assert.equal(crew.length, 2, `${v.faction}: real driver and gunner`);
      assert.ok(crew.every(a => v.crew[a.vehicleSeat] === a.id));
      records.set(v.id, { goal, route, corner, travel: 0, closestCorner: Infinity, closestAfter: Infinity });
    }
    assert.equal(records.size, vehicleCount * 2, 'all hulls on both factions are exercised independently');
    for (let frame = 0; frame < 900; frame++) {
      const before = new Map(s.vehicles.map(v => [v.id, { x: v.x, y: v.y, speed: v.speed }]));
      s.time += DT;
      updateScenarioVehicles(s, {}, DT, { goal: v => records.get(v.id).goal });
      for (const v of s.vehicles) {
        const r = records.get(v.id), previous = before.get(v.id), moved = distance(v, previous);
        r.travel += moved;
        r.closestCorner = Math.min(r.closestCorner, distance(v, r.route[r.corner]));
        r.closestAfter = Math.min(r.closestAfter, distance(v, r.route[r.corner + 1]));
        assert.ok(moved <= Math.max(Math.abs(previous.speed), Math.abs(v.speed)) * DT + 1e-6,
          `${v.faction}: physical movement cannot teleport between route points`);
        assert.ok(vehiclePoseClear(s, v, v), `${v.faction}: full hull respects generated solids and other vehicles`);
      }
    }
    for (const v of s.vehicles) {
      const r = records.get(v.id);
      assert.ok(r.travel > 300, `${v.faction}: progress is substantial, not a few units before stopping`);
      assert.ok(r.closestCorner < 25, `${v.faction}: driver reaches the road corner`);
      assert.ok(r.closestAfter < 25, `${v.faction}: driver advances onto the road after turning`);
    }
  });
}
