import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, BASE_DISTANCE, STEP } from '../public/engine.mjs';
import { runnerTravelTime } from '../public/running.mjs';

// Identical hard contact isolates the running decision from batting power and
// errors. The ball, defenders, throws, slides, and bag touches run normally.
function gapPlay({ park, fast = true, angle = -.35 }) {
  const game = new BaseballGame({ park, team: fast ? 'seals' : 'harbor', opponentTeam: 'foundry',
    seed: 7143, difficulty: 'rookie', humanSides: [0], guidance: 'simple' });
  const s = game.state;
  const lineup = Array.from({ length: 9 }, (_, index) => {
    s.batterIndex[0] = index;
    return { index, ...game.currentBatter };
  }).sort((a, b) => a.speed - b.speed);
  const batter = fast ? lineup.at(-1) : lineup[0];
  s.batterIndex[0] = batter.index;
  Object.assign(s, { time: 5, tick: 600, phase: 'pitch', phaseStartedAt: 4, phaseTime: 1,
    pitch: { id: 1, type: 'fastball', mph: 94, quality: 1, target: { x: .04, y: 1.04, z: 0 },
      start: { x: -.32, y: 1.88, z: 18.44 }, breakX: .04, breakY: .06,
      duration: 1, releaseAt: 4, contactAt: 5, resolved: false, aiSwing: null } });
  assert(game.command({ type: 'swing', side: 0, time: 5, aim: { x: 0, y: 0 } }));
  const speed = 110 / 2.236936, launch = 18 * Math.PI / 180, horizontal = speed * Math.cos(launch);
  Object.assign(s.ball, { x: 0, y: 1, z: .18, prevX: 0, prevY: 1, prevZ: .18,
    vx: Math.sin(angle) * horizontal, vy: Math.sin(launch) * speed, vz: Math.cos(angle) * horizontal,
    bounced: false, groundBounced: false, wallBounced: false });
  Object.assign(s.lastContact, { exitVelocity: 110, launchAngle: 18 });
  s.play.landing = game._predictLanding(); s.play.defense = null;
  // Midpoint draws suppress rare fielding/throwing errors without altering
  // fielder ratings, arm strength, reaction time, or the physical throw model.
  game._random = () => .5;
  const runner = s.runners[0], decisions = [], pickups = [], walls = [];
  let first = null, previousTarget = runner.targetBase, ticks = 0;
  while (s.phase === 'live' && ticks++ < 20 / STEP) {
    game.update(STEP);
    if (runner.targetBase !== previousTarget) {
      decisions.push({ from: previousTarget, to: runner.targetBase, path: runner.pathPosition });
      previousTarget = runner.targetBase;
    }
    for (const event of game.drainEvents()) {
      if (event.type === 'wall') walls.push(event);
      if (event.type === 'fielded') {
        const f = s.fielders.find(f => f.id === event.fielder);
        pickups.push({ time: s.time, id: f.id, x: f.x, z: f.z });
      }
    }
    if (!first && Number.isFinite(runner.touchedAt?.[1]) && s.phase === 'live') first = {
      at: runner.touchedAt[1], runnerRemaining: runnerTravelTime(runner, 2, BASE_DISTANCE), defenseRemaining: game._defensiveArrival(2),
    };
  }
  assert.equal(s.phase, 'result', 'the ordinary live play must settle');
  assert.deepEqual(s.errors, [0, 0], 'extra bases must come from the play, not an error');
  assert.equal(s.outs, 0);
  assert(first && pickups.length && walls.length, 'fixture must exercise a live wall carom and physical pickup');
  return { state: s, runner, first, decisions, pickups, walls };
}

test('assisted running rounds first for a fast runner but holds a slower runner on the same clean alley ball', () => {
  const fast = gapPlay({ park: 'harbor' }), slow = gapPlay({ park: 'harbor', fast: false });
  assert(fast.runner.speed > slow.runner.speed);
  assert.equal(fast.state.result.bases, 2); assert.equal(fast.state.bases[1]?.id, fast.runner.id);
  assert.equal(slow.state.result.bases, 1); assert.equal(slow.state.bases[0]?.id, slow.runner.id);
  assert(fast.decisions.some(d => d.from === 1 && d.to === 2 && d.path < 1), 'commit before stopping on first');
  assert(!slow.decisions.some(d => d.to > 1), 'do not send a slower runner into a clearly winning throw');
  assert(fast.first.at < slow.first.at);
  assert(fast.first.defenseRemaining > fast.first.runnerRemaining);
  assert(slow.first.defenseRemaining < slow.first.runnerRemaining);
  assert(Math.abs(fast.pickups[0].time - slow.pickups[0].time) < .05);
  assert(Math.hypot(fast.pickups[0].x - slow.pickups[0].x, fast.pickups[0].z - slow.pickups[0].z) < .1,
    'different outcomes must not come from secretly slowing the defense');
});

test('the same fast runner reads Fenway wall geometry differently in the two power alleys', () => {
  const monster = gapPlay({ park: 'fenway', angle: -.35 }), deepRight = gapPlay({ park: 'fenway', angle: .35 });
  assert.equal(monster.runner.speed, deepRight.runner.speed);
  assert.equal(monster.state.result.bases, 1); assert.equal(monster.state.bases[0]?.id, monster.runner.id);
  assert.equal(deepRight.state.result.bases, 2); assert.equal(deepRight.state.bases[1]?.id, deepRight.runner.id);
  assert(deepRight.state.result.distance > monster.state.result.distance + 25, 'the deep alley adds real ball travel');
  assert(deepRight.pickups[0].time > monster.pickups[0].time + .5, 'the later pickup creates the opportunity');
  assert(monster.first.defenseRemaining < monster.first.runnerRemaining);
  assert(deepRight.first.defenseRemaining > deepRight.first.runnerRemaining);
  assert(!monster.decisions.some(d => d.to > 1));
  assert(deepRight.decisions.some(d => d.to === 2 && d.path < 1));
});
