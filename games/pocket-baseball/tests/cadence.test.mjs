import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, STEP } from '../public/engine.mjs';
import { cadenceStatus, createPitchCadence } from '../public/cadence.mjs';
import { RoomHub, phaseKey, commandPitchId } from '../multiplayer.mjs';
import { OnlineSession } from '../public/online.mjs';

const game = (options = {}) => new BaseballGame({ innings: 6, seed: 25, humanSides: [0, 1], ...options });
const pitch = g => g.command({ type: 'pitch', side: 1 - g.state.battingSide, pitchId: g.state.nextPitchId, pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 } });
function until(g, predicate, seconds = 20) {
  for (let n = 0; n < seconds / STEP; n++) { if (predicate(g.state)) return; g.update(STEP); }
  assert.fail(`Timed out in ${g.state.phase} at ${g.state.time}`);
}
function elapsed(g, duration) { const end = g.state.time + duration; until(g, s => s.time + 1e-9 >= end, duration + 1); }

test('three-inning games and practice keep their original immediate controls and 1.6-second CPU start', () => {
  for (const options of [{ innings: 3 }, { innings: 6, mode: 'practice' }, { innings: 9, mode: 'practice' }]) {
    const g = new BaseballGame({ seed: 25, ...options });
    assert.equal(g.longCadence, false); assert.equal(g.state.cadence, null);
    assert.equal(g.canPitch, true); assert.equal(g.canCallTime, false);
    assert.equal(g.command({ type: 'callTime' }), false);
    for (let n = 0; n < 191; n++) g.update(STEP);
    assert.equal(g.state.phase, 'ready');
    g.update(STEP); assert.equal(g.state.phase, 'windup');
    until(g, s => s.phase === 'result');
    assert.equal(g.autoContinueAt, null);
    elapsed(g, 3); assert.equal(g.state.phase, 'result');
  }
  const human = game({ innings: 3 });
  assert.equal(pitch(human), true);
});

test('six and nine innings visibly progress from walkup through set before a pitch is accepted', () => {
  for (const innings of [6, 9]) {
    const g = game({ innings }), c = g.state.cadence;
    assert.equal(c.kind, 'walkup'); assert.ok(c.readyAt >= 3 && c.readyAt <= 5);
    assert.equal(cadenceStatus(g.state).stage, 'reset');
    assert.equal(pitch(g), false); assert.equal(g.state.nextPitchId, 1);
    until(g, s => s.time >= c.routineAt);
    assert.equal(cadenceStatus(g.state).stage, 'routine'); assert.equal(g.canPitch, false);
    until(g, s => s.time >= c.setAt);
    assert.equal(cadenceStatus(g.state).stage, 'set'); assert.equal(pitch(g), false);
    until(g, () => g.canPitch);
    assert.equal(cadenceStatus(g.state).stage, 'ready');
    assert.equal(pitch(g), true); assert.equal(g.state.cadence, null);
  }
});

test('cadence variation is deterministic, occasional, and independent of the outcome RNG', () => {
  const g = game(), original = g.snapshot(), samples = [];
  for (let id = 1; id <= 90; id++) {
    const state = { ...g.state, nextPitchId: id };
    const first = createPitchCadence(state, g.currentBatter), second = createPitchCadence(state, g.currentBatter);
    assert.deepEqual(first, second); samples.push(first);
  }
  assert.deepEqual(g.snapshot(), original);
  assert.ok(samples.filter(c => c.kind === 'stepOut').length >= 4);
  assert.ok(samples.filter(c => c.kind === 'stepOut').length < 30);
  assert.ok(new Set(samples.map(c => c.readyAt)).size > 4);
  const states = [30, 60, 120].map(rate => {
    const value = new BaseballGame({ seed: 8291, innings: 6 });
    for (let n = 0; n < 8 * rate; n++) value.update(1 / rate);
    assert.ok(value.snapshot().accumulator < 1e-10);
    return value.state;
  });
  assert.deepEqual(states[0], states[1]); assert.deepEqual(states[1], states[2]);
});

test('one Time per plate appearance preserves count, outcomes and pitch identity through ordinary pitches', () => {
  const g = game(), before = g.snapshot(), oldKey = phaseKey(g.state);
  assert.equal(g.command({ type: 'callTime', side: 1 }), false);
  assert.equal(g.command({ type: 'callTime', side: 0, pitchId: 99 }), false);
  assert.equal(g.command({ type: 'callTime', side: 0, pitchId: 1 }), true);
  assert.notEqual(phaseKey(g.state), oldKey);
  assert.equal(g.state.cadence.kind, 'timeout'); assert.ok(g.state.cadence.readyAt - g.state.time < 4.1);
  for (const key of ['score', 'outs', 'balls', 'strikes', 'bases', 'rng', 'nextPitchId', 'batterIndex']) assert.deepEqual(g.state[key], before.state[key], key);
  assert.equal(g.canCallTime, false); assert.equal(pitch(g), false);
  const used = g.snapshot(); assert.equal(g.command({ type: 'callTime', side: 0 }), false); assert.deepEqual(g.snapshot(), used);
  assert.equal(g.drainEvents().filter(e => e.type === 'batter-time').length, 1);
  for (let count = 1; count <= 3; count++) {
    until(g, () => g.canPitch); assert.equal(pitch(g), true);
    until(g, s => s.phase === 'result');
    assert.equal(g.state.strikes, count);
    if (count < 3) {
      assert.ok(g.autoContinueAt > g.state.time);
      until(g, s => s.phase === 'ready');
      assert.equal(g.state.batterTimeUsed, true);
      assert.equal(g.command({ type: 'callTime', side: 0 }), false);
    }
  }
  assert.equal(g.autoContinueAt, null); elapsed(g, 2); assert.equal(g.state.phase, 'result');
  assert.equal(g.command({ type: 'next' }), true);
  assert.equal(g.state.cadence.kind, 'walkup'); assert.equal(g.state.batterTimeUsed, false);
  assert.equal(g.canCallTime, true);
});

test('Time is a dead ball and cannot interrupt delivery, airborne pitches or running plays', () => {
  const g = game();
  g.state.bases[0] = g._runner(g.currentBatter); g._syncPreRunners();
  const runnerId = g.state.runners[0].id;
  assert.equal(g.command({ type: 'lead', side: 0, runnerId, amount: 2 }), true);
  elapsed(g, .5);
  assert.equal(g.command({ type: 'callTime', side: 0 }), true);
  const runner = structuredClone(g.state.runners[0]);
  for (const command of [{ type: 'lead', side: 0, runnerId, amount: 1 }, { type: 'steal', side: 0, runnerId }, { type: 'pickoff', side: 1, base: 1 }]) assert.equal(g.command(command), false);
  elapsed(g, 1); assert.deepEqual(g.state.runners[0], runner);
  until(g, () => g.canPitch); assert.equal(pitch(g), true);
  for (const phase of ['windup', 'pitch']) {
    until(g, s => s.phase === phase);
    const before = g.snapshot(); assert.equal(g.command({ type: 'callTime', side: 0 }), false); assert.deepEqual(g.snapshot(), before);
  }
  const running = game(); running.state.runners = [{ id: 20, stealing: true }];
  assert.equal(running.canCallTime, false); assert.equal(running.command({ type: 'callTime', side: 0 }), false);
});

test('fouls keep the Time allowance used; a new half resets an interrupted plate appearance', () => {
  const g = game(); g.command({ type: 'callTime', side: 0 });
  g.state.strikes = 2;
  g._foul();
  assert.ok(g.autoContinueAt > g.state.time); until(g, s => s.phase === 'ready');
  assert.equal(g.state.strikes, 2); assert.equal(g.state.batterTimeUsed, true);
  g._phase('half');
  assert.equal(g.command({ type: 'next' }), true);
  assert.equal(g.state.half, 'bottom'); assert.equal(g.state.batterTimeUsed, false);
  assert.equal(g.state.cadence.kind, 'walkup');
});

test('snapshot restoration keeps a pending routine and Time budget exact and accepts older snapshots safely', () => {
  const g = game(); g.command({ type: 'callTime', side: 0 }); elapsed(g, 1.2);
  const restored = new BaseballGame().restore(g.snapshot());
  assert.deepEqual(restored.snapshot(), g.snapshot());
  for (let n = 0; n < 600; n++) { g.update(STEP); restored.update(STEP); }
  assert.deepEqual(restored.snapshot(), g.snapshot());
  const old = game().snapshot(); delete old.state.cadence; delete old.state.batterTimeUsed;
  const compatible = new BaseballGame().restore(old);
  assert.equal(compatible.canPitch, false); assert.equal(compatible.state.batterTimeUsed, false);
  until(compatible, () => compatible.canPitch);
});

function pair() {
  let milliseconds = 100000;
  const hub = new RoomHub({ now: () => milliseconds });
  const a = hub.create({ innings: 6 }), b = hub.join(a.code), seats = [a, b], room = hub.room(a.code);
  const streams = seats.map(seat => packet => { if (packet.type === 'ping') hub.pong(seat.code, seat.token, packet.challenge); });
  const disconnect = seats.map((seat, side) => hub.connect(seat.code, seat.token, streams[side]));
  const envelope = (side, command, extras = {}) => ({ generation: room.generation, seq: room.players[side].lastSeq + 1, phaseKey: phaseKey(room.game.state), command: { pitchId: commandPitchId(room.game.state), ...command }, ...extras });
  const input = (side, command, extras) => hub.input(a.code, seats[side].token, envelope(side, command, extras));
  const tick = () => { milliseconds += STEP * 1000; hub.tick(STEP); };
  const advance = (predicate, limit = 20) => { for (let i = 0; i < limit / STEP; i++) { if (predicate(room.game.state)) return; tick(); } assert.fail('Room did not advance'); };
  input(0, { type: 'ready' }); input(1, { type: 'ready' });
  return { hub, room, seats, streams, disconnect, input, envelope, tick, advance };
}

test('online Time has batting ownership, idempotence, stale-meter protection, pause and reconnect', t => {
  const p = pair(); t.after(() => p.hub.close());
  const oldKey = phaseKey(p.room.game.state);
  assert.equal(p.input(1, { type: 'callTime', side: 0 }).code, 'wrong_side');
  assert.equal(p.input(0, { type: 'callTime', pitchId: 99 }).code, 'stale_pitch');
  const request = p.envelope(0, { type: 'callTime', readyAt: -1, batterTimeUsed: false });
  assert.equal(p.hub.input(p.room.code, p.seats[0].token, request).ok, true);
  const used = p.room.game.snapshot();
  assert.equal(p.hub.input(p.room.code, p.seats[0].token, request).duplicate, true);
  assert.deepEqual(p.room.game.snapshot(), used);
  assert.equal(p.input(0, { type: 'callTime' }).ok, false);
  assert.equal(p.input(1, { type: 'pitch', pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 } }, { phaseKey: oldKey }).code, 'stale_phase');
  p.input(0, { type: 'pause' }); const pausedAt = p.room.game.state.time;
  for (let n = 0; n < 150; n++) p.tick();
  assert.equal(p.room.game.state.time, pausedAt);
  p.input(0, { type: 'resume' }); p.advance(s => s.time >= 1);
  p.disconnect[0](); const stopped = p.room.game.snapshot();
  for (let n = 0; n < 40; n++) p.tick();
  assert.deepEqual(p.room.game.snapshot(), stopped);
  assert.deepEqual(p.hub.rejoin(p.room.code, p.seats[0].token).packet.snapshot, stopped);
  p.hub.connect(p.room.code, p.seats[0].token, p.streams[0]);
  p.advance(() => p.room.game.canPitch);
  assert.equal(p.input(1, { type: 'pitch', pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 } }, { phaseKey: oldKey }).code, 'stale_phase');
  assert.equal(p.input(1, { type: 'pitch', pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 } }).ok, true);
  assert.equal(p.input(0, { type: 'callTime' }).ok, false);
});

test('ordinary online count results continue on the server and clear an unmatched NEXT signal', t => {
  const p = pair(); t.after(() => p.hub.close());
  p.advance(() => p.room.game.canPitch);
  assert.equal(p.input(1, { type: 'pitch', pitchType: 'fastball', quality: 1, aim: { x: 0, y: 0 } }).ok, true);
  p.advance(s => s.phase === 'result');
  assert.ok(p.room.game.autoContinueAt > p.room.game.state.time);
  assert.equal(p.input(0, { type: 'next' }).ok, true);
  assert.deepEqual(p.hub.metadata(p.room).readySides, [0]);
  p.advance(s => s.phase === 'ready');
  assert.deepEqual(p.hub.metadata(p.room).readySides, []);
  assert.equal(p.room.game.state.strikes, 1); assert.equal(p.room.game.state.nextPitchId, 2);
});

test('online pose prediction cannot make the pitcher ready or spend/reset Time before authority', t => {
  const p = pair(); t.after(() => p.hub.close()); p.input(0, { type: 'callTime' });
  p.advance(s => s.time >= s.cadence.readyAt - .08);
  const view = new OnlineSession({ storageEnabled: false });
  view.side = 0; view.code = p.room.code; view.generation = p.room.generation; view._closed = false; view.connected = true;
  view._packet(p.hub.packet(p.room, p.room.players[0]));
  const authority = structuredClone(view.game.state.cadence);
  view._predict(.2);
  assert.deepEqual(view.game.state.cadence, authority); assert.equal(view.game.canPitch, false);
  assert.equal(view.game.state.batterTimeUsed, true); assert.equal(view.game.canCallTime, false);
  p.advance(() => p.room.game.canPitch); view._packet(p.hub.packet(p.room, p.room.players[0]));
  assert.equal(view.game.canPitch, true);
});

test('complete six- and nine-inning games flow through automatic counts, new hitters and half innings', () => {
  for (const options of [
    { innings: 6, park: 'fenway', team: 'harbor', opponentTeam: 'foundry', seed: 23 },
    { innings: 9, park: 'cascade', team: 'evergreens', opponentTeam: 'tides', seed: 412 },
  ]) {
    const g = game({ ...options, humanSides: [], difficulty: 'club' });
    let counts = 0, lastCount = null, longestPlay = 0, liveStart = null;
    for (let n = 0; n < 3600 * 4 && g.state.phase !== 'final'; n++) {
      const s = g.state;
      if (s.phase === 'result' && g.autoContinueAt !== null && s.result !== lastCount) { counts++; lastCount = s.result; }
      if (['result', 'half'].includes(s.phase) && g.autoContinueAt === null && !s.confrontation) g.command({ type: 'next' });
      g.update(.25); g.drainEvents();
      if (s.phase === 'live') { liveStart ??= s.time; longestPlay = Math.max(longestPlay, s.time - liveStart); }
      else liveStart = null;
      assert.ok(longestPlay < 45, 'A live play stalled');
    }
    assert.equal(g.state.phase, 'final', `${options.innings}-inning game did not finish`);
    assert.ok(g.state.inning >= options.innings);
    assert.ok(counts > options.innings * 3, 'Count results did not continue naturally');
    assert.notEqual(g.state.score[0], g.state.score[1]);
    for (let side = 0; side < 2; side++) assert.equal(g.state.score[side], g.state.lineScore[side].reduce((total, runs) => total + runs, 0));
  }
});
