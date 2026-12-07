import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BaseballGame } from '../public/engine.mjs';
import { getRoster } from '../public/rosters.mjs';
import { getExteriorProps, getLegacyExteriorProps } from '../public/exterior-props.mjs';
import { broadcastShot, broadcastRevision, presentationCelebration } from '../public/broadcast.mjs';
import { BallparkRenderer } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';

function homeRunState() {
  const state = new BaseballGame({ mode: 'exhibition', team: 'backyard', seed: 90 }).state;
  Object.assign(state, { phase: 'result', time: 10, play: { stage: 'settled' },
    homeRun: { id: '1:120', active: false, settledAt: 9, battingSide: 0, batter: getRoster(0, state).lineup[0],
      celebrationAllowed: true, celebrationStyle: 'salute', celebrationDuration: 3 } });
  return state;
}

test('celebrations stage the original hitter and unique teammates without editing a runner or score', () => {
  const state = homeRunState(), before = JSON.stringify(state);
  state.batterIndex[0] = 1;
  const staged = presentationCelebration(state);
  assert.equal(staged.actors[0].playerId, state.homeRun.batter.id);
  assert.equal(new Set(staged.actors.map(actor => actor.playerId)).size, 3);
  assert(staged.actors.every(actor => actor.celebration === 'salute' && actor.role === 'runner'));
  assert.equal(staged.actors.filter(actor => actor.celebrationLead).length, 1);
  state.batterIndex[0] = 0;
  assert.equal(JSON.stringify(state), before);
});

test('celebrations have a bounded game-only window and can be skipped locally', () => {
  const state = homeRunState();
  for (const mode of ['practice', 'derby', 'home-run-derby', 'unknown']) {
    state.options.mode = mode; assert.equal(presentationCelebration(state), null);
  }
  state.options.mode = 'exhibition';
  assert.equal(presentationCelebration(state, { homeRunPresentation: false }), null);
  state.homeRun.active = true; assert.equal(presentationCelebration(state), null);
  state.homeRun.active = false; state.time = 12; assert.equal(presentationCelebration(state), null);
  state.time = 8; assert.equal(presentationCelebration(state), null);
  state.time = 9; assert.equal(presentationCelebration(state).age, 0);
  state.phase = 'ready'; assert.equal(presentationCelebration(state), null);
});

test('celebration teammates respect earlier substitutions and ejections', () => {
  const state = homeRunState(), roster = getRoster(0, state);
  const removed = roster.lineup[1], replacement = roster.bench[0];
  state.lineupChanges[0][removed.id] = replacement.id;
  const teammates = presentationCelebration(state).actors.slice(1);
  assert(teammates.some(actor => actor.playerId === replacement.id));
  assert(!teammates.some(actor => actor.playerId === removed.id));
});

test('three replay cameras are distinct and post-fence tracking keeps the ball in phone and desktop pictures', () => {
  const state = homeRunState(); state.homeRun.active = true;
  const views = ['broadcast', 'ball', 'field'].map(camera => broadcastShot(state, false, { replay: { active: true, camera } }));
  assert.equal(new Set(views.map(shot => JSON.stringify(shot.eye))).size, 3);
  for (const portrait of [true, false]) for (const [x, y, z] of [[0, 35, 115], [-93, 18, 96], [75, .1, 130], [0, 1, 180]]) {
    Object.assign(state.ball, { x, y, z });
    const shot = broadcastShot(state, portrait), camera = new THREE.PerspectiveCamera(shot.fov, portrait ? 430/932 : 1280/720, .075, 700);
    camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z); camera.lookAt(shot.look.x, shot.look.y, shot.look.z); camera.updateMatrixWorld(true);
    const p = new THREE.Vector3(-x, y, z).project(camera);
    assert(Math.abs(p.x) < .9 && Math.abs(p.y) < .9 && p.z < 1, `ball is offscreen at ${x}/${y}/${z}`);
  }
  assert.equal(broadcastShot(state, false, { homeRunPresentation: false }), null);
});

test('each celebration camera contains all three players on a narrow phone', () => {
  const state = homeRunState();
  for (const style of ['salute', 'point', 'teammates']) {
    state.homeRun.celebrationStyle = style;
    const shot = broadcastShot(state, true), camera = new THREE.PerspectiveCamera(shot.fov, 375/667, .075, 700);
    camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z); camera.lookAt(shot.look.x, shot.look.y, shot.look.z); camera.updateMatrixWorld(true);
    for (const actor of presentationCelebration(state).actors) for (const y of [0, 2.2]) {
      const p = new THREE.Vector3(-actor.x, y, actor.z).project(camera);
      assert(Math.abs(p.x) < .9 && Math.abs(p.y) < .85, `${style} crops an actor`);
    }
  }
});

test('both pictures draw the same box volumes used by exterior collision', () => {
  for (const park of ['harbor', 'fenway', 'wrigley', 'maple', 'sandlot', 'schoolyard']) {
    const gpu = Object.create(BallparkRenderer.prototype), cpu = Object.create(CompatibilityRenderer.prototype);
    const gpuBoxes = [], cpuBoxes = [];
    Object.assign(gpu, { parkId: park, scene: new THREE.Scene(), materials: new Map(), sign() {},
      mesh() {}, box(color, x, y, z, width, height, depth) { gpuBoxes.push({ x: -x, y, z, width, height, depth }); },
      batchWorld() { return { material: new THREE.MeshLambertMaterial() }; } });
    Object.assign(cpu, { parkId: park, static: [], polygon() { this.static.push({}); }, box(x, y, z, width, height, depth) { cpuBoxes.push({ x, y: y + height / 2, z, width, height, depth }); } });
    gpu.buildExteriorProps(); cpu.buildExteriorProps();
    for (const prop of [...getExteriorProps(park), ...getLegacyExteriorProps(park)].filter(p => p.shape === 'box')) {
      const expected = Object.fromEntries(['x', 'y', 'z', 'width', 'height', 'depth'].map(key => [key, prop[key]]));
      for (const boxes of [gpuBoxes, cpuBoxes]) assert(boxes.some(box => Object.keys(expected).every(key => Math.abs(box[key] - expected[key]) < 1e-9)), `${park} does not draw collider ${prop.id}`);
    }
  }
});

test('seeking or changing replay camera clears old trails and cuts to the requested shot', () => {
  const context = new Proxy({}, { get(target, key) {
    if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
    return target[key] ?? (() => {});
  }, set(target, key, value) { target[key] = value; return true; } });
  const canvas = () => ({ width: 1, height: 1, clientWidth: 430, clientHeight: 932, getContext: () => context });
  globalThis.document = { createElement: canvas }; globalThis.devicePixelRatio = 1;
  const renderer = new CompatibilityRenderer(canvas()), state = homeRunState();
  Object.assign(state.homeRun, { active: true }); Object.assign(state.ball, { visible: true, x: 0, y: 20, z: 110 });
  let options = { replay: { active: true, camera: 'ball', revision: 1 } };
  renderer.render(state, 1/60, options); state.tick++; state.ball.z++;
  renderer.render(state, 1/60, options); assert.equal(renderer.trail.length, 2);
  const previous = broadcastRevision(state, options, broadcastShot(state, true, options));
  options = { replay: { active: true, camera: 'field', revision: 2 } };
  renderer.render(state, 1/60, options);
  assert.equal(renderer.trail.length, 1);
  const shot = broadcastShot(state, true, options); assert.deepEqual(renderer.eye, shot.eye);
  assert.notEqual(previous, broadcastRevision(state, options, shot));
  renderer.dispose();
});
