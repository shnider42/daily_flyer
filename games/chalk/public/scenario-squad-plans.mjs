// Small, private squad preferences for Random Operations navigation. These are
// route tie-breakers, not personalities, orders, waypoints or enemy knowledge.
// The navigator owns retained paths and supplies only already-known geometry
// and observed hazard values. Individual tactics keep control of cover/fire.

export const SCENARIO_ROUTE_APPROACHES = Object.freeze({ direct: 'Direct', cautious: 'Cautious', wide: 'Wide' });
export const SCENARIO_SQUAD_ROUTE_LIMITS = Object.freeze({ profiles: 64, maxMultiplier: 1.25 });

const profiles = new WeakMap();
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const strategies = ['direct', 'cautious', 'wide'];
const tuning = Object.freeze({
  direct: Object.freeze({ side: 0, cover: 0, hazard: .08, caution: .15, maxMultiplier: 1.08 }),
  cautious: Object.freeze({ side: .08, cover: .11, hazard: .14, caution: .85, maxMultiplier: 1.25 }),
  wide: Object.freeze({ side: .21, cover: .025, hazard: .10, caution: .35, maxMultiplier: 1.25 }),
});
const neutral = Object.freeze({ squadId: '', variationSeed: 0, strategy: 'direct', sideBias: 0, caution: 0, maxMultiplier: 1 });

function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  // Mix the low bits: sequential reserve/team IDs should not create a period
  // which accidentally gives every initial group the same approach.
  value ^= value >>> 16; value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15; value = Math.imul(value, 0x846ca68b);
  return (value ^ value >>> 16) >>> 0;
}
function squadKey(a) {
  if (typeof a.squadId === 'string' && a.squadId) return a.squadId;
  if (a.kind === 'tank' || a.kind === 'apc') return `${a.faction}:armor:${a.id}`;
  return a.independent ? `${a.faction}:field:${Math.floor(finite(a.slot) / 3)}` : `${a.faction}:main`;
}
function squadIndex(a, id) {
  if (Number.isFinite(a.squadIndex)) return Math.max(0, Math.floor(a.squadIndex));
  const field = id.match(/:field:(\d+)$/);
  if (field) return Number(field[1]) + 1;
  return id.endsWith(':main') ? 0 : hash(id) % 18 + 1;
}

/** One stable value per squad and round. Respawn, controller changes, damage,
 * new terrain breaches and incoming sightings cannot reshuffle the profile.
 * Nothing is attached to an actor or public state; serialize only an approved
 * own-side strategy label if the UI needs one. */
export function scenarioRouteProfile(s, a) {
  if (!s || typeof s !== 'object' || !a || !['blue', 'red'].includes(a.faction)) return neutral;
  const seed = finite(s.seed, finite(s.scenarioConfig?.seed)) >>> 0;
  const mapSeed = finite(s.scenarioConfig?.mapSeed, seed) >>> 0;
  const signature = `${seed}:${mapSeed}`;
  let cache = profiles.get(s);
  if (!cache || cache.signature !== signature) {
    cache = { signature, squads: new Map() }; profiles.set(s, cache);
  }
  const id = squadKey(a), key = `${a.faction}:${id}`;
  let profile = cache.squads.get(key);
  if (!profile) {
    const factionSeed = hash(`${signature}:${a.faction}`), index = squadIndex(a, id);
    const strategy = strategies[(factionSeed % strategies.length + index) % strategies.length];
    const side = factionSeed & 1 ? 1 : -1, rules = tuning[strategy];
    profile = Object.freeze({ squadId: id, variationSeed: hash(`${signature}:${id}`), strategy,
      sideBias: strategy === 'direct' ? 0 : strategy === 'wide' ? side : -side,
      caution: rules.caution, maxMultiplier: rules.maxMultiplier });
    cache.squads.set(key, profile);
    while (cache.squads.size > SCENARIO_SQUAD_ROUTE_LIMITS.profiles) cache.squads.delete(cache.squads.keys().next().value);
  }
  return profile;
}

/** Pure, bounded edge multiplier; never changes endpoints or invents a detour.
 * A completed shortest weighted route is at most maxMultiplier times the
 * shortest geometric route, because every edge stays in [1,maxMultiplier].
 * The navigation scheduler may spread that search across simulation steps.
 *
 * from/goal must remain the captured route frame, not the actor's moving pose.
 * cover is optional known wall-proximity (0..1), not a guarantee of protection.
 * hazard is the observer's bounded witnessed-danger cost (0..3). No enemy
 * actor or shared private contact is accepted here. Exact/tactical/urgent
 * routes bypass preferences in the caller.
 */
export function scenarioRoutePreferenceCost(profile, from, goal, sample, known = {}) {
  if (!profile || !point(from) || !point(goal) || !point(sample)) return 1;
  const rules = tuning[profile.strategy] || tuning.direct;
  const maximum = clamp(finite(profile.maxMultiplier, rules.maxMultiplier), 1, SCENARIO_SQUAD_ROUTE_LIMITS.maxMultiplier);
  if (maximum === 1) return 1;
  const dx = goal.x - from.x, dy = goal.y - from.y, length2 = dx * dx + dy * dy;
  if (length2 < 1) return 1;
  const along = ((sample.x - from.x) * dx + (sample.y - from.y) * dy) / length2;
  // Fade preference near both endpoints. A route can approach an interaction
  // directly and need not walk a decorative loop to satisfy a side preference.
  const window = clamp(Math.min(along * 4, (1 - along) * 4), 0, 1);
  if (!window) return 1;
  let penalty = 0;
  if (rules.side && length2 >= 160 * 160) {
    const length = Math.sqrt(length2), variation = .9 + (finite(profile.variationSeed) % 21) / 100;
    const width = clamp(length * (profile.strategy === 'wide' ? .13 : .10), 64, 220) * variation;
    const side = clamp(finite(profile.sideBias), -1, 1);
    const signed = side * (dx * (sample.y - from.y) - dy * (sample.x - from.x)) / (length * width);
    penalty += rules.side * (1 - clamp(signed, -1, 1)) / 2;
  }
  penalty += rules.cover * (1 - clamp(finite(known.cover), 0, 1));
  penalty += rules.hazard * clamp(finite(known.hazard), 0, 3) / 3;
  return 1 + Math.min(maximum - 1, Math.max(0, penalty * window));
}
