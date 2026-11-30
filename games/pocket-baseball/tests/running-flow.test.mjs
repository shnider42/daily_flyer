import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, BASE_DISTANCE, BALL_RADIUS, STEP } from '../public/engine.mjs';
import { advanceRunner, runnerSprintSpeed, runnerTravelTime } from '../public/running.mjs';
import { planThrow, stepThrow, throwTravelTime } from '../public/throwing.mjs';

function advance(game, predicate, seconds = 15) {
  for (let i = 0; i < seconds / STEP; i++) { if (predicate()) return; game.update(STEP); }
  assert.fail(`Timed out in ${game.state.phase}/${game.state.play?.stage}`);
}
function live({ occupied = [], outs = 0, humanSides = [0, 1] } = {}) {
  const game = new BaseballGame({ seed: 7143, humanSides: [0, 1] }), s = game.state;
  Object.assign(s, { time: 5, tick: 600, phase: 'pitch', outs });
  s.bases = [1, 2, 3].map(base => occupied.includes(base) ? { id: 20 + base, number: base, side: 0, speed: 7 } : null);
  s.pitch = { id: 1, type: 'fastball', mph: 94, quality: 1, target: { x: .04, y: 1.04, z: 0 },
    start: { x: -.32, y: 1.88, z: 18.44 }, breakX: .04, breakY: .06, duration: 1,
    releaseAt: 4, contactAt: 5, resolved: false, aiSwing: null };
  assert(game.command({ type: 'swing', side: 0, time: 5, aim: { x: 0, y: 0 } }));
  game.options.humanSides = s.options.humanSides = humanSides;
  for (const f of s.fielders) f.cleanFieldUntil = 100;
  return game;
}
function place(f, point) { Object.assign(f, point, { prevX: point.x, prevZ: point.z }); }

test('fast runners accelerate out of the box and cover a full base sooner while slow ratings still matter', () => {
  const times = [5.5, 8].map(speed => {
    const runner = { speed, pathPosition: 0, runVelocity: 2.4 };
    const prediction = runnerTravelTime(runner, 1, BASE_DISTANCE);
    let elapsed = 0;
    while (runner.pathPosition < 1 && elapsed < 8) {
      const old = runner.pathPosition;
      runner.pathPosition = advanceRunner(runner, 1, STEP, BASE_DISTANCE); elapsed += STEP;
      assert(runner.pathPosition >= old && runner.pathPosition - old <= runnerSprintSpeed(runner) * STEP / BASE_DISTANCE + 1e-9);
    }
    assert.equal(runner.pathPosition, 1); assert.equal(runner.runVelocity, 0);
    assert(Math.abs(elapsed - prediction) < .03);
    assert(elapsed < BASE_DISTANCE / speed, 'the sprint upgrade must improve an entire base, not only peak speed');
    return elapsed;
  });
  assert(times[0] > times[1] + 1);
});

test('a runner keeps momentum through an intermediate bag and plants before reversing', () => {
  const runner = { speed: 7.4, pathPosition: .97, runVelocity: runnerSprintSpeed({ speed: 7.4 }) };
  let lastSpeed = runner.runVelocity;
  while (runner.pathPosition < 1.04) {
    runner.pathPosition = advanceRunner(runner, 2, STEP, BASE_DISTANCE);
    assert(runner.runVelocity > 5, 'rounding first cannot insert a standstill');
    lastSpeed = runner.runVelocity;
  }
  const before = runner.pathPosition;
  runner.pathPosition = advanceRunner(runner, 1, STEP, BASE_DISTANCE);
  assert.equal(runner.pathPosition, before); assert(runner.runVelocity > 0 && runner.runVelocity < lastSpeed);
  for (let i = 0; i < 60; i++) runner.pathPosition = advanceRunner(runner, 1, STEP, BASE_DISTANCE);
  assert(runner.pathPosition < before); assert(runner.pathPosition >= 1);
});

test('a descending ball with no reachable air catch releases runners before the bounce', () => {
  const game = live({ occupied: [1] }), s = game.state, runner = s.runners.find(r => r.fromBase === 1);
  for (const f of s.fielders) { place(f, { x: -65, z: 12 }); f.speed = 0; }
  Object.assign(s.ball, { x: 40, y: 6, z: 85, vx: 2, vy: -5, vz: 1, bounced: false });
  for (let i = 0; i < 60; i++) game.update(STEP);
  assert.equal(s.ball.bounced, false); assert.equal(s.play.defense.air, false);
  assert(runner.pathPosition > 1.005, 'the runner should break on the readable flight before ground contact');
});

test('a readable fly preserves an existing lead and returns in time to tag a reachable catch', () => {
  const game = live({ occupied: [3] }), s = game.state, runner = s.runners.find(r => r.fromBase === 3);
  Object.assign(runner, { pathPosition: 3 + 2.4 / BASE_DISTANCE, prevPathPosition: 3 + 2.4 / BASE_DISTANCE,
    leadDistance: 2.4, leadLevel: 1, x: -19.4 + 2.4 / Math.SQRT2, z: 19.4 - 2.4 / Math.SQRT2 });
  runner.prevX = runner.x; runner.prevZ = runner.z;
  const center = s.fielders.find(f => f.id === 'CF'); place(center, { x: 0, z: 83 });
  Object.assign(s.ball, { x: 0, y: 14, z: 83, vx: 0, vy: 0, vz: 0, bounced: false });
  for (let i = 0; i < 24; i++) game.update(STEP);
  assert.equal(runner.pathPosition, 3 + 2.4 / BASE_DISTANCE, 'a read must not erase an established lead immediately');
  advance(game, () => s.play.caught);
  assert(runner.pathPosition <= 3.025, 'the runner should be near the bag when the catch occurs');
  assert.equal(runner.targetBase, 3, 'assistance must not override the human tag-up decision');
});

test('throw arrival estimates account for real grass hops across arm strengths', () => {
  for (const arm of [.25, .60, .95]) for (const range of [30, 75, 110]) {
    const from = { x: 0, y: 1.45, z: range }, target = { x: 0, y: 1.25, z: 0 };
    const plan = planThrow(from, target, { arm }), ball = { ...from, vx: plan.vx, vy: plan.vy, vz: plan.vz };
    let elapsed = 0;
    while (ball.z > 0 && elapsed < 15) { stepThrow(ball, STEP); elapsed += STEP; }
    const prediction = throwTravelTime(from, target, { arm });
    if (prediction === 99) { assert(ball.z > 0); assert(Math.hypot(ball.vx, ball.vz) < .01, 'a short weak-arm throw must be recognized as unreachable'); }
    else assert(Math.abs(elapsed - prediction) < .13, `arm ${arm}, ${range} m: actual ${elapsed}, estimate ${prediction}`);
  }
});

test('a deep outfield cutoff sets up toward second when only the batter is running', () => {
  const game = live(), s = game.state;
  Object.assign(s.ball, { x: 0, y: 12, z: 101, vx: 0, vy: -2, vz: 0, bounced: false });
  game._positionFlightDefense();
  assert.equal(s.play.defense.cutoff.base, 2);
  const cutoff = s.fielders.find(f => f.id === s.play.defense.cutoff.fielder);
  const second = s.fielders.find(f => f.assignment === 'cover' && f.assignmentBase === 2);
  assert(second && cutoff && second.id !== cutoff.id);
  assert.equal(cutoff.assignment, 'cutoff');
});

test('an automatic cutman reassesses the live runner instead of blindly continuing the old home throw', () => {
  const game = live({ occupied: [1], humanSides: [0] }), s = game.state;
  const batter = s.runners.find(r => r.fromBase === 0); batter.out = true;
  const runner = s.runners.find(r => r.fromBase === 1);
  Object.assign(runner, { pathPosition: 2, prevPathPosition: 2, base: 2, highestBase: 2, targetBase: 3,
    x: 0, prevX: 0, z: 38.8, prevZ: 38.8, touchedAt: { 1: 0, 2: 4 }, speed: 1, manual: true, safe: false });
  const source = s.fielders.find(f => f.id === 'LF'); place(source, { x: -20, z: 100 });
  source.arm = .25; source.accuracy = 1;
  game._fieldBall(source); game._prepareThrow(4);
  advance(game, () => s.play.relay?.stage === 'received');
  assert.equal(s.play.throw.base, 4, 'the ball already in flight keeps its original target');
  assert.equal(s.play.queuedBase, 3, 'the next leg should address the current lead runner');
  advance(game, () => s.play.throwCount === 2);
  assert.equal(s.play.throw.base, 3);
});

test('CPU steal selection distinguishes running speed and catcher arm before the pitch is known', () => {
  const counts = [0, 0];
  for (let i = 1; i <= 200; i++) for (let favorable = 0; favorable < 2; favorable++) {
    const game = new BaseballGame({ seed: (i * 2654435761) >>> 0, humanSides: [1] }), s = game.state;
    s.bases = [{ id: 20, speed: favorable ? 8.1 : 5.4, side: 0 }, null, null]; game._ready();
    s.fielders.find(f => f.id === 'C').arm = favorable ? .35 : .95;
    s.phaseTime = .5; game._cpuRunningDecisions();
    counts[favorable] += Number(s.runners[0].stealQueued);
    assert.equal(s.pitch, null, 'the decision is made without a future pitch');
  }
  assert(counts[1] > counts[0] + 20, `favorable ${counts[1]}, unfavorable ${counts[0]}`);
});

test('acceleration and a change of direction survive snapshots deterministically', () => {
  const game = live(), s = game.state, runner = s.runners[0];
  Object.assign(s.ball, { x: 45, y: BALL_RADIUS, z: 83, vx: 0, vy: 0, vz: 0, bounced: true });
  for (const f of s.fielders) { place(f, { x: -65, z: 10 }); f.speed = 0; }
  game.command({ type: 'run', side: 0, runnerId: runner.id, base: 3 });
  advance(game, () => runner.pathPosition > 1.3);
  game.command({ type: 'run', side: 0, runnerId: runner.id, base: 1 }); game.update(STEP);
  const copy = new BaseballGame().restore(game.snapshot());
  for (let i = 0; i < 300; i++) { game.update(STEP); copy.update(STEP); }
  assert.deepEqual(copy.snapshot(), game.snapshot());
  assert.equal(runner.pathPosition, 1);
});
