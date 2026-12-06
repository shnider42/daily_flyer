/* Bounded fictional campaign silhouettes and warning volumes. No damage or
 * mission timing is owned by the renderer. Coordinates use +Z forward. */
export const CRISIS_VISUAL_BUDGET = Object.freeze({ targets: 32, missileTrails: 6, hazards: 2, parts: 32, ringSegments: 48 });
const n = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const part = (kind, x, y, z, sx, sy, sz, color, extra = {}) => ({ kind, x, y, z, sx, sy, sz, color, ...extra });
const box = (...args) => part('box', ...args);
const tube = (x, y, z, r, length, color, extra = {}) => part('cylinder', x, y, z, r, length, r, color, extra);
const cone = (x, y, z, r, length, color, extra = {}) => part('cone', x, y, z, r, length, r, color, extra);

export function crisisTargetKey(target) {
  return target?.crisisMissile ? `strategic-${target.flightPhase || 'boost'}` : target?.crisisRole || null;
}

export function crisisMissilePose(target) {
  const vx = n(target.vx), vy = n(target.vy), vz = n(target.vz), speed = Math.hypot(vx, vy, vz);
  return { x: n(target.x), y: n(target.y), z: n(target.z),
    heading: speed > .01 ? Math.atan2(vx, vz) : n(target.heading),
    pitch: speed > .01 ? Math.atan2(vy, Math.hypot(vx, vz)) : n(target.pitch), roll: 0 };
}

export function crisisTargetParts(target) {
  const role = target?.crisisRole, parts = [], hull = '#7d8b8a', dark = '#263a40', steel = '#b2bdb5', accent = '#d8a463';
  if (target?.crisisMissile) {
    const terminal = target.flightPhase === 'terminal';
    if (terminal) {
      parts.push(cone(0, 0, 2, 5.5, 25, '#c9d0c8', { rx: Math.PI / 2 }),
        tube(0, 0, -11, 5.7, 3, '#283c45', { rx: Math.PI / 2 }),
        part('ellipsoid', 0, 0, 13, 8, 8, 6, '#f19d60', { glow: true }));
    } else {
      parts.push(tube(0, 0, -3, 4.6, 54, '#cbd1c6', { rx: Math.PI / 2 }),
        cone(0, 0, 30, 4.6, 12, '#8a4b42', { rx: Math.PI / 2 }),
        tube(0, 0, 16, 4.7, 3, dark, { rx: Math.PI / 2 }),
        tube(0, 0, -20, 4.8, 4, dark, { rx: Math.PI / 2 }),
        tube(0, 0, -32, 5.2, 5, '#5d6d72', { rx: Math.PI / 2 }));
      for (const side of [-1, 1]) parts.push(box(side * 6.2, 0, -24, 6, 1, 14, '#879796'), box(0, side * 6.2, -24, 1, 6, 14, '#879796'));
      if (target.flightPhase === 'boost' || !target.flightPhase) parts.push(
        cone(0, 0, -51, 5.1, 35, '#de7846', { rx: -Math.PI / 2, glow: true }),
        cone(0, 0, -43, 3.4, 22, '#ffedb1', { rx: -Math.PI / 2, glow: true }));
    }
  } else if (role === 'array-gun') {
    // A 220-metre barrel and broad armored emplacement establish the size
    // difference from a launcher or ordinary AA vehicle at flight altitude.
    parts.push(tube(0, 6, 0, 112, 12, hull), box(0, 22, -10, 130, 32, 155, dark),
      box(0, 43, -20, 104, 28, 116, hull), tube(0, 62, -24, 40, 18, dark),
      box(-25, 79, -15, 12, 40, 65, steel), box(25, 79, -15, 12, 40, 65, steel),
      tube(0, 105, 66, 8.5, 220, hull, { rx: Math.PI / 2 - .34 }),
      tube(0, 134, 146, 10, 18, steel, { rx: Math.PI / 2 - .34 }),
      tube(0, 142, 169, 9.1, 12, dark, { rx: Math.PI / 2 - .34 }),
      box(0, 71, -70, 65, 30, 45, hull), box(0, 89, -74, 44, 3, 33, accent));
    for (const side of [-1, 1]) parts.push(box(side * 77, 17, -16, 24, 20, 150, steel),
      box(side * 44, 54, -80, 9, 45, 12, steel), box(side * 57, 34, 63, 18, 13, 20, '#466372'));
    for (const z of [-62, -18, 26]) parts.push(box(0, 5, z, 200, 4, 5, steel));
  } else if (role === 'array-power') {
    parts.push(box(0, 4, 0, 165, 8, 145, '#879285'), box(0, 16, -42, 135, 24, 36, hull));
    for (const x of [-48, 0, 48]) parts.push(tube(x, 33, 16, 15, 58, steel),
      tube(x, 64, 16, 18, 6, '#d9b375'), box(x, 38, 34, 5, 36, 2, '#6ac6d0', { glow: true }));
    for (const side of [-1, 1]) parts.push(box(side * 72, 46, -37, 5, 86, 5, dark),
      box(side * 72, 88, -37, 35, 5, 5, steel));
  } else if (role === 'array-radar') {
    parts.push(box(0, 13, 0, 90, 26, 82, hull), tube(0, 50, 0, 13, 70, dark),
      box(0, 90, 0, 105, 48, 10, '#6c8f98', { animated: true }),
      box(0, 89, 0, 110, 4, 15, steel, { animated: true }),
      tube(0, 118, 0, 2.5, 16, accent), box(32, 22, -35, 18, 14, 18, dark));
  } else if (role === 'silo') {
    parts.push(tube(0, 3, 0, 73, 6, '#7b8479'), tube(0, 9, 0, 40, 12, dark),
      box(-24, 13, 0, 34, 8, 78, '#b1b6a1'), box(24, 13, 0, 34, 8, 78, '#b1b6a1'),
      box(74, 19, -22, 35, 38, 54, hull), box(74, 41, -22, 37, 5, 57, steel),
      box(-61, 38, -55, 5, 76, 5, dark), box(-61, 77, -55, 15, 5, 12, accent));
    for (const z of [-50, 50]) parts.push(box(0, 4, z, 135, 3, 5, accent));
  } else if (role === 'command') {
    parts.push(box(0, 4, 0, 12, 7, 30, dark), box(0, 10, -3, 12, 10, 21, hull),
      box(0, 8, 12, 12, 9, 8, steel), box(0, 11, 16.1, 10, 3, .5, '#284d5b'),
      tube(0, 23, -8, .8, 22, steel), box(0, 33, -8, 14, 7, 2, '#778d91'));
    for (const side of [-1, 1]) for (const z of [-9, 0, 10]) parts.push(tube(side * 6.5, 3, z, 2.5, 2, '#20343b', { rz: Math.PI / 2 }));
  }
  return parts.slice(0, CRISIS_VISUAL_BUDGET.parts);
}

export function crisisHazardViews(state) {
  const views = [];
  for (const hazard of (state?.hazards || []).slice(0, CRISIS_VISUAL_BUDGET.hazards)) {
    if (!['x', 'y', 'z', 'radius'].every(key => Number.isFinite(hazard[key])) || hazard.radius <= 0) continue;
    const burst = hazard.phase === 'burst', progress = burst ? 1 : clamp(1 - n(hazard.remaining) / Math.max(.1, n(hazard.warningSeconds, 7)), 0, 1);
    const burstAge = Math.max(0, Number.isFinite(state?.elapsed) && Number.isFinite(hazard.burstAt)
      ? state.elapsed - hazard.burstAt : n(hazard.age) - n(hazard.warningSeconds, 7));
    views.push({ id: hazard.id, x: hazard.x, y: hazard.y, z: hazard.z, radius: clamp(hazard.radius, 20, 1800),
      burst, progress, color: burst ? '#f0a063' : '#f5c66d',
      alpha: burst ? .65 * clamp(1 - burstAge / 1.25, 0, 1) : .35 + .5 * progress,
      inner: .16 + .84 * progress });
  }
  return views;
}

export function crisisMissileTrail(target) {
  if (!target?.crisisMissile || target.active === false || target.alive === false || n(target.health, 1) <= 0) return null;
  const boost = target.flightPhase === 'boost', terminal = target.flightPhase === 'terminal';
  if (!boost && !terminal) return null;
  const pose = crisisMissilePose(target), forward = { x: Math.sin(pose.heading) * Math.cos(pose.pitch), y: Math.sin(pose.pitch), z: Math.cos(pose.heading) * Math.cos(pose.pitch) };
  const length = boost ? 230 : 95;
  return { from: { x: pose.x - forward.x * 30, y: pose.y - forward.y * 30, z: pose.z - forward.z * 30 },
    to: { x: pose.x - forward.x * length, y: pose.y - forward.y * length, z: pose.z - forward.z * length },
    color: boost ? '#f3d39a' : '#ffb183', alpha: boost ? .78 : .52, width: boost ? 3 : 2, boost };
}
