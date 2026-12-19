// Original effects and instrumental music synthesized on-device. No samples to download.
const TAU = Math.PI * 2;
const clamp = x => Math.min(1, Math.max(0, Number(x) || 0));
const pitch = semitones => 2 ** (semitones / 12);
const target = (param, value, now, time = .04) => param.setTargetAtTime(value, now, time);

function gain(ctx, dest, initial = 1) {
  const node = ctx.createGain();
  node.gain.value = initial;
  node.connect(dest);
  return node;
}

function filter(ctx, dest, type, frequency, q = .7) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.connect(dest);
  return node;
}

function source(ctx, dest, buffer, loop = false) {
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.loop = loop;
  node.connect(dest);
  return node;
}

// Several unequal combustion cycles give the low exhaust note a lumpy idle.
// Each cycle has an exhaust thump, valve chatter and a short reflected pulse.
function exhaust(ctx) {
  const n = 800;
  const cycles = 36;
  const buf = ctx.createBuffer(1, n * cycles, n * 40);
  const out = buf.getChannelData(0);
  for (let j = 0; j < cycles; ++j) {
    const strength = .65 + .25 * Math.random() + .1 * Math.sin(j * Math.PI / 3);
    const offset = .038 * Math.random();
    for (let i = 0; i < n; ++i) {
      const t = (i / n + offset) % 1;
      const v = .29 * Math.sin(TAU * t) + .25 * Math.sin(TAU * t * 2)
        + 1.4 * Math.sin(TAU * t * 4) * Math.exp(-9 * t)
        + .77 * Math.sin(TAU * t * 13) * Math.exp(-18 * t)
        + .32 * Math.sin(TAU * t * 29) * Math.exp(-20 * t)
        + .11 * Math.sin(TAU * t * 7) + .065 * Math.sin(TAU * t * 10)
        + (Math.random() - .5) * .45 * Math.exp(-13 * t);
      out[j * n + i] = Math.tanh(v * 1.65) * strength;
    }
  }
  return buf;
}

function motor(ctx, dest, sample, rear) {
  const pan = rear && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) pan.connect(dest);
  const output = gain(ctx, pan || dest, 0);
  const level = output.gain;
  const tone = filter(ctx, output, 'lowpass', 1800);
  const loop = source(ctx, tone, sample, true);
  loop.start(0, rear ? .45 : 0);
  return { pan, level, tone: tone.frequency, rate: loop.playbackRate };
}

// The freight train uses three looped mono voices regardless of its car count.
// All partials on the horn and diesel complete whole cycles in one second.
function freightSamples(ctx) {
  const horn = ctx.createBuffer(1, RATE, RATE);
  const diesel = ctx.createBuffer(1, RATE, RATE);
  const wheels = ctx.createBuffer(1, Math.round(RATE * 17.5 / 23), RATE);
  const brass = horn.getChannelData(0), motor = diesel.getChannelData(0);
  const rail = wheels.getChannelData(0);
  // Five slightly beating air chimes through a saturated brass bell.
  const wave = new Float32Array(2048);
  for (let i = 0; i < wave.length; ++i) {
    const p = TAU * i / wave.length;
    wave[i] = Math.tanh(1.45 * Math.sin(p) + .91 * Math.sin(2 * p) +
      .68 * Math.sin(3 * p) + .41 * Math.sin(4 * p) + .22 * Math.sin(5 * p));
  }
  let low = 0, air = 0;
  for (let i = 0; i < RATE; ++i) {
    const p = TAU * i / RATE, n = Math.random() - .5;
    const flutter = 4 * Math.sin(5 * p) + 10 * Math.sin(2 * p);
    const j = i * wave.length / RATE;
    brass[i] = .31 * wave[(311 * j + flutter) & 2047] + .28 * wave[(369 * j + 173) & 2047]
      + .26 * wave[(416 * j - flutter + 450) & 2047] + .23 * wave[(493 * j + 775) & 2047]
      + .17 * wave[(624 * j + flutter) & 2047] + .09 * n;
    low += .069 * (n - low);
    const pulse = .76 + .24 * Math.sin(15 * p);
    motor[i] = pulse * Math.tanh(.57 * Math.sin(60 * p) + .27 * Math.sin(121 * p)
      + .24 * Math.sin(179 * p) + .13 * Math.sin(612 * p) + 2 * low);
  }
  for (let i = 0; i < rail.length; ++i) {
    const n = Math.random() - .5;
    low += .046 * (n - low);
    air += .49 * (n - air);
    rail[i] = 2.7 * low + .38 * air + .041 * Math.sin(367 * TAU * i / rail.length);
  }
  // Two bogies per car, each carrying a pair of axles over a rail joint.
  for (const axle of [1.4, 3.4, 14.1, 16.1]) {
    const at = Math.round(axle * RATE / 23);
    for (let i = 0; i < RATE * .18; ++i) {
      const t = i / RATE;
      rail[(at + i) % rail.length] += .56 * Math.sin(TAU * 126 * t) * Math.exp(-37 * t)
        + .25 * Math.sin(TAU * 811 * t) * Math.exp(-47 * t)
        + (Math.random() - .5) * Math.exp(-92 * t);
    }
  }
  return {horn, diesel, wheels};
}

function freightVoice(ctx, dest, sample) {
  const pan = ctx.createStereoPanner?.();
  if (pan) pan.connect(dest);
  const out = gain(ctx, pan || dest, 0);
  const tone = filter(ctx, out, 'lowpass', 1500);
  const loop = source(ctx, tone, sample, true);
  loop.start();
  return {loop, pan, level: out.gain, tone: tone.frequency};
}

function moveVoice(v, now, distance, lateral, closing, volume, rate = 1) {
  const falloff = clamp(1 - distance / 400) / (1 + distance / 78);
  target(v.level, falloff * volume, now, .052);
  target(v.tone, 850 + 5500 * falloff, now, .09);
  target(v.loop.playbackRate, rate * 343 / (343 - closing), now, .06);
  if (v.pan) target(v.pan.pan, .88 * lateral / Math.max(10, distance), now, .075);
}

// Guitar, bass and percussion one-shots for the original track "Switchback".
// A short pick impulse excites a fractional-delay string. Damping the high
// partials faster than the fundamental leaves a ringing tail on open chords.
const RATE = 24000;
function string(hz, muted, bass) {
  const delay = RATE / hz - .5;
  const n = Math.floor(delay);
  const f = delay - n;
  const a = new Float32Array(n + 2);
  const decay = muted ? .945 : bass ? .997 : .995;
  let k = 0, last = 0, hiss = 0;
  for (let i = 0; i < a.length; ++i) {
    const angle = TAU * i / a.length;
    hiss = .58 * hiss + .42 * (Math.random() * 2 - 1);
    a[i] = .55 * Math.sin(angle) + .2 * Math.sin(angle * 2) +
      .11 * Math.sin(angle * 3) + (bass ? .22 : .87) * hiss;
  }
  return () => {
    if (++k === a.length) k = 0;
    const sample = (1 - f) * a[(k + 2) % a.length] + f * a[(k + 1) % a.length];
    a[k] = .5 * (sample + last) * decay;
    last = sample;
    return sample;
  };
}

function guitar(ctx, kind, note) {
  const bass = kind === 'bass', lead = kind === 'lead', muted = kind === 'chug';
  const buf = ctx.createBuffer(bass || lead ? 1 : 2,
    (muted ? .31 : bass ? 1.25 : 1.8) * RATE, RATE);
  for (let ch = 0; ch < buf.numberOfChannels; ++ch) {
    const pcm = buf.getChannelData(ch);
    const hz = 73.416 * pitch(note + (bass ? -12 : lead ? 24 : ch ? .056 : -.04));
    const root = string(hz, muted, bass);
    const fifth = string(hz * 1.498, muted, false);
    const octave = string(hz * 2.003, muted, false);
    let dc = 0, cone = 0, cone2 = 0, low = 0, cab = 0;
    for (let i = ch * 127; i < pcm.length; ++i) {
      const t = i / RATE;
      let v = root();
      if (!bass && !lead) {
        if (i > 68) v += .7 * fifth();
        if (i > 116) v += .48 * octave();
      }
      const pick = (Math.random() - .5) * Math.max(0, 1 - 105 * t);
      low += (bass ? .064 : .12) * (v - low);
      const amp = Math.tanh((v - low * (bass ? .18 : .65) + pick * .38) * (bass ? 2.15 : 5.3));
      dc += (bass ? .005 : .021) * (amp - dc);
      cone += (bass ? .22 : .61) * (amp - dc - cone);
      cone2 += .57 * (cone - cone2);
      cab += .15 * (cone2 - cab);
      const envelope = Math.min(1, t * 520, (pcm.length - i) / 860) *
        Math.exp(-t * (muted ? 8.2 : bass ? .9 : .35));
      pcm[i] = (cone2 - cab * (bass ? .1 : .42)) * envelope;
    }
  }
  return buf;
}

function drum(ctx, kind) {
  const kick = kind === 'kick', snare = kind === 'snare', tom = kind === 'tom';
  const decay = { kick: 14, snare: 13, tom: 9, hat: 43, open: 8, crash: 2.6 }[kind];
  const buf = ctx.createBuffer(1, Math.ceil(5.5 * RATE / decay), RATE);
  const pcm = buf.getChannelData(0);
  let low = 0, prev = 0, angle = 0, ring = 0;
  for (let i = 0; i < pcm.length; ++i) {
    const t = i / RATE;
    const noise = Math.random() * 2 - 1;
    low += .44 * (noise - low);
    const high = noise - prev;
    prev = noise;
    angle += TAU / RATE * ((kick ? 54 : tom ? 116 : 182) +
      (kick ? 188 : 69) * Math.exp(-t * (tom ? 22 : 97)));
    const skin = Math.sin(angle) + .32 * Math.sin(1.85 * angle);
    let v;
    if (kick) v = Math.tanh(1.6 * skin + .8 * noise * Math.exp(-t * 330));
    else if (snare) v = Math.tanh(.91 * skin * Math.exp(-12 * t) + low * 1.4 + high * .47);
    else if (tom) v = Math.tanh(skin + .56 * low * Math.exp(-21 * t));
    else {
      ring = .71 * ring + high * .29;
      v = .64 * high - .35 * ring + .14 * Math.sin(35431 * t) * Math.sin(9373 * t);
    }
    pcm[i] = v * Math.exp(-decay * t) * Math.min(1, i / 14);
  }
  return buf;
}

const beat = 60 / 158;
const verse = [0, 0, 3, 5, 0, 0, 10, 5];
const climb = [3, 5, 8, 10];
const chorus = [8, 3, 10, 5, 8, 3, 5, 0];
const leadLine = [
  [0, 3, 7, 5], [3, -1, 2, 0], [5, 5, 8, 7], [5, -1, 2, -1],
  [0, 3, 7, 5], [10, 7, 5, 3], [2, -1, 5, 2], [0, -1, -1, -1]
];
const bridge = [0, 1, 0, 5, 0, 1, 8, 10];
// Intro, verse, build, hook, second verse, hook, half-time breakdown and final hook.
const score = [...climb, ...verse, ...verse, ...climb, ...chorus, ...verse,
  ...climb, ...chorus, ...bridge, ...chorus, ...chorus];

class Band {
  constructor(ctx, bus) {
    this.ctx = ctx;
    this.bus = bus;
    this.samples = new Map();
    this.step = 0;
    this.next = 0;
    this.tick = this.tick.bind(this);
    // Generate at most one instrument per task so tapping Music doesn't block
    // touch input while the full set of guitar notes is synthesized.
    this.queue = [
      ['kick'], ['hat'], ['crash'], ['chord', 6], ['bass', 6], ['snare'], ['open'],
      ['chord', 12], ['bass', 12], ['tom'], ['chord'], ['bass'], ['chug'],
      ['lead'], ['lead', 6], ['lead', 12]
    ];
  }

  sample(voice, note = 0) {
    const stringed = ['chug', 'chord', 'lead', 'bass'].includes(voice);
    const key = stringed ? Math.round(note / 6) * 6 : 0;
    const id = voice + key;
    if (!this.samples.has(id)) {
      this.samples.set(id, stringed ? guitar(this.ctx, voice, key) : drum(this.ctx, voice));
    }
    return {buffer: this.samples.get(id), rate: pitch(note - key)};
  }

  play(voice, note, length, volume, when) {
    const env = gain(this.ctx, this.bus, volume);
    const {buffer, rate} = this.sample(voice, note);
    const sample = source(this.ctx, env, buffer);
    sample.playbackRate.value = rate;
    if (voice === 'lead') {
      sample.playbackRate.setValueAtTime(rate * .97, when);
      sample.playbackRate.linearRampToValueAtTime(rate, when + .04);
      for (let j = 1; j < length * 12; j++) {
        sample.playbackRate.linearRampToValueAtTime(rate * (j % 2 ? .993 : 1.007), when + j / 12);
      }
    }
    sample.start(when);
    if (length > 0) {
      env.gain.setValueAtTime(volume, when + length * .86);
      env.gain.linearRampToValueAtTime(0, when + length);
      sample.stop(when + length + .006);
    }
  }

  arrange(bar, n, t) {
    const part = score[bar];
    const hook = bar >= 60 || (bar >= 24 && bar < 32) || (bar >= 44 && bar < 52);
    const half = bar >= 52 && bar < 60;
    const build = bar < 4 || (bar >= 20 && bar < 24) || (bar >= 40 && bar < 44);
    const fill = (bar % 8 === 3 || bar === 31 || bar === 39) && n >= 12;
    const play = (voice, vol, note = 0, beats = 0) => this.play(voice, note, beats * beat, vol, t);
    if (n === 0 && (bar % 4 === 0 || hook && bar % 2 === 0)) play('crash', .27);
    if (fill) {
      play(n < 14 ? 'snare' : 'tom', .39, n === 15 ? -5 : 0);
    } else {
      if ((half ? n === 8 : n === 4 || n === 12)) play('snare', .5);
      if (!(n % 2)) play(hook || n === 14 ? 'open' : 'hat', n % 4 ? .11 : .16);
    }
    if ((half ? [0, 3, 6, 11, 14] : hook ? [0, 6, 8, 10] : [0, 3, 6, 8, 11]).includes(n))
      play('kick', .56);
    if (hook || build) {
      if ([0, 4, 6, 10, 12, 14].includes(n)) {
        const duration = n === 0 || n === 6 ? 1 : .5;
        play('chord', .31, part, duration);
        play('bass', .29, part, duration);
      }
      if (hook && n % 4 === 0) {
        const melody = leadLine[(bar % 8 + (bar < 32 ? 0 : 4)) % 8];
        const i = n / 4;
        if (melody[i] >= 0) play('lead', .17, melody[i], melody[i + 1] === -1 ? 2 : 1);
      }
    } else if ((half ? [0, 3, 6, 11, 14] : [0, 2, 3, 6, 8, 10, 11, 14]).includes(n)) {
      const open = half ? n === 6 : n === 0 || n === 6 || n === 14;
      const fret = open ? part + (n === 14 ? bar % 2 ? 2 : 3 : 0) : 0;
      play(open ? 'chord' : 'chug', .36, fret, open ? half ? 1.2 : .5 : .26);
      play('bass', .28, fret, open ? half ? 1.2 : .5 : .28);
    }
  }

  tick() {
    if (this.ctx.state !== 'running') return;
    if (this.queue.length) {
      this.sample(...this.queue.shift());
      if (this.samples.size < 5) return;
    }
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + .08;
    while (this.next < now + .28) {
      this.arrange(Math.floor(this.step / 16), this.step % 16, this.next);
      this.step = (this.step + 1) % (score.length * 16);
      this.next += beat / 4;
    }
  }

  run(on) {
    if (on && !this.timer) {
      this.timer = setInterval(this.tick, 50);
    } else if (!on && this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
  }
}

export class AudioEngine {
  constructor() {
    this.sfx = .8;
    this.music = 0;
    this.rpm = 1600;
    this.gear = 0;
    this.shift = 0;
    this.last = {};
    this.stopped = true;
  }

  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || this.disabled) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.setup();
      } catch {
        this.disabled = true;
        this.ctx?.close().catch(() => {});
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state !== 'running' && !document.hidden)
      this.ctx.resume().catch(() => {});
  }

  setup() {
    const ctx = this.ctx;
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -10;
    master.knee.value = 8;
    master.ratio.value = 7;
    master.attack.value = .003;
    master.release.value = .16;
    master.connect(gain(ctx,ctx.destination,.93));
    this.effects = gain(ctx, master, this.sfx);
    this.soundtrack = gain(ctx, master, this.music);
    this.band = new Band(ctx, this.soundtrack);
    this.band.run(this.music > 0);

    const sample = exhaust(ctx);
    this.engine = motor(ctx, this.effects, sample, false);
    this.rival = motor(ctx, this.effects, sample, true);
    this.noise = ctx.createBuffer(1, RATE * 2, RATE);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
    const wind = gain(ctx, this.effects, 0);
    this.wind = wind.gain;
    const gravel = gain(ctx, this.effects, 0);
    this.gravel = gravel.gain;
    const windTone = filter(ctx, wind, 'lowpass', 750);
    const trackTone = filter(ctx, gravel, 'bandpass', 1930, .8);
    this.road = trackTone.frequency;
    source(ctx, windTone, this.noise, true).start();
    source(ctx, trackTone, this.noise, true).start(0, .8);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.band.run(false);
        this.frame(null);
        ctx.suspend().catch(() => {});
      } else if (this.sfx || this.music) {
        ctx.resume().catch(() => {});
        this.band.run(this.music > 0);
      }
    });
  }

  levels(sfx, music) {
    this.sfx = clamp(sfx);
    this.music = clamp(music);
    if (!this.ctx) return;
    if (!this.sfx) this.train(null, null);
    const t = this.ctx.currentTime;
    target(this.effects.gain, this.sfx, t);
    target(this.soundtrack.gain, this.music, t);
    this.band.run(this.music > 0 && !document.hidden);
  }

  frame(s, control = {}, opponents = [], dt = 1 / 60) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const m = this.engine, r = this.rival;
    if (!s || !this.sfx || document.hidden) {
      this.train(null, null);
      if (!this.stopped) {
        for (const v of [m.level, r.level, this.wind, this.gravel]) target(v, 0, t);
        this.stopped = true;
      }
      return;
    }
    this.stopped = false;
    const speed = Math.abs(s.speed || 0);
    const throttle = s.crash ? 0 : clamp(control.gas);
    const boost = s.boost > 0 ? 1 : 0;
    const air = s.air > 0;
    const gears = [11, 17, 24, 31, 40];
    const old = this.gear;
    if (this.gear < 4 && speed > gears[this.gear]) ++this.gear;
    if (this.gear && speed < gears[this.gear - 1] - 2.2) --this.gear;
    if (this.gear > old && throttle) this.shift = .095;
    const step = Math.max(.001, Math.min(.15, dt));
    this.shift = Math.max(0, this.shift - step);
    const power = this.shift ? .18 : throttle;
    const drive = clamp(speed / gears[this.gear]);
    const revs = s.crash ? 1400 : air ? 1900 + power * 7350 :
      1500 + drive * 5680 + power * (2170 - drive * 790) + boost * 900;
    this.rpm += (revs - this.rpm) * (1 - Math.exp(-step * (this.shift ? 21 : air ? 6 : 12)));
    const flutter = 1 + .009 * Math.sin(t * 27) + .005 * Math.sin(t * 38);
    target(m.rate, this.rpm * flutter / 4800, t, .025);
    target(m.tone, 590 + drive * 1020 + power * 2070 + boost * 1000, t);
    target(m.level, .27 + power * .25 + drive * .11 + boost * .08, t);
    target(this.wind, clamp(speed / 40) ** 2 * .46 + boost * .28, t);
    const skid = clamp(Math.abs(s.slip || 0) / 8 + (control.brake && speed > 4 ? .62 : 0));
    target(this.gravel, air ? 0 : clamp(speed / 7) * (.052 + .32 * skid), t);
    target(this.road, 550 + 1900 * skid, t);

    // One shared channel for the nearest rival, with distance loss and Doppler.
    let other, distance = 66;
    for (const rider of opponents) {
      if (!rider || rider === s) continue;
      const d = Math.hypot(rider.x - s.x, rider.z - s.z, (rider.y || 0) - (s.y || 0));
      if (d < distance) { distance = d; other = rider; }
    }
    if (!other) {
      target(r.level, 0, t, .1);
      this.previous = null;
      return;
    }
    const closing = this.previous && Math.abs(this.previous - distance) < 5 ?
      Math.max(-52, Math.min(52, (this.previous - distance) / step)) : 0;
    this.previous = distance;
    const pace = clamp(Math.abs(other.speed || 0) / 34);
    const attenuation = (1 - distance / 66) ** 2 / (1 + distance / 18);
    target(r.rate, (.42 + 1.36 * Math.sqrt(pace)) * (1 + closing / 345), t, .09);
    target(r.tone, 660 + 2700 * attenuation, t);
    target(r.level, (.16 + pace * .29) * attenuation, t);
    if (r.pan) {
      const a = s.yaw || 0;
      const x = (other.x - s.x) * Math.cos(a) + (other.z - s.z) * Math.sin(a);
      target(r.pan.pan, x / Math.max(distance, 2) * .88, t);
    }
  }

  train(cars, rider) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const loco = cars?.[0];
    let f = this.freight;
    let distance = Infinity, side = 0, cab = Infinity, cabSide = 0, approach = 0, rolling = 0;
    if (loco && rider && this.sfx && !document.hidden) {
      const yaw = rider.yaw || 0, cos = Math.cos(yaw), sin = Math.sin(yaw);
      const ear = (rider.y || 0) + 1.4;
      let vx = rider.vx ?? (rider.speed || 0) * sin;
      let vz = rider.vz ?? -(rider.speed || 0) * cos;
      if (rider.deck) {
        vx += rider.deck.speed * Math.sin(rider.deck.yaw);
        vz -= rider.deck.speed * Math.cos(rider.deck.yaw);
      }
      // Project onto the consist so the pan doesn't jump left/right at every coupling.
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        let dx = car.x - rider.x, dz = car.z - rider.z;
        if (i) {
          const ax = cars[i - 1].x - car.x, az = cars[i - 1].z - car.z;
          const u = clamp(-(ax * dx + az * dz) / (ax * ax + az * az));
          dx += u * ax;
          dz += u * az;
        }
        const d = Math.hypot(dx, .55 - ear, dz);
        if (d >= distance) continue;
        const radial = (vx - car.speed * Math.sin(car.yaw)) * dx +
          (vz + car.speed * Math.cos(car.yaw)) * dz;
        distance = d;
        side = dx * cos + dz * sin;
        rolling = Math.max(-70, Math.min(70, radial / Math.max(1, d)));
        if (!i) {
          cab = Math.hypot(dx, car.height - ear, dz);
          cabSide = side;
          approach = Math.max(-70, Math.min(70, radial / Math.max(1, cab)));
        }
      }
    }
    if (distance > (f ? 425 : 400)) {
      if (f) {
        for (const voice of [f.horn, f.diesel, f.wheels]) {
          target(voice.level, 0, now, .012);
          voice.loop.stop(now + .065);
        }
        this.freight = null;
      }
      return;
    }
    if (!f) {
      const samples = this.railSamples ??= freightSamples(this.ctx);
      const make = buffer => freightVoice(this.ctx, this.effects, buffer);
      f = this.freight = {horn: make(samples.horn), diesel: make(samples.diesel),
        wheels: make(samples.wheels), warning: -Infinity, armed: true};
    }
    // Long–long–short–long crossing signal. Arm again only after a fresh approach.
    if (cab > 215) f.armed = true;
    if (f.armed && cab < 170 && approach > 2 && now - f.warning > 12) {
      f.warning = now;
      f.armed = false;
    }
    const t = now - f.warning;
    const start = t >= 4.6 ? 4.6 : t >= 3.72 ? 3.72 : t >= 1.86 ? 1.86 : 0;
    const end = t >= 4.6 ? 6.78 : t >= 3.72 ? 4.19 : t >= 1.86 ? 3.32 : 1.48;
    const pressure = t < end ? 1 : Math.exp(-10 * (t - end));
    const bend = 1 - .036 * Math.exp(-16 * (t - start)) - .018 * (1 - pressure);
    moveVoice(f.horn, now, cab, cabSide, approach, pressure, bend);
    moveVoice(f.diesel, now, cab, cabSide, approach, .69);
    moveVoice(f.wheels, now, distance, side, rolling, .83, loco.speed / 23);
  }

  event(type) {
    if (!this.ctx || !this.sfx || document.hidden) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (now - (this.last[type] ?? -10) < .052) return;
    this.last[type] = now;
    const voice = (shape, from, to, volume, seconds, delay = 0) => {
      const at = now + delay;
      const envelope = gain(ctx, this.effects, 0);
      const amp = envelope.gain;
      amp.setValueAtTime(0, at);
      amp.linearRampToValueAtTime(volume, at + Math.min(.012, seconds * .08));
      amp.exponentialRampToValueAtTime(.0001, at + seconds);
      let sound, freq;
      if (shape === 'noise') {
        const tone = filter(ctx, envelope, 'bandpass', from, .72);
        sound = source(ctx, tone, this.noise);
        freq = tone.frequency;
        sound.start(at, Math.random() * .6);
      } else {
        sound = ctx.createOscillator();
        sound.type = shape;
        freq = sound.frequency;
        sound.connect(envelope);
        sound.start(at);
      }
      freq.setValueAtTime(from, at);
      freq.exponentialRampToValueAtTime(to, at + seconds * .72);
      sound.stop(at + seconds + .01);
    };
    const hit = (level, delay = 0) => {
      voice('triangle', 154, 44, level, .31, delay);
      voice('noise', 1820, 270, level * .94, .32, delay);
    };
    switch (type) {
      case 'count': voice('triangle', 741, 741, .33, .29); break;
      case 'go': voice('triangle', 1482, 1482, .38, .62); break;
      case 'gate':
        voice('sine', 740, 880, .16, .17);
        voice('sine', 1109, 1109, .16, .24, .061); break;
      case 'finish':
        [294, 440, 587, 740, 880].forEach((hz, i) =>
          voice('triangle', hz * .99, hz, .38, .75, .1 * i));
        break;
      case 'jump': voice('noise', 280, 3700, .27, .39); break;
      case 'boost':
      case 'launch':
        voice('noise', 690, 5460, .8, 1.08);
        voice('sine', 115, 804, .34, .66); break;
      case 'mine':
        voice('noise', 3200, 140, 1.28, 1.25);
        voice('sine', 157, 36, .88, .88);
        hit(.43, .16); break;
      case 'crash':
        hit(.82);
        hit(.47, .19);
        hit(.23, .39);
        voice('noise', 4500, 580, .84, .94);
        voice('triangle', 740, 170, .28, .43, .08); break;
      case 'bump': hit(.48); break;
      case 'land': hit(.39); break;
      case 'click': voice('triangle', 680, 389, .26, .102); break;
    }
  }
}
