// Procedural Foley. No worklet, downloads, or audio context until a gesture.
const clamp = x => Math.max(0, Math.min(1, x));
const between = (lo, hi) => lo + (hi - lo) * Math.random();
const tau = 2 * Math.PI;

// Pre-color the noise for each surface. Two cascaded one-poles on either
// side of the pass band avoid a white-noise tail on small speakers.
function texture(ctx, seconds, low, high, wheels = false) {
  const rate = 24000;
  const buf = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
  const data = buf.getChannelData(0);
  const a = 1 - Math.exp(-tau * low / rate);
  const b = 1 - Math.exp(-tau * high / rate);
  let lp = 0, lp2 = 0, hp = 0, hp2 = 0, power = 0;
  for (let i = 0; i < data.length; ++i) {
    const t = i / rate;
    lp += b * (2 * Math.random() - 1 - lp);
    lp2 += b * (lp - lp2);
    hp += a * (lp2 - hp);
    hp2 += a * (lp2 - hp - hp2);
    // Slightly mismatched wheel diameters make the two pulses phase in
    // and out as the board rolls. The reference speed is about 18 m/s.
    const pulse = wheels ? 1 + .17 * Math.sin(tau * 80 * t) + .12 * Math.sin(tau * 78 * t) : 1;
    data[i] = (lp2 - hp - hp2) * pulse * Math.min(1, i / 48, (data.length - i) / 48);
    power += data[i] * data[i];
  }
  const gain = .19 * Math.sqrt(data.length / power);
  for (let i = 0; i < data.length; ++i) data[i] *= gain;
  return buf;
}

// Gains are smoothed at audio rate even if a frame stalls.
function set(param, value, t, decay = .045) {
  param.setTargetAtTime(value, t, decay);
}
function loop(ctx, out, source, pan = 0) {
  const amp = ctx.createGain();
  amp.gain.value = 0;
  const node = source ? ctx.createBufferSource() : ctx.createOscillator();
  if (source) {
    node.buffer = source;
    node.loop = true;
  }
  node.connect(amp);
  const panner = ctx.createStereoPanner && pan ? ctx.createStereoPanner() : null;
  if (panner) {
    panner.pan.value = pan;
    amp.connect(panner);
    panner.connect(out);
  } else amp.connect(out);
  node.start();
  const pitch = node.playbackRate || node.frequency;
  return (t, gain, rate) => {
    set(amp.gain, gain, t, .03);
    set(pitch, rate, t, .027);
  };
}

export class RideSound {
  constructor() {
    this.wind = .65;
    this.wheelsVolume = .8;
    this.effects = .8;
    this.active = false;
    this.lastS = -1;
  }
  levels(settings) {
    if (!settings) return;
    for (const key of ['wind', 'wheelsVolume', 'effects']) {
      if (Number.isFinite(settings[key])) this[key] = clamp(settings[key]);
    }
  }
  unlock(settings) {
    this.levels(settings);
    clearTimeout(this.sleep);
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const c = this.ctx = new Audio({latencyHint: 'interactive'});
        // Start immediately during the gesture for iOS Safari.
        const prime = c.createBufferSource();
        prime.buffer = c.createBuffer(1, 1, c.sampleRate);
        prime.connect(c.destination);
        prime.start();
        this.build(c);
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.active = true;
      this.nextMix = 0;
      this.nextAmbient = this.ctx.currentTime + 1.7;
      this.lastS = -1;
    } catch {
      // Playback may be unavailable in a webview. Keep the ride playable.
      this.active = false;
      this.ctx?.close().catch(() => {});
      this.ctx = this.bus = this.master = null;
    }
  }
  build(c) {
    const master = this.master = c.createDynamicsCompressor();
    master.threshold.value = -11;
    master.knee.value = 9;
    master.ratio.value = 4;
    master.attack.value = .003;
    master.release.value = .18;
    master.connect(c.destination);
    const bus = this.bus = c.createGain();
    bus.gain.value = 0;
    bus.connect(master);
    this.body = texture(c, 2.83, 48, 330, true);
    this.grit = texture(c, 1.71, 520, 2100);
    this.hiss = texture(c, 2.32, 1700, 5400);
    this.air = loop(c, bus, texture(c, 3.61, 34, 205), -.16);
    this.rush = loop(c, bus, texture(c, 2.91, 260, 1800), .22);
    this.roll = loop(c, bus, this.body, -.09);
    this.road = loop(c, bus, this.grit, .09);
    this.bearing = loop(c, bus, null);
    this.scrub = loop(c, bus, this.hiss);
    this.squeal = loop(c, bus, null);
    this.bed = loop(c, bus, texture(c, 3.16, 145, 1250), -.35);
    this.fx = c.createGain();
    this.fx.connect(bus);
    this.fx.gain.value = this.effects;
  }
  silence() {
    this.active = false;
    if (!this.bus) return;
    set(this.bus.gain, 0, this.ctx.currentTime, .018);
    clearTimeout(this.sleep);
    // Release mobile audio resources after the final chime or pause fade.
    this.sleep = setTimeout(() => {
      if (!this.active && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }, 1400);
  }
  // A short pitched or textured voice with a defined lifetime. Schedules
  // subsequent impacts in audio time, independent of frame rate.
  hit(out, buffer, delay, length, gain, from, to, attack = .003) {
    if (gain <= .0001) return;
    const c = this.ctx;
    const now = c.currentTime + delay;
    const src = buffer ? c.createBufferSource() : c.createOscillator();
    if (buffer) src.buffer = buffer;
    const p = buffer ? src.playbackRate : src.frequency;
    p.setValueAtTime(from, now);
    p.exponentialRampToValueAtTime(to, now + length * .78);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(.00001, now + length);
    src.connect(amp);
    amp.connect(out);
    if (buffer) src.start(now, between(0, .82));
    else src.start(now);
    src.stop(now + length + .003);
  }
  knock(delay, level, pitch = 1) {
    this.hit(this.bus, this.grit, delay, .074, .37 * level, pitch, .44 * pitch);
    this.hit(this.bus, this.body, delay, .15, .52 * level, pitch * 1.6, pitch * .64);
    this.hit(this.bus, null, delay, .116, .074 * level, 208 * pitch, 107 * pitch);
  }
  cue(name) {
    if (!this.master) return;
    const fx = this.effects;
    switch (name) {
      case 'start':
        this.knock(0, fx, 1.09);
        this.knock(.091, fx * .72, .89);
        break;
      case 'tick':
        this.hit(this.master, this.grit, 0, .055, .22 * fx, 1.75, .8);
        break;
      case 'crash':
        this.hit(this.fx, this.hiss, 0, .49, .62, .85, .22, .015);
        this.hit(this.fx, this.body, .045, .55, 1.06, 1.1, .39);
        this.hit(this.fx, null, .046, .32, .21, 105, 32);
        this.hit(this.fx, this.grit, .12, .96, .58, .96, .28, .062);
        // The rider thumps down while the lighter board skips away.
        [.015, .21, .34, .42, .54, .61, .665, .71].forEach((d, i) =>
          this.knock(d, fx * 1.06 * Math.pow(.78, i), between(.88, 1.58)));
        break;
      case 'recover':
        this.knock(0, .62 * fx);
        this.knock(.126, .4 * fx, 1.4);
        break;
      case 'finish':
      case 'split': {
        const notes = name === 'finish' ? [523.25, 659.26, 784, 1046.5] : [659.26, 784];
        notes.forEach((n, i) => {
          this.hit(this.master, null, .093 * i, .64, fx * .084, n, n, .006);
          this.hit(this.master, null, .093 * i, .24, fx * .018, n * 2.01, n * 2);
        });
        break;
      }
    }
  }
  update(dt, state, course, settings) {
    if (!this.active || !this.bus) return;
    const t = this.ctx.currentTime;
    this.levels(settings);
    const {v, s, offroad, crashed, push, tuck, brake, lean} = state;
    const speed = clamp(v / 25);
    // Leave headroom in wind and wheel pitch above 56 mph on deep drops.
    const over = course.drops ? clamp((v - 25) / 18) : 0;
    const turn = Math.abs(lean);
    const slip = Math.max(Math.abs(state.slide), .78 * (state.skid || 0));
    const vol = this.wheelsVolume;
    if (push > .58 && !this.pushing && !crashed) {
      this.hit(this.bus, this.grit, 0, .24, .55 * vol, .48, 1.28, .023);
      this.hit(this.bus, this.body, .012, .27, .41 * vol, .86, .38);
    }
    this.pushing = push > .58 || (this.pushing && push > .32);
    if (this.lastS < 0 || s < this.lastS || !!offroad !== this.rough) {
      this.rough = !!offroad;
      this.nextJoint = s + (offroad ? .4 : between(7, 19));
    }
    this.lastS = s;
    if (s >= this.nextJoint && !crashed && v > 1) {
      this.nextJoint = s + (offroad ? between(1.2, 3.2) : between(11, 31));
      const tap = vol * (.08 + speed * .24) * (offroad ? 1.4 : .88);
      // Two trucks cross a seam about 65 cm apart.
      this.knock(0, tap, between(.86, 1.18));
      this.knock(.65 / v, tap * .76, between(.83, 1.28));
    }
    if (t < this.nextMix) return;
    this.nextMix = t + 1 / 45;
    set(this.bus.gain, 1, t, .026);
    set(this.fx.gain, this.effects, t);
    const riding = crashed ? 0 : 1;
    const breeze = (1 + .07 * Math.sin(3.8 * t) + .044 * Math.cos(10 * t)) * (1 - tuck * .23);
    const wind = this.wind * speed * (.24 + .76 * speed) * breeze * riding;
    this.air(t, wind * .51, .75 + speed * .49 + .18 * over);
    this.rush(t, wind * (.19 + .04 * turn + .07 * over), .59 + .61 * speed + .38 * over);
    const wheels = vol * Math.sqrt(speed) * riding;
    const rate = .23 + 1.28 * speed + .56 * over;
    const gravel = offroad ? 1 : 0;
    this.roll(t, wheels * (.33 + .12 * turn + gravel * .2), rate * (1 - gravel * .24));
    this.road(t, wheels * (.09 + .055 * turn + gravel * .24), .47 + speed * .82);
    this.bearing(t, wheels * .019 * (1 - .87 * slip) * (1 - gravel), 69 + v * 19.4);
    const shudder = Math.sin(t * 93) * .06 + Math.sin(t * 31) * .11;
    this.scrub(t, wheels * (.34 * slip + .23 * brake + .09 * gravel) * (1 + shudder),
      .22 + speed * .21 + slip * .25 + shudder * .2);
    this.squeal(t, wheels * slip * slip * .033 * (1 - gravel), 495 + 380 * speed + shudder * 215);
    const id = course.id;
    const coast = id === 'coast';
    const forest = id === 'forest' || id === 'alpine';
    const ambient = this.effects * (1 - speed * .78);
    if (id === 'everest') {
      const gust = .5 + .3 * Math.cos(.95 * t) + .2 * Math.sin(2.8 * t);
      this.bed(t, ambient * (.07 + gust * .09), .8 + gust * .55);
    } else if (id === 'vesuvius') {
      this.bed(t, ambient * (.16 + .05 * Math.sin(.72 * t)), .19);
    } else {
      this.bed(t, ambient * (coast ? .087 + .042 * Math.sin(t * .87) : .052),
        coast ? .76 : forest ? 1.04 : .41);
    }
    if (t > this.nextAmbient) {
      this.nextAmbient = t + between(4.8, 10.2);
      if (crashed) return;
      if (id === 'olympus') {
        // Two staggered rolls of thunder behind the pillars.
        this.hit(this.fx, this.body, 0, 2.7, .22, .65, .24, .24);
        this.hit(this.fx, this.body, .57, 3.5, .16, .47, .27, .45);
      } else if (id === 'vesuvius') {
        this.hit(this.fx, this.body, 0, 1.9, .26, .79, .22, .09);
        for (let i = 0; i < 4; i++)
          this.hit(this.fx, this.grit, between(.08, .94), .15, .05, between(.55, 1.2), .27);
      }
      if (speed > .68) return;
      const note = (delay, duration, level, a, b) =>
        this.hit(this.fx, null, delay, duration, level * (1 - speed), a, b, .035);
      if (forest) {
        const f = between(1730, 2370);
        note(0, .17, .016, f, f * 1.55);
        note(.092, .21, .013, f * 1.26, f * .74);
        note(.31, .16, .012, f * 1.2, f * 1.41);
      } else if (id === 'night') {
        for (let i = 0; i < 7; i++) note(i * .097, .083, .004, 3350, 3510);
      } else if (coast) {
        note(0, .61, .014, 1040, 650);
        note(.052, .46, .006, 2030, 1220);
      }
    }
  }
}
