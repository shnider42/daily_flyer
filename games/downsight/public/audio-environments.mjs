/** Bounded acoustic approximation of Blackpine's existing open timber shelter.
 * Roof: x -12.51..12.51, z -1.15..6.25, y about 3.9 m (range.mjs).
 * These kernels are authored responses, not measured impulse responses. The
 * early taps represent the concrete slab / roof; the open response is sparse
 * landscape scattering. There is deliberately no invented enclosed room. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const finite = (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback;
const smooth = n => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t); };

export const RANGE_ACOUSTICS = Object.freeze({
  roof: Object.freeze({minX: -12.51, maxX: 12.51, minZ: -1.15, maxZ: 6.25, height: 3.9}),
  coveredDuration: .64,
  openDuration: .94,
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
    ? [[.0096, .25, .22], [.0131, .34, .37], [.028, .13, .075], [.041, .065, .12], [.063, .048, .033]]
    : [[.012, .075, .065], [.119, .075, .025], [.173, .027, .068], [.267, .026, .016]];
  for (let channel = 0; channel < 2; channel++) {
    const output = channels[channel];
    let seed = (covered ? 0x53484544 : 0x50494e45) ^ (channel * 0x9e3779b9), previous = 0;
    const onset = covered ? .021 : .105, decay = covered ? .105 : .17;
    const scale = (covered ? .095 : .041) / Math.sqrt(rate * .035);
    for (let i = Math.ceil(onset * rate); i < output.length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const noise = (seed >>> 0) / 2147483648 - 1;
      previous += .32 * (noise - previous);
      const t = i / rate - onset, fade = Math.min(1, t / .025);
      output[i] = previous * scale * Math.exp(-t / decay) * fade;
    }
    for (const [at, left, right] of taps) {
      const index = Math.floor(at * rate), gain = channel ? right : left;
      // Short, low-pass pulses avoid a brittle, sample-perfect copy of the shot.
      for (let i = 0; i < 5; i++) if (index + i < output.length) output[index + i] += gain * [ .46, .28, .15, .075, .035 ][i];
    }
    const fadeFrames = Math.ceil(rate * .025);
    for (let i = 0; i < fadeFrames; i++) output[output.length - 1 - i] *= i / fadeFrames;
  }
  return channels;
}

export function createReverbImpulse(context, kind = 'covered') {
  const data = reverbImpulseData(context.sampleRate, kind), buffer = context.createBuffer(2, data[0].length, context.sampleRate);
  data.forEach((channel, i) => buffer.getChannelData(i).set(channel));
  return buffer;
}
