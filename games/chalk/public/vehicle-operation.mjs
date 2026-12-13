// Authoritative vehicle controls for generated operations. Pure input/physics
// primitives let the scenario and campaign use the same finite machine state.
import { getVehicleProfile, VEHICLE_AMMO_TYPES, VEHICLE_DIFFICULTIES } from './vehicle-profiles.mjs';
import { tankCapabilities } from './tank-damage.mjs';
import { canSpawnProjectile } from './projectile-ballistics.mjs';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const approach = (value, target, amount) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);
const ammoType = value => typeof value === 'string' && VEHICLE_AMMO_TYPES.includes(value.toUpperCase()) ? value.toUpperCase() : null;
const alive = v => v && !v.wreck && v.hp > 0;
const operationEvents = new WeakMap();
const event = (state, v, type) => {
  v.operation.revision = (v.operation.revision || 0) + 1;
  v.operation.lastEvent = { type, at: finite(state?.time), revision: v.operation.revision };
  const queue = operationEvents.get(v) || []; queue.push({ ...v.operation.lastEvent });
  if (queue.length > 16) queue.shift(); operationEvents.set(v, queue);
};
export function drainVehicleOperationEvents(vehicle) {
  const queue = operationEvents.get(vehicle); return queue ? queue.splice(0) : [];
}

/** Reserves exclude the shell in the breech and a shell being loaded. */
export function initializeVehicleOperation(vehicle, { difficulty = 'basic' } = {}) {
  const p = getVehicleProfile(vehicle);
  if (!p) return null;
  if (vehicle.operation?.version === 1) return vehicle.operation;
  vehicle.operation = {
    version: 1, difficulty: VEHICLE_DIFFICULTIES.includes(difficulty) ? difficulty : 'basic',
    gear: 0, targetGear: 0, shiftRemaining: 0, engineStartRemaining: 0,
    selectedAmmo: 'AP', chamberedAmmo: null, loadingAmmo: null, loadRemaining: 0,
    loadAction: null, reloadAfterUnload: false, manualEmpty: false,
    inventory: Object.fromEntries(VEHICLE_AMMO_TYPES.map(type => [type, p.ammo[type] || 0])),
    fuel: p.fuel, maxFuel: p.fuel, spotterAngle: finite(vehicle.angle), revision: 0, lastEvent: null,
    repairParts: 3, serviceStatus: null, serviceProgress: 0, serviceDepotId: null,
    extinguisherCharges: 1, extinguishRemaining: 0,
  };
  vehicle.engineRunning = false; vehicle.speed = 0; vehicle.moving = false;
  vehicle.ammo ||= {}; vehicle.ammo.mg = p.mgAmmo;
  syncVehicleAmmo(vehicle);
  return vehicle.operation;
}

export function syncVehicleAmmo(vehicle) {
  const o = vehicle?.operation;
  if (!o) return;
  vehicle.ammo ||= { mg: 0 };
  vehicle.ammo.cannon = ['AP', 'HE'].reduce((n, type) => n + Math.max(0, finite(o.inventory?.[type])) +
    (o.chamberedAmmo === type ? 1 : 0) + (o.loadingAmmo === type ? 1 : 0), 0);
  vehicle.cannonReload = Math.max(0, finite(o.loadRemaining));
}

export function vehicleOperationPermissions(state, vehicle, actor) {
  const no = { canDrive: false, canFire: false, canSpot: false, combined: false };
  if (!vehicle?.operation || !actor?.alive || actor.downed || actor.vehicleId !== vehicle.id ||
      vehicle.crew?.[actor.vehicleSeat] !== actor.id || actor.faction && vehicle.faction && actor.faction !== vehicle.faction || !alive(vehicle)) return no;
  const seat = actor.vehicleSeat;
  const claimed = id => id != null && ((state.humanIds || []).includes(id) ||
    (!state.coop && state.playerId === id) || (state.reservedHumanIds || []).includes(id) ||
    (state.multiplayer?.players || []).some(player => player.actorId === id));
  const activeHuman = (state.humanIds || []).includes(actor.id) || !state.coop && state.playerId === actor.id;
  const combined = activeHuman && vehicle.operation.difficulty === 'basic' && ['driver', 'gunner'].includes(seat);
  return {
    canDrive: seat === 'driver' || combined && !claimed(vehicle.crew.driver),
    canFire: seat === 'gunner' || combined && !claimed(vehicle.crew.gunner),
    canSpot: seat === 'spotter',
    combined: combined && (seat === 'driver' ? !claimed(vehicle.crew.gunner) : !claimed(vehicle.crew.driver)),
  };
}

function startEngine(state, vehicle) {
  const p = getVehicleProfile(vehicle), o = vehicle.operation;
  if (!alive(vehicle) || !tankCapabilities(vehicle).engineRunning || !(o.fuel > 0)) return false;
  if (!vehicle.engineRunning && !(o.engineStartRemaining > 0)) {
    o.engineStartRemaining = (o.difficulty === 'basic' ? .2 : p.startSeconds) * (1 + (1 - finite(vehicle.tankDamage?.components?.engine, 100) / 100) * .9);
    event(state, vehicle, 'engine-starting');
  }
  return true;
}
function shiftGear(state, vehicle, target, assisted = false) {
  const o = vehicle.operation, p = getVehicleProfile(vehicle);
  target = Math.round(clamp(target, -1, p.gears));
  if (o.shiftRemaining > 0 || target === o.gear) return false;
  // A reverse/forward change cannot skip neutral or grind through momentum.
  if (Math.abs(target - o.gear) !== 1 || target < 0 && vehicle.speed > 3 || target > 0 && vehicle.speed < -3) return false;
  o.targetGear = target; o.shiftRemaining = assisted && o.difficulty === 'basic' ? .1 : p.shiftSeconds * (assisted ? .7 : 1);
  event(state, vehicle, 'gear'); return true;
}
function beginLoad(state, vehicle) {
  const o = vehicle.operation, p = getVehicleProfile(vehicle), type = o.selectedAmmo;
  if (!alive(vehicle) || o.chamberedAmmo || o.loadRemaining > 0 || !tankCapabilities(vehicle).canFireCannon || !(o.inventory[type] > 0)) return false;
  o.inventory[type]--; o.loadingAmmo = type; o.loadAction = 'load'; o.manualEmpty = false;
  const health = Math.min(finite(vehicle.tankDamage?.components?.gun, 100), finite(vehicle.tankDamage?.components?.turret, 100));
  o.loadRemaining = p.reloadSeconds * (1 + (1 - health / 100) * .85);
  event(state, vehicle, 'loading'); syncVehicleAmmo(vehicle); return true;
}
function beginUnload(state, vehicle, reloadAfter = false) {
  const o = vehicle.operation;
  if (!o.chamberedAmmo || o.loadRemaining > 0) return false;
  o.loadRemaining = getVehicleProfile(vehicle).unloadSeconds; o.loadAction = 'unload';
  o.reloadAfterUnload = reloadAfter; o.manualEmpty = !reloadAfter;
  event(state, vehicle, 'unloading'); return true;
}

/** AI and assistance can choose a type, but never replace a loaded shell. */
export function selectVehicleAmmo(vehicle, type) {
  const o = vehicle?.operation, normalized = ammoType(type);
  if (!o || !normalized || !(o.inventory[normalized] > 0 || o.chamberedAmmo === normalized || o.loadingAmmo === normalized)) return false;
  o.selectedAmmo = normalized; return true;
}

export function requestVehicleOperation(state, vehicle, actor, action, payload = {}) {
  payload = payload && typeof payload === 'object' ? payload : {};
  const o = vehicle?.operation, p = getVehicleProfile(vehicle);
  if (!o || !p) return { ok: false, reason: 'This vehicle uses standard crew controls.' };
  const permissions = vehicleOperationPermissions(state, vehicle, actor);
  if (!alive(vehicle)) return { ok: false, reason: 'This vehicle is wrecked.' };
  if (['engine', 'gear_up', 'gear_down'].includes(action)) {
    if (!permissions.canDrive) return { ok: false, reason: 'Only the driver can operate the drivetrain.' };
    if (action === 'engine') {
      if (vehicle.engineRunning || o.engineStartRemaining > 0) {
        vehicle.engineRunning = false; o.engineStartRemaining = 0; event(state, vehicle, 'engine-stopped');
        return { ok: true };
      }
      if (!startEngine(state, vehicle)) return { ok: false, reason: o.fuel <= 0 ? 'Fuel empty. Resupply at a depot.' : 'Engine disabled or on fire. Repair it from outside.' };
      return { ok: true };
    }
    if (o.shiftRemaining > 0) return { ok: false, reason: 'The gear change is still in progress.' };
    if (!shiftGear(state, vehicle, o.gear + (action === 'gear_up' ? 1 : -1)))
      return { ok: false, reason: 'Stop before reversing; shift one gear at a time within this gearbox.' };
    return { ok: true };
  }
  if (['ammo', 'load', 'reload', 'unload'].includes(action)) {
    if (!permissions.canFire) return { ok: false, reason: 'Only the gunner can operate the main gun.' };
    if (action === 'ammo') {
      if (!selectVehicleAmmo(vehicle, payload.ammoType)) return { ok: false, reason: 'That ammunition type is unavailable.' };
      if (o.difficulty !== 'hardcore' && o.chamberedAmmo && o.chamberedAmmo !== o.selectedAmmo) beginUnload(state, vehicle, true);
      return { ok: true };
    }
    if (o.loadRemaining > 0) return { ok: false, reason: 'Finish the current loading action first.' };
    if (action === 'unload') return beginUnload(state, vehicle) ? { ok: true } : { ok: false, reason: 'The breech is already empty.' };
    o.manualEmpty = false;
    if (o.chamberedAmmo) {
      if (o.chamberedAmmo === o.selectedAmmo) return { ok: false, reason: 'The selected shell is already loaded.' };
      return beginUnload(state, vehicle, true) ? { ok: true } : { ok: false, reason: 'Unable to unload the main gun.' };
    }
    return beginLoad(state, vehicle) ? { ok: true } : { ok: false, reason: 'Main gun disabled or selected ammunition exhausted.' };
  }
  return { ok: false, reason: 'Unknown vehicle action.' };
}

/** Progress physical timers once per authoritative tick. The caller decides
 * whether an actual or assisted crew member occupies each role. */
export function advanceVehicleOperation(state, vehicle, dt, options = {}) {
  const o = vehicle?.operation, p = getVehicleProfile(vehicle);
  if (!o || !p || !Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, .25);
  if (!alive(vehicle)) { vehicle.engineRunning = false; o.engineStartRemaining = 0; return; }
  const caps = tankCapabilities(vehicle), automaticDriver = !!options.driverActive && !!options.automaticDriver;
  const automaticGunner = !!options.gunnerActive && !!options.automaticGunner;
  if (!caps.engineRunning || o.fuel <= 0) { vehicle.engineRunning = false; o.engineStartRemaining = 0; }
  if (automaticDriver && (Math.abs(finite(options.throttle)) > .01 || Math.abs(finite(options.steer)) > .01)) startEngine(state, vehicle);
  if (o.engineStartRemaining > 0) {
    o.engineStartRemaining = Math.max(0, o.engineStartRemaining - dt);
    if (o.engineStartRemaining === 0 && caps.engineRunning && o.fuel > 0) { vehicle.engineRunning = true; event(state, vehicle, 'engine-started'); }
  }
  if (o.shiftRemaining > 0) {
    o.shiftRemaining = Math.max(0, o.shiftRemaining - dt);
    if (!o.shiftRemaining) o.gear = o.targetGear;
  }
  if (automaticDriver && o.shiftRemaining <= 0) {
    const throttle = finite(options.throttle), speed = Math.abs(finite(vehicle.speed));
    if (throttle < -.05 && vehicle.speed <= 3) shiftGear(state, vehicle, o.gear > 0 ? o.gear - 1 : -1, true);
    else if (throttle > .05 || Math.abs(throttle) <= .05 && Math.abs(finite(options.steer)) > .05) {
      if (o.gear <= 0) shiftGear(state, vehicle, o.gear + 1, true);
      else if (o.gear < p.gears && speed > p.forwardSpeed * o.gear / p.gears * .78) shiftGear(state, vehicle, o.gear + 1, true);
      else if (o.gear > 1 && speed < p.forwardSpeed * (o.gear - 1) / p.gears * .45) shiftGear(state, vehicle, o.gear - 1, true);
    }
  }
  if (o.loadRemaining > 0 && options.gunnerActive !== false && caps.canFireCannon) {
    o.loadRemaining = Math.max(0, o.loadRemaining - dt);
    if (!o.loadRemaining) {
      const action = o.loadAction; o.loadAction = null;
      if (action === 'unload') {
        if (o.chamberedAmmo) o.inventory[o.chamberedAmmo]++;
        o.chamberedAmmo = null; event(state, vehicle, 'unloaded');
        if (o.reloadAfterUnload) { o.reloadAfterUnload = false; beginLoad(state, vehicle); }
      } else if (action === 'load') {
        o.chamberedAmmo = o.loadingAmmo; o.loadingAmmo = null; event(state, vehicle, 'loaded');
      }
    }
  }
  if (automaticGunner && !o.manualEmpty && !o.chamberedAmmo && !o.loadRemaining) beginLoad(state, vehicle);
  if (vehicle.engineRunning) {
    const load = .015 + Math.min(1, Math.abs(finite(vehicle.speed)) / p.forwardSpeed) * .065;
    o.fuel = Math.max(0, o.fuel - load * (p.mass / 40) * dt);
    if (!o.fuel) { vehicle.engineRunning = false; event(state, vehicle, 'fuel-empty'); }
  }
  syncVehicleAmmo(vehicle);
}

/** Mutates signed velocity but leaves collision/pose to the shared world.
 * Neutral and an engine shutdown coast; S brakes in Hardcore, including R. */
export function vehicleDriveStep(vehicle, dt, { throttle = 0, steer = 0, brake = false, automatic = false } = {}) {
  const o = vehicle?.operation, p = getVehicleProfile(vehicle);
  if (!o || !p || !(dt > 0)) return { travel: 0, turn: 0 };
  dt = Math.min(dt, .25); throttle = clamp(finite(throttle), -1, 1); steer = clamp(finite(steer), -1, 1);
  const c = vehicle.tankDamage?.components || {}, caps = tankCapabilities(vehicle);
  const speed = finite(vehicle.speed), hard = o.difficulty === 'hardcore' && !automatic;
  if (!caps.canMove) { vehicle.speed = 0; vehicle.moving = false; return { travel: 0, turn: 0 }; }
  const health = Math.min(finite(c.engine, 100), finite(c.leftTrack, 100), finite(c.rightTrack, 100), finite(vehicle.mobility, 100)) / 100;
  const performance = .2 + .8 * clamp(health, 0, 1);
  const engaged = vehicle.engineRunning && o.gear !== 0 && o.shiftRemaining <= 0 && o.fuel > 0;
  const braking = brake || hard && throttle < 0 || o.difficulty === 'basic' && Math.abs(throttle) < .01;
  let desired = 0, rate = p.brake * .12;
  if (braking) rate = p.brake;
  else if (engaged && Math.abs(throttle) > .01) {
    const direction = o.gear < 0 ? -1 : 1;
    const compatible = hard ? throttle > 0 : Math.sign(throttle) === direction;
    if (compatible) {
      desired = direction * (direction < 0 ? p.reverseSpeed : p.forwardSpeed * o.gear / p.gears) * Math.abs(throttle) * performance;
      rate = p.acceleration * performance * (direction > 0 ? 1 - (o.gear - 1) / p.gears * .35 : .8);
      if (speed * desired < 0 || Math.abs(desired) < Math.abs(speed)) rate = p.brake;
    } else rate = p.brake;
  }
  vehicle.speed = approach(speed, desired, rate * dt);
  if (Math.abs(vehicle.speed) < .02) vehicle.speed = 0;
  const pivot = o.difficulty === 'basic' && Math.abs(throttle) < .01 && !brake;
  const turn = engaged && (!braking || pivot) ? steer * p.turnRate * performance * (1 - Math.min(1, Math.abs(vehicle.speed) / p.forwardSpeed) * .42) * dt : 0;
  vehicle.moving = Math.abs(vehicle.speed) > .1 || Math.abs(turn) > .001;
  return { travel: vehicle.speed * dt, turn };
}

export function takeVehicleShot(state, vehicle, { actorId } = {}) {
  const o = vehicle?.operation, p = getVehicleProfile(vehicle), caps = tankCapabilities(vehicle);
  if (!o || !p || !alive(vehicle) || !caps.canFireCannon || !canSpawnProjectile(state) || o.loadRemaining > 0 || !o.chamberedAmmo ||
      finite(vehicle.tankDamage?.components?.turret, 100) <= 0) return null;
  const type = o.chamberedAmmo; o.chamberedAmmo = null; o.manualEmpty = false;
  vehicle.shotAt = finite(state.time); vehicle.lastWeapon = 'tank-cannon'; event(state, vehicle, 'shot'); syncVehicleAmmo(vehicle);
  const utility = type === 'SMOKE' || type === 'FLARE', range = type === 'SMOKE' ? 850 : utility ? p.range : 3000;
  return { weapon: 'tank-cannon', ammoType: type, caliber: p.caliber, profileId: p.id,
    penetration: type === 'AP' ? p.penetration : type === 'HE' ? p.caliber * .48 : 0,
    damage: utility ? 0 : type === 'AP' ? p.apDamage : p.heDamage,
    blastRadius: utility ? 0 : type === 'AP' ? 28 : p.blastRadius,
    structuralDamage: utility ? 0 : type === 'AP' ? p.structuralDamage * .42 : p.structuralDamage,
    speed: utility ? 720 : 1150, range, maxRange: range, travelled: 0,
    damageFalloffStart: range, minDamageScale: 1,
    ...(type === 'AP' ? { penetrationFalloffStart: p.range, minPenetrationScale: .72 } : {}),
    flareRadius: p.flareRadius || 0, flareSeconds: p.flareSeconds || 0,
    ...(actorId != null ? { actorId } : {}) };
}

export function vehicleSeatVision(vehicle, seat) {
  const o = vehicle?.operation, p = getVehicleProfile(vehicle);
  if (!o || !p) return null;
  const scale = tankCapabilities(vehicle).visionScale, hard = o.difficulty === 'hardcore';
  if (seat?.startsWith('passenger')) return { angle: finite(vehicle.angle), radius: hard ? 0 : 150 * scale, cone: Math.PI * 2, peripheralRadius: 0, blind: hard };
  if (o.difficulty === 'basic') return { angle: finite(vehicle.turretAngle), radius: 720 * scale, cone: Math.PI * 2, peripheralRadius: 720 * scale, blind: false };
  if (seat === 'spotter') return { angle: finite(o.spotterAngle, vehicle.angle), radius: 1000 * scale, cone: Math.PI * .46, peripheralRadius: 450 * scale, blind: false };
  return { angle: finite(seat === 'driver' ? vehicle.angle : vehicle.turretAngle),
    radius: (seat === 'driver' ? 600 : 850) * scale,
    cone: Math.PI * (hard ? seat === 'driver' ? .31 : .23 : .85),
    peripheralRadius: hard ? 0 : 110 * scale, blind: false };
}

export function publicVehicleOperation(vehicle) {
  const o = vehicle?.operation;
  if (!o) return undefined;
  return { version: 1, difficulty: o.difficulty, gear: o.gear, targetGear: o.targetGear,
    shiftRemaining: Math.max(0, finite(o.shiftRemaining)), engineStartRemaining: Math.max(0, finite(o.engineStartRemaining)),
    selectedAmmo: o.selectedAmmo, chamberedAmmo: o.chamberedAmmo, loadingAmmo: o.loadingAmmo,
    loadRemaining: Math.max(0, finite(o.loadRemaining)), loadAction: o.loadAction,
    inventory: Object.fromEntries(VEHICLE_AMMO_TYPES.map(type => [type, Math.max(0, finite(o.inventory?.[type]))])),
    fuel: Math.max(0, finite(o.fuel)), maxFuel: finite(o.maxFuel, 100), spotterAngle: finite(o.spotterAngle),
    repairParts: Math.max(0, finite(o.repairParts)), serviceStatus: o.serviceStatus || null,
    serviceProgress: Math.max(0, finite(o.serviceProgress)), serviceDepotId: o.serviceDepotId || null,
    extinguisherCharges: Math.max(0, finite(o.extinguisherCharges)), extinguishRemaining: Math.max(0, finite(o.extinguishRemaining)),
    revision: o.revision || 0, lastEvent: o.lastEvent ? { ...o.lastEvent } : null };
}
