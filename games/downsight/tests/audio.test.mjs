import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RangeAudio, createNoiseBuffer, scheduleAudioPlan} from '../public/audio.mjs';
import {WEAPONS, getWeapon} from '../public/content.mjs';
import {createShotPlan} from '../public/audio-profiles.mjs';

// A small Web Audio contract double, not a DSP substitute. Real PCM rendering is
// covered by audio-qa.html in a browser with OfflineAudioContext.
class Param {
  constructor(value = 0) { this.value = value; this.events = []; }
  record(method, value, time) {
    assert.ok(Number.isFinite(value), `${method}: finite parameter`);
    assert.ok(Number.isFinite(time) && time >= 0, `${method}: valid audio time`);
    if (method === 'exponentialRampToValueAtTime') assert.ok(value > 0, 'exponential endpoint must be positive');
    this.events.push({method, value, time}); this.value = value; return this;
  }
  setValueAtTime(value, time) { return this.record('setValueAtTime', value, time); }
  linearRampToValueAtTime(value, time) { return this.record('linearRampToValueAtTime', value, time); }
  exponentialRampToValueAtTime(value, time) { return this.record('exponentialRampToValueAtTime', value, time); }
  setTargetAtTime(value, time, constant) { assert.ok(constant > 0); return this.record('setTargetAtTime', value, time); }
  cancelScheduledValues(time) { assert.ok(Number.isFinite(time)); return this; }
  cancelAndHoldAtTime(time) { assert.ok(Number.isFinite(time)); return this; }
}

class Node {
  constructor(context, kind) {
    this.context = context; this.kind = kind; this.connections = new Set(); this.disconnected = false;
    for (const key of ['gain', 'frequency', 'Q', 'pan', 'delayTime', 'threshold', 'knee', 'ratio', 'attack', 'release', 'detune', 'playbackRate']) this[key] = new Param(key === 'gain' || key === 'playbackRate' ? 1 : 0);
    context.nodes.push(this);
  }
  connect(destination) { this.connections.add(destination); this.disconnected = false; return destination; }
  disconnect() { this.connections.clear(); this.disconnected = true; }
  start(at = 0, offset = 0) {
    assert.ok(Number.isFinite(at) && at >= 0); assert.ok(Number.isFinite(offset) && offset >= 0);
    if (this.buffer) assert.ok(offset < this.buffer.duration, 'noise offset stays inside buffer');
    this.startedAt = at; this.offset = offset;
  }
  stop(at = 0) {
    assert.ok(Number.isFinite(at) && at >= 0);
    this.stoppedAt = at;
    if (at <= this.context.currentTime) this.end();
  }
  end() { if (!this.ended) { this.ended = true; this.onended?.(); } }
}

class AudioContextDouble {
  constructor({failGain = false, deferredResume = false} = {}) {
    this.nodes = []; this.currentTime = 0; this.sampleRate = 24000; this.state = 'suspended';
    this.destination = new Node(this, 'destination'); this.failGain = failGain; this.deferredResume = deferredResume;
  }
  createGain() { if (this.failGain) throw new Error('graph construction failed'); return new Node(this, 'gain'); }
  createBufferSource() { return new Node(this, 'buffer-source'); }
  createOscillator() { return new Node(this, 'oscillator'); }
  createBiquadFilter() { return new Node(this, 'filter'); }
  createStereoPanner() { return new Node(this, 'panner'); }
  createDynamicsCompressor() { return new Node(this, 'compressor'); }
  createDelay() { return new Node(this, 'delay'); }
  createWaveShaper() { return new Node(this, 'waveshaper'); }
  createBuffer(channels, length, sampleRate) {
    const data = Array.from({length: channels}, () => new Float32Array(Math.ceil(length)));
    return {numberOfChannels: channels, length: Math.ceil(length), sampleRate, duration: Math.ceil(length) / sampleRate, getChannelData: n => data[n], copyToChannel: (values, channel, offset = 0) => data[channel].set(values, offset)};
  }
  resume() {
    if (this.deferredResume) return new Promise(resolve => { this.completeResume = () => { this.state = 'running'; resolve(); }; });
    this.state = 'running'; return Promise.resolve();
  }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  finishSources() { for (const node of this.nodes) if (['buffer-source', 'oscillator'].includes(node.kind) && !node.loop) node.end(); }
}

const audioWith = (settings = {}, context = new AudioContextDouble()) => ({audio: new RangeAudio(settings, {contextFactory: () => context}), context});
const microtasks = async () => { await Promise.resolve(); await Promise.resolve(); };

test('audio remains silent until unlocked and after pause or disposal', async () => {
  const {audio, context} = audioWith();
  assert.equal(audio.shot(getWeapon('m1911')), false);
  assert.equal(await audio.unlock(), true);
  assert.equal(context.state, 'running');
  assert.equal(audio.shot(getWeapon('m1911')), true);
  assert.ok(audio.snapshot.sources > 0);
  audio.setActive(false);
  await microtasks();
  assert.equal(audio.snapshot.sources, 0);
  assert.equal(audio.snapshot.voices, 0);
  assert.equal(context.state, 'suspended');
  assert.equal(audio.shot(getWeapon('m1911')), false);
  audio.dispose(); audio.dispose();
  assert.equal(context.state, 'closed');
  assert.equal(await audio.unlock(), false);
});

test('a failed context or graph initialization can be retried', async () => {
  const bad = new AudioContextDouble({failGain: true}), good = new AudioContextDouble();
  let attempts = 0;
  const audio = new RangeAudio({}, {contextFactory: () => ++attempts === 1 ? bad : good});
  assert.equal(await audio.unlock(), false);
  assert.equal(await audio.unlock(), true);
  assert.equal(attempts, 2);
  assert.equal(bad.state, 'closed', 'partially initialized audio context must be released');
  assert.equal(audio.shot(getWeapon('cz457')), true);
  audio.dispose();
});

test('a pending unlock cannot resume audio after the game pauses', async () => {
  const context = new AudioContextDouble({deferredResume: true});
  const {audio} = audioWith({}, context);
  const unlocking = audio.unlock();
  audio.setActive(false);
  context.completeResume();
  await unlocking; await microtasks();
  assert.equal(audio.snapshot.active, false);
  assert.equal(context.state, 'suspended');
  assert.equal(audio.shot(getWeapon('m249')), false);
  audio.dispose();
});

test('all fifteen weapon IDs route through the runtime and retain their identity', async () => {
  const {audio} = audioWith(); await audio.unlock();
  for (const weapon of WEAPONS) {
    assert.equal(audio.shot(weapon), true, weapon.id);
    assert.equal(audio.snapshot.lastWeaponId, weapon.id);
  }
  assert.equal(audio.snapshot.playedShots, WEAPONS.length);
  assert.equal(audio.shot({id: 'unconfigured-new-gun'}), false, 'missing profiles must not silently share a generic shot');
  audio.dispose();
});

test('mechanical events use the selected weapon and are kept separate from shots', async () => {
  const {audio} = audioWith(); await audio.unlock();
  for (const [id, action] of [['remington870', 'cycle'], ['garand', 'clip'], ['brown-bess', 'ram'], ['red-ryder', 'dryfire'], ['glock22', 'load']]) {
    assert.equal(audio.mechanical(action, getWeapon(id)), true, `${id}/${action}`);
    assert.equal(audio.snapshot.lastWeaponId, id);
    assert.equal(audio.snapshot.lastAction, action);
  }
  assert.equal(audio.snapshot.playedShots, 0);
  assert.equal(audio.snapshot.playedMechanical, 5);
  audio.dispose();
});

test('automatic fire and NPC activity remain inside whole-voice and source budgets', async () => {
  const {audio, context} = audioWith(); await audio.unlock();
  for (let i = 0; i < 220; i++) {
    const weapon = getWeapon(i % 3 === 0 ? 'barrett' : 'm249');
    audio.shot(weapon, {npc: i % 4 === 0, distance: i % 4 === 0 ? 15 : 0});
    const state = audio.snapshot;
    assert.ok(state.voices <= state.maxVoices, `voice cap at shot ${i}`);
    assert.ok(state.sources <= state.maxSources, `source cap at shot ${i}`);
    assert.ok(state.sources > 0 && state.voices > 0);
  }
  context.finishSources();
  assert.equal(audio.snapshot.sources, 0);
  assert.equal(audio.snapshot.voices, 0);
  audio.dispose();
});

test('NPC fire cannot cut off a full set of local voices, while local fire can replace NPCs', async () => {
  const {audio, context} = audioWith({ambientVolume: .4}); await audio.unlock();
  const heavy = getWeapon('barrett');
  for (let i=0;i<24;i++) audio.shot(heavy);
  const before = audio.snapshot;
  assert.equal(audio.shot(heavy,{npc:true,distance:4}),false);
  assert.equal(audio.snapshot.playedShots,before.playedShots);
  assert.equal(audio.snapshot.sources,before.sources);
  context.finishSources();
  for(let i=0;i<24;i++)audio.shot(heavy,{npc:true,distance:4});
  assert.equal(audio.shot(heavy),true);
  assert.equal(audio.snapshot.lastWeaponId,heavy.id);
  assert.ok(audio.snapshot.sources<=audio.snapshot.maxSources);
  audio.dispose();
});

test('muting other shooters does not disable the player weapon or mechanical feedback', async () => {
  const {audio} = audioWith({volume: .6, ambientVolume: 0}); await audio.unlock();
  assert.equal(audio.shot(getWeapon('barrett'), {npc: true, distance: 8}), false);
  assert.equal(audio.shot(getWeapon('barrett')), true);
  assert.equal(audio.mechanical('cycle', getWeapon('boys')), true);
  audio.updateSettings({ambientVolume: .4});
  assert.equal(audio.shot(getWeapon('m249'), {npc: true, distance: 8}), true);
  audio.dispose();
});

test('rack previews do not activate gameplay and can be cancelled immediately', async () => {
  const {audio} = audioWith();
  assert.equal(await audio.preview(getWeapon('remington870'), {action: 'shot'}), true);
  assert.equal(audio.snapshot.active, false);
  assert.equal(audio.snapshot.previewing, true);
  assert.equal(audio.shot(getWeapon('remington870')), false);
  assert.equal(audio.mechanical('cycle', getWeapon('remington870')), false);
  audio.stopPreview();
  assert.equal(audio.snapshot.sources, 0);
  assert.equal(audio.snapshot.previewing, false);
  assert.equal(await audio.preview(getWeapon('brown-bess'), {action: 'prime'}), true);
  audio.dispose();
  assert.equal(audio.snapshot.sources, 0);
});

test('document visibility stops active sounds and resumes only an active range', async () => {
  const previous = globalThis.document;
  const documentDouble = new EventTarget(); documentDouble.hidden = false; globalThis.document = documentDouble;
  const {audio, context} = audioWith();
  try {
    await audio.unlock(); audio.shot(getWeapon('boys'));
    documentDouble.hidden = true; documentDouble.dispatchEvent(new Event('visibilitychange')); await microtasks();
    assert.equal(audio.snapshot.sources, 0); assert.equal(context.state, 'suspended');
    assert.equal(audio.shot(getWeapon('m249')), false);
    documentDouble.hidden = false; documentDouble.dispatchEvent(new Event('visibilitychange')); await microtasks();
    assert.equal(context.state, 'running');
    audio.setActive(false);
    documentDouble.hidden = true; documentDouble.dispatchEvent(new Event('visibilitychange'));
    documentDouble.hidden = false; documentDouble.dispatchEvent(new Event('visibilitychange')); await microtasks();
    assert.equal(context.state, 'suspended');
  } finally { audio.dispose(); if (previous === undefined) delete globalThis.document; else globalThis.document = previous; }
});

test('noise seeds reproduce the source while different seeds produce variation', () => {
  const context = new AudioContextDouble();
  const a = createNoiseBuffer(context, 123), b = createNoiseBuffer(context, 123), c = createNoiseBuffer(context, 456);
  assert.deepEqual(a.getChannelData(0), b.getChannelData(0));
  assert.notDeepEqual(a.getChannelData(0), c.getChannelData(0));
  assert.ok(a.getChannelData(0).some(value => value !== 0));
  assert.ok(a.getChannelData(0).every(Number.isFinite));
});

test('plan rendering schedules finite parameters and supports idempotent cancellation', () => {
  const context = new AudioContextDouble(), noise = createNoiseBuffer(context, 7);
  for (const weapon of WEAPONS) {
    const plan = createShotPlan(weapon);
    const handle = scheduleAudioPlan(context, context.destination, plan, {at: .1, noiseBuffer: noise});
    assert.equal(handle.sources.length, plan.layers.length, weapon.id);
    assert.ok(handle.duration > 0 && Number.isFinite(handle.duration));
    handle.stop(); handle.stop(); handle.disconnect(); handle.disconnect();
    assert.ok(handle.sources.every(source => source.disconnected), weapon.id);
  }
});
