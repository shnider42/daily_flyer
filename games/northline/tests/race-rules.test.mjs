import test from 'node:test';
import assert from 'node:assert/strict';
import { makeProgress, updateProgress, rankingProgress, nearestPathIndex, pointBehind } from '../public/race-rules.mjs';

const square = [];
for (let x = 0; x < 400; x += 40) square.push({ x, y: 0 });
for (let y = 0; y < 400; y += 40) square.push({ x: 400, y });
for (let x = 400; x > 0; x -= 40) square.push({ x, y: 400 });
for (let y = 400; y > 0; y -= 40) square.push({ x: 0, y });

function travel(progress, car, path, destination, options = {}) {
  const origin = { ...car };
  const count = Math.max(1, Math.ceil(Math.hypot(destination.x - car.x, destination.y - car.y) / 4));
  let laps = 0;
  for (let i = 1; i <= count; i++) {
    car.x = origin.x + (destination.x - origin.x) * i / count;
    car.y = origin.y + (destination.y - origin.y) * i / count;
    if (updateProgress(progress, car, path, options).lapCompleted) laps++;
  }
  return laps;
}

test('stationary start does not consume nearby gates or award a lap', () => {
  const progress = makeProgress(square), car = { ...square[0] };
  for (let i = 0; i < 240; i++) updateProgress(progress, car, square);
  assert.equal(progress.passed, 0); assert.equal(progress.laps, 0); assert.equal(progress.target, 1);
  assert.equal(rankingProgress(progress, car, square), 0);
});

test('all gates in forward order complete exactly three laps', () => {
  const progress = makeProgress(square), car = { ...square[0] };
  let events = 0;
  for (let lap = 0; lap < 3; lap++) {
    for (let i = 1; i <= square.length; i++) events += travel(progress, car, square, square[i % square.length]);
    assert.equal(progress.laps, lap + 1);
    assert.equal(progress.finished, lap === 2);
  }
  assert.equal(events, 3); assert.equal(progress.passed, square.length * 3);
  assert.equal(rankingProgress(progress, car, square), 4800);
});

test('crossing the center and start repeatedly cannot skip ordered gates', () => {
  const progress = makeProgress(square), car = { ...square[0] };
  for (let lap = 0; lap < 6; lap++) {
    travel(progress, car, square, { x: 200, y: 200 }, { radius: 25 });
    travel(progress, car, square, { x: 400, y: 400 }, { radius: 25 });
    travel(progress, car, square, { x: 0, y: 400 }, { radius: 25 });
    travel(progress, car, square, square[0], { radius: 25 });
  }
  assert.equal(progress.laps, 0); assert.equal(progress.finished, false); assert.equal(progress.passed, 0);
});

test('driving a closed course backward never awards a lap', () => {
  const progress = makeProgress(square), car = { ...square[0] };
  for (let lap = 0; lap < 4; lap++) for (let i = square.length - 1; i >= 0; i--) travel(progress, car, square, square[i]);
  assert.equal(progress.laps, 0); assert.equal(progress.finished, false);
});

test('open route finishes once at its last gate without requiring a return', () => {
  const path = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 90, y: 0 }, { x: 90, y: 70 }, { x: 90, y: 160 }];
  const progress = makeProgress(path, false), car = { ...path[0] };
  for (let i = 1; i < path.length; i++) travel(progress, car, path, path[i]);
  assert.equal(progress.finished, true); assert.equal(progress.laps, 0); assert.equal(progress.passed, path.length - 1);
  assert.equal(progress.target, path.length - 1); assert.equal(rankingProgress(progress, car, path), 250);
  assert.equal(updateProgress(progress, car, path).advanced, 0);
});

test('a high-speed frame crosses a narrow gate without needing a sample in its circle', () => {
  const path = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 80, y: 0 }, { x: 120, y: 0 }];
  const progress = makeProgress(path, false);
  const result = updateProgress(progress, { x: 130, y: 3 }, path, { radius: 8, loop: false });
  assert.equal(result.advanced, 3); assert.equal(result.finished, true);
});

test('ranking interpolates only inside the next unpassed route segment', () => {
  const path = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  const progress = makeProgress(path, false);
  assert.equal(rankingProgress(progress, { x: 37, y: 0 }, path), 37);
  assert.equal(rankingProgress(progress, { x: 1000, y: 1000 }, path), 100);
});

test('grid placement follows road behind the starting line and handles wrapping', () => {
  const p = pointBehind(square, 150);
  assert.equal(p.x, 0); assert.equal(p.y, 150); assert.equal(p.heading, -Math.PI / 2);
  assert.deepEqual(pointBehind(square, 1750), p);
  assert.equal(nearestPathIndex(square, 81, 3), 2);
});
