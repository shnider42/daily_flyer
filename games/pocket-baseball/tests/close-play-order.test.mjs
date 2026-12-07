import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, BASE_DISTANCE, STEP } from '../public/engine.mjs';

function fixture({ outs = 0, kind = 'steal' } = {}) {
  const game = new BaseballGame({ seed: 2381, humanSides: [0, 1] }), s = game.state;
  Object.assign(s, { phase: 'live', time: 10, tick: 1200, outs, phaseStartedAt: 8, phaseTime: 2, runners: [], bases: [null, null, null] });
  s.pitch = { id: 1, resolved: true };
  s.play = { kind, stage: 'held', fair: true, hitAt: 8, age: 2, initialOuts: outs, initialBases: [null, null, null], batter: null,
    outs: [], runCrossings: [], fielder: '2B', ballKind: kind ? 'running' : 'batted', lastActionAt: 8, decisionUntil: 11,
    maxDistance: 50, heldAt: 9, possessionAt: s.time - STEP, throwReadyAt: 9, transferUntil: null, throw: null };
  const fielder = s.fielders.find(f => f.id === '2B');
  for (const f of s.fielders) Object.assign(f, { x: 70, z: 55, prevX: 70, prevZ: 55, speed: 0, hasBall: false });
  Object.assign(fielder, BASES[2], { prevX: BASES[2].x, prevZ: BASES[2].z, hasBall: true, fielding: .8 });
  Object.assign(s.ball, { x: fielder.x, y: 1.4, z: fielder.z, visible: true });
  game.drainEvents();
  return { game, s, fielder };
}

function place(runner, position, previous = position) {
  const at = path => {
    const low = Math.min(3, Math.floor(path)), fraction = path - low;
    return { x: BASES[low].x + (BASES[low + 1].x - BASES[low].x) * fraction,
      z: BASES[low].z + (BASES[low + 1].z - BASES[low].z) * fraction };
  };
  const now = at(position), before = at(previous);
  Object.assign(runner, now, { prevX: before.x, prevZ: before.z, pathPosition: position, prevPathPosition: previous,
    base: Math.floor(position), highestBase: Math.floor(position), safe: Number.isInteger(position) });
}

function addRunner(game, id, fromBase, position, targetBase) {
  const runner = game._liveRunner({ id, number: id, name: `Runner ${id}`, side: 0, speed: 7.4 }, fromBase);
  Object.assign(runner, { targetBase, manual: true, runVelocity: Math.sign(targetBase - position) * 7.4, touchedAt: fromBase ? { [fromBase]: 8 } : {} });
  place(runner, position);
  game.state.runners.push(runner);
  return runner;
}

test('two runners in the same tag sweep each receive one ordered out, independent of runner-array order', () => {
  for (const reverse of [false, true]) {
    const { game, s, fielder } = fixture({ outs: 1 });
    const advancing = addRunner(game, 31, 1, 1.9775, 2);
    const returning = addRunner(game, 32, 2, 2.0225, 2);
    assert.ok(returning.pathPosition - advancing.pathPosition >= .045 - 1e-9, 'the runners retain normal spacing along the base path');
    if (reverse) s.runners.reverse();
    game._resolvePossession(fielder, s.time);
    assert.equal(advancing.out, true);
    assert.equal(returning.out, true);
    assert.equal(s.outs, 3);
    assert.deepEqual(s.play.outs.map(out => out.runnerId), [31, 32]);
    const calls = game.drainEvents().filter(event => event.type === 'tag-call');
    assert.deepEqual(calls.map(event => event.runnerId), [31, 32]);
    assert.equal(s.closePlay.runnerId, 32);
    assert.equal(s.phase, 'result');
  }
});

test('an earlier third-out force prevents a later swept tag from publishing a call or locking its runner', () => {
  const { game, s, fielder } = fixture({ outs: 2, kind: null });
  const batter = addRunner(game, 41, 0, .5, 1);
  const laterTag = addRunner(game, 42, 2, 2.0225, 2);
  s.play.batter = batter;
  // Amplify the swept interval to make ordering unambiguous: foot on first
  // at the beginning, possible tag near second at its end. Movement tuning is
  // tested separately; no event after the third out may escape this resolver.
  Object.assign(fielder, { prevX: BASES[1].x, prevZ: BASES[1].z, x: BASES[2].x, z: BASES[2].z });
  game._resolvePossession(fielder, s.time);
  assert.equal(s.outs, 3);
  assert.equal(batter.out, true);
  assert.equal(s.play.outs.length, 1);
  assert.equal(s.play.outs[0].type, 'force');
  assert.equal(laterTag.out, false);
  assert.equal(laterTag.tagCallAt, undefined);
  assert.equal(laterTag.reviewStop, undefined);
  assert.equal(s.closePlay, null);
  assert.equal(game.drainEvents().filter(event => event.type === 'tag-call').length, 0);
});

test('an earlier third-out retouch also suppresses a later physical tag at the same bag', () => {
  const { game, s, fielder } = fixture({ outs: 2, kind: null });
  const caughtBatter = addRunner(game, 50, 0, .4, 1);
  Object.assign(caughtBatter, { out: true, outAt: 8.5 });
  const doubledOff = addRunner(game, 51, 2, 2.10, 2);
  Object.assign(doubledOff, { tagRequired: true, taggedAt: null });
  const laterTag = addRunner(game, 52, 1, 1.975, 2);
  place(laterTag, 1.975, 1.9728);
  Object.assign(s.play, { batter: caughtBatter, caught: true, catchAt: 8.5, catchFielder: 'CF' });
  game._resolvePossession(fielder, s.time);
  assert.equal(s.outs, 3);
  assert.equal(doubledOff.out, true);
  assert.equal(s.play.outs[0].type, 'retouch');
  assert.equal(laterTag.out, false);
  assert.equal(laterTag.tagCallAt, undefined);
  assert.equal(s.closePlay, null);
  assert.equal(game.drainEvents().some(event => event.type === 'tag-call'), false);
});

test('a safe runner who steps off the bag can be tagged by the same fielder without 1.5 metres of immunity', () => {
  const { game, s, fielder } = fixture();
  const runner = addRunner(game, 61, 1, 2, 2);
  runner.touchedAt[2] = s.time - .05;
  game._resolvePossession(fielder, s.time);
  assert.equal(s.closePlay.call, 'safe');
  assert.equal(runner.out, false);
  assert.equal(runner.reviewStop, undefined);
  assert.equal(game.command({ type: 'run', side: 0, runnerId: runner.id, base: 3 }), true);
  for (let step = 1; step <= 10 && !runner.out; step++) {
    s.tick++; s.time += STEP;
    const previous = runner.pathPosition;
    place(runner, previous + .0025, previous); // Constant 8.23 m/s departure.
    game._resolvePossession(fielder, s.time);
  }
  assert.equal(runner.out, true);
  assert.equal(s.outs, 1);
  assert.equal(s.closePlay.call, 'out');
  assert.ok(Math.hypot(runner.x - BASES[2].x, runner.z - BASES[2].z) < .7);
  const calls = game.drainEvents().filter(event => event.type === 'tag-call');
  assert.deepEqual(calls.map(event => event.call), ['safe', 'out']);
});

test('automatic slides require approach momentum and cannot replace the plant on a return command', () => {
  for (const velocity of [0, 6, -6]) {
    const { game } = fixture();
    const runner = addRunner(game, 71, 1, 1.07, 1);
    runner.runVelocity = velocity;
    const before = runner.pathPosition;
    game._updateRunners();
    assert.equal(runner.sliding, velocity === -6, 'only established momentum toward the bag should trigger the automatic slide');
    if (velocity === 6) {
      assert.equal(runner.pathPosition, before, 'the reversal still requires a plant');
      assert.ok(runner.runVelocity > 0 && runner.runVelocity < velocity, 'outward momentum brakes before it reverses');
    }
  }
});
