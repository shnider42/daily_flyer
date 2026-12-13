// Flares create temporary outdoor visibility and a single anonymous indoor
// snapshot. Hidden people are never followed by a last-known marker.
import { buildingAt } from './building-geometry.mjs';
import { getVehicleProfile } from './vehicle-profiles.mjs';
import { vehicleSeatVision } from './vehicle-operation.mjs';

const teams = ['blue', 'red'];
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const point = value => Number.isFinite(value?.x) && Number.isFinite(value?.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const VEHICLE_RECON_LIMITS = Object.freeze({ seconds: 15, maxSeconds: 30, radius: 500, maxRadius: 600,
  maxActivePerTeam: 4, maxContactsPerFlare: 24, contactCell: 48, contactRadius: 35 });

function initialize(state) {
  if (!state.vehicleRecon || state.vehicleRecon.version !== 1) state.vehicleRecon = { version: 1, serial: 0, flares: [] };
  return state.vehicleRecon;
}

function indoors(state, location) {
  if (buildingAt(state.world, location)) return true;
  return (state.world?.buildings || []).some(building => !building.collapsed && location.x >= building.x && location.x <= building.x + building.w && location.y >= building.y && location.y <= building.y + building.h);
}

function passengerClosed(state, viewer) {
  if (!viewer || viewer.vehicleId == null || !String(viewer.vehicleSeat || '').startsWith('passenger')) return false;
  const vehicle = (state.vehicles || []).find(v => v.id === viewer.vehicleId);
  return vehicleSeatVision(vehicle, viewer.vehicleSeat)?.blind === true;
}

function flaresFor(state, faction) {
  if (state.vehicleRecon?.version === 1) return state.vehicleRecon.flares.filter(flare => flare.faction === faction);
  // These rows were already filtered by the host. Their faction is implicit in
  // the owning scenario view, so never make them available to another team.
  return state.scenarioState?.team === faction ? state.scenarioState.vehicleRecon?.flares || [] : [];
}

/** Called only after the authoritative gun operation spends a FLARE round.
 * Ownership is retained privately for filtering, never on the public contacts. */
export function deployVehicleFlare(state, location, { faction, owner } = {}) {
  if (!state || !point(location) || !teams.includes(faction)) return null;
  const world = state.world || {};
  if (location.x < 0 || location.y < 0 || location.x > finite(world.width, Infinity) || location.y > finite(world.height, Infinity)) return null;
  const recon = initialize(state), now = finite(state.time);
  const source = (state.vehicles || []).find(v => v.id === owner && v.faction === faction);
  const profile = getVehicleProfile(source);
  const flare = { id: `vehicle-flare:${++recon.serial}`, faction, x: location.x, y: location.y,
    radius: clamp(finite(profile?.flareRadius, VEHICLE_RECON_LIMITS.radius), 100, VEHICLE_RECON_LIMITS.maxRadius),
    createdAt: now, expiresAt: now + clamp(finite(profile?.flareSeconds, VEHICLE_RECON_LIMITS.seconds), 1, VEHICLE_RECON_LIMITS.maxSeconds), contacts: [] };
  const cells = new Set(), seenActors = new Set();
  for (const actor of [...(state.squad || []), ...(state.allies || []), ...(state.enemies || []), ...(state.civilians || []), ...(state.survivors || [])]) {
    if (!actor || seenActors.has(actor) || actor.alive === false || actor.active === false || finite(actor.hp, 1) <= 0 || actor.vehicleId != null || !point(actor) || distance(actor, flare) > flare.radius || !indoors(state, actor)) continue;
    seenActors.add(actor);
    const x = clamp((Math.floor(actor.x / VEHICLE_RECON_LIMITS.contactCell) + .5) * VEHICLE_RECON_LIMITS.contactCell, 0, finite(world.width, Infinity));
    const y = clamp((Math.floor(actor.y / VEHICLE_RECON_LIMITS.contactCell) + .5) * VEHICLE_RECON_LIMITS.contactCell, 0, finite(world.height, Infinity));
    const key = `${x}:${y}`;
    if (cells.has(key)) continue;
    cells.add(key);
    flare.contacts.push(Object.freeze({ id: `${flare.id}:contact:${flare.contacts.length + 1}`, x, y,
      radius: VEHICLE_RECON_LIMITS.contactRadius, observedAt: now, expiresAt: flare.expiresAt, unconfirmed: true }));
    if (flare.contacts.length >= VEHICLE_RECON_LIMITS.maxContactsPerFlare) break;
  }
  recon.flares = recon.flares.filter(value => value.expiresAt > now);
  const own = recon.flares.filter(value => value.faction === faction);
  if (own.length >= VEHICLE_RECON_LIMITS.maxActivePerTeam) {
    const oldest = own[0];
    recon.flares = recon.flares.filter(value => value !== oldest);
  }
  recon.flares.push(flare);
  return flare;
}

/** Team visibility helper. Callers performing personal projection should pass
 * the viewer or enforce the crew seat's vision before using this fallback. */
export function reconCanReveal(state, faction, location, viewer = null) {
  if (!teams.includes(faction) || !point(location) || passengerClosed(state, viewer) || location.vehicleId != null || indoors(state, location)) return false;
  const now = finite(state.time);
  return flaresFor(state, faction).some(flare => flare.expiresAt > now && distance(flare, location) <= flare.radius);
}

export function updateVehicleRecon(state, dt) {
  if (!state?.vehicleRecon) return;
  const now = finite(state.time);
  state.vehicleRecon.flares = state.vehicleRecon.flares.filter(flare => flare.expiresAt > now).slice(-VEHICLE_RECON_LIMITS.maxActivePerTeam * teams.length);
}

export function publicVehicleRecon(state, faction, viewer = null) {
  if (!teams.includes(faction) || passengerClosed(state, viewer)) return { flares: [], contacts: [] };
  const now = finite(state.time), own = (state.vehicleRecon?.flares || []).filter(flare => flare.faction === faction && flare.expiresAt > now);
  return { flares: own.map(flare => ({ id: flare.id, x: flare.x, y: flare.y, radius: flare.radius, createdAt: flare.createdAt, expiresAt: flare.expiresAt })),
    contacts: own.flatMap(flare => flare.contacts.filter(contact => contact.expiresAt > now).map(contact => ({
      id: contact.id, x: contact.x, y: contact.y, radius: contact.radius, observedAt: contact.observedAt, expiresAt: contact.expiresAt, unconfirmed: true,
    }))) };
}
