import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from '../vendor/ws/wrapper.mjs';
import { createSkywardServer, PROTOCOL_VERSION } from '../server.mjs';
import { SquadronClient } from '../public/network.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { getCrewMission } from '../public/crew-missions.mjs';
import { MISSIONS } from '../public/campaign.mjs';

const sight = (seat, fire = false) => ({ seat, yaw: 0, pitch: 0, fire });
const pilotInput = (fire = false) => ({ seat: 'pilot', roll: .2, pitch: -.1, yaw: .1, throttle: .7, fire });
const config = (aircraft = 'b17', pilotMode = 'human') => ({ mode: 'crew', crewAircraft: aircraft, pilotMode });

class Peer {
  constructor(url) {
    this.socket = new WebSocket(url); this.messages = []; this.waiters = [];
    this.socket.on('error', () => {});
    this.socket.on('message', bytes => {
      const message = JSON.parse(bytes.toString());
      if (message.type === 'start') this.runId = message.runId;
      const index = this.waiters.findIndex(waiter => waiter.match(message));
      if (index < 0) this.messages.push(message);
      else { const waiter = this.waiters.splice(index, 1)[0]; clearTimeout(waiter.timer); waiter.resolve(message); }
    });
  }
  send(message) { this.socket.send(JSON.stringify({ ...(['crew-input', 'crew-action', 'world', 'pose'].includes(message.type) ? { runId: this.runId } : {}), ...message })); }
  next(type, predicate = () => true) {
    const match = message => message.type === type && predicate(message), index = this.messages.findIndex(match);
    if (index >= 0) return Promise.resolve(this.messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { match, resolve, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter(item => item !== waiter);
        reject(new Error(`Waiting for ${type}; queued: ${JSON.stringify(this.messages)}`));
      }, 2500);
      this.waiters.push(waiter);
    });
  }
  close() { for (const waiter of this.waiters) clearTimeout(waiter.timer); this.socket.terminate(); }
}
async function setup(t) {
  const app = await createSkywardServer({ port: 0, host: '127.0.0.1', reconnectGraceMs: 4000, tickMs: 30 });
  const peers = [], url = `ws://127.0.0.1:${app.port}/ws`;
  t.after(async () => { peers.forEach(peer => peer.close()); await app.close(); });
  async function connect() {
    const peer = new Peer(url); peers.push(peer);
    await peer.next('hello'); peer.send({ type: 'hello', version: PROTOCOL_VERSION, flightProtocol: 2 }); await peer.next('welcome');
    return peer;
  }
  return { app, url, connect };
}
async function create(context, aircraft = 'b17', pilotMode = 'human', seat = 'pilot', options = {}) {
  const host = await context.connect();
  host.send({ type: 'create', missionId: `crew-${aircraft}`, config: { ...config(aircraft, pilotMode), ...options }, seat, name: 'Host' });
  const session = await host.next('session');
  return { host, session, room: context.app.rooms.get(session.code) };
}
async function join(context, host, session, seat, name = seat) {
  const peer = await context.connect();
  peer.send({ type: 'join', code: session.code, seat, name });
  const member = await peer.next('session');
  peer.send({ type: 'ready', ready: true });
  await host.next('roster', message => message.players.some(p => p.id === member.id && p.ready));
  return { peer, member };
}
async function until(predicate) {
  const deadline = Date.now() + 2500;
  while (!predicate() && Date.now() < deadline) await delay(10);
  assert.ok(predicate(), 'the real websocket exchange settled before its deadline');
}

test('each shared airframe can launch one human in a nonpilot station with an AI pilot', async t => {
  const context = await setup(t);
  for (const [aircraft, seat, role, capacity] of [
    ['ac130', '40mm', 'gunner', 4], ['b17', 'b17-bombardier', 'bombardier', 4],
    ['c47', 'c47-loadmaster', 'loadmaster', 2], ['f14', 'f14-rio', 'rio', 1]
  ]) {
    const { host, session } = await create(context, aircraft, 'ai', seat);
    assert.equal(session.role, role); assert.equal(session.seat, seat); assert.equal(session.maxPlayers, capacity);
    assert.equal(session.aircraft, aircraft); assert.equal(session.config.pilotMode, 'ai');
    host.send({ type: 'start' });
    const start = await host.next('start');
    assert.equal(start.players.length, 1); assert.equal(start.players[0].seat, seat);
    assert.equal(start.players[0].isHost, true); assert.equal(start.players[0].role, role);
  }
});

test('four B-17 crew keep unique stations while a guest pilot controls the host-owned shared aircraft', async t => {
  const context = await setup(t), { host, session, room } = await create(context, 'b17', 'human', 'b17-bombardier');
  const pilot = await join(context, host, session, 'pilot');
  const top = await join(context, host, session, 'b17-top');
  const tail = await join(context, host, session, 'b17-tail');
  assert.equal(pilot.member.isHost, false); assert.equal(pilot.member.role, 'pilot');
  assert.equal(session.role, 'bombardier');
  const fifth = await context.connect(); fifth.send({ type: 'join', code: session.code, seat: 'b17-observer' });
  assert.equal((await fifth.next('error')).code, 'room_full');
  top.peer.send({ type: 'crew-seat', seat: 'pilot' });
  assert.equal((await top.peer.next('error')).code, 'bad_crew_seat');
  assert.equal(room.players.get(top.member.id).seat, 'b17-top');
  host.send({ type: 'start' }); const start = await host.next('start');
  await Promise.all([pilot.peer.next('start'), top.peer.next('start'), tail.peer.next('start')]);
  assert.equal(new Set(start.players.map(member => member.seat)).size, 4);
  pilot.peer.send({ type: 'crew-input', seq: 0, playerId: session.id, input: { ...pilotInput(), health: 9999, aircraft: 'f22' } });
  const forwarded = await host.next('crew-input', msg => msg.playerId === pilot.member.id);
  assert.deepEqual(forwarded.input, pilotInput()); assert.equal(forwarded.playerId, pilot.member.id);
  top.peer.send({ type: 'crew-input', seq: 0, input: sight('b17-top', true) });
  tail.peer.send({ type: 'crew-input', seq: 0, input: sight('b17-tail', true) });
  assert.equal((await host.next('crew-input', msg => msg.playerId === top.member.id)).input.seat, 'b17-top');
  assert.equal((await host.next('crew-input', msg => msg.playerId === tail.member.id)).input.seat, 'b17-tail');
  top.peer.send({ type: 'crew-input', seq: 1, input: sight('b17-tail', true) });
  assert.equal((await top.peer.next('error')).code, 'bad_crew_input');
  pilot.peer.send({ type: 'pose', seq: 0, player: { x: 0, y: 2000, z: 0, heading: 0, pitch: 0, roll: 0, speed: 100, lifeId: 1 } });
  assert.equal((await pilot.peer.next('error')).code, 'pilot_only');
  pilot.peer.send({ type: 'world', seq: 0, snapshot: { status: 'success' } });
  assert.equal((await pilot.peer.next('error')).code, 'host_only');
  pilot.peer.send({ type: 'crew-action', seq: 0, action: 'gear' });
  assert.deepEqual((await host.next('crew-action')).action, { name: 'gear' });
  pilot.peer.send({ type: 'crew-seat', seat: 'b17-observer' });
  assert.equal((await pilot.peer.next('error')).code, 'crew_seat_locked');
});

test('station actions, input bounds, run IDs and sequences are enforced by the relay', async t => {
  const context = await setup(t), { host, session, room } = await create(context, 'b17', 'ai', 'b17-top');
  const observer = await join(context, host, session, 'b17-observer');
  host.send({ type: 'start' }); const start = await host.next('start'); await observer.peer.next('start');
  observer.peer.send({ type: 'crew-action', seq: 0, action: { name: 'payload', seat: 'b17-bombardier' } });
  assert.equal((await observer.peer.next('error')).code, 'crew_action_forbidden');
  observer.peer.send({ type: 'crew-action', seq: 0, action: { name: 'mark', targetId: 'contact-1', damage: 9999 } });
  const action = await host.next('crew-action');
  assert.deepEqual(action.action, { name: 'mark', targetId: 'contact-1' });
  assert.equal(action.playerId, observer.member.id); assert.equal(action.seat, 'b17-observer');
  observer.peer.send({ type: 'crew-action', seq: 0, action: 'target' });
  assert.equal((await observer.peer.next('error')).code, 'stale_sequence');
  observer.peer.send({ type: 'crew-action', runId: `${start.runId}-old`, seq: 1, action: 'target' });
  assert.equal((await observer.peer.next('error')).code, 'stale_run');
  for (const input of [sight('pilot'), { ...sight('b17-observer'), yaw: 4 }, { ...sight('b17-observer'), pitch: null }, { ...sight('b17-observer'), fire: 1 }]) {
    observer.peer.send({ type: 'crew-input', seq: 0, input });
    assert.equal((await observer.peer.next('error')).code, 'bad_crew_input');
  }
  assert.equal(room.players.get(observer.member.id).crewSeq, -1);
  observer.peer.send({ type: 'crew-input', seq: 0, input: sight('b17-observer') });
  assert.equal((await host.next('crew-input')).input.seat, 'b17-observer');
});

test('aircraft and pilot configuration changes reassign seats and readiness atomically', async t => {
  const context = await setup(t), { host, session, room } = await create(context);
  for (const seat of ['b17-top', 'b17-tail', 'b17-bombardier']) await join(context, host, session, seat);
  host.send({ type: 'configure', config: config('f14') });
  assert.equal((await host.next('error')).code, 'crew_capacity');
  assert.equal(room.config.crewAircraft, 'b17'); assert.equal(room.missionId, 'crew-b17');
  assert.ok([...room.players.values()].every(member => member.ready));
  host.send({ type: 'configure', config: config('b17', 'ai') });
  const updated = await host.next('roster', msg => msg.config.pilotMode === 'ai');
  assert.equal(updated.players.find(member => member.isHost).seat, 'b17-observer');
  assert.equal(updated.players.some(member => member.seat === 'pilot'), false);
  assert.equal(new Set(updated.players.map(member => member.seat)).size, 4);
  assert.ok(updated.players.filter(member => !member.isHost).every(member => !member.ready));
  host.send({ type: 'crew-seat', seat: 'pilot' });
  assert.equal((await host.next('error')).code, 'bad_crew_seat');
  for (const invalid of [{ crewAircraft: 'f16' }, { pilotMode: 'autowin' }, { crewAircraft: '__proto__' }]) {
    host.send({ type: 'configure', config: { ...config('b17', 'ai'), ...invalid } });
    assert.equal((await host.next('error')).code, 'bad_config');
  }
});

test('malformed crew configuration cannot create a room with an invalid aircraft identity', async t => {
  const context = await setup(t), peer = await context.connect();
  for (const crewAircraft of [{ id: 'b17' }, null, ['b17'], 'constructor', '__proto__']) {
    peer.send({ type: 'create', missionId: 'crew-b17', config: { ...config('b17', 'ai'), crewAircraft } });
    assert.equal((await peer.next('error')).code, 'bad_mission');
    assert.equal(context.app.rooms.size, 0);
  }
});

test('a missing human pilot prevents takeoff and choosing AI permits a solo crew sortie', async t => {
  const context = await setup(t), { host } = await create(context, 'b17', 'human', 'b17-bombardier');
  host.send({ type: 'start' }); assert.equal((await host.next('error')).code, 'need_crew_pilot');
  host.send({ type: 'configure', config: config('b17', 'ai') });
  await host.next('roster', msg => msg.config.pilotMode === 'ai');
  host.send({ type: 'start' }); assert.equal((await host.next('start')).players[0].role, 'bombardier');
});

test('remote pilot disconnects reset flight input without transferring world authority', async t => {
  const context = await setup(t), { host, session, room } = await create(context, 'b17', 'human', 'b17-bombardier');
  const pilot = await join(context, host, session, 'pilot');
  host.send({ type: 'start' }); await host.next('start'); await pilot.peer.next('start');
  pilot.peer.send({ type: 'crew-input', seq: 4, input: pilotInput(true) }); await host.next('crew-input', msg => msg.seq === 4);
  pilot.peer.socket.terminate();
  const stop = await host.next('crew-input', msg => msg.reset);
  assert.equal(stop.input.seat, 'pilot'); assert.equal(stop.input.fire, false);
  assert.equal(stop.input.roll, 0); assert.equal(stop.input.pitch, 0); assert.equal(stop.input.yaw, 0);
  assert.equal(room.paused, false); assert.equal(room.hostId, session.id);
  const recovered = await context.connect();
  recovered.send({ type: 'resume', code: session.code, playerId: pilot.member.id, token: pilot.member.token });
  const resumed = await recovered.next('session'); await recovered.next('start');
  assert.equal(resumed.seat, 'pilot'); assert.equal(resumed.role, 'pilot'); assert.equal(resumed.crewSeq, 4);
  recovered.send({ type: 'crew-input', seq: 5, input: pilotInput(true) });
  assert.equal((await host.next('crew-input', msg => msg.seq === 5)).input.fire, false, 'relay itself suppresses a held trigger after recovery');
  recovered.send({ type: 'crew-input', seq: 6, input: pilotInput(false) }); await host.next('crew-input', msg => msg.seq === 6);
  await delay(80); recovered.send({ type: 'crew-input', seq: 7, input: pilotInput(true) });
  assert.equal((await host.next('crew-input', msg => msg.seq === 7)).input.fire, true);
});

test('browser clients expose owned stations and carry a guest pilot without creating another aircraft', async t => {
  const { url } = await setup(t), starts = [], inputs = [], actions = [], errors = [];
  const status = (state, message) => { if (state === 'error') errors.push(message); };
  const host = new SquadronClient({ url, onStatus: status, onStart: data => starts.push(data),
    onCrewInput: data => inputs.push(data), onCrewAction: data => actions.push(data) });
  const pilot = new SquadronClient({ url, onStatus: status, onStart: data => starts.push(data) });
  t.after(() => { host.leave(); pilot.leave(); });
  assert.equal(await host.create('Bombardier', 'crew-b17', { ...config('b17'), seat: 'b17-bombardier', crewDifficulty: 'rookie', pilotStyle: 'safe' }), true);
  assert.equal(await pilot.join(host.code, 'Pilot', { seat: 'pilot' }), true);
  assert.equal(host.config.crewDifficulty, 'rookie'); assert.equal(pilot.config.pilotStyle, 'safe');
  assert.equal(host.role, 'bombardier'); assert.equal(host.seat, 'b17-bombardier');
  assert.equal(pilot.role, 'pilot'); assert.equal(pilot.isHost, false);
  assert.equal(pilot.selectCrewSeat('b17-bombardier'), false, 'client does not request an occupied station');
  assert.equal(pilot.selectCrewSeat('b17-top'), true);
  await until(() => pilot.seat === 'b17-top'); assert.equal(pilot.role, 'gunner');
  assert.equal(pilot.selectCrewSeat('pilot'), true); await until(() => pilot.seat === 'pilot');
  pilot.ready(); await until(() => host.roster.length === 2 && host.roster.every(member => member.ready));
  assert.equal(host.start(), true); await until(() => starts.length === 2);
  assert.deepEqual(starts.map(start => start.role).sort(), ['bombardier', 'pilot']);
  assert.ok(starts.every(start => start.config.crewDifficulty === 'rookie' && start.config.pilotStyle === 'safe'));
  assert.equal(pilot.sendCrewInput(pilotInput()), true); await until(() => inputs.length === 1);
  assert.equal(inputs[0].playerId, pilot.id); assert.deepEqual(inputs[0].input, pilotInput());
  assert.equal(pilot.sendCrewInput(sight('b17-top', true)), false);
  assert.equal(pilot.sendCrewAction('gear'), true); await until(() => actions.length === 1);
  assert.deepEqual(actions[0].action, { name: 'gear' });
  assert.equal(pilot.sendCrewAction('mark'), false); assert.equal(pilot.sendAction('payload'), false);
  assert.equal(pilot.selectCrewSeat('b17-top'), false);
  const plane = { x: 0, y: 2200, z: 100, heading: .1, pitch: 0, roll: 0, speed: 100, lifeId: 1, aircraft: 'b17' };
  assert.equal(pilot.sendPose(plane), false); assert.equal(host.sendPose(plane), true);
  await until(() => pilot.samplePilot());
  assert.equal(pilot.samplePilot().id, host.id); assert.equal(pilot.samplePilot().aircraft, 'b17');
  assert.deepEqual(host.samplePlayers(), []); assert.deepEqual(pilot.samplePlayers(), []);
  assert.deepEqual(errors, []);
});

test('a four-person crew shares actual host physics, separate turret ammunition and one aircraft snapshot', async t => {
  const { url } = await setup(t), errors = [], clients = [], simulations = new Map();
  let commands = 0, worlds = 0;
  for (const seat of ['b17-bombardier', 'pilot', 'b17-top', 'b17-tail']) {
    const client = new SquadronClient({ url,
      onStatus: (state, message) => { if (state === 'error') errors.push(message); },
      onStart: data => {
        const sim = new FlightSimulation(getCrewMission(data.missionId), { playerId: client.id });
        sim.configureMultiplayer({ ...data, playerId: client.id }); simulations.set(client.id, sim);
      },
      onCrewInput: data => { simulations.get(client.id).applyCrewInput(data.input, data.playerId, { reset: data.reset }); commands++; },
      onWorld: snapshot => { assert.equal(simulations.get(client.id).applySnapshot(snapshot), true); worlds++; }
    });
    clients.push(client);
    assert.equal(clients.length === 1
      ? await client.create(seat, 'crew-b17', { ...config('b17'), seat })
      : await client.join(clients[0].code, seat, { seat }), true);
    if (clients.length > 1) client.ready();
  }
  t.after(() => clients.forEach(client => client.leave()));
  const [host, pilot, top, tail] = clients;
  await until(() => host.roster.length === 4 && host.roster.every(member => member.ready));
  host.start(); await until(() => simulations.size === 4);
  const sim = simulations.get(host.id), before = { top: sim.crew.stations['b17-top'].ammo, tail: sim.crew.stations['b17-tail'].ammo };
  pilot.sendCrewInput(pilotInput());
  top.sendCrewInput(sight('b17-top', true)); top.sendCrewInput(sight('b17-top', false));
  tail.sendCrewInput(sight('b17-tail', true)); tail.sendCrewInput(sight('b17-tail', false));
  await until(() => commands === 5);
  sim.step(1 / 60);
  assert.equal(sim.crew.stations['b17-top'].ammo, before.top - 1);
  assert.equal(sim.crew.stations['b17-tail'].ammo, before.tail - 1);
  assert.equal(sim.projectiles.filter(projectile => projectile.type === 'shell').length, 2);
  assert.equal(sim.crew.pilotId, pilot.id); assert.match(sim.crew.pilotStatus, /piloting/);
  assert.equal(sim.player.id, host.id); assert.equal(sim.worldAuthority, true);
  assert.equal(host.sendWorld(sim.getSnapshot()), true); await until(() => worlds === 3);
  for (const client of clients.slice(1)) {
    const replica = simulations.get(client.id);
    assert.equal(replica.worldAuthority, false); assert.equal(replica.player.id, host.id);
    assert.deepEqual(replica.crew.stations, sim.crew.stations);
    const copied = structuredClone(replica.player);
    replica.step(1 / 60, { roll: 1, pitch: 1, yaw: 1, throttle: 1, fire: true });
    assert.deepEqual(replica.player, copied, 'no crew member predicts or creates a second airplane');
  }
  assert.deepEqual(errors, []);
});

test('crew options default canonically without adding fields to legacy or squadron rooms', async t => {
  const context = await setup(t), { host, session } = await create(context, 'b17', 'ai', 'b17-tail');
  assert.equal(session.config.crewDifficulty, 'standard'); assert.equal(session.config.pilotStyle, 'balanced');
  host.send({ type: 'start' });
  const start = await host.next('start');
  assert.equal(start.config.crewDifficulty, 'standard'); assert.equal(start.config.pilotStyle, 'balanced');
  for (const [missionId, mode] of [['gunship-nightwatch', 'crew'], [MISSIONS[0].id, 'squadron']]) {
    const peer = await context.connect();
    peer.send({ type: 'create', missionId, config: { mode } });
    const original = await peer.next('session');
    assert.deepEqual(Object.keys(original.config).sort(), ['durationSeconds', 'lives', 'mapId', 'mode']);
    assert.equal(original.maxPlayers, mode === 'crew' ? 2 : 4);
  }
});

test('malformed crew difficulty and pilot styles cannot create rooms or mutate accepted choices', async t => {
  const context = await setup(t);
  for (const field of ['crewDifficulty', 'pilotStyle']) {
    const peer = await context.connect();
    for (const invalid of ['unknown', '__proto__', null, { id: 'safe' }, ['veteran']]) {
      peer.send({ type: 'create', missionId: 'crew-b17', config: { ...config('b17', 'ai'), [field]: invalid }, seat: 'b17-tail' });
      assert.equal((await peer.next('error')).code, 'bad_mission');
      assert.equal(context.app.rooms.size, 0);
    }
  }
  const { host, room } = await create(context, 'b17', 'ai', 'b17-tail', { crewDifficulty: 'veteran', pilotStyle: 'safe' });
  const before = structuredClone(room.config);
  for (const invalid of [{ crewDifficulty: 'balanced' }, { pilotStyle: 'standard' }, { pilotStyle: null }]) {
    host.send({ type: 'configure', config: invalid });
    assert.equal((await host.next('error')).code, 'bad_config');
    assert.deepEqual(room.config, before);
  }
});

test('only the flight lead changes crew options, partial changes preserve choices and reset readiness', async t => {
  const context = await setup(t), { host, session, room } = await create(context, 'b17', 'ai', 'b17-tail');
  const observer = await join(context, host, session, 'b17-observer');
  const seats = [...room.players.values()].map(member => member.seat);
  observer.peer.send({ type: 'configure', config: { crewDifficulty: 'rookie', pilotStyle: 'safe' } });
  assert.equal((await observer.peer.next('error')).code, 'host_only');
  assert.equal(room.config.crewDifficulty, 'standard'); assert.equal(room.config.pilotStyle, 'balanced');
  host.send({ type: 'configure', config: { crewDifficulty: 'veteran', pilotStyle: 'safe' } });
  const updated = await host.next('roster', msg => msg.config.crewDifficulty === 'veteran');
  assert.equal(updated.config.pilotStyle, 'safe');
  assert.equal(updated.players.find(member => member.id === observer.member.id).ready, false);
  assert.deepEqual([...room.players.values()].map(member => member.seat), seats);
  observer.peer.send({ type: 'ready', ready: true });
  await host.next('roster', msg => msg.config.crewDifficulty === 'veteran' && msg.players.every(member => member.ready));
  host.send({ type: 'configure', config: { pilotStyle: 'reckless' } });
  const partial = await host.next('roster', msg => msg.config.pilotStyle === 'reckless');
  assert.equal(partial.config.crewDifficulty, 'veteran'); assert.equal(partial.config.crewAircraft, 'b17');
  assert.equal(partial.players.find(member => member.id === observer.member.id).ready, false);
  observer.peer.send({ type: 'ready', ready: true });
  await host.next('roster', msg => msg.config.pilotStyle === 'reckless' && msg.players.every(member => member.ready));
  host.send({ type: 'configure', config: { pilotStyle: 'reckless' } });
  const unchanged = await host.next('roster', msg => msg.config.pilotStyle === 'reckless' && msg.players.every(member => member.ready));
  assert.ok(unchanged.players.every(member => member.ready), 'an identical selection does not revoke readiness');
  host.send({ type: 'start' }); const start = await host.next('start'); await observer.peer.next('start');
  assert.equal(start.config.crewDifficulty, 'veteran'); assert.equal(start.config.pilotStyle, 'reckless');
  host.send({ type: 'configure', config: { crewDifficulty: 'rookie' } });
  assert.equal((await host.next('error')).code, 'mission_locked');
  assert.equal(room.config.crewDifficulty, 'veteran');
});

test('crew options survive reconnect and replay while live pilot orders travel in the host world', async t => {
  const context = await setup(t), { host, session, room } = await create(context, 'b17', 'ai', 'b17-tail', { crewDifficulty: 'veteran', pilotStyle: 'safe' });
  const observer = await join(context, host, session, 'b17-observer');
  host.send({ type: 'start' }); const start = await host.next('start'); await observer.peer.next('start');
  const crew = { difficulty: 'veteran', pilotStyle: 'reckless', sortie: { stage: 'egress', index: 4, taskCount: 3, taskGoal: 4,
    nav: { x: 1200, y: 1600, z: -4500, label: 'Return corridor' }, completedStages: ['ingress', 'defend', 'strike'] } };
  observer.peer.send({ type: 'world', seq: 0, snapshot: { status: 'flying', crew } });
  assert.equal((await observer.peer.next('error')).code, 'host_only');
  host.send({ type: 'world', seq: 0, snapshot: { status: 'flying', crew } });
  assert.deepEqual((await observer.peer.next('world')).snapshot.crew, crew);
  observer.peer.socket.terminate();
  await host.next('roster', msg => msg.players.some(member => member.id === observer.member.id && !member.connected));
  const recovered = await context.connect();
  recovered.send({ type: 'resume', code: session.code, playerId: observer.member.id, token: observer.member.token });
  const resumed = await recovered.next('session'), resumedStart = await recovered.next('start');
  assert.equal(resumed.config.crewDifficulty, 'veteran'); assert.equal(resumed.config.pilotStyle, 'safe');
  assert.equal(resumedStart.runId, start.runId); assert.equal(resumedStart.config.pilotStyle, 'safe');
  assert.deepEqual((await recovered.next('world')).snapshot.crew, crew, 'the current tactical order and mission stage survive reconnection');
  await delay(1050);
  host.send({ type: 'start' }); const replay = await host.next('start'); await recovered.next('start');
  assert.notEqual(replay.runId, start.runId);
  assert.equal(replay.config.crewDifficulty, 'veteran'); assert.equal(replay.config.pilotStyle, 'safe');
  assert.equal(room.world, null, 'a replay uses the original briefing choices and discards the previous live order');
});
