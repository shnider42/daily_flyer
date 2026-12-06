import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from '../vendor/ws/wrapper.mjs';
import { createSkywardServer, cleanPose, PROTOCOL_VERSION } from '../server.mjs';
import { SquadronClient } from '../public/network.mjs';
import { VERSION } from '../public/settings.mjs';
import { OPERATIONS } from '../public/operations.mjs';
import { createAircraftSystems, countermeasureProfile } from '../public/aircraft-systems.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { advanceBosses } from '../public/bosses.mjs';
import { advanceCrisis } from '../public/crisis-director.mjs';

class Peer {
  constructor(url) {
    this.socket = new WebSocket(url); this.messages = []; this.waiters = [];
    this.socket.on('error', () => {});
    this.socket.on('message', bytes => {
      const message = JSON.parse(bytes.toString()), index = this.waiters.findIndex(w => w.match(message));
      if (index < 0) this.messages.push(message);
      else { const w = this.waiters.splice(index, 1)[0]; clearTimeout(w.timer); w.resolve(message); }
    });
  }
  send(message) { this.socket.send(JSON.stringify(message)); }
  next(type, predicate = () => true) {
    const match = message => message.type === type && predicate(message), index = this.messages.findIndex(match);
    if (index >= 0) return Promise.resolve(this.messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { match, resolve, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter(w => w !== waiter);
        reject(new Error(`Waiting for ${type}; received ${this.messages.map(m => `${m.type}:${m.code || ''}`).join(', ')}`));
      }, 2500);
      this.waiters.push(waiter);
    });
  }
  close() { for (const w of this.waiters) clearTimeout(w.timer); this.socket.terminate(); }
}

async function setup(t) {
  const app = await createSkywardServer({ port: 0, host: '127.0.0.1', tickMs: 30 });
  const url = `ws://127.0.0.1:${app.port}/ws`, peers = [];
  t.after(async () => { for (const peer of peers) peer.close(); await app.close(); });
  async function connect() {
    const peer = new Peer(url); peers.push(peer);
    await peer.next('hello'); peer.send({ type: 'hello', version: PROTOCOL_VERSION, flightProtocol: 2 });
    await peer.next('welcome'); return peer;
  }
  return { app, url, connect };
}
const pose = extras => ({ x: 0, y: 1200, z: 0, heading: 0, pitch: 0, roll: 0, speed: 220,
  throttle: .8, health: 100, lifeId: 1, aircraft: 'f18', ...extras });
async function flight(t) {
  const context = await setup(t), host = await context.connect(), guest = await context.connect();
  host.send({ type: 'create', missionId: 'arena-islands', config: { mode: 'freeflight' }, aircraft: 'f18', loadout: 'strike' });
  const hs = await host.next('session');
  guest.send({ type: 'join', code: hs.code, aircraft: 'f16', loadout: 'intercept' });
  const gs = await guest.next('session');
  guest.send({ type: 'ready', ready: true });
  await host.next('roster', m => m.players.length === 2 && m.players.every(p => p.ready));
  host.send({ type: 'start' }); const start = await host.next('start'); await guest.next('start');
  return { ...context, host, guest, hs, gs, start };
}
async function until(predicate) {
  const deadline = Date.now() + 2500;
  while (!predicate() && Date.now() < deadline) await delay(10);
  assert.ok(predicate(), 'real client state reached the expected value');
}

test('health reports deployed game version and pose animation cues are strictly bounded', async t => {
  const { app } = await setup(t);
  const health = await (await fetch(`http://127.0.0.1:${app.port}/health`)).json();
  assert.equal(health.version, VERSION); assert.equal(health.status, 'ok');
  assert.deepEqual(cleanPose(pose({ controlInput: { roll: -.5, pitch: .2, yaw: 1 } })).controlInput,
    { roll: -.5, pitch: .2, yaw: 1 });
  assert.equal(cleanPose(pose({ controlInput: { roll: 2 } })), null);
  assert.equal(cleanPose(pose({ controlInput: { roll: 0, pitch: 0, yaw: 0, fire: true } })), null);
  assert.equal(cleanPose(pose({ controlInput: { damage: 50 } })), null);
  assert.equal(cleanPose(pose({ systems: { flares: 10000 } })).systems, undefined, 'a guest pose cannot supply defensive inventory');
});

test('crisis, theater and boss operations are real squadron choices while legacy solo routes stay solo', async t => {
  const { connect } = await setup(t);
  const shared = OPERATIONS.filter(m => ['theater', 'boss', 'crisis'].includes(m.goal?.task));
  assert.equal(shared.length, 14);
  for (const operation of shared) {
    const peer = await connect(); peer.send({ type: 'create', missionId: operation.id });
    const session = await peer.next('session');
    assert.equal(session.missionId, operation.id); assert.equal(session.mode, 'squadron');
    assert.equal(session.aircraft, operation.aircraft);
  }
  const peer = await connect(); peer.send({ type: 'create', missionId: 'op-coastal-connection' });
  assert.equal((await peer.next('error')).code, 'bad_mission');
});

test('aircraft loadout is validated before flight and changes clear readiness', async t => {
  const { connect } = await setup(t), host = await connect(), guest = await connect();
  host.send({ type: 'create', missionId: 'arena-islands', config: { mode: 'freeflight' }, aircraft: 'b767', loadout: 'strike' });
  assert.equal((await host.next('error')).code, 'bad_loadout');
  host.send({ type: 'create', missionId: 'arena-islands', config: { mode: 'freeflight' }, aircraft: 'f18', loadout: 'strike' });
  const hs = await host.next('session'); assert.equal(hs.loadout, 'strike');
  guest.send({ type: 'join', code: hs.code, aircraft: 'f16', loadout: 'intercept' });
  const gs = await guest.next('session'); assert.equal(gs.loadout, 'intercept');
  guest.send({ type: 'ready', ready: true });
  await host.next('roster', m => m.players.length === 2 && m.players.every(p => p.ready));
  host.send({ type: 'loadout', loadout: 'recon' });
  const revised = await guest.next('roster', m => m.players.some(p => p.id === hs.id && p.loadout === 'recon'));
  assert.equal(revised.players.find(p => p.id === gs.id).ready, false);
  guest.send({ type: 'loadout', loadout: 'strike' });
  await host.next('roster', m => m.players.some(p => p.id === gs.id && p.loadout === 'strike' && !p.ready));
  guest.send({ type: 'ready', ready: true });
  await host.next('roster', m => m.players.every(p => p.ready) && m.players.some(p => p.id === gs.id && p.loadout === 'strike'));
  host.send({ type: 'start' }); const start = await host.next('start'); await guest.next('start');
  assert.equal(start.players.find(p => p.id === hs.id).loadout, 'recon');
  guest.send({ type: 'loadout', loadout: 'balanced' });
  assert.equal((await guest.next('error')).code, 'loadout_locked');
});

test('wire actions and pose metadata keep accepted loadouts and never accept guest component claims', async t => {
  const { host, guest, gs, start } = await flight(t);
  guest.send({ type: 'pose', runId: start.runId, seq: 0,
    player: pose({ aircraft: 'b2', loadout: 'strike', systems: createAircraftSystems('b2'),
      controlInput: { roll: -.4, pitch: .7, yaw: .1 } }) });
  const remote = await host.next('pose');
  assert.equal(remote.player.aircraft, 'f16'); assert.equal(remote.player.loadout, 'intercept');
  assert.equal(remote.player.systems, undefined);
  assert.deepEqual(remote.player.controlInput, { roll: -.4, pitch: .7, yaw: .1 });
  for (const [seq, name] of ['flare', 'chaff', 'ecm'].entries()) {
    guest.send({ type: 'action', runId: start.runId, lifeId: 1, seq,
      action: { name, damage: 99999, inventory: 999, systems: createAircraftSystems('b2') } });
    const command = await host.next('action');
    assert.deepEqual(command.action, { name }); assert.equal(command.playerId, gs.id);
    assert.equal(command.player.loadout, 'intercept'); assert.equal(command.player.systems, undefined);
  }
});

test('authoritative component snapshots retain accepted identities and bounded capacities', async t => {
  const { host, guest, hs, gs, start } = await flight(t);
  const participants = start.players.map(p => ({ id: p.id, aircraft: 'b767', lifeId: 1,
    alive: true, health: 100, livesRemaining: null, kills: 0, deaths: 0, damageId: 0,
    pose: pose({ id: 'invented', aircraft: 'b767', loadout: 'recon', systems: {
      ...createAircraftSystems('f18'), loadout: 'recon', flares: 10000,
      components: { engine: .4, controls: .9, radar: .8, gear: 1 },
    } }) }));
  host.send({ type: 'world', runId: start.runId, seq: 0, snapshot: { time: 10, status: 'flying', participants,
    battlefield: { stage: 'counterattack', carrierHealth: 80 }, boss: { phase: 'approach' } } });
  const world = await guest.next('world'), hp = world.snapshot.participants.find(p => p.id === hs.id), gp = world.snapshot.participants.find(p => p.id === gs.id);
  assert.equal(hp.pose.id, hs.id); assert.equal(hp.pose.aircraft, 'f18');
  assert.equal(hp.pose.systems.loadout, 'strike'); assert.equal(gp.pose.systems.loadout, 'intercept');
  assert.equal(gp.pose.systems.flares, countermeasureProfile('f16').flares);
  assert.equal(hp.pose.systems.components.engine, .4, 'authoritative damage survives canonicalization');
  assert.equal(world.snapshot.battlefield.stage, 'counterattack');
});

test('browser transport sends loadout choices and explicit defenses through a real room', async t => {
  const { url } = await setup(t), previous = globalThis.WebSocket;
  globalThis.WebSocket = WebSocket;
  const actions = [], host = new SquadronClient({ url, onAction: action => actions.push(action) }), guest = new SquadronClient({ url });
  t.after(() => { host.leave(false); guest.leave(false); globalThis.WebSocket = previous; });
  assert.equal(await host.create('Lead', 'arena-islands', { mode: 'freeflight', aircraft: 'f18', loadout: 'strike' }), true);
  assert.equal(await guest.join(host.code, 'Wing', { aircraft: 'f16', loadout: 'intercept' }), true);
  assert.equal(host.loadout, 'strike'); assert.equal(guest.loadout, 'intercept');
  assert.equal(guest.setLoadout({ aircraft: 'f16', loadout: 'recon' }), true);
  await until(() => host.roster.find(p => p.id === guest.id)?.loadout === 'recon');
  guest.ready(); await until(() => host.roster.length === 2 && host.roster.every(p => p.ready));
  host.start(); await until(() => guest.roomState === 'flying');
  guest.sendPose(pose({ controlInput: { roll: 10, pitch: .4, yaw: 0 } }));
  await until(() => host.samplePlayers().length === 1);
  assert.equal(host.samplePlayers()[0].controlInput.roll, 1);
  assert.equal(guest.sendAction('flare'), true); assert.equal(guest.sendAction('chaff'), true); assert.equal(guest.sendAction('ecm'), true);
  await until(() => actions.length === 3);
  assert.deepEqual(actions.map(a => a.action), ['flare', 'chaff', 'ecm']);
});

test('a busy carrier boss with four pilots stays inside relay budgets and reaches every guest', async t => {
  const { connect } = await setup(t), host = await connect(), guests = [];
  host.send({ type: 'create', missionId: 'op-undertow', config: { mode: 'squadron', lives: 3 }, aircraft: 'f18' });
  const hs = await host.next('session');
  for (let index = 0; index < 3; index++) {
    const guest = await connect(); guests.push(guest);
    guest.send({ type: 'join', code: hs.code, aircraft: 'f18' }); await guest.next('session');
    guest.send({ type: 'ready', ready: true });
  }
  await host.next('roster', message => message.players.length === 4 && message.players.every(p => p.ready));
  host.send({ type: 'start' }); const start = await host.next('start');
  await Promise.all(guests.map(guest => guest.next('start')));
  const sim = new FlightSimulation(structuredClone(OPERATIONS.find(operation => operation.id === start.missionId)));
  sim.configureMultiplayer({ ...start, playerId: hs.id });
  const boss = sim.bosses[0]; boss.attackTimer = 10000;
  for (let index = 0; index < 6; index++) {
    boss.launchTimer = 0; sim.time += .05; advanceBosses(sim, .05);
  }
  assert.equal(sim.enemies.length, 6);
  const participants = [...sim.participants.values()];
  for (let index = 0; index < 180; index++) {
    sim._enemyMissile(sim.targets[index % sim.targets.length], participants[index % 4].pose, index % 2 ? 'radar' : 'heat');
  }
  for (let index = 0; index < 60; index++) sim._effect(index % 2 ? 'smoke' : 'explosion', index * 5, 3100, index * 13, 42, 5);
  const authoritativeMissiles = sim.projectiles.length, authoritativeEffects = sim.effects.length;
  const snapshot = sim.getSnapshot(), message = { type: 'world', runId: start.runId, seq: 0, snapshot };
  const nodeCount = value => 1 + (value && typeof value === 'object' ? Object.values(value).reduce((sum, child) => sum + nodeCount(child), 0) : 0);
  assert.ok(Buffer.byteLength(JSON.stringify(message)) < 64 * 1024, 'the actual encoded message fits the 64 KiB limit');
  assert.ok(nodeCount(snapshot) <= 6000, 'the entire world fits the existing structural limit');
  assert.equal(sim.projectiles.length, authoritativeMissiles, 'publishing never drops authoritative missiles');
  assert.equal(sim.effects.length, authoritativeEffects, 'publishing never drops authoritative effects');
  assert.equal(snapshot.participants.length, 4); assert.equal(snapshot.enemies.length, 6);
  assert.equal(snapshot.targets.filter(target => target.bossId === boss.id).length, boss.components.length);
  assert.deepEqual(snapshot.bosses, sim.bosses); assert.deepEqual(snapshot.bossState, sim.bossState);
  assert.ok(snapshot.projectiles.length > 0, 'active threats remain visible');
  host.send(message);
  const worlds = await Promise.all(guests.map(guest => guest.next('world')));
  for (const world of worlds) {
    assert.equal(world.snapshot.participants.length, 4);
    assert.equal(world.snapshot.bosses[0].escortReserve, 0);
    assert.equal(world.snapshot.bossState.stage, 'engage');
    assert.equal(world.snapshot.targets.length, sim.targets.length);
  }
});

test('four-pilot crisis clocks, airborne missiles and lasting aftermath cross the real relay together', async t => {
  const { connect } = await setup(t), host = await connect(), guests = [];
  host.send({ type: 'create', missionId: 'crisis-last-horizon', config: { mode: 'squadron', lives: 3 }, aircraft: 'f16' });
  const hs = await host.next('session');
  for (let index = 0; index < 3; index++) {
    const guest = await connect(); guests.push(guest);
    guest.send({ type: 'join', code: hs.code, aircraft: 'f18' }); await guest.next('session');
    guest.send({ type: 'ready', ready: true });
  }
  await host.next('roster', message => message.players.length === 4 && message.players.every(p => p.ready));
  host.send({ type: 'start' }); const start = await host.next('start');
  await Promise.all(guests.map(guest => guest.next('start')));
  const mission = structuredClone(OPERATIONS.find(operation => operation.id === start.missionId));
  const sim = new FlightSimulation(mission); sim.configureMultiplayer({ ...start, playerId: hs.id });
  sim.targets.find(target => target.id === 'lh-power').health = 0;
  // Exercise the actual director, then retain its active missiles and earlier
  // impact while filling the snapshot with ordinary battle cosmetics.
  for (let step = 0; step < 3300; step++) { sim.time += .1; advanceCrisis(sim, .1); }
  const aftermath = sim.effects.find(effect => effect.type === 'nuclear');
  assert.ok(aftermath); aftermath.age = 45;
  assert.equal(sim.crisisState.counts.detonated, 2);
  assert.equal(sim.crisisState.launches.filter(launch => launch.status === 'in-flight').length, 2);
  for (let index = 0; index < 120; index++) {
    sim._enemyMissile(sim.targets[0], [...sim.participants.values()][index % 4].pose);
    sim._effect('smoke', index * 25, 1600, index * 20, 70, 5);
  }
  const snapshot = sim.getSnapshot(), message = { type: 'world', runId: start.runId, seq: 0, snapshot };
  assert.ok(Buffer.byteLength(JSON.stringify(message)) < 64 * 1024);
  assert.equal(snapshot.effects.find(effect => effect.type === 'nuclear').age, 45, 'aftermath survives cosmetic trimming');
  host.send(message);
  for (const world of await Promise.all(guests.map(guest => guest.next('world')))) {
    assert.deepEqual(world.snapshot.crisisState, snapshot.crisisState);
    assert.equal(world.snapshot.participants.length, 4);
    assert.equal(world.snapshot.targets.filter(target => target.crisisMissile && target.alive).length, 2);
    assert.equal(world.snapshot.effects.find(effect => effect.type === 'nuclear').age, 45);
    const replica = new FlightSimulation(structuredClone(mission)); replica.worldAuthority = false;
    replica.applySnapshot(world.snapshot);
    assert.equal(replica.crisisState.alert.title, snapshot.crisisState.alert.title);
    assert.equal(replica.effects.find(effect => effect.type === 'nuclear').burst, 'surface');
  }
});
