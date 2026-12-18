/** Shared deterministic running pace. Ratings remain comparable across every club. */
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const acceleration = runner => 12.5 + clamp((runner.speed || 0) - 5, 0, 4) * .65;
const BRAKING = 20;

export function runnerSprintSpeed(runner) { return Math.max(0, runner.speed || 0) * 1.14; }

/** Accelerate out of the box, gather around a bag, and plant before reversing. */
export function advanceRunner(runner, destination, dt, baseDistance, walking = false) {
  const gap = destination - runner.pathPosition, direction = Math.sign(gap);
  runner.stepFraction = 1;
  const top = walking ? Math.min(6.2, runnerSprintSpeed(runner)) : runnerSprintSpeed(runner);
  if (!direction || !top) { runner.runVelocity = 0; return runner.pathPosition; }
  let velocity = Number.isFinite(runner.runVelocity) ? runner.runVelocity : 0;
  if (Math.sign(velocity) && Math.sign(velocity) !== direction) {
    // A return command has a physical plant, but never moves a runner farther
    // toward the unwanted base while the input is taking effect.
    runner.runVelocity = Math.sign(velocity) * Math.max(0, Math.abs(velocity) - BRAKING * dt);
    return runner.pathPosition;
  }
  const fraction = runner.pathPosition - Math.floor(runner.pathPosition);
  const rounding = direction > 0 && destination > Math.ceil(runner.pathPosition + 1e-8) &&
    (fraction > .91 || fraction < .035 && runner.pathPosition >= 1);
  const targetSpeed = top * (rounding ? .86 : 1);
  const oldSpeed = Math.abs(velocity), rate = oldSpeed > targetSpeed ? BRAKING : acceleration(runner);
  const speed = oldSpeed < targetSpeed ? Math.min(targetSpeed, oldSpeed + rate * dt) : Math.max(targetSpeed, oldSpeed - rate * dt);
  const travel = (oldSpeed + speed) * .5 * dt / baseDistance;
  const amount = Math.min(Math.abs(gap), travel);
  // On the last step the body may reach the destination between ticks.
  if (travel > amount) runner.stepFraction = amount / travel;
  const next = runner.pathPosition + direction * amount;
  runner.runVelocity = amount >= Math.abs(gap) - 1e-12 ? 0 : direction * speed;
  return next;
}

/** Use the same start/turn cost for CPU decisions as for the runner on the field. */
export function runnerTravelTime(runner, destination, baseDistance) {
  const gap = destination - runner.pathPosition, metres = Math.abs(gap) * baseDistance;
  if (metres < 1e-8) return 0;
  const top = runnerSprintSpeed(runner);
  if (top <= .01) return 99;
  const direction = Math.sign(gap), velocity = runner.runVelocity || 0;
  const reversing = velocity * direction < 0;
  const start = reversing ? 0 : clamp(Math.abs(velocity), 0, top), a = acceleration(runner);
  const timeToTop = (top - start) / a, accelerateDistance = (start + top) * .5 * timeToTop;
  const travel = metres <= accelerateDistance ? (Math.sqrt(start * start + 2 * a * metres) - start) / a
    : timeToTop + (metres - accelerateDistance) / top;
  const turns = direction > 0 ? Math.max(0, Math.ceil(destination - 1e-8) - Math.floor(runner.pathPosition + 1e-8) - 1) : 0;
  return travel + (reversing ? Math.abs(velocity) / BRAKING : 0) + turns * .08;
}
