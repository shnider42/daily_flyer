import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, BASE_DISTANCE, STEP } from '../public/engine.mjs';
import { runnerSlideStatus, beginRunnerSlide, advanceSlidingRunner, runnerTagRadius, reviewTagEvidence, fieldTagCall } from '../public/close-play.mjs';

function tagFixture({ base = 2, id = 2, outs = 0, touched = true, localSide = 0, fromBase = base - 1, kind = 'steal', battingSide = 0, inning = 1, score = [0, 0] } = {}) {
  const game = new BaseballGame({ seed: 2104, localSide, humanSides: [localSide] }), s = game.state;
  Object.assign(s, { phase: 'live', time: 10, tick: 1200, outs, phaseStartedAt: 8, phaseTime: 2, battingSide, half: battingSide ? 'bottom' : 'top', inning, score: [...score],
    lineScore: score.map(runs => [runs, ...Array(inning - 1).fill(0)]) });
  const runner = game._liveRunner({ id, number: 7, name: 'Test runner', side: 0, speed: 7.4 }, fromBase);
  const position = touched ? base : base - .001;
  const index = Math.min(3, Math.floor(position)), fraction = position - index;
  Object.assign(runner, { targetBase: base, manual: true, pathPosition: position, prevPathPosition: position,
    x: BASES[index].x + (BASES[index + 1].x - BASES[index].x) * fraction,
    z: BASES[index].z + (BASES[index + 1].z - BASES[index].z) * fraction,
    safe: touched, base: touched ? base : fromBase, highestBase: touched ? base : fromBase,
    runVelocity: touched ? 0 : 7.4, stealing: true, slideUsed: true, slideBase: base });
  runner.prevX = runner.x; runner.prevZ = runner.z;
  if (!kind && fromBase === 0 && base > 1) runner.touchedAt[1] = 9;
  if (touched) runner.touchedAt[base] = s.time - .004;
  if (base === 4 && touched) { runner.scored = true; runner.scoredAt = runner.touchedAt[4]; }
  s.runners = [runner]; s.pitch = { id: 1, resolved: true };
  s.bases = [null, null, null];
  if (fromBase > 0) s.bases[fromBase - 1] = game._runnerRecord(runner);
  s.play = { kind, stage: 'held', fair: true, hitAt: 8, age: 2, initialOuts: outs,
    initialBases: structuredClone(s.bases), batter: kind ? null : runner,
    outs: [], runCrossings: runner.scored ? [{ runnerId: id, time: runner.scoredAt }] : [],
    fielder: '2B', ballKind: kind ? 'running' : 'batted', lastActionAt: 8, decisionUntil: 10,
    maxDistance: 50, heldAt: 10, possessionAt: 10, throwReadyAt: 10, transferUntil: null, throw: null };
  const fielder = s.fielders.find(f => f.id === '2B');
  for (const f of s.fielders) Object.assign(f, { x: 70, z: 55, prevX: 70, prevZ: 55, speed: 0, hasBall: false });
  Object.assign(fielder, BASES[base], { prevX: BASES[base].x, prevZ: BASES[base].z, hasBall: true });
  Object.assign(s.ball, { x: fielder.x, y: 1.4, z: fielder.z, visible: true });
  game._resolvePossession(fielder, s.time);
  return { game, s, runner, fielder };
}

function finish(game) {
  for (let i = 0; i < 600 && game.state.phase === 'live'; i++) game.update(STEP);
  if (game.state.phase === 'live') game._finishLive();
  assert.equal(game.state.phase, 'result');
}

test('a slide has a shared early / useful / late window, cannot be spammed, and does not help a force at first', () => {
  const runner = { fromBase: 1, base: 1, targetBase: 2, pathPosition: 2 - 4.5 / BASE_DISTANCE, speed: 7, runVelocity: 8 };
  assert.equal(runnerSlideStatus(runner).window, 'early');
  runner.pathPosition = 2 - 2.4 / BASE_DISTANCE;
  assert.equal(runnerSlideStatus(runner).window, 'ready');
  runner.pathPosition = 2 - .4 / BASE_DISTANCE;
  assert.equal(runnerSlideStatus(runner).window, 'late');
  assert.equal(beginRunnerSlide(runner, 5), true);
  assert.equal(beginRunnerSlide(runner, 5.01), false);
  assert.equal(runnerSlideStatus({ ...runner, fromBase: 0, targetBase: 1, pathPosition: .96, sliding: false, slideUsed: false }).enabled, false);
  assert.equal(runnerSlideStatus({ ...runner, out: true }).enabled, false);
  for (const runVelocity of [0, -7]) {
    const stoppedOrReversing = { ...runner, sliding: false, slideUsed: false, runVelocity };
    assert.equal(runnerSlideStatus(stoppedOrReversing).enabled, false);
    assert.equal(beginRunnerSlide(stoppedOrReversing, 6), false, 'a slide must not create or reverse momentum');
  }
});

test('early sliding loses speed while a lowered body reduces tag reach gradually, without teleporting', () => {
  const approach = metres => ({ fromBase: 1, base: 1, targetBase: 2, pathPosition: 2 - metres / BASE_DISTANCE, speed: 7, runVelocity: 8 });
  const early = approach(4.8), timed = approach(2.8);
  assert(beginRunnerSlide(early, 3)); assert(beginRunnerSlide(timed, 3));
  const upright = runnerTagRadius({}, .8, 3);
  assert.equal(runnerTagRadius(timed, .8, 3), upright);
  assert(runnerTagRadius(timed, .8, 3.15) < upright - .2);
  for (let i = 0; i < 20; i++) for (const r of [early, timed]) {
    const previous = r.pathPosition;
    r.pathPosition = advanceSlidingRunner(r, 2, STEP);
    assert(r.pathPosition > previous && r.pathPosition - previous < 8 * STEP / BASE_DISTANCE + 1e-9);
  }
  assert(early.runVelocity < timed.runVelocity - .4);
});

test('tag evidence is deterministic, ties are safe, and ordinary calls are never changed by a sight-line estimate', () => {
  assert.equal(reviewTagEvidence({ tagAt: 1, touchAt: 1 }).call, 'safe');
  assert.equal(reviewTagEvidence({ tagAt: 1, touchAt: 1.1 }).call, 'out');
  for (let eye = 0; eye < 15; eye++) {
    assert.equal(fieldTagCall({ tagAt: 1, touchAt: 1.1, reviewable: true }, eye), 'out');
    assert.equal(fieldTagCall({ tagAt: 1.1, touchAt: 1, reviewable: true }, eye), 'safe');
    assert.equal(fieldTagCall({ tagAt: 1.002, touchAt: 1, reviewable: false }, eye), 'safe');
  }
});

test('retirement immediately removes eligibility but keeps exact position, facing and slide evidence', () => {
  const { game, s, runner } = tagFixture({ touched: false, id: 2 });
  assert.equal(runner.out, true); assert.equal(s.outs, 1);
  assert.equal(runner.outAt, s.closePlay.tagAt); assert.equal(runner.outType, 'tag'); assert.equal(runner.outBase, 2);
  assert(Number.isFinite(runner.outX) && Number.isFinite(runner.outZ));
  const before = s.outs;
  assert.equal(game.command({ type: 'run', runnerId: runner.id, action: 'slide' }), false);
  for (let i = 0; i < 180; i++) game.update(STEP);
  assert.equal(s.outs, before); assert(s.runners.includes(runner));
});

test('an actual missed bang-bang call can be overturned, restores third-out bases, and is not a reroll', () => {
  const { game, s, runner } = tagFixture({ outs: 2 });
  assert.equal(s.closePlay.call, 'out'); assert.equal(s.closePlay.correctCall, 'safe');
  assert.equal(s.closePlay.reviewable, true); assert.equal(s.outs, 3); assert.equal(s.pending, 'half');
  const rng = s.rng, batterIndex = [...s.batterIndex], phaseStartedAt = s.phaseStartedAt;
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.equal(s.closePlay.status, 'overturned'); assert.equal(s.outs, 2); assert.equal(s.pending, 'pitch');
  assert.equal(s.bases[1].id, runner.id); assert.equal(runner.out, false);
  assert.equal(s.rng, rng); assert.deepEqual(s.batterIndex, batterIndex); assert.equal(s.phaseStartedAt, phaseStartedAt);
  const snapshot = game.snapshot();
  assert.equal(game.command({ type: 'challenge' }), false); assert.deepEqual(game.snapshot(), snapshot);
  assert.equal(game.command({ type: 'next' }), true); assert.equal(s.half, 'top'); assert.equal(s.closePlay, null);
});

test('a call that is correct is confirmed without changing score, outs, bases or batter', () => {
  const { game, s } = tagFixture({ touched: false, id: 2 });
  finish(game);
  const before = structuredClone({ score: s.score, outs: s.outs, bases: s.bases, batterIndex: s.batterIndex, rng: s.rng });
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.equal(s.closePlay.status, 'confirmed');
  assert.deepEqual({ score: s.score, outs: s.outs, bases: s.bases, batterIndex: s.batterIndex, rng: s.rng }, before);
});

test('defense can overturn a missed safe call and removes the runner without double counting the inning', () => {
  const { game, s, runner } = tagFixture({ touched: false, id: 6, localSide: 1, outs: 2 });
  assert.equal(s.closePlay.call, 'safe'); assert.equal(s.closePlay.correctCall, 'out');
  finish(game);
  assert.equal(s.outs, 2); assert.equal(s.bases[1].id, runner.id);
  assert.equal(game.command({ type: 'challenge', side: 1 }), true);
  assert.equal(s.closePlay.status, 'overturned'); assert.equal(s.outs, 3); assert.equal(s.pending, 'half');
  assert.equal(s.bases[1], null); assert.equal(runner.out, true); assert.equal(s.play.outs.length, 1);
});

test('home-plate review rebuilds the run and line score without scoring twice', () => {
  const { game, s } = tagFixture({ base: 4, id: 5, outs: 2 });
  // id + base + pitchId = 10 produces the same obstructed close-call view.
  assert.equal(s.closePlay.call, 'out'); assert.equal(s.closePlay.correctCall, 'safe');
  assert.equal(s.score[0], 0);
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.equal(s.score[0], 1); assert.equal(s.lineScore[0][0], 1); assert.equal(s.outs, 2);
  assert.equal(game.command({ type: 'challenge' }), false); assert.equal(s.score[0], 1);
});

test('an overturned third out at home can restore a walkoff without advancing the half inning', () => {
  const { game, s } = tagFixture({ base: 4, id: 5, outs: 2, localSide: 1, battingSide: 1, inning: 3, score: [2, 2] });
  assert.equal(s.pending, 'half'); assert.equal(s.outs, 3);
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.equal(s.pending, 'final'); assert.equal(s.outs, 2); assert.deepEqual(s.score, [2, 3]);
  assert.equal(s.lineScore[1][2], 1); assert.equal(s.half, 'bottom'); assert.equal(s.inning, 3);
  assert.equal(game.command({ type: 'next' }), true); assert.equal(s.phase, 'final');
});

test('a review preserves hit accounting and one batter advancement on a close out stretching a single', () => {
  const { game, s, runner } = tagFixture({ fromBase: 0, kind: null, outs: 2 });
  if (s.phase === 'live') game._finishLive();
  const indexAfter = s.batterIndex[0];
  assert.equal(s.hits[0], 1); assert.equal(s.result.bases, 1);
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.equal(s.hits[0], 1); assert.equal(s.result.bases, 2); assert.equal(s.batterIndex[0], indexAfter);
});

test('snapshot restore retains review evidence and stale, wrong-side or online challenges cannot alter a play', () => {
  const { game, s } = tagFixture({ outs: 2 });
  const restored = new BaseballGame().restore(game.snapshot());
  assert.equal(restored.command({ type: 'challenge', side: 1 }), false);
  assert.equal(restored.command({ type: 'challenge' }), true);
  assert.equal(game.command({ type: 'challenge' }), true);
  assert.deepEqual(restored.snapshot(), game.snapshot());
  game.options.humanSides = [0, 1];
  assert.equal(game.command({ type: 'challenge' }), false);
  assert.equal(game.command({ type: 'next' }), true);
  assert.equal(game.command({ type: 'challenge' }), false); assert.equal(s.closePlay, null);
});
