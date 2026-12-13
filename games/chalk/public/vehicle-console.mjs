// Presentation for the authoritative crew system. Bearings follow the map:
// north is the top edge, east is right, and all roles use the same degrees.
import { getVehicleProfile, vehicleSeats } from './vehicle-profiles.mjs';
import { vehicleOperationPermissions } from './vehicle-operation.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const degrees = angle => ((finite(angle) * 180 / Math.PI + 90) % 360 + 360) % 360;
export const VEHICLE_DIFFICULTY_LABELS = Object.freeze({ basic: 'Basic', medium: 'Medium', hardcore: 'Hardcore' });
export const VEHICLE_DIFFICULTY_HELP = Object.freeze({
  basic: 'Drive and aim together when operating alone. The engine, gearbox and loader are assisted. A human teammate keeps control of their own station.',
  medium: 'Separate driver, gunner and spotter stations. Engine start, gear changes and reloading are assisted; each role has its own view.',
  hardcore: 'Start the engine, shift through R / N / every forward gear, and load or unload shells yourself. The driver and gunner see through their own ports. APC passengers have no outside view.',
});
export const AMMO_LABELS = Object.freeze({ AP: 'AP', HE: 'HE', SMOKE: 'Smoke', FLARE: 'Flare' });
export const AMMO_HELP = Object.freeze({
  AP: 'Armor-piercing · vehicles and exposed components; little blast.',
  HE: 'High explosive · infantry and breakable walls; weak against thick armor.',
  SMOKE: 'Smoke · hides movement and sight lines; causes no blast damage.',
  FLARE: 'Recon flare · exposes open ground; indoor contacts remain uncertain last-known dots.',
});
export function vehicleStationLabel(seat) {
  return ({ driver: 'Driver', gunner: 'Gunner', spotter: 'Spotter' })[seat] || (/^passenger\d+$/.test(seat || '') ? `Passenger ${seat.slice(9)}` : 'Crew');
}
export function formatVehicleBearing(angle) { return `${String(Math.round(degrees(angle)) % 360).padStart(3, '0')}°`; }
export function vehicleGearLabel(gear) { return gear === -1 ? 'R' : !gear ? 'N' : String(gear); }

export function mountedVehicleControls(state, actor) {
  const vehicle = actor?.vehicleId == null ? null : state?.vehicles?.find(item => item.id === actor.vehicleId);
  if (!vehicle) return { vehicle: null, canDrive: false, canFire: false, canSpot: false, combined: false };
  if (vehicle.operation) {
    const permissions = vehicleOperationPermissions(state, vehicle, actor), transitionRemaining = Math.max(0, finite(actor.vehicleReadyAt) - finite(state?.time));
    return { vehicle, ...permissions, transitionRemaining, ...(transitionRemaining > 0 ? { canDrive: false, canFire: false, canSpot: false, transitioning: true } : {}) };
  }
  return { vehicle, canDrive: actor.vehicleSeat === 'driver', canFire: actor.vehicleSeat === 'gunner', canSpot: false, combined: false };
}

export function vehicleDriveInput(moveX, moveY) {
  return { vehicleThrottle: clamp(-finite(moveY), -1, 1), vehicleSteer: clamp(finite(moveX), -1, 1) };
}

export function vehicleCompassModel(state, actor, vehicle) {
  if (!vehicle?.operation || !actor?.alive || actor.downed || actor.vehicleId !== vehicle.id) return null;
  const look = actor.vehicleSeat === 'driver' ? finite(vehicle.angle)
    : actor.vehicleSeat === 'gunner' ? finite(vehicle.turretAngle, vehicle.angle)
    : finite(vehicle.operation.spotterAngle, actor.angle);
  const bearing = degrees(look), cardinals = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const ticks = [];
  for (let offset = -90; offset <= 90; offset += 15) {
    const absolute = Math.floor(bearing / 15) * 15 + offset;
    const relative = absolute - bearing;
    if (Math.abs(relative) > 90) continue;
    const normalized = (absolute % 360 + 360) % 360;
    ticks.push({ position: 50 + relative / 1.8, label: normalized % 45 === 0 ? cardinals[normalized / 45] : normalized % 30 === 0 ? String(normalized).padStart(3, '0') : '', major: normalized % 45 === 0 });
  }
  const delta = angle => Math.atan2(Math.sin(angle - look), Math.cos(angle - look)) * 180 / Math.PI;
  const marker = (kind, angle, label) => { const relative = delta(angle); return { kind, label, bearing: formatVehicleBearing(angle), position: clamp(50 + relative / 1.8, 2, 98), outside: Math.abs(relative) > 86 }; };
  const markers = [marker('hull', finite(vehicle.angle), 'Hull'), marker('turret', finite(vehicle.turretAngle, vehicle.angle), 'Gun')];
  const ping = (state.pings || []).filter(item => Number.isFinite(item.x) && Number.isFinite(item.y) && (!Number.isFinite(item.expiresAt) || item.expiresAt > state.time)).at(-1);
  if (ping) markers.push(marker('ping', Math.atan2(ping.y - vehicle.y, ping.x - vehicle.x), 'Ping'));
  return { bearing: formatVehicleBearing(look), cardinal: cardinals[Math.round(bearing / 45) % 8], look, ticks, markers };
}

export function vehicleConsoleModel(state, actor, vehicle) {
  const profile = getVehicleProfile(vehicle), operation = vehicle?.operation;
  if (!profile || !operation) return null;
  const permissions = actor?.vehicleId === vehicle.id ? mountedVehicleControls(state, actor) : { canDrive: false, canFire: false, canSpot: false, combined: false };
  const manual = operation.difficulty === 'hardcore', inventory = operation.inventory || {};
  const ammo = Object.keys(AMMO_LABELS).filter(key => profile.ammo?.[key] > 0 || inventory[key] > 0 || operation.chamberedAmmo === key || operation.loadingAmmo === key);
  const total = key => Math.max(0, finite(inventory[key])) + (operation.chamberedAmmo === key ? 1 : 0) + (operation.loadingAmmo === key ? 1 : 0);
  const components = Object.entries(vehicle.tankDamage?.components || {}).map(([key, value]) => ({ key, label: ({ leftTrack: profile.kind === 'apc' ? 'Left running gear' : 'Left track', rightTrack: profile.kind === 'apc' ? 'Right running gear' : 'Right track', engine: 'Engine', turret: 'Traverse', gun: 'Main gun', optics: 'Optics', ammoRack: 'Ammunition' })[key] || key, percent: Math.round(clamp(finite(value), 0, 100)) }));
  const engine = operation.engineStartRemaining > 0 ? `Starting ${operation.engineStartRemaining.toFixed(1)}s` : vehicle.engineRunning ? 'Engine on' : 'Engine off';
  const gear = vehicleGearLabel(operation.gear), shift = operation.shiftRemaining > 0 ? ` → ${vehicleGearLabel(operation.targetGear)} (${operation.shiftRemaining.toFixed(1)}s)` : '';
  const loaded = operation.chamberedAmmo ? AMMO_LABELS[operation.chamberedAmmo] || operation.chamberedAmmo : 'Empty';
  const loading = operation.loadRemaining > 0 ? `${operation.loadAction === 'unload' ? 'Unloading' : 'Loading'} ${operation.loadRemaining.toFixed(1)}s` : '';
  return { profile, operation, ...permissions, manual, ammo, total, components,
    difficulty: VEHICLE_DIFFICULTY_LABELS[operation.difficulty] || 'Basic',
    seats: vehicleSeats(vehicle), engine, gear, shift, loaded, loading,
    speedPercent: Math.round(clamp(Math.abs(finite(vehicle.speed)) / Math.max(1, profile.forwardSpeed) * 100, 0, 100)),
    fuelPercent: Math.round(clamp(finite(operation.fuel) / Math.max(1, finite(operation.maxFuel, profile.fuel || 1)) * 100, 0, 100)),
    canLoad: permissions.canFire && !operation.chamberedAmmo && !operation.loadRemaining && inventory[operation.selectedAmmo] > 0,
    canUnload: permissions.canFire && !!operation.chamberedAmmo && !operation.loadRemaining,
    compass: vehicleCompassModel(state, actor, vehicle),
  };
}
