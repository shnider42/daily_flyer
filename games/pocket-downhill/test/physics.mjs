// Run with npm test. No browser or renderer needed.
import assert from 'node:assert/strict';
import { courses, road, start, step, recover } from '../site/physics.js';

const alpine = courses[0];
const close = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) < tolerance, `${a} differs from ${b}`);

assert.equal(new Set(courses.map(c => c.id)).size, 5);
for (const c of courses) {
  let descent = 0, bearing = 0;
  assert.equal(road(c, -10).curve, 0);
  assert.equal(road(c, c.length + 10).curve, 0);
  for (let i = 0; i < c.length; i++) {
    const { grade, curve, bank } = road(c, i + .5);
    assert.ok(grade > 0 && grade < .2 && Math.abs(curve) < 1 / 30);
    assert.ok(Math.sign(curve) === Math.sign(bank));
    bearing += curve;
    descent += grade;
    // Positive progress on the world Z axis, including through hairpins.
    assert.ok(Math.abs(bearing) < Math.PI / 2);
  }
  close(descent, c.drop, .501);
  for (const { to } of c.sections) {
    const a = road(c, to - .001), b = road(c, to + .001);
    for (const k of ['curve', 'grade', 'bank']) close(a[k], b[k]);
  }
}

function simulate(seconds, input, settings = {}, initial = {}, hz = 60) {
  const r = { ...start(alpine), ...initial };
  for (let i = 0; i < Math.round(seconds * hz); i++) step(r, alpine, input, settings, 1 / hz);
  return r;
}

// The same stick held on phones with different refresh rates.
const reference = simulate(6, { tuck: true, steer: .09 });
for (const hz of [24, 30, 75, 90, 120, 144]) {
  const r = simulate(6, { tuck: true, steer: .09 }, {}, {}, hz);
  for (const k of ['s', 'x', 'v', 'vx', 'time', 'lean', 'heading']) close(r[k], reference[k]);
}

const coast = simulate(3, {});
assert.ok(coast.v > 4 && coast.v < simulate(3, { tuck: true }).v);
assert.ok(simulate(.35, { tuck: true }).push > .95);
assert.equal(simulate(3, { brake: true }).v, 0);
assert.ok(simulate(1, { tuck: true }, {}, { v: 0 }).v > 2);
assert.ok(simulate(.5, { steer: 1 }, { trucks: 1 }).x > simulate(.5, { steer: 1 }, { trucks: 0 }).x);
const gravel = simulate(.4, {}, {}, { v: 12, x: alpine.width / 2 });
assert.ok(gravel.offroad && gravel.v < simulate(.4, {}, {}, { v: 12 }).v);

for (const stance of ['regular', 'goofy']) {
  for (const steer of [-1, 1]) {
    const r = simulate(.7, { slide: true, steer }, { stance }, { v: 14 });
    assert.ok(r.slide * steer > .9 && r.slideMeters > 6 && r.v < 12);
    assert.equal(r.slideType, (steer === 1) === (stance === 'regular') ? 'Toeside' : 'Heelside');
    assert.ok(r.x * steer > 0);
    step(r, alpine, {}, { stance }, .65);
    assert.ok(Math.abs(r.slide) < .02 && r.bestSlide > 6 && !r.currentSlide);
  }
}
const skid = wheels => simulate(.22, { slide: true }, { wheels }, { v: 14 });
assert.ok(Math.abs(skid('slide').slide) > Math.abs(skid('grip').slide));
const crash = simulate(3, { tuck: true, steer: -1 });
assert.equal(crash.crashed, true);
assert.ok(crash.s > 4 && crash.v > 4 && crash.vx < 0 && crash.crashes === 1);
const before = { ...crash };
step(crash, alpine, {}, {}, 2);
close(crash.s, before.s);
close(crash.time, before.time + 2);
recover(crash, alpine);
assert.ok(!crash.crashed && !crash.x && crash.s < before.s && crash.crashes === 1);
close(crash.topSpeed, before.topSpeed);
close(crash.time, before.time + 2);

// A rider gets an update every quarter second, reacting to the previous
// quarter's position and steering only in 25% increments. Brake or slide
// before the apex if an upcoming bend would need >6 m/s² lateral grip.
function descend(c, options, slowdown) {
  const r = start(c);
  let input = { tuck: true };
  for (let i = 0; i < 1000 && !r.finished && !r.crashed; i++) {
    const { s, x, v, vx } = r;
    const near = road(c, s + Math.max(2, .5 * v));
    const requested = .1 * near.curve * v * v - .18 * x - .19 * vx;
    let sharpest = 0;
    for (let ds = 0; ds < 1.8 * v; ds += 3) {
      sharpest = Math.max(sharpest, Math.abs(road(c, s + ds).curve));
    }
    step(r, c, input, options, .25);
    input = { tuck: true, steer: Math.round(requested * 4) / 4 };
    if (slowdown) input[slowdown] = sharpest * v * v > 6;
  }
  return r;
}

for (const c of courses) {
  const r = descend(c, { stance: 'goofy' }, 'slide');
  const manual = descend(c, { assist: 0 }, 'brake');
  for (const run of [r, manual]) {
    assert.ok(run.finished && !run.crashes, c.name + ' ' + run.reason);
    assert.equal(run.s, c.length);
    const time = run.time;
    step(run, c, {}, {}, .11);
    assert.equal(run.time, time);
  }
  const unattended = start(c);
  step(unattended, c, { tuck: true }, {}, 60);
  assert.ok(unattended.crashed && !unattended.finished);
  console.log(`${c.name} — ${r.time.toFixed(2)}s, ${(r.topSpeed * 3.6).toFixed(1)} km/h, ${Math.round(r.slideMeters)}m sliding`);
}
const night = courses.find(c => c.id === 'night');
assert.ok(descend(night, {}, null).crashed);
assert.ok(descend(night, {}, 'slide').slideMeters > 100);
