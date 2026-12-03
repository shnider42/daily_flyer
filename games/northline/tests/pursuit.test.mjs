import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, surfaceAt } from '../public/world.mjs';
import { cityPathTo, lineClear } from '../public/pursuit.mjs';
import { CAR_SPECS, createCar, drivePath, stepCar, resolveObstacles } from '../public/physics.mjs';
import { pointBehind } from '../public/race-rules.mjs';

test('pursuit begins on the current road position, without returning to the intersection behind', () => {
  const world = createCity();
  const from = { x: 908, y: 1662, heading: Math.PI / 2, vx: 0, vy: 180 };
  const to = { x: 920, y: 1902 };
  const path = cityPathTo(world, from, to);
  assert.deepEqual(path[0], { x: from.x, y: from.y });
  assert.deepEqual(path.at(-1), to);
  assert.ok(path[1].y > from.y, 'first waypoint remains ahead of the pursuing car');
  assert.ok(path.every(p => p.y >= from.y - 1), 'no detour to y=1440 intersection');
});

test('routing around a block follows connected road corridors without passing through buildings', () => {
  const world = createCity();
  const path = cityPathTo(world, { x: 932, y: 1800, heading: Math.PI / 2, vy: 120 }, { x: 1800, y: 1428 });
  assert.ok(path.length >= 3);
  for (let i = 1; i < path.length; i++) {
    assert.equal(lineClear(world, path[i - 1], path[i]), true);
    const count = Math.ceil(Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) / 20);
    for (let n = 0; n <= count; n++) {
      const t = n / count;
      assert.equal(surfaceAt(world, path[i - 1].x + (path[i].x - path[i - 1].x) * t,
        path[i - 1].y + (path[i].y - path[i - 1].y) * t), 1);
    }
  }
});

test('line of sight uses rectangle intersection, including thin walls between sample points', () => {
  const world = { obstacles: [{ x: 44, y: -10, w: 2, h: 20 }] };
  assert.equal(lineClear(world, { x: 0, y: 0 }, { x: 100, y: 0 }), false);
  assert.equal(lineClear(world, { x: 0, y: 15 }, { x: 100, y: 15 }), true);
});

test('both pursuit spawn positions close on a parked player despite repeated replanning', () => {
  const world = createCity(), player = { ...world.spawn };
  for (const behind of [240, 380]) {
    const start = pointBehind(world.racePath, behind);
    const cop = createCar(CAR_SPECS[3], start.x, start.y, start.heading);
    let replan = 0, path = [], nearest = Infinity;
    for (let frame = 0; frame < 12 * 60; frame++) {
      if ((replan -= 1 / 60) <= 0) { path = cityPathTo(world, cop, player); cop.aiTarget = 1; cop.aiFinished = false; replan = 1.4; }
      stepCar(cop, drivePath(cop, path, { targetSpeed: 260, laneOffset: -12, loop: false }), 1 / 60, surfaceAt(world, cop.x, cop.y));
      resolveObstacles(cop, world.obstacles, world);
      nearest = Math.min(nearest, Math.hypot(cop.x - player.x, cop.y - player.y));
    }
    assert.ok(nearest < 62, `cop ${behind}px behind reaches the player's block (${nearest.toFixed(1)}px)`);
    assert.equal(cop.damage, 0);
  }
});
