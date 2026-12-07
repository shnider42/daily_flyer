import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame } from '../public/engine.mjs';

// Contact power is deliberately retuned in 0.12. The batting contract remains
// timing/location control, seeded reproducibility and physically resolved flight.
function hit({ offset = 0, power = false, aim = { x: 0, y: 0 }, seed = 7143 } = {}) {
  const game = new BaseballGame({ seed, difficulty: 'rookie' }), s = game.state;
  s.time = 5 + Math.max(offset, 0); s.tick = Math.round(s.time * 120);
  s.phase = 'pitch'; s.phaseStartedAt = 4; s.phaseTime = s.time - 4;
  s.pitch = { id: 1, type: 'fastball', mph: 94, quality: 1,
    target: { x: .04, y: 1.04, z: 0 }, start: { x: -.32, y: 1.88, z: 18.44 },
    breakX: .04, breakY: .06, duration: 1, releaseAt: 4, contactAt: 5,
    resolved: false, aiSwing: null };
  assert(game.command({ type: 'swing', time: 5 + offset, aim, power }));
  assert.equal(s.phase, 'live');
  return game;
}

test('timing still controls pull and opposite-field contact while a centered hit stays straight', () => {
  const middle = hit().state, early = hit({ offset: -.1 }).state, late = hit({ offset: .1 }).state;
  assert.equal(middle.lastContact.timingLabel, 'On time');
  assert.equal(early.lastContact.timingLabel, 'Early'); assert.equal(late.lastContact.timingLabel, 'Late');
  assert(Math.abs(middle.ball.vx) < 2);
  assert(early.ball.vx < -10 && late.ball.vx > 10);
  assert(middle.lastContact.exitVelocity > early.lastContact.exitVelocity);
  assert(middle.lastContact.exitVelocity > late.lastContact.exitVelocity);
});

test('aiming well under the ball raises its flight but sacrifices exit speed', () => {
  const barrel = hit({ power: true, aim: { x: 0, y: -.04 } }).state;
  const under = hit({ power: true, aim: { x: 0, y: -.45 } }).state;
  assert(under.lastContact.launchAngle > barrel.lastContact.launchAngle + 15);
  assert(under.lastContact.exitVelocity < barrel.lastContact.exitVelocity - 12);
  assert.equal(under.lastContact.contactType, 'Under it');
});

test('a contact remains live and seeded reproducibly instead of assigning an early hit outcome', () => {
  const a = hit({ power: true, aim: { x: .2, y: -.1 } }), b = hit({ power: true, aim: { x: .2, y: -.1 } });
  assert.deepEqual(a.snapshot(), b.snapshot());
  assert.equal(a.state.result, null); assert.equal(a.state.homeRun, null);
  assert.deepEqual(a.state.score, [0, 0]);
  for (const value of [a.state.ball.vx, a.state.ball.vy, a.state.ball.vz]) assert(Number.isFinite(value));
});
