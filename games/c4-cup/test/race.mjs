// node test/race.mjs (no browser, DOM or external packages required)
import assert from 'node:assert/strict';
import { Race } from '../public/sim.js';
import { tracks } from '../public/tracks.js';

const straight = {
  width: 14, length: 1000,
  at: s => ({ x: 0, z: -s, y: 0, curve: 0, heading: 0, bank: 0 })
};
const dt = 1 / 120;
const solo = options => new Race(straight, { count: 1, ...options });
const drive = (race, seconds, input) => {
  for (let i = 0; i < Math.round(seconds / dt); ++i) race.step(dt, input);
  return race.cars[0];
};

{
  const r = solo({ laps: 2 });
  const c = drive(r, 3, { gas: 1 });
  assert(c.started && c.completed === 0 && c.speed > 17 && c.gear === 2);
  drive(r, 8, { brake: 1 });
  assert(c.s < 0 && c.speed < 0 && c.gear === -1);
  drive(r, 20, { gas: 1 });
  assert(c.s > 0 && c.completed === 0, 'Backing up across the line must not award a lap');
  drive(r, 45, { gas: 1 });
  assert(c.completed === 2 && c.finishTime > c.bestLap && c.bestLap > 0);
  const finish = c.finishTime;
  drive(r, 1, {});
  assert.equal(c.finishTime, finish);
}

{
  const r = solo({ manual: true });
  const c = drive(r, 8, { gas: 1 });
  assert(c.gear === 1 && c.speed < 21);
  r.shift(1);
  drive(r, 3, { gas: 1 });
  r.shift(-1);
  assert(c.speed > 29 && c.gear === 2, 'Reject an over-revving downshift');
  drive(r, .65, { handbrake: true, steer: 1 });
  assert(c.angle > .25 && c.slip > .7 && c.sideSpeed < -3);
}

for (const damage of [false, true]) {
  const r = solo({ damage });
  let hits = 0;
  r.onImpact = intensity => { assert(intensity > 0 && intensity <= 1); ++hits; };
  const c = drive(r, 6, { gas: 1 });
  drive(r, 2, { steer: -1, gas: 1 });
  assert(c.offroad && hits && Math.abs(c.d) < r.wall);
  assert.equal(c.damage > 0, damage);
  const before = c.s;
  r.resetCar();
  assert(c.s <= before && !c.offroad && !c.clean && !c.speed && !c.angle);
}

{
  const r = new Race(straight, { count: 2 });
  const [a, b] = r.cars;
  Object.assign(a, { d: 0, s: 0, speed: 39 });
  Object.assign(b, { d: 0, s: 12, speed: 17 });
  drive(r, .05, { gas: 1 });
  assert(a.drafting);
  drive(r, .45, { gas: 1 });
  assert(a.speed < b.speed && a.damage > 0 && b.damage > 0);
}

{
  // A stalled car on the grid should not force an entire lane to stop or
  // cause a high-speed pileup when the field comes back around.
  const r = new Race(tracks[2], { count: 8, laps: 2, difficulty: 2 });
  let hits = 0;
  r.onImpact = () => ++hits;
  while (r.time < 180 && !r.order[6].finishTime) r.step(dt, {});
  assert(r.order[6].finishTime && !hits);
}

for (const t of tracks) {
  for (const difficulty of [0, 1, 2]) {
    const r = new Race(t, { count: 8, laps: 2, difficulty });
    const player = r.cars[0];
    assert.equal(player.position, 6);
    // Use the same AI to supply analog controls through the human input path.
    while (r.time < Math.max(300,t.length/14) && !r.order.at(-1).finishTime) {
      r.driveAI(player, dt);
      r.step(dt, player.ai);
    }
    for (const [i, c] of r.order.entries()) {
      assert(c.completed === 2 && c.finishTime > 0, t.name + ' car ' + c.id);
      assert(Number.isFinite(c.s) && Number.isFinite(c.angle) && c.bestLap > 0);
      assert.equal(c.position, i + 1);
      if (i) assert(c.finishTime >= r.order[i - 1].finishTime);
    }
  }
  console.log(t.name, 'passed on all difficulties');
}
console.log('Driving and race checks passed.');
