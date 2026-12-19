// Filtered noise beds share a mono sample. All transients use AudioContext
// time, so a missed animation frame doesn't stretch the start beeps or impacts.
const unit = n => Math.min(1, Math.max(0, Number(n) || 0));
const mix = (a, b, f) => a + (b - a) * f;
const chaosCue = {rocket: .074, blast: .09, repair: .21, siren: .83, hijack: .32,
  warning: .52, eject: .25, escape: .42};

// A single engine, rotor and patrol siren follow the closest vehicles. The
// graph is allocated only for Chaos, and reused across respawns and runs.
class ChaseMix {
  constructor(audio) {
    const c = audio.ctx;
    const bus = this.bus = c.createGain();
    bus.connect(audio.master);
    this.tails = new Set();
    this.cooldown = new Map();
    this.active = true;
    this.last = -1;
    function voice(wave, hz, outlet = bus) {
      const source = c.createOscillator(), gain = c.createGain();
      gain.gain.value = 0;
      source.type = wave;
      source.frequency.value = hz;
      source.connect(gain).connect(outlet);
      source.start();
      return (level, frequency, t) => {
        gain.gain.setTargetAtTime(level, t, .07);
        source.frequency.setTargetAtTime(frequency, t, .055);
      };
    }
    this.siren = voice('sine', 700);
    this.engine = voice('triangle', 74);
    // Pulse the air and drivetrain on the audio clock so slower video frames
    // don't alias the rotor beats into a pulsing volume envelope.
    const rotor = c.createGain(), depth = c.createGain();
    const blades = c.createOscillator();
    rotor.gain.value = .55;
    depth.gain.value = .44;
    blades.frequency.value = 12;
    blades.connect(depth).connect(rotor.gain);
    blades.start();
    rotor.connect(bus);
    this.rpm = blades.frequency;
    this.chop = voice('triangle', 93, rotor);
    this.wash = audio._bed('bandpass', 350, .7, .69, false, rotor);
    this.slip = audio._bed('lowpass', 170, 1, .78, false, bus);
  }

  hush(t) {
    if (!this.active) return;
    this.active = false;
    this.last = -1;
    this.bus.gain.setTargetAtTime(0, t, .007);
    this.siren(0, 700, t);
    this.engine(0, 74, t);
    this.chop(0, 93, t);
    this.wash(0, 0, t);
    this.slip(0, 0, t);
    for (const src of this.tails) src.stop(t + .036);
    this.cooldown.clear();
  }

  follow(wild, t, v, boost, brake) {
    if (!this.active) this.bus.gain.setTargetAtTime(1, t, .021);
    this.active = true;
    const ride = wild.mount === 'ride', pilot = wild.mount === 'chopper';
    const patrol = unit(1 - wild.patrolDistance / 54);
    const distance = Number.isFinite(wild.patrolDistance) ? wild.patrolDistance : Infinity;
    const elapsed = t - this.last;
    const closing = this.last >= 0 && elapsed > 0 && elapsed < .22 && Number.isFinite(this.distance + distance)
      ? Math.max(-40, Math.min(40, (this.distance - distance) / elapsed)) : 0;
    this.last = t;
    this.distance = distance;
    const pitch = 1 + closing / 355;
    const heat = unit(wild.heat / 5);
    const sweep = .5 + .5 * Math.sin(t * 4.8 + Math.sin(t * 2.5));
    this.siren(patrol * patrol * (.022 + .015 * heat), pitch * (560 + 356 * sweep), t);
    const rev = unit(v + .13 * boost - .21 * unit(brake));
    this.engine(ride ? .051 + .024 * rev : .035 * patrol,
      ride ? 66 + 123 * rev + Math.sin(t * 26) * 2.3 : pitch * 121, t);
    const rotor = pilot ? 1 : .73 * unit(1 - wild.heliDistance / 74);
    this.rpm.setTargetAtTime(11.4 + (pilot ? rev * 2.6 : .4), t, .15);
    this.chop(.095 * rotor, 86 + (pilot ? rev * 25 : 8), t);
    this.wash(.52 * rotor, 325 + 156 * rotor, t);
    const wall = unit(1 - wild.gap / 70);
    this.slip(.89 * wall * (.93 + .07 * Math.sin(t * 5)), 113 + wall * 183, t);
  }
}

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
        this.chase = null;
        this.running = false;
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
    if (!this.ctx) return;
    if (this.muted) this.chase?.hush(this.ctx.currentTime);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.012);
  }

  _bed(type, freq, q, rate, directional = false, outlet = this.master) {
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
    if (pan) gain.connect(pan).connect(outlet);
    else gain.connect(outlet);
    src.start(0, Math.random() * this.sample.duration);
    return (volume, hz, t, side = 0) => {
      gain.gain.setTargetAtTime(volume, t, 0.037);
      if (hz) filter.frequency.setTargetAtTime(hz, t, 0.06);
      if (pan) pan.pan.setTargetAtTime(side, t, 0.04);
    };
  }

  update({running, speed, steer, brake, tuck, air, board, powder, crash, boost, wild}, dt) {
    this.board = !!board;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!wild || !running || this.muted) this.chase?.hush(t);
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
    if (wild) (this.chase ??= new ChaseMix(this)).follow(wild, t, v, jet, brake);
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

  _burst(noise, from, to, volume, duration, delay, shape, rise = 0, chase = null) {
    if (chase && chase.tails.size >= 16) return;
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
    gain.connect(chase ? chase.bus : this.master);
    if (chase) {
      chase.tails.add(source);
      source.onended = () => chase.tails.delete(source);
    }
    if (noise) source.start(t, Math.random() * (this.sample.duration - duration));
    else source.start(t);
    source.stop(end + 0.01);
  }

  event(name, value = 1) {
    if (this.muted || !this.ctx || this.ctx.state === 'closed') return;
    const t = this.ctx.currentTime;
    const wild = Object.hasOwn(chaosCue, name);
    const chase = wild ? (this.chase ??= new ChaseMix(this)) : null;
    const intensity = wild ? unit(value) : 1;
    if (chase) {
      if (!intensity || t < (chase.cooldown.get(name) || 0)) return;
      chase.cooldown.set(name, t + chaosCue[name]);
    }
    const tone = (hz, vol, sec, delay = 0, to = hz, wave = 'sine') =>
      this._burst(false, hz, to, vol * intensity, sec, delay, wave, 0, chase);
    const rush = (hz, to, vol, sec, delay = 0, q = 0.75, rise = 0) =>
      this._burst(true, hz, to, vol * intensity, sec, delay, q, rise, chase);
    const pole = delay => {
      tone(480 + Math.random() * 75, 0.054, 0.08, delay, 210, 'triangle');
      rush(3600, 450, 0.32, 0.14, delay);
    };
    switch (name) {
      case 'rocket':
        tone(242, .16, .16, 0, 64, 'triangle');
        rush(640, 4300, .73, .35, .012, .82, .046);
        tone(1320, .055, .36, .039, 380);
        break;
      case 'blast':
        rush(3250, 580, .81, .17);
        tone(151, .24, .43, .006, 38);
        rush(710, 120, 1.32, .78, .015);
        rush(2310, 430, .45, .58, .073, .73, .062);
        break;
      case 'repair':
        [659, 988, 1319].forEach((hz, i) => tone(hz, .111, .33, i * .056));
        break;
      case 'siren':
        tone(498, .088, .34, 0, 995, 'triangle');
        tone(935, .076, .46, .14, 528);
        break;
      case 'hijack':
        rush(2760, 610, .32, .09);
        tone(82, .18, .41, .05, 283, 'triangle');
        tone(740, .092, .21, .18, 989);
        break;
      case 'warning':
        for (const delay of [0, .155]) tone(698, .104, .164, delay, 523, 'triangle');
        break;
      case 'eject':
        rush(420, 2390, .68, .44, 0, .71, .052);
        tone(312, .14, .31, .016, 1260);
        break;
      case 'escape':
        [494, 740, 988, 1480].forEach((hz, i) => tone(hz, .1, .42, i * .075, hz, 'triangle'));
        break;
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
