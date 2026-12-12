/** Shared post-fence presentation physics. It never awards runs or consumes RNG. */
import { PARKS, getWallSegments, resolveParkId } from './parks.mjs?v=0.14.0';
import { getExteriorProps, getLegacyExteriorProps, getOutfieldStandSurfaces } from './exterior-props.mjs?v=0.14.0';
import { getParkScenery } from './park-scenery.mjs?v=0.14.0';
export { getExteriorProps, getLegacyExteriorProps, getOutfieldStandSurfaces } from './exterior-props.mjs?v=0.14.0';

const BALL_RADIUS = .037;
const GRAVITY = 9.81;
const EPSILON = .0015;
const WALL_THICKNESS = .6; // The visible wall extends outward from its rule boundary.
const PARK_IDS = Object.keys(PARKS);
export const HOME_RUN_MAX_DURATION = 12;
export const HOME_RUN_CELEBRATIONS = Object.freeze(['salute', 'point', 'teammates']);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const length = p => Math.hypot(p.x, p.y, p.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const frozen = object => Object.freeze(object);
const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

function polygonNormal(points) {
  const normal = cross(subtract(points[1], points[0]), subtract(points[2], points[0])), size = length(normal);
  return size > 1e-9 ? { x: normal.x / size, y: normal.y / size, z: normal.z / size } : null;
}

function boundsFor(prop) {
  if (prop.shape === 'polygon') return Object.fromEntries(['x', 'y', 'z'].map(axis =>
    [axis, [Math.min(...prop.points.map(p => p[axis])), Math.max(...prop.points.map(p => p[axis]))]]));
  const cos = Math.abs(Math.cos(prop.rotation || 0)), sin = Math.abs(Math.sin(prop.rotation || 0));
  const half = prop.shape === 'box' ? { x: (prop.width * cos + prop.depth * sin) / 2, y: prop.height / 2, z: (prop.depth * cos + prop.width * sin) / 2 }
    : prop.shape === 'ellipsoid' ? { x: prop.radiusX, y: prop.radiusY, z: prop.radiusZ }
    : { x: prop.radius, y: prop.shape === 'cylinder' ? prop.height / 2 : prop.radius, z: prop.radius };
  return Object.fromEntries(['x', 'y', 'z'].map(axis => [axis, [prop[axis] - half[axis], prop[axis] + half[axis]]]));
}

const COLLISION_PROPS = new Map();
/** Always-visible solids only; optional trim must never create invisible walls. */
export function getHomeRunCollisionProps(park = 'harbor') {
  const id = resolveParkId(park);
  if (!COLLISION_PROPS.has(id)) {
    const scenery = getParkScenery(id, 'low').items.filter(item => !item.ground && !item.surfaceOf &&
      ['box', 'sphere', 'cylinder', 'polygon'].includes(item.kind)).map(item => {
      const foliage = /tree.*crown|hedge/.test(item.id), roof = /roof|deck|terrace/.test(item.id);
      return { ...item, shape: item.kind, kind: foliage ? 'tree' : roof ? 'roof' : 'scenery',
        label: foliage ? 'Tree canopy' : roof ? 'Roof / terrace' : /board|sign/.test(item.id) ? 'Sign / scoreboard' : 'Park structure',
        restitution: foliage ? .16 : .38, friction: foliage ? .39 : .70,
        normal: item.kind === 'polygon' ? polygonNormal(item.points) : undefined };
    }).filter(item => item.shape !== 'polygon' || item.normal);
    const props = [...getExteriorProps(id), ...getLegacyExteriorProps(id), ...getOutfieldStandSurfaces(id), ...scenery].map(prop =>
      frozen({ ...prop, normal: prop.shape === 'polygon' ? frozen(prop.normal || polygonNormal(prop.points)) : undefined,
        bounds: frozen(Object.fromEntries(Object.entries(boundsFor(prop)).map(([axis, extent]) => [axis, frozen(extent)]))) }));
    COLLISION_PROPS.set(id, frozen(props));
  }
  return COLLISION_PROPS.get(id);
}

function nearSegment(prop, bounds) {
  const b = prop.bounds;
  return bounds.x0 <= b.x[1] && bounds.x1 >= b.x[0] && bounds.y0 <= b.y[1] && bounds.y1 >= b.y[0] &&
    bounds.z0 <= b.z[1] && bounds.z1 >= b.z[0];
}

/** Unknown modes deliberately do not inherit exhibition celebrations. */
export function canCelebrateHomeRun(options) {
  return (typeof options === 'string' ? options : options?.mode) === 'exhibition';
}

const FENCE_SURFACES = Object.fromEntries(PARK_IDS.map(park => [park, getWallSegments(park).map((wall, index) => ({
  origin: { x: (wall.a.x + wall.b.x) / 2, z: (wall.a.z + wall.b.z) / 2 }, normal: wall.normal,
  tangent: { x: (wall.b.x - wall.a.x) / wall.length, z: (wall.b.z - wall.a.z) / wall.length },
  prop: { id: `${park}-wall-${index}`, label: 'Outfield wall', kind: 'wall', shape: 'box',
    x: 0, y: wall.height / 2, z: WALL_THICKNESS / 2, width: wall.length, height: wall.height,
    depth: WALL_THICKNESS, restitution: .38, friction: .72 },
}))]));
function wallCoordinates(point, wall) {
  const x = point.x - wall.origin.x, z = point.z - wall.origin.z;
  return { x: x * wall.tangent.x + z * wall.tangent.z, y: point.y, z: x * wall.normal.x + z * wall.normal.z };
}



export function beginHomeRun(state, batter, runs) {
  let identity = state.pitch?.id || state.nextPitchId || 1;
  for (const letter of String(batter.playerId || batter.name || batter.id || '')) identity = (Math.imul(identity, 31) + letter.charCodeAt(0)) >>> 0;
  const maxDistance = Math.max(state.play?.maxDistance || 0, Math.hypot(state.ball.x, state.ball.z));
  return {
    id: `${state.pitch?.id ?? state.nextPitchId}:${state.tick}`, pitchId: state.pitch?.id ?? null,
    startedAt: state.time, active: true, settledAt: null, landedAt: null,
    crossing: { x: state.ball.x, y: state.ball.y, z: state.ball.z }, maxDistance,
    distance: Math.round(maxDistance * 3.28084), carryDistance: null,
    impactCount: 0, lastImpact: null, restingOn: null,
    batter: JSON.parse(JSON.stringify(batter)), battingSide: state.battingSide, runs,
    celebrationAllowed: canCelebrateHomeRun(state.options), celebrationStyle: HOME_RUN_CELEBRATIONS[identity % HOME_RUN_CELEBRATIONS.length],
    celebrationDuration: 3.0,
  };
}

function boxImpact(from, to, prop, radius) {
  const half = { x: prop.width / 2 + radius, y: prop.height / 2 + radius, z: prop.depth / 2 + radius };
  let enter = -Infinity, leave = Infinity, normal = null;
  for (const axis of ['x', 'y', 'z']) {
    const offset = from[axis] - prop[axis], delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-10) { if (Math.abs(offset) > half[axis]) return null; continue; }
    let first = (-half[axis] - offset) / delta, last = (half[axis] - offset) / delta;
    let sign = -1;
    if (first > last) { [first, last] = [last, first]; sign = 1; }
    if (first > enter) { enter = first; normal = { x: 0, y: 0, z: 0, [axis]: sign }; }
    leave = Math.min(leave, last);
    if (enter > leave) return null;
  }
  if (!normal || enter > 1 || leave < 0) return null;
  if (enter < -1e-8) {
    // Network rounding or adjacent roofs can put the center a fraction inside
    // a surface. Resolve an inward contact at the nearest face; allow an
    // already separating ball to leave instead of bouncing it repeatedly.
    const face = ['x', 'y', 'z'].map(axis => ({ axis, depth: half[axis] - Math.abs(from[axis] - prop[axis]),
      sign: from[axis] < prop[axis] ? -1 : 1 })).sort((a, b) => a.depth - b.depth)[0];
    normal = { x: 0, y: 0, z: 0, [face.axis]: face.sign };
    if (dot(subtract(to, from), normal) >= -1e-12) return null;
    return { time: 0, normal, prop, separation: face.depth };
  }
  return { time: clamp(enter, 0, 1), normal, prop };
}

function sphereImpact(from, to, prop, radius) {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const m = { x: from.x - prop.x, y: from.y - prop.y, z: from.z - prop.z };
  const a = dot(d, d), b = 2 * dot(m, d), c = dot(m, m) - (prop.radius + radius) ** 2;
  if (a < 1e-12) return null;
  if (c < -1e-8) {
    const size = length(m); if (size < 1e-10) return null;
    const normal = { x: m.x / size, y: m.y / size, z: m.z / size };
    return dot(d, normal) < 0 ? { time: 0, normal, prop, separation: prop.radius + radius - size } : null;
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const time = (-b - Math.sqrt(discriminant)) / (2 * a);
  if (time < 0 || time > 1) return null;
  const normal = { x: m.x + d.x * time, y: m.y + d.y * time, z: m.z + d.z * time }, size = length(normal);
  return { time, normal: { x: normal.x / size, y: normal.y / size, z: normal.z / size }, prop };
}

function localPoint(point, prop) {
  const x = point.x - prop.x, z = point.z - prop.z, cos = Math.cos(prop.rotation || 0), sin = Math.sin(prop.rotation || 0);
  return { x: x * cos - z * sin, y: point.y - prop.y, z: z * cos + x * sin };
}
function orientedBoxImpact(from, to, prop, radius) {
  if (!prop.rotation) return boxImpact(from, to, prop, radius);
  const hit = boxImpact(localPoint(from, prop), localPoint(to, prop), { ...prop, x: 0, y: 0, z: 0 }, radius);
  if (!hit) return null;
  const cos = Math.cos(prop.rotation), sin = Math.sin(prop.rotation), normal = hit.normal;
  hit.normal = { x: normal.x * cos + normal.z * sin, y: normal.y, z: normal.z * cos - normal.x * sin };
  hit.prop = prop; return hit;
}

function ellipsoidImpact(from, to, prop, radius) {
  const axes = { x: prop.radiusX + radius, y: prop.radiusY + radius, z: prop.radiusZ + radius };
  const scaled = point => Object.fromEntries(['x', 'y', 'z'].map(axis => [axis, (point[axis] - prop[axis]) / axes[axis]]));
  const hit = sphereImpact(scaled(from), scaled(to), { x: 0, y: 0, z: 0, radius: 1 }, 0);
  if (!hit) return null;
  const normal = { x: hit.normal.x / axes.x, y: hit.normal.y / axes.y, z: hit.normal.z / axes.z }, size = length(normal);
  hit.normal = { x: normal.x / size, y: normal.y / size, z: normal.z / size };
  hit.prop = prop;
  if (hit.separation) hit.separation /= size;
  return hit;
}

function cylinderImpact(from, to, prop, radius) {
  const a = subtract(from, prop), d = subtract(to, from), r = prop.radius + radius, half = prop.height / 2 + radius;
  const hits = [], qa = d.x * d.x + d.z * d.z, qb = 2 * (a.x * d.x + a.z * d.z), qc = a.x * a.x + a.z * a.z - r * r;
  const discriminant = qb * qb - 4 * qa * qc;
  if (qa > 1e-12 && discriminant >= 0) {
    const time = (-qb - Math.sqrt(discriminant)) / (2 * qa), y = a.y + d.y * time;
    if (time >= 0 && time <= 1 && Math.abs(y) <= half) {
      const x = a.x + d.x * time, z = a.z + d.z * time;
      hits.push({ time, normal: { x: x / r, y: 0, z: z / r }, prop });
    }
  }
  if (Math.abs(d.y) > 1e-12) for (const sign of [-1, 1]) {
    const time = (sign * half - a.y) / d.y;
    if (time >= 0 && time <= 1 && d.y * sign < 0 && Math.hypot(a.x + d.x * time, a.z + d.z * time) <= r)
      hits.push({ time, normal: { x: 0, y: sign, z: 0 }, prop });
  }
  return hits.sort((a, b) => a.time - b.time)[0] || null;
}

function withinPolygon(point, prop, tolerance = 0) {
  const n = prop.normal, points = prop.points;
  let positive = false, negative = false;
  for (let i = 0; i < points.length; i++) {
    const edge = subtract(points[(i + 1) % points.length], points[i]);
    const side = dot(cross(edge, subtract(point, points[i])), n), limit = tolerance * length(edge);
    if (side > limit) positive = true; else if (side < -limit) negative = true;
    if (positive && negative) return false;
  }
  return true;
}
function polygonImpact(from, to, prop, radius) {
  const planeNormal = prop.normal, distance = dot(subtract(from, prop.points[0]), planeNormal);
  const sign = distance < 0 ? -1 : 1, normal = { x: planeNormal.x * sign, y: planeNormal.y * sign, z: planeNormal.z * sign };
  const movement = subtract(to, from), approach = dot(movement, normal);
  if (approach >= -1e-12) return null;
  const separation = Math.max(0, radius - Math.abs(distance));
  const time = Math.max(0, (radius - Math.abs(distance)) / approach);
  if (time > 1) return null;
  const contact = { x: from.x + movement.x * time - normal.x * radius,
    y: from.y + movement.y * time - normal.y * radius, z: from.z + movement.z * time - normal.z * radius };
  return withinPolygon(contact, prop, radius) ? { time, normal, prop, separation } : null;
}

/** Earliest sphere/box/ground contact, used by the live tail and its tests. */
export function homeRunCollision(from, to, park, radius = BALL_RADIUS) {
  let impact = null;
  const bounds = { x0: Math.min(from.x, to.x) - radius, x1: Math.max(from.x, to.x) + radius,
    y0: Math.min(from.y, to.y) - radius, y1: Math.max(from.y, to.y) + radius,
    z0: Math.min(from.z, to.z) - radius, z1: Math.max(from.z, to.z) + radius };
  if (to.y < radius && from.y >= radius && to.y < from.y) impact = {
    time: (from.y - radius) / (from.y - to.y), normal: { x: 0, y: 1, z: 0 },
    prop: { id: 'ground', label: 'Ground beyond the fence', kind: 'ground', restitution: .34, friction: .68 },
  };
  for (const prop of getHomeRunCollisionProps(park)) {
    if (!nearSegment(prop, bounds)) continue;
    const hit = prop.shape === 'sphere' ? sphereImpact(from, to, prop, radius)
      : prop.shape === 'ellipsoid' ? ellipsoidImpact(from, to, prop, radius)
      : prop.shape === 'cylinder' ? cylinderImpact(from, to, prop, radius)
      : prop.shape === 'polygon' ? polygonImpact(from, to, prop, radius)
      : orientedBoxImpact(from, to, prop, radius);
    if (hit && (!impact || hit.time < impact.time)) impact = hit;
  }
  // A sign or roof may send the ball back toward the field. The original fence
  // remains a physical surface even though its baseball ruling is already final.
  for (const wall of FENCE_SURFACES[resolveParkId(park)]) {
    if (Math.min(from.y, to.y) > wall.prop.height + radius) continue;
    const hit = boxImpact(wallCoordinates(from, wall), wallCoordinates(to, wall), wall.prop, radius);
    if (hit && (!impact || hit.time < impact.time)) {
      const normal = hit.normal;
      hit.normal = { x: normal.x * wall.tangent.x + normal.z * wall.normal.x, y: normal.y,
        z: normal.x * wall.tangent.z + normal.z * wall.normal.z };
      impact = hit;
    }
  }
  return impact;
}

function supportAt(ball, homeRun, park) {
  if (ball.y <= BALL_RADIUS + EPSILON * 2 && Math.abs(ball.vy) < .45) return { id: 'ground', top: BALL_RADIUS };
  if (!homeRun.restingOn || Math.abs(ball.vy) >= .45) return null;
  const wall = FENCE_SURFACES[resolveParkId(park)].find(item => item.prop.id === homeRun.restingOn);
  const prop = wall?.prop || getHomeRunCollisionProps(park).find(item => item.id === homeRun.restingOn);
  if (prop?.shape === 'polygon' && Math.abs(prop.normal.y) > .7) {
    const n = prop.normal, origin = prop.points[0];
    const surfaceY = origin.y - (n.x * (ball.x - origin.x) + n.z * (ball.z - origin.z)) / n.y;
    const top = surfaceY + BALL_RADIUS / Math.abs(n.y);
    return Math.abs(ball.y - top) < EPSILON * 4 && withinPolygon({ x: ball.x, y: surfaceY, z: ball.z }, prop, BALL_RADIUS)
      ? { id: prop.id, top } : null;
  }
  if (!['box', 'cylinder'].includes(prop?.shape)) return null;
  const point = wall ? wallCoordinates(ball, wall) : prop.rotation ? { ...localPoint(ball, prop), y: ball.y } : ball;
  const top = prop.y + prop.height / 2 + BALL_RADIUS;
  const inside = prop.shape === 'cylinder' ? Math.hypot(point.x - prop.x, point.z - prop.z) < prop.radius + BALL_RADIUS
    : Math.abs(point.x - (prop.rotation ? 0 : prop.x)) < prop.width / 2 + BALL_RADIUS &&
      Math.abs(point.z - (prop.rotation ? 0 : prop.z)) < prop.depth / 2 + BALL_RADIUS;
  return Math.abs(point.y - top) < EPSILON * 3 && inside ? { id: prop.id, top } : null;
}

/** Advance one fixed step; returns only presentation impacts, never game calls. */
export function stepHomeRun(ball, homeRun, park, dt, now) {
  if (!homeRun?.active || !(dt > 0)) return [];
  const events = [], support = supportAt(ball, homeRun, park), speed = Math.hypot(ball.vx, ball.vy, ball.vz);
  if (support) {
    const horizontal = Math.hypot(ball.vx, ball.vz), fraction = Math.max(0, horizontal - 4.8 * dt) / Math.max(1e-9, horizontal);
    ball.vx *= fraction; ball.vz *= fraction; ball.vy = 0; ball.y = support.top;
  } else {
    homeRun.restingOn = null;
    const drag = .0038 * speed;
    ball.vx -= ball.vx * drag * dt; ball.vz -= ball.vz * drag * dt;
    ball.vy -= (GRAVITY + ball.vy * drag) * dt;
  }
  let remaining = dt;
  for (let iteration = 0; iteration < 4 && remaining > 1e-6; iteration++) {
    const from = { x: ball.x, y: ball.y, z: ball.z };
    const to = { x: from.x + ball.vx * remaining, y: from.y + ball.vy * remaining, z: from.z + ball.vz * remaining };
    const hit = homeRunCollision(from, to, park);
    if (!hit) { Object.assign(ball, to); break; }
    const separation = EPSILON + (hit.separation || 0);
    ball.x = from.x + (to.x - from.x) * hit.time + hit.normal.x * separation;
    ball.y = from.y + (to.y - from.y) * hit.time + hit.normal.y * separation;
    ball.z = from.z + (to.z - from.z) * hit.time + hit.normal.z * separation;
    const velocity = { x: ball.vx, y: ball.vy, z: ball.vz }, normalSpeed = dot(velocity, hit.normal);
    if (normalSpeed >= 0) { Object.assign(ball, to); break; }
    const rebound = -normalSpeed * hit.prop.restitution;
    for (const axis of ['x', 'y', 'z']) ball[`v${axis}`] = (velocity[axis] - hit.normal[axis] * normalSpeed) * hit.prop.friction + hit.normal[axis] * rebound;
    const impactAt = now - remaining + hit.time * remaining;
    if (hit.normal.y > .5) {
      if (homeRun.landedAt === null) homeRun.landedAt = impactAt;
      if (Math.abs(ball.vy) < .55) { ball.vy = 0; homeRun.restingOn = hit.prop.id; }
    }
    if (homeRun.carryDistance === null) homeRun.carryDistance = Math.round(Math.hypot(ball.x, ball.z) * 3.28084);
    if (-normalSpeed > .9) {
      homeRun.impactCount++;
      homeRun.lastImpact = { id: hit.prop.id, label: hit.prop.label, kind: hit.prop.kind,
        x: ball.x, y: ball.y, z: ball.z, time: impactAt, normal: hit.normal, speed: -normalSpeed };
      events.push({ ...homeRun.lastImpact });
    }
    ball.bounced = true;
    if (hit.prop.kind === 'ground') ball.groundBounced = true;
    remaining *= 1 - hit.time;
  }
  homeRun.maxDistance = Math.max(homeRun.maxDistance, Math.hypot(ball.x, ball.z));
  homeRun.distance = Math.round(homeRun.maxDistance * 3.28084);
  const resting = supportAt(ball, homeRun, park);
  if (resting && Math.hypot(ball.vx, ball.vy, ball.vz) < .35 || now - homeRun.startedAt >= HOME_RUN_MAX_DURATION) {
    homeRun.active = false; homeRun.settledAt = now;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
  }
  return events;
}
