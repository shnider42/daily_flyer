import {createShotPlan, createMechanicalPlan, createHandlingCuePlan, getWeaponAudioProfile} from './audio-profiles.mjs';
import {createReverbImpulse, rangeEnvironment, sourceSpatial, RANGE_ACOUSTICS} from './audio-environments.mjs';
import {createImpactPlan} from './impact-audio.mjs';

// Authored layers and locally bundled recordings share one bounded audio graph.
// The game's event state decides when sounds occur; audio never changes it.
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const level = (value, fallback) => value == null || !Number.isFinite(Number(value)) ? fallback : clamp(Number(value) > 1 ? Number(value) / 100 : Number(value), 0, 1);
const hidden = () => typeof document !== 'undefined' && document.hidden;
const disconnect = node => { try { node?.disconnect(); } catch {} };
const hash = value => { let h = 2166136261; for (const ch of String(value)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const LIMIT_CURVE = Float32Array.from({length: 1025}, (_, i) => .94 * Math.tanh((i / 512 - 1) * 1.35) / Math.tanh(1.35));
const CHANNELS = ['shot', 'handling', 'impact', 'npc'];
const CHANNEL_SETTINGS = {shot: ['shotVolume', 1], handling: ['handlingVolume', 1], impact: ['impactVolume', .85], npc: ['ambientVolume', .38]};
const DYNAMICS = Object.freeze({
  standard: {threshold: -12, knee: 16, ratio: 4, attack: .001, release: .16, makeup: 1},
  wide: {threshold: -7, knee: 9, ratio: 1.8, attack: .003, release: .18, makeup: 1},
  night: {threshold: -24, knee: 20, ratio: 9, attack: .001, release: .23, makeup: 1.22},
});
const dynamicsName = value => Object.hasOwn(DYNAMICS, value) ? value : 'standard';
const landscapeMix = covered => RANGE_ACOUSTICS.landscapeAtLine + (1-covered) * (1-RANGE_ACOUSTICS.landscapeAtLine);
// Perceptual game treatment, not a hearing-protector attenuation rating. Keeping
// this after the category's direct/reflective sum also muffles existing echoes.
export const HEARING_PROTECTION_MIX = Object.freeze({
  shot:Object.freeze({gain:.20,cutoff:2100}),
  npc:Object.freeze({gain:.23,cutoff:1950}),
  impact:Object.freeze({gain:.34,cutoff:2600}),
  handling:Object.freeze({gain:.90,cutoff:7200}),
  wind:Object.freeze({gain:.42,cutoff:1800}),
});
function setParam(param, value, at, immediate = false) {
  param.cancelScheduledValues(at);
  if (immediate || value === 0) param.setValueAtTime(value, at);
  else param.setTargetAtTime(value, at, .025);
}

export function createNoiseBuffer(context, seed = 0x44534645) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 3), context.sampleRate), data = buffer.getChannelData(0);
  let state = (seed >>> 0) || 1;
  for (let i = 0; i < data.length; i++) { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; data[i] = (state >>> 0) / 2147483648 - 1; }
  return buffer;
}

// The master is after the limiter, so 0 is genuinely silent at every bus level.
export function createOutputStage(context, destination, {volume = 1, dynamicRange = 'standard'} = {}) {
  const input = context.createGain(), rumble = context.createBiquadFilter(), compressor = context.createDynamicsCompressor(), makeup = context.createGain(), ceiling = context.createWaveShaper(), master = context.createGain();
  rumble.type = 'highpass'; rumble.frequency.value = 20; rumble.Q.value = .5;
  ceiling.curve = LIMIT_CURVE; ceiling.oversample = '2x'; master.gain.value = level(volume, 1);
  input.connect(rumble); rumble.connect(compressor); compressor.connect(makeup); makeup.connect(ceiling); ceiling.connect(master); master.connect(destination);
  const nodes = [input, rumble, compressor, makeup, ceiling, master];
  const stage = {input, master, compressor, makeup, nodes, dynamicRange: 'standard',
    setDynamicRange(value, immediate = false) {
      this.dynamicRange = dynamicsName(value); const preset = DYNAMICS[this.dynamicRange], at = context.currentTime;
      for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release']) setParam(compressor[key], preset[key], at, immediate);
      setParam(makeup.gain, preset.makeup, at, immediate);
    },
    disconnect() { nodes.forEach(disconnect); },
  };
  stage.setDynamicRange(dynamicRange, true);
  return stage;
}

/** Generic, bounded loader for the credited local sample manifest. A failed
 * asset leaves the authored event available immediately, with no late replay. */
export class RecordedSampleBank {
  constructor(manifest = {}, weaponMap = {}, {fetcher = globalThis.fetch?.bind(globalThis), concurrency = 3, timeout = 12000} = {}) {
    this.manifest = manifest; this.weaponMap = weaponMap; this.fetcher = fetcher; this.concurrency = clamp(Math.floor(number(concurrency, 3)), 1, 4); this.timeout = clamp(number(timeout, 12000), 100, 30000);
    this.buffers = new Map(); this.failures = new Set(); this.controllers = new Set(); this.waiters = new Set(); this.queue = []; this.loading = null; this.disposed = false; this.bytes = 0; this.firstFailure = null;
  }
  get snapshot() { return {loaded: this.buffers.size, total: Object.keys(this.manifest).length, failed: this.failures.size, loading: !!this.loading, bytes: this.bytes, firstFailure: this.firstFailure ? {...this.firstFailure} : null}; }
  load(context) {
    if (this.disposed || !context?.decodeAudioData || !this.fetcher) return Promise.resolve(this.snapshot);
    if (this.loading) return this.loading;
    const entries = Object.entries(this.manifest).filter(([id]) => !this.buffers.has(id) && !this.failures.has(id));
    if (!entries.length) return Promise.resolve(this.snapshot);
    this.queue = entries;
    const worker = async () => {
      while (!this.disposed && this.queue.length) {
        const [id, definition] = this.queue.shift(), controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        if (controller) this.controllers.add(controller);
        const timer = setTimeout(() => controller?.abort(), this.timeout);
        try {
          const url = new URL(definition.url, import.meta.url), response = await this.fetcher(url.href, {signal: controller?.signal, credentials: 'same-origin'});
          if (!response.ok) throw new Error('Audio asset unavailable');
          const bytes = await response.arrayBuffer(), byteLength = bytes.byteLength;
          if (this.disposed) break;
          const buffer = await context.decodeAudioData(bytes);
          if (this.disposed) break;
          if (!buffer?.length || !Number.isFinite(buffer.duration) || buffer.duration <= 0) throw new Error('Empty audio asset');
          this.buffers.set(id, buffer); this.bytes += byteLength;
        } catch (error) {
          if (!this.disposed) {
            this.failures.add(id);
            this.firstFailure ??= {asset: String(id).slice(0, 80), reason: `${error?.name || 'Error'}: ${error?.message || 'Audio asset could not load'}`.replace(/https?:\/\/\S+/g, '[asset URL]').slice(0, 180)};
          }
        }
        finally { clearTimeout(timer); if (controller) this.controllers.delete(controller); this._settle(id); }
      }
    };
    this.loading = Promise.all(Array.from({length: Math.min(this.concurrency, entries.length)}, worker)).then(() => { this.loading = null; return this.snapshot; });
    return this.loading;
  }
  _choice(weaponId, action, variation = 0, event = {}) {
    const map = this.weaponMap[weaponId]; if (!map) return null;
    // A trigger blocked by a virtual safety, open action or already-moving
    // mechanism must never play a recorded hammer/striker release.
    if (action === 'dryfire' && event.reason && event.reason !== 'empty') return null;
    let entry = action === 'shot' ? map.shot : map.mechanical?.[action];
    if (!entry) return null;
    if (Array.isArray(entry)) entry = {samples: entry};
    else if (typeof entry === 'string') entry = {samples: [entry]};
    const choices = entry.samples || entry.ids || [];
    if (!choices.length) return null;
    const id = choices[((Math.floor(number(variation)) % choices.length) + choices.length) % choices.length];
    if (!this.manifest[id] || entry.reason && entry.reason !== event.reason) return null;
    return {map, entry, id};
  }
  _settle(id) {
    for (const waiter of [...this.waiters]) if (waiter.id === id) { clearTimeout(waiter.timer); this.waiters.delete(waiter); waiter.resolve(this.buffers.has(id)); }
  }
  ensure(context, weaponId, action, variation = 0, event = {}, {timeoutMs = 2400} = {}) {
    const selected = this._choice(weaponId, action, variation, event);
    if (!selected || this.disposed || !context?.decodeAudioData || !this.fetcher) return Promise.resolve(false);
    const {id} = selected;
    if (this.buffers.has(id)) return Promise.resolve(true);
    if (this.failures.has(id)) return Promise.resolve(false);
    this.load(context);
    // Selected rack auditions jump ahead of idle background downloads, without
    // exceeding the same global request/decode concurrency cap.
    const queued = this.queue.findIndex(([queuedId]) => queuedId === id);
    if (queued > 0) this.queue.unshift(...this.queue.splice(queued, 1));
    return new Promise(resolve => {
      const waiter = {id, resolve, timer: null};
      waiter.timer = setTimeout(() => { this.waiters.delete(waiter); resolve(this.buffers.has(id)); }, clamp(number(timeoutMs, 2400), 50, 5000));
      this.waiters.add(waiter);
    });
  }
  getLayer(weaponId, action, variation = 0, event = {}) {
    const selected = this._choice(weaponId, action, variation, event); if (!selected) return null;
    const {map, entry, id} = selected, definition = this.manifest[id], buffer = this.buffers.get(id);
    if (!definition || !buffer) return null;
    const rate = clamp(number(entry.playbackRate ?? map.playbackRate, 1), .65, 1.5), offset = clamp(number(entry.offset), 0, Math.max(0, buffer.duration - .005));
    const proceduralGain = clamp(number(entry.proceduralGain ?? map.proceduralGain, 0), 0, 1);
    return {buffer, sampleId: id, rate, offset, at: Math.max(0, number(entry.at)) + (action === 'clip' && event.afterShot ? .085 : 0), duration: Math.min(number(entry.duration, (buffer.duration - offset) / rate), (buffer.duration - offset) / rate),
      gain: clamp(number(definition.gain, 1) * number(entry.gain, 1) * number(map.gain, 1), 0, 2), proceduralGain,
      mechanismGain: clamp(number(entry.mechanismGain ?? (action === 'shot' ? map.mechanismGain : proceduralGain), action === 'shot' ? 1 : proceduralGain), 0, 1)};
  }
  dispose() { this.disposed = true; for (const controller of this.controllers) controller.abort(); this.controllers.clear(); for (const waiter of this.waiters) { clearTimeout(waiter.timer); waiter.resolve(false); } this.waiters.clear(); this.queue.length = 0; this.buffers.clear(); }
}

/** All nodes/sources for one event are cancelled as a unit, including delayed
 * sample layers. Recordings keep their original envelope, with edge fades only. */
export function scheduleAudioPlan(context, destination, plan, {at = context.currentTime, noiseBuffer, gain = 1} = {}) {
  if (!plan?.layers?.length) throw new TypeError('An audio plan needs at least one layer');
  const sources = [], nodes = []; let ended = 0, finished = false;
  const handle = {sources, nodes, duration: plan.duration, onended: null,
    disconnect() { nodes.forEach(disconnect); },
    stop() { if (finished) return; for (const source of sources) try { source.stop(); } catch {} finish(); },
  };
  function finish() { if (finished) return; finished = true; handle.disconnect(); handle.onended?.(); }
  const noise = noiseBuffer || createNoiseBuffer(context), start = Math.max(context.currentTime, number(at, context.currentTime));
  try {
    for (let i = 0; i < plan.layers.length; i++) {
      const layer = plan.layers[i], sample = layer.kind === 'sample', t = start + Math.max(0, number(layer.at)), duration = Math.max(.006, number(layer.duration, .02)), amp = clamp(number(layer.gain) * number(gain, 1), 0, 2);
      const source = layer.kind === 'noise' || sample ? context.createBufferSource() : context.createOscillator(), envelope = context.createGain();
      sources.push(source); nodes.push(source, envelope);
      if (sample) {
        source.buffer = layer.buffer; source.playbackRate.value = clamp(number(layer.rate, 1), .5, 2);
        const fade = Math.min(.006, duration * .15);
        envelope.gain.setValueAtTime(0, t); envelope.gain.linearRampToValueAtTime(amp, t + Math.min(.001, fade));
        envelope.gain.setValueAtTime(amp, t + duration - fade); envelope.gain.linearRampToValueAtTime(0, t + duration);
        source.connect(envelope);
      } else {
        const attack = clamp(number(layer.attack,layer.role === 'tail' ? .006 : layer.role === 'body' ? .0025 : .0008),.0002,duration*.3);
        const hold = clamp(number(layer.hold,0),0,duration*.35);
        envelope.gain.setValueAtTime(.000001, t); envelope.gain.linearRampToValueAtTime(Math.max(.000001, amp), t + attack);
        if (hold > 0) envelope.gain.setValueAtTime(Math.max(.000001, amp),t+attack+hold);
        envelope.gain.exponentialRampToValueAtTime(.000001, t + duration); envelope.gain.setValueAtTime(0, t + duration + .002);
        if (layer.kind === 'noise') {
          source.buffer = noise;
          const filter = context.createBiquadFilter(); nodes.push(filter); filter.type = layer.filter || 'bandpass'; filter.Q.value = number(layer.q, .65);
          filter.frequency.setValueAtTime(clamp(number(layer.frequency, 1000), 20, context.sampleRate * .45), t);
          if (layer.endFrequency) filter.frequency.exponentialRampToValueAtTime(clamp(number(layer.endFrequency, 1000), 20, context.sampleRate * .45), t + duration);
          source.connect(filter); filter.connect(envelope);
        } else {
          source.type = layer.wave || 'sine'; source.frequency.setValueAtTime(clamp(number(layer.frequency, 300), 20, context.sampleRate * .45), t);
          source.frequency.exponentialRampToValueAtTime(clamp(number(layer.endFrequency ?? layer.frequency, 300), 20, context.sampleRate * .45), t + duration); source.connect(envelope);
        }
      }
      envelope.connect(destination);
      source.onended = () => { ended++; if (ended === sources.length) finish(); };
      const offset = sample ? Math.max(0, number(layer.offset)) : (hash(`${plan.weaponId}:${plan.variation ?? 0}:${i}`) % 10000) / 10000 * Math.max(0, noise.duration - duration - .02);
      if (layer.kind === 'noise' || sample) source.start(t, offset); else source.start(t);
      source.stop(t + duration + .012);
    }
  } catch (error) { handle.stop(); throw error; }
  return handle;
}

export class RangeAudio {
  constructor(settings = {}, {contextFactory, sampleBank} = {}) {
    this.settings = {...settings}; this.contextFactory = contextFactory; this.context = null; this.active = false; this.previewing = false; this.disposed = false;
    this.sources = new Set(); this.voices = new Set(); this.maxSources = 64; this.maxVoices = 16; this.variations = new Map();
    this.playedShots = 0; this.playedMechanical = 0; this.playedFoley = 0; this.playedRecorded = 0; this.previewCount = 0; this.lastWeaponId = null; this.lastAction = null; this.lastFoley = null; this.previewSerial = 0;
    this.playedImpacts = 0; this.lastImpact = null; this.playedRattles = 0; this.lastRattle = null; this.lastShotReflections = null;
    this.hearingProtection = false; this.hearingTransitionSeconds = .28; this.hearingTransitionUntil = 0; this.playedHandlingCues = 0; this.lastHandlingCue = null;
    this.listener = {x: 0, y: 1.65, z: 3.5, yaw: 0}; this.environment = rangeEnvironment(this.listener); this.acousticMix = -1; this.channels = {}; this.impulses = {}; this.sampleBank = sampleBank || null;
    this._visibility = () => { if (hidden()) { this.stopPreview(); this._suspend(); } else if (this.active) this._resume(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._visibility);
  }
  get snapshot() { return {state: this.context?.state || 'unavailable', active: this.active, previewing: this.previewing, voices: this.voices.size, sources: this.sources.size, maxSources: this.maxSources, maxVoices: this.maxVoices, playedShots: this.playedShots, playedMechanical: this.playedMechanical, playedFoley: this.playedFoley, playedImpacts: this.playedImpacts, lastImpact: this.lastImpact ? {...this.lastImpact} : null, playedRattles:this.playedRattles,lastRattle:this.lastRattle?{...this.lastRattle}:null,lastShotReflections:this.lastShotReflections?{...this.lastShotReflections}:null, playedRecorded: this.playedRecorded, playedHandlingCues:this.playedHandlingCues, lastHandlingCue:this.lastHandlingCue, previewCount: this.previewCount, lastWeaponId: this.lastWeaponId, lastAction: this.lastAction, lastFoley: this.lastFoley, environment: {...this.environment}, dynamicRange: dynamicsName(this.settings.dynamicRange), hearingProtection:{worn:this.hearingProtection,worldGain:this.hearingProtection?HEARING_PROTECTION_MIX.shot.gain:1,worldCutoffHz:this.hearingProtection?HEARING_PROTECTION_MIX.shot.cutoff:18000,transitionSeconds:this.hearingTransitionSeconds,transitioning:!!this.context&&this.context.currentTime<this.hearingTransitionUntil}, samples: this.sampleBank?.snapshot || {loaded: 0, total: 0, failed: 0, loading: false}, lastSpatial: this.lastSpatial ? {...this.lastSpatial} : null}; }
  setSampleBank(bank) { this.sampleBank = bank; if (this.context) this._loadSamples(); return this; }
  _loadSamples() { if (this.sampleBank?.load && this.context) try { Promise.resolve(this.sampleBank.load(this.context)).catch(() => {}); } catch {} }
  setListener(position = {}) {
    for (const key of ['x', 'y', 'z', 'yaw']) if (Number.isFinite(Number(position[key]))) this.listener[key] = Number(position[key]);
    this.environment = rangeEnvironment(this.listener);
    const mix = Math.round(this.environment.covered * 100) / 100;
    if (mix !== this.acousticMix) { this.acousticMix = mix; this._updateReflections(); this._updateWind(); }
  }
  setHearingProtection(worn, {transitionSeconds = .28, immediate = false} = {}) {
    this.hearingProtection = !!worn; this.hearingTransitionSeconds = clamp(number(transitionSeconds,.28),0,1);
    this.hearingTransitionUntil = this.context ? this.context.currentTime + (immediate?0:this.hearingTransitionSeconds) : 0;
    this._updateHearing(immediate); return this.hearingProtection;
  }
  _updateHearing(immediate = false) {
    if (!this.context) return;
    const t = this.context.currentTime, duration = immediate?0:this.hearingTransitionSeconds;
    const update = (param,target) => {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
      else { const value=param.value; param.cancelScheduledValues(t); param.setValueAtTime(value,t); }
      if (!duration) param.setValueAtTime(target,t);
      else param.linearRampToValueAtTime(target,t+duration);
    };
    for (const [name,channel] of [...Object.entries(this.channels),['wind',this.windHearing]]) {
      if (!channel?.hearingGain || !channel?.hearingFilter) continue;
      const mix = HEARING_PROTECTION_MIX[name];
      update(channel.hearingGain.gain,this.hearingProtection?mix.gain:1);
      update(channel.hearingFilter.frequency,this.hearingProtection?mix.cutoff:Math.min(18000,this.context.sampleRate*.45));
    }
  }
  async unlock({activate = true} = {}) {
    if (this.disposed) return false;
    if (activate) this.active = true;
    if (!this.context) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio && !this.contextFactory) return false;
      try {
        const c = this.context = this.contextFactory ? this.contextFactory() : new Audio({latencyHint: 'interactive'});
        this.output = createOutputStage(c, c.destination, {volume: level(this.settings.volume, .65), dynamicRange: this.settings.dynamicRange}); this.master = this.output.master; this.compressor = this.output.compressor;
        this.noise = createNoiseBuffer(c);
        if (c.createConvolver) for (const kind of ['covered', 'open']) this.impulses[kind] = createReverbImpulse(c, kind);
        for (const name of CHANNELS) {
          const output = c.createGain(), hearingFilter = c.createBiquadFilter(), hearingGain = c.createGain();
          output.gain.value = this._channelLevel(name); hearingFilter.type = 'lowpass'; hearingFilter.Q.value = .5;
          output.connect(hearingFilter); hearingFilter.connect(hearingGain); hearingGain.connect(this.output.input);
          this.channels[name] = {output, hearingFilter, hearingGain, banks: {}}; this._createReflections(name);
        }
        this.wind = c.createBufferSource(); this.wind.buffer = this.noise; this.wind.loop = true;
        const low = c.createBiquadFilter(), high = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 420; high.type = 'highpass'; high.frequency.value = 75;
        this.windGain = c.createGain(); this.windGain.gain.value = 0;
        const hearingFilter = c.createBiquadFilter(), hearingGain = c.createGain(); hearingFilter.type = 'lowpass'; hearingFilter.Q.value = .5;
        this.windHearing = {hearingFilter,hearingGain};
        this.wind.connect(low); low.connect(high); high.connect(this.windGain); this.windGain.connect(hearingFilter); hearingFilter.connect(hearingGain); hearingGain.connect(this.output.input); this.wind.start();
        this.windNodes = [this.wind, low, high, this.windGain, hearingFilter, hearingGain]; this._updateHearing(true); this._loadSamples();
      } catch { this._destroyGraph(); return false; }
    }
    this._updateWind(); await this._resume();
    return !this.disposed && (this.active || this.previewing) && !hidden() && this.context?.state === 'running';
  }
  _channelLevel(name) { const [key, fallback] = CHANNEL_SETTINGS[name] || CHANNEL_SETTINGS.handling; return level(this.settings[key], fallback); }
  _createReflections(name) {
    const c = this.context, channel = this.channels[name]; if (!c || !channel) return;
    for (const kind of ['covered', 'open']) {
      const input = c.createGain(), output = c.createGain(), nodes = [input, output];
      if (c.createConvolver) {
        const convolver = c.createConvolver(); convolver.normalize = false; convolver.buffer = this.impulses[kind];
        input.connect(convolver); convolver.connect(output); nodes.push(convolver);
      } else {
        // Fixed, feed-forward taps keep an older browser's outdoor returns
        // bounded too. No feedback loop and no additional playable sources.
        const taps=kind==='covered'?[[.014,.42,3200],[.046,.22,2500]]:[[.176,.34,2400],[.462,.25,1700],[.941,.135,1100],[1.61,.055,750]];
        for(const [at,gain,cutoff]of taps){
          const delay=c.createDelay(2),filter=c.createBiquadFilter(),level=c.createGain();delay.delayTime.value=at;level.gain.value=gain;
          filter.type='lowpass';filter.frequency.value=cutoff;input.connect(delay);delay.connect(filter);filter.connect(level);level.connect(output);nodes.push(delay,filter,level);
        }
      }
      output.connect(channel.output); channel.banks[kind] = {input, output, nodes};
    }
    this._updateReflections(name, true);
  }
  _clearReflections(name) {
    for (const key of name ? [name] : CHANNELS) {
      const channel = this.channels[key]; if (!channel) continue;
      for (const bank of Object.values(channel.banks)) bank.nodes.forEach(disconnect);
      channel.banks = {};
      if (this.context && !this.disposed) {
        this._createReflections(key);
        for (const voice of this.voices) if (voice.category === key) for(const [kind,send]of Object.entries(voice.sends)){disconnect(send);send.connect(channel.banks[kind].input);}
      }
    }
  }
  _updateReflections(name, immediate = false) {
    if (!this.context) return;
    const t = this.context.currentTime, wet = level(this.settings.reverbVolume, .35), covered = this.environment.covered;
    for (const key of name ? [name] : CHANNELS) {
      const channel = this.channels[key]; if (!channel) continue;
      for (const [kind, bank] of Object.entries(channel.banks)) {
        setParam(bank.input.gain, wet > 0 && this._channelLevel(key) > 0 ? 1 : 0, t, true);
        const mix = kind === 'covered' ? covered : landscapeMix(covered);
        setParam(bank.output.gain, wet * mix, t, immediate);
      }
    }
  }
  _updateWind() {
    if (!this.context || !this.windGain) return;
    const value = this.active ? level(this.settings.ambienceVolume, .25) * .028 * (1 - this.environment.covered * .45) : 0;
    setParam(this.windGain.gain, value, this.context.currentTime);
  }
  updateSettings(settings = {}) {
    const previous = {...this.settings}; this.settings = {...this.settings, ...settings}; if (!this.context) return;
    const t = this.context.currentTime, master = level(this.settings.volume, .65);
    setParam(this.master.gain, master, t);
    if (master === 0) { for (const voice of [...this.voices]) voice.handle.stop(); this._clearReflections(); }
    for (const name of CHANNELS) {
      const [key, fallback] = CHANNEL_SETTINGS[name], value = this._channelLevel(name), channel = this.channels[name];
      setParam(channel.output.gain, value, t);
      if (value === 0 && level(previous[key], fallback) > 0) { for (const voice of [...this.voices]) if (voice.category === name) voice.handle.stop(); this._clearReflections(name); }
    }
    if (level(this.settings.reverbVolume, .35) === 0 && level(previous.reverbVolume, .35) > 0) this._clearReflections();
    this.output.setDynamicRange(this.settings.dynamicRange); this._updateReflections(); this._updateWind();
  }
  async _resume() {
    const c = this.context; if (!c || (!this.active && !this.previewing) || this.disposed || hidden()) return;
    try { await c.resume(); } catch { return; }
    if (c === this.context && (!this.active && !this.previewing || this.disposed || hidden())) this._suspend();
  }
  _suspend() {
    for (const voice of [...this.voices]) voice.handle.stop();
    this.voices.clear(); this.sources.clear(); this._clearReflections();
    if (this.context) try { this.context.suspend().catch(() => {}); } catch {}
  }
  setActive(value) { this.stopPreview(); this.active = !!value; this._updateWind(); if (this.active) this._resume(); else this._suspend(); }
  _ready() { return !!(this.context && this.active && !this.disposed && this.context.state === 'running' && !hidden()); }
  _variation(weapon, action) { const key = `${typeof weapon === 'string' ? weapon : weapon?.id}:${action}`, next = this.variations.get(key) || 0; this.variations.set(key, (next + 1) % 12); return next; }
  _reserve(count, priority) {
    if (count > this.maxSources) return false;
    while (this.sources.size + count > this.maxSources || this.voices.size >= this.maxVoices) {
      let victim; for (const voice of this.voices) if (voice.priority <= priority && (!victim || voice.priority < victim.priority)) victim = voice;
      if (!victim) return false; victim.handle.stop();
    }
    return true;
  }
  _recordedPlan(plan, action, variation, event) {
    if (!plan || !this.sampleBank?.getLayer) return plan;
    let found; try { found = this.sampleBank.getLayer(plan.weaponId, action, variation, event); } catch { return plan; }
    const samples = (Array.isArray(found) ? found : [found]).filter(layer => layer?.buffer && number(layer.duration, layer.buffer.duration) > 0);
    if (!samples.length) return plan;
    const first = samples[0], procedural = clamp(number(first.proceduralGain, 0), 0, 1), mechanism = clamp(number(first.mechanismGain, action === 'shot' ? 1 : procedural), 0, 1);
    const layers = plan.layers.map(layer => ({...layer, gain: layer.gain * (layer.role === 'concussion' || layer.role === 'signature' ? 1 : layer.role === 'mechanism' ? mechanism : procedural)})).filter(layer => layer.gain > .000001);
    for (const sample of samples) layers.push({...sample, kind: 'sample', role: action === 'shot' ? 'recorded-report' : 'recorded-mechanism', duration: number(sample.duration, sample.buffer.duration), gain: number(sample.gain, 1), at: Math.max(0, number(sample.at))});
    return {...plan, layers, recorded: true, duration: Math.max(...layers.map(layer => layer.at + layer.duration))};
  }
  _play(plan, {distance = 0, pan = 0, position, npc = false, priority = 2, category = 'shot'} = {}) {
    if (!plan?.layers?.length || !this.context || level(this.settings.volume, .65) === 0) return false;
    category = npc ? 'npc' : category; const channel = this.channels[category];
    if (!channel || this._channelLevel(category) === 0) return false;
    const spatial = position ? sourceSpatial(position, this.listener) : {distance: Math.max(0, number(distance)), pan: clamp(number(pan), -1, 1)};
    const d = spatial.distance, gain = 1 / (1 + d * .045), voicePriority = npc ? 0 : priority;
    if (gain < .002 || !this._reserve(plan.layers.length, voicePriority)) return false;
    const c = this.context, bus = c.createGain(), filter = c.createBiquadFilter(), panner = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), sends={covered:c.createGain(),open:c.createGain()};
    filter.type = 'lowpass'; filter.frequency.value = clamp(18000 / (1 + d * .025), 700, c.sampleRate * .45); filter.Q.value = .5;
    if (panner.pan) panner.pan.value = spatial.pan;
    bus.connect(filter); filter.connect(panner); panner.connect(channel.output);
    // Reports excite the canopy and distant landscape separately. Shared banks
    // keep long returns out of the voice/source budget; close handling stays dry.
    const echo=Math.max(0,number(plan.echo)),scale=npc?1.12:1;
    sends.covered.gain.value=clamp(number(plan.reflections?.canopy,echo*2.1)*scale,0,1.25);
    sends.open.gain.value=clamp(number(plan.reflections?.landscape,echo*.7)*scale,0,1.25);
    for(const [kind,send]of Object.entries(sends)){panner.connect(send);send.connect(channel.banks[kind].input);}
    const nodes = [bus, filter, panner,...Object.values(sends)]; let handle;
    try { handle = scheduleAudioPlan(c, bus, plan, {at: c.currentTime + .005 + Math.min(d / 343, 2), noiseBuffer: this.noise, gain}); }
    catch { nodes.forEach(disconnect); return false; }
    const voice = {handle, sends, category, priority: voicePriority}; this.voices.add(voice); for (const source of handle.sources) this.sources.add(source);
    handle.onended = () => { this.voices.delete(voice); for (const source of handle.sources) this.sources.delete(source); nodes.forEach(disconnect); };
    this.lastSpatial = {distance: d, pan: spatial.pan, category}; if (plan.recorded) this.playedRecorded++;
    if(category==='shot')this.lastShotReflections={weaponId:plan.weaponId,canopy:sends.covered.gain.value,landscape:sends.open.gain.value,canopyMix:this.environment.covered,landscapeMix:landscapeMix(this.environment.covered),reverb:level(this.settings.reverbVolume,.35)};
    return true;
  }
  shot(weapon, options = {}) {
    if (!this._ready()) return false;
    const variation = this._variation(weapon, 'shot'), plan = this._recordedPlan(createShotPlan(weapon, {variation}), 'shot', variation, options.event || {});
    if (!this._play(plan, {...options, category: 'shot'})) return false;
    this.playedShots++; this.lastWeaponId = plan.weaponId; this.lastAction = 'shot'; return true;
  }
  mechanical(type, weapon) {
    if (!this._ready()) return false;
    const event = type && typeof type === 'object' ? type : {};
    if (typeof type === 'object') { weapon = weapon || type.weaponId; type = type.type === 'mechanical' ? type.action : type.type; }
    const variation = this._variation(weapon, type), plan = this._recordedPlan(createMechanicalPlan(weapon, type, {variation, event}), type, variation, event);
    if (!this._play(plan, {priority: 1, category: 'handling'})) return false;
    this.playedMechanical++; this.lastWeaponId = plan.weaponId; this.lastAction = type; return true;
  }
  handling(event, weapon) {
    if (!this._ready() || !event || typeof event !== 'object') return false;
    weapon = weapon || event.weaponId;
    const variation = this._variation(weapon,`handling:${event.cue || event.phase}`), plan = createHandlingCuePlan(weapon,event,{variation});
    if (!this._play(plan,{priority:0,category:'handling'})) return false;
    this.playedHandlingCues++; this.lastHandlingCue = event.cue || event.phase; return true;
  }
  foley(type, weapon, event = {}) {
    if (!this._ready()) return false;
    const variation = this._variation(weapon, type), plan = this._recordedPlan(createMechanicalPlan(weapon, type, {variation, event}), type, variation, event);
    if (!this._play(plan, {priority: 0, category: 'handling', position: event.position})) return false;
    this.playedFoley++; this.lastFoley = type; return true;
  }
  async preview(weapon, {action = 'shot', event = {}} = {}) {
    if (this.active || this.disposed || hidden() || !getWeaponAudioProfile(weapon)) return false;
    this.stopPreview(); const serial = this.previewSerial; this.previewing = true;
    if (!await this.unlock({activate: false}) || serial !== this.previewSerial || this.active) { if (serial === this.previewSerial) this.stopPreview(); return false; }
    const variation = this._variation(weapon, action), weaponId = typeof weapon === 'string' ? weapon : weapon?.id;
    if (this.sampleBank?.ensure) try { await this.sampleBank.ensure(this.context, weaponId, action, variation, event); } catch {}
    if (serial !== this.previewSerial || this.active || this.disposed || hidden()) return false;
    const authored = action === 'shot' ? createShotPlan(weapon, {variation}) : createMechanicalPlan(weapon, action, {variation, event});
    const plan = this._recordedPlan(authored, action, variation, event);
    if (!this._play(plan, {category: action === 'shot' ? 'shot' : 'handling'})) { this.stopPreview(); return false; }
    this.previewCount++; this.lastWeaponId = plan.weaponId; this.lastAction = action;
    const drain=action==='shot'?RANGE_ACOUSTICS.openDuration+.12:1.05;
    this.previewTimer = setTimeout(() => { if (serial === this.previewSerial) this.stopPreview(); }, (plan.duration + drain) * 1000); return true;
  }
  stopPreview() {
    this.previewSerial++; clearTimeout(this.previewTimer); this.previewTimer = null;
    const wasPreviewing = this.previewing; this.previewing = false; if (wasPreviewing && !this.active) this._suspend();
  }
  impact(material = 'paper', distance = 0, score = 0, options = {}) {
    if (!this._ready()) return false;
    const variation = this._variation(`impact-${material}`, options.response?.outcome || 'contact');
    const plan = createImpactPlan(material, {response: options.response, weaponId:options.weaponId, variation, score});
    if (!plan) return false;
    const d = options.position ? sourceSpatial(options.position, this.listener).distance : Math.max(0, number(distance)), boost = (1 + d * .045) / (1 + d * .015);
    if (!this._play({...plan, layers: plan.layers.map(layer => ({...layer, gain: layer.gain * boost}))}, {...options, distance: d, priority: 1, category: 'impact'})) return false;
    this.playedImpacts++;
    this.lastImpact = {material: plan.material, outcome: plan.outcome, strength: plan.strength, ring: plan.ring, perforated: plan.perforated, destroyed: plan.destroyed, sourceWeaponId:plan.sourceWeaponId,effectKind:plan.effectKind,layers:plan.layers.length};
    return true;
  }
  targetRattle(strength=0,options={}){
    if(!this._ready())return false;strength=clamp(number(strength),0,1);if(strength<=0)return false;
    const variation=this._variation('target-suspension','rattle')%4,pitch=[1,.97,1.025,.989][variation],s=Math.sqrt(strength);
    const d=options.position?sourceSpatial(options.position,this.listener).distance:Math.max(0,number(options.distance)),boost=(1+d*.045)/(1+d*.015);
    const layers=[
      {kind:'noise',role:'chain',at:0,duration:.014+.012*strength,gain:.012+.025*s,frequency:2450*pitch,endFrequency:1800*pitch,filter:'bandpass',q:1.45},
      {kind:'noise',role:'chain',at:.028,duration:.024,gain:.007+.017*s,frequency:3300*pitch,endFrequency:2200*pitch,filter:'highpass',q:.8},
      {kind:'tone',role:'suspension',at:.006,duration:.12+.06*strength,gain:.003+.009*s,frequency:240*pitch,endFrequency:155*pitch,wave:'triangle'},
    ];
    if(!this._play({weaponId:'target-suspension',variation,layers:layers.map(layer=>({...layer,gain:layer.gain*boost})),duration:.20,echo:.02},{...options,distance:d,priority:0,category:'impact'}))return false;
    this.playedRattles++;this.lastRattle={strength,distance:d};return true;
  }
  _destroyGraph() {
    const c = this.context; for (const voice of [...this.voices]) voice.handle.stop(); this.voices.clear(); this.sources.clear();
    try { this.wind?.stop(); } catch {} this.windNodes?.forEach(disconnect);
    for (const channel of Object.values(this.channels)) { for (const bank of Object.values(channel.banks)) bank.nodes.forEach(disconnect); [channel.output,channel.hearingFilter,channel.hearingGain].forEach(disconnect); }
    this.output?.disconnect(); this.channels = {}; this.impulses = {};
    this.context = null; this.output = null; this.master = null; this.compressor = null; this.wind = null; this.windGain = null; this.windHearing = null; this.noise = null; this.windNodes = [];
    if (c) try { c.close().catch(() => {}); } catch {}
  }
  dispose() {
    if (this.disposed) return; this.stopPreview(); this.disposed = true; this.active = false;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._visibility);
    this.sampleBank?.dispose?.(); this._destroyGraph();
  }
}
