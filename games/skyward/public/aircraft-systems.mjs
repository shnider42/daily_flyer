import { getAircraft } from './campaign.mjs';
import { basis, orientationOf } from './orientation.mjs';

// All capacities, seeker envelopes and component effects are deliberately
// simplified game rules. They do not represent real aircraft equipment.
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const aircraftOf = value => typeof value === 'string' ? getAircraft(value) : value || getAircraft('avro504');
const distance = (a, b) => Math.hypot(finite(a.x) - finite(b.x), finite(a.y) - finite(b.y), finite(a.z) - finite(b.z));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

export const LOADOUTS = Object.freeze({
  balanced: Object.freeze({ id: 'balanced', label: 'Standard', role: 'Flexible',
    summary: 'Original stores and familiar handling. A dependable mixed sortie.' }),
  intercept: Object.freeze({ id: 'intercept', label: 'Interception', role: 'Air cover',
    summary: 'Trade bombs and some cannon ammunition for air cover and a lighter aircraft.' }),
  strike: Object.freeze({ id: 'strike', label: 'Ground support', role: 'Strike',
    summary: 'Trade some missiles for more bombs. The heavier load slows acceleration and turns.' }),
  recon: Object.freeze({ id: 'recon', label: 'Recon / endurance', role: 'Reconnaissance',
    summary: 'Reduced weapons and economical cruise for scouting or a long recovery flight.' }),
});

const CM_PROFILES = Object.freeze({
  f4: { flares: 18, chaff: 18, ecm: false },
  harrier: { flares: 24, chaff: 12, ecm: false },
  a10: { flares: 32, chaff: 20, ecm: true },
  f15: { flares: 24, chaff: 24, ecm: true },
  f16: { flares: 24, chaff: 24, ecm: true },
  f22: { flares: 20, chaff: 24, ecm: true },
  b2: { flares: 12, chaff: 28, ecm: true },
  ac130: { flares: 40, chaff: 24, ecm: true },
  mig21: { flares: 12, chaff: 12, ecm: false },
  f14: { flares: 24, chaff: 28, ecm: true },
  f18: { flares: 28, chaff: 24, ecm: true },
  sr71: { flares: 0, chaff: 20, ecm: true },
});
const NO_CM = Object.freeze({ flares: 0, chaff: 0, ecm: false });
const NO_AFTERBURNER = new Set(['a10', 'harrier', 'b2', 'b767', 'ac130']);
const COMPONENT_LABELS = Object.freeze({ engine: 'Engines', controls: 'Flight controls', radar: 'Radar', gear: 'Landing gear' });
const TIMER_LIMITS = Object.freeze({ flareCooldown: 2.5, chaffCooldown: 3.5, ecmCooldown: 22,
  flareActive: 2.2, chaffActive: 3, ecmActive: 4.5 });

export function countermeasureProfile(aircraft) {
  const a = aircraftOf(aircraft), profile = CM_PROFILES[a.id] || NO_CM;
  // Eligibility follows the equipment profile, never the radar flag. In
  // particular the gunship retains defenses without inventing a radar weapon.
  return { flares: profile.flares, chaff: profile.chaff, ecm: profile.ecm };
}

export function availableLoadouts(aircraft) {
  const a = aircraftOf(aircraft), options = [LOADOUTS.balanced];
  if (a.passenger || a.crew) return options;
  if (a.missiles > 0) options.push(LOADOUTS.intercept);
  if (a.bombs > 0 && a.missiles > 0) options.push(LOADOUTS.strike);
  if (a.jet && (a.missiles > 0 || a.id === 'sr71')) options.push(LOADOUTS.recon);
  return options;
}

export function normalizeLoadout(value, aircraft) {
  return availableLoadouts(aircraft).some(option => option.id === value) ? value : 'balanced';
}

/** Weapons only: safe to Object.assign onto a newly spawned aircraft. */
export function loadoutStores(aircraft, requested = 'balanced') {
  const a = aircraftOf(aircraft), id = normalizeLoadout(requested, a);
  const stores = { ammo: Math.max(0, Math.trunc(finite(a.gun?.ammo))),
    missiles: Math.max(0, Math.trunc(finite(a.missiles))), bombs: Math.max(0, Math.trunc(finite(a.bombs))) };
  if (id === 'intercept') {
    stores.ammo = Math.floor(stores.ammo * .75);
    stores.missiles += Math.min(2, Math.floor(stores.bombs / 2));
    stores.bombs = 0;
  } else if (id === 'strike') {
    const transferred = Math.floor(stores.missiles / 2);
    stores.missiles -= transferred; stores.bombs += transferred;
  } else if (id === 'recon') {
    stores.ammo = Math.floor(stores.ammo * .6);
    stores.missiles = Math.floor(stores.missiles / 2); stores.bombs = 0;
  }
  return stores;
}

export function createAircraftSystems(aircraft, requested = 'balanced') {
  const a = aircraftOf(aircraft), cm = countermeasureProfile(a);
  return { version: 1, loadout: normalizeLoadout(requested, a),
    components: { engine: 1, controls: 1, radar: 1, gear: 1 },
    flares: cm.flares, chaff: cm.chaff, maxFlares: cm.flares, maxChaff: cm.chaff, ecmCapable: cm.ecm,
    flareCooldown: 0, chaffCooldown: 0, ecmCooldown: 0, flareActive: 0, chaffActive: 0, ecmActive: 0,
    deploymentSequence: 0, damageSequence: 0, lastCountermeasure: null, lastDamage: null,
    energy: { engineLoad: 0, afterburner: false, heat: 0, trend: 'steady' } };
}

/** Canonicalize received state against the selected airframe's actual capacity. */
export function normalizeAircraftSystems(raw, aircraft, requested = 'balanced') {
  const a = aircraftOf(aircraft), clean = createAircraftSystems(a, raw?.loadout || requested);
  if (!raw || typeof raw !== 'object') return clean;
  for (const key of Object.keys(COMPONENT_LABELS)) clean.components[key] = clamp(finite(raw.components?.[key], 1), 0, 1);
  for (const key of ['flares', 'chaff']) clean[key] = clamp(Math.trunc(finite(raw[key], clean[key])), 0, clean[key]);
  for (const [key, limit] of Object.entries(TIMER_LIMITS)) clean[key] = clamp(finite(raw[key]), 0, limit);
  if (!clean.ecmCapable) clean.ecmActive = clean.ecmCooldown = 0;
  clean.deploymentSequence = clamp(Math.trunc(finite(raw.deploymentSequence)), 0, 1e9);
  clean.damageSequence = clamp(Math.trunc(finite(raw.damageSequence)), 0, 1e9);
  if (['flare', 'chaff', 'ecm'].includes(raw.lastCountermeasure?.type)) clean.lastCountermeasure = {
    type: raw.lastCountermeasure.type, sequence: clean.deploymentSequence,
    remaining: clamp(finite(raw.lastCountermeasure.remaining), 0, 100),
  };
  if (Object.hasOwn(COMPONENT_LABELS, raw.lastDamage?.component)) clean.lastDamage = {
    component: raw.lastDamage.component, before: clamp(finite(raw.lastDamage.before, 1), 0, 1),
    after: clamp(finite(raw.lastDamage.after, 1), 0, 1), sequence: clean.damageSequence,
  };
  clean.energy = { engineLoad: clamp(finite(raw.energy?.engineLoad), 0, 1),
    afterburner: raw.energy?.afterburner === true, heat: clamp(finite(raw.energy?.heat), 0, 1),
    trend: ['climbing', 'bleeding', 'accelerating', 'steady'].includes(raw.energy?.trend) ? raw.energy.trend : 'steady' };
  return clean;
}

function systemsFor(player, aircraft) {
  if (!player.systems || player.systems.version !== 1 || !player.systems.components) {
    player.systems = createAircraftSystems(aircraft, player.loadout);
  }
  return player.systems;
}

export function applyAircraftLoadout(player, aircraft, requested = 'balanced') {
  const a = aircraftOf(aircraft);
  player.systems = createAircraftSystems(a, requested);
  player.loadout = player.systems.loadout;
  Object.assign(player, loadoutStores(a, player.systems.loadout));
  return player.systems;
}

/** Standard handling stays neutral when healthy; afterburner adds its fuel cost. */
export function aircraftPerformance(player, aircraft) {
  const a = aircraftOf(aircraft), s = player?.systems;
  const components = s?.components || {};
  const engine = clamp(finite(components.engine, 1), 0, 1), controls = clamp(finite(components.controls, 1), 0, 1);
  const radar = clamp(finite(components.radar, 1), 0, 1), gear = clamp(finite(components.gear, 1), 0, 1);
  const id = normalizeLoadout(s?.loadout || player?.loadout, a);
  const load = id === 'intercept' ? { thrust: 1.025, handling: 1.035, maxSpeed: 1.025, fuelUse: .94 }
    : id === 'strike' ? { thrust: .92, handling: .94, maxSpeed: .96, fuelUse: 1.09 }
      : id === 'recon' ? { thrust: 1.015, handling: 1.025, maxSpeed: 1.02, fuelUse: .78 }
        : { thrust: 1, handling: 1, maxSpeed: 1, fuelUse: 1 };
  const afterburner = a.jet && !NO_AFTERBURNER.has(a.id) && player?.engine !== false && finite(player?.throttle) > .92;
  return { thrust: load.thrust * (.57 + .43 * engine), handling: load.handling * (.65 + .35 * controls),
    maxSpeed: load.maxSpeed * (.75 + .25 * engine),
    fuelUse: load.fuelUse * (1 + (1 - engine) * .35) * (afterburner ? 1.65 : 1),
    lockRate: radar <= .18 ? 0 : .35 + .65 * radar,
    radarAvailable: !!a.radar && radar > .18, gearAvailable: !!a.fixedGear || gear > .18,
    afterburner, loadout: id };
}

/** Tick once per aircraft per simulation step; it never advances flight. */
export function advanceAircraftSystems(player, aircraft, elapsed) {
  const a = aircraftOf(aircraft), s = systemsFor(player, a), dt = clamp(finite(elapsed), 0, .25);
  for (const key of Object.keys(TIMER_LIMITS)) s[key] = Math.max(0, finite(s[key]) - dt);
  const performance = aircraftPerformance(player, a), throttle = clamp(finite(player.throttle), 0, 1);
  const targetHeat = player.engine === false ? .05 : performance.afterburner ? 1 : .15 + .55 * throttle;
  const heat = finite(s.energy?.heat) + (targetHeat - finite(s.energy?.heat)) * (1 - Math.exp(-dt * .6));
  const pitch = finite(player.pitch), speed = finite(player.speed), cruise = Math.max(1, finite(a.cruise, 100));
  s.energy = { engineLoad: throttle, afterburner: performance.afterburner, heat,
    trend: pitch > .12 ? 'climbing' : speed < cruise * .7 && throttle > .7 ? 'accelerating'
      : speed < finite(a.stallSpeed, 30) * 1.3 || Math.abs(finite(player.roll)) > .85 ? 'bleeding' : 'steady' };
  return s;
}

/** Apply only after authoritative airframe damage has actually been accepted. */
export function damageAircraftSystems(player, aircraft, amount, weapon = 'gun', source = null) {
  const a = aircraftOf(aircraft), accepted = Math.max(0, finite(amount));
  if (!accepted) return null;
  const s = systemsFor(player, a), frame = basis(orientationOf(player));
  let component;
  if (source && ['x', 'y', 'z'].every(key => Number.isFinite(source[key]))) {
    const relative = { x: source.x - finite(player.x), y: source.y - finite(player.y), z: source.z - finite(player.z) };
    const size = Math.max(1, Math.hypot(relative.x, relative.y, relative.z));
    const front = dot(relative, frame.forward) / size, below = dot(relative, frame.up) / size, side = Math.abs(dot(relative, frame.right)) / size;
    component = below < -.63 && player.gear ? 'gear' : front < -.4 ? 'engine'
      : side > .55 ? 'controls' : front > .4 && a.radar ? 'radar' : 'controls';
  } else {
    const cycle = a.radar ? ['engine', 'controls', 'radar', 'gear'] : ['engine', 'controls', 'gear'];
    component = cycle[s.damageSequence % cycle.length];
  }
  if (component === 'gear' && a.fixedGear) component = 'controls';
  const before = s.components[component];
  const severity = clamp(accepted / Math.max(1, finite(a.health, 120)) * 1.5, 0, .62);
  s.components[component] = Math.max(0, finite(before, 1) - severity);
  if (['missile', 'bomb', 'flak', 'nuclear'].includes(weapon)) {
    for (const secondary of ['engine', 'controls']) if (secondary !== component)
      s.components[secondary] = Math.max(0, finite(s.components[secondary], 1) - severity * .2);
  }
  s.damageSequence++;
  s.lastDamage = { component, before, after: s.components[component], sequence: s.damageSequence };
  return { ...s.lastDamage, label: COMPONENT_LABELS[component], disabled: s.components[component] <= .18 };
}

/** Ground service restores components and defensive stores; never adds weapons. */
export function repairAircraftSystems(player, aircraft) {
  const a = aircraftOf(aircraft), old = systemsFor(player, a);
  player.systems = createAircraftSystems(a, old.loadout);
  return player.systems;
}

/** A failed actuator can always extend the wheels once by emergency release. */
export function operateLandingGear(player, aircraft) {
  const a = aircraftOf(aircraft);
  if (a.fixedGear) { player.gear = true; return { accepted: false, reason: 'This airframe has fixed landing gear.' }; }
  const s = systemsFor(player, a);
  if (s.components.gear <= .18) {
    if (player.gear) return { accepted: false, reason: 'Gear actuator damaged. Emergency wheels remain extended.' };
    player.gear = true;
    return { accepted: true, emergency: true, reason: 'Emergency landing gear extended. Retraction unavailable.' };
  }
  player.gear = !player.gear;
  return { accepted: true, emergency: false, reason: `Landing gear ${player.gear ? 'extended' : 'retracted'}.` };
}

export function missileSeekerFor(aircraft, target = null, options = {}) {
  const a = aircraftOf(aircraft);
  if (options.seeker === 'heat' || options.seeker === 'radar') return options.seeker;
  if (options.ground || target && ['sam', 'radar', 'tank', 'depot', 'artillery', 'vehicle'].includes(target.type)) return 'radar';
  return ['harrier', 'mig21', 'a10'].includes(a.id) ? 'heat' : 'radar';
}

export function missileSeeker(projectile) {
  return projectile?.seeker === 'heat' || projectile?.seekerType === 'heat' ? 'heat' : 'radar';
}

function addressesPlayer(projectile, player) {
  if (!projectile || projectile.type !== 'missile' || finite(projectile.life, 1) <= 0 || projectile.seekerLost) return false;
  if (projectile.targetLifeId !== undefined && player.lifeId !== undefined && projectile.targetLifeId !== player.lifeId) return false;
  if (projectile.targetPlayerId) return projectile.targetPlayerId === player.id;
  return projectile.targetId === player.id || projectile.targetId === 'player' && projectile.owner === 'enemy';
}

export function threatPicture(player, projectiles = []) {
  const frame = basis(orientationOf(player || {}));
  const incoming = projectiles.filter(p => addressesPlayer(p, player)).map(projectile => {
    const delta = { x: finite(projectile.x) - finite(player.x), y: finite(projectile.y) - finite(player.y), z: finite(projectile.z) - finite(player.z) };
    const range = Math.hypot(delta.x, delta.y, delta.z), type = missileSeeker(projectile);
    const bearing = Math.atan2(dot(delta, frame.right), dot(delta, frame.forward));
    const seconds = range / Math.max(1, finite(projectile.speed, Math.hypot(finite(projectile.vx), finite(projectile.vy), finite(projectile.vz)) || 430));
    const sector = Math.abs(bearing) < Math.PI / 4 ? 'ahead' : Math.abs(bearing) > Math.PI * .75 ? 'behind' : bearing > 0 ? 'right' : 'left';
    return { id: projectile.id, type, range, bearing, sector, seconds, urgent: seconds < 2.8 };
  }).sort((a, b) => a.seconds - b.seconds).slice(0, 8);
  const nearest = incoming[0] || null;
  return { count: incoming.length, incoming, nearest, type: nearest?.type || null, bearing: nearest?.bearing || 0,
    range: nearest?.range ?? null, urgent: !!nearest?.urgent,
    label: nearest ? `${nearest.type === 'heat' ? 'HEAT' : 'RADAR'} MISSILE · ${nearest.sector.toUpperCase()}` : '',
    warning: nearest ? `${nearest.type === 'heat' ? 'Flares' : 'Chaff / ECM'} · missile ${nearest.sector}` : '' };
}

/** Read the exact defensive selection used by the action without consuming it. */
export function countermeasureChoice(player = {}, aircraft = player.aircraft, projectiles = [], requested = 'countermeasure') {
  const a = aircraftOf(aircraft), s = player.systems || createAircraftSystems(a, player.loadout);
  let type = requested === 'flares' ? 'flare' : requested;
  if (['countermeasure', 'smart', 'auto'].includes(type)) {
    const threat = threatPicture(player, projectiles).nearest;
    if (threat?.type === 'radar') type = s.chaff > 0 && !s.chaffCooldown ? 'chaff' : s.ecmCapable ? 'ecm' : 'chaff';
    else if (threat?.type === 'heat') type = 'flare';
    else type = s.flares > 0 ? 'flare' : s.chaff > 0 ? 'chaff' : s.ecmCapable ? 'ecm' : 'flare';
  }
  const remaining = Math.max(0, finite(type === 'flare' ? s.flares : type === 'chaff' ? s.chaff : 0));
  const result = (ready, reason) => ({ type, ready, remaining, reason });
  if (!['flare', 'chaff', 'ecm'].includes(type)) return result(false, 'Unknown defensive system.');
  if (type === 'ecm') {
    if (!s.ecmCapable) return result(false, 'This aircraft has no ECM equipment.');
    if (s.ecmCooldown > 0) return result(false, `ECM cooling · ${Math.ceil(s.ecmCooldown)}s`);
    return result(true, 'ECM ready');
  }
  const inventory = type === 'flare' ? 'flares' : 'chaff';
  if (s[inventory] <= 0) return result(false, `No ${inventory} remaining.`);
  if (s[`${type}Cooldown`] > 0) return result(false, `${type === 'flare' ? 'Flares' : 'Chaff'} reloading.`);
  return result(true, `${type === 'flare' ? 'Flares' : 'Chaff'} ready`);
}

export function deployCountermeasure(player, aircraft, requested = 'countermeasure', projectiles = []) {
  const a = aircraftOf(aircraft), s = systemsFor(player, a);
  const choice = countermeasureChoice(player, a, projectiles, requested), { type } = choice;
  if (!choice.ready) return { accepted: false, type, reason: choice.reason };
  if (type === 'ecm') {
    s.ecmActive = TIMER_LIMITS.ecmActive; s.ecmCooldown = TIMER_LIMITS.ecmCooldown;
  } else {
    const inventory = type === 'flare' ? 'flares' : 'chaff';
    s[inventory]--; s[`${type}Active`] = TIMER_LIMITS[`${type}Active`]; s[`${type}Cooldown`] = TIMER_LIMITS[`${type}Cooldown`];
  }
  s.deploymentSequence++;
  s.lastCountermeasure = { type, sequence: s.deploymentSequence, remaining: type === 'flare' ? s.flares : type === 'chaff' ? s.chaff : 0 };
  return { accepted: true, type, remaining: s.lastCountermeasure.remaining,
    reason: type === 'ecm' ? 'ECM active · radar tracking disrupted outside close range'
      : `${type === 'flare' ? 'Flares' : 'Chaff'} released · ${s.lastCountermeasure.remaining} bursts left` };
}

/**
 * A decoy breaks steering, not the projectile. Existing swept collision still
 * decides where it goes. Type, range, deployment time and life identity matter;
 * the same rule is used for host and guest aircraft.
 */
export function tryDecoyMissile(projectile, target) {
  const s = target?.systems;
  if (!s || !addressesPlayer(projectile, target)) return false;
  const range = distance(projectile, target), seeker = missileSeeker(projectile);
  if (range < 110) return false;
  let defense = null;
  if (seeker === 'heat' && s.flareActive > 0 && range <= 2300) defense = 'flare';
  else if (seeker === 'radar' && s.chaffActive > 0 && range <= 2900) defense = 'chaff';
  else if (seeker === 'radar' && s.ecmActive > 0 && range >= 900 && range <= 6500 && projectile.ecmResistant !== true) defense = 'ecm';
  if (!defense) return false;
  projectile.seekerLost = true; projectile.decoyedBy = defense;
  projectile.decoySequence = s.deploymentSequence;
  return true;
}

export function getAircraftSystemStatus(player = {}, aircraft = player.aircraft) {
  const a = aircraftOf(aircraft), s = player.systems || createAircraftSystems(a, player.loadout);
  const ids = ['engine', 'controls', ...(a.radar ? ['radar'] : []), ...(a.fixedGear ? [] : ['gear'])];
  const components = ids.map(id => {
    const health = clamp(finite(s.components?.[id], 1), 0, 1);
    return { id, label: COMPONENT_LABELS[id], health, percent: Math.round(health * 100),
      status: health <= .18 ? 'disabled' : health < .55 ? 'damaged' : health < .9 ? 'worn' : 'ready' };
  });
  const weakest = components.filter(c => c.health < .55).sort((a, b) => a.health - b.health)[0];
  const id = normalizeLoadout(s.loadout, a), selected = LOADOUTS[id];
  return { loadout: id, label: selected.label, role: id === 'balanced' ? a.role : selected.role, components,
    countermeasures: { flares: Math.max(0, finite(s.flares)), chaff: Math.max(0, finite(s.chaff)),
      maxFlares: Math.max(0, finite(s.maxFlares)), maxChaff: Math.max(0, finite(s.maxChaff)),
      ecm: s.ecmCapable === true, ecmActive: Math.max(0, finite(s.ecmActive)), ecmCooldown: Math.max(0, finite(s.ecmCooldown)),
      flareCooldown: Math.max(0, finite(s.flareCooldown)), chaffCooldown: Math.max(0, finite(s.chaffCooldown)) },
    warning: weakest ? `${weakest.label} ${weakest.status} · ${weakest.percent}%` : '',
    energy: { ...(s.energy || { engineLoad: 0, afterburner: false, heat: 0, trend: 'steady' }) },
    performance: aircraftPerformance(player, a) };
}
