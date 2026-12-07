import test from 'node:test';
import assert from 'node:assert/strict';
import { ReplayRecorder, ReplayController, sampleReplay, closePlayReviewState } from '../public/replay.mjs';
import { runnerSlideStatus } from '../public/close-play.mjs';

function tagRecording({ call = 'out', correctCall = 'safe', reviewable = true } = {}) {
  const recorder = new ReplayRecorder();
  const state = {
    options: { mode: 'exhibition', localSide: 0 }, time: 4, tick: 480, phase: 'live', phaseTime: 0, phaseStartedAt: 4,
    inning: 1, half: 'top', battingSide: 0, outs: 1, score: [0, 0], hits: [0, 0], errors: [0, 0], lineScore: [[0], [0]], batterIndex: [1, 0],
    pitch: { id: 8, elapsed: 1 }, play: { stage: 'throw', kind: 'steal', hitAt: 4 }, ball: { x: 2, y: 1, z: 20, visible: true },
    fielders: [{ id: 'SS', playerId: 'ss', x: 0, z: 38, hasBall: false }],
    runners: [{ id: 'runner', playerId: 'runner', name: 'Test Runner', x: 15, z: 23, fromBase: 1, targetBase: 2, pathPosition: 1.2, touchedAt: { 1: 3, privateKey: 'do not capture' } }],
    bases: [null, null, null],
  };
  for (let tick = 480; tick <= 984; tick++) {
    const time = tick / 120;
    Object.assign(state, { time, tick, phaseTime: time - 4 });
    Object.assign(state.runners[0], { x: Math.max(0, 15 - (time - 4) * 4.5), z: Math.min(38.8, 23 + (time - 4) * 4.5) });
    if (tick === 885) {
      state.closePlay = { id: 'tag-8', runnerId: 'runner', runnerName: 'Test Runner', fielderId: 'SS', base: 2, type: 'tag', call, correctCall,
        at: time, tagAt: time, touchAt: time - .012, touchRecorded: true, margin: .012, point: { x: 0, z: 38.8 }, reviewable, reviewed: false, status: 'available', challengeSide: call === 'out' ? 0 : 1,
        reviewSnapshot: { credentials: 'never record this' } };
      Object.assign(state.fielders[0], { hasBall: true });
      Object.assign(state.runners[0], { out: call === 'out', outAt: time, outX: 0, outZ: 38.8, outBase: 2, outType: 'tag', outSliding: true,
        outFacingX: -.7, outFacingZ: .7, sliding: true, slideStartedAt: time - .25, slideUntil: time + .4, slideBase: 2, slideQuality: 'ready' });
      state.runners[0].touchedAt[2] = time - .012;
    }
    if (tick === 984) Object.assign(state, { phase: 'result', phaseStartedAt: time, phaseTime: 0, result: { kind: call === 'out' ? 'caughtStealing' : 'stolenBase', title: call === 'out' ? 'OUT AT SECOND' : 'STOLEN BASE' } });
    recorder.observe(state);
  }
  return { state, recorder, clip: recorder.availableFor(state) };
}

test('a tag replay keeps the actual aftermath and bounded touch evidence without leaking its pending verdict', () => {
  const { state, recorder, clip } = tagRecording();
  assert.ok(clip);
  assert.equal(clip.closePlay.correctCall, undefined);
  assert.equal(clip.closePlay.touchRecorded, true);
  assert.equal(clip.closePlay.reviewSnapshot, undefined);
  assert.ok(clip.frames.some(frame => frame.time === 885 / 120), 'the call is sampled immediately between ordinary 20 Hz frames');
  const frame = clip.frames.find(frame => frame.runners[0].out);
  assert.equal(frame.runners[0].outSliding, true);
  assert.equal(frame.runners[0].outFacingX, -.7);
  assert.equal(frame.runners[0].slideQuality, 'ready');
  assert.deepEqual(Object.keys(frame.runners[0].touchedAt), ['1', '2']);
  assert.ok(Object.isFrozen(frame.runners[0].touchedAt));
  state.runners[0].touchedAt[2] = 999;
  state.closePlay.point.x = 999;
  assert.notEqual(frame.runners[0].touchedAt[2], 999);
  assert.equal(clip.closePlay.point.x, 0);
  assert.ok(recorder.frames.length <= recorder.maxFrames);
  assert.equal(JSON.stringify(clip).includes('never record this'), false);
});

test('the base camera has stable play context before the tag and supports quarter-speed and the call marker', () => {
  const { clip, state } = tagRecording();
  const original = structuredClone(state), replay = new ReplayController();
  assert.equal(replay.start(clip, { camera: 'tag' }), true);
  assert.equal(replay.speed, .5);
  assert.ok(replay.elapsed < clip.eventAt);
  const before = replay.sample();
  assert.equal(before.closePlay.runnerId, 'runner');
  assert.ok(before.time < before.closePlay.at);
  assert.equal(before.runners[0].out, undefined, 'future call context must not turn an earlier runner pose into an out');
  replay.setSpeed(.25);
  const start = replay.elapsed;
  replay.update(.2);
  assert.ok(Math.abs(replay.elapsed - start - .05) < 1e-9);
  assert.equal(replay.seekEvent(), true);
  assert.equal(replay.playing, false);
  assert.equal(replay.elapsed, clip.eventAt);
  assert.equal(replay.sample().runners[0].out, true);
  assert.deepEqual(state, original, 'transport and event inspection cannot command the simulation');
});

test('a reviewed outcome preserves original frames and call time while following the corrected result', () => {
  const { state, recorder, clip } = tagRecording();
  const frames = clip.frames, historical = structuredClone(frames), marker = clip.eventAt;
  Object.assign(state.closePlay, { reviewed: true, status: 'overturned', detail: 'Base touched before the tag.' });
  state.result = { kind: 'stolenBase', title: 'SAFE AT SECOND' };
  state.runners[0].out = false;
  assert.equal(recorder.refreshReview(state), true);
  const updated = recorder.availableFor(state);
  assert.equal(updated.frames, frames);
  assert.deepEqual(frames, historical);
  assert.equal(updated.eventAt, marker);
  assert.equal(updated.closePlay.correctCall, 'safe');
  assert.equal(updated.title, 'SAFE AT SECOND');
  assert.equal(sampleReplay(updated, marker).closePlay.status, 'overturned');
  recorder.observe(state);
  assert.equal(recorder.availableFor(state).frames, frames);
  assert.equal(recorder.refreshReview({ ...state, closePlay: { ...state.closePlay, id: 'another-play' } }), false);
});

test('AT THE CALL uses the first recorded outcome when contact occurred fractionally between observation frames', () => {
  const { clip } = tagRecording(), replay = new ReplayController();
  const originalCallAt = clip.closePlay.at;
  const fractional = { ...clip, closePlay: { ...clip.closePlay, at: originalCallAt - .003 }, eventAt: clip.eventAt - .003 };
  replay.start(fractional, { camera: 'tag' });
  assert.equal(sampleReplay(fractional, fractional.eventAt).runners[0].out, undefined);
  assert.equal(replay.seekEvent(), true);
  assert.equal(replay.sample().runners[0].out, true);
  assert.ok(Math.abs(replay.sample().time - originalCallAt) < 1e-9);
  assert.equal(replay.playing, false);
});

test('review controls only offer eligible unreviewed calls against the local side in solo result screens', () => {
  const { state } = tagRecording();
  assert.equal(closePlayReviewState(state).canChallenge, true);
  assert.equal(closePlayReviewState(state, { localSide: 1 }).canChallenge, false);
  const online = closePlayReviewState(state, { online: true });
  assert.equal(online.canChallenge, false);
  assert.match(online.detail, /solo only/);
  assert.equal(closePlayReviewState({ ...state, phase: 'live' }).show, false);
  assert.equal(closePlayReviewState({ ...state, closePlay: { ...state.closePlay, reviewable: false } }).canChallenge, false);
  const safe = { ...state, closePlay: { ...state.closePlay, call: 'safe', challengeSide: 1 } };
  assert.equal(closePlayReviewState(safe, { localSide: 1 }).canChallenge, true);
  const reviewed = closePlayReviewState({ ...state, closePlay: { ...state.closePlay, reviewed: true, status: 'overturned' } });
  assert.equal(reviewed.canChallenge, false);
  assert.equal(reviewed.title, 'OVERTURNED · SAFE');
  assert.equal(closePlayReviewState(state).title, 'OUT AT 2ND · TAG', 'the initial UI must not give away correctCall');
});

test('nonreviewable tags still get the recorded base camera and a call marker', () => {
  const { state, clip } = tagRecording({ reviewable: false, correctCall: 'out' });
  assert.ok(clip);
  assert.ok(clip.eventAt > 0);
  assert.equal(closePlayReviewState(state).canChallenge, false);
  assert.match(closePlayReviewState(state).detail, /recorded play/);
});

test('a provisional tag replay gains a short recorded aftermath without changing an already opened clip', () => {
  const { state, recorder, clip } = tagRecording();
  const replay = new ReplayController();
  replay.start(clip, { camera: 'tag' });
  const originalFrames = clip.frames.length, originalEnd = clip.endAt;
  for (let step = 1; step <= 240; step++) {
    state.time = originalEnd + step / 120;
    state.phaseTime = step / 120;
    state.runners[0].x = -step / 120;
    recorder.observe(state);
  }
  const extended = recorder.availableFor(state);
  assert.ok(extended.endAt >= originalEnd + .69);
  assert.ok(extended.endAt <= originalEnd + .71);
  assert.ok(extended.frames.length > originalFrames);
  assert.equal(replay.clip, clip, 'opening a provisional clip freezes that viewer’s frames');
  assert.equal(replay.clip.endAt, originalEnd);
  assert.equal(replay.clip.frames.length, originalFrames);
  assert.equal(extended.closePlay.at, clip.closePlay.at);
});

test('an online replay gap cannot append several seconds past the bounded result aftermath', () => {
  const { state, recorder, clip } = tagRecording();
  state.time += 8;
  recorder.observe(state);
  assert.equal(recorder.availableFor(state), clip);
});

test('slide cue follows the same distance windows and locks as the authoritative slide command', () => {
  const runner = { fromBase: 1, targetBase: 2, pathPosition: 1.5, safe: false, runVelocity: 8 };
  assert.equal(runnerSlideStatus(runner).enabled, false);
  for (const [metres, window] of [[4.5, 'early'], [2, 'ready'], [.5, 'late']]) {
    const cue = runnerSlideStatus({ ...runner, pathPosition: 2 - metres / Math.hypot(19.4, 19.4) });
    assert.equal(cue.enabled, true);
    assert.equal(cue.window, window);
    assert.ok(cue.detail.length > 0);
  }
  assert.equal(runnerSlideStatus({ ...runner, sliding: true }).window, 'sliding');
  assert.equal(runnerSlideStatus({ ...runner, out: true }).enabled, false);
  assert.equal(runnerSlideStatus({ ...runner, fromBase: 0, targetBase: 1, pathPosition: .94 }).enabled, false);
  assert.equal(runnerSlideStatus({ ...runner, targetBase: 1, pathPosition: 1.08, runVelocity: -8 }).window, 'ready', 'a returning runner gets the same cue near the bag');
});
