import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../public/engine.js';
import { TEAMS } from '../public/teams.js';

const fixture = (options = {}) => new Match({ home: TEAMS[0], away: TEAMS[1], seed: 409, ...options });
function until(m, predicate, frames = 1200) {
  for (let i = 0; i < frames && !predicate(); i++) m.step(1 / 60);
  assert.ok(predicate(), `expected state within ${frames / 60} simulation seconds`);
}
function live() { const m = fixture(); until(m, () => m.phase === 'live'); return m; }
function closeShot() {
  const m = live(), shooter = m.carrier(), defender = m.active(1)[0];
  m._moveAI = () => {}; m.frontcourt = true;
  m.active().forEach((p, i) => { p.x = 45 + (i % 5) * 95; p.y = 310 + Math.floor(i / 5) * 100; p.vx = p.vy = 0; });
  shooter.x = 250; shooter.y = 110; shooter.vy = -100;
  defender.x = 275; defender.y = 110; defender.vx = -70;
  m.ball.x = shooter.x; m.ball.y = shooter.y; m.controlled = shooter.id;
  return { m, shooter, defender };
}

test('opening inbound visibly leaves the boundary and clocks start at its first catch', () => {
  const m = fixture(), clock = m.clock;
  assert.equal(m.ball.owner, null); assert.equal(m.phase, 'inbound');
  until(m, () => m.ball.flight?.inbound);
  assert.equal(m.phase, 'inbound'); assert.equal(m.ball.owner, null); assert.equal(m.clock, clock); assert.equal(m.shotClock, 30);
  const from = m.player(m.ball.flight.from), receiver = m.player(m.ball.flight.target);
  assert.ok(from.x < 0 || from.x > 500 || from.y < 0 || from.y > 940, 'thrower releases from beyond a boundary');
  assert.notEqual(from.id, receiver.id);
  until(m, () => m.phase === 'live');
  assert.equal(m.carrier().id, receiver.id); assert.equal(m.clock, clock); assert.equal(m.shotClock, 30);
  assert.ok(m.referees.some(r => r.signal === 'play' && r.signalTime > 0));
  m.step(1 / 60); assert.ok(m.clock < clock); assert.ok(m.shotClock < 30);
});

test('A releases a ready inbound as a real pass and cannot bypass its setup', () => {
  const m = live(); m._prepareInbound(0, { x: 20, y: 350 }, .75, 21);
  assert.equal(m.action('pass'), false);
  until(m, () => m.inbound?.stage === 'ready');
  const clock = m.clock, inbounder = m.inbound.inbounder, target = m.inbound.receiver;
  assert.equal(m.ball.owner, inbounder); assert.equal(m.action('pass'), true);
  assert.equal(m.ball.owner, null); assert.equal(m.ball.flight.inbound, true); assert.equal(m.ball.flight.target, target);
  assert.equal(m.phase, 'inbound'); assert.equal(m.action('pass'), false);
  until(m, () => m.phase === 'live');
  assert.equal(m.carrier().id, target); assert.equal(m.clock, clock); assert.equal(m.shotClock, 21);
});

test('late shooting contact survives the finish and sends a miss for two or a make for one', () => {
  for (const made of [false, true]) {
    const { m, shooter, defender } = closeShot();
    const values = [made ? 0 : .999, 0, .5, .5]; m.random = () => values.shift() ?? .5;
    const clock = m.clock, positions = new Map(m.active().map(p => [p.id, { x: p.x, y: p.y }]));
    assert.equal(m.action('shoot', { timing: .65 }), true);
    assert.equal(m.ball.flight.foul, defender.id); assert.equal(m.ball.flight.made, made);
    assert.ok(m.drainEvents().some(e => e.type === 'whistle'));
    assert.ok(m.referees.some(r => r.signal === 'foul'));
    until(m, () => m.phase === 'freeThrow');
    assert.equal(m.clock, clock, 'the shooting whistle stops the clock before the ball arrives');
    assert.equal(m.score[0], made ? 2 : 0); assert.equal(m.stats[0].fga, made ? 1 : 0);
    assert.equal(m.freeThrows.remaining, made ? 1 : 2); assert.equal(m.freeThrows.ready, false);
    assert.equal(m.freeThrows.shooter, shooter.id); assert.equal(m.teamFouls[1], 1);
    assert.ok(Math.hypot(shooter.x - positions.get(shooter.id).x, shooter.y - positions.get(shooter.id).y) < 35, 'the shooter is not teleported to the foul line');
    const foul = m.drainEvents().find(e => e.type === 'foul');
    assert.match(foul.text, made ? /and one/ : /2 shots/);
  }
});

test('free-throw lineup walks into position with frozen clocks and only then permits a shot', () => {
  const { m, shooter, defender } = closeShot(); m._foul(defender, shooter, { shooting: true, shots: 2 });
  const clock = m.clock, shotClock = m.shotClock; let maxStep = 0;
  assert.equal(m.action('shoot'), false);
  for (let frame = 0; frame < 900 && !(m.freeThrows.ready && m.phaseTime <= 0); frame++) {
    const before = new Map(m.active().map(p => [p.id, { x: p.x, y: p.y }])); m.step(1 / 60);
    for (const p of m.active()) { const old = before.get(p.id); maxStep = Math.max(maxStep, Math.hypot(p.x - old.x, p.y - old.y)); }
    assert.equal(m.clock, clock); assert.equal(m.shotClock, shotClock);
  }
  assert.equal(m.freeThrows.ready, true); assert.equal(m.freeThrows.awaiting, true);
  assert.ok(maxStep < 6, `lineup moves on foot (${maxStep})`);
  assert.ok(Math.hypot(shooter.x - 250, shooter.y - 190) < 16);
  assert.equal(m.ball.owner, shooter.id); assert.equal(m.action('shoot', { timing: .65 }), true);
  assert.equal(m.ball.flight.kind, 'freeThrow'); assert.equal(m.freeThrows.stage, 'shot');
});

test('blocking calls require defender-driven contact; legal standing, retreat and lateral coverage do not foul', () => {
  const cases = [
    { name: 'late moving body', vx: -120, vy: 90, foul: true },
    { name: 'stationary legal guard', vx: 0, vy: 0, foul: false },
    { name: 'legal retreat', vx: -100, vy: -80, foul: false },
    { name: 'legal lateral shadow', vx: 120, vy: 0, foul: false },
    { name: 'tangential coverage', vx: 145, vy: 36.25, foul: false },
  ];
  for (const scenario of cases) for (const reverse of [false, true]) {
    const { m, shooter, defender } = closeShot();
    shooter.x = 250; shooter.y = 200; shooter.vx = 0; shooter.vy = -150;
    defender.x = 255; defender.y = 180; defender.vx = scenario.vx; defender.vy = scenario.vy;
    shooter.contactCooldown = defender.contactCooldown = 0; m.random = () => 0;
    const normal = { x: .2425, y: -.9701 };
    if (reverse) m._bodyContact(defender, shooter, { x: -normal.x, y: -normal.y });
    else m._bodyContact(shooter, defender, normal);
    assert.equal(m.teamFouls[1], scenario.foul ? 1 : 0, scenario.name);
    assert.equal(m.phase, scenario.foul ? 'inbound' : 'live', scenario.name);
    if (scenario.foul) assert.ok(m.drainEvents().some(e => e.type === 'foul' && e.reason === 'blocking' && /inbound/.test(e.text)));
  }
});

test('hard opponent contact causes a brief fall, rejects actions, and cannot repeatedly knock a player down', () => {
  const m = live(), a = m.active(0)[1], b = m.active(1)[1];
  m._moveAI = () => {}; a.x = 240; a.y = 450; b.x = 265; b.y = 450;
  a.vx = 210; a.vy = 0; b.vx = -200; b.vy = 0; a.height = 72; b.height = 84;
  a.contactCooldown = b.contactCooldown = 0; m.random = () => 0;
  m._bodyContact(a, b, { x: 1, y: 0 });
  assert.ok(a.fallTime > .5 && a.fallTime < .9); assert.equal(a.fallTime, a.fallDuration);
  assert.equal(a.anim, 'fall'); assert.ok(a.contactCooldown > a.fallTime);
  m._giveBall(a); m.controlled = a.id;
  assert.equal(m.action('shoot'), false); assert.equal(m.action('pass'), false); assert.equal(m.action('through'), false);
  const original = a.fallTime; m._bodyContact(a, b, { x: 1, y: 0 }); assert.equal(a.fallTime, original);
  until(m, () => a.fallTime === 0);
  assert.ok(a.contactCooldown > 0); assert.equal(m.action('pass', { targetId: m.active(0)[2].id }), true);
});

test('a called shooting foul cannot be erased by a subsequent attempted block', () => {
  const { m, defender } = closeShot(); m.random = () => 0;
  m.action('shoot', { timing: .65 }); const shot = m.ball.flight;
  defender.actionCooldown = 0;
  assert.equal(m._block(defender), true); assert.equal(m.ball.flight, shot); assert.equal(shot.foul, defender.id);
  assert.equal(m.stats[1].blocks, 0);
  until(m, () => m.phase === 'freeThrow'); assert.equal(m.freeThrows.remaining, 1);
});

test('referees travel continuously, signal actual calls and have isolated replay snapshots', () => {
  const m = live(), before = m.referees.map(r => ({ ...r }));
  m.ball.y = 100; for (let i = 0; i < 60; i++) m._updateReferees(1 / 60);
  assert.ok(m.referees.some((r, i) => Math.hypot(r.x - before[i].x, r.y - before[i].y) > 40));
  assert.ok(m.referees.every(r => Number.isFinite(r.x + r.y) && r.x >= 0 && r.x <= 500 && r.y >= 0 && r.y <= 940));
  m._foul(m.active(1)[0], m.carrier(), { shooting: true, shots: 2 });
  assert.ok(m.referees.some(r => ['foul', 'freeThrow'].includes(r.signal) && r.signalTime > 0));
  const snapshot = m.snapshot(); snapshot.referees[0].x = -999;
  snapshot.freeThrows.targets[m.freeThrows.shooter].y = -999;
  assert.notEqual(m.referees[0].x, -999); assert.notEqual(m.freeThrows.targets[m.freeThrows.shooter].y, -999);
});

test('dead-ball substitutions remap the inbound receiver and free-throw lane assignment without stalls', () => {
  const m = live(); m._prepareInbound(0, { x: 20, y: 350 }, .75, 30);
  const old = m.player(m.inbound.receiver), incoming = m.players.find(p => p.team === 0 && !p.active);
  assert.equal(m.action('substitute', { outId: old.id, inId: incoming.id }), true);
  assert.equal(m.inbound.receiver, incoming.id); assert.ok(m.inbound.targets[incoming.id]);
  assert.equal(m.inbound.targets[old.id], undefined);
  until(m, () => m.phase === 'live'); assert.equal(m.carrier().id, incoming.id);
  const shooter = m.carrier(), defender = m.active(1)[0]; m._foul(defender, shooter, { shooting: true });
  const lane = m.active(1)[1], reserve = m.players.find(p => p.team === 1 && !p.active);
  assert.equal(m.action('substitute', { outId: lane.id, inId: reserve.id }), true);
  assert.ok(m.freeThrows.targets[reserve.id]); assert.equal(m.freeThrows.targets[lane.id], undefined);
  until(m, () => m.freeThrows.ready && m.phaseTime <= 0);
  assert.equal(m.action('shoot', { timing: .65 }), true);
});

test('free-throw shooter routes around a player waiting outside the arc instead of deadlocking', () => {
  const m = fixture({ home: TEAMS.find(t => t.id === 'boston-college'), away: TEAMS.find(t => t.id === 'duke'), seed: 42 });
  until(m, () => m.phase === 'live');
  const own = [[250,355],[60,250],[440,250],[120,125],[360,125]], away = [[250,305],[100,220],[420,220],[150,100],[320,80]];
  for (const p of m.active()) { [p.x, p.y] = (p.team ? away : own)[p.slot]; p.vx = p.vy = 0; }
  m._giveBall(m.player(0)); m._foul(m.player(100), m.player(0), { shooting: true, shots: 2 });
  assert.ok(m.referees.some(r => r.signal === 'foul'), 'the raised-fist call survives the same-frame FT award');
  for (let i = 0; i < 30; i++) m.step(1 / 60);
  assert.ok(m.referees.some(r => r.signal === 'foul'), 'the foul signal remains visible for at least half a second');
  until(m, () => m.freeThrows.ready && m.phaseTime <= 0, 540);
  assert.ok(Math.hypot(m.player(0).x - 250, m.player(0).y - 190) < 16);
  assert.equal(m.action('shoot', { timing: .65 }), true);
});

test('crowded lane setup commits around a blocker instead of oscillating between two settled players', () => {
  const m = fixture({ home: TEAMS.find(t => t.id === 'georgetown'), away: TEAMS.find(t => t.id === 'michigan-state'), seed: 419 });
  until(m, () => m.phase === 'live');
  m._startFreeThrows(m.player(104), 1);
  for (const p of m.active()) { Object.assign(p, m.freeThrows.targets[p.id]); p.vx = p.vy = 0; }
  Object.assign(m.player(3), { x: 340.19, y: 820.32 });
  Object.assign(m.player(4), { x: 310.60, y: 825.28 });
  m.step(1 / 60);
  assert.ok(m.player(3).restartDetour, 'the crossing player chooses a route around the settled lane');
  const route = m.player(3).restartDetour.target, snapshot = m.snapshot();
  snapshot.players.find(p => p.id === 3).restartDetour.target.x = -999;
  assert.notEqual(route.x, -999, 'replays own committed dead-ball route targets');
  until(m, () => m.freeThrows.ready && m.phaseTime <= 0, 360);
  assert.equal(m.action('shoot', { timing: .65 }), false, 'the CPU team owns this free throw');
});

test('short layup taps stay viable throughout layup range and the short green zone matches feedback', () => {
  for (const timing of [0, .5, .8]) {
    const m = live(), p = m.carrier(); m._moveAI = () => {};
    for (const q of m.active(1)) { q.x = 450; q.y = 700 + q.slot * 35; }
    p.x = 250; p.y = 136.5; m.ball.x = p.x; m.ball.y = p.y; m.frontcourt = true; m.random = () => .999;
    assert.equal(m.action('shoot', { timing }), true);
    assert.equal(m.ball.flight.type, 'layup'); assert.ok(m.ball.flight.quality > .7 && m.ball.flight.quality < 1);
    assert.equal(m.shotFeedback.text, timing === 0 ? 'GOOD RELEASE' : 'GREAT RELEASE');
    assert.equal(m.ball.flight.made, false, 'a favorable finish still can miss');
  }
});

test('waiting for an occupied lane spot never parks on another player’s final assignment', () => {
  const m = live(); m._startFreeThrows(m.player(4), 2);
  for (const p of m.active()) { Object.assign(p, m.freeThrows.targets[p.id]); p.vx = p.vy = 0; }
  const middle = m.active().find(p => m.freeThrows.targets[p.id].x === 327 && m.freeThrows.targets[p.id].y === 152.5);
  const upper = m.active().find(p => m.freeThrows.targets[p.id].x === 327 && m.freeThrows.targets[p.id].y === 187.5);
  Object.assign(middle, { x: 305, y: 190.605 }); Object.assign(upper, { x: 305, y: 149.395 });
  until(m, () => m.freeThrows.ready && m.phaseTime <= 0, 360);
  assert.equal(m.action('shoot', { timing: .65 }), true);
});

test('frontcourt baseline inbound reserves attainable space instead of clamping defenders onto each other', () => {
  const m = live(); m._prepareInbound(0, { x: 184.26, y: 52.5 }, .75, 20);
  const targets = m.inbound.targets;
  for (const d of m.active(1)) for (const other of m.active()) if (d.id !== other.id)
    assert.ok(Math.hypot(targets[d.id].x - targets[other.id].x, targets[d.id].y - targets[other.id].y) >= 41.9);
  until(m, () => m.phase === 'live', 900);
  assert.equal(m.carrier().team, 0); assert.equal(m.shotClock, 20);
});
