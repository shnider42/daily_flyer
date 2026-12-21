// Allston Christmas — a tired rental van and a truckload of junk.
// No network requests. The engine and road share one bank of continuous voices.
let ctx, master, van, noise, muted = false;
const last = new Map();
const level = 0.52;

function gain(out, volume) {
  const g = ctx.createGain();
  g.gain.value = volume;
  g.connect(out);
  return g;
}
function filter(out, type, frequency, q) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(out);
  return f;
}
function loop(out) {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.connect(out);
  source.start();
}
function engine() {
  const output = gain(master, 0);
  const throttle = gain(output, 0.1);
  const intake = filter(throttle, 'lowpass', 390, 0.72);
  // Uneven firing pulses with midrange harmonics audible on phone speakers.
  const pulse = ctx.createOscillator();
  const harmonics = [0, 1, 0.59, 0.17, 0.38, 0.24, 0.08, 0.15, 0.11, 0.04, 0.09];
  pulse.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics)));
  pulse.connect(intake);
  pulse.start();
  const block = ctx.createOscillator();
  block.type = 'triangle';
  block.connect(gain(intake, 0.36));
  block.start();
  const exhaust = filter(gain(throttle, 1.35), 'bandpass', 145, 1.35);
  loop(exhaust);
  const road = gain(output, 0);
  loop(filter(road, 'lowpass', 1250, 0.55));
  return {output, throttle, intake, pulse, block, exhaust, road, gear: 0, shift: -1, next: 0, active: false};
}

export function unlock() {
  if (typeof window === 'undefined') return;
  try {
    if (!ctx || ctx.state === 'closed') {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = gain(ctx.destination, muted ? 0 : level);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
      van = engine();
      last.clear();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) motor(0, false, false);
      });
    }
    if (ctx.state !== 'running') ctx.resume()?.catch(() => {});
  } catch {
    // Sound is optional on devices that block Web Audio.
    ctx?.close?.()?.catch(() => {});
    van = master = ctx = null;
  }
}

function ease(param, value, time = 0.05) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, time);
}

export function mute(on) {
  muted = !!on;
  if (master) ease(master.gain, muted ? 0 : level, 0.015);
}

export function motor(mph, gas, active) {
  if (!van) return;
  const v = van, now = ctx.currentTime;
  if (!active || document.hidden) {
    if (v.active) ease(v.output.gain, 0, 0.035);
    v.active = false;
    v.gear = 0;
    v.shift = -1;
    return;
  }
  if (!v.active) {
    ease(v.output.gain, 1);
    v.active = true;
  } else if (now < v.next) return;
  v.next = now + 0.032;
  const speed = Math.max(0, Math.min(55, +mph || 0));
  const gears = [0, 13, 26, 40, 60];
  // Leave a few mph between upshift and downshift to avoid hunting.
  if (speed >= gears[v.gear + 1]) {
    v.gear++;
    v.shift = now;
  } else if (v.gear && speed < gears[v.gear] - 3) v.gear--;
  const cut = now - v.shift < 0.105;
  const load = gas && !cut;
  const revs = 39 + speed * [5.6, 3.1, 2.1, 1.68][v.gear] + (load ? 12 : 0)
    + Math.sin(now * 23) * 0.58 + Math.sin(now * 7) * 0.8;
  ease(v.pulse.frequency, revs, 0.065);
  ease(v.block.frequency, revs * 0.504, 0.08);
  ease(v.exhaust.frequency, 110 + revs * 1.08);
  ease(v.intake.frequency, revs * (load ? 6.1 : 3.25));
  ease(v.throttle.gain, cut ? 0.055 : load ? 0.185 : 0.103, 0.035);
  ease(v.road.gain, 0.195 * (speed / 50) ** 1.35, 0.1);
}

// One-shot envelopes. Positive frequency glides give the cargo weight.
function strike(source, output, delay, duration, peak, attack) {
  const t = ctx.currentTime + delay;
  const g = gain(master, 0);
  output.connect(g);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.start(t);
  source.stop(t + duration + 0.02);
}
function tone(hz, end, length, volume, delay = 0, type = 'triangle', attack = 0.004) {
  const osc = ctx.createOscillator(), t = ctx.currentTime + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + length * 0.78);
  strike(osc, osc, delay, length, volume, attack);
}
function grit(hz, length, volume, delay = 0, q = 0.9) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  n.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = hz;
  f.Q.value = q;
  n.connect(f);
  strike(n, f, delay, length, volume, 0.003);
}
function bell(hz, delay, volume = 0.15) {
  tone(hz, hz, 0.46, volume, delay, 'sine');
  tone(hz * 2.01, hz * 2.01, 0.22, volume * 0.36, delay, 'sine');
}

export function sfx(name) {
  if (!van || muted || ctx.state === 'closed') return;
  const t = ctx.currentTime;
  if (t - (last.get(name) ?? -1) < (name === 'hit' ? 0.14 : 0.055)) return;
  last.set(name, t);
  switch (name) {
    case 'tap':
      tone(610, 380, 0.08, 0.135);
      break;
    case 'load':
      tone(178, 66, 0.17, 0.33);
      grit(580, 0.15, 0.35);
      tone(293, 191, 0.1, 0.12, 0.05);
      break;
    case 'strap':
      for (let i = 0; i < 5; i++) {
        grit(2900, 0.044, 0.18, i * 0.031, 1.2);
        tone(790 + i * 90, 440, 0.037, 0.08, i * 0.031);
      }
      tone(345, 125, 0.12, 0.23, 0.17);
      break;
    case 'start':
      for (let i = 0; i < 3; i++) grit(550, 0.115, 0.3, i * 0.065);
      tone(67, 162, 0.55, 0.24, 0.095, 'triangle', 0.065);
      break;
    case 'hit':
      tone(143, 39, 0.27, 0.36);
      grit(420, 0.26, 0.58);
      grit(1650, 0.12, 0.21, 0.056);
      break;
    case 'drop':
      tone(440, 98, 0.51, 0.19);
      grit(360, 0.26, 0.5, 0.29);
      tone(115, 43, 0.2, 0.27, 0.29);
      break;
    case 'glass':
      grit(4700, 0.35, 0.27);
      for (let i = 0; i < 10; i++) {
        const hz = 1080 + Math.random() * 3200;
        tone(hz, hz * 0.97, 0.23, 0.055, i * i * 0.005, 'sine');
      }
      break;
    case 'bridge':
      grit(240, 0.88, 0.89);
      grit(1420, 0.63, 0.34, 0.07);
      tone(128, 29, 0.67, 0.48);
      for (const hz of [298, 469, 643, 1019]) tone(hz, hz * 0.8, 0.84, 0.107, 0.04, 'sine');
      break;
    case 'win':
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66, 1567.98].forEach((hz, i) =>
        bell(hz, [0, 0.107, 0.214, 0.37, 0.54, 0.63, 0.72][i]));
      [196, 293.66, 392].forEach(hz => tone(hz, hz, 1.05, 0.105, 0.72, 'triangle', 0.028));
      break;
    case 'horn':
      for (const hz of [345, 431]) {
        tone(hz, hz * 0.98, 0.26, 0.17, 0, 'sawtooth', 0.018);
        tone(hz, hz * 0.98, 0.39, 0.17, 0.18, 'sawtooth', 0.023);
      }
      break;
    case 'pickup':
      bell(659.25, 0);
      bell(987.77, 0.082);
      break;
    case 'brake':
      grit(2750, 0.4, 0.14);
      tone(1060, 575, 0.34, 0.067, 0, 'sine', 0.052);
      break;
  }
}
