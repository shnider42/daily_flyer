export const NEAR_GUNFIRE = Object.freeze({ default: 2, min: .5, max: 3, fullDistance: 80, fadeDistance: 480 });

// Change only the dry, nearby firearm report. Existing distance loss and cover
// filtering happen before this multiplier; room/street returns keep their old
// energy. The distant mix is exactly unchanged beyond the fade boundary.
export function nearGunfireGain(distance, volume = NEAR_GUNFIRE.default, { own = false, weapon = 'rifle' } = {}) {
  if (weapon === 'tank-cannon' || weapon === 'rocket') return 1;
  const level = Number.isFinite(volume) ? Math.max(NEAR_GUNFIRE.min, Math.min(NEAR_GUNFIRE.max, volume)) : NEAR_GUNFIRE.default;
  if (own) return level;
  if (!Number.isFinite(distance)) return 1;
  const t = Math.max(0, Math.min(1, (distance - NEAR_GUNFIRE.fullDistance) / (NEAR_GUNFIRE.fadeDistance - NEAR_GUNFIRE.fullDistance)));
  const near = 1 - t * t * (3 - 2 * t);
  return 1 + (level - 1) * near;
}

// A cached last-resort report when a recording cannot load. This is synthesized
// sound design, never a recording of a particular firearm. No per-shot noise
// generation or stacked oscillators are needed during a firefight.
export function fallbackReportData(sampleRate, weapon = 'rifle') {
  const rate = Math.max(8000, Math.min(96000, Number(sampleRate) || 44100));
  if (weapon === 'rocket') {
    // A compact, cached ignition and exhaust wash, separate from the launcher
    // thump and rifle crack. It consumes one spatial voice, not a running loop.
    const duration = .42, data = new Float32Array(Math.ceil(rate * duration));
    let seed = 28031, low = 0, peak = 0;
    const smooth = Math.exp(-2 * Math.PI * 760 / rate);
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = seed / 2147483648 - 1, time = i / rate;
      low = low * smooth + white * (1 - smooth);
      const ignition = Math.exp(-time / .023), wash = Math.exp(-time / .12);
      data[i] = (low * (1.5 * ignition + 1.8 * wash) + white * .11 * wash) * Math.min(1, time / .0015) * Math.min(1, (duration - time) / .045);
      peak = Math.max(peak, Math.abs(data[i]));
    }
    const scale = .78 / Math.max(.001, peak);
    for (let i = 0; i < data.length; i++) data[i] *= scale;
    data[0] = data[data.length - 1] = 0;
    return data;
  }
  const cannon = weapon === 'tank-cannon', pistol = weapon === 'pistol';
  const support = weapon === 'support' || weapon === 'hostile_support' || weapon === 'vehicle-mg', heavy = weapon === 'sniper';
  const duration = cannon ? .86 : pistol ? .19 : heavy ? .36 : support ? .23 : .29;
  const data = new Float32Array(Math.ceil(rate * duration));
  let seed = cannon ? 27479 : pistol ? 14249 : heavy ? 15131 : support ? 5471 : weapon === 'hostile' ? 9127 : 3169;
  let low = 0, previous = 0, peak = 0;
  const smooth = Math.exp(-2 * Math.PI * (cannon ? 330 : 950) / rate);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1, time = i / rate;
    low = low * smooth + white * (1 - smooth);
    const crack = (white - previous * .65) * Math.exp(-time / (cannon ? .008 : .0038));
    const body = low * (cannon ? 2.6 : pistol ? .8 : heavy ? 1.5 : 1.1) * Math.exp(-time / (cannon ? .12 : pistol ? .018 : heavy ? .052 : .032));
    const pressure = Math.sin(2 * Math.PI * (cannon ? 58 : heavy ? 88 : support ? 126 : 142) * time) * (cannon ? .42 : .15) * Math.exp(-time / (cannon ? .15 : .026));
    // The cannon stays one real shot/one source. Its pressure body and brief
    // recoil mechanism sit inside that same cached report, never a second bang.
    const recoilTime = time - .14, closureTime = time - .31;
    const mechanism = cannon ? Math.sin(time * 2 * Math.PI * 31) * .18 * Math.exp(-time / .2) +
      (recoilTime > 0 ? (Math.sin(recoilTime * 2 * Math.PI * 164) * .16 + low * .6) * Math.exp(-recoilTime / .055) : 0) +
      (closureTime > 0 ? Math.sin(closureTime * 2 * Math.PI * 611) * .06 * Math.exp(-closureTime / .024) : 0) : 0;
    const attack = Math.min(1, time / (cannon ? .0008 : .0003)), end = Math.min(1, (duration - time) / .025);
    data[i] = (crack * (cannon ? .4 : .55) + body + pressure + mechanism) * attack * end;
    peak = Math.max(peak, Math.abs(data[i])); previous = white;
  }
  const scale = .82 / Math.max(.001, peak);
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  data[data.length - 1] = 0;
  return data;
}

// Short deterministic loops for generic game armor, not recordings or claims
// about a particular real vehicle. Buffers are created only at audio unlock.
export function armorLoopData(sampleRate, layer = 'tank') {
  const rate = Math.max(8000, Math.min(96000, Number(sampleRate) || 44100));
  const data = new Float32Array(rate * 2), track = layer === 'track', turret = layer === 'turret';
  let seed = 43271, low = 0, peak = 0;
  const smoothing = Math.exp(-2 * Math.PI * (turret ? 650 : track ? 1400 : 260) / rate);
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1, t = i / rate;
    low = low * smoothing + white * (1 - smoothing);
    const fundamental = layer === 'apc' ? 54 : 42;
    const contact = Math.exp(-(t % (1 / 12)) * 105);
    data[i] = turret ? low * .24 + Math.sin(t * 2 * Math.PI * 170) * .09 + Math.sin(t * 2 * Math.PI * 510) * .025
      : track ? (Math.sin(t * 2 * Math.PI * 760) * .16 + Math.sin(t * 2 * Math.PI * 1330) * .07 + white * .13) * contact + low * .12
      : (Math.sin(t * 2 * Math.PI * fundamental) * .38 + Math.sin(t * 2 * Math.PI * fundamental * 2) * .14 +
        Math.sin(t * 2 * Math.PI * fundamental * 3) * .065) * (.91 + .09 * Math.sin(t * 2 * Math.PI * 3)) + low * .32;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  const scale = (turret ? .4 : track ? .55 : .65) / Math.max(.001, peak);
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  const seam = Math.ceil(rate * .02), end = data.length - seam;
  for (let i = 0; i < seam; i++) {
    const t = i / (seam - 1), blend = t * t * (3 - 2 * t);
    data[end + i] = data[end + i] * (1 - blend) + data[i] * blend;
  }
  // The crossfade ends at the sample immediately before the returned start,
  // keeping the loop seam on the same waveform rather than jumping backward.
  return data.subarray(seam);
}

export function armorImpactData(sampleRate, variant = 0) {
  const rate = Math.max(8000, Math.min(96000, Number(sampleRate) || 44100));
  const data = new Float32Array(Math.ceil(rate * .26)), pitch = 1 + (variant % 3 - 1) * .035;
  let seed = 20987 + variant * 137, peak = 0;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const t = i / rate, noise = seed / 2147483648 - 1;
    data[i] = (noise * .4 * Math.exp(-t / .008) + Math.sin(t * 2 * Math.PI * 153 * pitch) * .36 * Math.exp(-t / .057) +
      Math.sin(t * 2 * Math.PI * 287 * pitch) * .17 * Math.exp(-t / .035) + Math.sin(t * 2 * Math.PI * 947 * pitch) * .06 * Math.exp(-t / .022)) *
      Math.min(1, t / .0006) * Math.min(1, (.26 - t) / .04);
    peak = Math.max(peak, Math.abs(data[i]));
  }
  for (let i = 0; i < data.length; i++) data[i] *= .7 / Math.max(.001, peak);
  data[0] = data[data.length - 1] = 0;
  return data;
}

// Original procedural surface foley, not recorded impacts or ricochet physics.
// Three short variants per material are generated once when audio is unlocked.
// A single buffer contains its attack and small debris decay, so automatic
// fire does not allocate a second voice for every chip or cosmetic particle.
const impact = (material, duration, gain, highpass, lowpass, wet) => Object.freeze({ material, duration, gain, highpass, lowpass, wet });
export const IMPACT_PROFILES = Object.freeze({
  concrete: impact('concrete', .145, .15, 300, 5800, .12),
  stone: impact('stone', .13, .14, 380, 6200, .12),
  metal: impact('metal', .17, .17, 240, 7000, .1),
  wood: impact('wood', .12, .12, 160, 3600, .065),
  rubber: impact('rubber', .095, .1, 70, 1600, .025),
  body: impact('body', .09, .105, 140, 2400, .03),
});
export function impactProfile(material) { return Object.hasOwn(IMPACT_PROFILES, material) ? IMPACT_PROFILES[material] : IMPACT_PROFILES.concrete; }

export function impactReportData(sampleRate, material = 'concrete', variant = 0) {
  const rate = Math.max(8000, Math.min(96000, Number(sampleRate) || 44100));
  const p = impactProfile(material), turn = Number.isFinite(Number(variant)) ? Math.abs(Math.trunc(Number(variant))) % 3 : 0;
  const data = new Float32Array(Math.ceil(rate * p.duration));
  const soft = p.material === 'rubber' || p.material === 'body', wood = p.material === 'wood', metal = p.material === 'metal';
  const stone = p.material === 'stone', frequency = soft ? 380 : wood ? 850 : metal ? 1600 : 1350;
  const smooth = Math.exp(-2 * Math.PI * frequency / rate);
  const pitch = 1 + (turn - 1) * .025;
  const resonances = metal ? [[1643, .065, .025], [2869, .04, .018], [3911, .025, .012]]
    .filter(([hz]) => hz * pitch < rate * .46) : [];
  let seed = 1871 + turn * 7919 + Object.keys(IMPACT_PROFILES).indexOf(p.material) * 137, low = 0, previous = 0, peak = 0;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1, time = i / rate;
    low = low * smooth + white * (1 - smooth);
    const snap = (white - previous * .55) * Math.exp(-time / (soft ? .0038 : .0022));
    let value = snap * (soft ? .11 : .6) + low * (soft ? 1.7 : wood ? 1.2 : .65) * Math.exp(-time / (wood ? .019 : soft ? .017 : .01));
    if (metal) {
      // Brief, inharmonic metal resonances, kept below the device Nyquist limit.
      for (const [hz, strength, decay] of resonances) value += Math.sin(2 * Math.PI * hz * pitch * time) * strength * Math.exp(-time / decay);
    } else if (!soft && !wood) {
      const chips = Math.exp(-(((time - .032 - turn * .003) / .008) ** 2)) + .55 * Math.exp(-(((time - .069) / .012) ** 2));
      value += (white - low * .5) * ((stone ? .16 : .12) * Math.exp(-time / .023) + .04 * chips);
    }
    value *= Math.min(1, time / .0004) * Math.min(1, (p.duration - time) / .018);
    data[i] = value; peak = Math.max(peak, Math.abs(value)); previous = white;
  }
  const scale = (soft ? .6 : .72) / Math.max(.001, peak);
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  data[0] = data[data.length - 1] = 0;
  return data;
}
