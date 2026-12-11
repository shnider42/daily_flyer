import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, startRound, stepMatch, recover, drainEvents, serializeSummary, scoreRound, PUNCHES, OPPONENTS, RING, FIGHTER_RADIUS } from '../public/engine.mjs';

const blank = () => ({ x: 0, y: 0 });
function match(options = {}) {
  const state = createMatch({ mode: 'versus', seed: 42, roundSeconds: 90, ...options });
  startRound(state);
  drainEvents(state);
  return state;
}
function close(state, distance = 67) {
  state.fighters[0].x = 340; state.fighters[0].y = 300; state.fighters[0].angle = 0;
  state.fighters[1].x = 340 + distance; state.fighters[1].y = 300; state.fighters[1].angle = Math.PI;
}
function tick(state, seconds, input = [blank(), blank()], rate = 120) {
  const count = Math.round(seconds * rate);
  for (let i = 0; i < count; i++) stepMatch(state, typeof input === 'function' ? input(i, state) : input, 1 / rate);
}
function punch(state, type = 'jab', attacker = 0, defense = {}) {
  const input = [blank(), blank()];
  input[attacker][type] = true;
  Object.assign(input[1 - attacker], defense);
  stepMatch(state, input, 1 / 120);
  input[attacker][type] = false;
  tick(state, PUNCHES[type].duration + .1, input);
}
function downPlayer(state, id = 0) {
  close(state);
  state.fighters[id].hp = 1;
  punch(state, 'cross', 1 - id);
  assert.equal(state.fighters[id].down, true);
}

test('new match validates options, has four distinct opponents, and requires an explicit start', () => {
  const state = createMatch({ rounds: -2, roundSeconds: Infinity, difficulty: 'bogus', opponent: 900, mode: 'bad' });
  assert.equal(OPPONENTS.length, 4);
  assert.equal(new Set(OPPONENTS.map(x => x.style)).size, 4);
  assert.equal(state.rounds, 1);
  assert.equal(state.roundSeconds, 90);
  assert.equal(state.difficulty, 'contender');
  assert.equal(state.opponent, 3);
  assert.equal(state.mode, 'quick');
  tick(state, 1, [{ jab: true, x: 1 }, { cross: true }]);
  assert.equal(state.fighters[0].stats.thrown, 0);
  assert.equal(state.fighters[0].x, 285);
  assert.equal(state.clock, 90);
  assert.equal(startRound(state), true);
  assert.equal(startRound(state), false);
});

test('punches damage only at their impact time and only inside reach', () => {
  const state = match();
  close(state);
  stepMatch(state, [{ cross: true }, {}], 1 / 120);
  assert.equal(state.fighters[1].hp, 100);
  tick(state, .125);
  assert.equal(state.fighters[1].hp, 100);
  tick(state, .1);
  assert.ok(state.fighters[1].hp < 100);
  assert.equal(state.fighters[0].stats.landed, 1);
  const hit = drainEvents(state).find(event => event.type === 'hit');
  assert.equal(hit.punch, 'cross');
  assert.equal(hit.attacker, 0);
  assert.equal(hit.defender, 1);

  const far = match();
  close(far, PUNCHES.cross.range + 20);
  punch(far, 'cross');
  assert.equal(far.fighters[1].hp, 100);
  assert.equal(far.fighters[0].stats.thrown, 1);
  assert.equal(far.fighters[0].stats.landed, 0);
});

test('a punch that is facing away misses instead of hitting behind the boxer', () => {
  const state = match();
  close(state);
  state.fighters[0].angle = Math.PI;
  punch(state, 'jab');
  assert.equal(state.fighters[1].hp, 100);
});

test('an out-of-range punch emits miss at impact and emits no hit', () => {
  const state = match(); close(state, PUNCHES.jab.range + 30);
  stepMatch(state, [{ jab: true }, {}], 1 / 120);
  assert.equal(drainEvents(state).some(event => event.type === 'miss'), false);
  tick(state, .2);
  const events = drainEvents(state);
  assert.equal(events.filter(event => event.type === 'hit').length, 0);
  const misses = events.filter(event => event.type === 'miss');
  assert.equal(misses.length, 1);
  assert.equal(misses[0].reason, 'range');
  assert.equal(misses[0].fighter, 0);
  assert.equal(misses[0].punch, 'jab');
  assert.equal(state.fighters[1].hp, 100);
});

test('jab, cross, hook, and body all function and have distinct damage and cost', () => {
  const damage = [], cost = [];
  for (const type of Object.keys(PUNCHES)) {
    const state = match(); close(state);
    punch(state, type);
    assert.equal(state.fighters[0].stats.thrown, 1, type);
    assert.equal(state.fighters[0].stats.landed, 1, type);
    assert.ok(state.fighters[1].hp < 100, type);
    damage.push(state.fighters[0].stats.damage);
    cost.push(PUNCHES[type].stamina);
  }
  assert.equal(new Set(damage).size, 4);
  assert.equal(new Set(cost).size, 4);
});

test('high guard blocks head punches while body work bypasses it and costs the defender stamina', () => {
  const open = match(); close(open); punch(open, 'cross');
  const guarded = match(); close(guarded); punch(guarded, 'cross', 0, { block: true });
  assert.ok(guarded.fighters[1].hp > open.fighters[1].hp + 8);
  assert.equal(guarded.fighters[0].stats.landed, 0);
  assert.equal(guarded.fighters[1].stats.blocks, 1);
  assert.ok(guarded.fighters[1].guard < 90);
  const body = match(); close(body); punch(body, 'body', 0, { block: true });
  assert.equal(body.fighters[0].stats.body, 1);
  assert.equal(body.fighters[1].stats.blocks, 0);
  assert.ok(body.fighters[1].stamina < 90);
});

test('timed slip avoids a head shot, grants a counter window, and cannot duck a body shot', () => {
  const head = match(); close(head);
  stepMatch(head, [{ jab: true }, { slip: true }], 1 / 120);
  tick(head, .15);
  assert.equal(head.fighters[1].hp, 100);
  assert.equal(head.fighters[1].stats.slipped, 1);
  assert.ok(head.fighters[1].counter > 0);
  assert.ok(drainEvents(head).some(event => event.type === 'slip' && event.successful));
  const body = match(); close(body);
  stepMatch(body, [{ body: true }, { slip: true }], 1 / 120);
  tick(body, .25);
  assert.ok(body.fighters[1].hp < 100);
  assert.equal(body.fighters[1].stats.slipped, 0);
});

test('slip cooldown and attack recovery prevent repeated inputs bypassing recovery', () => {
  const state = match(); close(state);
  tick(state, .8, [{ jab: true }, { slip: true }]);
  assert.ok(state.fighters[0].stats.thrown <= 3);
  const slips = drainEvents(state).filter(event => event.type === 'slip' && event.fighter === 1 && !event.successful);
  assert.equal(slips.length, 1);
});

test('a punch pressed in the final 160ms of recovery buffers once into a combination', () => {
  const state = match(); close(state, 200);
  stepMatch(state, [{ jab: true }, {}], 1 / 120);
  tick(state, .18);
  stepMatch(state, [{ cross: true }, {}], 1 / 120);
  tick(state, .2);
  assert.equal(state.fighters[0].stats.thrown, 2);
  assert.equal(state.fighters[0].attack.type, 'cross');
  tick(state, 1);
  assert.equal(state.fighters[0].stats.thrown, 2);
});

test('exhausted punches are weaker and slower; resting restores stamina', () => {
  const full = match(); close(full); punch(full, 'cross');
  const tired = match(); close(tired); tired.fighters[0].stamina = 6;
  stepMatch(tired, [{ cross: true }, {}], 1 / 120);
  assert.ok(tired.fighters[0].attack.duration > PUNCHES.cross.duration);
  tick(tired, 1);
  assert.ok(tired.fighters[0].stats.damage < full.fighters[0].stats.damage * .7);
  const before = tired.fighters[0].stamina;
  tick(tired, 2);
  assert.ok(tired.fighters[0].stamina > before + 25);
});

test('indefinite guarding exhausts guard integrity and lowering it restores reserves', () => {
  const state = match();
  tick(state, 15, [{ block: true }, {}]);
  assert.ok(drainEvents(state).some(event => event.type === 'block' && event.broken));
  assert.ok(state.fighters[0].guard < 15);
  tick(state, 3);
  assert.ok(state.fighters[0].guard > 45);
});

test('movement is normalized and fighters stay inside the ring and separate on overlap', () => {
  const horizontal = match(), diagonal = match();
  tick(horizontal, .5, [{ x: 1 }, {}]);
  tick(diagonal, .5, [{ x: 1, y: 1 }, {}]);
  const h = horizontal.fighters[0], d = diagonal.fighters[0];
  assert.ok(Math.abs(Math.hypot(d.x - 285, d.y - 300) - (h.x - 285)) < .01);
  tick(horizontal, 10, [{ x: -99, y: -99 }, { x: 99, y: 99 }]);
  for (const fighter of horizontal.fighters) {
    assert.ok(fighter.x >= RING.left + FIGHTER_RADIUS && fighter.x <= RING.right - FIGHTER_RADIUS);
    assert.ok(fighter.y >= RING.top + FIGHTER_RADIUS && fighter.y <= RING.bottom - FIGHTER_RADIUS);
  }
  diagonal.fighters[0].x = diagonal.fighters[1].x = 400;
  diagonal.fighters[0].y = diagonal.fighters[1].y = 300;
  stepMatch(diagonal, [], 1 / 120);
  assert.ok(Math.hypot(diagonal.fighters[0].x - diagonal.fighters[1].x, diagonal.fighters[0].y - diagonal.fighters[1].y) >= 55 - 1e-8);
});

test('movement into every boundary keeps the entire body inside the ropes', () => {
  for (const [input, field, expected] of [
    [{ x: -1 }, 'x', RING.left + FIGHTER_RADIUS],
    [{ x: 1 }, 'x', RING.right - FIGHTER_RADIUS],
    [{ y: -1 }, 'y', RING.top + FIGHTER_RADIUS],
    [{ y: 1 }, 'y', RING.bottom - FIGHTER_RADIUS],
  ]) {
    const state = match();
    // Separate lanes keep this focused on each wall instead of another boxer.
    state.fighters[0].y = 200; state.fighters[1].y = 400;
    tick(state, 5, [input, {}]);
    assert.ok(Math.abs(state.fighters[0][field] - expected) < 1e-9);
    assert.ok(Number.isFinite(state.fighters[0].x) && Number.isFinite(state.fighters[0].y));
  }
});

test('body separation and punch knockback cannot push a boxer through the ropes', () => {
  const state = match();
  state.fighters[0].x = RING.left + FIGHTER_RADIUS;
  state.fighters[1].x = state.fighters[0].x + 20;
  stepMatch(state, [{ x: -1 }, { x: -1 }], 1 / 120);
  assert.equal(state.fighters[0].x, RING.left + FIGHTER_RADIUS);
  assert.ok(state.fighters[1].x - state.fighters[0].x >= 55 - 1e-8);
  const impact = match();
  impact.fighters[1].x = RING.right - FIGHTER_RADIUS - 1;
  impact.fighters[0].x = impact.fighters[1].x - 70;
  punch(impact, 'cross');
  assert.ok(impact.fighters[1].hp < 100);
  assert.equal(impact.fighters[1].x, RING.right - FIGHTER_RADIUS);
});

test('a knockdown freezes the round clock and hold-to-rise can resume the bout', () => {
  const state = match(); downPlayer(state, 0);
  assert.equal(state.phase, 'knockdown');
  const clock = state.clock;
  tick(state, 1);
  assert.equal(state.clock, clock);
  assert.equal(state.fighters[0].hp, 0);
  assert.equal(state.fighters[0].knockdowns, 1);
  for (let i = 0; i < 600 && state.phase === 'knockdown'; i++) {
    assert.equal(recover(state, 0), true);
    stepMatch(state, [], 1 / 120);
  }
  assert.equal(state.phase, 'fight');
  assert.equal(state.fighters[0].down, false);
  assert.ok(state.fighters[0].hp > 30 && state.fighters[0].hp < 100);
  assert.equal(state.knockdown, null);
});

test('recovery does not reward tapping repeatedly within a frame', () => {
  const a = match(), b = match(); downPlayer(a); downPlayer(b);
  for (let frame = 0; frame < 120; frame++) {
    recover(a, 0);
    for (let spam = 0; spam < 20; spam++) recover(b, 0);
    stepMatch(a, [], 1 / 60); stepMatch(b, [], 1 / 60);
  }
  assert.equal(a.knockdown.progress, b.knockdown.progress);
});

test('ten count without recovery gives a KO and rejects all later gameplay', () => {
  const state = match(); downPlayer(state, 0); tick(state, 11);
  assert.equal(state.phase, 'finished');
  assert.equal(state.result.method, 'KO');
  assert.equal(state.result.winner, 1);
  const summary = serializeSummary(state);
  tick(state, 1, [{ jab: true, x: 1 }, { cross: true, x: -1 }]);
  assert.deepEqual(serializeSummary(state), summary);
  assert.equal(recover(state, 0), false);
  assert.equal(startRound(state), false);
});

test('third knockdown within one round ends immediately by TKO', () => {
  const state = match();
  state.fighters[1].roundKnockdowns = 2;
  state.fighters[1].knockdowns = 2;
  downPlayer(state, 1);
  assert.equal(state.phase, 'finished');
  assert.equal(state.result.method, 'TKO');
  assert.equal(state.result.winner, 0);
});

test('AI and player use the same recovery duration after repeated knockdowns', () => {
  const player = match(), ai = match({ mode: 'quick' });
  for (const state of [player, ai]) {
    state.fighters[1].knockdowns = 4;
    state.fighters[1].fatigue = 40;
    downPlayer(state, 1);
  }
  assert.equal(player.knockdown.recoverySeconds, ai.knockdown.recoverySeconds);
  // Both can stand if they beat the count, even after more than three total KDs.
  for (let i = 0; i < 1100; i++) {
    if (player.phase === 'knockdown') recover(player, 1);
    stepMatch(player, [], 1 / 120);
    stepMatch(ai, [], 1 / 120);
    if (player.phase !== 'knockdown' && ai.phase !== 'knockdown') break;
  }
  assert.equal(player.phase, 'fight');
  assert.equal(ai.phase, 'fight');
});

test('round scoring gives clean work the round and deducts for each knockdown', () => {
  const state = match(); close(state); punch(state, 'jab');
  const card = scoreRound(state.fighters);
  assert.deepEqual(card.scores, [10, 9]);
  state.fighters[1].roundKnockdowns = 1;
  assert.deepEqual(scoreRound(state.fighters).scores, [10, 8]);
  state.fighters[0].roundKnockdowns = 1;
  assert.deepEqual(scoreRound(state.fighters).scores, [9, 8]);
});

test('end-of-round break requires explicit continuation and provides between-round recovery', () => {
  const state = match({ rounds: 2 }); close(state); punch(state, 'cross');
  state.fighters[1].roundKnockdowns = 1;
  state.fighters[1].stamina = 30;
  state.clock = .04;
  tick(state, .1);
  assert.equal(state.phase, 'break');
  assert.equal(state.roundScores.length, 1);
  assert.deepEqual(state.roundScores[0].scores, [10, 8]);
  const hp = state.fighters[1].hp;
  tick(state, 2, [{ hook: true }, {}]);
  assert.equal(state.fighters[1].hp, hp);
  assert.equal(startRound(state), true);
  assert.equal(state.round, 2);
  assert.equal(state.phase, 'fight');
  assert.equal(state.fighters[1].roundKnockdowns, 0);
  assert.ok(state.fighters[1].hp > hp);
  assert.ok(state.fighters[1].stamina >= 76);
  assert.equal(state.fighters[0].roundStats.thrown, 0);
  assert.equal(state.fighters[0].stats.thrown, 1);
});

test('full cards determine decisions and genuine ties produce a draw', () => {
  const winner = match({ rounds: 1 }); close(winner); punch(winner, 'jab');
  winner.clock = .025; tick(winner, .1);
  assert.equal(winner.result.method, 'Decision');
  assert.equal(winner.result.winner, 0);
  assert.deepEqual(winner.result.scores, [10, 9]);
  const tied = match({ rounds: 1 }); tied.clock = .025; tick(tied, .1);
  assert.equal(tied.result.method, 'Draw');
  assert.equal(tied.result.winner, null);
  assert.deepEqual(tied.result.scores, [10, 10]);
});

test('training is passive, unlimited, and resets a downed boxer for continued practice', () => {
  const state = match({ mode: 'training', roundSeconds: 10 });
  tick(state, 12);
  assert.equal(state.phase, 'fight');
  assert.equal(state.clock, 10);
  assert.equal(state.fighters[1].stats.thrown, 0);
  downPlayer(state, 1);
  tick(state, 3);
  assert.equal(state.phase, 'fight');
  assert.equal(state.fighters[1].hp, 100);
  assert.equal(state.result, null);
});

test('fixed-step simulation gives identical results across 30, 60, and 144 Hz render rates', () => {
  const states = [30, 60, 144].map(rate => {
    const state = match({ mode: 'quick', opponent: 2, seed: 719 });
    tick(state, 8, [{ x: -.13, y: .12 }, {}], rate);
    return state;
  });
  for (const other of states.slice(1)) {
    assert.deepEqual(serializeSummary(other), serializeSummary(states[0]));
    for (let i = 0; i < 2; i++) for (const field of ['x', 'y', 'hp', 'stamina', 'guard', 'angle']) {
      assert.ok(Math.abs(other.fighters[i][field] - states[0].fighters[i][field]) < 1e-8, field);
    }
    assert.ok(Math.abs(other.clock - states[0].clock) < 1e-8);
  }
});

test('sub-frame input survives until the next simulation tick', () => {
  const state = match(); close(state);
  stepMatch(state, [{ jab: true }, {}], 1 / 1000);
  assert.equal(state.fighters[0].stats.thrown, 0);
  stepMatch(state, [], 1 / 1000);
  stepMatch(state, [], 1 / 120);
  assert.equal(state.fighters[0].stats.thrown, 1);
});

test('seeded AI completes finite bouts without invalid state, empty random damage, or stalled progression', () => {
  const summaries = [];
  for (let opponent = 0; opponent < 4; opponent++) {
    const state = match({ mode: 'quick', opponent, rounds: 3, roundSeconds: 30, seed: 713 });
    let peakThrows = 0;
    for (let frame = 0; frame < 60 * 140 && state.phase !== 'finished'; frame++) {
      if (state.phase === 'break') startRound(state);
      if (state.phase === 'knockdown') recover(state, 0);
      const [player, rival] = state.fighters;
      const distance = Math.hypot(rival.x - player.x, rival.y - player.y);
      const dx = (rival.x - player.x) / Math.max(1, distance), dy = (rival.y - player.y) / Math.max(1, distance);
      const attack = frame % 35 === 0;
      const input = { x: distance > 72 ? dx * .48 : 0, y: distance > 72 ? dy * .48 : 0, jab: attack && frame % 70 === 0, body: attack && frame % 70 !== 0, block: frame % 120 < 38 };
      stepMatch(state, [input, {}], 1 / 60);
      peakThrows = Math.max(peakThrows, rival.stats.thrown);
      for (const fighter of state.fighters) {
        for (const field of ['x', 'y', 'angle', 'hp', 'stamina', 'guard', 'stun', 'slip', 'fatigue']) assert.ok(Number.isFinite(fighter[field]), `${opponent} ${field}`);
        assert.ok(fighter.hp >= 0 && fighter.hp <= 100);
        assert.ok(fighter.stamina >= 0 && fighter.stamina <= 100);
        assert.ok(fighter.guard >= 0 && fighter.guard <= 100);
      }
      drainEvents(state);
    }
    assert.equal(state.phase, 'finished', `opponent ${opponent} stalled`);
    assert.ok(peakThrows > 5, `opponent ${opponent} was passive`);
    assert.ok(state.fighters[1].stats.landed > 0, `opponent ${opponent} never connected`);
    summaries.push(serializeSummary(state));
  }
  assert.ok(new Set(summaries.map(s => s.fighters[1].stats.thrown)).size > 1);
});

test('event drain is destructive and summary is detached from mutable game state', () => {
  const state = match(); close(state); punch(state, 'jab');
  assert.ok(drainEvents(state).length > 0);
  assert.deepEqual(drainEvents(state), []);
  const summary = serializeSummary(state);
  summary.fighters[0].stats.landed = 999;
  assert.equal(state.fighters[0].stats.landed, 1);
});
