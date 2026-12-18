import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, BASE_DISTANCE, STEP } from '../public/engine.mjs';
import { tagSweepDelay, runnerSlideStatus } from '../public/close-play.mjs';
import { closePlayReviewState, ReplayRecorder } from '../public/replay.mjs';
import { presentationRunner, tagReplayShot, fieldCues } from '../public/play-presentation.mjs';

function advance(game, until, recorder = null) {
  for (let i = 0; i < 10 / STEP; i++) {
    recorder?.observe(game.state);
    if (until(game.state)) return;
    game.update(STEP);
  }
  assert.fail(`Play did not reach expected state in ${game.state.phase}/${game.state.play?.stage}`);
}

function approach({ base = 2, gap = .87, sliding = true, atBag = .25, speed = 7 } = {}) {
  const game = new BaseballGame({ seed: 2003, humanSides: [0, 1] }), s = game.state;
  const bag = BASES[base], start = BASES[base - 1];
  const point = metres => ({ x: bag.x + (start.x - bag.x) * metres / BASE_DISTANCE, z: bag.z + (start.z - bag.z) * metres / BASE_DISTANCE });
  const runner = game._liveRunner({ id: 21, name: 'Casey', number: 7, speed, side: 0 }, base - 1);
  const f = s.fielders.find(f => f.id === (base === 4 ? 'C' : base + 'B'));
  Object.assign(s, { time: 10, tick: 1200, phase: 'live', phaseStartedAt: 8, runners: [runner] });
  s.play = { kind: base === 1 ? null : 'steal', stage: 'throw', fair: true, hitAt: 8, initialOuts: 0, maxDistance: 20,
    batter: base === 1 ? runner : null, outs: [], runCrossings: [], lastActionAt: 9, decisionUntil: 12, throw: { base, leg: 'base' } };
  Object.assign(runner, point(gap), { pathPosition: base - gap / BASE_DISTANCE, prevPathPosition: base - gap / BASE_DISTANCE,
    runVelocity: 7, manual: true, safe: false, targetBase: base, prevX: point(gap).x, prevZ: point(gap).z });
  if (sliding) Object.assign(runner, { sliding: true, slideStartedAt: 9.8, slideDirection: 1, slideBase: base, slideQuality: 'ready', slideReach: .43 });
  Object.assign(f, point(atBag), { prevX: point(atBag).x, prevZ: point(atBag).z, speed: 0, fielding: .9 });
  const receive = (y, at = s.time) => {
    game._fieldBall(f, 'receive', { y, at, dx: 0, dz: 0 });
    s.play.coverBase = base;
    game._resolvePossession(f, s.time);
  };
  return { game, s, f, runner, receive };
}

test('a low throw wins a tag that a high throw loses at the same catch time', () => {
  const low = approach(), high = approach();
  low.receive(.28); high.receive(1.65);
  for (const { game, s, runner, f } of [low, high]) {
    assert.equal(s.closePlay, null, 'the catch itself must not produce a tag');
    game.update(STEP);
    assert.equal(f.action, 'tag');
    assert.equal(f.tagRunnerId, runner.id);
    assert.ok(f.actionStartedAt < f.tagReadyAt);
    advance(game, s => s.closePlay);
    assert.equal(f.tagReadyAt, s.closePlay.tagAt);
    assert.ok(s.closePlay.tagAt >= s.play.possessionAt);
    assert.equal(s.closePlay.type, 'tag');
  }
  assert.equal(low.runner.out, true);
  assert.equal(high.runner.out, false);
  assert.equal(high.s.closePlay.call, 'safe');
  assert.ok(low.s.closePlay.tagAt < high.runner.slideTouchAt);
  assert.ok(high.s.closePlay.tagAt > high.runner.slideTouchAt);
  const catchPoint = { at: 10, y: 1, dx: -.6, dz: 0 };
  const sweep = tagSweepDelay({ x: 0, z: 0, fielding: .9 }, { x: 1, z: 0 }, catchPoint);
  assert.ok(sweep > tagSweepDelay({ x: 0, z: 0, fielding: .9 }, { x: -1, z: 0 }, catchPoint));
  assert.ok(sweep < tagSweepDelay({ x: 0, z: 0, fielding: .3 }, { x: 1, z: 0 }, catchPoint));
});

test('the plate runner finishes crossing home in a replay and a late glove cannot erase the run', () => {
  const { game, s, runner, receive } = approach({ base: 4 });
  const recorder = new ReplayRecorder();
  recorder.observe(s);
  receive(1.65);
  advance(game, s => s.phase === 'result', recorder);
  assert.equal(s.closePlay.call, 'safe');
  assert.equal(s.score[0], 1); assert.equal(s.lineScore[0][0], 1);
  const frames = recorder.availableFor(s).frames;
  const touch = frames.find(frame => frame.runners[0].scored);
  assert.equal(touch.runners[0].scoredAt, runner.slideTouchAt);
  assert.ok(touch.time < s.closePlay.tagAt, 'capture the touch even between ordinary replay frames');
  const before = structuredClone(touch.runners[0]);
  const after = presentationRunner({ ...touch, time: touch.time + .25 }, touch.runners[0]);
  assert.ok(after && after.scored && after.x > before.x && after.z < before.z);
  assert.equal(presentationRunner({ ...touch, time: touch.time + 2 }, touch.runners[0]), null);
  assert.deepEqual(before, touch.runners[0]);
});

test('a close force depends on foot and ball together, even when the runner arrives within the same step', () => {
  for (const early of [true, false]) {
    const { game, s, runner, receive } = approach({ base: 1, gap: .03, atBag: .1, sliding: false });
    const start = s.time;
    s.time += STEP; s.tick++;
    game._updateRunners();
    assert.ok(runner.touchedAt[1] > start && runner.touchedAt[1] < s.time);
    receive(1.65, start + (early ? .001 : .007));
    assert.equal(runner.out, early);
    assert.equal(s.closePlay.type, 'force');
    assert.equal(s.closePlay.call, early ? 'out' : 'safe');
    assert.equal(s.closePlay.reviewable, false);
    assert.equal(closePlayReviewState({ ...s, phase: 'result' }).canChallenge, false);
    assert.equal(game.drainEvents().some(event => event.type === 'safe'), !early);
    game._finishLive();
    assert.equal(s.hits[0], early ? 0 : 1, 'a later provisional touch cannot create a hit');
  }
});

test('a lead followed by a return requires a fresh touch, even inside the trailing-foot radius', () => {
  const game = new BaseballGame({ humanSides: [0, 1] }), s = game.state;
  s.bases[0] = { id: 21, number: 3, side: 0, speed: 7 };
  game._ready();
  const r = s.runners[0];
  game.command({ type: 'lead', runnerId: r.id, amount: 1, side: 0 });
  advance(game, () => r.pathPosition > 1.08);
  assert.ok(r.leftAt[1] > r.touchedAt[1]);
  game.command({ type: 'lead', runnerId: r.id, amount: 0, side: 0 });
  advance(game, () => (r.pathPosition - 1) * BASE_DISTANCE < .25);
  assert.equal(game._runnerSafeAt(r, s.time), false);
  advance(game, () => r.pathPosition === 1);
  assert.equal(game._runnerSafeAt(r, s.time), true);
});

test('a manual slide back after a catch beats the appeal with the leading foot and delays the queued advance', () => {
  const { game, s, f, runner } = approach({ base: 3, sliding: false });
  Object.assign(s.play, { caught: true, stage: 'held', throw: null, fielder: 'CF', coverBase: null, kind: null, heldAt: 9, throwReadyAt: 9 });
  Object.assign(runner, { pathPosition: 2.08, prevPathPosition: 2.08, targetBase: 2, tagRequired: true,
    taggedAt: null, runVelocity: -7, leftAt: { 2: 8 } });
  assert.equal(runnerSlideStatus(runner).window, 'ready');
  assert.ok(game.command({ type: 'run', runnerId: runner.id, action: 'slide', side: 0 }));
  assert.ok(game.command({ type: 'run', runnerId: runner.id, base: 3, side: 0 }));
  advance(game, () => Number.isFinite(runner.slideTouchAt));
  assert.equal(runner.taggedAt, runner.slideTouchAt);
  assert.ok(runner.pathPosition > 2, 'leading foot touches before the center of the body arrives');
  Object.assign(f, BASES[2], { prevX: BASES[2].x, prevZ: BASES[2].z });
  game._fieldBall(f); game._resolvePossession(f, s.time);
  assert.equal(runner.out, false);
  advance(game, () => runner.tagReady);
  assert.equal(runner.targetBase, 3);
  assert.ok(runner.reactionAt > s.time);
  game.update(.20);
  assert.equal(runner.pathPosition, 2, 'a sliding runner has to come back to his feet');
});

test('a real steal keeps the glove sweep and deterministic outcome through snapshot and replay', () => {
  const game = new BaseballGame({ seed: 2003, difficulty: 'club', humanSides: [0, 1] }), s = game.state;
  s.bases[0] = { id: 21, number: 5, side: 0, speed: 7 }; game._ready();
  const recorder = new ReplayRecorder();
  assert.ok(game.command({ type: 'steal', runnerId: 21, side: 0 }));
  assert.ok(game.command({ type: 'pitch', pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 }, side: 1 }));
  advance(game, state => state.phase === 'live', recorder);
  game.command({ type: 'throw', side: 1, base: 2 });
  advance(game, state => state.fielders.some(f => f.action === 'tag'), recorder);
  assert.ok(s.play.catchPoint?.y > .5);
  assert.equal(s.closePlay, null);
  const restored = new BaseballGame().restore(JSON.parse(JSON.stringify(game.snapshot())));
  advance(game, state => state.phase === 'result', recorder);
  advance(restored, state => state.phase === 'result');
  assert.deepEqual(game.snapshot(), restored.snapshot());
  assert.equal(s.result.kind, 'caughtStealing');
  const clip = recorder.availableFor(s);
  assert.ok(clip.frames.some(frame => frame.time < clip.closePlay.at && frame.fielders.some(f => f.tagRunnerId === 21 && f.tagReadyAt > frame.time)));
  const events = game.drainEvents(), receipt = events.find(event => event.type === 'fielded' && event.kind === 'receive');
  assert.equal(receipt.base, 2);
  assert.ok(receipt.time < clip.closePlay.tagAt);
  assert.equal(events.filter(event => event.type === 'tag-call').length, 1);
});

test('rundown replays center on contact and reviewed detail distinguishes recorded touches from projected ones', () => {
  const closePlay = { id: 'middle', runnerName: 'Ari', base: 2, lane: 1, type: 'tag', point: { x: 9.7, z: 29.1 },
    call: 'out', status: 'confirmed', reviewed: true, margin: -.027, touchRecorded: true };
  const state = { phase: 'result', closePlay }, shot = tagReplayShot(state, true, { replay: { active: true, camera: 'tag' } });
  assert.equal(shot.look.x, -9.7); assert.equal(shot.look.z, 29.1);
  assert.match(closePlayReviewState(state).detail, /27 ms/);
  Object.assign(closePlay, { touchRecorded: false, shortBy: .25 });
  assert.match(closePlayReviewState(state).detail, /10 inches/);
  const corrected = { ...closePlay, at: 4.1, correctCall: 'safe', status: 'overturned' };
  const cues = fieldCues({ ...state, time: 4.2, play: {}, closePlay: corrected });
  assert.equal(cues.outcome.call, 'safe');
  assert.equal(corrected.call, 'out', 'the original call stays in the replay record');
  closePlay.reviewed = false;
  assert.doesNotMatch(closePlayReviewState(state).detail, /inches|ms/);
});

test('a runner who previously slid in has to touch again after rounding the bag', () => {
  const { game, s, runner } = approach({ base: 2, gap: .61 });
  Object.assign(s.play, { stage: 'held', fielder: 'CF', throw: null, heldAt: 10, possessionAt: 10, throwReadyAt: 10 });
  advance(game, () => runner.pathPosition === 2);
  const oldTouch = runner.touchedAt[2];
  assert.ok(game.command({ type: 'run', side: 0, runnerId: runner.id, base: 3 }));
  advance(game, () => runner.pathPosition > 2.02);
  assert.ok(game.command({ type: 'run', side: 0, runnerId: runner.id, action: 'retreat' }));
  advance(game, () => runner.pathPosition === 2);
  assert.equal(runner.safe, true);
  assert.ok(runner.touchedAt[2] > oldTouch);
});

test('a catcher covers a steal of home with the ball instead of winding up to throw to himself', () => {
  const game = new BaseballGame({ humanSides: [0], seed: 2003 }), s = game.state;
  s.bases[2] = { id: 21, number: 3, side: 0, speed: 7 };
  game._ready();
  const runner = s.runners[0];
  game._beginSteal(runner, s.time);
  game._beginRunningPlay('steal');
  advance(game, s => s.phase === 'result');
  assert.equal(s.result.kind, 'caughtStealing');
  assert.equal(s.closePlay.fielderId, 'C');
  assert.equal(s.closePlay.base, 4);
  assert.equal(game.drainEvents().some(event => event.type === 'throw' || event.type === 'transfer'), false);
});
