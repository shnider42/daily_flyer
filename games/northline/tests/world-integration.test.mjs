import test from 'node:test';
import assert from 'node:assert/strict';
import { CAR_SPECS, createCar, stepCar, drivePath, resolveObstacles } from '../public/physics.mjs';
import { createCity, createCircuit, surfaceAt } from '../public/world.mjs';
import { EVENTS } from '../public/career.mjs';
import { makeProgress, updateProgress } from '../public/race-rules.mjs';

function simulate(world, path, { spec = CAR_SPECS[0], laps = 1, maxTime = 180, ...options } = {}) {
  const car = createCar(spec, path[0].x, path[0].y, Math.atan2(path[1].y - path[0].y, path[1].x - path[0].x));
  const progress = makeProgress(path, options.loop !== false);
  let offroad = 0, impacts = 0, time = 0;
  for (let frame = 0; frame < maxTime * 60; frame++) {
    const surface = surfaceAt(world, car.x, car.y);
    if (surface < 0.9) offroad++;
    stepCar(car, drivePath(car, path, options), 1 / 60, surface);
    if (resolveObstacles(car, world.obstacles, world) > 20) impacts++;
    updateProgress(progress, car, path, { radius: 65, laps, loop: options.loop !== false });
    assert.ok(Number.isFinite(car.x) && Number.isFinite(car.y) && Number.isFinite(car.speed), 'simulation remains finite');
    time = (frame + 1) / 60;
    if (progress.finished && (options.loop === false ? car.aiFinished : car.aiLaps >= laps)) break;
  }
  return { car, progress, time, impacts, offroadFraction: offroad / (time * 60) };
}

test('all authored road routes have continuous asphalt between their points', () => {
  const city = createCity();
  const paths = [
    ...['harbor', 'ridge', 'airfield'].map(id => { const world = createCircuit(id); return { world, points: world.racePath, loop: true }; }),
    { world: city, points: city.racePath, loop: true },
    ...city.trafficRoutes.map(points => ({ world: city, points, loop: true })),
    ...city.jobRoutes.map(route => ({ world: city, points: route.points, loop: false })),
  ];
  for (const { world, points, loop } of paths) {
    assert.ok(points.length >= 3);
    for (let i = 0; i < points.length - (loop ? 0 : 1); i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 24);
      for (let n = 0; n <= steps; n++) {
        const t = steps ? n / steps : 0;
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        assert.equal(surfaceAt(world, x, y), 1, `${world.id} route remains on asphalt`);
        assert.ok(!world.obstacles.some(rect => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h), 'route never crosses a building');
      }
    }
  }
});

test('starter car can earn each bronze license with margin and without leaving asphalt', () => {
  for (const id of ['harbor', 'ridge', 'airfield']) {
    const world = createCircuit(id);
    const event = EVENTS.find(item => item.kind === 'license' && item.world === id);
    const { car, progress, time, impacts, offroadFraction } = simulate(world, world.racePath);
    assert.equal(car.aiLaps, 1, `${id} completes a full lap`);
    assert.equal(progress.finished, true, `${id} also passes the actual ordered scoring gates`);
    assert.ok(time < event.bronzeTime * 0.8, `${id} bronze permits novice mistakes`);
    assert.equal(impacts, 0);
    assert.ok(offroadFraction < 0.02);
  }
});

test('all six drivetrains complete repeated laps on each circuit', () => {
  for (const id of ['harbor', 'ridge', 'airfield']) {
    const world = createCircuit(id);
    for (const spec of CAR_SPECS) {
      const { car, progress, impacts, offroadFraction } = simulate(world, world.racePath, { spec, laps: 2 });
      assert.equal(car.aiLaps, 2, `${spec.id} can follow ${id}`);
      assert.equal(progress.finished, true);
      assert.equal(impacts, 0);
      assert.ok(offroadFraction < 0.05, 'AI stays on the racing surface');
    }
  }
});

test('city traffic loops work in offset lanes without hitting buildings', () => {
  const world = createCity();
  for (const path of world.trafficRoutes) {
    for (const laneOffset of [-24, 24]) {
      const { car, impacts, offroadFraction } = simulate(world, path, { laps: 2, targetSpeed: 155, laneOffset });
      assert.equal(car.aiLaps, 2, 'traffic does not get stuck after its first loop');
      assert.equal(impacts, 0);
      assert.ok(offroadFraction < 0.03);
    }
  }
});

test('every open city job route can reach its endpoint without collisions', () => {
  const world = createCity();
  for (const route of world.jobRoutes) {
    const { car, progress, impacts, offroadFraction } = simulate(world, route.points, { loop: false });
    assert.equal(car.aiFinished, true, `${route.id} reaches the final checkpoint`);
    assert.equal(progress.finished, true, `${route.id} is scored as complete`);
    assert.equal(impacts, 0);
    assert.ok(offroadFraction < 0.03);
  }
});
