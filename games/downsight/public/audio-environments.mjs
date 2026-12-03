/** Bounded acoustic approximation of Blackpine's existing open timber shelter.
 * Roof: x -12.51..12.51, z -1.15..6.25, y about 3.9 m (range.mjs).
 * These kernels are authored responses, not measured impulse responses. The
 * early taps represent the concrete slab / roof; the longer open response has
 * separated landscape returns and a rolling diffuse decay. Both remain audible
 * from the firing line; the shelter is not an invented enclosed room. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
const smooth = n => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t); };

export const RANGE_ACOUSTICS = Object.freeze({
  roof: Object.freeze({minX: -12.51, maxX: 12.51, minZ: -1.15, maxZ: 6.25, height: 3.9}),
  coveredDuration: 1.12,
  openDuration: 2.65,
  landscapeAtLine: .72,
  soundSpeed: 343,
});

export function coveredAmount(position = {}) {
  const x = finite(position.x), z = finite(position.z, 3.5), y = finite(position.y, 1.65), r = RANGE_ACOUSTICS.roof;
  if (y > r.height + .1) return 0;
  const edge = Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
  return smooth((edge + .25) / .8);
}

export function rangeEnvironment(position = {}) {
  const covered = coveredAmount(position);
  return {kind: covered > .5 ? 'covered-line' : 'open-apron', covered, open: 1 - covered,
    label: covered > .5 ? 'Covered firing line' : 'Open apron'};
}

/** Camera yaw uses Three's YXZ convention: forward is (-sin(yaw), 0, -cos(yaw)). */
export function sourceSpatial(source = {}, listener = {}) {
  const dx = finite(source.x) - finite(listener.x), dy = finite(source.y, 1.65) - finite(listener.y, 1.65), dz = finite(source.z) - finite(listener.z, 3.5);
  const yaw = finite(listener.yaw), distance = Math.hypot(dx, dy, dz), lateral = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return {distance, pan: clamp(lateral / Math.max(2, distance), -.95, .95), delay: Math.min(distance / RANGE_ACOUSTICS.soundSpeed, 2)};
}

export function reverbImpulseData(sampleRate, kind = 'covered') {
  const rate = Math.max(8000, Math.min(192000, finite(sampleRate, 48000))), covered = kind === 'covered';
  const duration = covered ? RANGE_ACOUSTICS.coveredDuration : RANGE_ACOUSTICS.openDuration;
  const channels = [new Float32Array(Math.ceil(rate * duration)), new Float32Array(Math.ceil(rate * duration))];
  const taps = covered
    ? [[.0096,.34,.30],[.0144,.42,.46],[.029,.24,.15],[.046,.16,.23],[.071,.105,.075],[.112,.055,.079]]
    : [[.176,.34,.28],[.295,.28,.34],[.462,.25,.18],[.672,.18,.23],[.941,.135,.10],[1.255,.085,.12],[1.61,.045,.061]];
  for (let channel = 0; channel < 2; channel++) {
    const output = channels[channel];
    let seed = (covered ? 0x53484544 : 0x50494e45) ^ (channel * 0x9e3779b9), previous = 0, low = 0;
    const onset = covered ? .024 : .155, decay = covered ? .16 : .55;
    const scale = (covered ? .12 : .26) / Math.sqrt(rate * .035);
    for (let i = Math.ceil(onset * rate); i < output.length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const noise = (seed >>> 0) / 2147483648 - 1;
      previous += (covered ? .24 : .14) * (noise - previous);low += .055 * (previous-low);
      const t = i / rate - onset, fade = Math.min(1, t / (covered ? .025 : .07));
      output[i] = (previous*.72+low*.28) * scale * Math.exp(-t / decay) * fade;
    }
    for (let n=0;n<taps.length;n++) {
      const [at,left,right]=taps[n],index=Math.floor((at+(channel?(.0007+(n%3)*.00045):0))*rate),gain=channel?right:left;
      // A short filtered pulse preserves a recognizable return while softening
      // its front. Late paths get broader instead of copying the dry transient.
      const width=Math.max(5,Math.ceil(rate*(covered?.00022:.00032+n*.00004))),decayFrames=rate*(covered?.000065:.000095+n*.000018);
      let sum=0;for(let i=0;i<width;i++)sum+=Math.exp(-i/decayFrames);
      for(let i=0;i<width&&index+i<output.length;i++)output[index+i]+=gain*Math.exp(-i/decayFrames)/sum;
    }
    const fadeFrames = Math.ceil(rate * (covered?.04:.11));
    for (let i = 0; i < fadeFrames; i++) output[output.length - 1 - i] *= i / fadeFrames;
  }
  return channels;
}

export function createReverbImpulse(context, kind = 'covered') {
  const data = reverbImpulseData(context.sampleRate, kind), buffer = context.createBuffer(2, data[0].length, context.sampleRate);
  data.forEach((channel, i) => buffer.getChannelData(i).set(channel));
  return buffer;
}
