// Shared physical flight and impact rules. Sight and AI engagement are separate.
import { ballisticProfile } from './combat-profiles.mjs';

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Apply backpressure before spending ammunition; never delete older live rounds.
export const MAX_ACTIVE_PROJECTILES = 2048;
export function canSpawnProjectile(state) {
  return (state.bullets?.length || 0) < MAX_ACTIVE_PROJECTILES;
}

export function infantryBallistics(weapon, role = null) {
  const id = typeof role === 'string' ? role : role?.id || role?.role;
  return ballisticProfile(id === 'night' ? 'compact' : id === 'heavy' ? 'assault' : weapon);
}

export function weaponEngagementRange(kit) {
  return Math.max(0, finite(kit?.engagementRange, finite(kit?.range, 600)));
}

export function projectileFlightFields(profile) {
  return { maxRange: profile.range, damageFalloffStart: profile.effectiveRange ?? profile.range,
    minDamageScale: profile.minDamageScale ?? 1, travelled: 0 };
}

const publicFlightKeys = Object.freeze(['id','x','y','px','py','vx','vy','angle','team','faction','weapon','ammoType','caliber','blastRadius']);
const sourceKeys = Object.freeze(['owner','actorId','sourceActorId','sourceId']);
/** A packet carries a seen flight segment, never authority-only hit bookkeeping
 * or the flight age/distance needed to reconstruct an unseen firing position.
 * Playable squad rounds may retain their own ballistic data for compatibility.
 * Independent allied NPCs are not owned: their shots still require real sight.
 */
export function publicProjectileView(projectile, { owned = false, visible = false, knownSourceIds = null } = {}) {
  if (!projectile || !owned && !visible) return null;
  const out = owned ? { ...projectile } : Object.fromEntries(publicFlightKeys
    .filter(key => projectile[key] !== undefined).map(key => [key, projectile[key]]));
  if (!owned) {
    for (const key of sourceKeys) if (projectile[key] != null && knownSourceIds?.has?.(projectile[key])) out[key] = projectile[key];
    // Rendering needs at most a 45-unit streak. Do not transmit a much longer
    // prior segment extending backwards outside current sight toward a muzzle.
    const dx = out.x - out.px, dy = out.y - out.py, length = Math.hypot(dx, dy);
    if (length > 48) { out.px = out.x - dx / length * 48; out.py = out.y - dy / length * 48; }
  }
  delete out.nearPassIds; delete out.targetId; delete out.victimId;
  return out;
}

// Smoothstep keeps damage continuous, with no sudden drop at effective range.
export function rangeScale(distance, start, end, minimum = 1) {
  minimum = clamp(finite(minimum, 1), 0, 1);
  if (!(end > start) || distance <= start) return 1;
  const t = clamp((finite(distance) - start) / (end - start), 0, 1);
  return 1 - (1 - minimum) * t * t * (3 - 2 * t);
}

export function projectileDistance(projectile, additional = 0) {
  const previous = Number.isFinite(projectile.travelled) ? projectile.travelled
    : Number.isFinite(projectile.originX) && Number.isFinite(projectile.originY)
      ? Math.hypot(projectile.x - projectile.originX, projectile.y - projectile.originY) : 0;
  return Math.max(0, finite(previous) + Math.max(0, finite(additional)));
}

export function projectileImpact(projectile, distance = projectileDistance(projectile)) {
  const profile = ballisticProfile(projectile.weapon);
  const explosive = projectile.blastRadius > 0 || projectile.ammoType;
  const start = finite(projectile.damageFalloffStart, explosive ? Infinity : profile.effectiveRange ?? profile.range);
  const end = finite(projectile.maxRange, profile.range);
  const damageScale = rangeScale(distance, start, end,
    finite(projectile.minDamageScale, explosive ? 1 : profile.minDamageScale ?? 1));
  const penetrationScale = rangeScale(distance, finite(projectile.penetrationFalloffStart, Infinity), end,
    finite(projectile.minPenetrationScale, 1));
  return { damage: Math.max(0, finite(projectile.damage)) * damageScale,
    penetration: Number.isFinite(projectile.penetration) ? projectile.penetration * penetrationScale : projectile.penetration,
    damageScale, penetrationScale };
}

export function projectileStepTime(projectile, dt) {
  const speed = Math.hypot(projectile.vx, projectile.vy);
  if (!Number.isFinite(speed) || speed <= 0 || !Number.isFinite(projectile.ttl)) return 0;
  return Math.max(0, Math.min(dt, projectile.ttl,
    Number.isFinite(projectile.rangeRemaining) ? projectile.rangeRemaining / speed : Infinity));
}

// Authority-only near-pass bookkeeping must never leak actor IDs in snapshots.
const suppressed = new WeakMap();
export function firstProjectilePass(projectile, actorId) {
  let ids = suppressed.get(projectile);
  if (!ids) { ids = new Set(); suppressed.set(projectile, ids); }
  if (ids.has(actorId)) return false;
  ids.add(actorId); return true;
}
