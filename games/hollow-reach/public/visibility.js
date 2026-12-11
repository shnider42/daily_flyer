/* Shared sight geometry. No renderer or browser state: brightness never changes sight. */
const TAU = Math.PI * 2;
const EPSILON = 1e-7;
export const SIGHT = Object.freeze({ near: 205, range: 660, halfAngle: 1.18 });

export function isSightBlockingProp(prop) {
  return !!prop && !prop.removed && !prop.held && prop.solid !== false &&
    (prop.blocksSight === true || prop.blocksSight !== false && ['machinery', 'console'].includes(prop.kind));
}

export function getSightOccluders(game, origin = game.player, range = SIGHT.range) {
  const objects = [];
  const add = rect => {
    if (rect.w > 0 && rect.h > 0 && (!origin ||
      origin.x >= rect.x - range && origin.x <= rect.x + rect.w + range &&
      origin.y >= rect.y - range && origin.y <= rect.y + rect.h + range)) objects.push(rect);
  };
  for (const wall of game.walls || []) add(wall);
  for (const door of game.doors || []) if (!door.open) add(door);
  for (const prop of game.props || []) if (isSightBlockingProp(prop)) {
    add({x: prop.x - prop.w / 2, y: prop.y - prop.h / 2, w: prop.w, h: prop.h, source: prop});
  }
  return objects;
}

export function rayRectDistance(x, y, dx, dy, rect, maximum) {
  // This runs tens of thousands of times during sight/AI updates. Scalar slabs
  // avoid allocating nested arrays, iterators and swapped pairs for every ray.
  let near = 0, far = maximum;
  if (Math.abs(dx) < EPSILON) {
    if (x < rect.x || x > rect.x + rect.w) return null;
  } else {
    let a = (rect.x - x) / dx, b = (rect.x + rect.w - x) / dx;
    if (a > b) { const swap = a; a = b; b = swap; }
    near = Math.max(near, a); far = Math.min(far, b);
    if (near > far) return null;
  }
  if (Math.abs(dy) < EPSILON) {
    if (y < rect.y || y > rect.y + rect.h) return null;
  } else {
    let a = (rect.y - y) / dy, b = (rect.y + rect.h - y) / dy;
    if (a > b) { const swap = a; a = b; b = swap; }
    near = Math.max(near, a); far = Math.min(far, b);
    if (near > far) return null;
  }
  return far >= 0 && near <= maximum ? near : null;
}

export function sightRayDistance(occluders, x, y, angle, maximum) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let nearest = maximum;
  for (const rect of occluders) {
    const distance = rayRectDistance(x, y, dx, dy, rect, nearest);
    if (distance !== null && distance < nearest) nearest = distance;
  }
  return nearest;
}

export function hasSightLine(occluders, x1, y1, x2, y2) {
  const distance = Math.hypot(x2 - x1, y2 - y1);
  if (distance < EPSILON) return true;
  const dx = (x2 - x1) / distance, dy = (y2 - y1) / distance;
  for (const rect of occluders) {
    const hit = rayRectDistance(x1, y1, dx, dy, rect, distance);
    if (hit !== null && hit < distance - EPSILON) return false;
  }
  return true;
}

export function withinSightField(player, x, y, sight = SIGHT) {
  const dx = x - player.x, dy = y - player.y, distance = Math.hypot(dx, dy);
  if (distance <= sight.near) return true;
  if (distance > sight.range) return false;
  const delta = Math.atan2(Math.sin(Math.atan2(dy, dx) - (player.a || 0)), Math.cos(Math.atan2(dy, dx) - (player.a || 0)));
  return Math.abs(delta) <= sight.halfAngle;
}

export function canSeePoint(game, x, y, {occluders, sight = SIGHT} = {}) {
  const player = game.player;
  if (!player || !Number.isFinite(x) || !Number.isFinite(y) || !withinSightField(player, x, y, sight)) return false;
  return hasSightLine(occluders || getSightOccluders(game, player, sight.range), player.x, player.y, x, y);
}

/** Endpoint rays preserve narrow doorways and exact corner silhouettes between base rays. */
export function buildVisibilityPolygon(origin, occluders, range = SIGHT.range, baseRays = 96) {
  const angles = [];
  for (let i = 0; i < baseRays; i++) angles.push(-Math.PI + TAU * i / baseRays);
  for (const rect of occluders) for (const [x, y] of [
    [rect.x, rect.y], [rect.x + rect.w, rect.y], [rect.x + rect.w, rect.y + rect.h], [rect.x, rect.y + rect.h]
  ]) {
    const a = Math.atan2(y - origin.y, x - origin.x);
    for (const offset of [-.00001, 0, .00001]) {
      const raw = a + offset; angles.push(Math.atan2(Math.sin(raw), Math.cos(raw)));
    }
  }
  angles.sort((a, b) => a - b);
  const points = [];
  let previous = -Infinity;
  for (const angle of angles) {
    if (angle - previous < 1e-9) continue;
    previous = angle;
    // Never overdraw the far side of an opaque surface, even at high zoom.
    const distance = Math.max(0, sightRayDistance(occluders, origin.x, origin.y, angle, range) - .025);
    points.push({x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance});
  }
  return points;
}
