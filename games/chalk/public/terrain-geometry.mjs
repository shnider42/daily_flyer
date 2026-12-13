// One shape definition drives the map, infantry, and vehicle collision. AABB
// fields remain useful for culling; polygon points are the actual river bank.
const EPS = 1e-8;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const validPoints = solid => Array.isArray(solid?.points) && solid.points.length >= 3;

export function terrainBounds(solid) {
  if (Number.isFinite(solid?.x) && Number.isFinite(solid?.y) && Number.isFinite(solid?.w) && Number.isFinite(solid?.h)) return solid;
  if (Number.isFinite(solid?.x) && Number.isFinite(solid?.y) && Number.isFinite(solid?.w ?? solid?.width) && Number.isFinite(solid?.h ?? solid?.height)) {
    return { x: solid.x, y: solid.y, w: solid.w ?? solid.width, h: solid.h ?? solid.height };
  }
  if (!validPoints(solid)) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = solid.points.map(p => p.x), ys = solid.points.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function traceTerrainShape(ctx, solid) {
  ctx.beginPath();
  if (validPoints(solid)) {
    ctx.moveTo(solid.points[0].x, solid.points[0].y);
    for (let i = 1; i < solid.points.length; i++) ctx.lineTo(solid.points[i].x, solid.points[i].y);
  } else {
    const b = terrainBounds(solid); ctx.rect(b.x, b.y, b.w, b.h);
  }
  ctx.closePath();
}

function edgeDistanceSquared(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
  const t = length > EPS ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0, 1) : 0;
  return (p.x - a.x - dx * t) ** 2 + (p.y - a.y - dy * t) ** 2;
}

function pointInPolygon(p, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j], b = points[i];
    if (edgeDistanceSquared(p, a, b) <= EPS * EPS) return true;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function circleIntersectsSolid(solid, x, y, radius = 0) {
  const b = terrainBounds(solid), r = Math.max(0, radius);
  if (x + r < b.x || x - r > b.x + b.w || y + r < b.y || y - r > b.y + b.h) return false;
  if (!validPoints(solid)) {
    const dx = x - clamp(x, b.x, b.x + b.w), dy = y - clamp(y, b.y, b.y + b.h);
    return dx * dx + dy * dy <= r * r + EPS;
  }
  const p = { x, y }, points = solid.points;
  if (pointInPolygon(p, points)) return true;
  for (let i = 0; i < points.length; i++) if (edgeDistanceSquared(p, points[i], points[(i + 1) % points.length]) <= r * r + EPS) return true;
  return false;
}

export function solidContainsPoint(solid, point, padding = 0) {
  // Existing walls keep their conservative square clearance. New polygon
  // banks use their true outline so empty AABB corners remain traversable.
  if (!validPoints(solid)) {
    const b = terrainBounds(solid), r = Math.max(0, padding);
    return point.x >= b.x - r && point.x <= b.x + b.w + r && point.y >= b.y - r && point.y <= b.y + b.h + r;
  }
  return circleIntersectsSolid(solid, point.x, point.y, padding);
}

function rectEntry(a, b, rect) {
  let near = 0, far = 1;
  for (const [origin, delta, min, max] of [[a.x, b.x - a.x, rect.x, rect.x + rect.w], [a.y, b.y - a.y, rect.y, rect.y + rect.h]]) {
    if (Math.abs(delta) < EPS) { if (origin < min || origin > max) return Infinity; continue; }
    const t0 = (min - origin) / delta, t1 = (max - origin) / delta;
    near = Math.max(near, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1));
    if (near > far + EPS) return Infinity;
  }
  return near;
}

function circleEntry(a, b, center, radius) {
  const dx = b.x - a.x, dy = b.y - a.y, ox = a.x - center.x, oy = a.y - center.y;
  const aa = dx * dx + dy * dy, cc = ox * ox + oy * oy - radius * radius;
  if (cc <= EPS) return 0;
  if (aa < EPS) return Infinity;
  const bb = ox * dx + oy * dy, disc = bb * bb - aa * cc;
  if (disc < -EPS) return Infinity;
  const t = (-bb - Math.sqrt(Math.max(0, disc))) / aa;
  return t >= -EPS && t <= 1 + EPS ? clamp(t, 0, 1) : Infinity;
}

function capsuleEntry(a, b, c, d, radius) {
  if (edgeDistanceSquared(a, c, d) <= radius * radius + EPS) return 0;
  let first = Math.min(circleEntry(a, b, c, radius), circleEntry(a, b, d, radius));
  const ex = d.x - c.x, ey = d.y - c.y, len = Math.hypot(ex, ey);
  if (len < EPS) return first;
  const dx = b.x - a.x, dy = b.y - a.y;
  const origin = ((a.x - c.x) * ey - (a.y - c.y) * ex) / len, rate = (dx * ey - dy * ex) / len;
  if (Math.abs(rate) < EPS) return first;
  for (const side of [-radius, radius]) {
    const t = (side - origin) / rate;
    if (t < -EPS || t > 1 + EPS || t >= first) continue;
    const projection = ((a.x + dx * t - c.x) * ex + (a.y + dy * t - c.y) * ey) / (len * len);
    if (projection >= -EPS && projection <= 1 + EPS) first = clamp(t, 0, 1);
  }
  return first;
}

/** First movement hit as a segment fraction. Rectangle padding retains the
 * existing conservative clearance; polygon banks use a swept circle. */
export function segmentSolidEntry(from, to, solid, padding = 0) {
  const b = terrainBounds(solid), r = Math.max(0, padding);
  if (Math.max(from.x, to.x) + r < b.x || Math.min(from.x, to.x) - r > b.x + b.w || Math.max(from.y, to.y) + r < b.y || Math.min(from.y, to.y) - r > b.y + b.h) return Infinity;
  if (!validPoints(solid)) return rectEntry(from, to, r ? { x: b.x - r, y: b.y - r, w: b.w + r * 2, h: b.h + r * 2 } : b);
  if (circleIntersectsSolid(solid, from.x, from.y, r)) return 0;
  const points = solid.points;
  let first = Infinity;
  for (let i = 0; i < points.length; i++) first = Math.min(first, capsuleEntry(from, to, points[i], points[(i + 1) % points.length], r));
  return first;
}

/** Works for convex river pieces and for simple concave terrain outlines. */
export function polygonsOverlap(a, b) {
  if (!a?.length || !b?.length) return false;
  if (pointInPolygon(a[0], b) || pointInPolygon(b[0], a)) return true;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    if (Number.isFinite(capsuleEntry(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length], 0))) return true;
  }
  return false;
}
