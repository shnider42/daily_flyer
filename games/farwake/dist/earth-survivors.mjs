/** Physical named survivors are shared; a captain's investigation and credit are personal. */
import { EARTH_CAMPAIGN } from './earth-campaign-content.mjs';
import { earthAftermathDefinitions } from './earth-aftermath-content.mjs';
import { systemBodyPosition } from './system-space.mjs';
import { medicalDestination } from './medical-recovery.mjs';

const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9:_-]{1,160}$/.test(value);
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
export const earthSurvivorDefinitions = () => [EARTH_CAMPAIGN, ...earthAftermathDefinitions()].flatMap(definition => definition.stages.filter(step => step.kind === 'earth-rescue').map(pickup => ({
  definition, pickup, delivery: definition.stages.find(step => step.kind === 'earth-deliver' && step.rescueId === pickup.id)
})));

export function earthSurvivorDefinition(step) {
  return earthSurvivorDefinitions().find(({ definition, pickup, delivery }) => (!step?.threadId || definition.id === step.threadId) && (pickup.id === step?.id || delivery?.id === step?.id)) || null;
}

export function normalizeEarthRecovery(raw, definition) {
  if (!raw || !identifier(raw.survivorId) || !identifier(raw.systemId) || !identifier(raw.anchorBody)) return null;
  const pickup = definition.stages.find(step => step.kind === 'earth-rescue' && step.passenger.id === raw.survivorId);
  if (!pickup) return null;
  const pickupIndex = definition.stages.indexOf(pickup), deliveryIndex = definition.stages.findIndex(step => step.kind === 'earth-deliver' && step.rescueId === pickup.id);
  const resumeStage = Math.max(pickupIndex + 1, Math.min(deliveryIndex, Math.floor(finite(raw.resumeStage, pickupIndex + 1))));
  return { survivorId: pickup.passenger.id, systemId: raw.systemId, anchorBody: raw.anchorBody, offsetX: Math.max(-2000, Math.min(2000, finite(raw.offsetX, 240))), offsetY: Math.max(-2000, Math.min(2000, finite(raw.offsetY, 160))), resumeStage };
}

/** A capsule is stabilized by the local rescue service, never sent back across the chart. */
export function earthRecoveryLocation(game, shipId, survivorId, resumeStage) {
  const context = game._earthFlightContext?.(shipId);
  const systemId = context?.systemId || game.state.systemId;
  const original = game.galaxy.find(system => system.id === systemId) || game.currentSystem;
  const system = game.system?.id === systemId ? game.system : { ...original, bodies: original.bodies.map((body, index) => ({ ...body, ...systemBodyPosition(body, index, original.id) })) };
  const ship = context?.ship || game.state.ship;
  let destination;
  // Quarantine recovery goes through the public refuge, even for a captain who
  // once had landing permission. A lost carrier cannot bring a capsule ashore.
  if (systemId === 'sol') destination = system.bodies.find(body => body.id === 'threshold');
  else {
    const medical = medicalDestination(game, { system, position: ship });
    destination = system.bodies.find(body => body.id === medical?.bodyId);
  }
  destination ||= system.bodies.filter(body => body.landable !== false && body.portServices !== false && ['station', 'planet', 'moon'].includes(body.kind)).sort((a, b) => Math.hypot(a.x - finite(ship.x), a.y - finite(ship.y)) - Math.hypot(b.x - finite(ship.x), b.y - finite(ship.y)) || a.id.localeCompare(b.id))[0];
  if (!destination) return null;
  return { survivorId, systemId, anchorBody: destination.id, offsetX: Math.min(1900, finite(destination.radius, 160) + 180), offsetY: 120, resumeStage };
}

export function sharedEarthSurvivor(game, step) {
  const entry = earthSurvivorDefinition(step);
  return entry ? game._earthSurvivors?.people?.[entry.pickup.passenger.id] || null : null;
}

export function writeSharedEarthSurvivor(game, step, patch) {
  const registry = game._earthSurvivors, entry = earthSurvivorDefinition(step);
  if (!registry || !entry) return null;
  registry.people ||= {};
  const id = entry.pickup.passenger.id;
  return registry.people[id] = { status: 'waiting', shipId: null, captainId: null, deliveredBy: null, recovery: null, ...registry.people[id], ...patch };
}

/** Returning captains inspect a current custody/arrival record at the real recipient. */
export function earthSurvivorReception(game, step, record) {
  const entry = earthSurvivorDefinition(step), person = sharedEarthSurvivor(game, step);
  if (!entry?.delivery || !['aboard', 'delivered'].includes(person?.status)) return null;
  if (step.kind === 'earth-deliver' && person.status !== 'delivered' && !record?.earth?.verified?.includes(entry.pickup.passenger.id)) return null;
  return { ...entry.delivery.at, survivorId: entry.pickup.passenger.id, name: entry.pickup.passenger.name, status: person.status, shipId: person.shipId, label: `${entry.pickup.passenger.name} · ${person.status === 'delivered' ? 'arrival record' : 'current custody record'}` };
}

export function sharedEarthSurvivorBerths(registry, shipId) {
  return Object.values(registry?.people || {}).filter(person => person.status === 'aboard' && person.shipId === shipId).length;
}

export function normalizeSharedEarthSurvivors(raw) {
  const people = {};
  for (const { definition, pickup } of earthSurvivorDefinitions()) {
    const value = raw?.people?.[pickup.passenger.id];
    if (!value || !['waiting', 'aboard', 'delivered'].includes(value.status)) continue;
    const shipId = identifier(value.shipId) ? value.shipId : null;
    if (value.status === 'aboard' && !shipId) continue;
    people[pickup.passenger.id] = { status: value.status, shipId: value.status === 'aboard' ? shipId : null, captainId: identifier(value.captainId) ? value.captainId : null,
      deliveredBy: identifier(value.deliveredBy) ? value.deliveredBy : null, recovery: normalizeEarthRecovery(value.recovery, definition) };
  }
  return { version: 1, people };
}
