// Ordered gates shared by the player's lap counter and opponent standings.
// Gate checks use movement through the route; standing at the start or driving
// backward through a gate cannot advance progress.
const geometryCache = new WeakMap();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const finite = x => Number.isFinite(x);

function geometry(path, loop) {
  let pair = geometryCache.get(path);
  if (!pair) { pair = {}; geometryCache.set(path, pair); }
  const key = loop ? 'closed' : 'open';
  if (pair[key]) return pair[key];
  const cumulative = [0], lengths = [];
  const count = path.length - (loop ? 0 : 1);
  for (let i = 0; i < count; i++) {
    const a = path[i], b = path[(i + 1) % path.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(length); cumulative.push(cumulative.at(-1) + length);
  }
  return (pair[key] = { cumulative, lengths, total: cumulative.at(-1) || 0 });
}

export function makeProgress(path, loop = true) {
  const start = path?.[0] || { x: 0, y: 0 };
  return {
    target: path?.length > 1 ? 1 : 0,
    passed: 0,
    laps: 0,
    finished: !path || path.length < 2,
    lastGate: 0,
    loop: Boolean(loop),
    _lastX: start.x,
    _lastY: start.y,
  };
}

export function updateProgress(progress, car, path, options = {}) {
  const loop = options.loop ?? progress.loop ?? true;
  const radius = Math.max(1, Number(options.radius) || 65);
  const wantedLaps = Math.max(1, Math.floor(Number(options.laps) || 3));
  let advanced = 0, lapCompleted = false;
  if (!path || path.length < 2 || progress.finished || !finite(car?.x) || !finite(car?.y)) {
    return { advanced, lapCompleted, finished: Boolean(progress.finished) };
  }
  const previousX = finite(progress._lastX) ? progress._lastX : path[0].x;
  const previousY = finite(progress._lastY) ? progress._lastY : path[0].y;
  const motionX = car.x - previousX, motionY = car.y - previousY;
  progress._lastX = car.x; progress._lastY = car.y;
  if (Math.hypot(motionX, motionY) < .001) return { advanced, lapCompleted, finished: false };

  // A single frame can cross several densely spaced gates. Each is still
  // checked in order against this frame's actual movement segment.
  for (let attempts = 0; attempts < path.length && !progress.finished; attempts++) {
    const targetIndex = progress.target;
    const a = path[progress.lastGate], b = path[targetIndex];
    if (!a || !b) break;
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < .001) {
      // Repeated points are harmless, but never constitute a new lap by
      // themselves: valid authored routes have at least one nonzero segment.
      break;
    }
    const ux = dx / length, uy = dy / length;
    const motionAlong = motionX * ux + motionY * uy;
    if (motionAlong <= .0001) break;
    const previousAlong = (previousX - a.x) * ux + (previousY - a.y) * uy;
    const currentAlong = (car.x - a.x) * ux + (car.y - a.y) * uy;
    const currentAcross = Math.abs(-(car.x - a.x) * uy + (car.y - a.y) * ux);
    const distanceToGate = Math.hypot(car.x - b.x, car.y - b.y);

    // Requiring the second half of a segment prevents a broad gate radius
    // from consuming several 30px waypoints at the initial spawn.
    const reached = distanceToGate <= radius && currentAlong >= length * .5 && currentAcross <= radius;
    let crossed = false;
    if (previousAlong <= length && currentAlong >= length) {
      const t = clamp((length - previousAlong) / motionAlong, 0, 1);
      const crossX = previousX + motionX * t - b.x;
      const crossY = previousY + motionY * t - b.y;
      crossed = Math.abs(-crossX * uy + crossY * ux) <= radius;
    }
    if (!reached && !crossed) break;

    progress.lastGate = targetIndex;
    progress.passed++;
    advanced++;
    if (loop && targetIndex === 0) {
      progress.laps++;
      lapCompleted = true;
      progress.target = 1;
      if (progress.laps >= wantedLaps) progress.finished = true;
    } else if (!loop && targetIndex === path.length - 1) {
      progress.finished = true;
      // Keep the index valid for route marker renderers on the finish frame.
      progress.target = path.length - 1;
    } else {
      progress.target = (targetIndex + 1) % path.length;
    }
  }
  return { advanced, lapCompleted, finished: Boolean(progress.finished) };
}

export function rankingProgress(progress, car, path) {
  if (!path || path.length < 2) return 0;
  const loop = progress.loop !== false;
  const g = geometry(path, loop);
  const lapDistance = loop ? progress.laps * g.total : 0;
  if (progress.finished) return loop ? lapDistance : g.total;
  const a = path[progress.lastGate], b = path[progress.target];
  if (!a || !b) return lapDistance;
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy);
  const along = length > 0 ? clamp(((car.x - a.x) * dx + (car.y - a.y) * dy) / length, 0, length) : 0;
  return lapDistance + (g.cumulative[progress.lastGate] || 0) + along;
}

export function nearestPathIndex(path, x, y) {
  if (!path?.length) return -1;
  let winner = 0, best = Infinity;
  for (let i = 0; i < path.length; i++) {
    const d = (path[i].x - x) ** 2 + (path[i].y - y) ** 2;
    if (d < best) { best = d; winner = i; }
  }
  return winner;
}

// Place starting-grid cars behind the start along the road, including when the
// starting area curves. Apply lane offsets perpendicular to returned heading.
export function pointBehind(path, distance = 0) {
  if (!path?.length) return { x: 0, y: 0, heading: 0, index: 0 };
  if (path.length === 1) return { ...path[0], heading: 0, index: 0 };
  const total = geometry(path, true).total;
  let remaining = Math.max(0, Number(distance) || 0);
  if (total > 0) remaining %= total;
  if (remaining < .001) return { ...path[0], heading: Math.atan2(path[1].y - path[0].y, path[1].x - path[0].x), index: 0 };
  let currentIndex = 0;
  for (let n = 0; n < path.length; n++) {
    const previousIndex = (currentIndex - 1 + path.length) % path.length;
    const a = path[previousIndex], b = path[currentIndex];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= length && length > 0) {
      const fraction = 1 - remaining / length;
      return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction,
        heading: Math.atan2(b.y - a.y, b.x - a.x), index: previousIndex };
    }
    remaining -= length;
    currentIndex = previousIndex;
  }
  return { ...path[0], heading: 0, index: 0 };
}
