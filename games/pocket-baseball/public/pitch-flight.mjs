/** Pitch presentation and a hitter's read share the visible flight, not its destination. */
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;

/**
 * A knuckler is low-spin air movement, not a repeatable breaking-ball wave.
 * Generate the seam-wake forces once at release. Piecewise-linear force and
 * its two integrals keep position, velocity and acceleration continuous. The
 * irregular changes survive snapshots/replays; sampling never consumes RNG.
 * Magnitudes are game tuning, not a fluid-dynamics model of a measured pitch.
 */
export function createKnuckleWake(random, { quality = 1, hanging = false, hand = 'R' } = {}) {
  const amplitude = hanging ? .028 : .20 + clamp(quality, 0, 1) * .08;
  const spinRps = hanging ? 3.5 + random() * 3 : .12 + random() * .46;
  const times = [0, .16 + random() * .07, .36 + random() * .07,
    .55 + random() * .07, .74 + random() * .07, 1];
  const mirror = hand === 'L' ? -1 : 1;
  const knots = times.map(t => ({ t, ax: (random() * 2 - 1) * mirror, ay: random() * 2 - 1,
    x: 0, y: 0, vx: 0, vy: 0 }));
  for (let i = 1; i < knots.length; i++) {
    const a = knots[i - 1], b = knots[i], h = b.t - a.t;
    for (const axis of ['x', 'y']) {
      const velocity = `v${axis}`, acceleration = `a${axis}`;
      // Later seam orientations can oppose an earlier drift. This avoids the
      // uniform zigzag of a sine wave without making every knuckler dance.
      if (i > 1) b[acceleration] -= a[velocity] * 5;
      const slope = (b[acceleration] - a[acceleration]) / h;
      b[axis] = a[axis] + a[velocity] * h + a[acceleration] * h * h / 2 + slope * h * h * h / 6;
      b[velocity] = a[velocity] + a[acceleration] * h + slope * h * h / 2;
    }
  }
  // Keep ordinary dance inside a hittable envelope while retaining naturally
  // quiet pitches. Do not force every path to attain the maximum amplitude.
  const furthest = Math.max(...knots.map(k => Math.hypot(k.x, k.y)));
  const scale = amplitude * Math.min(7, 1 / Math.max(.001, furthest));
  for (const knot of knots) for (const key of ['x', 'y', 'vx', 'vy', 'ax', 'ay']) knot[key] *= scale;
  return { model: 'seam-wake', amplitude, spinRps, knots };
}

function wakePosition(flutter, progress) {
  const knots = flutter.knots, t = clamp(progress, 0, 1);
  const i = Math.min(knots.length - 2, Math.max(0, knots.findIndex((k, index) => index > 0 && k.t >= t) - 1));
  const a = knots[i], b = knots[i + 1], h = t - a.t, span = b.t - a.t;
  return {
    x: a.x + a.vx * h + a.ax * h * h / 2 + (b.ax - a.ax) / span * h * h * h / 6,
    y: a.y + a.vy * h + a.ay * h * h / 2 + (b.ay - a.ay) / span * h * h * h / 6,
  };
}

/**
 * World +x is first-base/screen-right from the batting camera. Profiles describe
 * a righty: arm-side movement is negative, glove-side movement is positive.
 * Arm slot changes the amount, never silently reverses the pitch family.
 * The small stable identity variation is game tuning, not a measured statistic.
 */
export function pitcherMovement(profile, pitcher = {}) {
  const slots = { classic: [1, 1], highKick: [.96, 1.08], compact: [1.03, .96],
    sidearm: [1.16, .78], submarine: [1.20, .66], seated: [1.07, .88] };
  const slot = slots[pitcher.delivery] || slots.classic;
  let identity = 0;
  for (const letter of String(pitcher.playerId || pitcher.id || '')) identity = (Math.imul(identity, 31) + letter.charCodeAt(0)) >>> 0;
  const lateral = .94 + (identity % 13) * .01, vertical = .94 + ((identity >>> 4) % 13) * .01;
  const hand = (pitcher.throws || pitcher.hand) === 'L' ? -1 : 1;
  return { breakX: (profile.breakX || 0) * slot[0] * lateral * hand,
    breakY: (profile.shape === 'lob' ? .48 : profile.breakY || 0) * slot[1] * vertical,
    lobArc: profile.shape === 'lob' ? profile.breakY : 0 };
}

export function pitchMovement(pitch, progress) {
  const t = clamp(progress, 0, 1);
  const power = pitch.shape === 'late' ? 3.4 : pitch.shape === 'drop' ? 2.7 : pitch.shape === 'sharp' ? 2.9 : 2;
  // Some grips develop run and drop at different times. These smooth curves
  // preserve the same release/endpoint contract without adding random forces.
  const powerX = pitch.shape === 'lateFade' ? 2.15 : pitch.shape === 'powerDrop' ? 3.1 : pitch.shape === 'sinking' ? 1.85 : power;
  const powerY = pitch.shape === 'lateFade' ? 3.8 : pitch.shape === 'powerDrop' ? 3.65 : pitch.shape === 'sinking' ? 1.75 : power;
  const bendX = Math.pow(t, powerX), bendY = powerY === powerX ? bendX : Math.pow(t, powerY);
  const flutter = pitch.flutter, envelope = Math.sin(Math.PI * t / 2);
  const wake = flutter?.model === 'seam-wake' ? wakePosition(flutter, t) : null;
  // The old waveform remains readable for recorded pitches from older builds.
  const dx = wake ? wake.x : flutter ? envelope * flutter.amplitude * (Math.sin(t * 8 * Math.PI + flutter.phaseX) * .72 + Math.sin(t * 13 * Math.PI + flutter.phaseY) * .28) : 0;
  const dy = wake ? wake.y : flutter ? envelope * flutter.amplitude * (Math.sin(t * 7 * Math.PI + flutter.phaseY) * .55 + Math.sin(t * 11 * Math.PI + flutter.phaseX) * .25) : 0;
  return { x: bendX * pitch.breakX + dx, y: -bendY * pitch.breakY + dy + (pitch.lobArc || 0) * 4 * t * (1 - t) };
}

export function pitchPosition(pitch, absoluteTime) {
  const t = (absoluteTime - pitch.releaseAt) / pitch.duration;
  if (pitch.aimTarget) {
    const progress = clamp(t, 0, 1), movement = pitchMovement(pitch, progress);
    // Continue smoothly behind the plate; a pitch does not jump back onto its aim line.
    const late = Math.max(0, t - 1);
    const end = pitchMovement(pitch, 1), before = pitchMovement(pitch, .99);
    return {
      x: mix(pitch.start.x, pitch.aimTarget.x, t) + movement.x + late * (end.x - before.x) * 100,
      y: mix(pitch.start.y, pitch.aimTarget.y, t) + movement.y + late * (end.y - before.y) * 100,
      z: mix(pitch.start.z, 0, t),
    };
  }
  // Old snapshots and explicit contact fixtures retain their original trajectory.
  const progress = clamp(t, 0, 1), envelope = Math.sin(Math.PI * progress);
  const bend = envelope * (pitch.shape === 'late' ? .35 + .9 * progress : 1), flutter = pitch.flutter;
  const dx = flutter ? envelope * flutter.amplitude * (Math.sin(progress * 8 * Math.PI + flutter.phaseX) * .72 + Math.sin(progress * 13 * Math.PI + flutter.phaseY) * .28) : 0;
  const dy = flutter ? envelope * flutter.amplitude * (Math.sin(progress * 7 * Math.PI + flutter.phaseY) * .55 + Math.sin(progress * 11 * Math.PI + flutter.phaseX) * .25) : 0;
  return { x: mix(pitch.start.x, pitch.target.x, t) + bend * (pitch.breakX || 0) + dx,
    y: mix(pitch.start.y, pitch.target.y, t) + bend * (pitch.breakY || 0) + dy,
    z: mix(pitch.start.z, 0, t) };
}

/** Only positions already observed by the hitter enter this estimate. */
export function readVisiblePitch(samples) {
  if (samples.length < 3) return null;
  const a = samples.at(-3), b = samples.at(-2), c = samples.at(-1);
  const dt = c.time - a.time, recent = c.time - b.time, previous = b.time - a.time;
  if (Math.min(dt, recent, previous) <= 0) return null;
  const vz = (c.z - a.z) / dt;
  if (vz >= -.1) return null;
  const remaining = -c.z / vz;
  if (remaining < -.08 || remaining > 2.5) return null;
  const vx = (c.x - a.x) / dt, vy = (c.y - a.y) / dt;
  const ax = clamp(((c.x - b.x) / recent - (b.x - a.x) / previous) / (dt / 2), -6, 6);
  const ay = clamp(((c.y - b.y) / recent - (b.y - a.y) / previous) / (dt / 2), -7, 7);
  // A batter can recognize some curvature already seen, but cannot see future break.
  return { remaining, arrival: c.time + remaining, speed: -vz,
    x: c.x + vx * remaining + .35 * ax * remaining * remaining,
    y: c.y + vy * remaining + .35 * ay * remaining * remaining };
}
