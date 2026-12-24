import { SPORTS } from "./rules.js";
import { clamp, distance } from "../core/math.js";

// The cached rink is painted at 680 x 1080. Share one goal line and back
// rail between the artwork, the authoritative simulation and prediction.
export const GOAL_INSET = 110;
export const NET_DEPTH = 38;
const { width, height, goal } = SPORTS.hockey;
export const GOAL_LINE = GOAL_INSET * height / 1080;
export const CAGE_DEPTH = NET_DEPTH * height / 1080;
export const goalY = side => side ? GOAL_LINE : height - GOAL_LINE;
const center = width / 2, half = goal / 2;
const radius = 18;
const cages = [0, 1].map(side => {
  const front = side ? 1 : -1;
  const line = goalY(side), back = line - front * CAGE_DEPTH;
  return { side, front, line, back, low: Math.min(line,back), high: Math.max(line,back) };
});

const fromTop = [cages[1],cages[0]];

// Intersect the entire segment with a goal footprint, even if its end has
// already passed the far wall. The entry face distinguishes shots from mesh
// rebounds. The exit fraction is used when an airborne puck clears the bar.
export function cageSweep(a, b, pad = 0) {
  if (Math.min(a.y,b.y) > GOAL_LINE + pad && Math.max(a.y,b.y) < height - GOAL_LINE - pad) return null;
  const left = center - half - pad, right = center + half + pad;
  if (Math.max(a.x,b.x) < left || Math.min(a.x,b.x) > right) return null;
  const dx = b.x - a.x, dy = b.y - a.y;
  // A shoulder exactly flush against the cage can still glide along it.
  if (pad && !dx && (a.x <= left || a.x >= right)) return null;
  const tx = dx ? ((dx > 0 ? left : right) - a.x) / dx : -Infinity;
  const endX = dx ? ((dx > 0 ? right : left) - a.x) / dx : Infinity;
  for (const net of dy > 0 ? fromTop : cages) {
    const low = net.low - pad, high = net.high + pad;
    if (Math.max(a.y,b.y) < low || Math.min(a.y,b.y) > high) continue;
    if (pad && !dy && (a.y <= low || a.y >= high)) continue;
    const ty = dy ? ((dy > 0 ? low : high) - a.y) / dy : -Infinity;
    const endY = dy ? ((dy > 0 ? high : low) - a.y) / dy : Infinity;
    const entry = Math.max(tx,ty), exit = Math.min(endX,endY,1);
    if (entry > exit || exit <= 0) continue;
    const t = Math.max(0,entry);
    return { net, t, exit, x:a.x + dx*t, y:a.y + dy*t,
      nx: tx >= ty ? -Math.sign(dx) : 0, ny: ty > tx ? -Math.sign(dy) : 0,
      inside:entry < 0 };
  }
  return null;
}

// Resolve the normal component only, so a skater can slide around a post
// and carry through the space between the back rail and the end boards.
export function constrainSkater(p, start) {
  keepOnIce(p,radius);
  if (start) {
    const hit = cageSweep(start,p,radius);
    if (hit && !hit.inside) {
      if (hit.nx) { p.x = hit.x; p.vx = 0; }
      if (hit.ny) { p.y = hit.y; p.vy = 0; }
    }
  }
  // Separation and network corrections can also push a player into a net.
  const net = cages[p.y < height / 2 ? 1 : 0];
  const gapX = half + radius - Math.abs(p.x-center);
  const gapY = Math.min(p.y-net.low, net.high-p.y) + radius;
  if (gapX <= 0 || gapY <= 0) return;
  if (gapX < gapY) {
    p.x += p.x < center ? -gapX : gapX;
    if ("vx" in p) p.vx = 0;
  } else {
    p.y += p.y < (net.high + net.low)/2 ? -gapY : gapY;
    if ("vy" in p) p.vy = 0;
  }
}

// The shortest path around a rectangular obstacle turns at one or two
// adjacent corners. Give the skater a little extra runway for the turn.
const gates = cages.map(net => [-1,1].flatMap(sign =>
  [net.low-44,net.high+44].map(y => ({ x:center + sign*(half+44), y }))));

export function routeAroundNet(p, target) {
  const pad = radius - .1;
  const hit = cageSweep(p,target,pad);
  if (!hit) return target;
  // Puck targets can sit closer to a post than the skater's center.
  const end = { x:target.x, y:target.y };
  constrainSkater(end);
  if (!cageSweep(p,end,pad)) return end;
  const corners = gates[hit.net.side];
  let next = end, shortest = Infinity;
  for (const a of corners) {
    if (cageSweep(p,a,pad)) continue;
    for (const b of corners) {
      if ((a.x !== b.x && a.y !== b.y) || cageSweep(b,end,pad)) continue;
      const d = distance(p,a) + distance(a,b) + distance(b,end);
      if (d < shortest) { shortest = d; next = a; }
    }
  }
  return next;
}

export function goalieTarget(side, puck) {
  const { line, front } = cages[side];
  const depth = (puck.y-line)*front;
  const atPost = clamp((95-depth)/95,0,1);
  return {
    x: center + clamp((puck.x-center)*(.32 + .64*atPost), -half+10, half-10),
    y: line + front*(22 + clamp(depth*.06,0,24)),
  };
}

// Project the nearest point on the straight rails or their corner arcs.
// Sliding preserves tangential momentum while the puck banks off the curve.
const corner = 85 * height / 1080;
export function boardNormal(x,y,skin = 0) {
  if (x > skin && x < width-skin && y > corner && y < height-corner) return null;
  const dx = x-clamp(x,corner,width-corner);
  const dy = y-clamp(y,corner,height-corner);
  const reach = corner-skin;
  if (dx*dx + dy*dy <= reach*reach) return null;
  const d = Math.hypot(dx,dy);
  return { x:dx/d, y:dy/d, depth:d-reach };
}

export function keepOnIce(p,skin,restitution = 0) {
  const n = boardNormal(p.x,p.y,skin);
  if (!n) return false;
  p.x -= n.depth*n.x;
  p.y -= n.depth*n.y;
  if (restitution == null || !("vx" in p)) return false;
  const out = p.vx*n.x + p.vy*n.y;
  if (out > 0) {
    p.vx -= (1+restitution)*out*n.x;
    p.vy -= (1+restitution)*out*n.y;
  }
  return out > 0;
}
