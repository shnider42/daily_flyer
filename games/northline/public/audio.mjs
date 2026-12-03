/** Procedural engine and tire audio; no fetches, samples, or autoplay. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export class EngineAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.volume = 0.35;
    this.running = false;
    this.lastGear = 1;
    this.lastDamage = 0;
    this.impactCooldown = 0;
  }

  async unlock() {
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContext) return false;
    try {
      if (!this.context) this.build(AudioContext);
      if (this.context.state === 'suspended') await this.context.resume();
      this.running = true;
      return this.context.state === 'running';
    } catch { return false; }
  }

  build(AudioContext) {
    const context = this.context = new AudioContext();
    this.master = context.createGain();
    this.master.gain.value = this.volume * 0.7;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -15;
    limiter.knee.value = 15;
    limiter.ratio.value = 5;
    this.master.connect(limiter);
    limiter.connect(context.destination);

    this.engineGain = context.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = context.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineFilter.Q.value = 0.7;
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.oscillators = [
      { type: 'sawtooth', multiplier: 1, gain: 0.6 },
      { type: 'triangle', multiplier: 0.5, gain: 0.5 },
      { type: 'square', multiplier: 2.01, gain: 0.12 },
    ].map(({ type, multiplier, gain }) => {
      const osc = context.createOscillator();
      const level = context.createGain();
      osc.type = type;
      osc.frequency.value = 40 * multiplier;
      level.gain.value = gain;
      osc.connect(level); level.connect(this.engineFilter); osc.start();
      return { osc, multiplier };
    });

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + white * 0.018) / 1.018;
      data[i] = white * 0.35 + brown * 2;
    }
    this.noiseBuffer = buffer;
    const source = context.createBufferSource();
    source.buffer = buffer; source.loop = true;
    this.tireFilter = context.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1600;
    this.tireFilter.Q.value = 1.5;
    this.tireGain = context.createGain();
    this.tireGain.gain.value = 0;
    source.connect(this.tireFilter); this.tireFilter.connect(this.tireGain); this.tireGain.connect(this.master); source.start();

    this.roadFilter = context.createBiquadFilter();
    this.roadFilter.type = 'lowpass';
    this.roadFilter.frequency.value = 300;
    this.roadGain = context.createGain();
    this.roadGain.gain.value = 0;
    source.connect(this.roadFilter); this.roadFilter.connect(this.roadGain); this.roadGain.connect(this.master);
  }

  setVolume(value) {
    this.volume = Number.isFinite(value) ? clamp(value, 0, 1) : 0.35;
    if (this.master) this.master.gain.setTargetAtTime(this.volume * 0.7, this.context.currentTime, 0.035);
  }

  update(car, dt = 1 / 60) {
    if (!this.context || this.context.state !== 'running' || !car) return;
    this.running = true;
    const now = this.context.currentTime;
    const rpm = clamp(Number.isFinite(car.rpm) ? car.rpm : 900 + Math.abs(car.speed || 0) * 14, 700, 8500);
    const speed = Math.abs(car.speed || 0);
    const power = car.spec?.power || 100;
    const cylinders = power > 300 ? 8 : power > 180 ? 6 : 4;
    const fundamental = rpm / 60 * cylinders / 4;
    for (const { osc, multiplier } of this.oscillators) osc.frequency.setTargetAtTime(fundamental * multiplier, now, 0.075);
    const load = clamp(car.throttle ?? car.input?.throttle ?? speed / 300, 0, 1);
    this.engineFilter.frequency.setTargetAtTime(450 + rpm * 0.23 + load * 500, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.032 + load * 0.065 + speed / 15000, now, 0.09);
    const slip = clamp(Math.abs(car.slip || 0), 0, 2);
    const skidding = car.skidding ? Math.max(0.2, slip) : Math.max(0, slip - 0.18);
    this.tireGain.gain.setTargetAtTime(Math.min(0.16, skidding * Math.min(1, speed / 170) * 0.13), now, 0.035);
    this.tireFilter.frequency.setTargetAtTime(1200 + Math.min(speed * 2, 900), now, 0.08);
    this.roadGain.gain.setTargetAtTime(Math.min(speed / 5000, 0.07), now, 0.12);
    this.impactCooldown = Math.max(0, this.impactCooldown - dt);
    if ((car.damage || 0) - this.lastDamage > 0.5 && this.impactCooldown <= 0) {
      this.cue('collision'); this.impactCooldown = 0.18;
    }
    this.lastDamage = car.damage || 0;
    this.lastGear = car.gear;
  }

  tone(frequency, duration, volume, delay = 0, type = 'sine', targetFrequency) {
    if (!this.context || this.context.state !== 'running') return;
    const start = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type; osc.frequency.setValueAtTime(frequency, start);
    if (targetFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(1, targetFrequency), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain); gain.connect(this.master);
    osc.start(start); osc.stop(start + duration + 0.03);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  cue(kind) {
    if (!this.context || this.context.state !== 'running') return;
    if (kind === 'collision') {
      const source = this.context.createBufferSource();
      source.buffer = this.noiseBuffer;
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 750;
      const now = this.context.currentTime;
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      source.connect(filter); filter.connect(gain); gain.connect(this.master);
      source.start(); source.stop(now + 0.19);
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
      this.tone(75, 0.16, 0.15, 0, 'triangle', 24);
    } else if (kind === 'countdown') this.tone(440, 0.12, 0.18, 0, 'sine');
    else if (kind === 'start') this.tone(880, 0.34, 0.22, 0, 'sine');
    else if (kind === 'finish') [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => this.tone(note, 0.35, 0.13, i * 0.12, 'triangle'));
    else if (kind === 'purchase') [659.25, 987.77].forEach((note, i) => this.tone(note, 0.22, 0.12, i * 0.09, 'sine'));
    else if (kind === 'checkpoint') this.tone(740, 0.09, 0.08, 0, 'sine');
    else if (kind === 'fail') this.tone(280, 0.35, 0.15, 0, 'triangle', 140);
  }

  stop() {
    this.running = false;
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const node of [this.engineGain, this.tireGain, this.roadGain]) node?.gain.setTargetAtTime(0, now, 0.035);
  }
}
