import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BASES } from '../public/engine.mjs';
import { presentationRunner, tagReplayShot, fieldCues, possessionFielder } from '../public/play-presentation.mjs';
import { samplePlayerMotion } from '../public/renderer.mjs';

const retired = () => ({ id: 9, number: 7, playerId: 'runner-nine', x: .5, z: 38.3, prevX: .54, prevZ: 38.26,
  targetBase: 2, pathPosition: 1.98, out: true, outAt: 4, outX: .5, outZ: 38.3, outBase: 2, outType: 'tag',
  outFacingX: -1, outFacingZ: 1, outSliding: true });

test('retired runners finish the slide, rise and jog away without altering adjudicated state', () => {
  const runner = retired(), before = structuredClone(runner), state = { phase: 'result', time: 4 };
  const atCall = presentationRunner(state, runner);
  assert(atCall && atCall.out && atCall.retired);
  assert.equal(atCall.x, runner.outX); assert.equal(atCall.z, runner.outZ);
  assert.equal(samplePlayerMotion(state, 'runner', { actor: atCall }).slide, 1);
  state.time = 4.8;
  const rising = presentationRunner(state, runner);
  assert(rising.retiredSlide > 0 && rising.retiredSlide < .5);
  state.time = 6;
  const exiting = presentationRunner(state, runner);
  assert.equal(exiting.retiredSlide, 0); assert.equal(exiting.moving, true);
  assert(Math.hypot(exiting.x - 28, exiting.z - 12) < Math.hypot(runner.x - 28, runner.z - 12));
  assert(Math.hypot(exiting.x - exiting.prevX, exiting.z - exiting.prevZ) > 0);
  assert.deepEqual(runner, before);
  assert.deepEqual(presentationRunner({ phase: 'result', time: 4 }, runner), atCall, 'backward replay seek reproduces the call pose');
  assert.equal(presentationRunner({ phase: 'result', time: 30 }, runner), null);
  assert.equal(presentationRunner({ phase: 'ready', time: 5 }, runner), null);
});

test('live slide recovery follows its recorded start and finish rather than inventing an approach slide', () => {
  const runner = { x: 0, z: 38.8, targetBase: 2, pathPosition: 2, slideBase: 2, slideStartedAt: 3.5, slideUntil: 4.05 };
  const early = samplePlayerMotion({ time: 3.8, phase: 'live' }, 'runner', { actor: runner });
  const rising = samplePlayerMotion({ time: 3.97, phase: 'live' }, 'runner', { actor: runner });
  const done = samplePlayerMotion({ time: 4.1, phase: 'live' }, 'runner', { actor: runner });
  assert(early.slide > .9); assert(rising.slide > 0 && rising.slide < .5); assert.equal(done.slide, 0);
  const running = samplePlayerMotion({ time: 3.8, phase: 'live' }, 'runner', { moving: true, actor: { targetBase: 2, pathPosition: 1.98 } });
  assert.equal(running.slide, 0, 'an ordinary approach cannot display a slide that the engine did not commit');
});

test('field cues show actual possession, throw route and bag touches without leaking a future call', () => {
  const state = { phase: 'live', time: 4, play: { stage: 'throw', hitAt: 1, fielder: 'C', throw: { kind: 'throw', base: 2, from: { x: 0, z: -1 }, to: BASES[2] }, outs: [] },
    fielders: [{ id: 'C', x: 0, z: -1, hasBall: false }, { id: 'SS', x: 0, z: 38.7, hasBall: false }],
    runners: [{ id: 9, touchedAt: { 1: 1, 2: 4.02 } }],
    closePlay: { id: 'tag-nine', at: 4.03, tagAt: 4.03, touchAt: 4.02, type: 'tag', call: 'safe', base: 2, point: { x: 0, z: 38.8 } } };
  const before = structuredClone(state), cues = fieldCues(state);
  assert.equal(cues.holder, null); assert.equal(cues.destination, 2); assert.deepEqual(cues.route.to, BASES[2]);
  assert.equal(cues.arrivals.length, 0); assert.equal(cues.outcome, null);
  assert.deepEqual(state, before);
  state.time = 4.05; state.play.stage = 'held'; state.play.fielder = 'SS'; state.fielders[1].hasBall = true;
  const arrived = fieldCues(state);
  assert.equal(arrived.holder.id, 'SS'); assert.equal(arrived.route, null); assert.equal(arrived.arrivals[0].base, 2);
  assert.equal(arrived.outcome.call, 'safe'); assert.equal(arrived.outcome.type, 'tag');
  assert.equal(fieldCues(state, { menu: true }), null);
  assert.equal(fieldCues(state, { guidance: 'expert' }).guidance, false);
});

test('possession survives settlement while throw targets describe only current intent', () => {
  const holder = { id: 'SS', x: 0, z: 38.8, hasBall: true };
  const state = { phase: 'live', time: 4, fielders: [holder], runners: [],
    play: { stage: 'held', fielder: 'SS', throwBase: 2, queuedBase: null, transferUntil: null } };
  assert.equal(fieldCues(state).target, null, 'the last completed throw is not a new target');
  state.play.queuedBase = 3;
  assert.equal(fieldCues(state).destination, 3);
  state.play.transferUntil = 4.2; state.play.throwBase = 1;
  assert.equal(fieldCues(state).destination, 1, 'a throw already being prepared has its own target');
  Object.assign(state.play, { stage: 'throw', throw: { kind: 'carry', base: 2 } });
  assert.equal(fieldCues(state).destination, 2); assert.equal(fieldCues(state).route, null);
  assert.equal(possessionFielder(state), holder, 'carrying the ball keeps actual possession');
  state.phase = 'result'; state.play.stage = 'settled';
  assert.equal(fieldCues(state).target, null); assert.equal(possessionFielder(state), holder);
  state.phase = 'live'; state.play.stage = 'flight'; state.play.queuedBase = null; holder.hasBall = false;
  assert.equal(fieldCues(state).target, null); assert.equal(possessionFielder(state), null, 'a lost throw cannot stay attached to its source');
});

test('review camera keeps the bag and tag point readable at phone and desktop aspects', () => {
  for (const [width, height] of [[430, 932], [932, 430], [1280, 720], [2560, 1440]]) for (let base = 1; base <= 4; base++) {
    const bag = BASES[base], state = { closePlay: { id: `tag-${base}`, base, point: { x: bag.x + .45, z: bag.z - .45 } } };
    const options = { replay: { active: true, camera: 'tag' } }, shot = tagReplayShot(state, width < height, options);
    assert(shot && Object.values(shot.eye).every(Number.isFinite));
    const camera = new THREE.PerspectiveCamera(shot.fov, width / height, .075, 700);
    camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z); camera.lookAt(shot.look.x, shot.look.y, shot.look.z); camera.updateMatrixWorld(true);
    for (const point of [bag, state.closePlay.point]) for (const y of [0, 1.7]) {
      const projected = new THREE.Vector3(-point.x, y, point.z).project(camera);
      assert(Math.abs(projected.x) < .7 && Math.abs(projected.y) < .7, `${width}×${height} base ${base} cut off the play`);
    }
    assert.equal(tagReplayShot(state, false, {}), null);
  }
});
