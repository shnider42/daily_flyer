import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopClient, COOP_SESSION_KEY, readCoopSession, socketURL } from '../public/coop-client.mjs';
import { coopServerURL, COOP_SERVICE_URL } from '../public/network-config.mjs';
import { PROTOCOL, EMPTY_INPUT } from '../public/coop-protocol.mjs';
import { SnapshotDeltaEncoder } from '../public/snapshot-delta.mjs';

class MemoryStorage {
  data = new Map();
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, String(value)); }
  removeItem(key) { this.data.delete(key); }
}
class FakeSocket {
  static instances = [];
  constructor(url) { this.url = url; this.readyState = 0; this.bufferedAmount = 0; this.listeners = new Map(); this.sent = []; FakeSocket.instances.push(this); }
  addEventListener(type, listener) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(listener); }
  emit(type, event = {}) { for (const listener of this.listeners.get(type) || []) listener(event); }
  open() { this.readyState = 1; this.emit('open'); }
  send(data) { if (this.readyState !== 1) throw new Error('Socket closed'); this.sent.push(JSON.parse(data)); }
  receive(packet) { this.emit('message', { data: JSON.stringify(packet) }); }
  close(code = 1000, reason = '') { if (this.readyState === 3) return; this.readyState = 3; this.emit('close', { code, reason }); }
}
class ManualTimers {
  time = 0; next = 1; tasks = new Map();
  setTimeout = (fn, delay) => this.add(fn, delay, 0);
  clearTimeout = id => this.tasks.delete(id);
  setInterval = (fn, delay) => this.add(fn, delay, delay);
  clearInterval = id => this.tasks.delete(id);
  add(fn, delay, repeat) { const id = this.next++; this.tasks.set(id, { at: this.time + delay, fn, repeat }); return id; }
  advance(milliseconds) {
    const target = this.time + milliseconds;
    for (let guard = 0; guard < 10000; guard++) {
      const next = [...this.tasks].sort((a, b) => a[1].at - b[1].at).find(([, task]) => task.at <= target);
      if (!next) break;
      const [id, task] = next; this.time = task.at;
      if (task.repeat) task.at += task.repeat; else this.tasks.delete(id);
      task.fn();
    }
    this.time = target;
  }
}
const session = { code: 'ABCDEF', playerId: 'peer-1', token: 't'.repeat(43) };
const inputs = socket => socket.sent.filter(packet => packet.type === 'input');
function fixture({ epoch = 1, tick = 0, status = 'playing', actorId = 'leader', events = [] } = {}) {
  const actorIds = ['leader', 'squad-0', 'squad-1'];
  const assigned = [actorId, ...actorIds.filter(id => id !== actorId)];
  return { type: 'snapshot', tick, serverTime: 100000 + tick * 1000 / 30, selfId: session.playerId, actorId, ack: 0,
    init: { battleId: 'campaign-rearguard', difficulty: 'standard', epoch, spec: { mission: { id: 'opening', seed: 'fixed' }, context: { difficulty: 'standard' } } },
    room: { code: session.code, hostId: session.playerId, leaderId: actorId === 'leader' ? session.playerId : 'peer-2', status,
      battleId: 'campaign-rearguard', difficulty: 'standard', epoch, capacity: 3,
      players: assigned.map((id, slot) => ({ id: `peer-${slot + 1}`, name: ['Karl', 'Emil', 'Otto'][slot], actorId: id, slot,
        role: id === 'leader' ? 'leader' : 'member', connected: true, ready: true })),
      soldiers: actorIds.map((id, slot) => ({ id, slot, name: id, alive: true, downed: false })) },
    state: { protocol: 1, full: true, revision: 0, time: tick / 30, active: status === 'playing', finished: ['won', 'lost'].includes(status),
      result: status === 'won' ? { success: true } : null, roster: actorIds.map((id, slot) => ({ id, x: 100 + slot * 40, y: 200, health: 100, ammo: 5 })),
      world: { width: 2400, height: 1600, obstacles: [{ x: 400, y: 400, w: 80, h: 80 }] }, effects: {} }, events };
}
function harness(options = {}) {
  const storage = new MemoryStorage(), timers = new ManualTimers(), connections = [], rooms = [], snapshots = [], events = [], results = [], errors = [];
  const client = new CoopClient({ url: 'https://battle.example', WebSocketImpl: FakeSocket, storage, timers,
    now: () => timers.time, wallNow: () => 100000 + timers.time, autoReconnect: false, autoTimers: false,
    onConnection: value => connections.push(value), onRoom: value => rooms.push(value), onSnapshot: value => snapshots.push(value),
    onEvents: value => events.push(...value), onResult: value => results.push(value), onError: value => errors.push(value), ...options });
  return { client, storage, timers, connections, rooms, snapshots, events, results, errors };
}
function sendSnapshot(socket, encoder, packet, options) {
  const prepared = encoder.prepare(packet, options); socket.receive(prepared.packet); encoder.commit(prepared); return prepared.packet;
}
async function connected(options = {}, initial = fixture()) {
  const value = harness(options), { client } = value;
  const connecting = client.createRoom({ name: 'Karl', battleId: initial.room.battleId });
  const socket = FakeSocket.instances.at(-1); socket.open(); socket.receive({ type: 'joined', session, room: initial.room });
  const encoder = new SnapshotDeltaEncoder(); sendSnapshot(socket, encoder, initial); await connecting;
  return { ...value, socket, encoder };
}

test('production endpoint is separate and local previews share the local WebSocket service', () => {
  assert.equal(coopServerURL(), COOP_SERVICE_URL);
  assert.equal(coopServerURL({ hostname: 'localhost', host: 'localhost:4123', protocol: 'http:' }), 'ws://localhost:4123/ws');
  assert.equal(coopServerURL({ hostname: '[::1]', host: '[::1]:4123', protocol: 'https:' }), 'wss://[::1]:4123/ws');
  assert.equal(coopServerURL({ hostname: 'dfe-reckoning.onrender.com', host: 'dfe-reckoning.onrender.com', protocol: 'https:' }), COOP_SERVICE_URL);
  assert.equal(socketURL('https://battle.example/?token=secret#room'), 'wss://battle.example/ws');
  assert.throws(() => socketURL('https://name:password@battle.example'), /invalid/);
  assert.throws(() => socketURL('javascript:alert(1)'), /invalid/);
});

test('credentials validate per room, are tab scoped, and do not connect before an explicit action', async () => {
  const storage = new MemoryStorage(), other = { ...session, code: 'GHJKLM', playerId: 'peer-other' };
  storage.setItem(COOP_SESSION_KEY, JSON.stringify({ activeCode: session.code, sessions: { [session.code]: session, [other.code]: other,
    BAD: { code: 'BAD', playerId: 'bad', token: 'x' } } }));
  const before = FakeSocket.instances.length, { client } = harness({ storage });
  assert.equal(FakeSocket.instances.length, before); assert.deepEqual(client.savedSession, session);
  assert.deepEqual(readCoopSession(storage, 'gh-jk lm'), other);
  const resumed = client.resume(other.code), socket = FakeSocket.instances.at(-1); socket.open();
  assert.deepEqual(socket.sent[0], { type: 'resume', protocol: PROTOCOL, ...other });
  const room = fixture().room; room.code = other.code; room.hostId = other.playerId; room.players[0].id = other.playerId;
  socket.receive({ type: 'joined', session: other, room }); await resumed;
  client.leave();
  assert.equal(readCoopSession(storage, other.code), null); assert.deepEqual(readCoopSession(storage, session.code), session);
  storage.setItem(COOP_SESSION_KEY, '{broken'); assert.equal(readCoopSession(storage), null);
});

test('three assigned soldiers connect without exposing reconnect tokens through room or snapshot callbacks', async () => {
  const value = await connected(), { client, socket, rooms, snapshots } = value;
  try {
    assert.equal(socket.sent[0].type, 'create'); assert.equal(socket.sent[0].protocol, PROTOCOL);
    assert.equal(client.room.players.length, 3); assert.equal(client.actorId, 'leader'); assert.equal(client.isHost, true);
    assert.equal(client.localPlayer.name, 'Karl'); assert.equal(client.status, 'connected');
    assert.ok(!JSON.stringify(rooms).includes(session.token)); assert.ok(!JSON.stringify(snapshots).includes(session.token));
    const first = client.session; first.token = 'changed'; assert.equal(client.session.token, session.token);
  } finally { client.leave(); }
});

test('explicit resume uses in-memory credentials when Safari session storage is unavailable', async () => {
  const blockedStorage = { getItem() { throw new Error('Blocked'); }, setItem() { throw new Error('Blocked'); }, removeItem() { throw new Error('Blocked'); } };
  const { client, socket } = await connected({ storage: blockedStorage });
  try {
    client.update(0, { crouch: true }); client.clearInput({ preserveCrouch: true });
    socket.close(1006, 'Mobile network changed');
    const resumed = client.resume(session.code), replacement = FakeSocket.instances.at(-1); replacement.open();
    assert.deepEqual(replacement.sent[0], { type: 'resume', protocol: PROTOCOL, ...session });
    replacement.receive({ type: 'joined', session, room: fixture({ epoch: 2 }).room }); await resumed;
    client.update(); assert.equal(inputs(replacement).at(-1).input.crouch, false, 'reconnection must not inherit a menu posture');
    await assert.rejects(client.resume('GHJKLM'), /no longer has/);
  } finally { client.leave(); }
});

test('invalid codes and malformed handshake payloads fail without granting a session', async () => {
  const { client } = harness(), before = FakeSocket.instances.length;
  await assert.rejects(client.joinRoom({ code: 'short' }), /six-character/); assert.equal(FakeSocket.instances.length, before);
  const joining = client.joinRoom({ code: 'abc-def' }), rejected = assert.rejects(joining, /invalid room/), socket = FakeSocket.instances.at(-1);
  socket.open(); assert.equal(socket.sent[0].code, 'ABCDEF');
  socket.receive({ type: 'joined', session, room: { ...fixture().room, players: [{ id: session.playerId, actorId: 'enemy-1' }] } });
  await rejected; assert.equal(client.connected, false); assert.equal(client.session, null); client.leave();
});

test('snapshot decoding ignores malformed messages and recovers from a lost delta with one resync request', async () => {
  const { client, socket, encoder, snapshots } = await connected();
  try {
    const previous = snapshots.length;
    socket.emit('message', { data: '{bad json' }); socket.emit('message', { data: '[]' }); socket.emit('message', { data: new Uint8Array(8) });
    assert.equal(snapshots.length, previous);
    const missed = encoder.prepare(fixture({ tick: 3 })); encoder.commit(missed);
    sendSnapshot(socket, encoder, fixture({ tick: 6 })); sendSnapshot(socket, encoder, fixture({ tick: 9 }));
    assert.equal(socket.sent.filter(packet => packet.type === 'resync').length, 1); assert.equal(snapshots.length, previous);
    sendSnapshot(socket, encoder, fixture({ tick: 12 }), { reset: true });
    assert.equal(snapshots.at(-1).tick, 12);
    snapshots.at(-1).state.roster[0].ammo = 999;
    sendSnapshot(socket, encoder, fixture({ tick: 15 }));
    assert.equal(snapshots.at(-1).state.roster[0].ammo, 5, 'renderer mutation cannot change the decoder baseline');
    const invalid = fixture({ tick: 18 }); invalid.actorId = 'squad-1';
    sendSnapshot(socket, encoder, invalid); assert.equal(client.actorId, 'leader'); assert.equal(snapshots.at(-1).tick, 15);
  } finally { client.leave(); }
});

test('latest controls are rate limited and coalesced while one-shot presses are delivered only once', async () => {
  const { client, socket, timers } = await connected();
  try {
    client.update(1 / 60, { moveX: 1, fire: true, reload: true });
    client.update(1 / 60, { moveX: 1, fire: true, reload: true }); assert.equal(inputs(socket).length, 1);
    timers.advance(34); client.update(1 / 60, { moveX: 1, reload: true });
    assert.equal(inputs(socket).length, 2); assert.equal(inputs(socket)[0].input.reload, true); assert.equal(inputs(socket)[1].input.reload, false);
    socket.bufferedAmount = 50; timers.advance(34); client.update(1 / 60, { moveX: -1, smoke: true });
    timers.advance(34); client.update(1 / 60, { moveY: 1, aimActive: true, aimAngle: .75, smoke: false });
    assert.equal(inputs(socket).length, 2); assert.ok(client.latency.skippedInputs >= 2);
    socket.bufferedAmount = 0; client.update(); const frame = inputs(socket).at(-1);
    assert.equal(frame.input.moveX, 0); assert.equal(frame.input.moveY, 1); assert.equal(frame.input.aimAngle, .75); assert.equal(frame.input.smoke, true);
    timers.advance(34); client.update(1 / 60, { moveY: 1 }); assert.equal(inputs(socket).at(-1).input.smoke, false);
  } finally { client.leave(); }
});

test('menu cancellation survives backpressure and arrives before a newly pressed action', async () => {
  const { client, socket, timers } = await connected();
  try {
    client.update(0, { fire: true, moveX: 1 }); socket.bufferedAmount = 100;
    client.sendInput({ smoke: true, fire: true }); client.cancelActions(); client.sendInput({ reload: true });
    timers.advance(40); socket.bufferedAmount = 0; client.update();
    const neutral = inputs(socket).at(-1); assert.equal(neutral.cancelActions, true); assert.deepEqual(neutral.input, EMPTY_INPUT);
    timers.advance(34); client.update(0, { reload: false });
    assert.equal(inputs(socket).at(-1).input.reload, true); assert.equal(inputs(socket).at(-1).input.smoke, false); assert.equal(inputs(socket).at(-1).input.fire, false);
    timers.advance(34); client.update(0, { reload: false }); assert.equal(inputs(socket).at(-1).input.reload, false);
  } finally { client.leave(); }
});

test('an open menu keeps crouch beyond input expiry while every other control stays neutral', async () => {
  const { client, socket, timers } = await connected({ autoTimers: true });
  try {
    client.update(0, { crouch: true, moveX: 1, fire: true, interact: true, sprint: true, smoke: true, reload: true });
    const before = inputs(socket).length;
    client.clearInput({ preserveCrouch: true }); timers.advance(1600);
    client.clearInput({ preserveCrouch: true }); timers.advance(400);
    const menuFrames = inputs(socket).slice(before);
    assert.ok(menuFrames.length > 30, 'the menu continues sending posture over the normal input timer');
    for (const frame of menuFrames) {
      assert.equal(frame.cancelActions, true);
      assert.deepEqual(frame.input, { ...EMPTY_INPUT, crouch: true });
    }
    client.sendInput({ crouch: true, moveY: -1 }); timers.advance(34);
    assert.equal(inputs(socket).at(-1).cancelActions, undefined);
    assert.equal(inputs(socket).at(-1).input.moveY, -1);
    client.clearInput(); timers.advance(400);
    assert.deepEqual(inputs(socket).at(-1).input, EMPTY_INPUT, 'ordinary clear releases passive crouch too');
  } finally { client.leave(); }
});

test('buffered crouch cancellation releases old actions before fresh controls resume', async () => {
  const { client, socket, timers } = await connected();
  try {
    client.update(0, { crouch: true, fire: true }); socket.bufferedAmount = 100;
    client.sendInput({ crouch: true, moveX: 1, smoke: true }); client.clearInput({ preserveCrouch: true });
    timers.advance(600); client.update();
    client.sendInput({ reload: true }); socket.bufferedAmount = 0; client.update();
    const cancelled = inputs(socket).at(-1);
    assert.equal(cancelled.cancelActions, true);
    assert.deepEqual(cancelled.input, { ...EMPTY_INPUT, crouch: true });
    timers.advance(34); client.update(0, { reload: false });
    const resumed = inputs(socket).at(-1);
    assert.equal(resumed.input.reload, true); assert.equal(resumed.input.smoke, false);
    assert.equal(resumed.input.crouch, false); assert.equal(resumed.input.fire, false); assert.equal(resumed.input.moveX, 0);
    timers.advance(34); client.update(0, { reload: false }); assert.equal(inputs(socket).at(-1).input.reload, false);
  } finally { client.leave(); }
});

test('stale movement becomes neutral and expired throw presses do not fire after a network stall', async () => {
  const { client, socket, timers } = await connected();
  try {
    client.update(0, { moveX: 1, fire: true }); timers.advance(300); client.update();
    assert.equal(inputs(socket).at(-1).cancelActions, true); assert.deepEqual(inputs(socket).at(-1).input, EMPTY_INPUT);
    socket.bufferedAmount = 100; client.sendInput({ smoke: true }); timers.advance(400);
    client.sendInput({ moveX: -1 }); socket.bufferedAmount = 0; client.update();
    assert.equal(inputs(socket).at(-1).input.moveX, -1); assert.equal(inputs(socket).at(-1).input.smoke, false);
  } finally { client.leave(); }
});

test('epoch and actor changes clear queued controls without inventing actor ownership or resetting sequence', async () => {
  const { client, socket, encoder, timers } = await connected();
  try {
    client.update(0, { fire: true, moveX: 1, crouch: true }); const seq = inputs(socket).at(-1).seq;
    socket.bufferedAmount = 20; client.sendInput({ smoke: true, crouch: true }); client.clearInput({ preserveCrouch: true });
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 3, actorId: 'squad-1' }), { reset: true });
    assert.equal(client.actorId, 'squad-1'); assert.equal(client.isHost, true); assert.equal(client.role, 'member');
    timers.advance(34); socket.bufferedAmount = 0; client.update();
    const next = inputs(socket).at(-1); assert.ok(next.seq > seq); assert.equal(next.epoch, 2); assert.equal(next.cancelActions, true); assert.deepEqual(next.input, EMPTY_INPUT);
    sendSnapshot(socket, encoder, fixture({ epoch: 1, tick: 30 }), { reset: true }); assert.equal(client.actorId, 'squad-1');
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 2, actorId: 'squad-1' }), { reset: true }); assert.equal(client.snapshot.tick, 3);
  } finally { client.leave(); }
});

test('battle/lobby/selection commands require acknowledgement and never grant local permissions optimistically', async () => {
  const { client, socket, results, encoder } = await connected();
  try {
    for (const [invoke, expected] of [
      [() => client.setReady(false), { type: 'ready', ready: false }],
      [() => client.selectBattle('operation-normandy', 'story'), { type: 'configure', battleId: 'operation-normandy', difficulty: 'story' }],
      [() => client.startBattle(), { type: 'start' }], [() => client.restartBattle(), { type: 'restart' }],
      [() => client.returnToLobby(), { type: 'return_lobby' }],
    ]) {
      const pending = invoke(), command = socket.sent.at(-1); for (const [key, value] of Object.entries(expected)) assert.equal(command[key], value);
      assert.equal(command.epoch, 1); socket.receive({ type: 'result', id: command.id, ok: true }); await pending;
    }
    const point = { x: 800, y: 300 }, ordering = client.order('move', point), order = socket.sent.at(-1); point.x = 1;
    assert.equal(order.point.x, 800); socket.receive({ type: 'result', id: order.id, ok: true }); await ordering;
    const selecting = client.selectActor('squad-1'), select = socket.sent.at(-1), rejected = assert.rejects(selecting, /claimed/);
    socket.receive({ type: 'result', id: select.id, ok: false, reason: 'That soldier is already claimed.' }); await rejected;
    assert.equal(client.actorId, 'leader');
    socket.receive({ type: 'result', id: select.id, ok: true }); assert.equal(results.length, 7, 'duplicate acknowledgements do not repeat UI effects');
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 1, actorId: 'squad-1' }), { reset: true }); assert.equal(client.actorId, 'squad-1');
    await assert.rejects(client.selectActor('enemy'), /three soldiers/); await assert.rejects(client.order('move', { x: Infinity, y: 2 }), /valid point/);
  } finally { client.leave(); }
});

test('repeated snapshots and role changes emit each sound event once; joins do not replay old artillery', async () => {
  const oldSound = { id: 1, type: 'sound', name: 'artillery', volume: .8, detail: { sourceX: 400, sourceY: 300 }, time: 99900 };
  const { client, socket, encoder, events } = await connected({}, fixture({ events: [oldSound] }));
  try {
    assert.equal(events.length, 0);
    const shot = { ...oldSound, id: 2, name: 'rifle', time: 100050 }, message = { id: 3, type: 'event', text: 'Hold the trench.', time: 100060 };
    sendSnapshot(socket, encoder, fixture({ tick: 3, events: [oldSound, shot, message] }));
    sendSnapshot(socket, encoder, fixture({ tick: 6, events: [oldSound, shot, message] }));
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 6, actorId: 'squad-1', events: [oldSound, shot, message] }), { reset: true });
    assert.deepEqual(events.map(event => event.id), [2, 3]); assert.equal(events[0].kind, 'rifle'); assert.equal(events[0].volume, .8);
    const complete = { id: 4, type: 'complete', result: { success: true }, time: 100300 };
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 9, actorId: 'squad-1', status: 'won', events: [message, complete] }));
    sendSnapshot(socket, encoder, fixture({ epoch: 2, tick: 9, actorId: 'squad-1', status: 'won', events: [complete] }));
    assert.equal(events.filter(event => event.type === 'complete').length, 1); assert.equal(client.snapshot.state.result.success, true);
  } finally { client.leave(); }
});

test('automatic reconnect resumes the same credentials with bounded backoff and no old movement or sound replay', async () => {
  const { client, socket, timers, events } = await connected({ autoReconnect: true });
  try {
    client.update(0, { moveX: 1, fire: true, smoke: true });
    socket.close(1006, 'Lost network'); assert.equal(client.status, 'reconnecting'); assert.equal(client.connected, false);
    const count = FakeSocket.instances.length; timers.advance(499); assert.equal(FakeSocket.instances.length, count);
    timers.advance(1); const second = FakeSocket.instances.at(-1); second.open();
    assert.deepEqual(second.sent[0], { type: 'resume', protocol: PROTOCOL, ...session });
    second.close(1006, 'Still offline'); timers.advance(999); assert.equal(FakeSocket.instances.at(-1), second);
    timers.advance(1); const third = FakeSocket.instances.at(-1); third.open();
    const resumed = fixture({ epoch: 3, tick: 60, events: [{ id: 40, type: 'sound', name: 'explosion', time: 100900 }] });
    third.receive({ type: 'joined', session, room: resumed.room }); const encoder = new SnapshotDeltaEncoder(); sendSnapshot(third, encoder, resumed);
    assert.equal(client.status, 'connected'); assert.deepEqual(client.session, session); client.update();
    assert.deepEqual(inputs(third).at(-1).input, EMPTY_INPUT); assert.equal(events.length, 0);
    sendSnapshot(third, encoder, fixture({ epoch: 3, tick: 63, events: [{ id: 41, type: 'sound', name: 'rifle', time: 101600 }] }));
    assert.deepEqual(events.map(event => event.id), [41]);
    socket.receive({ type: 'closed', reason: 'Stale socket' }); assert.equal(client.connected, true);
  } finally { client.leave(); }
});

test('cold-start deadline is 65 seconds and leaving cancels pending connections and commands', async () => {
  const { client, timers } = harness();
  const pending = client.createRoom(), rejected = assert.rejects(pending, /has not answered/), socket = FakeSocket.instances.at(-1);
  timers.advance(64999); assert.equal(client.status, 'connecting'); assert.equal(socket.readyState, 0);
  timers.advance(1); await rejected; assert.equal(socket.readyState, 3); client.leave(); assert.equal(timers.tasks.size, 0);
  const value = await connected(), command = value.client.setReady(), commandRejected = assert.rejects(command, /left the squad/);
  value.client.leave(); await commandRejected; assert.equal(value.timers.tasks.size, 0);
  const again = harness(), joining = again.client.joinRoom({ code: session.code }), cancelled = assert.rejects(joining, /left the squad/);
  const old = FakeSocket.instances.at(-1); again.client.leave(); await cancelled;
  old.receive({ type: 'joined', session, room: fixture().room }); assert.equal(again.client.connected, false); assert.equal(again.client.session, null);
});

test('revoked/replaced sessions stop reconnecting and cannot retain stale controls', async () => {
  const { client, socket, timers, storage } = await connected({ autoReconnect: true });
  client.sendInput({ fire: true }); socket.receive({ type: 'replaced', reason: 'This player reconnected in another tab.' });
  assert.equal(client.status, 'closed'); assert.equal(client.session, null); assert.equal(client.room, null); assert.equal(readCoopSession(storage), null);
  const count = FakeSocket.instances.length; timers.advance(10000); assert.equal(FakeSocket.instances.length, count); client.leave();
});
