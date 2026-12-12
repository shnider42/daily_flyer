import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, PITCHES, PITCHERS, STEP, pitchPosition } from '../public/engine.mjs';
import { createKnuckleWake, pitchMovement, readVisiblePitch } from '../public/pitch-flight.mjs';

const additions = { circleChange: 'movement', knuckleCurve: 'power', gyroSlider: 'heat104', forkball: 'movement',
  twelveSix:'southpaw', vulcanChange:'sidearm', palmball:'knuckle', splinker:'heat104' };
function deliver(type, { seed = 1729, quality = 1, hand = 'R' } = {}) {
  const game = new BaseballGame({ seed, humanSides: [0, 1], difficulty: 'club', opponentPitcher: additions[type] || 'knuckle' });
  Object.defineProperty(game, 'activePitcher', { value: { ...game.activePitcher, throws:hand, hand } });
  assert.equal(game.command({ type: 'pitch', pitchType: type, side: 1, quality, aim: { x: 0, y: .2 } }), true);
  return game;
}
const wakeAt = (pitch, t) => pitchMovement({ ...pitch, breakX: 0, breakY: 0 }, t);

test('expanded pitch shapes are selectable through real repertoires and enforce the same input rules', () => {
  for (const [type, profile] of Object.entries(additions)) {
    const game = deliver(type);
    assert.equal(game.activePitcher.id, profile);
    assert.equal(game.state.pitch.type, type);
    assert.equal(game.state.phase, 'windup');
    const denied = new BaseballGame({ humanSides: [0, 1], opponentPitcher: 'balanced' });
    assert.equal(denied.command({ type: 'pitch', pitchType: type, side: 1, quality: 1 }), false);
  }
  for (const profile of Object.values(PITCHERS)) {
    assert(Math.abs(profile.pitches.reduce((sum, type) => sum + profile.weights[type], 0) - 1) < 1e-9);
    assert(profile.pitches.every(type => PITCHES[type]));
  }
  const reachable=new Set(Object.values(PITCHERS).flatMap(p=>p.pitches));
  assert.deepEqual([...reachable].sort(),Object.keys(PITCHES).sort());
  for(const type of Object.keys(PITCHES)){
    assert(PITCHES[type].description.length>30,type);
    assert(PITCHES[type].shortLabel.length<=8,type);
    assert(['Fastball','Breaking','Offspeed'].includes(PITCHES[type].family),type);
  }
});

test('the added pitches differ in speed, drop and lateral movement rather than only labels', () => {
  const circle = PITCHES.circleChange, spike = PITCHES.knuckleCurve, gyro = PITCHES.gyroSlider, fork = PITCHES.forkball;
  assert(circle.mph < PITCHES.changeup.mph && Math.abs(circle.breakX) > Math.abs(PITCHES.changeup.breakX) * 1.8);
  assert(spike.mph > PITCHES.curveball.mph && spike.breakY > PITCHES.curveball.breakY && spike.breakX < PITCHES.curveball.breakX);
  assert(gyro.mph > PITCHES.slider.mph && gyro.breakX < PITCHES.slider.breakX / 2 && gyro.breakY > PITCHES.slider.breakY * 2);
  assert(fork.mph < PITCHES.splitter.mph - 5 && fork.breakY > PITCHES.splitter.breakY + .1);
  const gyroMid = pitchMovement(gyro, .5), gyroEnd = pitchMovement(gyro, 1);
  assert(Math.abs(gyroMid.y) < Math.abs(gyroEnd.y) * .12, 'gyro slider should hide most of its break until late');
  assert(PITCHES.twelveSix.breakX<PITCHES.curveball.breakX/5&&PITCHES.twelveSix.breakY>PITCHES.curveball.breakY+.2);
  assert(PITCHES.splinker.mph>PITCHES.splitter.mph+9&&Math.abs(PITCHES.splinker.breakX)>Math.abs(PITCHES.sinker.breakX));
  assert(PITCHES.palmball.mph<PITCHES.changeup.mph-7&&Math.abs(PITCHES.palmball.breakX)<Math.abs(PITCHES.changeup.breakX)/2);
  const vulcan=PITCHES.vulcanChange,middle=pitchMovement(vulcan,.6);
  assert(Math.abs(middle.x/vulcan.breakX)>Math.abs(middle.y/vulcan.breakY)*2,'Vulcan fade develops before its downward tumble');
  assert(Math.abs(pitchMovement(PITCHES.palmball,.5).y/PITCHES.palmball.breakY)>.25,'palmball begins sinking earlier than late-break pitches');
  for (const type of Object.keys(additions)) {
    const right = deliver(type).state.pitch, left = deliver(type, { hand: 'L' }).state.pitch;
    assert.equal(right.breakX, -left.breakX, type);
    assert.equal(right.breakY, left.breakY, type);
    assert(right.target.y < right.aimTarget.y, type);
    const ball = pitchPosition(right, right.contactAt);
    assert(Math.hypot(ball.x - right.target.x, ball.y - right.target.y) < 1e-10, type);
  }
});

test('CPU practice pitchers use all their added pitches and still deliver hittable targets', () => {
  for (const profile of new Set(Object.values(additions))) {
    const game = new BaseballGame({ mode: 'practice', opponentPitcher: profile, seed: 2411 });
    const seen = new Set(); let hittable = 0;
    for (let i = 0; i < 100; i++) {
      game._cpuPitch(); const pitch = game.state.pitch; seen.add(pitch.type);
      assert(PITCHERS[profile].pitches.includes(pitch.type));
      if (Math.abs(pitch.target.x) < .35 && pitch.target.y > .35 && pitch.target.y < 1.6) hittable++;
    }
    for (const type of PITCHERS[profile].pitches) assert(seen.has(type), `${profile} never selected ${type}`);
    assert(hittable > 70, `${profile} practice pitches missed the usable zone too often`);
  }
});

test('knuckleball wake paths are seeded, low-spin, bounded and smooth across irregular changes', () => {
  let reversals = 0;
  for (let seed = 100; seed < 140; seed++) {
    const game = deliver('knuckleball', { seed: seed * 8677 }), pitch = game.state.pitch;
    assert.deepEqual(pitch, deliver('knuckleball', { seed: seed * 8677 }).state.pitch);
    assert.equal(pitch.flutter.model, 'seam-wake');
    assert(pitch.flutter.spinRps < 1 || pitch.execution.hanging);
    const points = Array.from({ length: 101 }, (_, i) => wakeAt(pitch, i / 100));
    assert.deepEqual(points[0], { x: 0, y: 0 });
    assert(points.every(p => Math.hypot(p.x, p.y) < .31));
    let forward = false, back = false;
    for (let i = 1; i < points.length; i++) {
      const dx = points[i].x - points[i - 1].x;
      if (dx > .0005) forward = true;
      if (dx < -.0005) back = true;
      assert(Math.hypot(dx, points[i].y - points[i - 1].y) < .025, 'wake must not teleport or jitter between frames');
    }
    if (forward && back) reversals++;
    for (const knot of pitch.flutter.knots.slice(1, -1)) {
      const e = 1e-5, a = wakeAt(pitch, knot.t - e), b = wakeAt(pitch, knot.t), c = wakeAt(pitch, knot.t + e);
      assert(Math.abs((b.x - a.x) / e - (c.x - b.x) / e) < .001);
      assert(Math.abs((b.y - a.y) / e - (c.y - b.y) / e) < .001);
    }
    const rng = game.state.rng;
    for (let i = 0; i <= 120; i++) pitchPosition(pitch, pitch.releaseAt + pitch.duration * i / 120);
    assert.equal(game.state.rng, rng, 'rendering or replay sampling must not consume the gameplay seed');
  }
  assert(reversals > 20, 'seam changes should sometimes reverse lateral drift');
});

test('a spinning knuckleball hanger loses most of its dance instead of becoming a better breaking pitch', () => {
  const random = () => { let seed = 139; return () => { seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; return seed / 4294967296; }; };
  const dancing = createKnuckleWake(random(), { quality: 1 }), hanging = createKnuckleWake(random(), { quality: 1, hanging: true });
  assert(dancing.spinRps < 1 && hanging.spinRps > 3);
  let movement = 0, hangMovement = 0;
  for (let i = 1; i <= 100; i++) {
    const a = wakeAt({ flutter: dancing }, i / 100), b = wakeAt({ flutter: hanging }, i / 100);
    movement += Math.hypot(a.x, a.y); hangMovement += Math.hypot(b.x, b.y);
  }
  assert(movement > hangMovement * 8);
});

test('future knuckleball force changes can fool an estimate made from already-visible flight', () => {
  let dancingError = 0, steadyError = 0;
  for (let seed = 100; seed < 160; seed++) {
    const pitch = deliver('knuckleball', { seed: seed * 8677 }).state.pitch;
    if (pitch.execution.hanging) continue;
    const estimateError = candidate => {
      const now = candidate.contactAt - .23;
      const samples = [now - .11, now - .055, now].map(time => ({ ...pitchPosition(candidate, time), time }));
      const read = readVisiblePitch(samples), finish = pitchPosition(candidate, candidate.contactAt);
      return Math.hypot(read.x - finish.x, read.y - finish.y);
    };
    dancingError += estimateError(pitch);
    steadyError += estimateError({ ...pitch, flutter: null });
  }
  assert(dancingError > steadyError * 3, 'visible reads must retain uncertainty about later seam movement');
});

test('new pitch paths and knuckleball wake resume identically through JSON snapshots', () => {
  for (const type of [...Object.keys(additions), 'knuckleball']) {
    const game = deliver(type);
    for (let i = 0; i < 97; i++) game.update(STEP);
    const restored = new BaseballGame().restore(JSON.parse(JSON.stringify(game.snapshot())));
    for (let i = 0; i < 180; i++) { game.update(STEP); restored.update(STEP); }
    assert.deepEqual(restored.snapshot(), game.snapshot(), type);
  }
});

test('recorded phase-based knuckleball flights from older releases remain finite and retain their endpoint', () => {
  const legacy = { start: { x: -.32, y: 1.88, z: 18.44 }, target: { x: .1, y: .9, z: 0 },
    releaseAt: 1, duration: 1.2, breakX: .02, breakY: .12,
    flutter: { amplitude: .25, phaseX: 1.1, phaseY: 2.3 } };
  for (let i = 0; i <= 120; i++) assert(Object.values(pitchPosition(legacy, 1 + i / 100)).every(Number.isFinite));
  const end = pitchPosition(legacy, legacy.releaseAt + legacy.duration);
  assert(Math.hypot(end.x - legacy.target.x, end.y - legacy.target.y, end.z) < 1e-10);
});
