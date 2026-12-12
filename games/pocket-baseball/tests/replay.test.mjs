import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, STEP } from '../public/engine.mjs';
import { ReplayRecorder, ReplayController, sampleReplay, replayResultKey, homeRunPresentationActive } from '../public/replay.mjs';

function advance(game, recorder, predicate, maximum = 35) {
  for (let tick = 0; tick < maximum / STEP; tick++) {
    recorder.observe(game.state);
    if (predicate(game.state)) return;
    game.update(STEP);
  }
  assert.fail(`Timed out in ${game.state.phase}`);
}

function contact({ homeRun = false, mode = 'exhibition' } = {}) {
  const game = new BaseballGame({ seed: 2003, park: 'fenway', mode }), recorder = new ReplayRecorder();
  advance(game, recorder, state => state.phase === 'pitch');
  Object.assign(game.state.pitch, { target: { x: 0, y: 1, z: 0 }, aimTarget: null, aiSwing: null, aiRead: null });
  advance(game, recorder, state => state.time >= state.pitch.contactAt - .01);
  assert.equal(game.command({ type: 'swing', aim: { x: 0, y: 0 }, time: game.state.time }), true);
  advance(game, recorder, state => state.phase === 'live' || state.phase === 'result');
  if (homeRun) Object.assign(game.state.ball, { vx: Math.sin(-.49) * 40, vy: 24, vz: Math.cos(-.49) * 40 });
  return { game, recorder };
}

function fieldingClip() {
  const { game, recorder } = contact();
  advance(game, recorder, state => state.phase === 'result');
  assert.equal(game.state.result.kind, 'groundout');
  return { game, recorder, clip: recorder.availableFor(game.state) };
}

test('records meaningful live fielding and keeps the result tied to its exact play', () => {
  const { game, recorder, clip } = fieldingClip();
  assert.ok(clip);
  assert.equal(clip.kind, 'groundout');
  assert.equal(clip.id, replayResultKey(game.state));
  assert.ok(clip.frames.some(frame => frame.play?.stage === 'throw'));
  assert.ok(clip.frames.some(frame => frame.phase === 'live'));
  assert.equal(clip.frames.at(-1).result.kind, 'groundout');
  assert.equal(game.command({ type: 'next' }), true);
  assert.equal(recorder.availableFor(game.state), null);
  recorder.observe(game.state);
  assert.equal(recorder.clip, null);
});

test('routine taken pitches do not offer an empty instant replay', () => {
  const game = new BaseballGame({ seed: 2003 }), recorder = new ReplayRecorder();
  advance(game, recorder, state => state.phase === 'result');
  assert.ok(['strike', 'ball'].includes(game.state.result.kind));
  assert.equal(recorder.availableFor(game.state), null);
});

test('recording is bounded at every frame rate and shares only detached static context', () => {
  const game = new BaseballGame({ seed: 5 }), recorder = new ReplayRecorder({ hz: 20, seconds: 4 });
  const state = game.state;
  state.phase = 'live'; state.pitch = { id: 1 }; state.play = { stage: 'flight', hitAt: 0 };
  for (let tick = 0; tick < 120 * 45; tick++) { state.time = tick / 120; state.tick = tick; state.ball.x = tick / 100; recorder.observe(state); }
  assert.ok(recorder.frames.length <= 82);
  assert.ok(recorder.frames.at(-1).time - recorder.frames[0].time <= 4.1);
  assert.equal(recorder.frames[0].options, recorder.frames.at(-1).options);
  assert.notEqual(recorder.frames[0].options, state.options);
  assert.equal(recorder.frames[0].fielders[0].appearance, recorder.frames.at(-1).fielders[0].appearance);
  assert.notEqual(recorder.frames[0].fielders[0].appearance, state.fielders[0].appearance);
  assert.ok(recorder.identities.size <= state.fielders.length);
});

test('uniforms, nondefault player styles and low-spin seams survive actual recorded play without hidden wake forces',()=>{
  const game=new BaseballGame({seed:71,team:'queens',opponentTeam:'rivets',opponentPitcher:'knuckle',humanSides:[0,1]}),recorder=new ReplayRecorder();
  game.state.batterIndex[0]=4;
  assert(game.command({type:'pitch',side:1,pitchType:'knuckleball',quality:.9,aim:{x:0,y:0}}));
  const pitch=game.state.pitch;
  // Use a visibly distinct new combination, not the resolver's neutral fallback.
  const appearance=pitch.batter.appearance;
  assert.deepEqual([appearance.bodyType,appearance.battingStance,appearance.swingStyle],['solid','wide','longArc']);
  Object.assign(pitch,{target:{x:0,y:1,z:0},aimTarget:null,aiSwing:null,aiRead:null});
  const beforeRecording=game.snapshot();
  recorder.observe(game.state);
  assert.deepEqual(game.snapshot(),beforeRecording);
  const frame=recorder.frames.at(-1);
  assert.equal(frame.pitch.flutter.spinRps,game.state.pitch.flutter.spinRps);
  assert.deepEqual(Object.keys(frame.pitch.flutter),['spinRps']);
  assert.deepEqual(frame.pitch.batter.appearance,appearance);
  assert.notEqual(frame.pitch.batter.appearance,appearance);
  assert.ok(Object.isFrozen(frame.pitch.batter)&&Object.isFrozen(frame.pitch.batter.appearance));
  for(const person of frame.fielders){
    const original=game.state.fielders.find(p=>p.playerId===person.playerId);
    assert.deepEqual(person.appearance,original.appearance);
    assert.notEqual(person.appearance,original.appearance);assert.ok(Object.isFrozen(person.appearance));
  }
  advance(game,recorder,state=>state.time>=state.pitch.contactAt-.01);
  assert(game.command({type:'swing',side:0,aim:{x:0,y:0},time:game.state.time}));
  advance(game,recorder,state=>state.phase==='live');
  const running=recorder.frames.at(-1),runner=running.runners.find(person=>person.playerId===pitch.batter.id);
  assert.ok(runner,'the same hitter must reach the baserunning representation');
  assert.deepEqual(running.play.batter.appearance,appearance);
  assert.deepEqual(runner.appearance,appearance);
  assert.equal(running.play.batter.appearance,runner.appearance,'one runner identity is shared across render roles');
  assert.equal(running.pitch.batter,frame.pitch.batter,'the original batting identity stays cached through contact');
  advance(game,recorder,state=>state.phase==='result');
  const clip=recorder.availableFor(game.state);assert.ok(clip);
  const recordedBefore=JSON.stringify(clip);
  pitch.batter.appearance={...appearance,swingStyle:'compact',bodyType:'lean'};
  assert.equal(JSON.stringify(clip),recordedBefore,'live appearance changes must not rewrite recorded identities');
  const beforePlayback=game.snapshot(),display=sampleReplay(clip,clip.duration/2);
  assert.equal(display.pitch.batter.appearance.swingStyle,'longArc');
  assert.throws(()=>{display.pitch.batter.appearance.swingStyle='level';},TypeError);
  assert.deepEqual(game.snapshot(),beforePlayback);
  assert.equal(JSON.stringify(clip),recordedBefore);
  for(const recorded of clip.frames){
    assert.deepEqual(Object.keys(recorded.pitch.flutter),['spinRps']);
    assert.equal(recorded.pitch.batter.power,undefined);assert.equal(recorded.pitch.batter.contact,undefined);
    assert.equal(recorded.pitch.aiRead,undefined);assert.equal(recorded.pitch.aiSwing,undefined);
  }
  assert(!recordedBefore.includes('knots'));
});

test('short online clock corrections replace predicted frames instead of breaking seek order', () => {
  const game = new BaseballGame({ seed: 5 }), recorder = new ReplayRecorder();
  const state = game.state;
  state.phase = 'windup'; state.pitch = { id: 1 };
  for (let tick = 0; tick < 30; tick++) { state.time = 1 + tick / 60; recorder.observe(state); }
  state.time = 1.36; state.phase = 'pitch'; recorder.observe(state);
  state.time = 1.42; recorder.observe(state);
  assert.ok(recorder.frames.length > 2);
  assert.ok(recorder.frames.every((frame, index, frames) => index === 0 || frame.time >= frames[index - 1].time));
  assert.equal(recorder.frames.some(frame => frame.time > 1.42), false);
});

test('render frames exclude credentials, RNG, pending input, AI reads, and event queues', () => {
  const { game, recorder } = contact();
  game.state.secretToken = 'private-token'; game.state.options.authToken = 'private-token';
  game.state.pitch.aiRead = { secret: 'private-token' }; game.state.pitch.aiSwing = { secret: 'private-token' };
  game.state.transport = { token: 'private-token' }; game.state.events = [{ type: 'run', secret: 'private-token' }];
  advance(game, recorder, state => state.phase === 'result');
  const clip = recorder.availableFor(game.state), frame = clip.frames.at(-1);
  assert.ok(clip);
  assert.equal(frame.rng, undefined); assert.equal(frame.options.seed, undefined);
  assert.equal(frame.transport, undefined); assert.equal(frame.events, undefined);
  assert.equal(frame.pitch.aiRead, undefined); assert.equal(frame.pitch.aiSwing, undefined);
  assert.equal(JSON.stringify(clip).includes('private-token'), false);
});

test('seek, camera changes, pause, and repeated playback cannot alter the authority or repeat outcomes', () => {
  const { game, clip } = fieldingClip(), before = game.snapshot(), events = [...game._events];
  const replay = new ReplayController();
  assert.equal(replay.start(clip), true);
  assert.equal(replay.currentFor(game.state), true);
  for (let frame = 0; frame < 120; frame++) replay.update(1 / 60);
  const elapsed = replay.elapsed;
  replay.update(.1, { paused: true }); assert.equal(replay.elapsed, elapsed);
  replay.toggle(); replay.update(.1); assert.equal(replay.elapsed, elapsed);
  const revision = replay.revision;
  replay.seek(clip.duration / 2); replay.setCamera('field'); replay.setSpeed(.5);
  assert.equal(replay.revision, revision + 2); assert.equal(replay.options.camera, 'field');
  const display = replay.sample();
  display.ball.x = 9999; display.fielders[0].x = 9999;
  replay.seek(0); replay.toggle();
  for (let frame = 0; frame < 500; frame++) { replay.update(1 / 60); replay.sample(); }
  replay.stop();
  assert.deepEqual(game.snapshot(), before);
  assert.deepEqual(game._events, events);
});

test('interpolates ball and actors while discrete flags and action windows stay on recorded frames', () => {
  const game = new BaseballGame({ seed: 5 }), recorder = new ReplayRecorder({ hz: 5 });
  const state = game.state;
  state.phase = 'live'; state.pitch = { id: 1, elapsed: .2 }; state.play = { stage: 'flight', hitAt: 1 };
  state.time = 1; state.ball.x = 0; state.fielders[0].x = 0; state.fielders[0].action = 'run'; recorder.observe(state);
  state.time = 1.2; state.ball.x = 12; state.fielders[0].x = 6; state.fielders[0].action = 'receive'; recorder.observe(state);
  const clip = { frames: recorder.frames, startAt: 1, endAt: 1.2, duration: .2 };
  const display = sampleReplay(clip, .1);
  assert.ok(Math.abs(display.ball.x - 6) < 1e-9);
  assert.ok(Math.abs(display.fielders[0].x - 3) < 1e-9);
  assert.ok(Math.abs(display.fielders[0].x - display.fielders[0].prevX - .25) < 1e-9);
  assert.equal(display.fielders[0].action, 'run');
  assert.equal(sampleReplay(clip, .2).fielders[0].action, 'receive');
});

test('game home runs record actual exterior bounces and original batter through the celebration', () => {
  const { game, recorder } = contact({ homeRun: true }), batter = game.state.pitch.batter;
  advance(game, recorder, state => state.phase === 'result');
  assert.equal(game.state.result.kind, 'homeRun'); assert.equal(game.state.homeRun.active, true);
  assert.equal(recorder.availableFor(game.state), null);
  const id = game.state.homeRun.id;
  assert.equal(homeRunPresentationActive(game.state), true);
  assert.equal(homeRunPresentationActive(game.state, id), false);
  advance(game, recorder, state => !state.homeRun.active);
  assert.equal(homeRunPresentationActive(game.state), true);
  assert.equal(recorder.availableFor(game.state), null);
  advance(game, recorder, state => !homeRunPresentationActive(state));
  const clip = recorder.availableFor(game.state);
  assert.ok(clip); assert.equal(clip.homeRunId, id);
  assert.ok(clip.frames.some(frame => frame.homeRun?.lastImpact?.label === 'Outfield terrace roof'));
  assert.ok(clip.frames.some(frame => frame.homeRun?.active === false));
  assert.equal(clip.frames.at(-1).homeRun.batter.playerId, batter.id);
  assert.deepEqual(clip.frames.at(-1).homeRun.batter.appearance,batter.appearance);
  assert.ok(Object.isFrozen(clip.frames.at(-1).homeRun.batter.appearance));
  assert.equal(clip.frames.at(-1).homeRun.celebrationAllowed, true);
  assert.equal(clip.frames.at(-1).options.mode, 'exhibition');
});

test('practice retains the physical home run flight and completes without a celebration window', () => {
  const { game, recorder } = contact({ homeRun: true, mode: 'practice' });
  advance(game, recorder, state => state.phase === 'result');
  assert.equal(game.state.homeRun.active, true); assert.equal(homeRunPresentationActive(game.state), true);
  advance(game, recorder, state => !state.homeRun.active);
  assert.equal(game.state.homeRun.celebrationAllowed, false);
  assert.equal(homeRunPresentationActive(game.state), false);
  assert.ok(recorder.availableFor(game.state));
  assert.equal(recorder.clip.frames.at(-1).options.mode, 'practice');
});

test('automatic highlights end within eight seconds and manual transport stays reviewable', () => {
  const { clip } = fieldingClip(), replay = new ReplayController();
  const longClip = { ...clip, duration: 22 };
  replay.start(longClip, { automatic: true });
  for (let frame = 0; frame < 480; frame++) replay.update(1 / 60);
  assert.equal(replay.active, false);
  replay.start(clip); replay.seek(clip.duration - .01); replay.update(.02);
  assert.equal(replay.active, true); assert.equal(replay.playing, false);
  replay.toggle(); assert.equal(replay.elapsed, 0); assert.equal(replay.playing, true);
  replay.seek(-100); assert.equal(replay.elapsed, 0);
  replay.seek(10000); assert.equal(replay.elapsed, clip.duration);
});

test('taking over an automatic highlight restores a selectable playback speed', () => {
  const { clip } = fieldingClip(), replay = new ReplayController();
  const longClip = { ...clip, duration: 12 };
  replay.start(longClip, { automatic: true }); assert.equal(replay.speed, 1.6);
  replay.toggle(); assert.equal(replay.automatic, false); assert.equal(replay.speed, 1);
  replay.start(longClip, { automatic: true }); replay.seek(4);
  assert.equal(replay.automatic, false); assert.equal(replay.speed, 1);
  replay.start(longClip, { automatic: true }); replay.setSpeed(.5);
  assert.equal(replay.automatic, false); assert.equal(replay.speed, .5);
});

test('the automatic cap follows real elapsed time even when rendering is slow', () => {
  const { clip } = fieldingClip(), replay = new ReplayController();
  replay.start({ ...clip, duration: 22 }, { automatic: true });
  replay.update(.1, { paused: true, wallDt: 20 }); assert.equal(replay.realElapsed, 0);
  replay.update(.1, { wallDt: 4.1 }); assert.equal(replay.active, true);
  replay.update(.1, { wallDt: 4.1 }); assert.equal(replay.active, false);
});

test('a new authoritative play invalidates online playback without commanding or unpausing anything', () => {
  const { game, clip } = fieldingClip(), replay = new ReplayController();
  replay.start(clip); const before = game.snapshot();
  const next = new BaseballGame({ seed: 99 });
  assert.equal(replay.currentFor(next.state), false);
  const pausedResult = { ...game.state, room: { status: 'paused', pauseSides: [1] } };
  assert.equal(replay.currentFor(pausedResult), true);
  replay.update(.1, { paused: true }); assert.equal(replay.elapsed, 0);
  replay.stop(); assert.deepEqual(game.snapshot(), before);
  assert.deepEqual(pausedResult.room.pauseSides, [1]);
});
