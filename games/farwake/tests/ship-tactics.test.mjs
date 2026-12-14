import test from 'node:test';
import assert from 'node:assert/strict';
import { planShipFlight } from '../dist/ship-tactics.mjs';
import { advanceShip, getShipClass } from '../dist/fleet.mjs';
import { getGunneryBattery, batteryOrigin } from '../dist/gunnery-batteries.mjs';

const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ship = (classId = 'sparrow', extra = {}) => ({ id: 'crew-vessel', classId, ...getShipClass(classId).stats, x: 0, y: 0, vx: 0, vy: 0, angle: 0, angularVelocity: 0, hull: getShipClass(classId).stats.maxHull, energy: getShipClass(classId).stats.maxEnergy, ...extra });
function freeze(value) { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; }
function simulate(initial, options, { seconds = 90, dt = .1, observe = () => {}, stop = () => false } = {}) {
  let current = initial, memory = options.memory, last;
  for (let step = 0; step < seconds / dt; step++) {
    const time = step * dt, actual = typeof options === 'function' ? options(current, time) : options;
    last = planShipFlight(current, { ...actual, memory, time });
    for (const key of ['thrust', 'turn', 'strafe']) assert.ok(Number.isFinite(last.input[key]) && Math.abs(last.input[key]) <= 1, `${key} remains an ordinary control`);
    assert.ok(last.input.brake >= 0 && last.input.brake <= 1);
    assert.equal(last.input.fire, false); assert.equal(last.input.mine, false); assert.equal(last.input.boost, false);
    const before = current;
    current = advanceShip(current, dt, last.input); memory = last.memory;
    const angularLimit = getShipClass(current.classId).stats.maxAngularVelocity;
    assert.ok(Math.abs(angle(current.angle - before.angle)) <= angularLimit * dt + 1e-9, 'the pilot never snaps the hull heading');
    observe(current, last, time, before);
    if (stop(current, time)) return { ship: current, memory, plan: last, time, stopped: true };
  }
  return { ship: current, memory, plan: last, stopped: false };
}

test('the planner reads frozen perception and returns controls without moving a hull or inventing an unseen target', () => {
  const initial = freeze(ship('leviathan', { x: -600, angle: .3 }));
  const visible = freeze([{ id: 'raider', x: 0, y: 80, vx: 0, vy: 0, hp: 100, radius: 33 }]);
  const oldMemory = freeze({ mode: 'engage', targetId: 'vanished-enemy', targetSince: 0, nextDecisionAt: 1000 });
  const before = structuredClone({ initial, visible, oldMemory });
  const plan = planShipFlight(initial, { mode: 'engage', contacts: visible, memory: oldMemory, time: 10 });
  assert.equal(plan.targetId, 'raider');
  assert.deepEqual({ initial, visible, oldMemory }, before);
  const lost = planShipFlight(initial, { mode: 'engage', contacts: [], memory: plan.memory, time: 10.1 });
  assert.equal(lost.targetId, null); assert.equal(lost.intent, 'holding'); assert.equal(lost.input.fire, false);
});

test('a small ship and two heavy hulls reach and stop at a waypoint despite an adverse heading and existing momentum', () => {
  const destination = { x: 1200, y: -600 };
  for (const classId of ['sparrow', 'leviathan', 'judicator']) {
    const result = simulate(ship(classId, { angle: 2.6, vx: 150, vy: 35 }), { mode: 'travel', destination, arrivalRadius: 8 }, {
      seconds: 55, stop: current => distance(current, destination) < 14 && Math.hypot(current.vx, current.vy) < 4
    });
    assert.equal(result.stopped, true, `${classId} must finish the approach instead of circling the waypoint`);
  }
});

test('high closing speed is braked by the physical controls and the ship recovers a short approach', () => {
  const destination = { x: 170, y: 0 }; let usedBrake = false, farthest = 0;
  const result = simulate(ship('leviathan', { vx: 180 }), { mode: 'travel', destination, arrivalRadius: 4 }, {
    seconds: 35, observe: (current, plan) => { usedBrake ||= plan.input.thrust < 0 || plan.input.brake > 0; farthest = Math.max(farthest, current.x); },
    stop: current => distance(current, destination) < 10 && Math.hypot(current.vx, current.vy) < 3
  });
  assert.equal(usedBrake, true); assert.equal(result.stopped, true); assert.ok(farthest < 230, 'the pilot plans for momentum before passing the berth');
});

test('ships physically detour around a planet and a stationary hull before completing their route', () => {
  for (const classId of ['sparrow', 'leviathan', 'judicator']) {
    for (const kind of ['planet', 'ship']) {
      const obstacle = { id: 'obstacle', x: 0, y: 0, radius: kind === 'planet' ? 160 : 94, hull: 300 };
      const destination = { x: 800, y: 0 }; let minimumClearance = Infinity, avoided = false;
      const result = simulate(ship(classId, { x: -800 }), { mode: 'travel', destination, arrivalRadius: 8, [kind === 'planet' ? 'obstacles' : 'ships']: [obstacle] }, {
        seconds: 65, observe: (current, plan) => { minimumClearance = Math.min(minimumClearance, distance(current, obstacle) - current.radius - obstacle.radius); avoided ||= plan.intent === 'avoiding'; },
        stop: current => distance(current, destination) < 15 && Math.hypot(current.vx, current.vy) < 4
      });
      assert.equal(avoided, true); assert.equal(result.stopped, true, `${classId}/${kind} must finish its detour`);
      assert.ok(minimumClearance > 10, `${classId}/${kind} clearance ${minimumClearance}`);
    }
  }
});

test('a close berth clears its obstacle before turning onto the approach instead of alternating opposite orders', () => {
  const body = { id: 'port', x: 2520, y: -1260, radius: 122 }, destination = { x: 2297.75, y: -1143.35, bodyId: 'port' };
  const initial = ship('leviathan', { x: 2496.85, y: -1014.13, angle: -.16, vx: 1.97, vy: -10.12 });
  let minimumClearance = Infinity;
  const result = simulate(initial, { mode: 'travel', destination, arrivalRadius: 0, obstacles: [body], memory: { mode: 'travel', avoidId: 'body:port', avoidSide: 1 } }, {
    seconds: 50, observe: current => { minimumClearance = Math.min(minimumClearance, distance(current, body) - current.radius - body.radius); },
    stop: current => distance(current, destination) < 20 && Math.hypot(current.vx, current.vy) < 8
  });
  assert.equal(result.stopped, true); assert.ok(minimumClearance >= 0);
});

test('an oncoming vessel is avoided using its real motion and the original destination remains reachable', () => {
  const neighbor = { id: 'incoming', x: 500, y: 0, vx: -65, vy: 0, radius: 40, hull: 250 }, destination = { x: 900, y: 0 }; let clearance = Infinity;
  const result = simulate(ship('leviathan', { x: -700 }), (_current, time) => ({ mode: 'travel', destination, arrivalRadius: 8, ships: [{ ...neighbor, x: neighbor.x + neighbor.vx * time }] }), {
    seconds: 65, observe: (current, _plan, time) => { clearance = Math.min(clearance, distance(current, { ...neighbor, x: neighbor.x + neighbor.vx * (time + .1) }) - current.radius - neighbor.radius); },
    stop: current => distance(current, destination) < 15 && Math.hypot(current.vx, current.vy) < 4
  });
  assert.equal(result.stopped, true); assert.ok(clearance > 0, `moving hull clearance ${clearance}`);
});

test('a capital keeps a useful broadside and standoff against a moving target without switching batteries each turn', () => {
  for (const classId of ['leviathan', 'judicator']) {
    const target = { id: 'known-raider', x: 0, y: 0, vx: 15, vy: 5, hp: 400, radius: 40 };
    const batteries = new Set(); let opportunities = 0, samples = 0, closest = Infinity, farthest = 0;
    simulate(ship(classId, { x: -650 }), (_current, time) => ({ mode: 'engage', contacts: [{ ...target, x: target.x + target.vx * time, y: target.y + target.vy * time }], preferredRange: 500 }), {
      seconds: 80, observe: (current, plan, time) => {
        batteries.add(plan.batteryId);
        if (time < 25) return;
        const actual = { ...target, x: target.vx * (time + .1), y: target.vy * (time + .1) }, bank = getGunneryBattery(current, plan.batteryId), muzzle = batteryOrigin(current, bank), d = distance(current, actual);
        const error = angle(Math.atan2(actual.y - muzzle.y, actual.x - muzzle.x) - current.angle - bank.bearing);
        if (Math.abs(error) < bank.arcHalfAngle && distance(muzzle, actual) < bank.range) opportunities++;
        samples++; closest = Math.min(closest, d); farthest = Math.max(farthest, d);
      }
    });
    assert.equal(batteries.size, 1); assert.ok(['port', 'starboard'].includes([...batteries][0]));
    assert.ok(opportunities / samples > .9, `${classId} should present a shot through the real battery arc`);
    assert.ok(closest > 400 && farthest < 640, `${classId} standoff ${closest}–${farthest}`);
  }
});

test('a human-selected fore battery remains useful while the NPC follows a crossing target', () => {
  const target = { id: 'marked-target', x: 700, y: 100, vx: 0, vy: 22, hp: 200, radius: 33 }; let opportunities = 0, samples = 0;
  simulate(ship('leviathan'), (_current, time) => ({ mode: 'engage', contacts: [{ ...target, y: target.y + target.vy * time }], preferredRange: 430, batteryId: 'fore' }), {
    seconds: 65, observe: (current, plan, time) => {
      assert.equal(plan.batteryId, 'fore'); if (time < 20) return;
      const actual = { ...target, y: target.y + target.vy * (time + .1) }, bank = getGunneryBattery(current, 'fore'), muzzle = batteryOrigin(current, bank);
      if (Math.abs(angle(Math.atan2(actual.y - muzzle.y, actual.x - muzzle.x) - current.angle)) < bank.arcHalfAngle && distance(muzzle, actual) < bank.range) opportunities++;
      samples++;
    }
  });
  assert.ok(opportunities / samples > .9);
});

test('target commitment survives small range changes, but immediately releases a vanished or disabled contact', () => {
  const current = ship('leviathan'), a = { id: 'a', x: 450, y: 0, hp: 100 }, b = { id: 'b', x: 470, y: 0, hp: 100 };
  let plan = planShipFlight(current, { mode: 'engage', contacts: [a, b], time: 0 });
  const chosen = plan.targetId;
  for (let tick = 1; tick < 90; tick++) {
    plan = planShipFlight(current, { mode: 'engage', contacts: [{ ...a, x: tick % 2 ? 475 : 445 }, b], time: tick / 10, memory: plan.memory });
    assert.equal(plan.targetId, chosen);
  }
  plan = planShipFlight(current, { mode: 'engage', contacts: [{ ...a, disabled: true }, b], time: 9, memory: plan.memory });
  assert.equal(plan.targetId, 'b');
  plan = planShipFlight(current, { mode: 'engage', contacts: [], time: 9.1, memory: plan.memory });
  assert.equal(plan.targetId, null); assert.equal(plan.intent, 'holding');
});

test('serialized pilot memory resumes the same physical maneuver, and withdrawal does not attack or grant a jump', () => {
  const contact = { id: 'enemy', x: 150, y: 0, vx: 0, vy: 0, hp: 200, radius: 40 };
  const first = simulate(ship('leviathan'), { mode: 'withdraw', contacts: [contact] }, { seconds: 8 });
  assert.ok(distance(first.ship, contact) > 500);
  const restored = JSON.parse(JSON.stringify({ ship: first.ship, memory: first.memory }));
  const a = planShipFlight(first.ship, { mode: 'withdraw', contacts: [contact], memory: first.memory, time: 8 });
  const b = planShipFlight(restored.ship, { mode: 'withdraw', contacts: [contact], memory: restored.memory, time: 8 });
  assert.deepEqual(a, b); assert.equal(a.input.fire, false); assert.equal(a.input.boost, false);
  assert.deepEqual(advanceShip(first.ship, .1, a.input), advanceShip(restored.ship, .1, b.input));
});
