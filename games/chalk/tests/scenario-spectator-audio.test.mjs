import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio } from '../public/audio.mjs';

const param = () => ({ value: 0, setTargetAtTime(value) { this.value = value; } });
function fixture(change = {}) {
  const audio = new GameAudio(), listeners = [], delivered = [], voices = [], armorListeners = [];
  audio.context = { currentTime: 20 }; audio.scene = 'mission'; audio._ready = () => true;
  audio.hearingFilter = { frequency: param() }; audio.hearingGain = { gain: param() };
  // Keep real listener selection, arrival timing/cancellation, spatial math,
  // flash hearing and aftermath; omit only the browser's audio-node creation.
  audio._ambience = (_state, listener) => listeners.push(listener);
  audio._voice = options => voices.push(options);
  audio._event = (event, listener, state) => delivered.push({ event, listener, spatial: audio._spatial(event, listener, state.world) });
  audio._armorAmbience = (_state, listener) => armorListeners.push(listener);
  audio._diagnostics = () => {};
  const blue = { id: 1, x: 100, y: 100, hp: 12, maxHp: 100, alive: true, team: 'squad', flashStartedAt: 20, flashUntil: 24, flashStrength: 1 };
  const red = { id: 9, x: 1800, y: 900, hp: 70, maxHp: 100, alive: true, team: 'enemy' };
  const state = { seed: 72, missionIndex: 1, time: 20, status: 'playing', playerId: blue.id,
    scenario: true, scenarioConfig: { playMode: 'spectate' }, spectatorView: true, spectatorOmniscient: true,
    spectatorTarget: { ...red }, squad: [blue], enemies: [red], allies: [], vehicles: [], radio: [],
    stats: { shots: 0 }, soundEvents: [], world: { width: 4000, height: 3000, buildings: [], roads: [] }, ...change };
  return { audio, state, blue, red, listeners, delivered, voices, armorListeners,
    advance(seconds = .05) { audio.context.currentTime += seconds; state.time += seconds; } };
}

test('observer follow uses its selected position without inheriting soldier ownership, injuries or flash hearing', () => {
  const { audio, state, red, listeners, voices } = fixture(), before = JSON.stringify(state);
  audio.tick(state, .016);
  const listener = listeners.at(-1);
  assert.equal(listener.x, red.x); assert.equal(listener.y, red.y);
  assert.equal(listener.id, `observer:follow:${red.id}`);
  for (const field of ['hp', 'flashUntil', 'flashStartedAt', 'vehicleId']) assert.equal(listener[field], undefined);
  assert.equal(audio.lastHealth, null);
  assert.equal(audio.hearingFilter.frequency.value, 20000); assert.equal(audio.hearingGain.gain.value, 1);
  assert.equal(voices.some(voice => voice.kind === 'flash-ringing'), false);
  assert.equal(JSON.stringify(state), before, 'audio never transfers actor ownership or changes simulation data');
});

test('free and vehicle observer listeners use their camera point with no synthetic own-shot fallback', () => {
  const { audio, state, listeners } = fixture();
  let shots = 0; audio._shot = () => shots++;
  delete state.soundEvents;
  audio.tick(state, .016, { observerListener: { id: 'free', x: 2300, y: 1200, hp: 0, vehicleId: 17, flashStrength: 1, flashUntil: 99 } });
  assert.deepEqual(listeners.at(-1), { id: 'observer:free', observer: true, alive: true, x: 2300, y: 1200 });
  state.stats.shots += 3; state.time += .1;
  audio.tick(state, .1, { observerListener: { id: 'free', x: 2400, y: 1250 } });
  assert.equal(shots, 0, 'battle shot statistics cannot make the camera fire a weapon');
  const spatial = audio._spatial({ type: 'shot', x: 2600, y: 1250 }, listeners.at(-1), state.world);
  assert.equal(spatial.d, 200); assert.equal(spatial.pan, 200 / 390);
  state.time += .1;
  audio.tick(state, .1, { observerListener: { id: 'follow:vehicle:17', x: 2800, y: 1500, hp: 400, vehicleId: 17 } });
  assert.equal(listeners.at(-1).id, 'observer:follow:vehicle:17');
  assert.equal(listeners.at(-1).hp, undefined); assert.equal(listeners.at(-1).vehicleId, undefined);
});

test('normal and online player audio ignore observer overrides and retain actual flash hearing', () => {
  for (const change of [{ spectatorView: false }, { scenarioConfig: { playMode: 'solo' } }, { coop: true }]) {
    const { audio, state, blue, listeners, voices } = fixture(change);
    audio.tick(state, .016, { observerListener: { id: 'free', x: 3000, y: 2000 } });
    assert.equal(listeners.at(-1), blue);
    assert.equal(audio.lastPlayerId, blue.id);
    assert.ok(audio.hearingFilter.frequency.value < 2000);
    assert.ok(voices.some(voice => voice.kind === 'flash-ringing'));
  }
});

test('an explicitly authorized online observer listens at the camera while a living civilian retains their own body hearing', () => {
  const online = { coop: true, networkObserver: true, participantRole: 'spectator', role: 'spectator',
    playerId: null, scenarioConfig: { playMode: 'versus' } };
  const observer = fixture(online);
  observer.audio.tick(observer.state, .016, { observerListener: { id: 'free', x: 1600, y: 1200 } });
  assert.deepEqual(observer.listeners.at(-1), { id: 'observer:free', observer: true, alive: true, x: 1600, y: 1200 });
  assert.equal(observer.audio.lastHealth, null);
  const civilian = { id: 90, team: 'civilian', x: 900, y: 600, alive: true, downed: true,
    hp: 0, maxHp: 45, flashStartedAt: 20, flashUntil: 24, flashStrength: 1 };
  const embodied = fixture({ ...online, participantRole: 'civilian', role: 'civilian', playerId: civilian.id,
    spectatorView: false, spectatorOmniscient: false, civilianObserverView: true, civilianObserver: civilian, civilians: [civilian] });
  embodied.audio.tick(embodied.state, .016, { observerListener: { id: 'free', x: 3000, y: 2000 } });
  assert.equal(embodied.listeners.at(-1), civilian);
  assert.ok(embodied.audio.hearingFilter.frequency.value < 2000);
  assert.equal(embodied.state.playerId, civilian.id);
});

test('observer target or mode switches cancel old arrivals without replaying the event ring; continuous pan keeps its listener identity', () => {
  const { audio, state, advance } = fixture();
  state.soundEvents = [{ id: 1, type: 'shot', actorId: 20, team: 'enemy', weapon: 'rifle', x: 3500, y: 900, sourceTime: 20 }];
  audio.tick(state, .016, { observerListener: { id: 'follow:9', x: 1800, y: 900 } });
  assert.equal(audio.pendingArrivals.length, 1);
  advance(); audio.tick(state, .05, { observerListener: { id: 'follow:1', x: 100, y: 100 } });
  assert.equal(audio.pendingArrivals.length, 0); assert.equal(audio.lastEventId, 1);
  assert.equal(audio.propagationStats.cancelled, 1);
  advance(); audio.tick(state, .05, { observerListener: { id: 'free', x: 1000, y: 1000 } });
  advance(); state.soundEvents.push({ id: 2, type: 'shot', actorId: 20, team: 'enemy', weapon: 'rifle', x: 3500, y: 1000, sourceTime: state.time });
  audio.tick(state, .05, { observerListener: { id: 'free', x: 1000, y: 1000 } });
  assert.equal(audio.pendingArrivals.length, 1);
  const cancelled = audio.propagationStats.cancelled;
  advance(); audio.tick(state, .05, { observerListener: { id: 'free', x: 1040, y: 1000 } });
  assert.equal(audio.propagationStats.cancelled, cancelled);
  assert.equal(audio.pendingArrivals[0].listenerId, 'observer:free');
  assert.equal(audio.lastEventId, 2);
});

test('invalid observer coordinates fall back to a finite selected or map-center point', () => {
  const { audio, state, red, listeners } = fixture();
  audio.tick(state, .016, { observerListener: { id: 'free', x: NaN, y: Infinity } });
  assert.equal(listeners.at(-1).x, red.x); assert.equal(listeners.at(-1).y, red.y);
  state.spectatorTarget = null; state.time += .1;
  audio.tick(state, .1, { observerListener: { id: 'free', x: Infinity, y: NaN } });
  assert.equal(listeners.at(-1).x, 2000); assert.equal(listeners.at(-1).y, 1500);
});

test('terminal tank aftermath retains the last observer camera point without treating a vehicle as an injured soldier', () => {
  const { audio, state, delivered, armorListeners } = fixture();
  audio.tick(state, .016, { observerListener: { id: 'free', x: 2200, y: 1400 } });
  state.status = 'lost';
  state.vehicles = [{ id: 17, kind: 'tank', x: 2200, y: 1400, hp: 0, wreck: true, ammo: { cannon: 1, mg: 0 }, tankDamage: { fire: 'cookoff' } }];
  state.soundEvents = [{ id: 1, type: 'tank_damage', tankEventType: 'cookoff-started', vehicleId: 17, x: 2200, y: 1400, sourceTime: state.time }];
  const before = JSON.stringify(state);
  assert.equal(audio.finishTankDestruction(state), true);
  assert.equal(audio.tankAftermath.playerId, 'observer:free');
  assert.equal(delivered[0].spatial.d, 0);
  audio.context.currentTime += .25; assert.equal(audio.tickTankAftermath(state, .25), true);
  audio.context.currentTime += .25; assert.equal(audio.tickTankAftermath(state, .25), true);
  assert.equal(armorListeners.at(-1).x, 2200); assert.equal(armorListeners.at(-1).y, 1400);
  assert.equal(delivered.at(-1).event.tankEventType, 'cookoff-burst');
  assert.equal(delivered.at(-1).listener.hp, undefined);
  assert.equal(JSON.stringify(state), before);
});
