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

// These are individual contacts. The simulation times each landing and skip.
function bodyHit(d) {
  let low = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / hz;
    low += 0.14 * (noise() - low);
    const phase = tau * (71 * t + 1.88 * (1 - Math.exp(-54 * t)));
    d[i] = (0.65 * Math.sin(phase) + 0.25 * Math.sin(phase * 2.21) +
      0.91 * low) * Math.exp(-24 * t) + noise() * 0.32 * Math.exp(-94 * t);
  }
}

function metal(d, rim) {
  // Short, damped chain slap on contact. The rim rings longer on landing.
  const strikes = rim ? [[0, 434, 1], [.014, 1530, .46], [.039, 946, .27]]
    : [[0, 870, .91], [.009, 1287, .51], [.023, 1880, .35], [.043, 679, .25]];
  for (const [start, pitch, level] of strikes) {
    const at = Math.round(start * hz);
    for (let i = 0; i + at < d.length; i++) {
      const t = i / hz, phase = tau * pitch * t;
      const ring = Math.exp(-t * (rim ? 19 : 72));
      d[at + i] += level * (ring * (0.32 * Math.sin(phase) +
        0.21 * Math.sin(phase * 2.69) + 0.13 * Math.sin(phase * 4.38)) +
        noise() * 0.65 * Math.exp(-t * 125));
    }
  }
}

function scrape(d) {
  let grain = 0;
  for (let i = 0; i < d.length; i++) {
    if (Math.random() < 0.007) grain = Math.random();
    grain *= 0.991;
    d[i] = noise() * (0.28 + 0.72 * grain);
  }
}

// Pool continuous sounds by material instead of running a loop per fallen rider.
function layer() {
  return { power: 0, pan: 0, speed: 0 };
}

function blend(layer, level, pan, speed) {
  const weight = level * level;
  layer.power += weight;
  layer.pan += weight * pan;
  layer.speed += weight * speed;
}

const panAt = (dx, ds) => dx / Math.sqrt(2.2 + dx * dx + 0.16 * ds * ds);

function gain(ctx, target, level) {
  const n = ctx.createGain();
  n.gain.value = level;
  n.connect(target);
  return n;
}

// Reserve headroom for simultaneous impacts, braking and race cues. Quiet
// passages pass unchanged. Peaks above 0.62 bend smoothly towards 0.95.
function output(ctx) {
  if (!ctx.createWaveShaper) return ctx.destination;
  const limiter = ctx.createWaveShaper();
  limiter.curve = Float32Array.from({length: 1025}, (_, i) => {
    const x = (i - 512) / 256;
    if (Math.abs(x) <= 0.62) return x;
    return Math.sign(x) * (0.62 + 0.33 * Math.tanh((Math.abs(x) - 0.62) / 0.33));
  });
  limiter.connect(ctx.destination);
  return gain(ctx, limiter, 0.5);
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
        this.master = gain(ctx, output(ctx), this.level);
        this.road = gain(ctx, this.master, 0);
        this.clips = {
          air: clip(ctx, 2.5, d => {
            for (let i = 0; i < d.length; i++) d[i] = noise();
          }),
          wheel: clip(ctx, 0.72, freewheel),
          crowd: clip(ctx, 4.8, spectators),
          snag: clip(ctx, 0.13, d => metal(d, false)),
          bike: clip(ctx, 0.32, d => metal(d, true)),
          body: clip(ctx, 0.23, bodyHit),
          scrape: clip(ctx, 1.13, scrape)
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
    const loop = (sample, type, freq, q = 0.7, side) => {
      const src = ctx.createBufferSource();
      src.buffer = this.clips[sample];
      src.loop = true;
      const level = gain(ctx, this.road, 0);
      let output = level;
      if (side !== undefined && ctx.createStereoPanner) {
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
      return { src, level, filter, pan: output.pan };
    };
    this.voices = {
      wind: loop('air', 'lowpass', 810),
      tyres: loop('air', 'bandpass', 1480),
      gravel: loop('air', 'bandpass', 420, 0.4),
      skid: loop('air', 'bandpass', 1780, 4.2),
      brakes: loop('air', 'bandpass', 1460, 5, 0),
      fabric: loop('scrape', 'lowpass', 1100, 0.8, 0),
      frame: loop('scrape', 'bandpass', 2450, 1.4, 0),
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

  // Keep the clearest contact of each type per mix tick. A nearby chain
  // reaction can move left to right without 32 identical transients piling up.
  wreck(rider, listener, own, hits, fabric, frame, stale) {
    const w = rider.wreck;
    const id = rider.id;
    let seen = this.falls[id];
    const fresh = seen?.count !== rider.crashes;
    if (fresh) this.falls[id] = seen = {count: rider.crashes, body: 0, bike: 0};
    for (const key of ['body', 'bike']) {
      const part = w[key], isBike = key === 'bike';
      const dx = part.x - listener.x, ds = part.s - listener.s;
      const d2 = dx * dx + ds * ds;
      const near = (own ? 1 : 0.72) / (1 + d2 / 39);
      const landed = part.hits > seen[key];
      seen[key] = part.hits;
      if (near < 0.025) continue;
      const pan = panAt(dx, ds);
      const speed = Math.hypot(part.v, part.vx);
      const drag = clamp((speed - 0.7) / 14) * clamp(1 - part.y * 8);
      if (drag) blend(isBike ? frame : fabric, near * drag, pan, speed);
      if (stale && w.age > 0.23) continue;
      const contact = (type, force, side) => {
        const level = near * (0.14 + 0.86 * force);
        if (level < 0.04 || level <= (hits[type]?.level ?? 0)) return;
        const receding = (ds * (part.v - listener.v) + dx * (part.vx - listener.vx)) /
          Math.sqrt(1 + d2);
        const pitch = 1.1 - force * 0.18 - receding / 340 + noise() * 0.085;
        hits[type] = { level, pan: side, pitch, own };
      };
      if (!isBike && fresh) {
        const force = w.severity * (w.kind === 'slide' ? 0.52 : 1);
        contact('snag', force, own ? w.side * 0.22 : pan);
      }
      if (landed) contact(key, part.impulse, pan);
    }
  }

  impacts(hits, t) {
    for (const type in hits) {
      const { level, pan, pitch, own } = hits[type];
      if (t < this.cooldown[type] && !own) continue;
      // Even the player's bouncing rims should resolve into separate skips.
      if (own && t < this.personal[type]) continue;
      this.cooldown[type] = t + (type === 'body' ? 0.127 : 0.086);
      if (own) this.personal[type] = t + 0.049;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.clips[type];
      src.playbackRate.value = pitch;
      const amplitude = type === 'body' ? 0.64 : type === 'bike' ? 0.41 : 0.34;
      const out = gain(ctx, this.road, level * amplitude);
      if (ctx.createStereoPanner) {
        const pos = ctx.createStereoPanner();
        pos.pan.value = pan;
        src.connect(pos);
        pos.connect(out);
      } else src.connect(out);
      src.start(t + (type === 'bike' ? 0.009 : 0));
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
      this.cooldown = {};
      this.personal = {};
      this.nextBell = 0;
      this.lastTime = 0;
    }
    const stale = race.time - this.lastTime > 0.24;
    this.lastTime = race.time;
    const listener = p.wreck?.body ?? p;
    const hits = {}, brakes = layer(), fabric = layer(), frame = layer();
    let left = 0, right = 0, speed = 0;
    for (const r of race.riders) {
      if (r.wreck) {
        this.wreck(r, listener, r === p, hits, fabric, frame, stale);
        continue;
      }
      const dx = r.x - listener.x, ds = r.s - listener.s;
      const near = 1 / (1 + (dx * dx + ds * ds) / 17);
      if (p === r || r.crash || near < 0.02) continue;
      const skid = clamp(Math.max((r.brake - 0.61) * 2.56, (0.64 - r.grip) * 2));
      if (skid) blend(brakes, near * skid * clamp(r.v / 11), panAt(dx, ds), r.v);
      if (dx < 0) left += near;
      else right += near;
      speed += near * r.v;
    }
    this.impacts(hits, t);

    const ride = (key, volume, rate, freq, glide = 0.08) => {
      const {src, level, filter} = this.voices[key];
      level.gain.setTargetAtTime(volume, t, glide);
      src.playbackRate.setTargetAtTime(Math.max(0.1, rate), t, 0.042);
      if (freq) filter.frequency.setTargetAtTime(freq, t, 0.07);
    };
    const surface = (key, mix, level, freq) => {
      const voice = this.voices[key];
      if (!mix.power) {
        if (voice.audible) voice.level.gain.setTargetAtTime(0, t, 0.046);
        voice.audible = false;
        return;
      }
      voice.audible = true;
      const speed = mix.speed / mix.power;
      voice.pan?.setTargetAtTime(mix.pan / mix.power, t, 0.034);
      ride(key, level * clamp(Math.sqrt(mix.power)), 0.68 + speed / 34, freq + speed * 45, 0.027);
    };
    surface('brakes', brakes, 0.24, 1080);
    surface('fabric', fabric, 0.49, 590);
    surface('frame', frame, 0.36, 1760);
    const v = p.crash ? 0 : p.v, rolling = clamp(v / 7);
    const rush = p.crash ? clamp(Math.abs(listener.v) / 32) * 0.5 : clamp(v / 23) * (1 - p.draft * 0.49);
    const legs = p.crash ? 0 : clamp(p.cadence / 45);
    const pack = speed / Math.max(0.001, left + right);
    const skid = Math.max(clamp((p.brake - 0.68) * 3), clamp((0.8 - p.grip) * 2.2));
    const fans = crowdAt(stage, p.s);
    const ambience = 1 - 0.29 * clamp(brakes.power + fabric.power + frame.power);
    ride('wind', ambience * rush * 0.51, 0.95, 420 + rush * 1260, 0.21);
    ride('tyres', rolling * (0.055 + v * 0.002), 0.59 + 0.019 * v, 940 + 51 * v);
    ride('gravel', p.onShoulder ? 0.32 * rolling : 0, 0.81, 225 + v * 18);
    ride('skid', rolling * skid * 0.29, 1.24, 1140 + 51 * v, 0.03);
    ride('hub', rolling * (0.48 - legs * 0.44), v / 11.7, 2800 + 105 * v);
    ride('chain', legs * (p.sprinting ? 0.46 : 0.31), p.cadence / 160, 2950);
    const groupLevel = clamp(pack / 9) * 0.26;
    ride('groupL', clamp(left / 3) * groupLevel, pack / 13.2);
    ride('groupR', clamp(right / 3) * groupLevel, pack / 12.5);
    ride('crowd', ambience * fans * 0.65, 1 + 0.017 * Math.sin(race.time), 5200, 0.47);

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
