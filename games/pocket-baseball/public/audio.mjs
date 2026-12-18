/** Procedural ballpark audio. A gesture creates the graph; gameplay owns no audio state. */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo));
// Early reflections are closer and biased toward the Monster at Fenway.
// Open sandlots have only a handful of spectators and no stadium return.
const open = { crowd: .23, echo: 0, delay: 0, pan: 0 };
const stadium = { crowd: 1, echo: .8, delay: .086, pan: .38 };
const parks = {
  fenway: { crowd: 1, echo: 1.1, delay: .048, pan: -.64 },
  wrigley: { crowd: .95, echo: .65, delay: .075, pan: .33 },
  yankee: { crowd: 1.14, echo: 1.12, delay: .079, pan: .51 },
  shea: { crowd: 1.05, echo: .94, delay: .12, pan: -.46 },
  maple: open, sandlot: open, schoolyard: open,
};
const basePan = [0, .48, 0, -.48, 0];
// World x increases toward the first-base line. Keep distant sources audible
// as if field microphones were mixed in with the sound from behind the dish.
function position(point, base) {
  const distance = Math.hypot(point?.x || 0, point?.z || 0);
  return {
    pan: Number.isFinite(point?.x) ? clamp(point.x / (32 + distance * .44), -.78, .78) : (basePan[base] || 0),
    level: 1 / (1 + .009 * distance),
  };
}

export class BallparkAudio {
  constructor(enabled = true) {
    this.enabled = !!enabled; this.context = null; this.master = null;
    this.effects = null; this.crowdBus = null; this.music = null;
    this.noiseBuffers = new Map(); this.sources = new Set(); this.cooldowns = new Map();
    this.ambient = null; this.active = false; this.paused = false;
    this.lastStep = -Infinity; this.lastTime = 0;
    this.variation = 73031; this.park = stadium; this.voices = null; this.nextBackdrop = 18;
    this.lastAmbientUpdate = -Infinity; this.lastAmbientPhase = null;
  }
  async unlock() {
    if (!this.enabled) return;
    try {
      if (!this.context) {
        const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = this.context = new AudioContext();
        this.master = ctx.createGain(); this.master.gain.value = .56;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -12; limiter.knee.value = 14;
        limiter.ratio.value = 5; limiter.attack.value = .003; limiter.release.value = .19;
        this.master.connect(limiter); limiter.connect(ctx.destination);
        this.effects = ctx.createGain(); this.effects.gain.value = .9; this.effects.connect(this.master);
        this.crowdBus = ctx.createGain(); this.crowdBus.gain.value = .7; this.crowdBus.connect(this.master);
        this.music = ctx.createGain(); this.music.gain.value = .6; this.music.connect(this.master);
        this._noiseBuffer('white'); this._noiseBuffer('pink');
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { /* Audio availability must never interrupt play. */ }
  }
  get ready() { return this.enabled && this.context?.state === 'running' && !this.paused; }
  setEnabled(enabled) {
    this.enabled = !!enabled;
    if (this.master) this.master.gain.setTargetAtTime(enabled ? .56 : 0, this.context.currentTime, .04);
    if (!enabled) this._stopSources(); else this.unlock();
  }
  _random() {
    this.variation = (Math.imul(this.variation, 1664525) + 1013904223) >>> 0;
    return this.variation / 4294967296;
  }
  // A short loop of overlapping, indistinct voices. Each fragment has a
  // different fundamental, vowel colour, pitch contour and smooth endpoints.
  // Keep this low-bandwidth bed separate from the full-rate impact buffers.
  _stands() {
    if (this.voices) return this.voices;
    const rate = 12000, length = rate * 5;
    const buffer = this.context.createBuffer(1, length, rate), data = buffer.getChannelData(0);
    // Wavetable lookup keeps first-play cost low on phones.
    const sine = Float32Array.from({ length: 2048 }, (_, i) => Math.sin(i * Math.PI / 1024));
    for (let i = 0; i < 330; i++) {
      const start = Math.floor(this._random() * length), n = Math.round((.13 + this._random() * .52) * rate);
      const pitch = 105 + this._random() * 190, step = pitch * 2048 / rate;
      const drift = (.25 - this._random() * .58) / n, level = .018 + this._random() * .044;
      const formant = Math.round((470 + this._random() * 390) / pitch);
      for (let j = 0, phase = 0; j < n; j++) {
        const u = j / n, envelope = 4 * u * (1 - u);
        phase += step * (1 + j * drift);
        data[(start + j) % length] += level * envelope * (.52 * sine[phase & 2047]
          + sine[formant * phase & 2047] + .35 * sine[(formant + 3) * phase & 2047]);
      }
    }
    this.voices = buffer;
    return buffer;
  }
  _noiseBuffer(kind = 'white') {
    if (this.noiseBuffers.has(kind)) return this.noiseBuffers.get(kind);
    const ctx = this.context, buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 3), ctx.sampleRate), data = buffer.getChannelData(0);
    let smooth = 0, seed = kind === 'pink' ? 7919 : 2003;
    for (let i = 0; i < data.length; i++) {
      // Presentation randomness never consumes the simulation's seeded RNG.
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1;
      smooth = .975 * smooth + .025 * white;
      data[i] = kind === 'pink' ? clamp(smooth * 5, -1, 1) : white;
    }
    this.noiseBuffers.set(kind, buffer); return buffer;
  }
  _track(source, nodes = []) {
    this.sources.add(source);
    source.onended = () => { this.sources.delete(source); for (const node of [source, ...nodes]) { try { node.disconnect(); } catch {} } };
    return source;
  }
  _connect(node, bus = 'effects', pan = 0) {
    const target = this[bus] || this.master;
    if (pan && this.context.createStereoPanner) {
      const panner = this.context.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner); panner.connect(target); return panner;
    }
    node.connect(target); return null;
  }
  _allow(key, interval) {
    if (!this.ready) return false;
    const now = this.context.currentTime;
    if (now - (this.cooldowns.get(key) ?? -Infinity) < interval) return false;
    this.cooldowns.set(key, now); return true;
  }
  tone(frequency, duration = .12, volume = .1, type = 'sine', delay = 0, endFrequency = frequency, bus = 'effects', pan = 0) {
    if (!this.ready) return;
    const ctx = this.context, t = ctx.currentTime + Math.max(0, delay), d = Math.max(.015, duration);
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    if (type === 'organ' && ctx.createPeriodicWave) {
      // Drawbars at the fundamental, octave, fifth and upper partials.
      this.drawbars ??= ctx.createPeriodicWave(new Float32Array(9), Float32Array.of(0, 1, .58, .29, .39, .06, .09, .04, .11));
      osc.setPeriodicWave(this.drawbars);
    } else osc.type = type === 'organ' ? 'triangle' : type;
    osc.frequency.setValueAtTime(Math.max(20, frequency), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), t + d);
    gain.gain.setValueAtTime(.0001, t); gain.gain.linearRampToValueAtTime(clamp(volume, .0001, .8), t + Math.min(.006, d / 3));
    if (type === 'organ') gain.gain.linearRampToValueAtTime(volume * .79, t + d * .68);
    gain.gain.exponentialRampToValueAtTime(.0001, t + d);
    osc.connect(gain); const panner = this._connect(gain, bus, pan);
    this._track(osc, panner ? [gain, panner] : [gain]);
    osc.start(t); osc.stop(t + d + .02);
  }
  noise(duration, volume, { frequency = 1500, type = 'bandpass', delay = 0, attack = .003, endFrequency = frequency, pan = 0, bus = 'effects', color = 'white', q = .65, rate = 1 } = {}) {
    if (!this.ready) return;
    const ctx = this.context, t = ctx.currentTime + Math.max(0, delay), d = Math.max(.018, duration);
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = color === 'voices' ? this._stands() : this._noiseBuffer(color);
    source.loop = true;
    if (source.playbackRate) source.playbackRate.value = rate;
    filter.type = type; filter.frequency.setValueAtTime(Math.max(30, frequency), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), t + d); filter.Q.value = q;
    gain.gain.setValueAtTime(.0001, t); gain.gain.linearRampToValueAtTime(clamp(volume, .0001, .8), t + Math.min(attack, d * .5));
    if (color === 'voices') gain.gain.linearRampToValueAtTime(volume * .55, t + d * .4);
    gain.gain.exponentialRampToValueAtTime(.0001, t + d);
    source.connect(filter); filter.connect(gain); const panner = this._connect(gain, bus, pan);
    this._track(source, [filter, gain, ...(panner ? [panner] : [])]);
    source.start(t, this._random() * 2.98); source.stop(t + d + .025);
  }
  bat(quality = .6, hit = {}) {
    if (!this.ready) return;
    const barrel = clamp(hit.squared ?? quality, 0, 1);
    const speed = clamp(((hit.exitVelocity ?? (42 + quality * 70)) - 35) / 78, 0, 1);
    const level = .35 + .4 * speed + .25 * barrel;
    const wood = (.96 + this._random() * .08) * (1.24 - .26 * barrel);
    // Initial snap, wood resonance and the lower compression thump. Glancing
    // blows have a thin, higher clack. Solid hits drive a longer, deeper knock.
    this.noise(.043, .62 * level, { frequency: 3450 * wood, endFrequency: 1750, attack: .0006 });
    this.noise(.068, .42 * level, { frequency: 1650 * wood, q: 2.5, delay: .001, attack: .001 });
    this.tone(680 * wood, .086, .16 * level, 'triangle', .001, 632 * wood);
    this.tone(1410 * wood, .049, .081 * level, 'sine', .002, 1392 * wood);
    this.tone(265 * wood, .12, (.065 + .133 * barrel) * level, 'sine', 0, 148 * wood);
    if (this.park.echo) {
      const { echo, delay, pan } = this.park;
      this.noise(.22, .19 * level * echo, { frequency: 1650, endFrequency: 510, delay, pan });
      this.noise(.37, .125 * level * echo, { frequency: 1040, endFrequency: 340, delay: delay * 1.7, pan: -pan, attack: .016 });
    }
  }
  glove(hard = true, { pan = 0, level = 1 } = {}) {
    if (!this._allow('glove', .06)) return;
    const weight = (.91 + this._random() * .18) * (hard ? 1 : .66);
    this.noise(.044, level * (hard ? .44 : .22), { frequency: 1850 * weight, endFrequency: 640, attack: .001, pan });
    this.tone(195 * weight, .115, .205 * weight * level, 'sine', 0, 86, 'effects', pan);
    this.noise(.078, .26 * weight * level, { frequency: 550 * weight, q: 1.5, delay: .003, pan });
    // The leather folding over the pocket follows the initial ball impact.
    this.noise(.084, .096 * level, { frequency: 2750, endFrequency: 920, delay: .011 + .008 * this._random(), pan });
  }
  whoosh(power = false) {
    if (!this._allow('whoosh', .38)) return;
    this.noise(power ? .21 : .15, power ? .15 : .095, { frequency: 860, endFrequency: 3100, attack: .032 });
    this.noise(.145, power ? .095 : .06, { frequency: 2050, endFrequency: 440, delay: .036, attack: .013 });
  }
  footstep(hard = false, pan = 0) {
    const weight = .82 + this._random() * .36;
    this.noise(.066, hard ? .125 : .074, { frequency: 610 * weight, type: 'lowpass', pan, color: 'pink' });
    this.noise(.092, hard ? .055 : .029, { frequency: 2200 * weight, endFrequency: 940, delay: .01, pan });
  }
  slide(pan = 0, early = false) {
    if (!this._allow('slide', .31)) return;
    const duration = early ? .79 : .48;
    this.noise(duration, .165, { frequency: 2140, endFrequency: 530, attack: .045, pan });
    this.noise(duration * .85, .14, { frequency: 650, endFrequency: 280, attack: .075, color: 'pink', pan });
    this.noise(duration * .72, .083, { frequency: 3110, endFrequency: 1550, delay: duration * .26, pan });
    this.tone(118, .12, .075, 'sine', .014, 48, 'effects', pan);
  }
  tag(pan = 0) {
    // Fabric and a dull slap, distinct from a throw landing in a mitt.
    this.noise(.116, .14, { frequency: 1360, endFrequency: 360, pan });
    this.tone(130, .081, .10, 'sine', .006, 74, 'effects', pan);
  }
  crowd(big = false, homePlay = true) {
    if (!this._allow(big ? 'crowd-big' : 'crowd-small', big ? 1.2 : 1.55)) return;
    const duration = (big ? 4.5 : 1.8) * (.86 + this._random() * .28);
    const gain = (big ? .515 : .205) * this.park.crowd * (homePlay ? 1 : .77);
    for (const side of [-1, 1]) {
      const delay = .085 + this._random() * .11;
      this.noise(duration, gain, { color: 'voices', frequency: 870, endFrequency: 520, attack: big ? .34 : .16,
        delay, rate: (homePlay ? 1.14 : .76) + .3 * this._random(), bus: 'crowdBus', pan: side * .6 });
      this.noise(duration, gain * .6, { frequency: 1580, endFrequency: 780, attack: big ? .47 : .22,
        delay: delay + .1, color: 'pink', bus: 'crowdBus', pan: side * .58 });
    }
    if (big && homePlay) {
      // A pair of nearby fans with independent clap rhythms and a whistle.
      for (const side of [-1, 1]) {
        const interval = .17 + this._random() * .11;
        for (let i = 0; i < 5; i++) this.noise(.065, .065 + this._random() * .04,
          { frequency: 1800 + this._random() * 1450, delay: .36 + i * interval + this._random() * .079,
            attack: .001, q: 1.5, bus: 'crowdBus', pan: side * .72 });
      }
      const f = 1470 + this._random() * 430;
      this.tone(f, .57, .013, 'sine', .73, f * 1.17, 'crowdBus', .54);
    }
  }
  organ() {
    if (!this._allow('organ', 4.5)) return;
    const phrases = [[261.63, 329.63, 392, 523.25, 440, 523.25], [392, 329.63, 349.23, 392, 523.25],
      [349.23, 440, 523.25, 493.88, 440, 392, 523.25]];
    const notes = phrases[Math.floor(this._random() * phrases.length)];
    const beat = .135 + this._random() * .03;
    notes.forEach((n, i) => {
      const last = i === notes.length - 1, duration = last ? .44 : beat * 1.22;
      this.tone(n, duration, .066, 'organ', i * beat, n, 'music', -.19);
      if (!i || last) this.tone(n / 2, duration, .037, 'organ', i * beat, n / 2, 'music', .17);
    });
  }
  whistle() {
    if (!this._allow('whistle', .8)) return;
    this.tone(2300, .16, .027, 'sine', 0, 2200); this.tone(2350, .24, .022, 'sine', .20, 2180);
    this.noise(.38, .016, { frequency: 3500, attack: .02 });
  }
  _ambient() {
    if (!this.ready || this.ambient) return;
    const ctx = this.context, gain = ctx.createGain();
    gain.gain.value = .0001; gain.connect(this.crowdBus);
    // Different offsets and playback speeds prevent a fixed stereo loop.
    for (const side of [-1, 1]) {
      const source = ctx.createBufferSource();
      source.buffer = this._stands(); source.loop = true;
      if (source.playbackRate) source.playbackRate.value = 1 + side * .074;
      const panner = ctx.createStereoPanner?.();
      if (panner) { panner.pan.value = side * .72; source.connect(panner); panner.connect(gain); }
      else source.connect(gain);
      this._track(source, panner ? [panner] : []); source.start(0, this._random() * 4.9);
    }
    const air = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    air.buffer = this._noiseBuffer('pink'); air.loop = true;
    filter.type = 'bandpass'; filter.frequency.value = 1240; filter.Q.value = .88;
    air.connect(filter); filter.connect(gain);
    this._track(air, [filter]); air.start(); this.ambient = { gain };
    this.lastAmbientUpdate = -Infinity; this.lastAmbientPhase = null;
  }
  _wall(event) {
    if (!this._allow('wall', .15)) return;
    const { pan } = position(event);
    const ivy = event.zone === 'ivy', steel = event.zone === 'monster';
    const level = clamp((event.speed ?? 21) / 20, .15, 1);
    this.tone(ivy ? 88 : 118, .183, .142 * level, 'sine', 0, 52, 'effects', pan);
    this.noise(ivy ? .24 : .13, .214 * level, { frequency: ivy ? 1690 : 640, endFrequency: 380, pan });
    if (steel || event.kind === 'scoreboard') {
      this.tone(421, .32, .068 * level, 'triangle', .004, 415, 'effects', pan);
      this.tone(1371, .22, .024 * level, 'sine', .002, 1368, 'effects', pan);
    }
  }
  event(event, state = null) {
    if (!event || !this.ready) return;
    const type = event.type, park = state?.options?.park;
    const homeBatting = state?.battingSide !== 0 || state?.options?.mode === 'practice';
    this.park = parks[park] || stadium;
    if (type === 'contact') {
      if (event.bunt) {
        this.noise(.037, .116, { frequency: 1760, endFrequency: 760 });
        this.tone(440 + this._random() * 75, .079, .079, 'triangle', 0, 310);
      } else {
        this.bat(event.quality ?? .6, event);
        if (!event.foul && event.exitVelocity >= 93 && event.launchAngle >= 9 && event.launchAngle <= 43) this.crowd();
      }
    } else if (type === 'swing' && !event.bunt) this.whoosh(event.power);
    else if (type === 'pitch' && this._allow('pitch', .25)) {
      const pace = clamp((event.mph ?? 88) / 95, .45, 1.2);
      this.footstep(false, state?.pitch?.hand === 'L' ? .085 : -.085);
      this.noise(.175, .038 * pace, { frequency: 850, endFrequency: 2140, attack: .041 });
      const remaining = state?.pitch?.contactAt - state?.time;
      if (remaining > .17) this.noise(.17, .064 * pace, { frequency: 1160 * pace, endFrequency: 2790 * pace, delay: remaining - .17, attack: .08 });
    } else if (type === 'hit-by-pitch') {
      this.noise(.09, .15, { frequency: 480, type: 'lowpass' }); this.tone(88, .11, .075, 'sine', 0, 43); this.crowd(false);
    } else if (type === 'fielded' && event.kind !== 'carry' && event.kind !== 'pickoff') {
      const fielder = state?.fielders?.find(f => f.id === event.fielder);
      this.glove(event.kind !== 'pickup', position(fielder || state?.ball, event.base));
    } else if (type === 'throw' && state?.play?.throw?.kind !== 'carry') {
      const { pan, level } = position(state?.fielders?.find(f => f.id === event.from));
      this.noise(.13, .092 * level, { frequency: 890, endFrequency: 2510, attack: .022, pan });
    } else if (type === 'bounce' && this._allow('bounce', .08)) {
      const ball = state?.ball, speed = Math.hypot(ball?.vx || 0, ball?.vz || 0, ball?.vy || 0);
      const { pan, level } = position(ball);
      const hard = (ball?.z ?? 0) < 42 && Math.abs(ball?.x ?? 0) > 12 || park === 'sandlot';
      this.noise(.073, clamp(speed / 132, .037, .21) * level, { frequency: hard ? 1440 : 690, endFrequency: 370, pan });
    } else if (type === 'wall') { this._wall(event); this.crowd(false); }
    else if (type === 'home-run-impact') this._wall(event);
    else if (type === 'run' || type === 'hit' && event.homeRun) this.crowd(true, homeBatting);
    else if (type === 'slide') this.slide(basePan[event.base], event.quality === 'early');
    else if ((type === 'safe' || type === 'runner-home') && this._allow('base', .12)) {
      const runner = state?.runners?.find(r => r.id === event.runnerId);
      if (!runner?.sliding) this.footstep(true, basePan[event.base]);
    } else if (type === 'tag-call') {
      const point = state?.closePlay && state.closePlay.runnerId === event.runnerId ? state.closePlay.point : null;
      this.tag(position(point, event.base).pan);
      this.crowd(event.close === true, homeBatting === (event.call === 'safe'));
    } else if (type === 'review') this.crowd(event.overturned, homeBatting === (event.call === 'safe'));
    else if (type === 'out' && event.kind !== 'tag') {
      if (event.outs >= 3 || event.kind === 'strikeout') this.crowd(false, !homeBatting);
    } else if (type === 'result' && ['strike', 'ball', 'strikeout', 'walk'].includes(event.kind)
        && !state?.pitch?.deadBall && !state?.play) {
      const mph = state?.pitch?.mph ?? 90;
      this.glove(mph >= 76, { pan: clamp(state?.pitch?.target?.x || 0, -1, 1) * .14, level: clamp(mph / 91, .65, 1.14) });
    } else if (type === 'fielding-error') {
      this.glove(false, position(state?.ball)); this.crowd(false);
    } else if (type === 'pitching-change') { this.footstep(); this.crowd(false); }
    else if (type === 'mound-warning' || type === 'mound-offer') this.crowd(false);
    else if (type === 'mound-charge') { this.crowd(true); this.noise(.25, .045, { frequency: 1700, endFrequency: 650 }); }
    else if (type === 'fight-action') {
      if (event.action === 'jab') this.whoosh();
      else if (event.action === 'dodge') this.noise(.16, .055, { frequency: 2000, endFrequency: 900, attack: .03 });
      else this.noise(.075, .022, { frequency: 1200 });
    } else if (type === 'fight-hit' && !event.dodged) {
      this.noise(.065, event.blocked ? .065 : .12, { frequency: event.blocked ? 950 : 400, type: 'lowpass' });
      this.tone(event.blocked ? 155 : 90, .10, event.blocked ? .045 : .075, 'sine', 0, 48);
    } else if (type === 'fight-end') { this.whistle(); this.crowd(false); }
    else if (type === 'final') { this.organ(); this.crowd(true, event.winner !== 0); }
    else if (type === 'half') this.organ();
  }
  update(state, { active = true, paused = false } = {}) {
    const stopped = (!active || paused) && this.active && !this.paused;
    this.active = !!active; this.paused = !!paused;
    if (!this.context) return;
    if (stopped) this._stopSources();
    const time = state?.time || 0;
    if (time < this.lastTime - .5) { this.lastStep = -Infinity; this.cooldowns.clear(); }
    this.lastTime = time;
    if (!active || paused || !this.enabled || !this.ready) return;
    const park = state?.options?.park;
    this.park = parks[park] || stadium;
    this._ambient();
    const audioTime = this.context.currentTime;
    // The crowd envelope changes slowly. Send automation at 10 Hz instead of
    // rescheduling it on every display frame; play-state changes still react now.
    if (this.ambient && (state?.phase !== this.lastAmbientPhase || audioTime - this.lastAmbientUpdate >= .1 - 1e-6 || audioTime < this.lastAmbientUpdate)) {
      const tense = state?.strikes === 2 || state?.bases?.[1] || state?.bases?.[2];
      const late = state?.score && state.inning >= state.options?.innings && Math.abs(state.score[1] - state.score[0]) <= 1;
      const drama = state?.phase === 'brawl' ? .135 : state?.phase === 'live' ? .097
        : state?.phase === 'pitch' ? .029 : .049;
      const energy = (tense ? 1.24 : 1) * (late ? 1.19 : 1) * (.9 + Math.sin(time * .72) * .1);
      const gain = this.ambient.gain.gain;
      gain.cancelAndHoldAtTime?.(audioTime);
      gain.setTargetAtTime(drama * this.park.crowd * energy, audioTime, state?.phase === 'pitch' ? .16 : .33);
      if (time >= this.nextBackdrop && state?.phase === 'ready') {
        if (park === 'shea') {
          // A distant aircraft crossing the open end of Shea between pitches.
          for (const side of [-1, 1]) this.noise(5.4, .045, { frequency: 480, endFrequency: 180,
            color: 'pink', pan: side * .7, bus: 'crowdBus', delay: side === 1 ? 1.7 : 0, attack: 1.9 });
          this.tone(235, 4.6, .006, 'sine', 1.83, 165, 'crowdBus');
        } else if (park === 'yankee') {
          // Wheel clatter over the low rumble of the elevated train in right.
          this.noise(5.2, .076, { frequency: 245, endFrequency: 132, color: 'pink', pan: .53, bus: 'crowdBus', attack: 1.5 });
          for (let i = 0; i < 8; i++) this.noise(.22, .03, { frequency: 915, endFrequency: 425,
            color: 'pink', pan: .48, bus: 'crowdBus', delay: .81 + i * .215 + i % 2 * .076 });
        }
        this.nextBackdrop = time + 65 + this._random() * 35;
      }
      this.lastAmbientUpdate = audioTime; this.lastAmbientPhase = state?.phase;
    }
    const charging = state?.phase === 'brawl' && state.brawl?.stage === 'charge';
    if (time - this.lastStep < .16) return;
    const runner = state?.phase === 'live' && state.runners?.find(r => !r.out && !r.scored && !r.sliding && Math.abs(r.runVelocity) > 1.8);
    if (charging || runner && time - this.lastStep > clamp(1.7 / Math.abs(runner.runVelocity), .19, .34)) {
      this.lastStep = time;
      this.footstep(charging, runner ? position(runner).pan : 0);
    }
  }
  _stopSources() {
    for (const source of this.sources) { try { source.stop(); } catch {} }
    this.sources.clear(); this.ambient?.gain.disconnect(); this.ambient = null;
  }
  reset() { this._stopSources(); this.cooldowns.clear(); this.lastStep = -Infinity; this.lastTime = 0; this.nextBackdrop = 18; this.paused = false; }
  suspend() { this._stopSources(); if (this.context?.state === 'running') this.context.suspend().catch(() => {}); }
}
