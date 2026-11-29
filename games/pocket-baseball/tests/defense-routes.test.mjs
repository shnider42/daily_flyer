import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASES, STEP, BALL_RADIUS, fieldRadius } from '../public/engine.mjs';

function advance(game, predicate, seconds = 15) {
  for (let i = 0; i < seconds / STEP; i++) { if (predicate()) return; game.update(STEP); }
  assert.fail(`Timed out: ${game.state.phase}/${game.state.play?.stage}`);
}
function live() {
  const g = new BaseballGame({ seed: 7143, humanSides: [0, 1] }), s = g.state;
  s.time = 5; s.tick = 600; s.phase = 'pitch';
  s.pitch = { id: 1, type: 'fastball', mph: 94, quality: 1, target: { x: .04, y: 1.04, z: 0 },
    start: { x: -.32, y: 1.88, z: 18.44 }, breakX: .04, breakY: .06, duration: 1,
    releaseAt: 4, contactAt: 5, resolved: false, aiSwing: null };
  assert.equal(g.command({ type: 'swing', side: 0, time: 5, aim: { x: 0, y: 0 } }), true);
  for (const f of s.fielders) f.cleanFieldUntil = 100;
  for (const r of s.runners) { r.speed = 0; r.manual = true; }
  return g;
}
function place(f, point) { Object.assign(f, point, { prevX: point.x, prevZ: point.z }); }
function gap(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }

test('an outfielder cuts across a rolling ball to a reachable interception ahead of its current position', () => {
  const g = live(), s = g.state;
  for (const f of s.fielders) { place(f, { x: -70, z: 10 }); f.speed = 0; }
  const center = s.fielders.find(f => f.id === 'CF'); place(center, { x: 20, z: 72 }); center.speed = 7.6;
  Object.assign(s.ball, { x: 0, y: BALL_RADIUS, z: 55, vx: 11, vy: 0, vz: 10, bounced: true });
  g.update(STEP);
  assert.equal(s.play.defense.primary, 'CF');
  assert.ok(s.play.defense.target.x > 8 && s.play.defense.target.z > 62, 'route must lead the moving ball');
  const initial = { x: center.x, z: center.z };
  for (let i = 0; i < 8; i++) g.update(STEP);
  assert.equal(gap(initial, center), 0, 'first-step reaction must be physical, not instant');
  advance(g, () => s.play.stage === 'held', 3);
  assert.equal(s.play.fielder, 'CF'); assert.ok(s.time - s.play.hitAt < 2);
  assert.ok(center.x > 9 && center.z > 63);
});

test('a high fly has one stable caller, a separated backup, one cutman and distinct base coverage', () => {
  const g = live(), s = g.state;
  Object.assign(s.ball, { x: 0, y: 18, z: 72, vx: 0, vy: 0, vz: 0, bounced: false });
  const callers = new Set();
  for (let i = 0; i < 90; i++) { g.update(STEP); callers.add(s.play.defense.primary); }
  assert.deepEqual([...callers], ['CF']);
  const roles = role => s.fielders.filter(f => f.assignment === role);
  assert.equal(roles('pursuit').length, 1); assert.equal(roles('backup').length, 1); assert.equal(roles('cutoff').length, 1);
  const plan = s.play.defense;
  assert.ok(gap(plan.target, plan.backupTarget) > 7);
  assert.ok(gap(plan.target, plan.cutoff) > 15);
  assert.deepEqual(roles('cover').map(f => f.assignmentBase).sort(), [1, 2, 3, 4]);
  const destinations = s.fielders.filter(f => ['pursuit', 'backup', 'cutoff', 'cover'].includes(f.assignment)).map(f => f.target);
  for (let i = 0; i < destinations.length; i++) for (let j = i + 1; j < destinations.length; j++) {
    assert.ok(gap(destinations[i], destinations[j]) > 2, 'defenders must not share the same catch/base assignment');
  }
  advance(g, () => s.play.caught, 3);
  assert.equal(s.play.catchFielder, 'CF');
});

test('a carom read follows the actual flat Monster wall instead of running to an unreachable landing behind it', () => {
  const g = live(), s = g.state; g.options.park = s.options.park = 'fenway';
  for (const f of s.fielders) { place(f, { x: 65, z: 10 }); f.speed = 0; }
  const angle = -25 * Math.PI / 180, radius = fieldRadius(angle, 'fenway'), direction = { x: Math.sin(angle), z: Math.cos(angle) };
  const left = s.fielders.find(f => f.id === 'LF');
  place(left, { x: direction.x * (radius - 19), z: direction.z * (radius - 19) }); left.speed = 7.3;
  Object.assign(s.ball, { x: direction.x * (radius - 2), z: direction.z * (radius - 2), y: 5,
    vx: direction.x * 40, vz: direction.z * 40, vy: 0, bounced: false });
  g.update(STEP);
  const target = s.play.defense.target;
  assert.equal(s.play.defense.primary, 'LF');
  assert.ok(target.x > s.ball.x + 20, 'the flat-wall rebound must change the lateral intercept');
  assert.ok(Math.hypot(target.x, target.z) < fieldRadius(Math.atan2(target.x, target.z), 'fenway') - 5);
  advance(g, () => s.play.stage === 'held', 6);
  assert.equal(s.play.fielder, 'LF'); assert.equal(s.ball.wallBounced, true);
  assert.ok(g.drainEvents().some(e => e.type === 'wall'));
});

test('a defender cannot gain a second full movement step when his assignment changes within one tick', () => {
  const g = new BaseballGame(), f = g.state.fielders.find(player => player.id === 'SS'), start = { x: f.x, z: f.z };
  g._moveFielder(f, { x: 25, z: 65 });
  g._moveFielder(f, BASES[2]);
  assert.ok(gap(start, f) <= f.speed * STEP + 1e-8);
  const after = { x: f.x, z: f.z }; g.state.tick++;
  g._moveFielder(f, BASES[2]);
  assert.ok(gap(after, f) > 0 && gap(after, f) <= f.speed * STEP + 1e-8);
});

test('when first charges a bunt, second covers first and the other bags keep separate receivers', () => {
  const g = live(), s = g.state;
  s.play.bunt = true;
  Object.assign(s.ball, { x: 16, z: 12, y: BALL_RADIUS, vx: 0, vy: 0, vz: 0, bounced: true });
  for (let i = 0; i < 36; i++) g.update(STEP);
  assert.equal(s.play.defense.primary, '1B');
  const firstCover = s.fielders.find(f => f.assignment === 'cover' && f.assignmentBase === 1);
  assert.equal(firstCover.id, '2B'); assert.deepEqual(firstCover.target, { x: BASES[1].x, z: BASES[1].z });
  const covers = s.fielders.filter(f => f.assignment === 'cover');
  assert.deepEqual(covers.map(f => f.assignmentBase).sort(), [1, 2, 3, 4]);
  assert.ok(s.fielders.find(f => f.id === '1B').z < 21, 'the first baseman must actually charge');
});

function deepThrow(arm = .25) {
  const g = live(), s = g.state, source = s.fielders.find(f => f.id === 'LF');
  place(source, { x: -20, z: 92 }); source.arm = arm; source.accuracy = 1;
  g._fieldBall(source); g._prepareThrow(4);
  return g;
}

test('a deep weak-arm throw physically reaches a cutman and relays to the chosen base with a receiver waiting there', () => {
  const g = deepThrow(), s = g.state;
  advance(g, () => s.play.stage === 'throw');
  const firstLeg = s.play.throw;
  assert.equal(firstLeg.leg, 'cutoff'); assert.equal(firstLeg.base, 4); assert.equal(s.play.throwBase, 4);
  assert.notEqual(firstLeg.receiver, 'C'); assert.ok(gap(firstLeg.to, BASES[4]) > 30);
  const home = s.fielders.find(f => f.id === 'C'); assert.equal(home.assignmentBase, 4); assert.ok(gap(home.target, BASES[4]) < .01);
  assert.equal(s.play.stage, 'throw'); assert.equal(s.fielders.find(f => f.id === firstLeg.receiver).hasBall, false);
  advance(g, () => s.play.relay?.stage === 'received');
  const cutman = s.fielders.find(f => f.id === s.play.fielder);
  assert.equal(cutman.id, firstLeg.receiver); assert.ok(cutman.hasBall);
  assert.ok(s.time > firstLeg.startedAt + 1); assert.ok(gap(cutman, BASES[4]) > 30); assert.equal(s.outs, 0);
  assert.equal(s.play.coverBase, null); assert.equal(s.play.queuedBase, 4);
  advance(g, () => s.play.stage === 'throw');
  assert.equal(s.play.throw.leg, 'base'); assert.equal(s.play.throw.receiver, 'C'); assert.equal(s.play.throw.base, 4);
  assert.equal(s.play.throwCount, 2);
  advance(g, () => s.play.relay?.stage === 'complete');
  assert.ok(home.hasBall && gap(home, BASES[4]) < 1);
  assert.equal(g.drainEvents().filter(e => e.type === 'relay').length, 1);
});

test('a changed final bag queues after the cutoff catch and does not redirect a ball already in flight', () => {
  const g = deepThrow(), s = g.state;
  advance(g, () => s.play.stage === 'throw');
  const firstTarget = { ...s.play.throw.to };
  assert.equal(g.command({ type: 'throw', side: 1, base: 3 }), true);
  assert.equal(s.play.throw.base, 4); assert.deepEqual(s.play.throw.to, firstTarget);
  advance(g, () => s.play.throwCount === 2);
  assert.equal(s.play.throw.leg, 'base'); assert.equal(s.play.throw.base, 3); assert.equal(s.play.throw.receiver, '3B');
});

test('a strong arm may throw deep directly while a serialized weak-arm cutoff replays identically', () => {
  const direct = deepThrow(.98);
  advance(direct, () => direct.state.play.stage === 'throw');
  assert.equal(direct.state.play.throw.leg, 'base'); assert.equal(direct.state.play.throw.receiver, 'C');
  assert.equal(direct.state.play.relay, null);
  const g = deepThrow(); advance(g, () => g.state.play.stage === 'throw' && g.state.play.throw.elapsed > .6);
  const replay = new BaseballGame().restore(g.snapshot());
  for (let i = 0; i < 540; i++) { g.update(STEP); replay.update(STEP); }
  assert.deepEqual(replay.snapshot(), g.snapshot());
  assert.equal(g.state.play.relay.stage, 'complete');
});
