// Cached, layered mechanical damage reports for CHALK's fictional armor.
// These are presentation cues, not a second simulation or real-vehicle model.
export const TANK_AUDIO_PROFILES = Object.freeze({
  track: { duration: .85, gain: .3, range: 700, lowpass: 5200, highpass: 85, wet: .13 },
  engine: { duration: 1.15, gain: .3, range: 700, lowpass: 2200, highpass: 30, wet: .1 },
  turret: { duration: .7, gain: .24, range: 600, lowpass: 3400, highpass: 110, wet: .12 },
  gun: { duration: .65, gain: .34, range: 900, lowpass: 6100, highpass: 70, wet: .22 },
  optics: { duration: .42, gain: .23, range: 450, lowpass: 8500, highpass: 1200, wet: .08 },
  stowage: { duration: .55, gain: .22, range: 600, lowpass: 3400, highpass: 160, wet: .1 },
  fire: { duration: 1.15, gain: .29, range: 750, lowpass: 3500, highpass: 95, wet: .1 },
  cookoff: { duration: .95, gain: .4, range: 1600, lowpass: 5600, highpass: 45, wet: .25 },
  burst: { duration: .5, gain: .42, range: 1800, lowpass: 6900, highpass: 55, wet: .3 },
  detonation: { duration: 2.45, gain: .55, range: 6000, lowpass: 7500, highpass: 22, wet: .4 },
  hull: { duration: 1.2, gain: .32, range: 1100, lowpass: 2900, highpass: 55, wet: .17 },
  extinguish: { duration: .7, gain: .14, range: 350, lowpass: 4800, highpass: 400, wet: .04 },
  repair: { duration: .32, gain: .12, range: 250, lowpass: 2700, highpass: 180, wet: .04 },
  starter: { duration: 1.4, gain: .22, range: 650, lowpass: 2300, highpass: 35, wet: .1 },
  ignition: { duration: .75, gain: .24, range: 700, lowpass: 1900, highpass: 30, wet: .1 },
  shutdown: { duration: .8, gain: .17, range: 500, lowpass: 1400, highpass: 30, wet: .08 },
  shift: { duration: .38, gain: .12, range: 220, lowpass: 3100, highpass: 110, wet: .04 },
  loading: { duration: .7, gain: .14, range: 160, lowpass: 4200, highpass: 160, wet: .08 },
  unloading: { duration: .72, gain: .12, range: 160, lowpass: 3500, highpass: 160, wet: .08 },
  breech: { duration: .26, gain: .17, range: 180, lowpass: 5000, highpass: 180, wet: .06 },
  rumble: { duration: 1.12, gain: .18, range: 800, lowpass: 1400, highpass: 28, wet: .12 },
});

export function tankAudioKey(event) {
  if (event?.tankEventType === 'component-failed') return ({ leftTrack: 'track', rightTrack: 'track', engine: 'engine', turret: 'turret', gun: 'gun', optics: 'optics', ammoRack: 'stowage' })[event.component] || 'hull';
  const operation = ({ 'engine-starting': 'starter', 'engine-started': 'ignition', 'engine-stopped': 'shutdown', gear: 'shift', loading: 'loading', unloading: 'unloading', loaded: 'breech', unloaded: 'breech', 'engine-running': 'rumble' })[event?.tankEventType || event?.vehicleEventType];
  if (operation) return operation;
  return ({ 'fire-started': 'fire', 'cookoff-started': 'cookoff', 'cookoff-burst': 'burst', 'ammo-detonation': 'detonation', 'hull-destroyed': 'hull', 'fire-out': 'extinguish', 'component-repaired': 'repair' })[event?.tankEventType] || null;
}
export function tankAudioProfile(event) { return TANK_AUDIO_PROFILES[tankAudioKey(event)] || null; }

/** One bounded mono buffer per distinct event, built once at audio unlock. */
export function tankDamageAudioData(sampleRate, key) {
  const p = TANK_AUDIO_PROFILES[key];
  if (!p || !Number.isFinite(sampleRate) || sampleRate < 4000) return new Float32Array(0);
  const data = new Float32Array(Math.ceil(sampleRate * p.duration)), tau = Math.PI * 2;
  let seed = [...key].reduce((value, char) => (Math.imul(value, 31) + char.charCodeAt(0)) >>> 0, 1717), low = 0, mid = 0;
  const decay = (t, start, rate) => t < start ? 0 : Math.exp(-(t - start) * rate);
  const metal = (t, start, fundamental, strength = 1) => {
    const age = t - start; if (age < 0) return 0;
    return strength * (Math.sin(age * tau * fundamental) * Math.exp(-age * 15) +
      Math.sin(age * tau * fundamental * 2.37) * Math.exp(-age * 26) * .38 +
      Math.sin(age * tau * fundamental * 4.13) * Math.exp(-age * 36) * .19);
  };
  for (let i = 0; i < data.length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 4294967296 * 2 - 1;
    low += (white - low) * (1 - Math.exp(-tau * 155 / sampleRate));
    mid += (white - mid) * (1 - Math.exp(-tau * 1650 / sampleRate));
    const high = white - mid;
    let value = 0;
    if (key === 'starter') {
      const pulse = Math.max(0, Math.sin(t * tau * 8)) ** 3;
      value = (Math.sin(tau*(58*t+8*t*t))*.25 + low*2 + mid*.18) * (.25+.75*pulse) * Math.min(1,t*14);
    } else if (key === 'ignition' || key === 'shutdown' || key === 'rumble') {
      const rising = key === 'ignition', running = key === 'rumble';
      const phase = tau*(58*t+(rising?24:running?0:-20)*t*t);
      const envelope = running ? Math.sin(Math.PI*t/p.duration)**.35 : rising ? Math.min(1,t*30)*Math.exp(-t*2.5) : Math.exp(-t*4);
      value = (Math.sin(phase)*.4+Math.sin(phase*2)*.13+low*1.8+mid*.08)*envelope*(.8+.2*Math.sin(t*39)**2);
    } else if (key === 'shift') {
      value = metal(t,0,169,.45)+metal(t,.13,342,.3)+mid*decay(t,.07,45)*.35+low*decay(t,0,18)*.4;
    } else if (key === 'loading' || key === 'unloading') {
      const reverse = key === 'unloading';
      value = mid*.18*Math.sin(Math.PI*t/p.duration)**2 + metal(t,reverse?0:.42,reverse?340:160,.5)+metal(t,reverse?.4:.06,reverse?210:420,.27);
    } else if (key === 'breech') {
      value = metal(t,0,234,.6)+metal(t,.055,472,.2)+mid*decay(t,0,38)*.5;
    } else if (key === 'track') {
      value = mid * (decay(t, 0, 25) + .55 * decay(t, .12, 28) + .3 * decay(t, .31, 22)) +
        metal(t, 0, 157, .6) + metal(t, .12, 284, .35) + metal(t, .31, 113, .3) + metal(t, .49, 210, .12);
    } else if (key === 'engine') {
      const phase = tau * (76 * t - 24 * t * t);
      value = (Math.sin(phase) * .38 + Math.sin(phase * 2) * .13 + low * 1.3 + mid * .18) * Math.exp(-t * 3.8) * (.7 + .3 * Math.sin(t * 55) ** 2);
    } else if (key === 'turret') {
      value = mid * .45 * Math.exp(-t * 7) * (.5 + .5 * Math.sin(t * 84) ** 2) + metal(t, 0, 389, .38) + metal(t, .18, 177, .18);
    } else if (key === 'optics') {
      value = high * (decay(t, 0, 65) * .8 + decay(t, .07, 35) * .21 + decay(t, .16, 28) * .13) + metal(t, 0, 2719, .22) + metal(t, .09, 1763, .13);
    } else if (key === 'gun' || key === 'stowage' || key === 'repair') {
      const strong = key === 'gun' ? 1 : key === 'repair' ? .25 : .6;
      value = mid * decay(t, 0, 38) * strong + metal(t, 0, key === 'gun' ? 233 : 381, .5) + metal(t, .11, 179, .15);
    } else if (key === 'fire' || key === 'extinguish') {
      const envelope = key === 'fire' ? Math.min(1, t * 45) * Math.exp(-t * 3.2) : Math.sin(Math.PI * t / p.duration) ** .7;
      value = (low * (key === 'fire' ? 2.8 : .2) + mid * .55 + high * .11) * envelope;
    } else if (key === 'hull') {
      value = low * (decay(t, 0, 7) + .7 * decay(t, .23, 9)) * 1.5 + mid * decay(t, 0, 17) * .23 +
        metal(t, 0, 113, .44) + metal(t, .23, 171, .3) + metal(t, .51, 293, .12);
    } else if (key === 'detonation') {
      const pressure = Math.sin(tau * (58 * t - 8 * t * t)) * Math.exp(-t * 6.5);
      value = white * decay(t, 0, 42) * .7 + pressure * .6 + low * Math.exp(-t * 2.1) * 2.9 +
        mid * (decay(t, .055, 9) * .5 + decay(t, .4, 8) * .12) + metal(t, .27, 137, .14) + metal(t, .61, 347, .1);
    } else {
      const start = key === 'cookoff', tail = start ? .6 : .2;
      value = (white * .72 + low * 1.7) * decay(t, 0, start ? 22 : 38) +
        mid * decay(t, .075, 38) * .3 + low * decay(t, .08, start ? 4 : 12) * tail + metal(t, .035, 243, .15);
    }
    const fade = Math.min(1, t / .0005, (p.duration - t) / .04);
    data[i] = value * fade;
  }
  let peak = 0; for (const value of data) peak = Math.max(peak, Math.abs(value));
  if (peak > 0) for (let i = 0; i < data.length; i++) data[i] *= .78 / peak;
  return data;
}
