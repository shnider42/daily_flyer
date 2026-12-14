import test from 'node:test';
import assert from 'node:assert/strict';
import { CoopClient, CoopStateHydrator, predictMovement } from '../public/coop-client.mjs';
import { createScenarioGame } from '../public/scenario-combat.mjs';
import { initializeScenarioCivilianParticipant, scenarioCivilianParticipantView } from '../public/scenario-civilian-observer.mjs';
import { scenarioNetworkSpectatorView, createScenarioSpectator } from '../public/scenario-spectator.mjs';
import { isNetworkScenarioSpectator, isScenarioSpectator, resolveSpectatorTarget } from '../public/spectator-camera.mjs';
import { ScenarioObserver, syncNetworkSpectatorWatch } from '../public/scenario-observer-ui.mjs';
import { SnapshotDeltaEncoder, SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { EMPTY_INPUT, PROTOCOL } from '../public/coop-protocol.mjs';
import { CoopRooms } from '../server/rooms.mjs';
import { isCivilianObserverView } from '../public/combat-presentation.mjs';
import { scenarioMarkers } from '../public/scenario-rendering.mjs';

const config = { seed: 1954, mapSeed: 1954, mapSize: 1800, mapType: 'rural', playMode: 'versus',
  alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
  dynamicEvents: false, reinforcements: false, artillery: false, airSupport: false,
  gameType: 'sectors', timeLimit: 600, scoreLimit: 300, tickets: 2, fogOfWar: true };
const session = { code: 'ABCDEF', playerId: 'peer1', token: 't'.repeat(32) };

function fixture() {
  const source = createScenarioGame({ config });
  const first = initializeScenarioCivilianParticipant(source, 'peer1'), second = initializeScenarioCivilianParticipant(source, 'peer2');
  return { source, first, second };
}
function packet(source, { role = 'civilian', chosenRole = role, actorId, time = 0 } = {}) {
  const view = role === 'civilian' ? scenarioCivilianParticipantView(source, 'peer1') : scenarioNetworkSpectatorView(source);
  const { world, grid, stages, ...state } = view;
  state.time = time;
  const assigned = actorId === undefined ? view.playerId : actorId;
  return { type: 'snapshot', state, init: { scenario: source.scenarioConfig, seed: source.seed, epoch: 1, team: null },
    room: { code: session.code, epoch: 1, hostId: 'peer1', status: 'playing', capacity: 8,
      players: [{ id: 'peer1', name: 'One', participantRole: chosenRole, role, actorId: assigned, team: null, slot: null, connected: true }] },
    selfId: 'peer1', actorId: assigned, ack: 0, tick: Math.round(time * 30), serverTime: 100000 + time * 1000 };
}

class FakeSocket {
  static latest;
  constructor() { FakeSocket.latest = this; this.listeners = new Map(); this.sent = []; this.readyState = 0; this.bufferedAmount = 0; }
  addEventListener(type, callback) { this.listeners.set(type, [...(this.listeners.get(type) || []), callback]); }
  emit(type, event = {}) { for (const callback of this.listeners.get(type) || []) callback(event); }
  open() { this.readyState = 1; this.emit('open'); }
  send(data) { this.sent.push(JSON.parse(data)); }
  receive(data) { this.emit('message', { data: JSON.stringify(data) }); }
  close(code = 1000, reason = '') { this.readyState = 3; this.emit('close', { code, reason }); }
}
async function connected(initial, method = 'create') {
  let time = 0;
  const client = new CoopClient({ url: 'https://squad.example', WebSocketImpl: FakeSocket, storage: null,
    autoTimers: false, autoReconnect: false, now: () => time, wallNow: () => 100000 + time });
  const pending = client[method]({ code: session.code, scenario: config, participantRole: initial.room.players[0].participantRole, team: 'red' }), socket = FakeSocket.latest;
  socket.open(); socket.receive({ type: 'joined', session, room: initial.room });
  const encoder = new SnapshotDeltaEncoder();
  const receive = value => { const frame = encoder.prepare(value); socket.receive(frame.packet); encoder.commit(frame); };
  receive(initial); await pending;
  return { client, socket, receive, setTime: value => { time = value; } };
}

test('create, join and acknowledged participation choices carry each neutral role independently of combat teams', async () => {
  for (const method of ['create', 'join']) {
    const { source } = fixture(), { client, socket } = await connected(packet(source), method);
    try {
      assert.equal(socket.sent[0].participantRole, 'civilian');
      assert.equal(socket.sent[0].team, undefined, 'a civilian does not silently join Red');
      client.input({ moveX: 1, sprint: true });
      const pending = client.chooseParticipation('spectator', 'red'), command = socket.sent.at(-1);
      assert.equal(command.type, 'choose_participation'); assert.equal(command.participantRole, 'spectator');
      assert.equal(command.team, undefined); assert.equal(command.epoch, 1);
      assert.deepEqual(socket.sent.at(-2).input, EMPTY_INPUT, 'changing role cancels old movement and action edges');
      socket.receive({ type: 'result', id: command.id, ok: true }); await pending;
      assert.equal(client.game.participantRole, 'civilian', 'a request cannot predict a server-approved role change');
    } finally { client.leave(); }
  }
});

test('civilian hydration keeps the actual body and prediction never takes over a visible soldier', async () => {
  const { source, first, second } = fixture(), initial = packet(source), { client, socket, setTime } = await connected(initial);
  try {
    assert.equal(client.game.civilianObserver, client.game.civilians.find(actor => actor.id === first.id));
    assert.notEqual(first.id, second.id); assert.equal(client.game.playerId, first.id);
    Object.assign(client.game.world, { buildings: [], walls: [], navigationSolids: [], streetSolids: [], structuralSolids: [] });
    const before = structuredClone(client.game.squad), start = { ...client.game.civilianObserver };
    client.input({ moveX: 1, sprint: true, aimX: 0, aimY: 0, fire: true, frag: true, interact: true, observe: true,
      vehicleThrottle: 1, vehicleSteer: 1, nightVision: true, scopeZoom: 6 });
    client._sendInput();
    assert.deepEqual(socket.sent.at(-1).input, { ...EMPTY_INPUT, moveX: 1, sprint: true });
    setTime(100); client.getState(.1);
    assert.ok(client.game.civilianObserver.x > start.x, 'only the assigned native civilian predicts movement');
    assert.equal(client.game.civilianObserver.angle, 0, 'camera aim cannot turn the civilian away from their movement');
    assert.deepEqual(client.game.squad, before);
    const dragged = { ...start, draggedById: 44 };
    assert.deepEqual(predictMovement(dragged, { moveX: 1, sprint: true }, .2, client.game.world), dragged);
  } finally { client.leave(); }
});

test('civilian death preserves chosen room role but null ownership blocks ghost soldier prediction and stale movement', async () => {
  const { source } = fixture(), { client, socket, receive, setTime } = await connected(packet(source));
  try {
    client.input({ moveX: 1, sprint: true }); client._sendInput();
    const lost = packet(source, { role: 'spectator', chosenRole: 'civilian', time: .1 });
    lost.actorId = source.squad[0].id; // An obsolete outer field must not undo the explicit null assignment.
    setTime(100); receive(lost);
    assert.equal(client.localPlayer.participantRole, 'civilian'); assert.equal(client.role, 'spectator');
    assert.equal(client.game.participantRole, 'spectator'); assert.equal(client.game.playerId, null);
    assert.equal(client.game.civilianObserver, null); assert.equal(client._authorityPlayer, null);
    assert.ok(isNetworkScenarioSpectator(client.game));
    client.input({ moveX: 1, sprint: true, fire: true, interact: true }); client._sendInput();
    assert.deepEqual(socket.sent.at(-1).input, EMPTY_INPUT);
    const before = structuredClone(client.game.squad);
    setTime(150); client.getState(.05); assert.deepEqual(client.game.squad, before);
  } finally { client.leave(); }
});

test('spectators retain remote interpolation history even though they own no character', async () => {
  const { source } = fixture(); source.squad[0].x = 100;
  const { client, receive, setTime } = await connected(packet(source, { role: 'spectator' }));
  try {
    source.squad[0].x = 140;
    setTime(100); receive(packet(source, { role: 'spectator', time: .1 }));
    assert.equal(client.interpolator.frames.length, 2, 'null ownership must not reset every snapshot');
    setTime(130); client.getState(.03);
    const rendered = client.game.squad.find(actor => actor.id === source.squad[0].id);
    assert.ok(rendered.x > 100 && rendered.x < 140, 'remote movement remains smooth between packets');
    assert.equal(client._authorityPlayer, null); assert.equal(client.game.playerId, null);
  } finally { client.leave(); }
});

test('network observer capabilities require every explicit neutral projection field', () => {
  const { source } = fixture(), view = scenarioNetworkSpectatorView(source);
  assert.ok(isNetworkScenarioSpectator(view)); assert.ok(isScenarioSpectator(view));
  for (const change of [{ networkObserver: false }, { participantRole: 'combatant' }, { participantRole: 'civilian' },
    { role: 'leader' }, { playerId: source.squad[0].id }, { spectatorView: false }, { spectatorOmniscient: false },
    { civilianObserverView: true }, { coop: { networkObserver: true } }]) {
    assert.equal(isNetworkScenarioSpectator({ ...view, ...change }), false);
    assert.equal(isScenarioSpectator({ ...view, ...change }), false);
  }
  const ordinary = { ...view, networkObserver: false, participantRole: 'combatant', role: 'leader', playerId: source.squad[0].id };
  const watch = createScenarioSpectator(), before = structuredClone(ordinary);
  assert.equal(syncNetworkSpectatorWatch(ordinary, watch), null); assert.deepEqual(ordinary, before);
});

function observerUI(view, watch) {
  const ui = Object.create(ScenarioObserver.prototype), calls = [];
  Object.assign(ui, { getState: () => view, getWatch: () => watch,
    getScenario: () => { throw new Error('online presentation must not read a private simulation'); },
    getStatus: () => ({ active: true, paused: false, online: true }), available: () => true,
    onSelection: () => calls.push('selection'), onPlayback: () => calls.push('playback'),
    follow: () => calls.push('follow'), closeRoster: () => {}, update: () => {}, canvas: { focus() {} } });
  return { ui, calls };
}

test('online observer follows both combat sides and civilians using public rows, never changing actor ownership or playback', () => {
  const { source, first, second } = fixture(), view = scenarioNetworkSpectatorView(source), watch = createScenarioSpectator({ speed: 2, battlePaused: true });
  const { ui, calls } = observerUI(view, watch), ownership = { playerId: view.playerId, humanIds: [...view.humanIds], role: view.role };
  syncNetworkSpectatorWatch(view, watch); assert.equal(watch.speed, 1); assert.equal(watch.battlePaused, false);
  const red = view.spectatorRoster.find(row => row.team === 'red');
  ui.select(String(red.id)); assert.equal(watch.targetId, red.id); assert.equal(view.spectatorTarget.id, red.id);
  ui.filterTeam('civilian'); assert.equal(watch.targetId, red.id, 'filtering is independent of the current camera target');
  ui.cycle(1); assert.equal(watch.targetId, first.id); ui.cycle(1); assert.equal(watch.targetId, second.id);
  assert.equal(resolveSpectatorTarget(view, second.id).id, second.id);
  assert.equal(ui.setPlaybackPaused(true), false); assert.equal(ui.setPlaybackSpeed(2), false);
  assert.equal(calls.includes('playback'), false);
  assert.deepEqual({ playerId: view.playerId, humanIds: view.humanIds, role: view.role }, ownership);
  const staleId = watch.targetId;
  view.spectatorRoster.find(row => row.id === staleId).followable = false;
  syncNetworkSpectatorWatch(view, watch); assert.equal(watch.targetId, first.id); assert.match(watch.notice, /was lost/);
  assert.equal(view.playerId, null); assert.equal(source.civilians.length, 2);
});

test('hydrating a combatant after an observer clears all prior observer capabilities', () => {
  const { source } = fixture(), hydrator = new CoopStateHydrator();
  const watchPacket = packet(source, { role: 'spectator' });
  const first = hydrator.apply(watchPacket, 'peer1'); assert.ok(isScenarioSpectator(first.game));
  const next = structuredClone(watchPacket);
  for (const key of ['networkObserver', 'spectatorView', 'spectatorOmniscient', 'civilianObserverView', 'civilianObserver', 'spectatorRoster', 'spectatorSummary', 'spectatorTarget', 'spectatorState']) delete next.state[key];
  Object.assign(next.state, { participantRole: 'combatant', role: 'leader' });
  Object.assign(next.room.players[0], { participantRole: 'combatant', role: 'leader', actorId: source.squad[0].id, team: 'blue', slot: 0 });
  const { game } = hydrator.apply(next, 'peer1');
  assert.equal(isScenarioSpectator(game), false); assert.equal(game.civilianObserver, null);
  assert.deepEqual(game.spectatorRoster, []); assert.equal(game.spectatorTarget, null);
});

test('real room snapshots hydrate civilian sight, then effective spectator authority after death and reconnect', () => {
  const makePeer = () => ({ messages: [], states: [], decoder: new SnapshotDeltaDecoder(), bufferedAmount: 0,
    send(value) { this.messages.push(structuredClone(value)); return true; },
    sendRaw(value) { this.states.push(this.decoder.decode(JSON.parse(value))); return true; },
    close() {}, get session() { return this.messages.find(value => value.type === 'joined')?.session; },
    get latest() { return this.states.at(-1); } });
  const rooms = new CoopRooms({ now: () => 100000 }), peer = makePeer();
  rooms.handle(peer, { type: 'create', protocol: PROTOCOL, scenario: config, participantRole: 'civilian', name: 'Civilian host' });
  assert.ok(peer.session);
  const room = rooms.rooms.get(peer.session.code), savedSession = peer.session;
  rooms.handle(peer, { type: 'start', id: 'deploy', epoch: room.epoch });
  const hydrator = new CoopStateHydrator(), initial = hydrator.apply(peer.latest, savedSession.playerId).game;
  assert.ok(isCivilianObserverView(initial));
  assert.equal(initial.civilianObserver, initial.civilians.find(actor => actor.id === initial.playerId));
  const body = room.game.civilians.find(actor => actor.id === initial.playerId);
  Object.assign(body, { alive: false, hp: 0, downed: false }); rooms.snapshot(room, { reset: true });
  const lost = hydrator.apply(peer.latest, savedSession.playerId).game;
  assert.equal(peer.latest.room.players[0].participantRole, 'civilian');
  assert.equal(peer.latest.room.players[0].civilianLost, true);
  assert.equal(lost.participantRole, 'spectator'); assert.equal(lost.playerId, null);
  assert.equal(lost.cleanView, false, 'the civilian-only forced clean view does not survive death');
  assert.ok(isNetworkScenarioSpectator(lost)); assert.equal(isCivilianObserverView(lost), false);
  assert.ok(syncNetworkSpectatorWatch(lost, createScenarioSpectator()));
  assert.equal(room.game.status, 'playing');
  rooms.disconnect(peer); const resumed = makePeer();
  rooms.handle(resumed, { type: 'resume', protocol: PROTOCOL, ...savedSession });
  const rejoined = new CoopStateHydrator().apply(resumed.latest, savedSession.playerId).game;
  assert.ok(isNetworkScenarioSpectator(rejoined)); assert.equal(rejoined.playerId, null);
  assert.equal(room.game.civilians.length, 1, 'reconnect does not spawn another civilian life');
});

test('online neutral observers label both extraction zones and distinguish opposing support markers', () => {
  const { source } = fixture(), view = scenarioNetworkSpectatorView(source);
  view.scenarioConfig.gameType = 'recovery';
  view.scenarioState.deployments = { blue: { x: 100, y: 100 }, red: { x: 1500, y: 1500 } };
  view.scenarioState.extraction = view.scenarioState.deployments.blue;
  view.scenarioState.pendingSupport = [{ kind: 'artillery', x: 500, y: 500, at: 10, team: 'blue' },
    { kind: 'artillery', x: 500, y: 500, at: 10, team: 'red' }];
  const markers = scenarioMarkers(view);
  assert.deepEqual(markers.filter(marker => marker.kind === 'extraction').map(marker => marker.label), ['BLUE EXTRACTION', 'RED EXTRACTION']);
  assert.deepEqual(markers.filter(marker => marker.kind === 'support').map(marker => marker.team), ['blue', 'red']);
});
