import { crowdAt } from './scenery.js';

const clamp = n => Math.max(0, Math.min(1, n));
const noise = () => Math.random() * 2 - 1;
const hz = 22050;
const tau = Math.PI * 2;

// Bake the dense sounds once. Even at speed the ratchet doesn't schedule
// hundreds of Web Audio nodes a second.
function clip(ctx, seconds, fill) {
  const buffer = ctx.createBuffer(1, Math.round(hz * seconds), hz);
  const d = buffer.getChannelData(0);
  fill(d);
  for (let i = 0; i < 64; i++) {
    d[i] *= i / 64;
    d[d.length - i - 1] *= i / 64;
  }
  return buffer;
}

function freewheel(d) {
  // Four wheel turns, 24 clicks per turn. A pawl snaps against a metal shell.
  for (let j = 0; j < 96; j++) {
    const at = Math.round(j * d.length / 96 + 7 + noise() * 3);
    const level = 0.63 + noise() * 0.2 + (j % 8 === 0 ? 0.17 : 0);
    for (let i = 0; i < 115; i++) {
      const phase = i * tau / hz;
      d[at + i] = level * Math.exp(-i / 32) * (0.45 * noise() +
        0.36 * Math.sin(2600 * phase) + 0.19 * Math.sin(4650 * phase));
    }
  }
}

function spectators(d) {
  // Short overlapping shouts with jittered pitches and a bed of applause.
  let low = 0, breath = 0;
  for (let i = 0; i < d.length; i++) {
    low += 0.21 * (noise() - low);
    breath += 0.095 * (low - breath);
    d[i] = (low - breath) * 0.42;
  }
  const vowel = new Float32Array(1024);
  for (let i = 0; i < vowel.length; i++) {
    const t = tau * i / vowel.length;
    vowel[i] = Math.sin(t) + 0.57 * Math.sin(2 * t) + 0.18 * Math.sin(3 * t);
  }
  for (let j = 0; j < 85; j++) {
    const start = Math.floor(Math.random() * d.length);
    const samples = Math.floor(hz * (0.55 + 0.38 * noise()));
    const pitch = (310 + 150 * noise()) * vowel.length / hz;
    let phase = 0;
    for (let i = 0; i < samples; i++) {
      const u = i / samples, rise = 4 * u * (1 - u);
      phase += pitch * (0.92 + rise * 0.35 + noise() * 0.17);
      d[(start + i) % d.length] += 0.042 * rise * vowel[phase & 1023];
    }
  }
  for (let j = 0; j < 240; j++) {
    const start = Math.floor(Math.random() * (d.length - 850));
    const gain = 0.22 + noise() * 0.14;
    for (let i = 0; i < 850; i++) d[start + i] += gain * noise() * Math.exp(-i / 155);
  }
}

function tumble(d) {
  // Rubber sliding, the rider hitting the ground, then frame and rims rattling.
  let bass = 0;
  for (let i = 0; i < d.length; i++) {
    bass += 0.13 * (noise() - bass);
    d[i] = (0.2 * noise() + bass * 0.51) * Math.exp(-3 * i / hz);
  }
  for (const [start, pitch, gain] of [
    [0, 113, 0.81], [0.095, 76, 0.67], [0.18, 634, 0.51],
    [0.24, 984, 0.28], [0.45, 411, 0.29], [0.68, 826, 0.2], [0.83, 583, 0.13]
  ]) {
    const at = Math.round(start * hz);
    for (let i = 0; i < hz * 0.34; i++) {
      const t = i / hz, phase = tau * pitch * t;
      d[at + i] += gain * Math.exp(-t * 22) * (0.55 * Math.sin(phase) +
        0.27 * Math.sin(phase * 2.69) + noise() * 0.58);
    }
  }
}

function gain(ctx, target, level) {
  const n = ctx.createGain();
  n.gain.value = level;
  n.connect(target);
  return n;
}

export class RaceSound {
  constructor() {
    this.level = 0.65;
  }

  unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || this.disabled) return;
    try {
      const ctx = this.ctx || (this.ctx = new Audio());
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!this.master) {
        this.master = gain(ctx, ctx.destination, this.level);
        this.road = gain(ctx, this.master, 0);
        this.clips = {
          air: clip(ctx, 2.5, d => {
            for (let i = 0; i < d.length; i++) d[i] = noise();
          }),
          wheel: clip(ctx, 0.72, freewheel),
          crowd: clip(ctx, 4.8, spectators),
          fall: clip(ctx, 1.25, tumble)
        };
      }
    } catch {
      // An unavailable audio device should never prevent a race.
      this.disabled = true;
      this.ctx = null;
    }
  }

  volume(level) {
    this.level = clamp(level);
    if (this.ctx) this.master.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.03);
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    const t = this.ctx.currentTime;
    this.road.gain.setTargetAtTime(0, t, 0.02);
    for (const voice of Object.values(this.voices)) voice.src.stop(t + 0.14);
  }

  start() {
    const ctx = this.ctx;
    const loop = (sample, type, freq, q = 0.7, side = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = this.clips[sample];
      src.loop = true;
      const level = gain(ctx, this.road, 0);
      let output = level;
      if (side && ctx.createStereoPanner) {
        output = ctx.createStereoPanner();
        output.pan.value = side;
        output.connect(level);
      }
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      src.connect(filter);
      filter.connect(output);
      src.start(0, Math.random() * src.buffer.duration);
      return { src, level, filter };
    };
    this.voices = {
      wind: loop('air', 'lowpass', 810),
      tyres: loop('air', 'bandpass', 1480),
      gravel: loop('air', 'bandpass', 420, 0.4),
      skid: loop('air', 'bandpass', 1780, 4.2),
      hub: loop('wheel', 'lowpass', 4900, 0.7, 0.19),
      chain: loop('wheel', 'lowpass', 2800, 0.7, -0.16),
      groupL: loop('wheel', 'lowpass', 3500, 0.7, -0.68),
      groupR: loop('wheel', 'lowpass', 3500, 0.7, 0.68),
      crowd: loop('crowd', 'lowpass', 5500, 0.7, -0.23)
    };
    this.playing = true;
    this.road.gain.setTargetAtTime(1, ctx.currentTime, 0.04);
  }

  note(hz, length, volume, delay = 0, type = 'sine', target = this.master) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = gain(ctx, target, 0);
    osc.connect(env);
    osc.type = type;
    osc.frequency.value = hz;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.start(t);
    osc.stop(t + length + 0.01);
  }

  cue(name) {
    if (!this.ctx || !this.level) return;
    if (name === 'click') this.note(880, 0.052, 0.082, 0, 'triangle');
    if (name === 'tick') this.note(587, 0.26, 0.24, 0, 'triangle');
    if (name === 'go') {
      this.note(1175, 0.61, 0.24, 0, 'triangle');
      this.note(1760, 0.32, 0.08);
    }
    if (name === 'finish' || name === 'sprint') {
      const notes = name === 'finish' ? [587, 740, 880, 1175, 1480] : [880, 1175];
      notes.forEach((f, i) => {
        this.note(f, 0.78, 0.15, i * 0.11, 'triangle');
        this.note(f * 2.01, 0.43, 0.039, i * 0.11);
      });
    }
  }

  update(race, stage) {
    if (!this.ctx || !this.level) {
      this.pause();
      return;
    }
    // AudioParam smoothing fills the gaps, even on 120 Hz displays.
    if (this.playing && this.race === race && race.time >= this.lastTime &&
        race.time - this.lastTime < 1 / 30 - 1e-6) return;
    if (!this.playing) this.start();
    const ctx = this.ctx, t = ctx.currentTime, p = race.player;
    if (race !== this.race || race.time < this.lastTime) {
      this.race = race;
      this.falls = [];
      this.nextBell = this.nextFall = 0;
    }
    this.lastTime = race.time;
    let left = 0, right = 0, speed = 0, impact = 0;
    for (const r of race.riders) {
      const dx = r.x - p.x, ds = r.s - p.s;
      const near = 1 / (1 + (dx * dx + ds * ds) / 17);
      if (r.crashes > (this.falls[r.id] || 0)) {
        impact = Math.max(impact, r === p ? 1 : near * 0.65);
      }
      this.falls[r.id] = r.crashes;
      if (p === r || r.crash || near < 0.02) continue;
      if (dx < 0) left += near;
      else right += near;
      speed += near * r.v;
    }
    if (impact > 0.075 && (impact === 1 || race.time > this.nextFall)) {
      this.nextFall = race.time + 0.32;
      const src = ctx.createBufferSource();
      src.buffer = this.clips.fall;
      src.playbackRate.value = 1 + noise() * 0.09;
      src.connect(gain(ctx, this.road, impact * 0.78));
      src.start();
    }

    const ride = (key, volume, rate, freq, glide = 0.08) => {
      const {src, level, filter} = this.voices[key];
      level.gain.setTargetAtTime(volume, t, glide);
      src.playbackRate.setTargetAtTime(Math.max(0.1, rate), t, 0.042);
      if (freq) filter.frequency.setTargetAtTime(freq, t, 0.07);
    };
    const v = p.crash ? 0 : p.v, rolling = clamp(v / 7);
    const rush = clamp(v / 23) * (1 - p.draft * 0.49);
    const legs = p.crash ? 0 : clamp(p.cadence / 45);
    const pack = speed / Math.max(0.001, left + right);
    const skid = Math.max(clamp((p.brake - 0.68) * 3), clamp((0.8 - p.grip) * 2.2));
    const fans = crowdAt(stage, p.s);
    ride('wind', rush * 0.51, 0.95, 420 + rush * 1260, 0.21);
    ride('tyres', rolling * (0.055 + v * 0.002), 0.59 + 0.019 * v, 940 + 51 * v);
    ride('gravel', p.onShoulder ? 0.32 * rolling : 0, 0.81, 225 + v * 18);
    ride('skid', rolling * skid * 0.29, 1.24, 1140 + 51 * v, 0.03);
    ride('hub', rolling * (0.48 - legs * 0.44), v / 11.7, 2800 + 105 * v);
    ride('chain', legs * (p.sprinting ? 0.46 : 0.31), p.cadence / 160, 2950);
    const groupLevel = clamp(pack / 9) * 0.26;
    ride('groupL', clamp(left / 3) * groupLevel, pack / 13.2);
    ride('groupR', clamp(right / 3) * groupLevel, pack / 12.5);
    ride('crowd', fans * 0.65, 1 + 0.017 * Math.sin(race.time), 5200, 0.47);

    if (fans && race.time >= this.nextBell) {
      const pitch = 690 + noise() * 206;
      for (const delay of [0, 0.136 + noise() * 0.041]) {
        this.note(pitch, 0.42, 0.094 * fans, delay, 'sine', this.road);
        this.note(pitch * 1.52, 0.31, 0.063 * fans, delay, 'sine', this.road);
        this.note(pitch * 2.73, 0.19, 0.03 * fans, delay, 'sine', this.road);
      }
      this.nextBell = race.time + 1.9 + noise() * 1.17;
    }
  }
}
