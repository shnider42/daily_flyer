// Fictional gameplay optics. This module is dependency-free so authoritative
// sight, prediction and presentation use the same bounded magnification modes.
export const SCOPE_ZOOMS = Object.freeze([2, 4, 6]);
// Aim distance is adjustable independently of magnification, which preserves
// the current patch of ground. Distances are fictional world units.
export const SCOPE_FOCUS = Object.freeze({ defaultDistance:1200, minDistance:200, maxDistance:1800 });
const profiles = Object.freeze({
  2: Object.freeze({ zoom: 2, visionRange: 1800, nightRange: 1400, halfAngle: .32,
    cameraMagnification: 2 }),
  4: Object.freeze({ zoom: 4, visionRange: 2200, nightRange: 1700, halfAngle: .23,
    cameraMagnification: 4 }),
  6: Object.freeze({ zoom: 6, visionRange: 2400, nightRange: 2000, halfAngle: .16,
    cameraMagnification: 6 }),
});

export function normalizeScopeZoom(raw) { return SCOPE_ZOOMS.includes(raw) ? raw : 2; }
export function scopeProfile(raw) { return profiles[normalizeScopeZoom(raw)]; }

/** A purely visual status for the actual simulation precision, not another
 * aim assist or a promise that a shot will hit. */
export function scopeStatus(actor) {
  if (actor?.reloadTimer > 0) return 'RELOADING';
  if (actor?.moving) return 'MOVING';
  if ((Number.isFinite(actor?.scopeStability) ? actor.scopeStability : 0) >= .92) return 'STEADY';
  return 'SETTLING';
}

/** Zero-length pointer/stick vectors retain the last useful bearing instead of
 * snapping to east. This helper never reads targets or hidden world state. */
export function opticsBearing(vector, fallback = 0, deadZone = 0) {
  const stable = Number.isFinite(fallback) ? fallback : 0;
  if (!Number.isFinite(vector?.x) || !Number.isFinite(vector?.y) ||
      Math.hypot(vector.x, vector.y) <= Math.max(0, deadZone)) return stable;
  return Math.atan2(vector.y, vector.x);
}

/** User input response, independent of magnification and authoritative sight. */
export function scopeControls(view = {}) {
  const bounded = (value, fallback, min, max) => Number.isFinite(value) ? Math.max(min,Math.min(max,value)) : fallback;
  return { sensitivity:bounded(view.scopeSensitivity,.5,.1,2), smoothing:bounded(view.scopeSmoothing,.12,0,.3),
    distance:bounded(view.scopeDistance,SCOPE_FOCUS.defaultDistance,SCOPE_FOCUS.minDistance,SCOPE_FOCUS.maxDistance) };
}

export function scopeAngleDelta(from, to) {
  return Math.atan2(Math.sin(to-from),Math.cos(to-from));
}

/** Exact response to a held target. The linear portion bounds a large stick
 * turn; the exponential tail removes a hard stop. Subdividing a frame gives
 * the same result, including a crossing of the +/-pi boundary. */
export function followScopeAngle(current, target, seconds, sensitivity = 1, smoothing = .12) {
  const delta=scopeAngleDelta(current,target), distance=Math.abs(delta), dt=Math.max(0,Number.isFinite(seconds)?seconds:0);
  const rate=Math.PI*2*Math.max(.1,Math.min(2,sensitivity)), tau=Math.max(0,smoothing)/Math.max(.1,sensitivity);
  if (!distance || !dt) return current;
  const linearTime=tau ? Math.max(0,(distance-rate*tau)/rate) : Infinity;
  const step=dt<=linearTime ? Math.min(distance,rate*dt) : distance-(distance-rate*linearTime)*Math.exp(-(dt-linearTime)/tau);
  return current+Math.sign(delta)*step;
}

/** Clip a requested sight ray to real district ground without changing its
 * bearing. The caller retains requestedReach, so turning inland restores it. */
export function scopeRayTarget(origin, bearing, requestedReach, world) {
  const dx=Math.cos(bearing),dy=Math.sin(bearing),requested=Math.max(0,requestedReach);
  const width=world.width,height=world.height,inset=Math.min(1,width/2,height/2);
  const xLimit=dx>1e-10?(width-inset-origin.x)/dx:dx< -1e-10?(inset-origin.x)/dx:Infinity;
  const yLimit=dy>1e-10?(height-inset-origin.y)/dy:dy< -1e-10?(inset-origin.y)/dy:Infinity;
  const reach=Math.min(requested,Math.max(0,xLimit),Math.max(0,yLimit));
  return {x:origin.x+dx*reach,y:origin.y+dy*reach,reach,requestedReach:requested};
}
