/** Contact tuning in metres/seconds. Callers supply their seeded noise samples. */
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;

/**
 * The timing window still decides whether the bat touches the ball. Energy
 * transfer also requires the barrel to meet it: lifting far below the ball
 * produces a softer fly, rather than preserving a full-power launch.
 * Noise changes the contact slightly; it never chooses a hit or home-run result.
 */
export function battedBallContact({ quality = 1, timingQuality = 1, spatial = 0,
  verticalDifference = 0, power = false, batterPower = 1, pitchMph = 90,
  launchNoise = 0, speedNoise = 0 } = {}) {
  quality = clamp(finite(quality, 1), 0, 1);
  timingQuality = clamp(finite(timingQuality, 1), 0, 1);
  spatial = clamp(finite(spatial, 0), 0, 1.16);
  verticalDifference = clamp(finite(verticalDifference, 0), -1.2, 1.2);
  const alignment = Math.max(0, 1 - spatial / 1.16);
  const squared = timingQuality * alignment;
  const undercut = Math.max(0, Math.abs(verticalDifference) - .12);
  const powerTransfer = power ? 4.6 * squared * squared : 0;
  const pitchTransfer = clamp((finite(pitchMph, 90) - 90) * .035, -.8, .5) * squared;
  const speed = clamp((17 + quality * 19 + squared * 10 + powerTransfer + pitchTransfer
    - undercut * 8 + clamp(finite(speedNoise, 0), -1.5, 1.5) * 1.6)
    * clamp(finite(batterPower, 1), .55, 1.35), 9, 63);
  const launchAngle = clamp(.15 + verticalDifference * 1.40
    + (power ? .13 * (.55 + squared * .45) : 0)
    + clamp(finite(launchNoise, 0), -1.5, 1.5) * (.18 + (1 - squared) * .12), -.30, 1.20);
  const contactType = launchAngle < .10 ? 'Ground ball'
    : launchAngle > .75 ? 'Under it'
    : squared < .45 ? 'Glancing contact'
    : undercut > .08 ? 'Under it'
    : squared > .82 ? 'Squared up'
    : launchAngle < .36 ? 'Line drive' : 'Fly ball';
  return { speed, launchAngle, squared, contactType };
}
