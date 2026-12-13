// Local presentation of actual authoritative explosions. Cosmetic dust and
// rubble never enter gameplay smoke, damage, collision, or simulation RNG.
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const TAU = Math.PI * 2;
export const BLAST_LIMITS = Object.freeze({ active: 10, performanceActive: 6,
  smoke: 6, performanceSmoke: 3, chips: 12, performanceChips: 5,
  rubble: 18, performanceRubble: 8, rubblePerFrame: 96, performanceRubblePerFrame: 40 });

const profiles = Object.freeze({
  frag: Object.freeze({ duration: 2.4, heat: .105, smoke: 4, chips: 8, pressure: .44, weight: .78 }),
  grenade: Object.freeze({ duration: 2.7, heat: .13, smoke: 5, chips: 10, pressure: .5, weight: 1 }),
  rocket: Object.freeze({ duration: 2.9, heat: .15, smoke: 6, chips: 12, pressure: .54, weight: 1.14 }),
  'tank-cannon': Object.freeze({ duration: 3.2, heat: .18, smoke: 6, chips: 12, pressure: .62, weight: 1.5 }),
});
export function blastProfile(weapon) { return profiles[weapon] || profiles.grenade; }
export function blastStrength(view = {}) { return clamp(finite(view.blastEffects, 1), 0, 1.5); }

function hash(value) {
  let n = (finite(value) | 0) ^ 0x45d9f3b;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function stringSeed(value) {
  let seed = 2166136261;
  for (const character of String(value)) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return seed >>> 0;
}
function impactSurface(event) {
  const impact = event.impact;
  if (!impact || !['wall', 'vehicle'].includes(impact.kind) ||
      ![impact.x, impact.y, impact.normalX, impact.normalY].every(Number.isFinite) ||
      Math.hypot(impact.x - event.x, impact.y - event.y) > 180) return null;
  const length = Math.hypot(impact.normalX, impact.normalY);
  if (length < .001) return null;
  return { kind: impact.kind, material: impact.kind === 'vehicle' ? 'metal' :
    ['wood', 'timber', 'metal', 'sand', 'sandbag'].includes(impact.material) ? impact.material : 'concrete',
    x: impact.x, y: impact.y, normalX: impact.normalX / length, normalY: impact.normalY / length };
}
function createVisual(event, born) {
  const profile = blastProfile(event.weapon), radius = clamp(finite(event.radius, 76), 20, 140);
  const surface = impactSurface(event), seed = (event.id | 0) ^ Math.round(event.x * 11 + event.y * 19);
  const bearing = surface ? Math.atan2(surface.normalY, surface.normalX) : hash(seed) * TAU;
  const origin = surface ? { x: surface.x + surface.normalX, y: surface.y + surface.normalY } : { x: event.x, y: event.y };
  const smoke = Array.from({ length: profile.smoke }, (_, index) => {
    const spread = surface ? (hash(seed + index * 31) - .5) * 2.4 : index * 2.399963 + bearing;
    const angle = surface ? bearing + spread : spread, speed = 8 + hash(seed + index * 41) * 17;
    return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed,
      size: 12 + hash(seed + index * 53) * 12, delay: index * .055,
      lift: 7 + hash(seed + index * 61) * 9, phase: hash(seed + index * 67) * TAU };
  });
  const chips = Array.from({ length: surface ? profile.chips : Math.min(6, profile.chips) }, (_, index) => {
    const angle = surface ? bearing + (hash(seed + index * 73) - .5) * 2.35 : index * 2.399963 + bearing;
    const speed = (30 + hash(seed + index * 89) * 55) * profile.weight;
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      lift: 30 + hash(seed + index * 97) * 38, flight: .4 + hash(seed + index * 101) * .4,
      width: (surface?.kind === 'wall' ? 2.5 : 1.4) + hash(seed + index * 103) * 3.5,
      height: 1.4 + hash(seed + index * 107) * 2.5,
      angle: hash(seed + index * 109) * TAU, spin: (hash(seed + index * 113) - .5) * 8,
      shade: index % 3 };
  });
  return { id: event.id, actorId: event.actorId, x: event.x, y: event.y, born, duration: profile.duration,
    radius, weapon: event.weapon, profile, surface, origin, bearing, smoke, chips };
}

/** Bounded event history bridges short effects and 10 Hz co-op snapshots. */
export class BlastPresentation {
  constructor() { this.active = []; this.cursor = 0; this.scene = null; this.baseScene = null; this.lastGameTime = null; }
  clear() { this.active.length = 0; }
  update(state, view = {}, canSee = () => false) {
    const now = finite(view.time, finite(state.time)), gameTime = finite(state.time);
    const baseScene = `${state.seed}:${state.missionIndex}`, scene = `${baseScene}:${view.effectEpoch ?? ''}`;
    const rewound = this.lastGameTime !== null && gameTime < this.lastGameTime - .001;
    if (this.scene !== scene || rewound) {
      this.clear();
      if (this.baseScene !== baseScene || rewound || gameTime < .25) this.cursor = 0;
      this.baseScene = baseScene; this.scene = scene;
    }
    this.lastGameTime = gameTime;
    const events = state.soundEvents || [];
    if (view.menu || view.showMap || view.paused || view.finished || blastStrength(view) === 0 || state.status && state.status !== 'playing') {
      this.clear(); for (const event of events) this.cursor = Math.max(this.cursor, finite(event.id)); return;
    }
    this.active = this.active.filter(effect => now >= effect.born && now - effect.born < effect.duration);
    for (const event of events) {
      if (!Number.isFinite(event.id) || event.id <= this.cursor) continue;
      this.cursor = event.id;
      // The coarse position of an audible blast is not a visible detonation.
      if (event.coarse === true) continue;
      if (event.type !== 'explosion' || ![event.x, event.y].every(Number.isFinite)) continue;
      const age = gameTime - finite(event.sourceTime, finite(event.time, gameTime));
      if (age < -.05 || age > .45 || !canSee(event, event)) continue;
      // Preserve one brief detonation response when the real event arrives
      // between 10 Hz snapshots; the stale-history gate above still applies.
      this.active.push(createVisual(event, now - Math.min(Math.max(0, age), .045)));
    }
    const limit = view.quality === 'performance' ? BLAST_LIMITS.performanceActive : BLAST_LIMITS.active;
    if (this.active.length > limit) this.active.splice(0, this.active.length - limit);
  }
}

/** Analytic motion uses the seeded record, never fresh random values. */
export function sampleBlast(effect, now, view = {}) {
  const age = now - effect.born, strength = blastStrength(view), profile = effect.profile;
  if (!(age >= 0 && age < effect.duration) || !strength) return null;
  const reduced = !!view.reducedMotion, performance = view.quality === 'performance';
  const alpha = value => clamp(value * strength, 0, 1);
  const heat = !reduced && age < profile.heat ? { x: effect.x, y: effect.y,
    radius: 8 + effect.radius * .25 * Math.sqrt(age / profile.heat),
    alpha: alpha(.78 * (1 - age / profile.heat)), weight: profile.weight } : null;
  const pressure = !reduced && age < profile.pressure ? { x: effect.x, y: effect.y,
    radius: 8 + effect.radius * .9 * Math.sqrt(age / profile.pressure),
    alpha: alpha(.32 * (1 - age / profile.pressure)) } : null;
  const dustLife = Math.max(0, 1 - age / 1.25), dustRadius = effect.radius * (reduced ? .48 : .22 + Math.min(1, age / .7) * .64);
  const dust = dustLife > 0 ? { x: effect.origin.x, y: effect.origin.y, radius: dustRadius,
    angle: effect.bearing, stretch: effect.surface ? 1.25 : 1, alpha: alpha(.45 * dustLife) } : null;
  const smokeLimit = performance ? BLAST_LIMITS.performanceSmoke : BLAST_LIMITS.smoke;
  const smoke = effect.smoke.slice(0, smokeLimit).flatMap(puff => {
    const t = age - puff.delay;
    if (t < 0) return [];
    const growth = reduced ? .55 : Math.min(1, t / .8), fade = Math.pow(Math.max(0, 1 - age / effect.duration), 1.4);
    return [{ x: effect.origin.x + puff.dx * (reduced ? .15 : Math.min(t, 1.4)),
      y: effect.origin.y + puff.dy * (reduced ? .15 : Math.min(t, 1.4)) - (reduced ? 0 : puff.lift * t),
      radius: puff.size * (.55 + growth) * Math.sqrt(profile.weight),
      alpha: alpha((effect.surface?.kind === 'wall' ? .37 : .28) * Math.min(1, t * 10 + .08) * fade),
      dust: effect.surface?.kind === 'wall' }];
  });
  const chipLimit = performance ? BLAST_LIMITS.performanceChips : BLAST_LIMITS.chips;
  const chips = reduced ? [] : effect.chips.slice(0, chipLimit).map(chip => {
    const flight = Math.min(age, chip.flight), fraction = flight / chip.flight;
    const lift = Math.sin(fraction * Math.PI) * chip.lift;
    return { x: effect.origin.x + chip.vx * flight, y: effect.origin.y + chip.vy * flight - lift,
      groundY: effect.origin.y + chip.vy * flight, angle: chip.angle + chip.spin * flight,
      width: chip.width, height: chip.height, alpha: alpha(Math.min(1, Math.max(0, 1 - age / 1.6) * 1.5)),
      material: effect.surface?.material || 'earth', shade: chip.shade };
  }).filter(chip => chip.alpha > 0);
  return { heat, pressure, dust, smoke, chips };
}

const rubbleCache = new WeakMap();
/** Extra rubble belongs to an actual canonical breach, so it survives reloads
 * and co-op joins without retaining an unbounded list of cosmetic blast marks. */
export function breachRubble(opening) {
  if (!opening || !Number.isFinite(opening.width) || typeof opening.id !== 'string') return [];
  const cached = rubbleCache.get(opening); if (cached) return cached;
  const seed = stringSeed(opening.id), half = clamp(opening.width / 2, 12, 60);
  const pieces = Array.from({ length: BLAST_LIMITS.rubble }, (_, index) => {
    const edge = index < 12, side = index % 2 ? 1 : -1;
    return Object.freeze({ x: edge ? side * (half - 7 + hash(seed + index * 13) * 13) : (hash(seed + index * 13) - .5) * half,
      y: -3 + hash(seed + index * 17) * 23, angle: hash(seed + index * 19) * TAU,
      width: (edge ? 3 : 1.5) + hash(seed + index * 23) * (edge ? 5 : 2.5),
      height: 2 + hash(seed + index * 29) * 3.5, shade: index % 3 });
  });
  Object.freeze(pieces); rubbleCache.set(opening, pieces); return pieces;
}
