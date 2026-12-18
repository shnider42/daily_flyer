/** Shared slide timing and review evidence; all distances are metres. */
const BASE_DISTANCE = Math.hypot(19.4, 19.4);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export function runnerSlideStatus(runner) {
  const base = runner?.targetBase, position = runner?.pathPosition;
  const metres = Number.isFinite(base) && Number.isFinite(position) ? Math.abs(base - position) * BASE_DISTANCE : 0;
  const unavailable = detail => ({ enabled: false, window: 'unavailable', label: 'SLIDE', detail, base, metres });
  if (!runner || runner.out || runner.scored || !Number.isInteger(base) || base < 1 || base > 4) return unavailable('Choose a runner approaching a base.');
  if (runner.tagRequired && base !== runner.fromBase) return unavailable('Retouch your original base first.');
  if (runner.reviewStop) return unavailable('Wait for the close call to finish.');
  if (runner.sliding) return { enabled: false, window: 'sliding', label: 'SLIDING', detail: runner.slideQuality === 'early' ? 'Early slide · speed lost on the dirt.' : 'Stay low through the tag.', base, metres };
  if (metres < .04 || runner.safe && metres < .35) return unavailable('Already touching the base.');
  if (base === 1 && runner.fromBase === 0 && position < 1) return unavailable('Run through first. A slide will not beat a force play.');
  if (runner.slideBase === base && runner.slideUsed) return unavailable('One slide per approach.');
  if (metres > 5.4) return unavailable('Slide on the final approach to the base.');
  if ((runner.runVelocity || 0) * Math.sign(base - position) < 1.8) return unavailable('Build running momentum toward the base first.');
  const window = metres > 3.15 ? 'early' : metres < .75 ? 'late' : 'ready';
  const ready = runner.tagRequired ? 'Slide back to beat the appeal. You must get up before advancing.' : 'Get low and reach the bag before the tag.';
  return { enabled: true, window, label: window === 'ready' ? 'SLIDE NOW' : window === 'early' ? 'SLIDE · EARLY' : 'SLIDE · LATE',
    detail: window === 'ready' ? ready : window === 'early' ? 'Sliding this far out costs speed. Wait for SLIDE NOW.' : 'A late slide cannot undo a tag.', base, metres };
}

export function beginRunnerSlide(runner, time, automatic = false) {
  const status = runnerSlideStatus(runner);
  if (!status.enabled) return false;
  const direction = Math.sign(status.base - runner.pathPosition);
  Object.assign(runner, { sliding: true, slideUsed: true, slideBase: status.base, slideDirection: direction,
    slideStartedAt: time, slideUntil: null, slideQuality: status.window, slideAutomatic: automatic,
    slideReach: status.window === 'ready' ? .43 : status.window === 'early' ? .27 : .20,
    slideTouchAt: null, slideStartVelocity: Math.abs(runner.runVelocity || 0) });
  return true;
}

/** Body movement is continuous; only the leading foot reaches the bag sooner. */
export function advanceSlidingRunner(runner, destination, dt, baseDistance = BASE_DISTANCE) {
  const gap = destination - runner.pathPosition, direction = Math.sign(gap);
  runner.stepFraction = 1;
  if (!direction) { runner.runVelocity = 0; return runner.pathPosition; }
  const old = Math.abs(runner.runVelocity || 0);
  const friction = runner.slideQuality === 'early' ? 5.2 : 2.5;
  const speed = Math.max(1.5, old - friction * dt);
  const travel = (old + speed) * .5 * dt / baseDistance;
  const amount = Math.min(Math.abs(gap), travel);
  if (travel > amount) runner.stepFraction = amount / travel;
  runner.runVelocity = amount >= Math.abs(gap) - 1e-12 ? 0 : direction * speed;
  return runner.pathPosition + direction * amount;
}

export function runnerTagRadius(runner, fielding = .78, time = Infinity) {
  const recovery = Number.isFinite(runner?.slideUntil) ? clamp((runner.slideUntil - time) / .24, 0, 1) : 0;
  const lowered = Number.isFinite(runner?.slideStartedAt)
    ? clamp((time - runner.slideStartedAt) / .13, 0, 1) * (runner.sliding ? 1 : recovery) : 0;
  return .60 + clamp(fielding, 0, 1) * .12 - lowered * .22;
}

/** The glove must travel from the catch to the runner, even on a perfect throw.
 * Incoming offsets are measured from the receiver at actual possession. */
export function tagSweepDelay(receiver, runner, catchPoint) {
  if (!catchPoint) return 0;
  const low = runner.sliding || runner.slideUntil > catchPoint.at;
  const height = Math.max(0, catchPoint.y - (low ? .28 : .83));
  const dx = runner.x - receiver.x, dz = runner.z - receiver.z;
  const across = Math.max(0, -(dx * catchPoint.dx + dz * catchPoint.dz) / Math.max(.1, Math.hypot(dx, dz)));
  const skill = clamp(receiver.fielding ?? .78, 0, 1);
  return .019 + .055 * (1 - skill) + .051 * height + .04 * across;
}

/** A review always reads the saved contact order. It never draws random numbers. */
export function reviewTagEvidence(evidence) {
  if (!Number.isFinite(evidence?.tagAt) || !Number.isFinite(evidence?.touchAt)) return null;
  const margin = evidence.tagAt - evidence.touchAt;
  return { call: margin < -1e-9 ? 'out' : 'safe', margin,
    detail: margin < -1e-9 ? evidence.touchRecorded === false ? 'Tag made while the runner was short of the base.' : 'Tag before the base touch.' : 'Base touched before the tag.' };
}

/** The umpire's small, repeatable sight-line error applies only to reviewable bang-bang tags. */
export function fieldTagCall(evidence, sightLine = 0) {
  const exact = reviewTagEvidence(evidence);
  if (!exact || !evidence.reviewable || Math.abs(exact.margin) > .028) return exact?.call ?? 'out';
  const offset = (Math.abs(Math.trunc(sightLine)) % 5 - 2) * .014;
  return exact.margin + offset < -1e-9 ? 'out' : 'safe';
}
