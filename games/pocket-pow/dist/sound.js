// Four filtered noise beds share a mono sample. All transients use AudioContext
// time, so a missed animation frame doesn't stretch the start beeps or impacts.
const unit = n => Math.min(1, Math.max(0, Number(n) || 0));
const mix = (a, b, f) => a + (b - a) * f;

export class MountainAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.board = false;
    this.running = false;
    this.phase = 0;
  }

  // Call directly from a gesture, including gestures after returning to Safari.
  unlock() {
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx || this.ctx.state === 'closed') {
        const c = this.ctx = new AC();
        const master = this.master = c.createGain();
        master.gain.value = this.muted ? 0 : 0.8;
        const guard = c.createDynamicsCompressor();
        guard.threshold.value = -9;
        guard.knee.value = 7;
        guard.ratio.value = 6;
        guard.attack.value = 0.003;
        guard.release.value = 0.14;
        master.connect(guard).connect(c.destination);

        const sample = this.sample = c.createBuffer(1, Math.floor(c.sampleRate * 3.7), c.sampleRate);
        const data = sample.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.wind = this._bed('lowpass', 230, 0.65, 0.87);
        this.air = this._bed('bandpass', 1100, 0.8, 1.02);
        this.snow = this._bed('bandpass', 3300, 0.72, 1.13);
        this.edge = this._bed('bandpass', 620, 1.8, 0.98, true);
        this.last = -1;
        this.nextHit = this.nextPass = this.nextBoost = 0;
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // The run remains playable on devices where the audio API is unavailable.
      this.ctx?.close().catch(() => {});
      this.ctx = null;
    }
  }

  mute(value) {
    this.muted = !!value;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.012);
  }

  _bed(type, freq, q, rate, directional = false) {
    const c = this.ctx;
    const src = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    src.buffer = this.sample;
    src.playbackRate.value = rate;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    const pan = directional && c.createStereoPanner ? c.createStereoPanner() : null;
    src.connect(filter).connect(gain);
    if (pan) gain.connect(pan).connect(this.master);
    else gain.connect(this.master);
    src.start(0, Math.random() * this.sample.duration);
    return (volume, hz, t, side = 0) => {
      gain.gain.setTargetAtTime(volume, t, 0.037);
      if (hz) filter.frequency.setTargetAtTime(hz, t, 0.06);
      if (pan) pan.pan.setTargetAtTime(side, t, 0.04);
    };
  }

  update({running, speed, steer, brake, tuck, air, board, powder, crash, boost}, dt) {
    this.board = !!board;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!running || this.muted) {
      if (this.running) for (const bed of [this.wind, this.air, this.snow, this.edge]) bed(0, 0, t);
      this.running = false;
      return;
    }
    this.phase += Math.min(0.1, dt || 0);
    if (this.running && t - this.last < 1 / 45) return;
    this.running = true;
    this.last = t;
    const v = unit(speed / 37), p = unit(powder), turn = unit(Math.abs(steer));
    const jet = boost ? 1 : unit((speed - 36) / 12);
    const a = this.phase;
    const gust = 1 + 0.085 * Math.sin(a * 2.6) + 0.06 * Math.sin(a * 5.7);
    const exposed = (1 - unit(tuck) * 0.28) * gust * (crash ? 0.4 : 1);
    const contact = (1 - unit(air * 16)) * Math.sqrt(v);
    const carve = unit(0.72 * turn + 0.94 * unit(brake));
    const chatter = 1 + carve * (0.14 * Math.sin(a * 43) + 0.09 * Math.sin(a * 25));

    this.wind((0.11 + 0.49 * v + 0.11 * jet) * exposed, 190 + 385 * v * gust + 180 * jet, t);
    this.air((0.011 + 0.16 * v * v + 0.058 * jet) * exposed, 760 + 940 * v + 810 * jet, t);
    if (crash) {
      // Share the two carve voices with sliding gear. Roll from a coarse
      // scrape to a soft hiss as the body loses momentum.
      const roll = 0.84 + 0.21 * Math.sin(a * 16) + 0.15 * Math.sin(a * 39);
      this.snow(contact * 0.24 * roll, 1250 + 1480 * v - 420 * p, t);
      this.edge(contact * 0.49 * roll, (board ? 310 : 455) + 230 * v, t, 0.23 * Math.sin(a * 7));
      return;
    }
    this.snow(contact * (0.072 + carve * 0.092 + 0.031 * p) * chatter,
      (board ? 2050 : 2650) + 1550 * v - p * 1200, t);
    this.edge(contact * (0.055 + carve * 0.55) * chatter * (board ? 1.18 : 1),
      (board ? 315 : 480) + 345 * v + 240 * carve - 190 * p, t, (steer || 0) * -0.45);
  }

  _burst(noise, from, to, volume, duration, delay, shape, rise = 0) {
    const c = this.ctx, t = c.currentTime + delay, end = t + duration;
    const source = noise ? c.createBufferSource() : c.createOscillator();
    const gain = c.createGain();
    let pitch;
    if (noise) {
      source.buffer = this.sample;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = shape;
      pitch = filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source.type = shape;
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from, t);
    pitch.exponentialRampToValueAtTime(to, end);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + (rise || Math.min(0.018, duration * 0.06)));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    gain.connect(this.master);
    if (noise) source.start(t, Math.random() * (this.sample.duration - duration));
    else source.start(t);
    source.stop(end + 0.01);
  }

  event(name, value = 1) {
    if (this.muted || !this.ctx || this.ctx.state === 'closed') return;
    const tone = (hz, vol, sec, delay = 0, to = hz, wave = 'sine') =>
      this._burst(false, hz, to, vol, sec, delay, wave);
    const rush = (hz, to, vol, sec, delay = 0, q = 0.75, rise = 0) =>
      this._burst(true, hz, to, vol, sec, delay, q, rise);
    const t = this.ctx.currentTime;
    const pole = delay => {
      tone(480 + Math.random() * 75, 0.054, 0.08, delay, 210, 'triangle');
      rush(3600, 450, 0.32, 0.14, delay);
    };
    switch (name) {
      case 'click': tone(630, 0.064, 0.085, 0, 910); break;
      case 'count': tone(740, 0.16, 0.29, 0, 740, 'triangle'); break;
      case 'go':
        tone(1480, 0.17, 0.65, 0, 1480, 'triangle');
        if (!this.board) { pole(0.06); pole(0.117); }
        rush(720, 2400, 0.31, 0.58, 0.14);
        break;
      case 'pole': pole(0); break;
      case 'gate':
        rush(2900, 540, 0.26, 0.22);
        tone(1046, 0.095, 0.24);
        tone(1568, 0.077, 0.34, 0.055);
        break;
      case 'miss':
        tone(290, 0.11, 0.22, 0, 230, 'triangle');
        tone(213, 0.088, 0.26, 0.095, 160, 'triangle');
        break;
      case 'jump': rush(960, 4600, 0.52, 0.39); break;
      case 'grab':
        rush(2450, 850, 0.22, 0.136);
        tone(390, 0.073, 0.14, 0, 160, 'triangle');
        break;
      case 'spin':
        rush(840, 4300, 0.26, 0.37);
        tone(660, 0.06, 0.26, 0.03, 1320);
        break;
      case 'land': {
        const force = mix(0.22, 1, unit(value));
        tone(155, force * 0.23, 0.2, 0, 51);
        rush(680, 130, force * 1.06, 0.4);
        rush(2850, 630, force * 0.44, 0.52, 0.026);
        break;
      }
      case 'crash': {
        const hit = unit(value), force = mix(0.42, 1, hit);
        // Binding crack, body thump and displaced snow. Further collisions
        // follow the ragdoll's actual impacts rather than a preset sequence.
        tone(this.board ? 315 : 490, 0.105 * force, 0.095, 0, 116, 'triangle');
        rush(4810, 960, 0.49 * force, 0.135);
        tone(171, 0.31 * force, 0.24 + 0.16 * hit, 0.013, 39);
        rush(860, 135, 1.39 * force, 0.57, 0.009);
        rush(3550, 470, 0.58 * force, 0.61 + 0.5 * hit, 0.026, 0.77, 0.047);
        if (!this.board && hit > 0.765) pole(0.086);
        this.nextHit = t + 0.085;
        break;
      }
      case 'impact': {
        if (t < this.nextHit) break;
        this.nextHit = t + 0.102;
        const force = mix(0.24, 1, unit(value));
        tone(127 + Math.random() * 67, 0.23 * force, 0.22, 0, 48, 'triangle');
        rush(1450 + 1500 * Math.random(), 240, 0.72 * force, 0.38);
        break;
      }
      case 'smash':
        rush(1980, 290, 0.86, 0.31);
        tone(242, 0.24, 0.19, 0, 68, 'triangle');
        tone(590, 0.13, 0.27, 0.042, 784);
        tone(1175, 0.106, 0.39, 0.109, 1568);
        break;
      case 'pad':
        tone(392, 0.12, 0.25, 0, 784, 'triangle');
        tone(784, 0.09, 0.33, 0.066, 1175);
        rush(470, 2290, 0.59, 0.48, 0, 0.8, 0.092);
        break;
      case 'boost':
        if (t < this.nextBoost) break;
        this.nextBoost = t + 0.44;
        tone(88, 0.195, 0.58, 0, 340, 'triangle');
        rush(280, 3240, 0.95, 0.72, 0, 0.86, 0.158);
        break;
      case 'near':
        if (t < this.nextPass) break;
        this.nextPass = t + 0.22;
        rush(3100, 325, 0.65, 0.33, 0, 0.78, 0.067);
        tone(1568, 0.061, 0.17, 0.045, 1175);
        break;
      case 'switch':
        rush(860, 3050, 0.44, 0.27, 0, 0.78, 0.067);
        tone(523, 0.083, 0.23, 0.04, 784, 'triangle');
        break;
      case 'finish':
        [523, 659, 784, 1046].forEach((hz, i) => {
          tone(hz, 0.143, i === 3 ? 1.3 : 0.65, i * 0.108, hz, 'triangle');
          tone(hz * 2.005, 0.038, 0.46, i * 0.108);
        });
        break;
    }
  }
}
