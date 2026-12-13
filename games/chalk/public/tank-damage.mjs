// Fictional, deterministic component damage for CHALK's generic tanks. These
// zones are readable game geometry, not specifications for real vehicles.
import { getVehicleProfile } from './vehicle-profiles.mjs';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const schedules = new WeakMap();

export const TANK_COMPONENTS = Object.freeze({
  leftTrack: 'Left track', rightTrack: 'Right track', engine: 'Engine',
  turret: 'Turret traverse', gun: 'Main gun', optics: 'Optics', ammoRack: 'Ammunition stowage',
});
export const TANK_DAMAGE_LIMITS = Object.freeze({ fireSeconds: 8, dryFireSeconds: 14, burstInterval: 1.2, maxBursts: 4, extinguishSeconds: 4, repairSeconds: 6 });
const ids = Object.keys(TANK_COMPONENTS);
const hasRounds = vehicle => (vehicle.ammo?.cannon || 0) > 0 || (vehicle.ammo?.mg || 0) > 0;

function spendVehicleRounds(vehicle, rounds, mg) {
  vehicle.ammo.cannon = Math.max(0, (vehicle.ammo.cannon || 0) - rounds);
  vehicle.ammo.mg = Math.max(0, (vehicle.ammo.mg || 0) - mg);
  const o = vehicle.operation;
  if (!o) return;
  let remaining = rounds;
  for (const key of ['chamberedAmmo', 'loadingAmmo']) if (remaining > 0 && ['AP', 'HE'].includes(o[key])) { o[key] = null; remaining--; }
  for (const type of ['AP', 'HE']) {
    const spend = Math.min(remaining, Math.max(0, o.inventory?.[type] || 0));
    o.inventory[type] -= spend; remaining -= spend;
  }
  if (!o.loadingAmmo) { o.loadRemaining = 0; o.loadAction = null; o.reloadAfterUnload = false; }
}

export function initializeTankDamage(vehicle) {
  if (vehicle?.kind !== 'tank' && !getVehicleProfile(vehicle)) return null;
  if (vehicle.tankDamage?.version === 1) return vehicle.tankDamage;
  const components = Object.fromEntries(ids.map(id => [id, 100]));
  if (vehicle.disabled) components.leftTrack = 0;
  vehicle.tankDamage = { version: 1, components, fire: 'none', fireAt: null, cookoffAt: null,
    destroyedAt: vehicle.wreck ? 0 : null, destruction: vehicle.wreck ? 'hull' : 'none',
    revision: 0, weaponRevision: 0, lastImpact: null, lastEvent: null, repairComponent: null };
  return vehicle.tankDamage;
}

export function tankCapabilities(vehicle) {
  const damage = vehicle?.tankDamage, c = damage?.components;
  const alive = !!vehicle && !vehicle.wreck && (vehicle.hp ?? 1) > 0;
  const hot = damage?.fire === 'burning' || damage?.fire === 'cookoff';
  return {
    canMove: alive && !hot && !vehicle.disabled && (!c || c.leftTrack > 0 && c.rightTrack > 0 && c.engine > 0),
    canTraverse: alive && (!c || c.turret > 0),
    canFireCannon: alive && !hot && (!c || c.gun > 0 && (!getVehicleProfile(vehicle) || c.turret > 0)),
    canFireMG: alive && !hot,
    visionScale: !c ? 1 : c.optics <= 0 ? .18 : .4 + .6 * clamp(c.optics / 100, 0, 1),
    engineRunning: alive && (!c || c.engine > 0) && !hot,
    traverseScale: !c ? 1 : c.turret <= 0 ? 0 : .18 + .82 * clamp(c.turret / 100, 0, 1),
  };
}

export function tankVisionScale(vehicle, seat) {
  if (vehicle?.kind !== 'tank' && !getVehicleProfile(vehicle)) return 1;
  const scale = tankCapabilities(vehicle).visionScale;
  return seat === 'driver' ? Math.max(.22, scale) : scale;
}

export function tankDamageStatus(vehicle) {
  const d = vehicle?.tankDamage;
  if (!d) return [];
  if (vehicle.wreck) {
    if (d.fire === 'cookoff') return [{ id: 'cookoff', label: 'Ammunition cooking off', severity: 'danger', detail: 'Secondary bursts continue from the wreck. Keep clear.' }];
    return [{ id: 'wreck', label: d.destruction === 'ammo-detonation' ? 'Ammunition detonated' : d.destruction === 'cookoff' ? 'Burned-out wreck' : 'Hull destroyed', severity: 'danger', detail: 'This hull cannot be repaired or crewed.' }];
  }
  const rows = [];
  if (d.fire === 'burning') rows.push({ id: 'fire', label: 'Engine fire', severity: 'danger', detail: hasRounds(vehicle) ? 'Ammunition is heating. Bail out; hold Aid outside to extinguish the fire.' : 'Bail out; hold Aid outside to extinguish the fire.' });
  const broken = {
    leftTrack: 'Left track broken. The tank cannot move.', rightTrack: 'Right track broken. The tank cannot move.',
    engine: 'Engine stopped. The tank cannot move.', turret: 'Traverse jammed. Turn the hull to aim the fixed turret.',
    gun: 'Main gun disabled. The cannon cannot fire.', optics: 'Optics shattered. Crew sight and AI target acquisition are severely reduced.',
    ammoRack: 'Ammunition stowage damaged. Remaining ammunition is vulnerable.',
  };
  for (const id of ids) {
    const health = d.components[id];
    if (health <= 0) rows.push({ id, label: `${TANK_COMPONENTS[id]} ${id === 'turret' ? 'jammed' : id === 'optics' ? 'shattered' : 'disabled'}`, severity: ['engine', 'leftTrack', 'rightTrack', 'gun'].includes(id) ? 'danger' : 'warning', detail: broken[id] });
    else if (health < (id === 'optics' ? 100 : 65)) rows.push({ id, label: `${TANK_COMPONENTS[id]} damaged`, severity: health < 65 ? 'warning' : 'info', detail: id === 'optics' ? 'Damaged optics reduce crew sight and AI acquisition range.' : 'Hold Aid beside the stopped tank to repair this component.' });
  }
  return rows;
}

export function tankRepairPlan(vehicle) {
  const d = vehicle?.tankDamage;
  if (!d || vehicle.wreck || (vehicle.hp ?? 1) <= 0 || d.fire === 'cookoff') return null;
  if (d.fire === 'burning') return { component: 'fire', label: 'Extinguish engine fire', duration: TANK_DAMAGE_LIMITS.extinguishSeconds, detail: 'Hold Aid outside the stopped tank. Putting out the fire does not repair its damaged components.' };
  for (const id of ['engine', 'leftTrack', 'rightTrack', 'gun', 'turret', 'optics', 'ammoRack']) {
    if (d.components[id] < (id === 'optics' ? 100 : 65)) return { component: id, label: `Repair ${TANK_COMPONENTS[id].toLowerCase()}`, duration: TANK_DAMAGE_LIMITS.repairSeconds,
      detail: 'Hold Aid beside the stopped tank. Repairs restore this component without restoring hull health or ammunition.' };
  }
  if (vehicle.disabled) return { component: 'leftTrack', label: 'Repair left track', duration: TANK_DAMAGE_LIMITS.repairSeconds, detail: 'Hold Aid beside the stopped tank to restore mobility.' };
  return null;
}

function localPoint(vehicle, point) {
  const a = vehicle.angle || 0, dx = point.x - vehicle.x, dy = point.y - vehicle.y;
  return { x: dx * Math.cos(a) + dy * Math.sin(a), y: -dx * Math.sin(a) + dy * Math.cos(a) };
}
function worldPoint(vehicle, local) {
  const a = vehicle.angle || 0;
  return { x: vehicle.x + local.x * Math.cos(a) - local.y * Math.sin(a), y: vehicle.y + local.x * Math.sin(a) + local.y * Math.cos(a) };
}
function componentPoint(vehicle, component) {
  const l = (vehicle.hullLength || 94) / 2, w = (vehicle.hullWidth || 56) / 2;
  const points = { leftTrack: [0, -w], rightTrack: [0, w], engine: [-l * .7, 0], turret: [0, 0], gun: [l, 0], optics: [l * .5, -w * .42], ammoRack: [-l * .13, w * .48], fire: [-l * .7, 0] };
  const [x, y] = points[component] || [0, 0];
  return { localX: x, localY: y, ...worldPoint(vehicle, { x, y }) };
}
function event(state, vehicle, type, details = {}) {
  const d = initializeTankDamage(vehicle), at = finite(state.time);
  const output = { id: `tank:${vehicle.id}:${++d.revision}`, type, at, x: vehicle.x, y: vehicle.y, ...details };
  d.lastEvent = { id: output.id, type, at, x: output.x, y: output.y, ...(output.component ? { component: output.component } : {}) };
  return output;
}
function privateState(vehicle) {
  let state = schedules.get(vehicle);
  if (!state) { state = { queue: [] }; schedules.set(vehicle, state); }
  return state;
}
function destroy(state, vehicle, mode, type, details = {}) {
  const d = initializeTankDamage(vehicle), damage = vehicle.hp;
  vehicle.hp = 0; vehicle.wreck = true; vehicle.destroyed = true; vehicle.disabled = true; vehicle.mobility = 0;
  vehicle.speed = 0; vehicle.moving = false; vehicle.active = false; vehicle.engineRunning = false; vehicle.preparing = false;
  const operation = vehicle.operation;
  if (operation && (['SMOKE', 'FLARE'].includes(operation.loadingAmmo) ||
      operation.loadAction === 'unload' && ['SMOKE', 'FLARE'].includes(operation.chamberedAmmo))) {
    // Utility rounds do not fuel the ammunition blast. An interrupted round
    // already taken from its reserve is lost with the loader, never refunded
    // by a wreck snapshot or left running as an impossible reload timer.
    operation.loadingAmmo = null; operation.loadRemaining = 0; operation.loadAction = null;
    operation.reloadAfterUnload = false; vehicle.cannonReload = 0;
  }
  d.destruction = mode; d.destroyedAt = finite(state.time); d.weaponRevision++;
  return event(state, vehicle, type, { destroyed: true, damage: Math.max(1, damage), ...details });
}

/** Surface zones are normalized against the real oriented hull. Splash can
 * damage exposed running gear but never invents an internal precision hit. */
export function tankImpactZone(vehicle, hit = {}) {
  if (!Number.isFinite(hit.x) || !Number.isFinite(hit.y)) return { zone: 'hull', localX: 0, localY: 0, precise: false };
  const point = localPoint(vehicle, hit), nx = point.x / ((vehicle.hullLength || 94) / 2), ny = point.y / ((vehicle.hullWidth || 56) / 2);
  const precise = hit.direct !== false && Math.abs(nx) <= 1.3 && Math.abs(ny) <= 1.3;
  if (!precise) return { zone: 'hull', localX: point.x, localY: point.y, precise: false };
  const track = ny < 0 ? 'leftTrack' : 'rightTrack';
  let zone;
  if (Math.abs(ny) > .7 && Math.abs(nx) < .8) {
    zone = Math.abs(nx) > .52 ? track : nx < -.22 ? 'engine' : nx < .15 ? 'ammoRack' : 'turret';
  } else if (nx < -.64) zone = Math.abs(ny) < .58 ? 'engine' : track;
  else if (nx > .64) zone = ny < -.18 && ny > -.7 ? 'optics' : Math.abs(ny) < .3 ? 'gun' : track;
  else if (nx > .15 && ny < -.18) zone = 'optics';
  else if (nx < -.18) zone = 'engine';
  else zone = 'turret';
  return { zone, localX: point.x, localY: point.y, precise: true };
}

export function applyTankDamage(state, vehicle, hit, context) {
  const d = initializeTankDamage(vehicle);
  if (!d) return [];
  const events = [], impact = tankImpactZone(vehicle, hit), kind = context.kind;
  const profile = getVehicleProfile(vehicle);
  const penetrated = impact.precise && (profile && typeof context.penetrated === 'boolean' ? context.penetrated : ['rocket', 'cannon', 'demolition'].includes(kind) && context.damage >= 50);
  const e = event(state, vehicle, 'impact', { x: finite(hit.x, vehicle.x), y: finite(hit.y, vehicle.y),
    localX: impact.localX, localY: impact.localY, angle: finite(hit.angle, Math.atan2(vehicle.y - finite(hit.y, vehicle.y), vehicle.x - finite(hit.x, vehicle.x))),
    zone: impact.zone, penetrated, kind });
  d.lastImpact = { ...e }; events.push(e);
  const before = { ...d.components };
  if (context.explosive && impact.precise) {
    const external = impact.zone === 'leftTrack' || impact.zone === 'rightTrack';
    if (penetrated || external) {
      const multiplier = { leftTrack: .62, rightTrack: .62, engine: .65, turret: .63, gun: .72, optics: 1.1, ammoRack: .42 }[impact.zone];
      d.components[impact.zone] = Math.max(0, d.components[impact.zone] - context.damage * multiplier);
    }
    if (profile && context.facing === 'side') {
      const track = impact.localY < 0 ? 'leftTrack' : 'rightTrack';
      d.components[track] = Math.max(0, d.components[track] - context.mobilityDamage * 1.8);
    }
  }
  // Existing area-blast mobility damage remains valid, but attaches to one
  // track only when it actually disables the running gear. No gun/optic fault
  // is fabricated from a generic distant explosion or a coordinate-free hit.
  if (vehicle.mobility <= 0 && d.components.leftTrack > 0 && d.components.rightTrack > 0 && d.components.engine > 0) {
    d.components[impact.localY >= 0 ? 'rightTrack' : 'leftTrack'] = 0;
  }
  for (const component of ids) if (before[component] > 0 && d.components[component] <= 0) {
    if (component === 'gun' || component === 'turret') d.weaponRevision++;
    events.push(event(state, vehicle, 'component-failed', { component, ...componentPoint(vehicle, component) }));
  }
  // Profiled operations use a reproducible damage roll. Replaying a seed or
  // receiving a second snapshot never rerolls an already-resolved hit.
  let roll = Math.imul((state.scenario?.config?.seed || state.seed || 1) ^ vehicle.id, 0x45d9f3b) ^ Math.imul(d.revision, 0x27d4eb2d);
  roll = ((roll ^ roll >>> 16) >>> 0) / 4294967296;
  const ammoHit = penetrated && impact.zone === 'ammoRack' && d.components.ammoRack <= 0 && hasRounds(vehicle) &&
    (!profile || roll < clamp(.4 + finite(hit.caliber, 90) / 300, .45, .9));
  if (ammoHit) {
    const rounds = vehicle.ammo.cannon || 0, mg = vehicle.ammo.mg || 0;
    spendVehicleRounds(vehicle, rounds, mg);
    d.fire = 'burned-out';
    delete privateState(vehicle).heatingUntil;
    events.push(destroy(state, vehicle, 'ammo-detonation', 'ammo-detonation', { component: 'ammoRack', ...componentPoint(vehicle, 'ammoRack'),
      blast: { damage: Math.min(165, 75 + rounds * 3 + mg * .04), radius: 150 }, roundsSpent: rounds, mgSpent: mg, sourceId: hit.sourceId }));
  } else if (vehicle.hp <= 0) {
    d.fire = 'burned-out';
    delete privateState(vehicle).heatingUntil;
    events.push(destroy(state, vehicle, 'hull', 'hull-destroyed', { sourceId: hit.sourceId }));
  } else if (penetrated && impact.zone === 'engine' && d.components.engine <= (profile ? 48 : 25) && d.fire === 'none' &&
      (!profile || roll < clamp(.38 + (100 - d.components.engine) / 150 + finite(hit.caliber, 90) / 900, .4, .95))) {
    d.fire = 'burning'; d.fireAt = finite(state.time); d.weaponRevision++;
    const pending = privateState(vehicle);
    pending.heatingUntil = finite(state.time) + (hasRounds(vehicle) ? TANK_DAMAGE_LIMITS.fireSeconds : TANK_DAMAGE_LIMITS.dryFireSeconds);
    pending.sourceId = hit.sourceId;
    events.push(event(state, vehicle, 'fire-started', { component: 'engine', ...componentPoint(vehicle, 'engine'), sourceId: hit.sourceId }));
  }
  syncTankFailures(vehicle);
  return events;
}

export function syncTankFailures(vehicle) {
  const d = vehicle?.tankDamage;
  if (!d || vehicle.wreck) return;
  const brokenDrive = d.components.leftTrack <= 0 || d.components.rightTrack <= 0 || d.components.engine <= 0;
  vehicle.disabled = vehicle.mobility <= 0 || brokenDrive;
  if (vehicle.disabled || d.fire === 'burning' || d.fire === 'cookoff') { vehicle.speed = 0; vehicle.moving = false; }
  if (!tankCapabilities(vehicle).engineRunning) vehicle.engineRunning = false;
}

/** Timers and burst budgets stay private. Each scheduled event is returned
 * exactly once, including while its physical hull is already a wreck. */
export function advanceTankDamage(state, vehicle, dt) {
  const d = vehicle?.tankDamage, pending = schedules.get(vehicle);
  if (!d || !pending || !(dt > 0)) return [];
  const events = pending.queue.splice(0);
  const now = finite(state.time);
  if (d.fire === 'burning' && Number.isFinite(pending.heatingUntil) && now >= pending.heatingUntil) {
    delete pending.heatingUntil;
    if (hasRounds(vehicle)) {
      d.fire = 'cookoff'; d.cookoffAt = now;
      pending.burstsLeft = TANK_DAMAGE_LIMITS.maxBursts; pending.nextBurstAt = now + .35;
      events.push(destroy(state, vehicle, 'cookoff', 'cookoff-started', { component: 'ammoRack', ...componentPoint(vehicle, 'ammoRack'), sourceId: pending.sourceId }));
    } else {
      d.fire = 'burned-out'; d.weaponRevision++;
      events.push(event(state, vehicle, 'fire-out', { component: 'engine', ...componentPoint(vehicle, 'engine') }));
    }
  }
  if (d.fire === 'cookoff' && pending.burstsLeft > 0 && now >= pending.nextBurstAt) {
    const cannon = Math.max(0, vehicle.ammo?.cannon || 0), mg = Math.max(0, vehicle.ammo?.mg || 0);
    if (!cannon && !mg) pending.burstsLeft = 0;
    else {
      const roundsSpent = Math.min(cannon, Math.max(1, Math.ceil(cannon / pending.burstsLeft)));
      const mgSpent = Math.min(mg, Math.max(8, Math.ceil(mg / pending.burstsLeft)));
      spendVehicleRounds(vehicle, roundsSpent, mgSpent);
      events.push(event(state, vehicle, 'cookoff-burst', { component: 'ammoRack', ...componentPoint(vehicle, 'ammoRack'),
        blast: { damage: roundsSpent ? 24 + Math.min(18, roundsSpent * 3) : 14, radius: roundsSpent ? 74 : 48 },
        roundsSpent, mgSpent, sourceId: pending.sourceId }));
      pending.burstsLeft--; pending.nextBurstAt = now + TANK_DAMAGE_LIMITS.burstInterval;
    }
    if (!pending.burstsLeft || !hasRounds(vehicle)) {
      d.fire = 'burned-out';
      delete pending.nextBurstAt; delete pending.burstsLeft;
    }
  }
  return events;
}

export function repairTankComponent(state, vehicle, requested) {
  const d = vehicle?.tankDamage, plan = tankRepairPlan(vehicle), component = requested || plan?.component;
  if (!d || !plan || component !== plan.component) return false;
  if (component === 'fire') {
    d.fire = 'none'; d.fireAt = null; d.weaponRevision++;
    delete privateState(vehicle).heatingUntil;
  } else {
    d.components[component] = 100;
    if (component === 'gun' || component === 'turret') d.weaponRevision++;
    if (['leftTrack', 'rightTrack', 'engine'].includes(component)) {
      vehicle.mobility = Math.min(vehicle.maxMobility || 100, d.components.leftTrack, d.components.rightTrack, d.components.engine);
    }
    if (component === 'engine' && d.fire === 'burned-out') { d.fire = 'none'; d.fireAt = null; }
    vehicle.disabled = vehicle.mobility <= 0;
  }
  d.repairComponent = null;
  privateState(vehicle).queue.push(event(state, vehicle, component === 'fire' ? 'fire-out' : 'component-repaired', { component, ...componentPoint(vehicle, component) }));
  syncTankFailures(vehicle);
  return true;
}

export function publicTankDamage(vehicle) {
  const d = vehicle?.tankDamage;
  if (!d) return undefined;
  return { version: 1, components: Object.fromEntries(ids.map(id => [id, clamp(finite(d.components?.[id], 100), 0, 100)])),
    fire: d.fire, fireAt: d.fireAt, cookoffAt: d.cookoffAt, destroyedAt: d.destroyedAt, destruction: d.destruction,
    revision: d.revision, weaponRevision: d.weaponRevision, repairComponent: d.repairComponent,
    lastImpact: d.lastImpact ? Object.fromEntries(['id', 'type', 'at', 'x', 'y', 'localX', 'localY', 'angle', 'zone', 'penetrated', 'kind'].filter(key => d.lastImpact[key] !== undefined).map(key => [key, d.lastImpact[key]])) : null,
    lastEvent: d.lastEvent ? Object.fromEntries(['id', 'type', 'at', 'x', 'y', 'component'].filter(key => d.lastEvent[key] !== undefined).map(key => [key, d.lastEvent[key]])) : null };
}
