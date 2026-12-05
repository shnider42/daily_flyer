/**
 * Authored range-target responses. The drive, punch and resistance values below
 * are game tuning, not measured ammunition energy, armor ratings, or penetration
 * predictions. Only the existing simulated projectile speed/incidence is shared
 * with flight. Each shotgun contact represents one pellet, never the whole load.
 */
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const bounded = (value, fallback = 0) => clamp(finite(value, fallback), 0, 1);
const freeze = value => Object.freeze(value);

export const MAX_TARGET_HOLES = 64;
export const STEEL_THICKNESSES = freeze([3, 8, 16]);
export const STEEL_GRADES = freeze([
  freeze({ id: 'mild', label: 'Mild steel' }),
  freeze({ id: 'hardened', label: 'Hardened steel' }),
]);

export const TARGET_TYPES = freeze([
  freeze({ id: 'paper', label: 'Paper bullseye', material: 'paper', count: 1, description: 'Small punctures, broad tears and a readable record of every hit.' }),
  freeze({ id: 'steel', label: 'Steel plates', material: 'steel', count: 5, description: 'Change plate thickness and grade. Light strikes ring; stronger strikes dent or punch through.' }),
  freeze({ id: 'bottles', label: 'Glass bottles', material: 'glass', count: 7, description: 'Light strikes can crack the glass; stronger hits scatter the bottle.' }),
  freeze({ id: 'cardboard', label: 'Cardboard silhouette', material: 'cardboard', count: 1, description: 'Scored cardboard with punctures, torn edges and accumulating damage.' }),
  freeze({ id: 'cans', label: 'Tin cans', material: 'tin', count: 5, description: 'Hollow metallic plinks, dents and holes; heavy hits tear the can apart.' }),
  freeze({ id: 'clays', label: 'Clay discs', material: 'ceramic', count: 5, description: 'Brittle discs chip, crack and break into fragments.' }),
  freeze({ id: 'wood', label: 'Wooden boards', material: 'wood', count: 3, description: 'Shallow marks become splinters, punctures and broken boards as impact strength rises.' }),
  freeze({ id: 'concrete', label: 'Concrete blocks', material: 'concrete', count: 3, description: 'Dusty chips and craters deepen into cracks and broken blocks.' }),
  freeze({ id: 'jugs', label: 'Water jugs', material: 'water', count: 3, description: 'Small punctures leak; stronger impacts rupture the jug with a broad spray.' }),
]);
const definitions = new Map(TARGET_TYPES.map(definition => [definition.id, definition]));
export const getTargetDefinition = id => definitions.get(id) || TARGET_TYPES[0];

// Relative drive and punch are deliberately separate: a broad, soft round ball
// can transfer a strong impulse without behaving like a fast rifle projectile.
export const PROJECTILE_PROFILES = freeze(Object.fromEntries(Object.entries({
  'red-ryder': { family: 'bb', drive: .006, punch: .015, diameter: .0045, speed: 105 },
  'ruger-1022': { family: 'rimfire', drive: .16, punch: .55, diameter: .0056, speed: 325 },
  cz457: { family: 'rimfire', drive: .17, punch: .57, diameter: .0056, speed: 330 },
  glock17: { family: 'pistol', drive: .52, punch: .95, diameter: .009, speed: 350 },
  m1911: { family: 'pistol', drive: .55, punch: .78, diameter: .0115, speed: 255 },
  glock22: { family: 'pistol', drive: .62, punch: 1.02, diameter: .0102, speed: 315 },
  remington700: { family: 'rifle', drive: 3.25, punch: 5.2, diameter: .0078, speed: 790 },
  akm: { family: 'rifle', drive: 2.15, punch: 3.8, diameter: .0079, speed: 700 },
  mp5: { family: 'pistol', drive: .64, punch: 1.15, diameter: .009, speed: 400 },
  fal: { family: 'rifle', drive: 3.35, punch: 5.25, diameter: .0078, speed: 830 },
  trg42: { family: 'magnum-rifle', drive: 6.8, punch: 8.8, diameter: .0086, speed: 880 },
  marlin1895: { family: 'large-bore', drive: 3.6, punch: 2.0, diameter: .0116, speed: 580 },
  winchester94: { family: 'rifle', drive: 2.1, punch: 3.8, diameter: .0078, speed: 660 },
  garand: { family: 'rifle', drive: 3.5, punch: 5.5, diameter: .0078, speed: 805 },
  mosin: { family: 'rifle', drive: 3.65, punch: 5.7, diameter: .0079, speed: 810 },
  // The .55 Boys bore is only moderately larger than .50 BMG. These separate
  // plate-tear values are authored damage silhouettes, not bore measurements
  // or a claim that either cartridge makes a fixed-size hole in real armor.
  barrett: { family: 'heavy', drive: 18, punch: 25, diameter: .0127, speed: 850, plateTear: .26 },
  boys: { family: 'heavy', drive: 22, punch: 28, diameter: .014, speed: 750, plateTear: .80 },
  m249: { family: 'rifle', drive: 1.75, punch: 4, diameter: .0057, speed: 900 },
  'brown-bess': { family: 'round-ball', drive: 2.3, punch: 1.35, diameter: .0185, speed: 390 },
  remington870: { family: 'pellet', drive: .14, punch: .30, diameter: .0083, speed: 370 },
  'lahti-l39': { family: 'heavy-cannon', drive: 38, punch: 45, diameter: .020, speed: 790, plateTear: .92 },
  xm109: { family: 'heavy-cannon', drive: 44, punch: 32, diameter: .025, speed: 425, plateTear: 1 },
  'kestrel-coil': { family: 'induction', drive: 8.5, punch: 18, diameter: .009, speed: 1250, plateTear: .06 },
  'helios-plasma': { family: 'thermal', drive: 4.8, punch: .30, diameter: .018, speed: 210 },
  'vesper-sonic': { family: 'resonance', drive: 6.2, punch: .04, diameter: .032, speed: 340 },
}).map(([id, value]) => [id, freeze(value)])));
const generic = freeze({ family: 'projectile', drive: .5, punch: .8, diameter: .008, speed: 400 });
const aliases = freeze({ bottles: 'glass', cans: 'tin', clays: 'ceramic', jugs: 'water' });
const materials = new Set(['paper', 'cardboard', 'steel', 'glass', 'tin', 'ceramic', 'wood', 'concrete', 'water', 'earth']);

export function createTargetDamage() {
  return { integrity: 1, hits: 0, holes: [], scuffs: 0, dents: 0, cracks: 0, leaks: 0, perforations: 0, lastOutcome: null, destroyed: false };
}

export function pointInTargetHole(state, x, y) {
  if (state?.destroyed) return true;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const holes = Array.isArray(state?.holes) ? state.holes : [];
  for (let index = 0; index < Math.min(holes.length, MAX_TARGET_HOLES); index++) {
    const hole = holes[index];
    const radius = finite(hole.radius);
    if (radius > 0 && Math.hypot(x - finite(hole.x), y - finite(hole.y)) < radius) return true;
  }
  return false;
}

function projectileProfile(weapon) {
  if (PROJECTILE_PROFILES[weapon?.id]) return PROJECTILE_PROFILES[weapon.id];
  if (finite(weapon?.pellets, 1) > 1) return PROJECTILE_PROFILES.remington870;
  if (weapon?.feed === 'reservoir') return PROJECTILE_PROFILES['red-ryder'];
  if (weapon?.action === 'muzzle') return PROJECTILE_PROFILES['brown-bess'];
  return generic;
}

function impactKinematics(weapon, profile, context) {
  const reference = Math.max(1, finite(weapon?.velocity, profile.speed));
  const supplied = context.velocity;
  const validVelocity = supplied && ['x', 'y', 'z'].every(key => Number.isFinite(supplied[key]));
  const speed = supplied ? validVelocity ? Math.hypot(supplied.x, supplied.y, supplied.z) : 0 : reference;
  const speedRatio = clamp(speed / reference, 0, 1.25);
  const normal = context.normal;
  let incidence = 1;
  if (validVelocity && normal && ['x', 'y', 'z'].every(key => Number.isFinite(normal[key]))) {
    const length = Math.hypot(normal.x, normal.y, normal.z);
    if (length > 1e-8 && speed > 1e-8) incidence = clamp(Math.abs(supplied.x * normal.x + supplied.y * normal.y + supplied.z * normal.z) / (speed * length), 0, 1);
  }
  return { speed, speedRatio, incidence, drive: profile.drive * speedRatio ** 2 * (.18 + .82 * incidence), punch: profile.punch * speedRatio ** 2 * incidence ** 1.6 };
}

/** Pure response calculation. Supply localX/localY when a contact was resolved. */
export function resolveTargetImpact(weapon = {}, targetSpec = {}, context = {}, state = createTargetDamage()) {
  const requestedMaterial = aliases[targetSpec.material] || targetSpec.material;
  const material = materials.has(requestedMaterial) ? requestedMaterial : 'earth';
  const profile = projectileProfile(weapon), motion = impactKinematics(weapon, profile, context);
  const integrity = bounded(state?.integrity, 1), drive = motion.drive, punch = motion.punch;
  const width = clamp(finite(targetSpec.width, 1), .04, 5), height = clamp(finite(targetSpec.height, 1), .04, 5);
  const maxRadius = Math.min(.085, width * .22, height * .22);
  const thicknessMm = material === 'steel' ? clamp(finite(targetSpec.thicknessMm, 8), 1, 40) : clamp(finite(targetSpec.thicknessMm, material === 'wood' ? 25 : material === 'concrete' ? 100 : 1), .1, 400);
  const grade = targetSpec.grade === 'mild' ? 'mild' : 'hardened';
  const strength = drive > 1e-9 ? bounded(.045 + Math.log1p(drive * 5) / Math.log(111) * .955) : 0;
  const response = {
    weaponId: typeof weapon.id === 'string' ? weapon.id : null,
    effectKind: ({coil:'coil',plasma:'plasma',sonic:'resonance'})[weapon.energyMode] || ({induction:'coil',thermal:'plasma',resonance:'resonance'})[profile.family] || 'ballistic',
    material, outcome: 'thud', strength, damage: 0, remainingIntegrity: integrity,
    holeRadius: 0, tearRadius: 0, tearStrength: 0, ring: 0, debris: 0, impulse: bounded(Math.sqrt(drive) * .2), retainedImpulse: 0,
    perforated: false, destroyed: false, contact: drive > 1e-9,
    projectileFamily: profile.family, impactSpeed: motion.speed, speedRatio: motion.speedRatio,
    incidence: motion.incidence, thicknessMm, grade: material === 'steel' ? grade : null,
    heat: 0, resonance: 0, shock: 0, fragmentation: 0,
  };
  const localX = context.localX ?? context.point?.x, localY = context.localY ?? context.point?.y;
  if (state?.destroyed || integrity === 0 || pointInTargetHole(state, localX, localY)) {
    return { ...response, outcome: 'pass-through', strength: 0, impulse: 0, retainedImpulse: 0, contact: false, destroyed: Boolean(state?.destroyed || integrity === 0) };
  }
  if (!response.contact) return response;
  const hole = (scale, extra = 0) => clamp(profile.diameter * .5 * scale + extra, Math.min(.0012, maxRadius), maxRadius);
  const makeHole = (radius, outcome = 'perforate') => { response.outcome = outcome; response.perforated = true; response.holeRadius = radius; };

  switch (material) {
    case 'paper':
    case 'cardboard': {
      const cardboard = material === 'cardboard';
      if (drive < (cardboard ? .0018 : .00055)) { response.debris = .025; break; }
      makeHole(hole((cardboard ? 1.12 : 1.20) + Math.sqrt(drive) * (cardboard ? .48 : .62)), strength > .47 || profile.diameter > .013 ? 'tear' : 'puncture');
      response.damage = 1 / MAX_TARGET_HOLES + response.holeRadius * (cardboard ? 1.2 : 1.4) + strength * (cardboard ? .025 : .02);
      response.debris = bounded(.06 + strength * .65);
      response.impulse = bounded(Math.sqrt(drive) * .18);
      break;
    }
    case 'steel': {
      const resistance = .84 * thicknessMm ** 1.35 * (grade === 'hardened' ? 1.65 : 1);
      const ratio = punch / resistance;
      response.retainedImpulse = response.impulse;
      response.impulse = bounded(response.impulse * (8 / thicknessMm) ** .65);
      if (ratio >= 1) {
        const tearing = bounded(profile.plateTear);
        makeHole(hole((1.2 + .42 * Math.sqrt(Math.min(ratio, 8))) * (1 + tearing * .35)));
        response.tearStrength = bounded(.18 + strength * .22 + tearing * .6);
        response.tearRadius = Math.min(maxRadius * 1.6, response.holeRadius * (1.25 + tearing * .85));
        response.damage = .04 + response.holeRadius * .8 + strength * .03;
        response.ring = .13 + integrity * .22;
        response.debris = bounded(.35 + strength * .5);
        response.impulse *= .62;
        // Through-shots leave some of their motion with the departing round.
        response.retainedImpulse *= .58;
      } else if (ratio >= .20 || drive > 1 && ratio >= .09) {
        response.outcome = 'dent';
        // A succession of non-perforating strikes can dull the plate, but cannot
        // consume its resistance or turn a surface mark into a fictitious hole.
        response.damage = Math.min(Math.max(0, integrity - .45), .02 * ratio);
        response.ring = bounded((.86 - ratio * .23) * integrity);
        response.debris = bounded(.08 + strength * .42);
      } else {
        response.outcome = 'plink'; response.ring = bounded((grade === 'hardened' ? .94 : .82) * integrity);
        response.debris = bounded(strength * .14);
      }
      break;
    }
    case 'tin': {
      response.impulse = bounded(.06 + Math.sqrt(drive) * .7);
      if (drive < .003) { response.outcome = 'plink'; response.ring = .8; break; }
      if (drive >= 1) {
        response.outcome = 'split'; response.perforated = true; response.damage = 1;
        response.ring = .12; response.debris = bounded(.35 + strength * .6);
      } else if (punch >= .18) {
        makeHole(hole(1.35 + Math.sqrt(drive) * .7)); response.damage = .18 + strength * .12;
        response.ring = integrity * .42; response.debris = .12 + strength * .3;
      } else {
        response.outcome = 'dent'; response.damage = .075 + drive * .15;
        response.ring = integrity * .65; response.debris = .025;
      }
      break;
    }
    case 'glass': {
      response.damage = drive >= .06 ? 1 : bounded(.20 + Math.sqrt(drive) * 1.9);
      response.outcome = response.damage >= integrity ? 'shatter' : 'crack';
      response.debris = response.outcome === 'shatter' ? bounded(.35 + strength * .65) : .06 + strength * .2;
      response.ring = response.outcome === 'shatter' ? .08 : .25;
      response.impulse = bounded(.03 + Math.sqrt(drive) * .55);
      break;
    }
    case 'ceramic': {
      if (drive < .004) { response.outcome = 'chip'; response.damage = drive * 8; response.debris = .03; }
      else { response.damage = drive >= .025 ? 1 : bounded(.24 + Math.sqrt(drive) * 1.8); response.outcome = response.damage >= integrity ? 'shatter' : 'crack'; response.debris = response.outcome === 'shatter' ? bounded(.3 + strength * .7) : .13; }
      response.ring = response.outcome === 'shatter' ? .04 : .13;
      response.impulse = bounded(.04 + Math.sqrt(drive) * .5);
      break;
    }
    case 'wood': {
      const resistance = .55 * (thicknessMm / 25) ** 1.1;
      if (drive < .025) { response.debris = .025; break; }
      if (drive >= 12 && punch >= resistance) { response.outcome = 'split'; response.damage = 1; response.perforated = true; response.debris = 1; }
      else if (punch >= resistance) {
        makeHole(hole(1.7 + Math.sqrt(drive) * .45));
        response.damage = Math.max(1 / MAX_TARGET_HOLES, .05 * drive ** .75 + response.holeRadius * 1.3);
        response.debris = bounded(.15 + strength * .75);
      } else { response.outcome = 'chip'; response.damage = Math.min(.1, .025 * drive ** .8); response.debris = bounded(.08 + strength * .4); }
      break;
    }
    case 'concrete': {
      if (drive < .05) { response.debris = .03; break; }
      response.damage = bounded(.055 * drive ** .9 / (thicknessMm / 100) ** .8);
      response.outcome = drive < 1.4 ? 'chip' : 'crack';
      response.debris = bounded(.10 + strength * .85);
      response.impulse *= .20;
      break;
    }
    case 'water': {
      response.impulse = bounded(.04 + Math.sqrt(drive) * .65);
      if (drive < .0015) break;
      if (drive >= .23) { response.outcome = 'burst'; response.damage = 1; response.perforated = true; response.debris = bounded(.3 + strength * .7); }
      else { makeHole(hole(1.05), 'leak'); response.damage = .08 + Math.min(.12, drive * .4); response.debris = .08 + strength * .18; }
      break;
    }
    default: response.debris = bounded(.06 + strength * .7); break;
  }

  // Original fictional responses deliberately have different contact behavior.
  // Plasma leaves heat damage; resonance transfers a broad impulse without
  // borrowing a rifle's penetration. Neither represents real weapon physics.
  if (response.effectKind === 'plasma') {
    const thermal = bounded(strength * (.35 + .65 * motion.speedRatio));
    response.heat = thermal;
    response.ring *= .35;
    if (['paper','cardboard'].includes(material)) {
      makeHole(hole(2.7 + thermal * 3.4), 'char');
      response.damage = .12 + thermal * .40; response.debris = .22 + thermal * .42;
    } else if (material === 'wood') {
      response.outcome = 'scorch'; response.perforated = false; response.holeRadius = 0;
      response.damage = .09 + thermal * .25; response.debris = .20 + thermal * .35;
    } else if (material === 'steel') {
      response.outcome = 'scorch'; response.perforated = false; response.holeRadius = response.tearRadius = 0;
      response.damage = Math.min(Math.max(0, integrity - .45), .025 * thermal);
      response.debris = .20 + thermal * .50; response.impulse *= .35; response.retainedImpulse *= .35;
    } else if (material === 'water') {
      response.outcome = 'steam'; response.damage = .40 + thermal * .60;
      response.debris = .40 + thermal * .60; response.perforated = true;
    } else if (material === 'concrete') {
      response.outcome = 'spall'; response.damage = .08 + thermal * .30; response.debris = .35 + thermal * .55;
    }
  } else if (response.effectKind === 'resonance') {
    const resonance = bounded(strength * (.30 + .70 * motion.speedRatio));
    response.resonance = resonance; response.shock = resonance;
    response.impulse = bounded(Math.sqrt(drive) * .40); response.retainedImpulse = response.impulse;
    if (material === 'steel') {
      response.outcome = 'resonate'; response.perforated = false; response.holeRadius = response.tearRadius = 0;
      response.damage = Math.min(Math.max(0, integrity - .45), .012 * resonance);
      response.ring = bounded(.65 + resonance * .35); response.debris = .03 + resonance * .12;
    } else if (['glass','ceramic'].includes(material)) {
      response.damage = .50 + resonance * .50; response.outcome = response.damage >= integrity ? 'shatter' : 'crack';
      response.debris = .60 + resonance * .40;
    } else if (material === 'concrete' || material === 'wood') {
      response.outcome = 'fracture'; response.damage = .18 + resonance * .42;
      response.perforated = false; response.holeRadius = 0; response.debris = .35 + resonance * .60;
    } else if (['paper','cardboard'].includes(material)) {
      makeHole(hole(2.8 + resonance * 2.4), 'tear'); response.damage = .13 + resonance * .25;
    } else if (material === 'tin') {
      response.outcome = 'crumple'; response.perforated = false; response.holeRadius = 0;
      response.damage = .35 + resonance * .50; response.debris = .12 + resonance * .32;
    }
  } else if (response.effectKind === 'coil') {
    response.heat = bounded(strength * (['steel','tin'].includes(material) ? .35 : .12));
  }
  response.shock = Math.max(response.shock, bounded(Math.sqrt(drive) * .12));
  response.damage = Math.min(integrity, bounded(response.damage));
  response.remainingIntegrity = Math.max(0, integrity - response.damage);
  if (response.perforated && response.holeRadius > 0 && (state?.holes?.length || 0) >= MAX_TARGET_HOLES) response.remainingIntegrity = 0;
  response.destroyed = response.remainingIntegrity <= 1e-8;
  if (response.destroyed) {
    response.remainingIntegrity = 0; response.damage = integrity;
    if (material === 'paper' || material === 'cardboard') response.outcome = 'tear';
    if (material === 'tin' || material === 'wood') response.outcome = 'split';
    if (material === 'glass' || material === 'ceramic' || material === 'concrete') response.outcome = 'shatter';
    if (material === 'water') response.outcome = response.effectKind === 'plasma' ? 'steam' : 'burst';
    response.ring *= .3;
  } else if (material === 'steel' || material === 'tin') response.ring *= .55 + response.remainingIntegrity * .45;
  response.fragmentation = bounded(response.debris * (response.destroyed ? 1 : .50 + strength * .50));
  if (material !== 'steel') response.retainedImpulse = response.impulse;
  for (const key of ['strength', 'damage', 'remainingIntegrity', 'ring', 'debris', 'impulse', 'retainedImpulse', 'tearStrength', 'heat', 'resonance', 'shock', 'fragmentation']) response[key] = bounded(response[key]);
  return response;
}

/** Commit one real contact. Existing openings never add damage or hit counts. */
export function applyTargetDamage(state, response, point = {}) {
  if (!state || !response || response.contact === false || state.destroyed) return state;
  const x = clamp(finite(point.x), -5, 5), y = clamp(finite(point.y), -5, 5);
  if (pointInTargetHole(state, x, y)) return state;
  if (!Array.isArray(state.holes)) state.holes = [];
  const increment = name => { state[name] = Math.min(1e6, Math.max(0, finite(state[name])) + 1); };
  state.integrity = Math.min(bounded(state.integrity, 1), bounded(response.remainingIntegrity, 1));
  state.destroyed = Boolean(response.destroyed || state.integrity <= 1e-8);
  increment('hits'); state.lastOutcome = response.outcome;
  if (['plink', 'thud', 'chip'].includes(response.outcome)) increment('scuffs');
  if (response.outcome === 'dent') increment('dents');
  if (response.outcome === 'crack') increment('cracks');
  if (response.outcome === 'leak') increment('leaks');
  if (response.perforated) increment('perforations');
  const radius = clamp(finite(response.holeRadius), 0, .085);
  if (response.perforated && radius > 0 && !state.destroyed) {
    // Keep the exact circle union used by the cutout artwork. Remove circles
    // fully swallowed by the new opening; partial overlaps remain exact rather
    // than adding an invisible pass-through region around an enclosing circle.
    state.holes = state.holes.filter(hole => Math.hypot(x - hole.x, y - hole.y) + hole.radius > radius);
    if (state.holes.length < MAX_TARGET_HOLES) state.holes.push({ x, y, radius });
    else { state.integrity = 0; state.destroyed = true; }
  }
  if (state.destroyed) state.integrity = 0;
  return state;
}
