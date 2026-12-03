// Actual squad actors occupy crew stations. All continuous driving and weapon
// control stays in the armor controller; this module owns discrete transitions.
import { getMovementSolids } from './building-geometry.mjs';
import { CREW_LIMITS, findArmoredVehicle, pointBlockedByVehicle, segmentVehicleEntry } from './armored-vehicles.mjs';
import { missionActionTarget, operationItem } from './operations.mjs';

export { CREW_LIMITS } from './armored-vehicles.mjs';
export const CREW_SEATS = Object.freeze(['driver', 'gunner']);
const standing = actor => !!actor?.alive && !actor.downed;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const human = (state, actor) => state.coop ? (state.humanIds || []).includes(actor.id) : actor.id === state.playerId;
const actorById = (state, id) => (state.squad || []).find(actor => actor.id === id);
const people = state => [...(state.squad || []), ...(state.allies || []), ...(state.enemies || []), ...(state.civilians || []), ...(state.survivors || [])];
const regroupRequests = new WeakMap();
const companionRequests = new WeakMap();
const REGROUP_DISTANCE = 150;
const REGROUP_REQUEST_SECONDS = 12;
const COMPANION_REQUEST_SECONDS = 30;
const reconnectReserved = (state, actor) => (state.reservedHumanIds || []).includes(actor.id) ||
  (state.multiplayer?.players || []).some(player => player.actorId === actor.id);

function rayHitsBox(from, to, box, radius = 0) {
  let near = 0, far = 1;
  const dx = to.x - from.x, dy = to.y - from.y;
  for (const [p, q] of [[-dx, from.x - box.x + radius], [dx, box.x + box.w + radius - from.x], [-dy, from.y - box.y + radius], [dy, box.y + box.h + radius - from.y]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; }
    else { const t = q / p; if (p < 0) near = Math.max(near, t); else far = Math.min(far, t); if (near > far) return false; }
  }
  return true;
}
function clearApproach(state, vehicle, from, to, radius = 0) {
  return !getMovementSolids(state.world).some(wall => rayHitsBox(from, to, wall, radius)) &&
    !(state.vehicles || []).some(other => other.id !== vehicle.id && Number.isFinite(segmentVehicleEntry(other, from, to, radius)));
}
export function vehicleForActor(state, actorOrId) {
  const actor = typeof actorOrId === 'object' ? actorOrId : actorById(state, actorOrId);
  if (!actor || actor.vehicleId == null || !CREW_SEATS.includes(actor.vehicleSeat)) return null;
  const vehicle = findArmoredVehicle(state, actor.vehicleId);
  return vehicle?.crewEnabled && vehicle.crew?.[actor.vehicleSeat] === actor.id ? vehicle : null;
}
export function vehicleStopped(vehicle) { return Math.abs(vehicle?.speed || 0) <= CREW_LIMITS.stoppedSpeed && !vehicle?.moving; }

function unsafeTankBoardingReason(vehicle) {
  if (vehicle?.kind !== 'tank') return null;
  if (vehicle.tankDamage?.fire === 'cookoff') return 'Ammunition is cooking off. Keep clear of this tank.';
  if (vehicle.tankDamage?.fire === 'burning') return 'This tank is burning. Extinguish the fire from outside before boarding.';
  return null;
}

function boardReason(state, actor, vehicle, seat) {
  if (!standing(actor)) return 'Only a standing squad member can board.';
  if (actor.vehicleId != null) return 'Already in a vehicle.';
  if (!vehicle?.crewEnabled || !['apc', 'tank'].includes(vehicle.kind) || vehicle.team === 'enemy') return 'No friendly crewable vehicle nearby.';
  const unsafe = unsafeTankBoardingReason(vehicle); if (unsafe) return unsafe;
  if (vehicle.wreck || vehicle.hp <= 0) return 'This vehicle is wrecked.';
  if (!vehicleStopped(vehicle)) return 'Wait for the vehicle to stop.';
  if (distance(actor, vehicle) > CREW_LIMITS.boardRange) return 'Move closer to the vehicle.';
  if (!clearApproach(state, vehicle, actor, vehicle, actor.radius || 13)) return 'Reach the vehicle from an open side.';
  if (seat && vehicle.crew?.[seat] != null) return 'That station is occupied.';
  if (!seat && CREW_SEATS.every(key => vehicle.crew?.[key] != null)) return 'Both crew stations are occupied.';
  return null;
}

/** Bounded hatch search. It never places an actor across a wall, in water,
 * another hull or another living person, including a downed casualty. */
export function vehicleExitPoint(state, vehicle, actor) {
  const angle = vehicle.angle || 0, radius = actor.radius || 13;
  const length = vehicle.hullLength || 82, width = vehicle.hullWidth || 44;
  const side = width / 2 + radius + 9, rear = -length / 2 - radius - 9;
  const preferred = actor.vehicleSeat === 'driver' ? -1 : 1;
  const candidates = [];
  for (const sign of [preferred, -preferred]) for (const along of [0, -length * .3, length * .3]) candidates.push({ along, across: side * sign });
  for (const across of [0, -width * .3, width * .3]) candidates.push({ along: rear, across });
  for (const { along, across } of candidates) {
    const point = { x: vehicle.x + Math.cos(angle) * along - Math.sin(angle) * across, y: vehicle.y + Math.sin(angle) * along + Math.cos(angle) * across };
    if (point.x < radius + 4 || point.y < radius + 4 || point.x > state.world.width - radius - 4 || point.y > state.world.height - radius - 4) continue;
    if (pointBlockedByVehicle(state, point.x, point.y, radius) || !clearApproach(state, vehicle, vehicle, point, radius)) continue;
    if (people(state).some(other => other.id !== actor.id && other.alive && other.vehicleId == null && distance(point, other) < radius + (other.radius || 13) + 3)) continue;
    return point;
  }
  return null;
}
function companionFor(state, actor, vehicle, seat) {
  return (state.squad || []).filter(other => other !== actor && !human(state, other) && !reconnectReserved(state, other) && !boardReason(state, other, vehicle, seat))
    .sort((a, b) => distance(a, vehicle) - distance(b, vehicle) || a.id - b.id)[0] || null;
}
function resetInfantry(actor) {
  actor.path = []; actor.pathTarget = null; actor.pathTimer = 0; actor.target = null; actor.moving = false;
  actor.observing = false; actor.nightVision = false; actor.scopeStability = 0; actor.bandageProgress = 0; actor.medicTarget = null;
  actor.coverPoint = null; actor.coverShelter = null; actor.formationGoal = null;
}
function occupy(vehicle, actor, seat) {
  vehicle.crew ||= { driver: null, gunner: null };
  vehicle.crew[seat] = actor.id; actor.vehicleId = vehicle.id; actor.vehicleSeat = seat;
  actor.x = vehicle.x; actor.y = vehicle.y; actor.angle = seat === 'gunner' ? vehicle.turretAngle : vehicle.angle;
  resetInfantry(actor);
}
function leave(vehicle, actor, point) {
  if (vehicle.crew?.[actor.vehicleSeat] === actor.id) vehicle.crew[actor.vehicleSeat] = null;
  actor.vehicleId = null; actor.vehicleSeat = null; actor.x = point.x; actor.y = point.y;
  resetInfantry(actor);
}
function resetCrewControl(state, vehicle) {
  const control = state.armorControl?.units.find(unit => unit.vehicleId === vehicle.id);
  if (control) { control.gunnerAuthority = null; control.triggerArmed = false; control.driveTarget = null; }
}

function activeCompanionRequests(state) {
  const requests = companionRequests.get(state);
  if (!requests) return [];
  for (const [vehicleId, request] of requests) {
    const requester = actorById(state, request.requesterId), companion = actorById(state, request.actorId);
    const vehicle = findArmoredVehicle(state, vehicleId);
    if (state.status !== 'playing' || state.time >= request.until || !standing(requester) || !human(state, requester) ||
      !vehicle?.crewEnabled || vehicle.wreck || vehicle.hp <= 0 || vehicle.team === 'enemy' || unsafeTankBoardingReason(vehicle) ||
      requester.vehicleId !== vehicle.id || requester.vehicleSeat !== request.requesterSeat ||
      vehicle.crew?.[request.requesterSeat] !== requester.id || vehicle.crew?.[request.seat] != null ||
      !standing(companion) || human(state, companion) || reconnectReserved(state, companion) || companion.vehicleId != null) requests.delete(vehicleId);
  }
  if (!requests.size) companionRequests.delete(state);
  return [...requests.values()];
}
function approachingCompanionFor(state, requester, vehicle) {
  const pending = activeCompanionRequests(state);
  return (state.squad || []).filter(actor => actor !== requester && standing(actor) && !human(state, actor) &&
    !reconnectReserved(state, actor) && actor.vehicleId == null && !pending.some(request => request.actorId === actor.id))
    .sort((a, b) => distance(a, vehicle) - distance(b, vehicle) || a.id - b.id)[0] || null;
}
function requestCompanionBoarding(state, requester, vehicle, seat) {
  const companion = approachingCompanionFor(state, requester, vehicle);
  if (!companion) return null;
  let requests = companionRequests.get(state);
  if (!requests) { requests = new Map(); companionRequests.set(state, requests); }
  requests.set(vehicle.id, { vehicleId: vehicle.id, actorId: companion.id, requesterId: requester.id,
    requesterSeat: requester.vehicleSeat, seat, until: state.time + COMPANION_REQUEST_SECONDS });
  return companion;
}

/** An explicitly requested companion walks to a real hatch. Arrival is still
 * checked by the ordinary board rules; this point never grants a remote seat. */
export function crewBoardTarget(state, actor) {
  const request = activeCompanionRequests(state).find(request => request.actorId === actor?.id);
  if (!request) return null;
  const vehicle = findArmoredVehicle(state, request.vehicleId);
  return vehicleStopped(vehicle) ? vehicleExitPoint(state, vehicle, { ...actor, vehicleSeat: request.seat }) : null;
}
function updateCompanionBoarding(state, hooks) {
  for (const request of activeCompanionRequests(state)) {
    const vehicle = findArmoredVehicle(state, request.vehicleId), actor = actorById(state, request.actorId);
    if (hooks.isReserved?.(state, actor) === true || boardReason(state, actor, vehicle, request.seat)) continue;
    occupy(vehicle, actor, request.seat); resetCrewControl(state, vehicle);
    companionRequests.get(state)?.delete(vehicle.id);
    hooks.radio?.(state, actor.name.toUpperCase(), `Aboard as ${request.seat}. Ready.`);
  }
}

/** An explicit on-foot Regroup/Ready request may call AI crew out of a held
 * vehicle. It never takes control from a human or a reconnect reservation. */
export function requestCrewRegroup(state, actorId = state?.playerId) {
  const actor = actorById(state || {}, actorId), phase = state?.stages?.[state.stageIndex];
  if (state?.status !== 'playing' || !standing(actor) || !human(state, actor) || actor.vehicleId != null || !phase || phase.crewTask) return false;
  const activeHumans = (state.squad || []).filter(person => human(state, person) && standing(person));
  if (activeHumans.some(person => person.vehicleId != null)) return false;
  const targets = [];
  for (const vehicle of state.vehicles || []) {
    if (!vehicle.crewEnabled || vehicle.team === 'enemy' || vehicle.wreck) continue;
    const occupants = CREW_SEATS.map(seat => actorById(state, vehicle.crew?.[seat])).filter(person => person?.alive && person.vehicleId === vehicle.id);
    if (!occupants.some(standing) || occupants.some(person => human(state, person) || reconnectReserved(state, person))) continue;
    targets.push({ vehicleId: vehicle.id, actorIds: occupants.map(person => person.id) });
  }
  if (!targets.length) { regroupRequests.delete(state); return false; }
  regroupRequests.set(state, { actorId, targets, stageId: phase.id ?? state.stageIndex, until: state.time + REGROUP_REQUEST_SECONDS });
  return true;
}

/** Mounted actors deliberately skip infantry AI. A stranded single AI crew
 * member therefore needs an explicit, physically safe return to foot duty.
 * Complete AI crews keep covering routine infantry work; crew objectives keep
 * their mounted requirements and already-present mounted people still count. */
export function updateCrewRegroup(state, hooks = {}) {
  const phase = state?.stages?.[state.stageIndex];
  if (state?.status !== 'playing' || !phase) return [];
  updateCompanionBoarding(state, hooks);
  let request = regroupRequests.get(state);
  if (request && (request.until < state.time || request.stageId !== (phase.id ?? state.stageIndex))) {
    regroupRequests.delete(state); request = null;
  }
  const requester = request && actorById(state, request.actorId);
  if (request && (!standing(requester) || !human(state, requester) || requester.vehicleId != null)) {
    regroupRequests.delete(state); request = null;
  }
  if (phase.crewTask) return [];
  const activeHumans = (state.squad || []).filter(actor => human(state, actor) && standing(actor));
  const footHumans = activeHumans.filter(actor => actor.vehicleId == null);
  if (!footHumans.length || footHumans.length !== activeHumans.length) return [];
  const requestedBy = request && footHumans.find(actor => actor.id === request.actorId);
  const wholeSquad = phase.requireSquadOnFoot === true || ['rally', 'escort', 'extract'].includes(phase.kind) ||
    phase.kind === 'hold' && state.stageIndex === state.stages.length - 1;
  const radius = Number.isFinite(phase.radius) ? phase.radius : 0;
  const humansAtRendezvous = wholeSquad && radius > 0 && footHumans.every(actor => distance(actor, phase) < radius);
  const deliveryItem = phase.kind === 'deliver' ? operationItem(state, phase.itemId) : null;
  const deliveryPoint = deliveryItem?.status === 'carried' ? missionActionTarget(state) : null;
  const deliveryHuman = deliveryPoint && footHumans.find(actor => distance(actor, deliveryPoint) < (radius || 65) + 160);
  const reserved = actor => reconnectReserved(state, actor) || hooks.isReserved?.(state, actor) === true;
  const released = [];
  for (const vehicle of state.vehicles || []) {
    if (!vehicle.crewEnabled || vehicle.team === 'enemy' || vehicle.wreck || !vehicleStopped(vehicle)) continue;
    const seated = CREW_SEATS.map(seat => actorById(state, vehicle.crew?.[seat]))
      .filter(actor => actor?.alive && actor.vehicleId === vehicle.id);
    const requestedVehicle = request?.targets.find(target => target.vehicleId === vehicle.id);
    if (seated.some(actor => human(state, actor) || reserved(actor)) || requestedVehicle && seated.some(actor => !requestedVehicle.actorIds.includes(actor.id))) {
      if (request) request.targets = request.targets.filter(target => target.vehicleId !== vehicle.id);
      continue;
    }
    if (!seated.length) continue;
    const occupants = seated.filter(standing);
    if (!occupants.length) continue;
    const explicitlyRequested = !!requestedBy && !!requestedVehicle;
    const target = explicitlyRequested ? requestedBy : footHumans.reduce((closest, actor) => !closest || distance(actor, vehicle) < distance(closest, vehicle) ? actor : closest, null);
    const mountedAlreadyPresent = phase.requireSquadOnFoot !== true && distance(vehicle, phase) < radius;
    const rendezvous = humansAtRendezvous && !mountedAlreadyPresent;
    const stranded = occupants.length === 1 && !vehicle.holdPosition && ['follow', 'move'].includes(state.order?.type) && distance(target, vehicle) > REGROUP_DISTANCE;
    // Item ownership stays with the actual soldier when control changes. If
    // that AI is still aboard, it cannot walk to or hand over the item. A
    // human reaching the receiving point calls only its carrier onto foot
    // duty; an explicit vehicle Hold can keep the other station covering.
    const requiredCarrier = deliveryHuman && occupants.find(actor => actor.id === deliveryItem.carrierId);
    const recallCrew = explicitlyRequested || rendezvous || stranded && !(humansAtRendezvous && mountedAlreadyPresent);
    const departing = recallCrew ? occupants : requiredCarrier ? [requiredCarrier] : [];
    if (!departing.length) continue;
    let changed = false;
    for (const actor of departing) {
      const point = vehicleExitPoint(state, vehicle, actor);
      if (!point) continue;
      leave(vehicle, actor, point); resetCrewControl(state, vehicle);
      hooks.onDismount?.(state, actor, actor === requiredCarrier ? deliveryHuman : target);
      released.push(actor.id); changed = true;
    }
    if (changed) hooks.radio?.(state, 'CREW', rendezvous ? 'Dismounting. Regrouping at the rendezvous.' : 'Dismounting. Regrouping on foot.');
    if (request && !occupants.some(actor => actor.vehicleId === vehicle.id)) request.targets = request.targets.filter(target => target.vehicleId !== vehicle.id);
  }
  if (request && !request.targets.length) regroupRequests.delete(state);
  return released;
}

/** AI crew abandon a burning tank through the same physical hatches used by
 * players. Human and reconnect-reserved occupants retain their own decisions. */
export function updateTankCrewSafety(state, hooks = {}) {
  if (state?.status !== 'playing') return [];
  const released = [];
  for (const vehicle of state.vehicles || []) {
    if (!vehicle.crewEnabled || vehicle.kind !== 'tank' || vehicle.wreck || vehicle.tankDamage?.fire !== 'burning') continue;
    const driver = actorById(state, vehicle.crew?.driver);
    if (standing(driver) && !human(state, driver) && !reconnectReserved(state, driver)) {
      vehicle.speed = 0; vehicle.moving = false; vehicle.engineRunning = false;
    }
    if (!vehicleStopped(vehicle)) continue;
    let changed = false;
    for (const seat of CREW_SEATS) {
      const actor = actorById(state, vehicle.crew?.[seat]);
      if (!standing(actor) || human(state, actor) || reconnectReserved(state, actor)) continue;
      const point = vehicleExitPoint(state, vehicle, actor);
      if (!point) continue;
      leave(vehicle, actor, point); resetCrewControl(state, vehicle);
      hooks.onEvacuate?.(state, actor, vehicle);
      released.push(actor.id); changed = true;
    }
    if (changed) hooks.radio?.(state, 'CREW', 'Fire in the tank! Bailing out. Keep clear of the ammunition.');
  }
  return released;
}

/** The same validation supplies UI reasons and authoritative transition rules. */
export function getVehicleCrewStatus(state, actorId = state?.playerId) {
  const actor = actorById(state || {}, actorId), mountedVehicle = vehicleForActor(state || {}, actor);
  const candidate = mountedVehicle || (state?.vehicles || []).filter(vehicle => vehicle.crewEnabled && vehicle.team !== 'enemy' && actor && distance(actor, vehicle) <= CREW_LIMITS.boardRange)
    .sort((a, b) => distance(actor, a) - distance(actor, b))[0] || null;
  const seat = mountedVehicle ? actor.vehicleSeat : null, opposite = seat === 'driver' ? 'gunner' : 'driver';
  const stopped = !!candidate && vehicleStopped(candidate), exitPoint = mountedVehicle && stopped ? vehicleExitPoint(state, candidate, actor) : null;
  const reason = boardReason(state, actor, candidate), freeSeat = CREW_SEATS.find(key => candidate?.crew?.[key] == null);
  const nearbyCompanion = !mountedVehicle && !reason && freeSeat ? companionFor(state, actor, candidate, freeSeat === 'driver' ? 'gunner' : 'driver') : null;
  const boardingCompanion = nearbyCompanion || (!mountedVehicle && !reason && CREW_SEATS.every(key => candidate?.crew?.[key] == null) ? approachingCompanionFor(state, actor, candidate) : null);
  return { mounted: !!mountedVehicle, vehicle: candidate, seat, speed: candidate?.speed || 0, stopped,
    stations: { driver: actorById(state || {}, candidate?.crew?.driver) || null, gunner: actorById(state || {}, candidate?.crew?.gunner) || null },
    canBoard: !mountedVehicle && !reason, boardReason: reason,
    canExit: !!mountedVehicle && standing(actor) && stopped && !!exitPoint,
    exitReason: !mountedVehicle ? null : !standing(actor) ? 'This crew member needs assistance.' : !stopped ? 'Stop the vehicle before dismounting.' : !exitPoint ? 'All exits are blocked. Move to open ground.' : null,
    canSwitch: !!mountedVehicle && standing(actor) && stopped && !candidate.wreck && !unsafeTankBoardingReason(candidate) && candidate.crew?.[opposite] == null,
    switchReason: mountedVehicle ? unsafeTankBoardingReason(candidate) : null,
    nearbyCompanion, boardingCompanion };
}

/** Only an authenticated current human actor may request a discrete action.
 * withCompanion is explicit permission to board one nearby existing AI actor. */
export function requestVehicleAction(state, actorId, payload = {}) {
  const actor = actorById(state || {}, actorId);
  const reject = reason => ({ ok: false, reason });
  if (state?.status !== 'playing' || !standing(actor) || !human(state, actor)) return reject('Choose your standing squad member first.');
  if (!payload || typeof payload !== 'object' || !['board', 'exit', 'seat'].includes(payload.action)) return reject('Unknown vehicle action.');
  if (payload.seat !== undefined && !CREW_SEATS.includes(payload.seat)) return reject('Choose the driver or gunner station.');
  const mounted = vehicleForActor(state, actor);
  if (payload.action === 'board') {
    const vehicle = payload.vehicleId !== undefined ? findArmoredVehicle(state, payload.vehicleId) : getVehicleCrewStatus(state, actorId).vehicle;
    const seat = payload.seat || CREW_SEATS.find(key => vehicle?.crew?.[key] == null);
    const reason = boardReason(state, actor, vehicle, seat); if (reason) return reject(reason);
    const companionSeat = seat === 'driver' ? 'gunner' : 'driver';
    const companion = payload.withCompanion === true && vehicle.crew?.[companionSeat] == null ? companionFor(state, actor, vehicle, companionSeat) : null;
    occupy(vehicle, actor, seat); if (companion) occupy(vehicle, companion, companionSeat);
    const pendingCompanion = payload.withCompanion === true && !companion && vehicle.crew?.[companionSeat] == null ? requestCompanionBoarding(state, actor, vehicle, companionSeat) : null;
    resetCrewControl(state, vehicle);
    return { ok: true, reason: null, vehicleId: vehicle.id, seat, companionId: companion?.id ?? null, pendingCompanionId: pendingCompanion?.id ?? null };
  }
  if (!mounted || payload.vehicleId !== undefined && payload.vehicleId !== mounted.id && payload.vehicleId !== mounted.armorKey) return reject('You are not in that vehicle.');
  if (!vehicleStopped(mounted)) return reject('Stop the vehicle before changing stations or dismounting.');
  if (payload.action === 'seat') {
    const seat = payload.seat || (actor.vehicleSeat === 'driver' ? 'gunner' : 'driver');
    if (mounted.wreck) return reject('This vehicle is wrecked. Dismount when an exit is clear.');
    if (unsafeTankBoardingReason(mounted)) return reject('Fire aboard. Dismount through a clear hatch instead of changing stations.');
    if (seat === actor.vehicleSeat) return reject('Already at that station.');
    if (mounted.crew[seat] != null) return reject('That station is occupied.');
    mounted.crew[actor.vehicleSeat] = null; occupy(mounted, actor, seat);
    resetCrewControl(state, mounted);
    return { ok: true, reason: null, vehicleId: mounted.id, seat };
  }
  const point = vehicleExitPoint(state, mounted, actor); if (!point) return reject('All exits are blocked. Move to open ground.');
  leave(mounted, actor, point);
  resetCrewControl(state, mounted);
  return { ok: true, reason: null, vehicleId: mounted.id, seat: null };
}

/** Keep one authoritative occupant per station and carry the same actor with
 * the hull. Downed crew can be recovered through a newly cleared hatch. */
export function syncVehicleCrew(state) {
  const occupied = new Set();
  for (const vehicle of state.vehicles || []) {
    if (!vehicle.crewEnabled) continue;
    vehicle.crew ||= { driver: null, gunner: null };
    for (const seat of CREW_SEATS) {
      const actor = actorById(state, vehicle.crew[seat]);
      if (!actor || !actor.alive || actor.vehicleId !== vehicle.id || actor.vehicleSeat !== seat || occupied.has(actor.id)) { vehicle.crew[seat] = null; continue; }
      occupied.add(actor.id); actor.x = vehicle.x; actor.y = vehicle.y; actor.angle = seat === 'gunner' ? vehicle.turretAngle : vehicle.angle;
      actor.moving = false; actor.observing = false; actor.nightVision = false; actor.scopeStability = 0;
      if (actor.downed && vehicleStopped(vehicle)) { const point = vehicleExitPoint(state, vehicle, actor); if (point) leave(vehicle, actor, point); }
    }
  }
  for (const actor of state.squad || []) if (actor.vehicleId != null && !vehicleForActor(state, actor)) { actor.vehicleId = null; actor.vehicleSeat = null; }
}

/** Armor absorbs small arms. Penetrating explosives injure the actual crew;
 * a wreck stops immediately and evacuates those same injured actors. An
 * impossible escape from a burning wreck is fatal, never a wall teleport. */
export function applyVehicleCrewDamage(state, vehicle, hit, result, hooks = {}) {
  if (!vehicle.crewEnabled || !result.accepted || result.damage <= 0) return;
  const explosive = ['40mm', 'rocket', 'cannon', 'demolition'].includes(hit.kind);
  if (!explosive && !result.destroyed) return;
  const occupants = CREW_SEATS.map(seat => actorById(state, vehicle.crew?.[seat])).filter(actor => actor?.alive);
  for (const actor of occupants) {
    const injury = result.destroyed ? Math.min(90, Math.max(55, result.damage * .28 + 35)) : Math.min(38, result.damage * .15);
    hooks.damage?.(state, actor, injury, hit.sourceId, 'blast');
  }
  if (result.destroyed || occupants.some(actor => actor.downed)) { vehicle.speed = 0; vehicle.moving = false; vehicle.engineRunning = false; }
  for (const actor of occupants) {
    if (!result.destroyed && !actor.downed) continue;
    const point = vehicleExitPoint(state, vehicle, actor);
    if (point) leave(vehicle, actor, point);
    else if (result.destroyed) {
      hooks.damage?.(state, actor, actor.hp || 1, hit.sourceId, 'blast');
      actor.alive = false; actor.downed = true; actor.deathTime = state.time;
      vehicle.crew[actor.vehicleSeat] = null; actor.vehicleId = null; actor.vehicleSeat = null;
      hooks.radio?.(state, 'RADIO', `${actor.name} could not escape the wreck. The exits were blocked.`);
    }
  }
}
