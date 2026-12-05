import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RangeAudio, RecordedSampleBank, createNoiseBuffer, createOutputStage, scheduleAudioPlan} from '../public/audio.mjs';
import {WEAPONS, getWeapon} from '../public/content.mjs';
import {createShotPlan} from '../public/audio-profiles.mjs';
import {RANGE_ACOUSTICS} from '../public/audio-environments.mjs';
import {resolveTargetImpact,createTargetDamage} from '../public/target-response.mjs';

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
  createConvolver() { return new Node(this, 'convolver'); }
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

test('all weapon IDs route through the runtime and retain their identity', async () => {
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

test('rack report auditions retain the complete landscape return after their source ends',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});const {audio,context}=audioWith({reverbVolume:.35});
  try{
    assert.ok(await audio.preview(getWeapon('barrett'),{action:'shot'}));
    const duration=createShotPlan('barrett').duration,banks=Object.values(audio.channels.shot.banks);
    context.finishSources();assert.equal(audio.snapshot.sources,0);
    t.mock.timers.tick(Math.ceil((duration+1.06)*1000));
    assert.equal(audio.snapshot.previewing,true,'the old one-second cutoff truncated the outdoor return');
    assert.equal(context.state,'running');assert.ok(banks.every(bank=>!bank.output.disconnected),'bank history was cleared while the report still echoes');
    t.mock.timers.tick(Math.ceil((RANGE_ACOUSTICS.openDuration+.13-1.06)*1000));
    assert.equal(audio.snapshot.previewing,false);assert.equal(context.state,'suspended');
    assert.ok(await audio.preview(getWeapon('barrett'),{action:'cycle'}));
    t.mock.timers.tick(2200);assert.equal(audio.snapshot.previewing,false,'close handling should not keep the long report audition window');
  }finally{audio.dispose();t.mock.timers.reset();}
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

test('listener movement uses actual shelter limits without allocating new audio nodes', async () => {
  const {audio, context} = audioWith(); await audio.unlock();
  const count = context.nodes.length;
  assert.equal(context.nodes.filter(node => node.kind === 'convolver').length, 8);
  assert.equal(audio.snapshot.environment.kind, 'covered-line');
  for (let i = 0; i < 600; i++) audio.setListener({x: 0, y: 1.65, z: 3.5 + i / 150, yaw: i / 50});
  assert.equal(audio.snapshot.environment.kind, 'open-apron');
  assert.equal(context.nodes.length, count, 'walking and turning may change parameters, not build graphs');
  audio.dispose();
});

test('each muted category stops its old voices and gates both direct and stored reflections', async () => {
  for (const [setting, category, play] of [
    ['shotVolume', 'shot', audio => audio.shot(getWeapon('barrett'))],
    ['handlingVolume', 'handling', audio => audio.mechanical('cycle', getWeapon('boys'))],
    ['impactVolume', 'impact', audio => audio.impact('steel', 40, 10)],
    ['ambientVolume', 'npc', audio => audio.shot(getWeapon('m249'), {npc: true, distance: 10})],
  ]) {
    const {audio} = audioWith(); await audio.unlock();
    assert.equal(play(audio), true, setting);
    const oldBanks = Object.values(audio.channels[category].banks);
    audio.updateSettings({[setting]: 0});
    assert.equal(audio.channels[category].output.gain.value, 0);
    assert.ok(oldBanks.flatMap(bank => bank.nodes).every(node => node.disconnected), `${setting} clears stored impulse history`);
    assert.ok([...audio.voices].every(voice => voice.category !== category));
    assert.equal(play(audio), false, `${setting} prevents new muted voices`);
    assert.ok(Object.values(audio.channels[category].banks).every(bank => bank.input.gain.value === 0));
    audio.updateSettings({[setting]: .5});
    assert.equal(audio.snapshot.sources, 0, 'unmuting cannot resurrect a previous source');
    assert.equal(play(audio), true);
    audio.dispose();
  }
});

test('muting one mix bus retains other audio categories and no echo bypasses master', async () => {
  const {audio} = audioWith(); await audio.unlock();
  audio.shot(getWeapon('barrett'));
  audio.shot(getWeapon('m249'), {npc: true, distance: 10});
  audio.mechanical('cycle', getWeapon('remington700'));
  audio.updateSettings({ambientVolume: 0});
  assert.ok([...audio.voices].some(voice => voice.category === 'shot'));
  assert.ok([...audio.voices].some(voice => voice.category === 'handling'));
  assert.ok([...audio.voices].every(voice => voice.category !== 'npc'));
  audio.updateSettings({volume: 0});
  assert.equal(audio.master.gain.value, 0);
  assert.equal(audio.snapshot.voices, 0);
  assert.equal(audio.snapshot.sources, 0);
  audio.updateSettings({volume: .65});
  assert.equal(audio.snapshot.sources, 0);
  audio.dispose();
});

test('ambience and neighbors are independent and preview cannot start the wind bed', async () => {
  const {audio} = audioWith({ambienceVolume: .5, ambientVolume: 0});
  await audio.preview(getWeapon('cz457'));
  assert.equal(audio.windGain.gain.value, 0);
  audio.stopPreview(); await audio.unlock();
  assert.ok(audio.windGain.gain.value > 0);
  assert.equal(audio.shot(getWeapon('ruger-1022'), {npc: true}), false);
  audio.updateSettings({ambienceVolume: 0, ambientVolume: .4});
  assert.equal(audio.windGain.gain.value, 0);
  assert.equal(audio.shot(getWeapon('ruger-1022'), {npc: true}), true);
  audio.dispose();
});

test('world sound directions turn with the listener and propagation uses source distance', async () => {
  const {audio, context} = audioWith(); await audio.unlock();
  audio.setListener({x: 0, y: 1.65, z: 3.5, yaw: 0});
  audio.shot(getWeapon('m1911'), {npc: true, position: {x: 10, y: 1.65, z: 3.5}});
  assert.ok(audio.snapshot.lastSpatial.pan > .9);
  assert.equal(audio.snapshot.lastSpatial.distance, 10);
  const voice = [...audio.voices].at(-1);
  assert.ok(Math.abs(voice.handle.sources[0].startedAt - (.005 + 10 / 343)) < 1e-8);
  audio.setListener({yaw: Math.PI});
  audio.shot(getWeapon('m1911'), {npc: true, position: {x: 10, y: 1.65, z: 3.5}});
  assert.ok(audio.snapshot.lastSpatial.pan < -.9);
  audio.setListener({x: NaN, y: Infinity, z: 'broken', yaw: undefined});
  assert.ok(Object.values(audio.listener).every(Number.isFinite));
  context.finishSources(); audio.dispose();
});

test('reverb and dynamic-range settings retain bounded valid graphs and reject malformed values', async () => {
  const {audio, context} = audioWith({volume: NaN, shotVolume: Infinity, reverbVolume: NaN, dynamicRange: 'bogus'}); await audio.unlock();
  assert.equal(audio.master.gain.value, .65);
  assert.equal(audio.snapshot.dynamicRange, 'standard');
  assert.equal(audio.channels.shot.output.gain.value, 1);
  audio.shot(getWeapon('barrett'));
  audio.updateSettings({reverbVolume: 0});
  assert.ok(Object.values(audio.channels).flatMap(channel => Object.values(channel.banks)).every(bank => bank.input.gain.value === 0 && bank.output.gain.value === 0));
  assert.ok(audio.snapshot.voices > 0, 'dry reports remain audible when reverb is disabled');
  for (const mode of ['wide', 'night', 'standard']) {
    audio.updateSettings({dynamicRange: mode});
    assert.equal(audio.output.dynamicRange, mode);
    assert.ok(audio.compressor.ratio.value >= 1 && audio.compressor.ratio.value <= 20);
  }
  assert.ok(context.nodes.every(node => !node.gain || Number.isFinite(node.gain.value)));
  audio.dispose();
});

test('recorded layers replace the report while retaining the explicitly selected mechanism mix', async () => {
  const context = new AudioContextDouble(), sample = context.createBuffer(1, 12000, 24000);
  const bank = {snapshot: {loaded: 1}, load: () => Promise.resolve(), getLayer: () => ({buffer: sample, duration: .5, gain: .4, rate: 1, at: 0, proceduralGain: 0, mechanismGain: 1})};
  const audio = new RangeAudio({}, {contextFactory: () => context, sampleBank: bank}); await audio.unlock();
  assert.equal(audio.shot(getWeapon('m1911')), true);
  const voice = [...audio.voices][0], authored = createShotPlan('m1911');
  assert.equal(voice.handle.sources.length, 1 + authored.layers.filter(layer => ['mechanism','signature'].includes(layer.role)).length);
  assert.ok(voice.handle.sources.some(source => source.buffer === sample));
  assert.equal(audio.snapshot.playedRecorded, 1);
  audio.setActive(false); assert.equal(audio.snapshot.sources, 0);
  audio.dispose();
});

test('sample loading is bounded, cached, and fails over without delaying the first shot', async () => {
  const context = new AudioContextDouble(); context.decodeAudioData = async bytes => context.createBuffer(1, bytes.byteLength * 50, 24000);
  let fetching = 0, maxFetching = 0, calls = 0;
  const pending = [];
  const fetcher = async url => {
    calls++; fetching++; maxFetching = Math.max(maxFetching, fetching);
    await new Promise(resolve => pending.push(resolve)); fetching--;
    return {ok: !url.includes('missing'), arrayBuffer: async () => new ArrayBuffer(120)};
  };
  const bank = new RecordedSampleBank({one: {url: './audio/one.wav', gain: .5}, two: {url: './audio/two.wav'}, missing: {url: './audio/missing.wav'}}, {m1911: {shot: ['one'], proceduralGain: 0, mechanismGain: 0}}, {fetcher, concurrency: 2});
  const audio = new RangeAudio({}, {contextFactory: () => context, sampleBank: bank});
  assert.equal(await audio.unlock(), true);
  assert.equal(audio.shot(getWeapon('m1911')), true);
  assert.equal(audio.snapshot.playedRecorded, 0, 'network pending: immediate authored report');
  assert.equal(bank.snapshot.loading, true);
  while (bank.snapshot.loading) { pending.splice(0).forEach(resolve => resolve()); await microtasks(); await microtasks(); }
  assert.ok(maxFetching <= 2);
  assert.equal(bank.snapshot.loaded, 2); assert.equal(bank.snapshot.failed, 1);
  assert.equal(audio.shot(getWeapon('m1911')), true); assert.equal(audio.snapshot.playedRecorded, 1);
  await bank.load(context); assert.equal(calls, 3, 'no per-shot fetch or retry loop');
  audio.dispose();
});

test('the default browser fetch retains its global receiver when stored on the sample bank', async () => {
  const previous = globalThis.fetch;
  const context = new AudioContextDouble(); context.decodeAudioData = async () => context.createBuffer(1, 1200, 24000);
  let calls = 0, bank;
  try {
    globalThis.fetch = function () {
      if (this !== globalThis) throw new TypeError('Illegal invocation');
      calls++;
      return Promise.resolve({ok: true, arrayBuffer: async () => new ArrayBuffer(120)});
    };
    bank = new RecordedSampleBank({shot: {url: './audio/shot.wav'}}, {m1911: {shot: ['shot']}});
  } finally { globalThis.fetch = previous; }
  const loaded = await bank.load(context);
  assert.equal(calls, 1);
  assert.equal(loaded.loaded, 1); assert.equal(loaded.failed, 0); assert.equal(loaded.firstFailure, null);
  assert.ok(bank.getLayer('m1911', 'shot'));
  bank.dispose();
});

test('sample failures expose one bounded diagnostic without asset URLs', async () => {
  const context = new AudioContextDouble(); context.decodeAudioData = async () => null;
  const bank = new RecordedSampleBank({one: {url: './audio/one.wav'}, two: {url: './audio/two.wav'}}, {}, {fetcher: async () => { throw new TypeError('Illegal invocation https://example.test/private?token=hidden ' + 'x'.repeat(500)); }});
  const loaded = await bank.load(context);
  assert.equal(loaded.failed, 2); assert.equal(loaded.loaded, 0);
  assert.equal(loaded.firstFailure.asset, 'one');
  assert.ok(loaded.firstFailure.reason.startsWith('TypeError: Illegal invocation'));
  assert.ok(loaded.firstFailure.reason.length <= 180);
  assert.ok(!loaded.firstFailure.reason.includes('token=hidden'));
  loaded.firstFailure.reason = 'changed outside bank';
  assert.notEqual(bank.snapshot.firstFailure.reason, loaded.firstFailure.reason);
  bank.dispose();
});

test('all reflection history is discarded on pause while decoded recordings remain cached', async () => {
  const {audio} = audioWith(); await audio.unlock();
  audio.shot(getWeapon('boys'));
  const old = Object.values(audio.channels).flatMap(channel => Object.values(channel.banks)).flatMap(bank => bank.nodes);
  audio.setActive(false);
  assert.ok(old.every(node => node.disconnected));
  assert.equal(audio.snapshot.sources, 0); assert.equal(audio.snapshot.voices, 0);
  await audio.unlock();
  assert.equal(audio.snapshot.sources, 0);
  audio.dispose();
});

test('shelter fallback still initializes if convolution is unavailable', async () => {
  const context = new AudioContextDouble(); context.createConvolver = null;
  const {audio} = audioWith({}, context); assert.equal(await audio.unlock(), true);
  assert.equal(audio.shot(getWeapon('remington700')), true);
  assert.ok(context.nodes.some(node => node.kind === 'delay'));
  audio.dispose();
});

test('recorded triggers obey blocked reasons and post-shot clip timing', () => {
  const context = new AudioContextDouble(), buffer = context.createBuffer(1, 12000, 24000);
  const bank = new RecordedSampleBank({click: {url: './click.wav'}, ping: {url: './ping.wav'}}, {
    m1911: {mechanical: {dryfire: ['click']}}, garand: {mechanical: {clip: ['ping']}},
  });
  bank.buffers.set('click', buffer); bank.buffers.set('ping', buffer);
  assert.ok(bank.getLayer('m1911', 'dryfire', 0, {reason: 'empty'}));
  for (const reason of ['safety', 'open', 'cycling', 'uncocked', 'jammed']) assert.equal(bank.getLayer('m1911', 'dryfire', 0, {reason}), null);
  assert.equal(bank.getLayer('garand', 'clip', 0, {afterShot: true}).at, .085);
  assert.equal(bank.getLayer('garand', 'clip', 0, {}).at, 0);
  bank.dispose();
});

test('a rack audition waits for its selected recording and cancellation cannot replay it late', async () => {
  const context = new AudioContextDouble(), sample = context.createBuffer(1, 12000, 24000);
  let resolveSelected;
  const bank = {snapshot: {loaded: 0}, load: () => Promise.resolve(), ensure: () => new Promise(resolve => { resolveSelected = resolve; }), getLayer: () => ({buffer: sample, duration: .5, gain: .4, rate: 1, at: 0, proceduralGain: 0, mechanismGain: 0})};
  const audio = new RangeAudio({}, {contextFactory: () => context, sampleBank: bank});
  const pending = audio.preview(getWeapon('m1911'));
  await microtasks(); await microtasks();
  assert.equal(audio.snapshot.sources, 0, 'no authored audition before selected recording settles');
  audio.stopPreview(); resolveSelected(true);
  assert.equal(await pending, false);
  assert.equal(audio.snapshot.sources, 0); assert.equal(audio.snapshot.previewCount, 0);
  const next = audio.preview(getWeapon('m1911')); await microtasks(); await microtasks(); resolveSelected(true);
  assert.equal(await next, true); assert.equal(audio.snapshot.previewCount, 1); assert.equal(audio.snapshot.playedRecorded, 1);
  audio.dispose();
});

test('hearing protection starts off and attenuates world sound without changing saved levels', async () => {
  const settings={volume:.37,shotVolume:.72,handlingVolume:.63,ambientVolume:.58,hearingProtection:true};
  const {audio,context}=audioWith(settings);
  assert.equal(audio.snapshot.hearingProtection.worn,false,'equipment is a new-session state, not an old preference');
  await audio.unlock();const count=context.nodes.length;
  audio.shot(getWeapon('barrett'));const voices=audio.snapshot.voices;
  audio.setHearingProtection(true,{transitionSeconds:.3});
  assert.equal(audio.snapshot.hearingProtection.worn,true);
  assert.equal(audio.master.gain.value,.37);
  assert.equal(audio.channels.shot.output.gain.value,.72);
  assert.equal(audio.channels.handling.output.gain.value,.63);
  assert.deepEqual(audio.settings,settings);
  for(const name of ['shot','npc','impact']){
    const channel=audio.channels[name];
    assert.ok(channel.hearingGain.gain.value<.4);
    assert.ok(channel.hearingFilter.frequency.value<3000);
    assert.ok(channel.output.connections.has(channel.hearingFilter));
    for(const bank of Object.values(channel.banks))assert.ok(bank.output.connections.has(channel.output),'stored reflections also pass through equipment');
  }
  assert.ok(audio.channels.handling.hearingGain.gain.value>.85,'close handling remains legible');
  assert.equal(audio.snapshot.voices,voices,'wearing equipment does not restart or replay the current shot');
  const countAfterShot=context.nodes.length;
  for(let i=0;i<20;i++)audio.setHearingProtection(i%2===0);
  assert.equal(context.nodes.length,countAfterShot,'equipment toggles reuse the fixed graph');
  assert.ok(countAfterShot>count);
  assert.equal(audio.channels.shot.hearingGain.gain.value,1);
  audio.dispose();
});

test('equipment selected before unlock is applied immediately to the first sound', async () => {
  const {audio}=audioWith({volume:.5});
  audio.setHearingProtection(true,{immediate:true});
  await audio.unlock();
  assert.equal(audio.snapshot.hearingProtection.worn,true);
  assert.ok(audio.channels.shot.hearingGain.gain.value<.3);
  assert.ok(audio.windHearing.hearingGain.gain.value<.5);
  assert.equal(audio.shot(getWeapon('ruger-1022')),true);
  audio.updateSettings({shotVolume:0});
  audio.setHearingProtection(false);
  assert.equal(audio.shot(getWeapon('ruger-1022')),false,'removing equipment cannot bypass a category mute');
  assert.equal(audio.master.gain.value,.5);
  audio.dispose();
});

test('recorded heavy shots retain low concussion and detailed vent/body support alongside the original report', async () => {
  const {audio,context}=audioWith();
  const buffer=context.createBuffer(1,12000,24000);
  audio.setSampleBank({load:()=>Promise.resolve(),getLayer:()=>({buffer,duration:.5,gain:1,rate:1,proceduralGain:0,mechanismGain:0})});
  const plan=audio._recordedPlan(createShotPlan('barrett'),'shot',0,{});
  assert.equal(plan.layers.filter(layer=>layer.kind==='sample').length,1);
  const support=plan.layers.filter(layer=>layer.kind!=='sample');
  assert.equal(support.length,4);
  assert.equal(support.filter(layer=>layer.role==='concussion'&&layer.frequency<250).length,2);
  assert.equal(support.filter(layer=>layer.role==='signature'&&layer.gain<.1).length,2);
  assert.ok(plan.duration>.8);
  audio.dispose();
});

test('operation cues and breathing/optics foley route without replaying recorded actions', async () => {
  let recordedRequests=0;
  const {audio,context}=audioWith();
  audio.setSampleBank({load:()=>Promise.resolve(),getLayer:()=>{recordedRequests++;return null;}});
  await audio.unlock();
  for(const cue of ['grip','reach','align','withdraw']){
    assert.equal(audio.handling({action:'cycle',cue,operationId:3},getWeapon('remington700')),true);
    assert.equal(audio.snapshot.lastHandlingCue,cue);
  }
  assert.equal(recordedRequests,0,'reach/grip cues cannot audition a complete recorded cycle');
  assert.equal(audio.snapshot.playedMechanical,0);
  assert.equal(audio.snapshot.playedHandlingCues,4);
  for(const[type,event]of [['breath',{phase:'hold'}],['breath',{phase:'exhausted'}],['hearing',{worn:true}],['binoculars',{raising:true}],['binocular-zoom',{}]]){
    context.finishSources();assert.equal(audio.foley(type,getWeapon('remington700'),event),true);
    assert.equal(audio.snapshot.lastFoley,type);
  }
  audio.setActive(false);
  assert.equal(audio.handling({cue:'reach'},getWeapon('remington700')),false);
  assert.equal(audio.snapshot.sources,0);
  audio.dispose();
});

test('resolved target contacts preserve spatial arrival, protection and read-only impact diagnostics',async()=>{
  const {audio,context}=audioWith({volume:.7,ambientVolume:0,ambienceVolume:0});await audio.unlock();
  audio.setHearingProtection(true,{immediate:true});
  const response={material:'steel',outcome:'perforate',strength:.9,ring:.15,debris:.7,impulse:.6,remainingIntegrity:.4,perforated:true,destroyed:false};
  assert.equal(audio.impact('steel',100,10,{position:{x:0,y:1.65,z:-96.5},response}),true);
  const voice=[...audio.voices].at(-1),earliest=Math.min(...voice.handle.sources.map(source=>source.startedAt));
  assert.ok(Math.abs(earliest-(.005+100/343))<1e-9,'target arrival must retain propagation delay');
  assert.equal(voice.category,'impact');assert.equal(audio.channels.impact.hearingGain.gain.value,.34);
  assert.equal(audio.snapshot.playedImpacts,1);assert.deepEqual(audio.snapshot.lastImpact,{material:'steel',outcome:'perforate',strength:.9,ring:.15,perforated:true,destroyed:false,sourceWeaponId:null,effectKind:'ballistic',layers:7});
  const copy=audio.snapshot.lastImpact;copy.outcome='dent';assert.equal(audio.snapshot.lastImpact.outcome,'perforate');
  context.finishSources();audio.dispose();
});

test('runtime impact diagnostics preserve all authored energy outcomes from the target resolver',async()=>{
  const {audio,context}=audioWith({volume:.5,ambienceVolume:0,ambientVolume:0});await audio.unlock();
  try{
    for(const[id,material]of [['helios-plasma','paper'],['helios-plasma','cardboard'],['helios-plasma','wood'],['helios-plasma','steel'],['helios-plasma','water'],['helios-plasma','concrete'],['vesper-sonic','steel'],['vesper-sonic','tin'],['vesper-sonic','wood'],['vesper-sonic','concrete']]){
      const response=resolveTargetImpact(getWeapon(id),{material,width:1,height:1,grade:'mild'},{},createTargetDamage());
      assert.ok(audio.impact(material,25,0,{response}),`${id}/${material}: no impact`);
      assert.equal(audio.snapshot.lastImpact.outcome,response.outcome,`${id}/${material}: diagnostics discarded resolved outcome`);
      assert.equal(audio.snapshot.lastImpact.effectKind,response.effectKind);
      assert.equal(audio.snapshot.lastImpact.sourceWeaponId,id);assert.ok(audio.snapshot.lastImpact.layers<=10);
      context.finishSources();
    }
  }finally{audio.dispose();}
});

test('material damage cannot bypass impact mute, invent contact through a hole, or exceed source budgets',async()=>{
  const {audio}=audioWith({volume:1,impactVolume:1,ambientVolume:0,ambienceVolume:0});await audio.unlock();
  const response={material:'water',outcome:'burst',strength:1,ring:0,debris:1,impulse:1,destroyed:true};
  assert.equal(audio.impact('water',25,10,{response:{...response,outcome:'pass-through'}}),false);
  assert.equal(audio.impact('water',25,10,{response:{...response,strength:0}}),false);
  assert.equal(audio.snapshot.playedImpacts,0);assert.equal(audio.snapshot.sources,0);
  for(let i=0;i<70;i++){
    assert.equal(audio.impact('water',25,10,{response}),true);
    assert.ok(audio.snapshot.sources<=64&&audio.snapshot.voices<=16);
  }
  audio.updateSettings({impactVolume:0});assert.equal(audio.snapshot.sources,0);
  const count=audio.snapshot.playedImpacts;
  assert.equal(audio.impact('steel',25,10,{response:{material:'steel',outcome:'perforate',strength:1,ring:.1}}),false);
  assert.equal(audio.snapshot.playedImpacts,count);
  audio.dispose();
});

test('rifle canopy and landscape sends share fixed banks and retain outdoors under the default roof',async()=>{
  const {audio,context}=audioWith({reverbVolume:.35});await audio.unlock();assert.ok(audio.shot(getWeapon('boys')));
  const voice=[...audio.voices][0],channel=audio.channels.shot;
  assert.equal(context.nodes.filter(node=>node.kind==='convolver').length,8);
  assert.equal(voice.sends.covered.connections.size,1);assert.ok(voice.sends.covered.connections.has(channel.banks.covered.input));
  assert.equal(voice.sends.open.connections.size,1);assert.ok(voice.sends.open.connections.has(channel.banks.open.input));
  assert.ok(channel.banks.open.output.gain.value>=.35*.7);
  assert.ok(voice.sends.open.gain.value>1&&voice.sends.covered.gain.value>1);
  assert.equal(audio.snapshot.sources,createShotPlan('boys').layers.length,'reflections cannot create extra playable sources');
  const diagnosis=audio.snapshot.lastShotReflections;assert.deepEqual(diagnosis,{weaponId:'boys',canopy:1.06,landscape:1.24,canopyMix:1,landscapeMix:.72,reverb:.35});
  diagnosis.landscape=99;assert.equal(audio.snapshot.lastShotReflections.landscape,1.24);
  const old={...channel.banks};audio.updateSettings({reverbVolume:0});
  for(const kind of ['covered','open']){assert.ok(old[kind].output.disconnected);assert.ok(voice.sends[kind].connections.has(channel.banks[kind].input));assert.equal(channel.banks[kind].input.gain.value,0);assert.equal(channel.banks[kind].output.gain.value,0);}
  audio.dispose();
});

test('AKM and MP5 bursts retain source budgets and separate authored reports from recording diagnostics',async()=>{
  const {audio,context}=audioWith({ambientVolume:1,reverbVolume:.35});await audio.unlock();
  let maximumSources=0,maximumVoices=0;
  for(let i=0;i<180;i++){
    const id=i%3===0?'m249':i%2?'akm':'mp5',npc=i%4===0,played=audio.shot(getWeapon(id),{npc,position:npc?{x:6,y:1.65,z:0}:undefined});
    if(!npc)assert.ok(played,'lower-priority neighbors must not block local automatic fire');
    maximumSources=Math.max(maximumSources,audio.snapshot.sources);maximumVoices=Math.max(maximumVoices,audio.snapshot.voices);
    assert.ok(audio.snapshot.sources<=64&&audio.snapshot.voices<=16);
  }
  assert.ok(maximumSources>30&&maximumVoices>3,'burst did not exercise concurrent voice pressure');
  assert.equal(audio.snapshot.playedRecorded,0,'authored new guns cannot claim a decoded recording');
  assert.equal(context.nodes.filter(node=>node.kind==='convolver').length,8,'automatic fire allocated reflection banks per shot');
  audio.setActive(false);assert.equal(audio.snapshot.sources,0);assert.equal(audio.snapshot.voices,0);audio.dispose();
});

test('suspension rattles are quiet spatial impact voices with independent bounded diagnostics',async()=>{
  const {audio,context}=audioWith({reverbVolume:.35});await audio.unlock();
  for(const strength of [0,-1,NaN])assert.equal(audio.targetRattle(strength),false);
  audio.setHearingProtection(true,{immediate:true});
  assert.ok(audio.targetRattle(2,{position:{x:0,y:1.65,z:-96.5}}));
  assert.equal(audio.snapshot.sources,3);assert.equal(audio.snapshot.playedRattles,1);assert.equal(audio.snapshot.playedImpacts,0);assert.equal(audio.snapshot.playedShots,0);
  assert.deepEqual(audio.snapshot.lastRattle,{strength:1,distance:100});const copy=audio.snapshot.lastRattle;copy.strength=0;assert.equal(audio.snapshot.lastRattle.strength,1);
  assert.equal(audio.channels.impact.hearingGain.gain.value,.34);
  const sources=[...audio.sources];assert.ok(Math.abs(sources[0].startedAt-(.005+100/343))<1e-10);
  assert.ok([...audio.voices].every(voice=>voice.category==='impact'&&voice.priority===0));
  for(let i=0;i<80;i++)audio.targetRattle(.8,{distance:25});
  assert.ok(audio.snapshot.sources<=64&&audio.snapshot.voices<=16);
  const played=audio.snapshot.playedRattles;audio.updateSettings({impactVolume:0});assert.equal(audio.snapshot.sources,0);assert.equal(audio.targetRattle(.8),false);assert.equal(audio.snapshot.playedRattles,played);
  audio.updateSettings({impactVolume:1,volume:0});assert.equal(audio.targetRattle(.8),false);audio.setActive(false);assert.equal(audio.targetRattle(.8),false);context.finishSources();audio.dispose();
});
