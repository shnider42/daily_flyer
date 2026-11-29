// Original Pocket Sports score and crowd synthesis. No samples or melodies
// from broadcasts are used. Mono 22.05kHz buffers keep mobile playback cheap.
export const AUDIO_SAMPLE_RATE = 22050;
export const THEME_BPM = 118;
export const THEME_BEATS = 32;
export const THEME_SECONDS = THEME_BEATS * 60 / THEME_BPM;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rate = value => clamp(Math.round(Number(value) || AUDIO_SAMPLE_RATE), 8000, 48000);
const midi = note => 440 * 2 ** ((note - 69) / 12);
const rng = seed => { let state = seed >>> 0; return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; }; };

function add(data, sampleRate, start, duration, synth, level = 1) {
  const from = Math.max(0, Math.floor(start * sampleRate));
  const count = Math.min(Math.ceil(duration * sampleRate), data.length - from);
  for (let i = 0; i < count; i++) data[from + i] += synth(i / sampleRate, i, duration) * level;
}
function finish(data, sampleRate, peak = .88, room = false) {
  if (room) {
    // Finite taps supply a little arena depth without a running effect graph.
    const dry = data.slice();
    for (const [seconds, gain] of [[.073, .1], [.137, .065], [.223, .035]]) {
      const delay = Math.round(seconds * sampleRate);
      for (let i = delay; i < data.length; i++) data[i] += dry[i - delay] * gain;
    }
  }
  let max = .001;
  for (let i = 0; i < data.length; i++) { data[i] = Math.tanh(data[i] * 1.1); max = Math.max(max, Math.abs(data[i])); }
  const gain = peak / max, fade = Math.max(1, Math.round(sampleRate * .009));
  for (let i = 0; i < data.length; i++) data[i] *= gain * Math.min(1, i / fade, (data.length - 1 - i) / fade);
  return data;
}
function brass(data, sampleRate, at, note, duration, level) {
  const frequency = midi(note);
  add(data, sampleRate, at, duration, (t, _i, length) => {
    const envelope = Math.min(1, t / .025) * Math.min(1, (length - t) / .11) * (.8 + .2 * Math.exp(-t * 9));
    const phase = TAU * frequency * t + Math.sin(t * TAU * 4.9) * .013;
    const bright = .25 + .35 * Math.exp(-t * 7);
    return envelope * (Math.sin(phase) + Math.sin(phase * 1.004) * .24
      + Math.sin(phase * 2) * bright + Math.sin(phase * 3) * .14 + Math.sin(phase * 4) * .045);
  }, level);
}
function bass(data, sampleRate, at, note, duration, level) {
  const frequency = midi(note);
  add(data, sampleRate, at, duration, (t, _i, length) => Math.min(1, t / .008)
    * Math.min(1, (length - t) / .07) * Math.exp(-t * 2)
    * (Math.sin(TAU * frequency * t) + .22 * Math.sin(TAU * frequency * 2 * t)), level);
}
function kick(data, sampleRate, at, level) {
  add(data, sampleRate, at, .21, t => Math.sin(TAU * (45 * t + 7 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 22), level);
}
function snare(data, sampleRate, at, level, random) {
  let previous = 0;
  add(data, sampleRate, at, .19, t => {
    const noise = random() * 2 - 1, high = noise - previous * .7; previous = noise;
    return (high * .65 + Math.sin(TAU * 181 * t) * .2) * Math.exp(-t * 23) * Math.min(1, t / .003);
  }, level);
}
function hat(data, sampleRate, at, open, level, random) {
  let previous = 0;
  add(data, sampleRate, at, open ? .18 : .065, t => {
    const noise = random() * 2 - 1, high = noise - previous; previous = noise;
    return high * Math.exp(-t * (open ? 26 : 68));
  }, level);
}

/** Eight original bars: bright brass/synth, syncopated bass, drums and fills. */
export function createThemePCM(requestedRate = AUDIO_SAMPLE_RATE) {
  const sampleRate = rate(requestedRate), beat = 60 / THEME_BPM;
  const data = new Float32Array(Math.ceil(THEME_SECONDS * sampleRate)), random = rng(20040917);
  const harmony = [[50, 62, 65, 69], [46, 58, 62, 65], [53, 60, 65, 69], [48, 60, 64, 67],
    [43, 58, 62, 67], [46, 58, 62, 65], [45, 57, 62, 64], [50, 62, 65, 69]];
  const melody = [
    [[0,62,.7],[1.5,69,.28],[2.25,67,.46],[3,65,.65]],
    [[0,72,.6],[1,69,.38],[2.5,64,.27],[3.25,65,.42]],
    [[.5,70,.45],[1.5,74,.33],[2.25,72,.42],[3.25,67,.48]],
    [[0,69,1.15],[2,76,.38],[3,72,.7]],
    [[0,74,.5],[.75,69,.45],[2,77,.4],[2.75,76,.25],[3.25,74,.5]],
    [[.5,67,.48],[1.25,70,.4],[2.25,74,.6],[3.25,72,.4]],
    [[0,76,.7],[1.5,74,.4],[2.25,69,.48],[3.5,67,.25]],
    [[0,65,.48],[.75,64,.25],[1.5,69,.4],[2.25,72,.48],[3.25,74,.5]],
  ];
  for (let bar = 0; bar < 8; bar++) {
    const start = bar * 4 * beat, [root, ...chord] = harmony[bar];
    for (const offset of [0, 2.75]) for (const note of chord)
      brass(data, sampleRate, start + offset * beat, note, beat * .62, .055);
    for (const [offset, note, length] of melody[bar])
      brass(data, sampleRate, start + offset * beat, note, length * beat, .135);
    for (const [offset, note] of [[0,root-12],[.75,root-12],[1.75,root],[2.5,root-5],[3.25,root-12]])
      bass(data, sampleRate, start + offset * beat, note, beat * .49, .24);
    for (const offset of [0, 1.5, 2, ...(bar % 2 ? [3.25] : [])]) kick(data, sampleRate, start + offset * beat, .42);
    for (const offset of [1, 3]) snare(data, sampleRate, start + offset * beat, .2, random);
    for (let eighth = 0; eighth < 8; eighth++)
      hat(data, sampleRate, start + eighth * beat / 2, eighth === 7 && bar % 2 === 1, eighth % 2 ? .035 : .05, random);
    if (bar === 3 || bar === 7) for (const [offset, frequency] of [[2.5,160],[2.75,132],[3.5,100]])
      add(data, sampleRate, start + offset * beat, .19, t => Math.sin(TAU * frequency * t * (1 - t * .3)) * Math.exp(-t * 15), .16);
  }
  return finish(data, sampleRate, .86, true);
}

// Crowd texture is deliberately unvoiced: no pitched oscillators, vowel tables,
// or simulated individual speakers. Broad, quiet noise and irregular handclaps
// give the arena some life without the old synthetic chanting/groaning.
function crowdNoise(random, sampleRate, lowCut = 180, highCut = 2400) {
  const lowDecay = Math.exp(-TAU * lowCut / sampleRate), highDecay = Math.exp(-TAU * highCut / sampleRate);
  let low = 0, high = 0;
  return () => {
    const white = random() * 2 - 1;
    low = lowDecay * low + (1 - lowDecay) * white;
    high = highDecay * high + (1 - highDecay) * white;
    return high - low;
  };
}
const soften = value => { const u = clamp(value, 0, 1); return u * u * (3 - 2 * u); };
function crowdWash(data, sampleRate, at, duration, level, random, attack = .18, release = .45) {
  const noise = crowdNoise(random, sampleRate);
  let energy = .75, nextEnergy = .75, nextChange = 0;
  add(data, sampleRate, at, duration, (t, _i, length) => {
    if (t >= nextChange) { nextEnergy = .6 + random() * .4; nextChange = t + .09 + random() * .16; }
    energy += (nextEnergy - energy) * Math.min(1, 12 / sampleRate);
    return noise() * energy * soften(t / attack) * soften((length - t) / release);
  }, level);
}
function handclap(data, sampleRate, at, level, random) {
  const noise = crowdNoise(random, sampleRate, 350, 3200 + random() * 900);
  const decay = .008 + random() * .009, second = .006 + random() * .006;
  add(data, sampleRate, at, .085, t => {
    const slap = Math.exp(-t / decay) + (t > second ? .6 * Math.exp(-(t - second) / decay) : 0);
    return noise() * slap * soften(t / .0015);
  }, level);
}
function finishCrowd(data, sampleRate, targetRms, peak) {
  let mean = 0;
  for (const value of data) mean += value;
  mean /= data.length;
  let sum = 0, max = .0001;
  const fade = Math.round(sampleRate * .025);
  for (let i = 0; i < data.length; i++) {
    data[i] = (data[i] - mean) * soften(Math.min(i, data.length - i - 1) / fade);
    sum += data[i] * data[i]; max = Math.max(max, Math.abs(data[i]));
  }
  // Keep both perceived level and peaks restrained. Peak-only normalization
  // made the old quiet crowd sources just as loud as the highlight reactions.
  const gain = Math.min(targetRms / Math.max(.0001, Math.sqrt(sum / data.length)), peak / max);
  for (let i = 0; i < data.length; i++) data[i] *= gain;
  return data;
}

const REACTIONS = Object.freeze({
  anticipation: { seconds: .88, seed: 1703, rms: .07, peak: .34 },
  disappointment: { seconds: 1.08, seed: 3217, rms: .055, peak: .3 },
  disapproval: { seconds: 1.16, seed: 9221, rms: .06, peak: .32 },
  applause: { seconds: 1.9, seed: 7321, rms: .09, peak: .48 },
});

/** Soft arena swells and dispersed handclaps; never synthesized crowd voices. */
export function createCrowdReactionPCM(kind, requestedRate = AUDIO_SAMPLE_RATE) {
  const sampleRate = rate(requestedRate), name = Object.hasOwn(REACTIONS, kind) ? kind : 'anticipation';
  const { seconds, seed, rms, peak } = REACTIONS[name], random = rng(seed);
  const data = new Float32Array(Math.ceil(seconds * sampleRate));
  crowdWash(data, sampleRate, 0, seconds, name === 'applause' ? .22 : .32, random,
    name === 'anticipation' ? .12 : .2, name === 'disappointment' ? .75 : .45);
  if (name === 'applause') {
    // Independent claps spread in time, size, and tone: no synchronized snare
    // pattern or pitched cheer under the score celebration.
    for (let i = 0; i < 62; i++) {
      const at = .04 + random() * (seconds - .22);
      const tail = soften((seconds - at) / .6);
      handclap(data, sampleRate, at, (.12 + random() * .2) * tail, random);
    }
  }
  return finishCrowd(data, sampleRate, rms, peak);
}

export function createCrowdBedPCM(requestedRate = AUDIO_SAMPLE_RATE) {
  const sampleRate = rate(requestedRate), data = new Float32Array(sampleRate * 6), random = rng(43581);
  const noise = crowdNoise(random, sampleRate, 220, 1700);
  let energy = .8, nextEnergy = .8, nextChange = 0;
  for (let i = 0; i < data.length; i++) {
    if (i >= nextChange) { nextEnergy = .7 + random() * .25; nextChange = i + sampleRate * (.35 + random() * .45); }
    energy += (nextEnergy - energy) * 2 / sampleRate;
    data[i] = noise() * energy;
  }
  return finishCrowd(data, sampleRate, .045, .24);
}
