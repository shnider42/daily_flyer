// Finite, team-owned service points for generated operations. Service jobs stay
// host-side; the network receives only the deliberately small public projection.
import { getMovementSolids } from './building-geometry.mjs';
import { getVehicleProfile, VEHICLE_AMMO_TYPES } from './vehicle-profiles.mjs';
import { syncVehicleAmmo } from './vehicle-operation.mjs';
import { repairTankComponent, tankRepairPlan, syncTankFailures } from './tank-damage.mjs';
import { projectPointToRoad } from './scenario-layouts.mjs';
import { circleIntersectsSolid } from './terrain-geometry.mjs';

const jobs = new WeakMap();
const teams = ['blue', 'red'];
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const point = value => Number.isFinite(value?.x) && Number.isFinite(value?.y);
const roster = state => [...(state.squad || []), ...(state.allies || []), ...(state.enemies || [])];
const living = actor => actor?.alive === true && actor.active !== false && !actor.downed && finite(actor.hp, 1) > 0;
const hot = vehicle => ['burning', 'cookoff'].includes(vehicle.tankDamage?.fire);

export const VEHICLE_LOGISTICS_LIMITS = Object.freeze({
  serviceSeconds: 6, depotRadius: 150, stoppedSpeed: 1, fieldParts: 3,
  repairRange: 112, hullRepairFraction: .2, refuelPerService: 60,
  ammoCosts: Object.freeze({ AP: 2, HE: 2, SMOKE: 2, FLARE: 5 }),
});

function depotPoint(state, faction) {
  const world = state.world || {}, width = finite(world.width, 2600), height = finite(world.height, 2000);
  const spawn = state.spawns?.[faction]?.[0], anchor = world.missionLayout?.anchors?.[faction];
  const base = point(anchor) ? anchor : point(spawn) ? spawn : { x: faction === 'blue' ? 180 : width - 180, y: height / 2 };
  const solids = getMovementSolids(world), clearance = 72;
  const clear = p => p.x >= clearance && p.y >= clearance && p.x <= width - clearance && p.y <= height - clearance &&
    !solids.some(w => circleIntersectsSolid(w,p.x,p.y,clearance));
  const candidates = (state.vehicles || []).filter(v => v.faction === faction && point(v)).map(v => ({ x: v.x, y: v.y }));
  candidates.push({ ...base });
  for (const road of world.roads || []) {
    if(road.points?.length) {
      if(!road.footOnly&&road.roadWidth>=clearance*2)candidates.push(projectPointToRoad(base,road));
    } else candidates.push({
      x: clamp(base.x, road.x + Math.min(clearance, road.w / 2), road.x + road.w - Math.min(clearance, road.w / 2)),
      y: clamp(base.y, road.y + Math.min(clearance, road.h / 2), road.y + road.h - Math.min(clearance, road.h / 2)),
    });
  }
  candidates.sort((a, b) => distance(a, base) - distance(b, base));
  const direct = candidates.find(clear);
  if (direct) return direct;
  // Bounded fallback for custom layouts. Never put a service bay in a building.
  for (let ring = 1; ring <= 16; ring++) for (let index = 0; index < ring * 8; index++) {
    const angle = index / (ring * 8) * Math.PI * 2;
    const candidate = { x: base.x + Math.cos(angle) * ring * 40, y: base.y + Math.sin(angle) * ring * 40 };
    if (clear(candidate)) return candidate;
  }
  return null;
}

export function initializeVehicleLogistics(state) {
  if (!state || typeof state !== 'object') return null;
  if (!jobs.has(state)) jobs.set(state, new Map());
  for (const vehicle of state.vehicles || []) if (vehicle.operation) {
    if (!Number.isFinite(vehicle.operation.repairParts)) vehicle.operation.repairParts = VEHICLE_LOGISTICS_LIMITS.fieldParts;
    vehicle.operation.repairParts = clamp(Math.floor(vehicle.operation.repairParts), 0, VEHICLE_LOGISTICS_LIMITS.fieldParts);
    vehicle.operation.serviceStatus ??= '';
    vehicle.operation.serviceProgress ??= 0;
    vehicle.operation.serviceDepotId ??= null;
  }
  if (state.vehicleLogistics?.version === 1) return state.vehicleLogistics;
  const depots = [];
  for (const faction of teams) {
    const location = depotPoint(state, faction);
    if (!location) continue;
    const count = (state.vehicles || []).filter(v => v.faction === faction).length;
    depots.push({ id: `vehicle-depot:${faction}`, faction, ...location, radius: VEHICLE_LOGISTICS_LIMITS.depotRadius,
      supplies: { ammo: Math.max(90, count * 75), parts: Math.max(9, count * 6), fuel: Math.max(120, count * 70) } });
  }
  state.vehicleLogistics = { version: 1, depots };
  return state.vehicleLogistics;
}

function serviceFailure(state, vehicle, actor, depot) {
  if (!vehicle?.operation || !getVehicleProfile(vehicle) || !(state.vehicles || []).includes(vehicle)) return 'This vehicle cannot use the service bay.';
  if (!living(actor) || !roster(state).includes(actor) || !teams.includes(actor.faction) || actor.faction !== vehicle.faction) return 'Only a friendly crew can service this vehicle.';
  const aboard = actor.vehicleId === vehicle.id && vehicle.crew?.[actor.vehicleSeat] === actor.id;
  if (!aboard && (!point(actor) || !point(vehicle) || distance(actor, vehicle) > VEHICLE_LOGISTICS_LIMITS.repairRange)) return 'Move beside the vehicle to request service.';
  if (vehicle.wreck || vehicle.destroyed || finite(vehicle.hp) <= 0) return 'Destroyed vehicles cannot be serviced.';
  if (hot(vehicle)) return 'Extinguish the fire before servicing.';
  if (finite(vehicle.operation.extinguishRemaining) > 0) return 'Finish the fire suppression cycle before servicing.';
  if (Math.abs(finite(vehicle.speed)) > VEHICLE_LOGISTICS_LIMITS.stoppedSpeed || vehicle.moving) return 'Stop the vehicle before servicing.';
  if (vehicle.engineRunning || finite(vehicle.operation.engineStartRemaining) > 0) return 'Switch the engine off before servicing.';
  if (!depot || depot.faction !== vehicle.faction || distance(depot, vehicle) > depot.radius) return 'Return to your team’s service bay.';
  return '';
}

function stopService(state, vehicle, reason, complete = false) {
  jobs.get(state)?.delete(vehicle.id);
  vehicle.operation.serviceStatus = reason;
  vehicle.operation.serviceProgress = complete ? 1 : 0;
  vehicle.operation.serviceDepotId = null;
}

function carriedRounds(vehicle) {
  const operation = vehicle.operation;
  return VEHICLE_AMMO_TYPES.reduce((sum, type) => sum + Math.max(0, finite(operation.inventory?.[type])) + reservedRounds(operation, type), 0);
}

export function requestVehicleService(state, vehicle, actor) {
  initializeVehicleLogistics(state);
  const depot = state.vehicleLogistics?.depots.find(d => d.faction === vehicle?.faction && point(vehicle) && distance(d, vehicle) <= d.radius);
  const reason = serviceFailure(state, vehicle, actor, depot);
  if (reason) return { ok: false, reason };
  if (jobs.get(state).has(vehicle.id)) return { ok: true, reason: 'Service is already in progress.' };
  if (!Object.values(depot.supplies).some(value => finite(value) > 0)) return { ok: false, reason: 'This service bay has exhausted its supplies.' };
  jobs.get(state).set(vehicle.id, { actorId: actor.id, depotId: depot.id, elapsed: 0, x: vehicle.x, y: vehicle.y,
    hp: vehicle.hp, shotAt: vehicle.shotAt, impactId: vehicle.tankDamage?.lastImpact?.id,
    rounds: carriedRounds(vehicle), mg: finite(vehicle.ammo?.mg), components: { ...vehicle.tankDamage?.components } });
  Object.assign(vehicle.operation, { serviceStatus: 'Servicing · engine off, hold position', serviceProgress: 0, serviceDepotId: depot.id });
  return { ok: true, reason: 'Service started. Keep the engine off and hold position.' };
}

function reservedRounds(operation, type) {
  return Number(operation.chamberedAmmo === type) + Number(operation.loadAction === 'load' && operation.loadingAmmo === type);
}

function finishService(state, vehicle, depot) {
  const operation = vehicle.operation, profile = getVehicleProfile(vehicle), supplies = depot.supplies;
  let changed = false;
  for (const type of VEHICLE_AMMO_TYPES) {
    const capacity = Math.max(0, finite(profile.ammo[type]) - reservedRounds(operation, type));
    const current = clamp(Math.floor(finite(operation.inventory?.[type])), 0, capacity);
    operation.inventory ||= {};
    operation.inventory[type] = current;
    const cost = VEHICLE_LOGISTICS_LIMITS.ammoCosts[type], add = Math.min(capacity - current, Math.floor(Math.max(0, finite(supplies.ammo)) / cost));
    if (add > 0) { operation.inventory[type] += add; supplies.ammo -= add * cost; changed = true; }
  }
  vehicle.ammo ||= {};
  syncVehicleAmmo(vehicle);
  const mgMissing = Math.max(0, finite(profile.mgAmmo) - finite(vehicle.ammo.mg));
  const mgAdd = Math.min(mgMissing, Math.floor(Math.max(0, finite(supplies.ammo))) * 40);
  if (mgAdd > 0) { vehicle.ammo.mg = finite(vehicle.ammo.mg) + mgAdd; supplies.ammo -= Math.ceil(mgAdd / 40); changed = true; }
  const fuelCapacity = Math.max(0, finite(operation.maxFuel, profile.fuel));
  const fuelAdd = Math.min(VEHICLE_LOGISTICS_LIMITS.refuelPerService, Math.max(0, fuelCapacity - finite(operation.fuel)), Math.max(0, finite(supplies.fuel)));
  if (fuelAdd > 0) { operation.fuel = finite(operation.fuel) + fuelAdd; supplies.fuel -= fuelAdd; changed = true; }
  const plan = tankRepairPlan(vehicle);
  if (plan && plan.component !== 'fire' && supplies.parts >= 2 && repairTankComponent(state, vehicle, plan.component)) { supplies.parts -= 2; changed = true; }
  // Hull repairs cannot bypass the damage module's wreck/cookoff guard.
  if (!vehicle.wreck && !hot(vehicle) && vehicle.hp > 0 && vehicle.hp < vehicle.maxHp && supplies.parts >= 2) {
    vehicle.hp = Math.min(vehicle.maxHp, vehicle.hp + vehicle.maxHp * VEHICLE_LOGISTICS_LIMITS.hullRepairFraction);
    supplies.parts -= 2; changed = true;
  }
  if (operation.extinguisherCharges === 0 && supplies.parts >= 1) {
    operation.extinguisherCharges = 1; supplies.parts--; changed = true;
  }
  const fieldAdd = Math.min(VEHICLE_LOGISTICS_LIMITS.fieldParts - operation.repairParts, Math.floor(Math.max(0, finite(supplies.parts))));
  if (fieldAdd > 0) { operation.repairParts += fieldAdd; supplies.parts -= fieldAdd; changed = true; }
  syncTankFailures(vehicle);
  for (const type of ['ammo', 'parts', 'fuel']) supplies[type] = Math.max(0, finite(supplies[type]));
  const needsRepair = !!tankRepairPlan(vehicle) || vehicle.hp < vehicle.maxHp;
  stopService(state, vehicle, changed ? `Service complete${needsRepair ? ' · additional repairs available' : ''}` : 'No matching supplies available or already fully serviced', true);
}

export function updateVehicleLogistics(state, dt) {
  initializeVehicleLogistics(state);
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (const [vehicleId, job] of jobs.get(state)) {
    const vehicle = (state.vehicles || []).find(v => v.id === vehicleId);
    if (!vehicle?.operation) { jobs.get(state).delete(vehicleId); continue; }
    const actor = roster(state).find(a => a.id === job.actorId);
    const depot = state.vehicleLogistics.depots.find(d => d.id === job.depotId);
    const reason = serviceFailure(state, vehicle, actor, depot);
    const moved = Math.hypot(vehicle.x - job.x, vehicle.y - job.y) > 1;
    const damaged = vehicle.hp < job.hp || vehicle.tankDamage?.lastImpact?.id !== job.impactId ||
      Object.entries(job.components).some(([id, health]) => finite(vehicle.tankDamage?.components?.[id], health) < health);
    const fired = vehicle.shotAt !== job.shotAt || carriedRounds(vehicle) < job.rounds || finite(vehicle.ammo?.mg) < job.mg;
    if (reason || moved || damaged || fired) {
      stopService(state, vehicle, reason || (damaged ? 'Service interrupted by damage' : fired ? 'Service interrupted by firing' : 'Service interrupted by movement'));
      continue;
    }
    job.elapsed += Math.min(dt, .25);
    vehicle.operation.serviceProgress = clamp(job.elapsed / VEHICLE_LOGISTICS_LIMITS.serviceSeconds, 0, 1);
    if (job.elapsed + 1e-8 >= VEHICLE_LOGISTICS_LIMITS.serviceSeconds) finishService(state, vehicle, depot);
  }
}

/** The caller still owns the normal timed, nearby field-repair interaction.
 * Successful repairs spend one carried part; extinguishing uses no spare part. */
export function tryFieldVehicleRepair(state, vehicle, requested) {
  const plan = tankRepairPlan(vehicle), component = requested || plan?.component;
  if (!vehicle?.operation || !plan || component !== plan.component || vehicle.wreck || vehicle.hp <= 0) return false;
  if (component !== 'fire' && finite(vehicle.operation.repairParts) < 1) return false;
  const repaired = repairTankComponent(state, vehicle, component);
  if (repaired && component !== 'fire') vehicle.operation.repairParts = Math.max(0, vehicle.operation.repairParts - 1);
  return repaired;
}

export function publicVehicleLogistics(state, faction) {
  if (!teams.includes(faction)) return { depots: [] };
  return { depots: (state.vehicleLogistics?.depots || []).filter(depot => depot.faction === faction).map(depot => ({
    id: depot.id, faction, x: depot.x, y: depot.y, radius: depot.radius,
    supplies: Object.fromEntries(['ammo', 'parts', 'fuel'].map(type => [type, Math.max(0, finite(depot.supplies?.[type]))])),
  })) };
}
