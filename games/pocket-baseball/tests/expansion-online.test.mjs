import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomHub, phaseKey, commandPitchId } from '../multiplayer.mjs';
import { createServer } from '../server.mjs';
import { OnlineSession } from '../public/online.mjs';
import { BaseballGame, PITCHES, STEP, getRoster, pitchPosition } from '../public/engine.mjs';

const fixtures = [
  { park: 'yankee', team: 'rivets', opponentTeam: 'queens' },
  { park: 'shea', team: 'queens', opponentTeam: 'rivets' },
  { park: 'pnc', team: 'seals', opponentTeam: 'outlaws' },
  { park: 'oracle', team: 'outlaws', opponentTeam: 'queens' },
  { park: 'cascade', team: 'evergreens', opponentTeam: 'firebirds' },
  { park: 'tidewater', team: 'tides', opponentTeam: 'motors' },
  { park: 'mesa', team: 'voyageurs', opponentTeam: 'firebirds' },
];

function pair({ park = 'shea', team = 'queens', opponentTeam = 'rivets', pitcher = 'knuckle' } = {}) {
  let now = 100000;
  const hub = new RoomHub({ now: () => now });
  const host = hub.create({ park, team, difficulty: 'club' });
  const guest = hub.join(host.code, { team: opponentTeam, pitcher });
  const seats = [host, guest], room = hub.room(host.code);
  const streams = seats.map(seat => packet => {
    if (packet.type === 'ping') hub.pong(seat.code, seat.token, packet.challenge);
  });
  const disconnect = seats.map((seat, side) => hub.connect(seat.code, seat.token, streams[side]));
  const input = (side, command) => hub.input(host.code, seats[side].token, {
    generation: room.generation, seq: room.players[side].lastSeq + 1,
    phaseKey: phaseKey(room.game.state), command: { pitchId: commandPitchId(room.game.state), ...command },
  });
  assert.equal(input(0, { type: 'ready' }).ok, true);
  assert.equal(input(1, { type: 'ready' }).ok, true);
  return { hub, room, seats, streams, disconnect, input,
    tick(count = 1) { for (let i = 0; i < count; i++) { now += STEP * 1000; hub.tick(STEP); } },
  };
}

function view(p, side) {
  const session = new OnlineSession({ storageEnabled: false });
  session.side = side; session.generation = p.room.generation; session.code = p.room.code;
  session._closed = false; session.connected = true;
  session._packet(JSON.parse(JSON.stringify(p.hub.packet(p.room, p.room.players[side]))));
  return session;
}

test('the HTTP create, join and reconnect paths retain expanded clubs and selected parks', async t => {
  const server = createServer({ automaticTicks: false });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise(resolve => server.shutdown(resolve)));
  const post = async (path, body, token) => {
    const response = await fetch(`${base}${path}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://dfe-pocket-baseball.onrender.com', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body) });
    assert.equal(response.ok, true, `${path} returned ${response.status}`);
    return response.json();
  };
  for (const fixture of fixtures) {
    const host = await post('/api/rooms', { park: fixture.park, team: fixture.team, pitcher: 'power' });
    const guest = await post(`/api/rooms/${host.code}/join`, { team: fixture.opponentTeam, pitcher: 'movement' });
    const rejoined = await post(`/api/rooms/${host.code}/rejoin`, {}, host.token);
    for (const result of [guest, rejoined]) {
      assert.equal(result.packet.room.options.park, fixture.park);
      assert.equal(result.packet.snapshot.state.options.park, fixture.park);
      assert.equal(result.packet.room.options.team, fixture.team);
      assert.equal(result.packet.room.options.opponentTeam, fixture.opponentTeam);
      assert.equal(result.packet.snapshot.state.pitching[0].activeId, `${fixture.team}-power`);
      assert.equal(result.packet.snapshot.state.pitching[1].activeId, `${fixture.opponentTeam}-movement`);
      assert.equal(getRoster(0, result.packet.snapshot.state).id, fixture.team);
      assert.equal(getRoster(1, result.packet.snapshot.state).id, fixture.opponentTeam);
    }
  }
});

test('authoritative rooms accept new repertoire pitches for the defending seat and restore their exact flight', t => {
  const additions = [
    ['circleChange', 'movement'], ['knuckleCurve', 'power'], ['gyroSlider', 'heat104'], ['forkball', 'movement'],
    ['twelveSix','southpaw'],['vulcanChange','sidearm'],['palmball','knuckle'],['splinker','heat104'],
  ];
  for (const [index, [pitchType, pitcher]] of additions.entries()) {
    const p = pair({ ...fixtures[index % fixtures.length], pitcher });
    t.after(() => p.hub.close());
    assert.equal(p.input(0, { type: 'pitch', pitchType, quality: 1, aim: { x: 0, y: .4 } }).code, 'wrong_side');
    const before = p.room.game.state.nextPitchId;
    const unavailable=Object.keys(PITCHES).find(type=>!p.room.game.availablePitches.includes(type));
    assert.equal(p.input(1, { type: 'pitch', pitchType: unavailable, quality: 1, aim: { x: 0, y: .4 } }).ok, false);
    assert.equal(p.room.game.state.nextPitchId, before);
    assert.equal(p.input(1, { type: 'pitch', pitchType, quality: 1, aim: { x: 0, y: .4 } }).ok, true);
    p.tick(126);
    const snapshot = JSON.parse(JSON.stringify(p.hub.packet(p.room, p.room.players[0]).snapshot));
    const restored = new BaseballGame().restore(snapshot);
    assert.equal(restored.state.pitch.type, pitchType);
    assert.equal(restored.state.pitch.aiRead, null);
    assert.equal(restored.state.pitch.aiSwing, null);
    for (let i = 0; i < 120; i++) { p.tick(); restored.update(STEP); }
    assert.deepEqual(restored.snapshot(), p.room.game.snapshot(), pitchType);
  }
});

test('online knuckleball prediction and reconnect retain the whole seeded wake without granting scoring authority', t => {
  const p = pair({ park: 'oracle', team: 'seals', opponentTeam: 'outlaws' });
  t.after(() => p.hub.close());
  assert.equal(p.input(1, { type: 'pitch', pitchType: 'knuckleball', quality: 1, aim: { x: 0, y: .5 },
    flutter: { model: 'seam-wake', spinRps: 500, knots: [] }, target: { x: 0, y: 1, z: 0 } }).ok, true);
  p.tick(115);
  const authority = p.room.game.snapshot();
  assert.equal(authority.state.phase, 'pitch');
  const wake = authority.state.pitch.flutter;
  assert.equal(wake.model, 'seam-wake');
  assert.equal(wake.knots.length, 6);
  assert(wake.spinRps < 7, 'a client-supplied wake must not replace the server-generated flight');
  const clients = [view(p, 0), view(p, 1)];
  for (const client of clients) {
    assert.equal(client.game.options.localSide, client.side);
    assert.deepEqual(client.game.state.pitch.flutter, wake);
    assert.equal(client.game.state.pitch.aiRead, null);
    assert.equal(client.game.state.pitch.aiSwing, null);
    client.game.drainEvents();
    client._predict(.1);
    const expected = pitchPosition(authority.state.pitch, client.game.state.time);
    for (const axis of ['x', 'y', 'z']) assert(Math.abs(client.game.state.ball[axis] - expected[axis]) < 1e-10);
    assert.equal(client.game.state.rng, authority.state.rng);
    for (const key of ['score', 'hits', 'errors', 'outs', 'balls', 'strikes', 'bases', 'result', 'hitterReads'])
      assert.deepEqual(client.game.state[key], authority.state[key], key);
    assert.equal(client.game.drainEvents().length, 0);
  }
  assert.deepEqual(clients[0].game.state.ball, clients[1].game.state.ball);
  p.disconnect[0]();
  const pausedAt = p.room.game.state.time; p.tick(12);
  assert.equal(p.room.game.state.time, pausedAt);
  const rejoin = p.hub.rejoin(p.room.code, p.seats[0].token);
  assert.deepEqual(rejoin.packet.snapshot.state.pitch.flutter, wake);
  p.hub.connect(p.room.code, p.seats[0].token, p.streams[0]);
  const restored = new BaseballGame().restore(JSON.parse(JSON.stringify(rejoin.packet.snapshot)));
  for (let i = 0; i < 180; i++) { p.tick(); restored.update(STEP); }
  assert.deepEqual(restored.snapshot(), p.room.game.snapshot());
});
