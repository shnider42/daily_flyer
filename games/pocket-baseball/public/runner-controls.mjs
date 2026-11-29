// Presentation only: the game supplies its current force and occupied-base rules.
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const runnerBaseName = base => ['HOME', '1ST', '2ND', '3RD', 'HOME'][base] || 'BASE';
const positionOf = runner => clamp(runner.pathPosition ?? runner.base ?? 0, 0, 4);

export function runnerPositionLabel(runner) {
  const position = positionOf(runner), nearest = Math.round(position);
  if (Math.abs(position - nearest) < .015) return `AT ${runnerBaseName(nearest)}`;
  const lower = Math.floor(position), returning = runner.targetBase < position;
  return returning ? `${runnerBaseName(lower + 1)} → ${runnerBaseName(lower)}` : `${runnerBaseName(lower)} → ${runnerBaseName(lower + 1)}`;
}

// The inner diamond leaves the runner marker visible beside each base button.
const DIAMOND = [[112, 68], [154, 58], [112, 48], [70, 58], [112, 68]];
export function runnerDiamondPoint(position) {
  const path = clamp(position, 0, 4), lower = Math.min(3, Math.floor(path)), fraction = path - lower;
  return DIAMOND[lower].map((value, axis) => value + (DIAMOND[lower + 1][axis] - value) * fraction);
}
function routeLeg(start, finish) {
  const result = [start], direction = Math.sign(finish - start);
  if (!direction) return result;
  for (let base = direction > 0 ? Math.floor(start) + 1 : Math.ceil(start) - 1;
    direction > 0 ? base < finish : base > finish; base += direction) result.push(base);
  result.push(finish);
  return result;
}

export function runnerControlState(runner, { forcedBase = 0, blockedBases = [] } = {}) {
  const position = positionOf(runner), origin = Math.max(1, runner.fromBase || 1);
  const target = clamp(runner.targetBase || origin, origin, 4);
  const destination = runner.tagRequired && runner.tagQueued ? runner.tagDestination || origin + 1 : target;
  const firstBlocked = [1, 2, 3, 4].find(base => blockedBases.includes(base) && base > position);
  const occupancyReason = firstBlocked ? `${runnerBaseName(firstBlocked)} is occupied. Send the lead runner first.` : '';
  const destinations = [1, 2, 3, 4].map(base => {
    let reason = '';
    if (base < origin) reason = `This runner started at ${runnerBaseName(origin)} and cannot return behind it.`;
    else if (!runner.tagRequired && forcedBase && base < forcedBase) reason = `Forced to ${runnerBaseName(forcedBase)}. This runner must advance.`;
    else if (blockedBases.includes(base)) reason = occupancyReason;
    const queued = !!runner.tagRequired && base > origin;
    return { base, enabled: !reason, reason, selected: base === destination,
      label: reason ? blockedBases.includes(base) ? 'OCCUPIED' : forcedBase && base < forcedBase && base >= origin ? 'FORCED' : 'BEHIND' :
        base === destination ? 'DESTINATION' : runner.tagRequired && base === origin ? 'RETOUCH' : queued ? 'TAG + GO' : base < position ? 'RETURN' : 'SEND',
      description: reason || (queued ? `Retouch ${runnerBaseName(origin)}, then run to ${runnerBaseName(base)}.` : `Send this runner to ${runnerBaseName(base)}.`) };
  });
  const nextBag = target < position ? Math.floor(position + 1e-8) : Math.ceil(position - 1e-8);
  const holdBase = runner.tagRequired ? origin : clamp(Math.max(origin, forcedBase, nextBag), 1, 4);
  const returnBase = runner.tagRequired ? origin : Math.max(origin, runner.base || 1);
  const canReturn = (runner.base || 0) >= 1 && (!forcedBase || returnBase >= forcedBase) &&
    (Math.abs(position - returnBase) > .001 || destination !== returnBase || !!runner.tagRequired || !!runner.tagQueued);
  let hint = occupancyReason;
  if (runner.tagRequired) hint = runner.tagQueued ? `Retouch ${runnerBaseName(origin)}, then run to ${runnerBaseName(destination)}.` :
    occupancyReason || `Retouch ${runnerBaseName(origin)} first. Tap a base to queue a run.`;
  else if (!hint && forcedBase) hint = `Must touch ${runnerBaseName(forcedBase)}. Choose the final stop.`;
  else if (!hint) hint = `Tap a base to send. HOLD stops at ${runnerBaseName(holdBase)}.`;
  const route = runner.tagRequired && runner.tagQueued ?
    [...routeLeg(position, origin), ...routeLeg(origin, destination).slice(1)] : routeLeg(position, target);
  return { position, destination, positionLabel: runnerPositionLabel(runner), destinations,
    targetLabel: runner.tagRequired && runner.tagQueued ? `TAG ${runnerBaseName(origin)} → ${runnerBaseName(destination)}` : `DESTINATION: ${runnerBaseName(destination)}`,
    holdBase, canHold: !blockedBases.includes(holdBase), returnBase, canReturn,
    returnReason: forcedBase && returnBase < forcedBase ? `Forced to ${runnerBaseName(forcedBase)}. This runner cannot return.` :
      canReturn ? `Return to ${runnerBaseName(returnBase)}${runner.tagQueued ? ' and cancel the queued tag-up' : ''}.` : 'This runner is already at the last touched base.',
    hint, marker: runnerDiamondPoint(position), route: route.map(runnerDiamondPoint).map(point => point.join(',')).join(' ') };
}
