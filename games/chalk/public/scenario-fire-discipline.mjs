// Stable individual differences and local civilian recognition. Neither uses
// the combat RNG nor learns facts from the spectator's omniscient view.
const profiles = new WeakMap(), attention = new WeakMap();
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function sample(actor, seed, salt) {
  let h = (Number(seed) >>> 0) ^ salt;
  for (const c of `${actor.id}:${actor.faction || ''}:${actor.life || 0}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export function scenarioDisciplineProfile(actor, seed) {
  const old = profiles.get(actor);
  const actualSeed = seed == null ? old?.seed || 0 : Number(seed) >>> 0;
  if (old?.seed === actualSeed && old.life === actor.life) return old.profile;
  const n = salt => sample(actor, actualSeed, salt);
  const profile = Object.freeze({ reaction: .28 + n(313) * .42, recovery: .9 + n(911) * .22,
    burst: .82 + n(1597) * .34, settle: .84 + n(1999) * .3,
    spread: .9 + n(2791) * .32, recognition: .07 + n(3733) * .15,
    scan: .15 + n(4513) * .12 });
  profiles.set(actor, { seed: actualSeed, life: actor.life, profile });
  return profile;
}
function crossesLane(a, target, civilian) {
  const dx = target.x - a.x, dy = target.y - a.y, length = dx * dx + dy * dy;
  if (length < 1) return false;
  const t = ((civilian.x - a.x) * dx + (civilian.y - a.y) * dy) / length;
  return t > 0 && t < 1.08 && Math.hypot(civilian.x - a.x - dx * t, civilian.y - a.y - dy * t) < (civilian.radius || 11) + 13;
}
/** An already-fired round cannot be recalled. Newly crossing people take a
 * small bounded recognition interval; once recognized, the shooter holds fire
 * until the observed lane clears. Hidden people never supply a warning. */
export function scenarioCivilianFireClear(actor, target, { time = 0, seed, civilians = [], canSee = () => false } = {}) {
  if (!target || actor.human) return true;
  const profile = scenarioDisciplineProfile(actor, seed);
  let p = attention.get(actor);
  if (!p || p.life !== actor.life) { p = { life: actor.life, nextScan: -Infinity, seen: [], crossing: null, recognizedAt: Infinity, holdUntil: 0 }; attention.set(actor, p); }
  if (time >= p.nextScan) {
    p.seen = civilians.filter(c => c.alive && c.active !== false && Math.hypot(c.x - actor.x, c.y - actor.y) < 740 && canSee(c))
      .map(c => ({ id: c.id, x: c.x, y: c.y, radius: c.radius }));
    p.nextScan = time + profile.scan;
  }
  const crossing = p.seen.find(c => crossesLane(actor, target, c));
  if (!crossing) { p.crossing = null; p.recognizedAt = Infinity; return time >= p.holdUntil; }
  if (p.crossing !== crossing.id) {
    p.crossing = crossing.id;
    p.recognizedAt = time + profile.recognition + clamp(actor.suppression || 0, 0, 1) * .12;
  }
  if (time < p.recognizedAt) return time >= p.holdUntil;
  p.holdUntil = time + .14;
  return false;
}
