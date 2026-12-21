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

// A single-cylinder four-stroke fires once every two revolutions. Both
// recordings below are generated at 4,800 rpm, with identical valve timing.
// Keep short pressure returns in the pipe and the dry induction rasp separate
// so opening the throttle changes the sound even at a fixed wheel speed.
function exhaust(ctx) {
  const n = 800;
  const cycles = 36;
  const buf = ctx.createBuffer(1, n * cycles, n * 40);
  const inlet = ctx.createBuffer(1, n * cycles, n * 40);
  const out = buf.getChannelData(0);
  const intake = inlet.getChannelData(0);
  const wave = new Float32Array(n), burst = new Float32Array(n);
  const breath = new Float32Array(n), growl = new Float32Array(n), tick = new Float32Array(n);
  // Build the resonances once. Only the noise and firing variation change
  // each cycle. This runs on the first pointer or controller interaction.
  for (let i = 0; i < n; ++i) {
    const t = i / n, p = TAU * t;
    const r = Math.max(0, t - .22);
    burst[i] = Math.exp(-9 * t);
    wave[i] = .31 * Math.sin(p) + .22 * Math.sin(2 * p) +
      (1.87 * Math.sin(3.6 * p) + .66 * Math.sin(9.1 * p)) * burst[i]
      - .68 * Math.sin(TAU * 5.4 * r) * Math.exp(-11 * r)
      + .09 * Math.sin(5 * p);
    const u = Math.max(0, t - .47);
    breath[i] = Math.sin(6 * Math.min(.52, u)) ** 2;
    growl[i] = .36 * Math.sin(13 * p) + .19 * Math.sin(8 * p);
    tick[i] = .52 * Math.sin(TAU * 29 * u) * Math.exp(-32 * u);
  }
  let air = 0;
  for (let j = 0; j < cycles; ++j) {
    const strength = .75 + .19 * Math.random() + .06 * Math.sin(j * Math.PI / 3);
    const offset = Math.floor(12 * Math.random());
    for (let i = 0; i < n; ++i) {
      const k = (j * n + i + offset) % out.length;
      const grit = Math.random() * 2 - 1;
      const v = wave[i] + .19 * grit * burst[i];
      out[k] += Math.tanh(v * 1.73) * strength * Math.min(1, i / 5);
      air += .44 * (grit - air);
      intake[k] += (Math.tanh(air * 2 + growl[i]) * breath[i] + tick[i]) * strength;
    }
  }
  return {pipe:buf, inlet};
}

function motor(ctx, dest, sample, rear) {
  const pan = rear && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) pan.connect(dest);
  const output = gain(ctx, pan || dest, 0);
  const level = output.gain;
  const tone = filter(ctx, output, 'lowpass', 1800);
  const loop = source(ctx, tone, sample.pipe, true);
  loop.start(0, rear ? .45 : 0);
  return { pan, level, tone: tone.frequency, rate: loop.playbackRate };
}

// The same tread pattern sounds different on each surface. A short filtered
// burst models a stone striking plastic, with a longer clump under the tire.
function tread(ctx, dest) {
  const buf = ctx.createBuffer(1, RATE * 2, RATE);
  const data = buf.getChannelData(0);
  const pebble = new Float32Array(1300);
  for (let j = 0; j < 10; ++j) {
    const ring = 390 + j * 181;
    for (let i = 0; i < pebble.length; ++i) {
      const t = i / RATE;
      pebble[i] = Math.min(1, i / 9) *
        ((Math.random() * 2 - 1) * Math.exp(-83 * t)
         + .52 * Math.sin(TAU * ring * t) * Math.exp(-236 * t)
         + .69 * Math.sin(TAU * ring * .13 * t) * Math.exp(-81 * t));
    }
    for (let k = 0; k < 15; ++k) {
      const start = Math.floor(Math.random() * data.length);
      const force = (.1 + .82 * Math.random() ** 3) * (k % 2 ? 1 : -1);
      for (let i = 0; i < pebble.length; ++i) data[(i + start) % data.length] += force * pebble[i];
    }
  }
  const out = gain(ctx, dest, 0);
  const tone = filter(ctx, out, 'lowpass', 2500, .9);
  const loop = source(ctx, tone, buf, true);
  loop.start();
  return {level:out.gain, tone:tone.frequency, rate:loop.playbackRate};
}
// Rolling noise pitch, tread brightness, tread speed, strength, drag under load.
const surfaces = {
  dirt: [850, 3100, 1, .26, .04],
  grass: [1450, 930, .71, .12, .12],
  sand: [2450, 1750, 1.29, .15, .21],
  mud: [370, 670, .52, .49, .34],
  deck: [470, 4140, 1.75, .12, 0]
};
const gears = [11, 17, 24, 31, 40];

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
    this.onPower = false;
    this.load = 0;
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
    // Catch only the tips of overlapping transients (e.g. mine, wreck and
    // horn). The central part of the transfer curve leaves music untouched.
    const ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; ++i) {
      const x = (i / 512 - 1) * 2;
      curve[i] = Math.abs(x) < .76 ? x :
        Math.sign(x) * (.76 + .22 * Math.tanh((Math.abs(x) - .76) / .22));
    }
    ceiling.curve = curve;
    ceiling.connect(ctx.destination);
    master.connect(gain(ctx, ceiling, .465));
    this.effects = gain(ctx, master, this.sfx);
    this.soundtrack = gain(ctx, master, this.music);
    this.band = new Band(ctx, this.soundtrack);
    this.band.run(this.music > 0);

    const sample = exhaust(ctx);
    const motors = filter(ctx, this.effects, 'highpass', 34);
    this.engine = motor(ctx, motors, sample, false);
    this.rival = motor(ctx, motors, sample, true);
    const intake = gain(ctx, motors, 0);
    const plenum = filter(ctx, intake, 'lowpass', 2410, 1.55);
    const inlet = source(ctx, plenum, sample.inlet, true);
    inlet.start();
    this.intake = {rate:inlet.playbackRate, level:intake.gain, tone:plenum.frequency};
    this.tread = tread(ctx, this.effects);
    this.noise = ctx.createBuffer(1, RATE * 2, RATE);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; ++i) data[i] = Math.random() * 2 - 1;
    const wind = gain(ctx, this.effects, 0);
    this.wind = wind.gain;
    const gravel = gain(ctx, this.effects, 0);
    this.gravel = gravel.gain;
    const windTone = filter(ctx, wind, 'lowpass', 750);
    this.windTone = windTone.frequency;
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

  // The freewheel lets the engine rev up in a jump. Keep the current gear
  // until the tires reconnect, so landing causes a real drop in revs.
  drive(s, control, dt) {
    const speed = Math.abs(s.speed || 0);
    const reverse = s.speed < -.1;
    const brake = clamp(control.brake);
    const throttle = s.crash ? 0 : reverse ? brake : clamp(control.gas);
    const old = this.gear;
    this.shift = Math.max(0, this.shift - dt);
    const surface = s.deck ? 'deck' : s.surface;
    const road = surfaces[surface] || surfaces.dirt;
    const boost = s.boost > 0 ? 1 : 0;
    if (s.crash || reverse) this.gear = this.shift = 0;
    else if (this.stopped) {
      this.gear = 0;
      while (this.gear < 4 && speed > gears[this.gear]) ++this.gear;
    }
    else if (!s.air && !control.clutch && !this.shift) {
      if (this.gear < 4 && speed > gears[this.gear]) ++this.gear;
      if (this.gear && speed < gears[this.gear - 1] - 2.2) --this.gear;
      if (this.gear !== old) {
        this.shift = this.gear > old ? .094 : .07;
        this.event(this.gear > old ? 'upshift' : 'downshift');
      }
    }
    if (throttle > .54) this.onPower = true;
    if (this.onPower && throttle < .23) {
      if (this.rpm > 6600 && !s.air && !s.crash) this.event('overrun');
      this.onPower = false;
    }
    const power = this.shift ? .09 : Math.max(throttle, boost);
    const drive = clamp(speed / gears[this.gear]);
    const drag = road[4] + (s.grade || 0) * (reverse ? -.63 : .63);
    const load = s.crash ? 0 : clamp(power * (s.air || control.clutch ? .37 : .84 + drag - drive * .15));
    this.load += (load - this.load) * (1 - Math.exp(-dt * (this.shift ? 29 : 14)));
    const slip = s.drifting ? 810 : 0;
    const revs = s.crash ? 1400 : s.air || control.clutch ? 1820 + power * 7640 :
      1580 + drive * 5810 + power * (2040 - drive * 770) + boost * 930 + slip;
    const ceiling = Math.min(9640, revs);
    this.rpm += (ceiling - this.rpm) * (1 - Math.exp(-dt * (this.shift ? 22 : s.air ? 6 : 12)));
    return road;
  }

  frame(s, control = {}, opponents = [], dt = 1 / 60) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const m = this.engine, r = this.rival;
    if (!s || !this.sfx || document.hidden) {
      this.train(null, null);
      if (!this.stopped) {
        for (const v of [m.level, r.level, this.intake.level, this.wind, this.gravel, this.tread.level])
          target(v, 0, t);
        this.previous = this.surface = null;
        this.onPower = false;
        this.shift = 0;
        this.stopped = true;
      }
      return;
    }
    const speed = Math.abs(s.speed || 0);
    const boost = s.boost > 0 ? 1 : 0;
    const air = s.air > 0;
    const step = Math.max(.001, Math.min(.15, dt));
    const [hiss, grit, rolls, volume] = this.drive(s, control, step);
    this.stopped = false;
    const power = this.load, rpm = this.rpm / 9600;
    const flutter = 1 + .009 * Math.sin(t * 27) + .005 * Math.sin(t * 38);
    const limiter = this.rpm > 9280 ? .79 + .21 * Math.sin(t * 86) : 1;
    const rate = this.rpm * flutter / 4800;
    target(m.rate, rate, t, .025);
    target(this.intake.rate, rate, t, .025);
    target(this.intake.tone, 680 + 1710 * rpm + 1060 * power, t);
    target(this.intake.level, (.038 + .34 * power + .065 * rpm) * limiter, t, .018);
    target(m.tone, 530 + rpm * 1150 + power * 1820 + boost * 550, t);
    target(m.level, s.crash ? .11 : (.25 + power * .27 + rpm * .12 + boost * .05) * limiter, t, .022);
    const fall = clamp(-(s.vy || 0) / 35);
    const wind = clamp(Math.hypot(speed, air ? s.vy || 0 : 0) / 44);
    target(this.wind, wind ** 2 * .45 + boost * .21 + (air ? fall * .19 : 0), t);
    target(this.windTone, 410 + wind * 660 + fall * 510, t);
    const skid = clamp(Math.abs(s.slip || 0) / 8 + (s.speed > 4 ? .64 * clamp(control.brake) : 0));
    const contact = air ? 0 : clamp(speed / 8);
    target(this.gravel, contact * (.048 + .038 * wind + .25 * skid), t, .025);
    target(this.road, hiss + 1270 * skid, t);
    target(this.tread.tone, grit + skid * 530, t);
    target(this.tread.rate, (.45 + 1.12 * wind) * rolls, t);
    target(this.tread.level, contact * volume * (.69 + .56 * skid + .4 * power), t, .022);
    if (!air && s.surface === 'mud' && this.surface !== 'mud' && speed > 4) this.event('splash');
    this.surface = air ? null : s.surface;
    // Both projectiles rebound independently. The initial boundary impact
    // already has a dedicated crash event from the physics simulation.
    const quad = s.flight?.quad.bounces || 0, rider = s.flight?.rider.bounces || 0;
    if (quad > this.quadHits && (quad > 1 || !s.flight.boundary)) this.event('roll', s);
    if (rider > this.riderHits) this.event('body', s);
    this.quadHits = quad;
    this.riderHits = rider;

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

  event(type, s = {}, reason = '') {
    if (!this.ctx || !this.sfx || document.hidden) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const cooldown = type === 'splash' || type === 'overrun' ? .38 : .052;
    if (now - (this.last[type] ?? -10) < cooldown) return;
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
    const metal = (level, delay = 0) => {
      const pitch = 1 + .13 * Math.random();
      voice('noise', 4900, 1250, level, .129, delay);
      voice('sine', 514 * pitch, 490 * pitch, level * .32, .27, delay);
      voice('sine', 1366 * pitch, 1320 * pitch, level * .22, .14, delay);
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
      case 'upshift':
      case 'downshift':
        voice('noise', 2350, 470, .31, .117);
        voice('triangle', type === 'upshift' ? 219 : 316, 123, .15, .12, .012); break;
      case 'overrun':
        voice('noise', 1470, 240, .31, .18, .055);
        voice('triangle', 132, 72, .21, .16, .055);
        voice('noise', 1130, 185, .19, .12, .159); break;
      case 'splash':
        voice('noise', 760, 237, .67, .52);
        voice('noise', 1340, 3200, .28, .43, .065);
        voice('sine', 174, 356, .103, .089, .1); break;
      case 'preload':
        voice('noise', 490, 3800, .21, .22);
        voice('triangle', 92, 230, .135, .14);
        break;
      case 'jump':
        voice('noise', 280, 3700, .14 + .2 * clamp(s.vy / 12), .39);
        voice('triangle', 258, 145, .14, .133); break;
      case 'boost':
        voice('noise', 690, 5460, .8, 1.08);
        voice('sine', 115, 804, .34, .66); break;
      case 'launch':
        voice('sine', 180, 31, .75, .75);
        voice('noise', 2490, 290, .89, .59);
        voice('noise', 420, 4180, .72, 1.86, .05);
        voice('sine', 440, 1820, .223, 1.32, .05);
        metal(.37); break;
      case 'mine':
        voice('noise', 3200, 140, 1.28, 1.25);
        voice('sine', 157, 36, .88, .88);
        hit(.43, .16); break;
      case 'crash': {
        const force = .41 + .37 * clamp((s.impact ?? 32) / 40);
        hit(force);
        if (reason === 'Train strike') {
          metal(.68);
          voice('noise', 460, 92, .69, .87);
          voice('triangle', 117, 85, .31, .82);
        } else if (reason === 'Timber!') {
          voice('noise', 1410, 394, .71, .21);
          voice('triangle', 290, 119, .3, .32, .038);
        } else {
          metal(force * .69, .026);
        }
        if (!s.flight) {
          hit(force * .52, .19);
          hit(force * .27, .39);
        }
        voice('noise', 4400, 580, force, .94); break;
      }
      case 'roll':
        metal(.47 / (s.flight?.quad.bounces || 1));
        hit(.53 / (s.flight?.quad.bounces || 1)); break;
      case 'body':
        voice('sine', 129, 49, .49 / (s.flight?.rider.bounces || 1), .31);
        voice('noise', 525, 242, .39, .32); break;
      case 'bump':
        hit(.3);
        if (reason === 'Scrape') voice('noise', 3310, 1210, .22, .44);
        else metal(.27); break;
      case 'land': {
        // Before the physics solver resets vertical velocity, resolve the
        // speed into the normal of the actual landing slope.
        const {grade = 0, bank = 0, vy = -7, speed = 0, slip = 0} = s;
        const impact = (speed * grade - slip * bank - vy) / Math.hypot(1, grade, bank);
        const force = .17 + clamp(impact / 24) * .53;
        hit(force);
        voice('noise', 416, 1970, force * .47, .37, .05);
        if (impact > 13) metal(force * .34, .031);
        break;
      }
      case 'deck': metal(.41); break;
      case 'click': voice('triangle', 680, 389, .26, .102); break;
    }
  }
}
