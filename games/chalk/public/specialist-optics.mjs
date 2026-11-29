// Fictional gameplay optics. This module is dependency-free so authoritative
// sight, prediction and presentation use the same bounded magnification modes.
export const SCOPE_ZOOMS = Object.freeze([2, 4, 6]);
// Focus is held for one scope session; changing magnification cannot switch
// to a different patch of ground. Distances are fictional world units.
export const SCOPE_FOCUS = Object.freeze({ defaultDistance:600, minDistance:64, maxDistance:1100 });
const profiles = Object.freeze({
  2: Object.freeze({ zoom: 2, visionRange: 850, nightRange: 650, halfAngle: .32,
    cameraMagnification: 2 }),
  4: Object.freeze({ zoom: 4, visionRange: 1000, nightRange: 730, halfAngle: .23,
    cameraMagnification: 4 }),
  6: Object.freeze({ zoom: 6, visionRange: 1120, nightRange: 800, halfAngle: .16,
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
