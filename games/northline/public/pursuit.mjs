// Pursuit routing starts on the road beneath each vehicle, never at the nearest
// intersection. Replanning therefore cannot repeatedly send a cop backward to
// an intersection it has already left.
const graphCache = new WeakMap();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const copy = p => ({ x: p.x, y: p.y });
const cross = (x, y, a, b) => x * b - y * a;

function segmentHitsRect(a, b, rect) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let enter = 0, leave = 1;
  for (const [position, delta, min, max] of [[a.x, dx, rect.x, rect.x + rect.w], [a.y, dy, rect.y, rect.y + rect.h]]) {
    if (Math.abs(delta) < 1e-9) {
      if (position < min || position > max) return false;
    } else {
      const one = (min - position) / delta, two = (max - position) / delta;
      enter = Math.max(enter, Math.min(one, two));
      leave = Math.min(leave, Math.max(one, two));
      if (leave < enter) return false;
    }
  }
  return leave >= 0 && enter <= 1;
}

export function lineClear(world, a, b) {
  return !(world.obstacles || []).some(rect => segmentHitsRect(a, b, rect));
}

function baseGraph(world) {
  if (graphCache.has(world)) return graphCache.get(world);
  const nodes = [], segments = [], coordinates = new Map();
  const add = (x, y) => {
    const key = `${x.toFixed(4)},${y.toFixed(4)}`;
    if (!coordinates.has(key)) { coordinates.set(key, nodes.length); nodes.push({ x, y }); }
    return coordinates.get(key);
  };
  for (const road of world.roads || []) {
    const points = road.points || [];
    for (let i = 0; i < points.length - (road.closed ? 0 : 1); i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      if (distance(a, b) < .01) continue;
      segments.push({ a, b, width: road.width || 160, nodes: [{ id: add(a.x, a.y), t: 0 }, { id: add(b.x, b.y), t: 1 }] });
    }
  }
  for (let i = 0; i < segments.length; i++) for (let j = i + 1; j < segments.length; j++) {
    const one = segments[i], two = segments[j];
    const vx = one.b.x - one.a.x, vy = one.b.y - one.a.y;
    const wx = two.b.x - two.a.x, wy = two.b.y - two.a.y;
    const den = cross(vx, vy, wx, wy);
    if (Math.abs(den) < 1e-8) continue;
    const ox = two.a.x - one.a.x, oy = two.a.y - one.a.y;
    const t = cross(ox, oy, wx, wy) / den, u = cross(ox, oy, vx, vy) / den;
    if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
      const id = add(one.a.x + t * vx, one.a.y + t * vy);
      one.nodes.push({ id, t: clamp(t, 0, 1) }); two.nodes.push({ id, t: clamp(u, 0, 1) });
    }
  }
  const graph = { nodes, segments };
  graphCache.set(world, graph); return graph;
}

function project(segment, p) {
  const dx = segment.b.x - segment.a.x, dy = segment.b.y - segment.a.y;
  const t = clamp(((p.x - segment.a.x) * dx + (p.y - segment.a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return { x: segment.a.x + t * dx, y: segment.a.y + t * dy, t };
}

function connection(world, graph, p, useHeading) {
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  const heading = Number.isFinite(p.heading) ? p.heading : Math.atan2(p.vy || 0, p.vx || 0);
  let best = null;
  for (let i = 0; i < graph.segments.length; i++) {
    const segment = graph.segments[i], projection = project(segment, p);
    const d = distance(p, projection);
    if (!lineClear(world, p, projection)) continue;
    const angle = Math.atan2(segment.b.y - segment.a.y, segment.b.x - segment.a.x);
    const axisBias = useHeading && speed > 25 ? (1 - Math.abs(Math.cos(angle - heading))) * 18 : 0;
    const score = d + axisBias;
    if (!best || score < best.score) best = { ...projection, segment: i, distance: d, score, width: segment.width };
  }
  return best;
}

function removeRedundant(points) {
  const result = [];
  for (const p of points) {
    if (result.length && distance(result.at(-1), p) < 5) continue;
    if (result.length > 1) {
      const a = result.at(-2), b = result.at(-1);
      const dx = b.x - a.x, dy = b.y - a.y, ex = p.x - b.x, ey = p.y - b.y;
      if (Math.abs(cross(dx, dy, ex, ey)) < 1e-5 * Math.max(1, Math.hypot(dx, dy) * Math.hypot(ex, ey)) && dx * ex + dy * ey > 0) result.pop();
    }
    result.push(copy(p));
  }
  return result;
}

function roundCorners(points) {
  if (points.length < 3) return points;
  const result = [copy(points[0])];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], p = points[i], b = points[i + 1];
    const before = distance(a, p), after = distance(p, b);
    const radius = Math.min(65, before * .32, after * .32);
    const entry = { x: p.x + (a.x - p.x) * radius / before, y: p.y + (a.y - p.y) * radius / before };
    const exit = { x: p.x + (b.x - p.x) * radius / after, y: p.y + (b.y - p.y) * radius / after };
    result.push(entry);
    for (let k = 1; k <= 4; k++) {
      const t = k / 4, s = 1 - t;
      result.push({ x: s * s * entry.x + 2 * s * t * p.x + t * t * exit.x,
        y: s * s * entry.y + 2 * s * t * p.y + t * t * exit.y });
    }
  }
  result.push(copy(points.at(-1)));
  return result.filter((p, i) => !i || distance(p, result[i - 1]) >= 3);
}

export function cityPathTo(world, from, to) {
  const graph = baseGraph(world);
  if (!graph.segments.length) return [copy(from), copy(to)];
  const start = connection(world, graph, from, true), end = connection(world, graph, to, false);
  if (!start || !end) return lineClear(world, from, to) ? [copy(from), copy(to)] : [copy(from), copy(from)];
  const nodes = graph.nodes.map(copy), extra = [];
  const addProjection = p => {
    const existing = nodes.findIndex(n => distance(n, p) < .01);
    const id = existing >= 0 ? existing : nodes.push(copy(p)) - 1;
    extra.push({ segment: p.segment, t: p.t, id }); return id;
  };
  const startId = addProjection(start), endId = addProjection(end);
  const edges = nodes.map(() => []);
  for (let i = 0; i < graph.segments.length; i++) {
    const members = [...graph.segments[i].nodes, ...extra.filter(p => p.segment === i)].sort((a, b) => a.t - b.t);
    for (let k = 1; k < members.length; k++) {
      const a = members[k - 1].id, b = members[k].id;
      if (a === b) continue;
      const cost = distance(nodes[a], nodes[b]); edges[a].push({ id: b, cost }); edges[b].push({ id: a, cost });
    }
  }
  const distances = nodes.map(() => Infinity), previous = nodes.map(() => -1), remaining = new Set(nodes.map((_, i) => i));
  distances[startId] = 0;
  const speed = Math.hypot(from.vx || 0, from.vy || 0);
  const heading = Number.isFinite(from.heading) ? from.heading : Math.atan2(from.vy || 0, from.vx || 0);
  while (remaining.size) {
    let next = -1, best = Infinity;
    for (const id of remaining) if (distances[id] < best) { next = id; best = distances[id]; }
    if (next < 0 || next === endId) break;
    remaining.delete(next);
    for (const edge of edges[next]) {
      // A small initial heading cost breaks near-equal choices consistently;
      // it cannot force a full city-block detour instead of a needed U-turn.
      const direction = Math.atan2(nodes[edge.id].y - nodes[next].y, nodes[edge.id].x - nodes[next].x);
      const turnCost = next === startId ? Math.min(65, speed * .25) * (1 - Math.cos(direction - heading)) : 0;
      const candidate = best + edge.cost + turnCost;
      if (candidate < distances[edge.id]) { distances[edge.id] = candidate; previous[edge.id] = next; }
    }
  }
  if (!Number.isFinite(distances[endId])) return lineClear(world, from, to) ? [copy(from), copy(to)] : [copy(from), copy(from)];
  const route = [];
  for (let at = endId; at >= 0; at = previous[at]) { route.unshift(copy(nodes[at])); if (at === startId) break; }
  // On-road lane offsets should blend into the route ahead; they should not
  // become a new sideways waypoint every 1.4-second replan.
  if (route.length > 1 && start.distance < start.width * .5 - 8 && lineClear(world, from, route[1])) route.shift();
  if (route.length > 1 && end.distance < end.width * .5 - 8 && lineClear(world, route.at(-2), to)) route.pop();
  const raw = removeRedundant([copy(from), ...route, copy(to)]);
  const rounded = roundCorners(raw);
  // Authored streets allow the rounded intersections; retain the sharp route
  // if a future map places a physical obstacle inside that corner clearance.
  if (rounded.slice(1).every((p, i) => lineClear(world, rounded[i], p))) return rounded.length > 1 ? rounded : [copy(from), copy(to)];
  return raw.length > 1 ? raw : [copy(from), copy(to)];
}
