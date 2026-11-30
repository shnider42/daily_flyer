import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, BALL_RADIUS, STEP } from '../public/engine.mjs';
import { runnerControlState, runnerDiamondPoint, runnerPositionLabel } from '../public/runner-controls.mjs';

function live({ occupied = [], side = 0, mode = 'exhibition' } = {}) {
  const game = new BaseballGame({ seed: 7143, humanSides: [0, 1], localSide: side, mode });
  const s = game.state;
  Object.assign(s, { time: 5, tick: 600, phase: 'pitch', battingSide: side, half: side ? 'bottom' : 'top' });
  s.bases = [1, 2, 3].map(base => occupied.includes(base) ? { id: base + 20, number: base + 20, side, speed: 7 } : null);
  s.pitch = { id: 1, type: 'fastball', mph: 94, quality: 1, target: { x: .04, y: 1.04, z: 0 },
    start: { x: -.32, y: 1.88, z: 18.44 }, breakX: .04, breakY: .06,
    duration: 1, releaseAt: 4, contactAt: 5, resolved: false, aiSwing: null };
  assert.equal(game.command({ type: 'swing', side, time: 5, aim: { x: 0, y: 0 } }), true);
  Object.assign(s.ball, { x: 60, y: BALL_RADIUS, z: 70, vx: 0, vy: 0, vz: 0, bounced: true });
  // Keep the ball loose while observing the entire chosen route.
  for (const fielder of s.fielders) Object.assign(fielder, { x: -70, prevX: -70, z: 40, prevZ: 40, speed: 0 });
  return game;
}
function controls(game, runner) {
  return runnerControlState(runner, { forcedBase: game._forceBase(runner), blockedBases: [1, 2, 3, 4].filter(base => game._baseBlocked(runner, base)) });
}
function advance(game, predicate, seconds = 20) {
  for (let i = 0; i < seconds / STEP; i++) { if (predicate()) return; game.update(STEP); }
  assert.fail(`Timed out in ${game.state.phase}/${game.state.play?.stage}`);
}
function placeRunner(runner, position) {
  const lower = Math.min(3, Math.floor(position)), portion = position - lower;
  Object.assign(runner, { pathPosition: position, prevPathPosition: position, base: Math.floor(position),
    highestBase: Math.floor(position), safe: position === Math.floor(position), manual: true,
    x: BASES[lower].x + (BASES[lower + 1].x - BASES[lower].x) * portion,
    z: BASES[lower].z + (BASES[lower + 1].z - BASES[lower].z) * portion });
  runner.prevX = runner.x; runner.prevZ = runner.z;
  for (let base = Math.max(1, runner.fromBase); base <= Math.floor(position); base++) runner.touchedAt[base] = 4;
}

for (const side of [0, 1]) test(`side ${side} can choose third directly and must physically touch first and second`, () => {
  const game = live({ side }), runner = game.state.runners.find(r => r.fromBase === 0);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, base: 3, side: 1 - side }), false);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, base: 3, side }), true);
  assert.equal(runner.targetBase, 3); assert.equal(runner.base, 0);
  assert.equal(controls(game, runner).destination, 3);
  assert.equal(controls(game, runner).destinations.find(base => base.selected).base, 3);
  advance(game, () => runner.base === 3);
  assert.equal(runner.pathPosition, 3); assert.equal(runner.safe, true);
  assert.ok(runner.touchedAt[1] < runner.touchedAt[2]);
  assert.ok(runner.touchedAt[2] < runner.touchedAt[3]);
  assert.ok(game.state.time - game.state.play.hitAt > 10, 'a direct choice cannot teleport the runner across earlier bases');
});

test('the diamond blocks a holding lead runner and destinations beyond that runner', () => {
  const game = live({ occupied: [2] }), batter = game.state.runners.find(r => r.fromBase === 0), lead = game.state.runners.find(r => r.fromBase === 2);
  const state = controls(game, batter);
  assert.equal(state.destinations[0].enabled, true);
  for (const base of [2, 3, 4]) {
    assert.equal(state.destinations[base - 1].enabled, false);
    assert.match(state.destinations[base - 1].description, /2ND is occupied/);
    assert.equal(game.command({ type: 'run', runnerId: batter.id, base }), false);
  }
  assert.match(state.hint, /lead runner first/);
  assert.equal(game.command({ type: 'run', runnerId: lead.id, base: 3 }), true);
  assert.equal(controls(game, batter).destinations[1].enabled, true);
  assert.equal(controls(game, batter).destinations[2].enabled, false);
  assert.equal(game.command({ type: 'run', runnerId: batter.id, base: 2 }), true);
});

test('a forced runner sees the required bag and cannot choose RETURN into the force', () => {
  const game = live({ occupied: [1] }), runner = game.state.runners.find(r => r.fromBase === 1);
  placeRunner(runner, 1.3); runner.targetBase = 2;
  const state = controls(game, runner);
  assert.equal(state.destinations[0].enabled, false);
  assert.match(state.destinations[0].description, /Forced to 2ND/);
  assert.equal(state.canReturn, false); assert.equal(state.holdBase, 2);
  assert.match(state.hint, /Must touch 2ND/);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, base: 1 }), false);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, action: 'hold' }), true);
  assert.equal(runner.targetBase, state.holdBase);
});

test('a direct home choice displays the final destination but still physically retouches before a tag-up', () => {
  const game = live({ occupied: [2] }), runner = game.state.runners.find(r => r.fromBase === 2);
  placeRunner(runner, 2.15);
  const fielder = game.state.fielders.find(f => f.id === 'CF');
  Object.assign(fielder, { x: 0, z: 110, prevX: 0, prevZ: 110 });
  game.state.play.maxDistance = 110; game._catchFly(fielder, game.state.time);
  assert.equal(runner.tagRequired, true);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, base: 4 }), true);
  const state = controls(game, runner);
  assert.equal(state.destination, 4); assert.equal(runner.targetBase, 2);
  assert.match(state.targetLabel, /TAG 2ND → HOME/);
  assert.match(state.hint, /Retouch 2ND, then run to HOME/);
  const route = state.route.split(' ').map(point => point.split(',').map(Number));
  assert.deepEqual(route[1], runnerDiamondPoint(2));
  assert.deepEqual(route.at(-1), runnerDiamondPoint(4));
  advance(game, () => runner.tagReady, 4);
  assert.equal(runner.pathPosition, 2); assert.equal(runner.targetBase, 4);
  assert.ok(runner.taggedAt >= game.state.play.catchAt);
});

test('HOLD cancels a queued tag-up and practice keeps a manually selected destination', () => {
  const game = live({ occupied: [3], mode: 'practice' }), runner = game.state.runners.find(r => r.fromBase === 3);
  placeRunner(runner, 3.12);
  game.state.play.maxDistance = 100;
  const catcher = game.state.fielders.find(f => f.id === 'CF');
  Object.assign(catcher, { x: 0, prevX: 0, z: 100, prevZ: 100 });
  game._catchFly(catcher, game.state.time);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, base: 4 }), true);
  assert.equal(game.command({ type: 'run', runnerId: runner.id, action: 'hold' }), true);
  assert.equal(runner.tagQueued, false); assert.equal(controls(game, runner).destination, 3);
  advance(game, () => runner.tagReady, 4);
  assert.equal(runner.targetBase, 3);

  const practice = live({ mode: 'practice' }), batter = practice.state.runners.find(r => r.fromBase === 0);
  assert.equal(practice.command({ type: 'run', runnerId: batter.id, base: 2 }), true);
  advance(practice, () => batter.base === 2);
  for (let i = 0; i < 120; i++) practice.update(STEP);
  assert.equal(batter.targetBase, 2); assert.equal(batter.pathPosition, 2);
});

test('runner labels describe the current leg and the marker follows the same leg when returning', () => {
  const returning = { fromBase: 0, pathPosition: 1.5, base: 1, targetBase: 1 };
  const state = runnerControlState(returning);
  assert.equal(runnerPositionLabel(returning), '2ND → 1ST');
  assert.equal(state.destination, 1); assert.equal(state.returnBase, 1);
  assert.equal(state.holdBase, 1);
  assert.deepEqual(state.marker, [133, 53]);
  assert.equal(state.route, '133,53 154,58');
  assert.equal(runnerPositionLabel({ ...returning, pathPosition: 1 }), 'AT 1ST');
});
