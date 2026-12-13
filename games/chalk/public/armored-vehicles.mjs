// Bounded armor shared by human crews and AI. Public poses live in s.vehicles; routes,
// target selection and weapon timers live only in the private s.armorControl.
import { getMovementSolids, getSolidWalls } from './building-geometry.mjs';
import { polygonsOverlap } from './terrain-geometry.mjs';
import { missionLayoutDefinition } from './mission-layouts.mjs';
import { initializeTankDamage, applyTankDamage, advanceTankDamage, tankCapabilities, tankRepairPlan, repairTankComponent, publicTankDamage } from './tank-damage.mjs';
import { getVehicleProfile, vehicleSeats } from './vehicle-profiles.mjs';
import { publicVehicleOperation } from './vehicle-operation.mjs';
import { ballisticProfile } from './combat-profiles.mjs';
import { canSpawnProjectile } from './projectile-ballistics.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const standing = actor => actor?.alive && !actor.downed;
const activeHull = vehicle => vehicle && vehicle.collidable !== false && ['tank', 'apc', 'truck'].includes(vehicle.kind);
const shapes = {
  tank: { hullLength: 94, hullWidth: 56, maxHp: 420, speed: 43, armored: true },
  apc: { hullLength: 82, hullWidth: 44, maxHp: 260, speed: 49, armored: true },
  truck: { hullLength: 76, hullWidth: 40, maxHp: 180, speed: 55, armored: false },
};
export const ARMOR_LIMITS = Object.freeze({ maxIndependent: 5, defaultIndependent: 2, cannonRange: 820, mgRange: 580, repairDuration: 6, repairRange: 112 });
export const CREW_LIMITS = Object.freeze({ boardRange: 112, stoppedSpeed: 3, forwardSpeed: 86, reverseSpeed: 43, acceleration: 68, brake: 155, turnRate: 1.05 });
export const TANK_CREW = Object.freeze({ reloadSeconds: 6, turretRate: 1.05, forwardSpeed: 73, reverseSpeed: 34, turnRate: .78, cannonRange: 1500 });

function localPoint(vehicle, point) {
  const dx = point.x - vehicle.x, dy = point.y - vehicle.y, angle = vehicle.angle || 0;
  return { x: dx * Math.cos(angle) + dy * Math.sin(angle), y: -dx * Math.sin(angle) + dy * Math.cos(angle) };
}
function dimensions(vehicle) {
  const shape = shapes[vehicle.kind] || shapes.truck;
  return { length: vehicle.hullLength || shape.hullLength, width: vehicle.hullWidth || shape.hullWidth };
}
function segmentBoxEntry(a, b, box, padding = 0) {
  let low = 0, high = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - box.x + padding], [dx, box.x + box.w + padding - a.x], [-dy, a.y - box.y + padding], [dy, box.y + box.h + padding - a.y]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return Infinity; }
    else { const t = q / p; if (p < 0) low = Math.max(low, t); else high = Math.min(high, t); if (low > high) return Infinity; }
  }
  return low;
}

/** Conservative world-space AABB of the oriented physical hull, suitable for
 * render culling. Segment/point helpers below test the actual oriented hull. */
export function vehicleHull(vehicle) {
  const { length, width } = dimensions(vehicle), angle = vehicle.angle || 0;
  const w = Math.abs(Math.cos(angle)) * length + Math.abs(Math.sin(angle)) * width;
  const h = Math.abs(Math.sin(angle)) * length + Math.abs(Math.cos(angle)) * width;
  return { x: vehicle.x - w / 2, y: vehicle.y - h / 2, w, h, vehicleId: vehicle.id, material: 'metal', kind: 'vehicle-hull' };
}

export function segmentVehicleEntry(vehicle, from, to, padding = 0) {
  if (!activeHull(vehicle)) return Infinity;
  const { length, width } = dimensions(vehicle);
  return segmentBoxEntry(localPoint(vehicle, from), localPoint(vehicle, to), { x: -length / 2, y: -width / 2, w: length, h: width }, padding);
}

export function pointBlockedByVehicle(state, x, y, radius = 13, ignoreId = null) {
  const point = { x, y };
  return (state.vehicles || []).some(vehicle => vehicle.id !== ignoreId && activeHull(vehicle) && segmentVehicleEntry(vehicle, point, point, radius) === 0);
}

/** A firing/visibility ray originating inside its own hull may leave it. Other
 * hulls, including wrecks, still block the ray. The optional id is explicit. */
export function vehiclesBlockLine(state, from, to, ignoreId = null) {
  return (state.vehicles || []).some(vehicle => vehicle.id !== ignoreId && activeHull(vehicle) &&
    segmentVehicleEntry(vehicle, from, from) !== 0 && Number.isFinite(segmentVehicleEntry(vehicle, from, to)));
}

/** Convoy identity is captured before independent armor is added. Never infer
 * followers from positions in the heterogeneous vehicles array. */
export function convoyVehicles(state) {
  return (state.convoyVehicleIds || []).map(id => (state.vehicles || []).find(vehicle => vehicle.id === id)).filter(Boolean);
}
export function convoyLead(state) { return convoyVehicles(state)[0] || null; }
export function findArmoredVehicle(state, id) { return (state.vehicles || []).find(vehicle => vehicle.id === id || vehicle.armorKey === id) || null; }

function normalizeVehicle(vehicle) {
  if (!activeHull(vehicle)) return;
  const shape = shapes[vehicle.kind], profile = getVehicleProfile(vehicle);
  vehicle.team ||= 'ally'; vehicle.name ||= vehicle.kind === 'truck' ? 'Transport' : 'Escort carrier';
  vehicle.hullLength ||= profile?.hullLength || shape.hullLength; vehicle.hullWidth ||= profile?.hullWidth || shape.hullWidth;
  vehicle.w = vehicle.hullLength; vehicle.h = vehicle.hullWidth;
  vehicle.armored = shape.armored; vehicle.maxHp ||= vehicle.hp > 0 ? Math.max(vehicle.hp, shape.maxHp) : shape.maxHp;
  vehicle.hp = Number.isFinite(vehicle.hp) ? Math.max(0, vehicle.hp) : vehicle.maxHp;
  vehicle.maxMobility ||= 100; vehicle.mobility = vehicle.disabled ? 0 : Number.isFinite(vehicle.mobility) ? vehicle.mobility : vehicle.maxMobility;
  vehicle.disabled = vehicle.mobility <= 0; vehicle.wreck = vehicle.hp <= 0; vehicle.destroyed = vehicle.wreck;
  vehicle.turretAngle = Number.isFinite(vehicle.turretAngle) ? vehicle.turretAngle : vehicle.angle || 0;
  vehicle.ammo ||= { cannon: 0, mg: vehicle.kind === 'apc' ? 72 : 0 };
  vehicle.preparing = false; vehicle.preparingUntil = 0; vehicle.holdPosition ||= false;
  vehicle.repairProgress = 0; vehicle.repairLocked ||= false;
  vehicle.visible = vehicle.team !== 'enemy';
  if (vehicle.crewEnabled === true && ['apc', 'tank'].includes(vehicle.kind) && (profile || vehicle.team !== 'enemy')) {
    vehicle.crew = Object.fromEntries(vehicleSeats(vehicle).map(seat => [seat, vehicle.crew?.[seat] ?? null]));
    vehicle.speed = 0; vehicle.moving = false; vehicle.engineRunning = false; vehicle.repairLocked = false;
    if (vehicle.kind === 'tank') vehicle.cannonReload = 0;
  }
  initializeTankDamage(vehicle);
}

function controller(vehicle, definition = {}) {
  return { vehicleId: vehicle.id, route: (definition.route || []).map(point => ({ ...point })), routeIndex: 0,
    loop: !!definition.loop, active: vehicle.crewEnabled || definition.active !== false, locked: !vehicle.crewEnabled && definition.active === false,
    convoy: !!definition.convoy, targetId: null, targetType: null, planIn: .2 + (vehicle.id % 5) * .07,
    cannonIn: vehicle.crewEnabled ? 0 : vehicle.team === 'enemy' ? 7 : 4, mgIn: 1.2, warmup: 0, burst: 0,
    speed: shapes[vehicle.kind]?.speed || 45 };
}

export function initializeArmoredVehicles(state) {
  state.vehicles ||= [];
  // Idempotent initialization is useful for old replays/hydration, without
  // copying hidden controllers into client prediction state.
  if (state.armorControl?.version === 1) return;
  state.convoyVehicleIds ||= state.convoyRoute ? state.vehicles.filter(vehicle => activeHull(vehicle) && !vehicle.armorKey).map(vehicle => vehicle.id) : [];
  state.armorControl = { version: 1, units: [] };
  for (const vehicle of state.vehicles) {
    normalizeVehicle(vehicle);
    if (['apc', 'tank'].includes(vehicle.kind) && !vehicle.wreck) state.armorControl.units.push(controller(vehicle, { convoy: state.convoyVehicleIds.includes(vehicle.id), active: true }));
  }
  const profile = missionLayoutDefinition(state.missionIndex), definitions = profile?.armor || [];
  const limit = Number.isFinite(profile?.armorLimit) ? clamp(Math.floor(profile.armorLimit), 0, ARMOR_LIMITS.maxIndependent) : ARMOR_LIMITS.defaultIndependent;
  for (const definition of definitions.slice(0, limit)) {
    const vehicle = { id: ++state.nextId, kind: definition.kind, armorKey: definition.key, name: definition.name,
      team: definition.team, x: definition.x, y: definition.y, angle: definition.angle || 0,
      disabled: !!definition.disabled, active: definition.active !== false, hp: definition.hp ?? shapes[definition.kind].maxHp,
      maxHp: definition.maxHp, mobility: definition.mobility, maxMobility: definition.maxMobility, crewEnabled: definition.crewEnabled === true,
      directionalArmor: definition.directionalArmor === true,
      ammo: { cannon: definition.cannonAmmo || 0, mg: definition.mgAmmo || 0 }, convoy: !!definition.convoy };
    normalizeVehicle(vehicle); state.vehicles.push(vehicle);
    const control = controller(vehicle, definition);
    vehicle.repairLocked = control.locked;
    state.armorControl.units.push(control);
    if (definition.convoy) {
      state.convoyVehicleIds.push(vehicle.id);
      state.convoyRoute = definition.route.map(point => ({ ...point }));
      state.convoyIndex = 0; state.convoyClear = 0; state.convoyCleared = [];
    }
  }
}

// Exact separating-axis overlap between an oriented vehicle and a world AABB.
function hullOverlapsRect(vehicle, obstacle, padding = 0) {
  const { length, width } = dimensions(vehicle), angle = vehicle.angle || 0;
  if (obstacle.points?.length >= 3) {
    const along = { x: Math.cos(angle), y: Math.sin(angle) }, across = { x: -Math.sin(angle), y: Math.cos(angle) };
    const halfLength = length / 2 + padding, halfWidth = width / 2 + padding;
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) => ({
      x: vehicle.x + along.x * halfLength * a + across.x * halfWidth * b,
      y: vehicle.y + along.y * halfLength * a + across.y * halfWidth * b,
    }));
    return polygonsOverlap(corners, obstacle.points);
  }
  const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: Math.cos(angle), y: Math.sin(angle) }, { x: -Math.sin(angle), y: Math.cos(angle) }];
  const delta = { x: obstacle.x + obstacle.w / 2 - vehicle.x, y: obstacle.y + obstacle.h / 2 - vehicle.y };
  const along = axes[2], across = axes[3];
  return axes.every(axis => {
    const vehicleRadius = Math.abs(axis.x * along.x + axis.y * along.y) * (length / 2 + padding) + Math.abs(axis.x * across.x + axis.y * across.y) * (width / 2 + padding);
    const obstacleRadius = Math.abs(axis.x) * obstacle.w / 2 + Math.abs(axis.y) * obstacle.h / 2;
    return Math.abs(delta.x * axis.x + delta.y * axis.y) < vehicleRadius + obstacleRadius;
  });
}

// Both vehicles can be turning. Testing the other's enclosing AABB invents
// solid corners and can stop two non-touching carriers forever at a junction.
function hullOverlapsHull(vehicle, other, padding = 0) {
  const a = dimensions(vehicle), b = dimensions(other), angleA = vehicle.angle || 0, angleB = other.angle || 0;
  const alongA = { x: Math.cos(angleA), y: Math.sin(angleA) }, acrossA = { x: -alongA.y, y: alongA.x };
  const alongB = { x: Math.cos(angleB), y: Math.sin(angleB) }, acrossB = { x: -alongB.y, y: alongB.x };
  const dx = other.x - vehicle.x, dy = other.y - vehicle.y;
  const dot = (axis, basis) => Math.abs(axis.x * basis.x + axis.y * basis.y);
  // Share the safety gap between the two hulls. Padding only the proposed
  // hull makes clearance asymmetric at different headings: one tank can
  // legally move into a pose from which the other cannot take any short step.
  const margin = padding / 2;
  return [alongA, acrossA, alongB, acrossB].every(axis => {
    const radiusA = dot(axis, alongA) * (a.length / 2 + margin) + dot(axis, acrossA) * (a.width / 2 + margin);
    const radiusB = dot(axis, alongB) * (b.length / 2 + margin) + dot(axis, acrossB) * (b.width / 2 + margin);
    return Math.abs(dx * axis.x + dy * axis.y) < radiusA + radiusB;
  });
}

/** Use for convoy movement too. The caller supplies the proposed pose; this
 * checks hull geometry, other hulls and all living people, including casualties. */
export function vehiclePoseClear(state, vehicle, pose) {
  const proposed = { ...vehicle, ...pose }, bounds = vehicleHull(proposed);
  if (bounds.x < 4 || bounds.y < 4 || bounds.x + bounds.w > state.world.width - 4 || bounds.y + bounds.h > state.world.height - 4) return false;
  // Reject distant cover before allocating SAT axes or river-edge polygons.
  // The three-unit oriented safety margin expands either AABB axis by at
  // most 3 * sqrt(2), so five units conservatively retains every possible hit.
  if (getMovementSolids(state.world).some(obstacle =>
    obstacle.x <= bounds.x + bounds.w + 5 && obstacle.y <= bounds.y + bounds.h + 5 &&
    obstacle.x + obstacle.w >= bounds.x - 5 && obstacle.y + obstacle.h >= bounds.y - 5 &&
    hullOverlapsRect(proposed, obstacle, 3))) return false;
  for (const other of state.vehicles || []) if (other.id !== vehicle.id && activeHull(other) && hullOverlapsHull(proposed, other, 5)) return false;
  for (const actor of [...(state.squad || []), ...(state.allies || []), ...(state.enemies || []), ...(state.civilians || []), ...(state.survivors || [])]) {
    // Use the same physical radius as infantry collision. Extra invisible
    // padding here would deadlock a carrier beside a legally standing escort.
    if (actor.alive && actor.vehicleId == null && segmentVehicleEntry(proposed, actor, actor, actor.radius || 13) === 0) return false;
  }
  return true;
}

function moveAlongRoute(state, vehicle, control, dt) {
  if (control.convoy || !control.active || control.locked || vehicle.holdPosition || vehicle.disabled || vehicle.wreck || !control.route.length) return;
  let target = control.route[control.routeIndex];
  if (distance(vehicle, target) < 5) {
    if (control.routeIndex + 1 < control.route.length) control.routeIndex++;
    else if (control.loop) control.routeIndex = 0;
    else { control.active = false; vehicle.active = false; vehicle.moving = false; return; }
    target = control.route[control.routeIndex];
  }
  moveVehicleToward(state, vehicle, target, control.speed, dt);
}

/** Shared route/convoy movement. Advances in short physical steps, turns only
 * when its hull fits, and yields to people; never teleports or crushes actors. */
export function moveVehicleToward(state, vehicle, target, speed, dt) {
  if (!activeHull(vehicle) || !tankCapabilities(vehicle).canMove || vehicle.holdPosition || !target || !Number.isFinite(dt) || dt <= 0) {
    if (vehicle) vehicle.moving = false; return false;
  }
  const before = { x: vehicle.x, y: vehicle.y };
  const desired = Math.atan2(target.y - vehicle.y, target.x - vehicle.x);
  const turn = clamp(angleDelta(vehicle.angle || 0, desired), -.72 * dt, .72 * dt);
  const pose = { x: vehicle.x, y: vehicle.y, angle: (vehicle.angle || 0) + turn };
  if (vehiclePoseClear(state, vehicle, pose)) {
    if (!tankCapabilities(vehicle).canTraverse) vehicle.turretAngle += angleDelta(vehicle.angle || 0, pose.angle);
    vehicle.angle = pose.angle;
  }
  if (Math.abs(angleDelta(vehicle.angle, desired)) > .18) { vehicle.moving = false; return false; }
  const travel = Math.min(distance(vehicle, target), Math.max(0, speed) * dt), steps = Math.max(1, Math.ceil(travel / 4));
  vehicle.moving = false;
  for (let index = 0; index < steps; index++) {
    const next = { x: vehicle.x + Math.cos(desired) * travel / steps, y: vehicle.y + Math.sin(desired) * travel / steps, angle: vehicle.angle };
    if (!vehiclePoseClear(state, vehicle, next)) break;
    vehicle.x = next.x; vehicle.y = next.y; vehicle.moving = true;
  }
  return distance(before, vehicle) > .001;
}

function muzzle(vehicle, angle = vehicle.turretAngle, weapon = 'tank-cannon') {
  const { length, width } = dimensions(vehicle), relative = angle - (vehicle.angle || 0);
  const edge = Math.min(length / 2 / Math.max(.00001, Math.abs(Math.cos(relative))), width / 2 / Math.max(.00001, Math.abs(Math.sin(relative))));
  const reach = weapon === 'vehicle-mg' ? edge + 5 : length / 2 + 15;
  return { x: vehicle.x + Math.cos(angle) * reach, y: vehicle.y + Math.sin(angle) * reach };
}
function visibleTarget(state, vehicle, target, hooks) {
  const capabilities = tankCapabilities(vehicle);
  const visionRange = (vehicle.ammo.cannon > 0 && capabilities.canFireCannon ? ARMOR_LIMITS.cannonRange : ARMOR_LIMITS.mgRange) * capabilities.visionScale;
  if (distance(vehicle, target) > visionRange) return false;
  const angle = Math.atan2(target.y - vehicle.y, target.x - vehicle.x), start = muzzle(vehicle, angle);
  let end = target;
  if (activeHull(target)) {
    const entry = segmentVehicleEntry(target, start, target), length = Math.max(1, distance(start, target));
    if (Number.isFinite(entry)) end = { x: start.x + (target.x - start.x) * Math.max(0, entry - 3 / length), y: start.y + (target.y - start.y) * Math.max(0, entry - 3 / length) };
  }
  // Include the path to the muzzle: a barrel close to a wall must not spawn a
  // round through the wall simply because its drawn tip extends beyond it.
  return !getSolidWalls(state.world).some(obstacle => Number.isFinite(segmentBoxEntry(vehicle, end, obstacle))) &&
    !vehiclesBlockLine(state, vehicle, end, vehicle.id) && (!hooks.combatLOS || hooks.combatLOS(state, vehicle, end));
}
function opposingActors(state, vehicle) { return (vehicle.team === 'enemy' ? [...(state.squad || []), ...(state.allies || [])] : state.enemies || []).filter(actor => actor.vehicleId == null); }
function selectTarget(state, vehicle, hooks) {
  const capabilities = tankCapabilities(vehicle), hasCannon = vehicle.ammo.cannon > 0 && capabilities.canFireCannon;
  const candidates = [...opposingActors(state, vehicle).filter(standing), ...(state.vehicles || []).filter(other => hasCannon && activeHull(other) && !other.wreck && other.hp > 0 && (other.team === 'enemy') !== (vehicle.team === 'enemy'))];
  const range = (hasCannon ? ARMOR_LIMITS.cannonRange : ARMOR_LIMITS.mgRange) * capabilities.visionScale;
  const priority = target => activeHull(target) ? (vehicle.directionalArmor ? -600 : -140) : 0;
  return candidates.filter(target => distance(vehicle, target) <= range && visibleTarget(state, vehicle, target, hooks))
    .sort((a, b) => distance(vehicle, a) - distance(vehicle, b) + priority(a) - priority(b))[0] || null;
}
function safeCannonTarget(state, vehicle, target) {
  if (distance(vehicle, target) < 190) return false;
  const friendly = vehicle.team === 'enemy' ? state.enemies || [] : [...(state.squad || []), ...(state.allies || []), ...(state.survivors || [])];
  return ![...friendly, ...(state.civilians || [])].some(actor => actor.alive && distance(actor, target) < 150) &&
    !(state.vehicles || []).some(other => other !== vehicle && other.team === vehicle.team && !other.wreck && distance(other, target) < 165);
}

const crewActor = (state, vehicle, seat) => (state.squad || []).find(actor => actor.id === vehicle.crew?.[seat] &&
  actor.vehicleId === vehicle.id && actor.vehicleSeat === seat && standing(actor));
const humanCrew = (state, actor, hooks) => hooks.isControlled ? hooks.isControlled(state, actor) : state.coop ? (state.humanIds || []).includes(actor.id) : actor.id === state.playerId;
const approach = (value, target, amount) => value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

function crewDriveTarget(state, vehicle, control) {
  const stage = state.stages?.[state.stageIndex];
  if (stage?.crewTask && ['drive', 'cover', 'extract'].includes(stage.crewTask) &&
      (!stage.vehicleId || stage.vehicleId === vehicle.id || stage.vehicleId === vehicle.armorKey)) {
    // A distant objective can lie across a river or behind a hedge. The
    // authored route supplies the physical corners; never cut straight across
    // the intervening terrain just because this phase's marker is visible.
    const goal = control.route.findIndex(point => distance(point, stage) < 1);
    if (goal >= 0) {
      if (control.rejoinRoute) {
        let closest = { point: control.route[0], index: 0, distance: distance(vehicle, control.route[0]) };
        for (let index = 1; index <= goal; index++) {
          const from = control.route[index - 1], to = control.route[index], dx = to.x - from.x, dy = to.y - from.y;
          const fraction = clamp(((vehicle.x - from.x) * dx + (vehicle.y - from.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
          const point = { x: from.x + dx * fraction, y: from.y + dy * fraction }, length = distance(vehicle, point);
          if (length <= closest.distance) closest = { point, index, distance: length };
        }
        // A human may already have driven several route legs. Rejoin that
        // physical segment rather than reversing all the way to insertion.
        control.routeIndex = closest.index;
        control.routeRejoin = closest.distance >= 12 ? closest.point : null;
        control.rejoinRoute = false;
      }
      if (control.routeRejoin) {
        if (distance(vehicle, control.routeRejoin) >= 12) return { ...control.routeRejoin, stopRadius: 4 };
        control.routeRejoin = null;
      }
      control.routeIndex = Math.min(control.routeIndex, goal);
      while (control.routeIndex < goal && distance(vehicle, control.route[control.routeIndex]) < 12) control.routeIndex++;
      if (control.routeIndex < goal) return { ...control.route[control.routeIndex], stopRadius: 4 };
    }
    return { x: stage.x, y: stage.y, stopRadius: stage.stopRadius || 30 };
  }
  // An authored crew operation parks for all infantry work. It must never
  // drive away on its fallback route while the squad retrieves a component.
  if (state.mission?.crewOperation || state.stages?.some(phase => phase.crewTask)) return null;
  if (!control.active || control.locked || !control.route.length) return null;
  let target = control.route[control.routeIndex];
  if (distance(vehicle, target) < 12) {
    if (control.routeIndex + 1 < control.route.length) control.routeIndex++;
    else if (control.loop) control.routeIndex = 0;
    else return null;
    target = control.route[control.routeIndex];
  }
  return { ...target, stopRadius: 8 };
}

function driveCrewVehicle(state, vehicle, control, driver, dt, hooks) {
  const capabilities = tankCapabilities(vehicle);
  vehicle.engineRunning = !!driver && capabilities.engineRunning;
  control.driveTarget = null;
  if (!driver || !capabilities.canMove) { vehicle.speed = 0; vehicle.moving = false; return; }
  const human = humanCrew(state, driver, hooks), input = human ? hooks.inputFor?.(state, driver) || {} : {};
  const authority = `${driver.id}:${human ? 'human' : 'ai'}`;
  if (control.driverAuthority !== authority) {
    control.driverAuthority = authority; control.rejoinRoute = !human; control.routeRejoin = null;
  }
  const target = !human && !vehicle.holdPosition ? crewDriveTarget(state, vehicle, control) : null;
  let mx = human && Number.isFinite(input.moveX) ? input.moveX : 0, my = human && Number.isFinite(input.moveY) ? input.moveY : 0;
  let throttle = Math.min(1, Math.hypot(mx, my));
  if (target) {
    const length = distance(vehicle, target);
    if (length > target.stopRadius) { mx = (target.x - vehicle.x) / length; my = (target.y - vehicle.y) / length; throttle = Math.min(1, (length - target.stopRadius) / 32); }
  }
  const hasInput = throttle > (target ? .001 : .06);
  let desiredSpeed = 0;
  if (hasInput) {
    const desired = Math.atan2(my, mx), reverse = Math.abs(angleDelta(vehicle.angle || 0, desired)) > Math.PI * .58;
    const heading = reverse ? desired + Math.PI : desired;
    const handling = vehicle.kind === 'tank' ? TANK_CREW : CREW_LIMITS;
    const turn = clamp(angleDelta(vehicle.angle || 0, heading), -handling.turnRate * dt, handling.turnRate * dt);
    const pose = { x: vehicle.x, y: vehicle.y, angle: (vehicle.angle || 0) + turn };
    if (vehiclePoseClear(state, vehicle, pose)) {
      if (!capabilities.canTraverse) vehicle.turretAngle += angleDelta(vehicle.angle || 0, pose.angle);
      vehicle.angle = pose.angle;
    }
    const alignment = Math.max(0, Math.cos(angleDelta(vehicle.angle, heading)));
    desiredSpeed = (reverse ? -handling.reverseSpeed : handling.forwardSpeed) * throttle * alignment * alignment;
    // AI crews stop to turn at authored corners. Wide turning arcs through
    // cover would strand a tank at a narrow bridge or junction.
    if (target && Math.abs(angleDelta(vehicle.angle, heading)) > .18) desiredSpeed = 0;
    control.driveTarget = target || { x: vehicle.x + mx * 200, y: vehicle.y + my * 200 };
  }
  const speed = Number.isFinite(vehicle.speed) ? vehicle.speed : 0;
  // Reversing always brakes through zero first; releasing the stick is a
  // deliberate brake, not an indefinite coast. Mobility damage slows travel.
  const limit = .45 + .55 * clamp(vehicle.mobility / (vehicle.maxMobility || 100), 0, 1);
  desiredSpeed *= limit;
  const opposite = speed * desiredSpeed < 0;
  const rate = !hasInput || opposite || Math.abs(desiredSpeed) < Math.abs(speed) ? CREW_LIMITS.brake : CREW_LIMITS.acceleration;
  vehicle.speed = approach(speed, opposite ? 0 : desiredSpeed, rate * dt);
  if (Math.abs(vehicle.speed) < .05) vehicle.speed = 0;
  vehicle.moving = false;
  const travel = vehicle.speed * dt, steps = Math.max(1, Math.ceil(Math.abs(travel) / 3));
  for (let index = 0; index < steps && travel; index++) {
    const pose = { x: vehicle.x + Math.cos(vehicle.angle) * travel / steps, y: vehicle.y + Math.sin(vehicle.angle) * travel / steps, angle: vehicle.angle };
    if (!vehiclePoseClear(state, vehicle, pose)) { vehicle.speed = 0; break; }
    vehicle.x = pose.x; vehicle.y = pose.y; vehicle.moving = true;
  }
}

function updateCrewVehicle(state, vehicle, control, dt, hooks) {
  const driver = crewActor(state, vehicle, 'driver'), gunner = crewActor(state, vehicle, 'gunner');
  const tank = vehicle.kind === 'tank';
  driveCrewVehicle(state, vehicle, control, driver, dt, hooks);
  vehicle.preparing = false; control.mgIn = Math.max(0, control.mgIn - dt); control.cannonIn = Math.max(0, control.cannonIn - dt); control.planIn -= dt;
  if (tank) vehicle.cannonReload = control.cannonIn;
  const human = !!gunner && humanCrew(state, gunner, hooks), authority = gunner ? `${gunner.id}:${human ? 'human' : 'ai'}` : null;
  const weaponRevision = vehicle.tankDamage?.weaponRevision || 0;
  if (authority !== control.gunnerAuthority || control.weaponRevision !== weaponRevision) {
    control.weaponRevision = weaponRevision;
    control.gunnerAuthority = authority; control.triggerArmed = false; control.targetId = null; control.targetType = null; control.planIn = 0; control.mgIn = .15; control.warmup = 0;
    // Reload belongs to the gun. Leaving, swapping stations, reconnecting or
    // switching a human/AI gunner cannot turn it into another loaded shell.
  }
  const capabilities = tankCapabilities(vehicle);
  if (!gunner || !human && vehicle.ammo.mg <= 0 && (!tank || vehicle.ammo.cannon <= 0)) return;
  if (!human && !capabilities.canFireCannon && !capabilities.canFireMG) return;
  let target = null, fire = false;
  if (human) {
    const input = hooks.inputFor?.(state, gunner) || {};
    const weaponReady = tank ? capabilities.canFireCannon && vehicle.ammo.cannon > 0 : capabilities.canFireMG && vehicle.ammo.mg > 0;
    // A broken or empty cannon does not jam an otherwise working traverse.
    // A neutral input during the failure still cannot arm its later recovery.
    if (!weaponReady) control.triggerArmed = false;
    else if (!input.fire) control.triggerArmed = true;
    if (Number.isFinite(input.aimX) && Number.isFinite(input.aimY) && Math.hypot(input.aimX - vehicle.x, input.aimY - vehicle.y) > 2) target = { x: input.aimX, y: input.aimY };
    fire = input.fire === true && control.triggerArmed && weaponReady;
  } else {
    if (control.planIn <= 0) {
      const choice = selectTarget(state, vehicle, hooks);
      control.targetId = choice?.id ?? null; control.targetType = choice && activeHull(choice) ? 'vehicle' : 'actor'; control.planIn = .35;
    }
    target = control.targetType === 'vehicle' ? findArmoredVehicle(state, control.targetId) : opposingActors(state, vehicle).find(actor => actor.id === control.targetId && standing(actor));
    fire = !!target && !target.wreck && distance(vehicle, target) <= (tank && vehicle.ammo.cannon > 0 ? ARMOR_LIMITS.cannonRange : ARMOR_LIMITS.mgRange) && visibleTarget(state, vehicle, target, hooks);
  }
  if (!target) { control.warmup = 0; return; }
  const desired = Math.atan2(target.y - vehicle.y, target.x - vehicle.x), turnRate = tank ? TANK_CREW.turretRate : human ? 2.4 : 1.4;
  if (capabilities.canTraverse) vehicle.turretAngle += clamp(angleDelta(vehicle.turretAngle, desired), -turnRate * dt, turnRate * dt);
  if (!fire || Math.abs(angleDelta(vehicle.turretAngle, desired)) > .09) { control.warmup = 0; return; }
  const cannon = tank && capabilities.canFireCannon && (human || vehicle.ammo.cannon > 0 && control.cannonIn <= 0 && safeCannonTarget(state, vehicle, target));
  if (cannon) {
    if (vehicle.ammo.cannon <= 0 || control.cannonIn > 0) return;
    if (!human) {
      control.warmup += dt; vehicle.preparing = true; vehicle.preparingUntil = state.time + Math.max(0, .85 - control.warmup);
      if (control.warmup < .85) return;
    }
    if (!canSpawnProjectile(state)) return;
    const origin = muzzle(vehicle, vehicle.turretAngle, 'tank-cannon');
    if (getSolidWalls(state.world).some(wall => Number.isFinite(segmentBoxEntry(vehicle, origin, wall))) || vehiclesBlockLine(state, vehicle, origin, vehicle.id)) return;
    vehicle.ammo.cannon--; vehicle.shotAt = state.time; vehicle.lastWeapon = 'tank-cannon'; vehicle.preparing = false;
    control.cannonIn = TANK_CREW.reloadSeconds; vehicle.cannonReload = control.cannonIn; control.warmup = 0;
    hooks.fire?.(state, vehicle, target, { weapon: 'tank-cannon', ...origin, angle: vehicle.turretAngle, speed: 1150, damage: 145, range: TANK_CREW.cannonRange, blastRadius: 112, actorId: gunner.id });
    return;
  }
  control.warmup = 0;
  if (!capabilities.canFireMG || vehicle.ammo.mg <= 0 || control.mgIn > 0 || activeHull(target) || !human && distance(vehicle, target) > ARMOR_LIMITS.mgRange || !canSpawnProjectile(state)) return;
  const origin = muzzle(vehicle, vehicle.turretAngle, 'vehicle-mg');
  if (getSolidWalls(state.world).some(wall => Number.isFinite(segmentBoxEntry(vehicle, origin, wall))) || vehiclesBlockLine(state, vehicle, origin, vehicle.id)) return;
  vehicle.ammo.mg--; vehicle.shotAt = state.time; vehicle.lastWeapon = 'vehicle-mg';
  control.burst = (control.burst + 1) % 5; control.mgIn = human ? .12 : control.burst ? .15 : 1.1;
  hooks.fire?.(state, vehicle, target, { weapon: 'vehicle-mg', ...origin, angle: vehicle.turretAngle, speed: 900, damage: 18, range: ballisticProfile('vehicle-mg').range, blastRadius: 0, actorId: gunner.id });
}

/** Fire hook contract: fire(state, vehicle, target, {weapon,x,y,angle,speed,
 * damage,range,blastRadius}). It must create a real projectile in the common
 * combat pipeline; the controller never applies remote target damage. */
export function updateArmoredVehicles(state, dt, hooks = {}) {
  if (!state.armorControl || !Number.isFinite(dt) || dt <= 0) return;
  for (const control of state.armorControl.units) {
    const vehicle = findArmoredVehicle(state, control.vehicleId);
    if (vehicle) for (const event of advanceTankDamage(state, vehicle, dt)) hooks.tankEvent?.(state, vehicle, event);
    if (!vehicle || vehicle.wreck || vehicle.hp <= 0) continue;
    if (vehicle.crewEnabled) { updateCrewVehicle(state, vehicle, control, dt, hooks); continue; }
    moveAlongRoute(state, vehicle, control, dt);
    const capabilities = tankCapabilities(vehicle);
    if (!capabilities.canFireCannon && !capabilities.canFireMG) { vehicle.preparing = false; continue; }
    control.cannonIn = Math.max(0, control.cannonIn - dt); control.mgIn = Math.max(0, control.mgIn - dt); control.planIn -= dt;
    if (control.planIn <= 0) {
      const target = selectTarget(state, vehicle, hooks);
      control.targetId = target?.id ?? null; control.targetType = target && activeHull(target) ? 'vehicle' : 'actor';
      control.planIn = .42 + (vehicle.id % 4) * .04;
    }
    const target = control.targetType === 'vehicle' ? findArmoredVehicle(state, control.targetId) : opposingActors(state, vehicle).find(actor => actor.id === control.targetId && standing(actor));
    if (!target || target.wreck || !visibleTarget(state, vehicle, target, hooks)) { control.warmup = 0; vehicle.preparing = false; continue; }
    const desired = Math.atan2(target.y - vehicle.y, target.x - vehicle.x);
    if (capabilities.canTraverse) vehicle.turretAngle += clamp(angleDelta(vehicle.turretAngle, desired), -1.05 * dt, 1.05 * dt);
    if (Math.abs(angleDelta(vehicle.turretAngle, desired)) > .12) { control.warmup = 0; vehicle.preparing = false; continue; }
    const cannon = capabilities.canFireCannon && vehicle.ammo.cannon > 0 && control.cannonIn <= 0 && safeCannonTarget(state, vehicle, target);
    if (cannon) {
      const warmup = vehicle.team === 'enemy' ? 1.35 : .85;
      control.warmup += dt; vehicle.preparing = true; vehicle.preparingUntil = state.time + Math.max(0, warmup - control.warmup);
      if (control.warmup < warmup) continue;
      if (!canSpawnProjectile(state)) continue;
      const origin = muzzle(vehicle); vehicle.ammo.cannon--; vehicle.shotAt = state.time; vehicle.lastWeapon = 'tank-cannon'; vehicle.preparing = false;
      control.cannonIn = vehicle.team === 'enemy' ? 10 : 8; control.warmup = 0;
      hooks.fire?.(state, vehicle, target, { weapon: 'tank-cannon', ...origin, angle: vehicle.turretAngle, speed: 1150, damage: 145, range: 1100, blastRadius: 112 });
    } else if (capabilities.canFireMG && vehicle.ammo.mg > 0 && control.mgIn <= 0 && distance(vehicle, target) <= ARMOR_LIMITS.mgRange && !activeHull(target) && canSpawnProjectile(state)) {
      const origin = muzzle(vehicle, vehicle.turretAngle, 'vehicle-mg'); vehicle.ammo.mg--; vehicle.shotAt = state.time; vehicle.lastWeapon = 'vehicle-mg';
      control.burst = (control.burst + 1) % 4; control.mgIn = control.burst ? .15 : 2.2;
      hooks.fire?.(state, vehicle, target, { weapon: 'vehicle-mg', ...origin, angle: vehicle.turretAngle, speed: 900, damage: vehicle.team === 'enemy' ? 12 : 18, range: ballisticProfile('vehicle-mg').range, blastRadius: 0 });
    } else { control.warmup = 0; vehicle.preparing = false; }
  }
}

/** Physical hull hit. The caller still emits its normal metal impact. Small
 * arms cannot chip a tank to death; explosive hits can damage tracks. New
 * battlefield tanks opt into facing armor, based on the real impact point. */
export function damageVehicle(state, vehicle, hit = {}) {
  const rejected = { accepted: false, damage: 0, mobilityDamage: 0, disabled: !!vehicle?.disabled, destroyed: !!vehicle?.wreck };
  if (!activeHull(vehicle) || vehicle.wreck || vehicle.hp <= 0 || !Number.isFinite(hit.damage) || hit.damage <= 0) return rejected;
  const kind = hit.kind || (hit.weapon === '40mm' ? '40mm' : hit.weapon === 'tank-cannon' ? 'cannon' : hit.weapon === 'rocket' ? 'rocket' : 'bullet');
  const profile = getVehicleProfile(vehicle);
  const factors = vehicle.armored ? { bullet: vehicle.kind === 'tank' ? 0 : .025, fragment: .04, '40mm': .48, rocket: 1.2, cannon: 1, demolition: 1.3 } : { bullet: .45, fragment: .55, '40mm': .9, rocket: 1.3, cannon: 1.2, demolition: 1.3 };
  const factor = factors[kind]; if (factor === undefined) return rejected;
  const explosive = ['40mm', 'cannon', 'demolition', 'rocket'].includes(kind);
  let facing = null, protection = 1, trackFactor = 1;
  if ((vehicle.kind === 'tank' || profile) && vehicle.directionalArmor && explosive && Number.isFinite(hit.x) && Number.isFinite(hit.y)) {
    const impact = localPoint(vehicle, hit), hull = dimensions(vehicle);
    if (Math.hypot(impact.x, impact.y) > 1) {
      facing = Math.abs(impact.x) / hull.length >= Math.abs(impact.y) / hull.width ? impact.x > 0 ? 'front' : 'rear' : 'side';
      protection = facing === 'front' ? .65 : facing === 'rear' ? 1.4 : 1;
      trackFactor = facing === 'front' ? .45 : facing === 'rear' ? .8 : 1;
    }
  }
  let penetrated;
  if (profile && explosive) {
    const ammoType = String(hit.ammoType || '').toUpperCase();
    const armor = profile.armor[facing || 'front'];
    // Impact-angle resistance is capped so grazing contacts remain legible.
    const normal = facing === 'rear' ? (vehicle.angle || 0) + Math.PI : facing === 'side'
      ? (vehicle.angle || 0) + (localPoint(vehicle, hit).y < 0 ? -Math.PI / 2 : Math.PI / 2) : vehicle.angle || 0;
    const incidence = Number.isFinite(hit.angle) ? Math.max(.46, Math.abs(Math.cos(hit.angle - normal))) : 1;
    const effectiveArmor = armor / incidence;
    const penetration = Number.isFinite(hit.penetration) ? Math.max(0, hit.penetration) : kind === 'rocket' ? 215 : kind === 'demolition' ? 330 : kind === '40mm' ? 55 : 195;
    penetrated = hit.direct !== false && penetration >= effectiveArmor;
    if (ammoType === 'AP') protection = penetrated ? clamp(.85 + (penetration / effectiveArmor - 1) * .12, .85, 1.18) : .015;
    else if (ammoType === 'HE') protection = penetrated ? .9 : clamp(18 / armor, .06, .48);
    else protection = penetrated ? facing === 'rear' ? 1.2 : 1 : clamp(penetration / effectiveArmor * .13, .025, .16);
    if (hit.direct === false) { protection *= ammoType === 'AP' ? .08 : .42; penetrated = false; }
    trackFactor = (facing === 'side' ? .48 : facing === 'rear' ? .12 : .065) * (hit.direct === false ? .5 : 1);
  }
  const damage = Math.max(0, hit.damage * factor * protection);
  const mobilityDamage = explosive ? hit.damage * (profile ? .28 : kind === '40mm' ? .75 : kind === 'rocket' ? .48 : .55) * trackFactor : kind === 'fragment' ? hit.damage * .08 : 0;
  initializeTankDamage(vehicle);
  vehicle.hp = Math.max(0, vehicle.hp - damage); vehicle.mobility = Math.max(0, vehicle.mobility - mobilityDamage);
  const events = vehicle.kind === 'tank' || profile ? applyTankDamage(state, vehicle, hit, { damage, mobilityDamage, kind, explosive, facing, penetrated }) : [];
  vehicle.disabled = vehicle.mobility <= 0; vehicle.wreck = vehicle.hp <= 0; vehicle.destroyed = vehicle.wreck;
  vehicle.lastHitAt = state.time; vehicle.preparing = false;
  if (vehicle.disabled || vehicle.wreck) { vehicle.moving = false; if (vehicle.crewEnabled) vehicle.speed = 0; }
  if (vehicle.wreck && vehicle.crewEnabled) vehicle.engineRunning = false;
  if (vehicle.wreck) { vehicle.disabled = true; vehicle.mobility = 0; vehicle.active = false; }
  if ((vehicle.kind === 'tank' || profile) && !tankCapabilities(vehicle).canMove) vehicle.disabled = true;
  return { accepted: true, damage, mobilityDamage, disabled: vehicle.disabled, destroyed: vehicle.wreck, facing, ...(profile ? { penetrated } : {}), events };
}

export function vehicleRepairTarget(state, actor) {
  if (!standing(actor) || actor.vehicleId != null) return null;
  const vehicle = (state.vehicles || []).filter(item => activeHull(item) && item.team !== 'enemy' && (item.disabled || tankRepairPlan(item)) && !item.wreck && !item.repairLocked && Math.abs(item.speed || 0) <= CREW_LIMITS.stoppedSpeed && !item.moving && distance(actor, item) <= ARMOR_LIMITS.repairRange)
    .sort((a, b) => distance(actor, a) - distance(actor, b))[0];
  if (!vehicle) return null;
  // The interaction location stays on the actor's side, beyond the hull.
  const { length, width } = dimensions(vehicle);
  const angle = Math.atan2(actor.y - vehicle.y, actor.x - vehicle.x), reach = Math.hypot(length, width) / 2 + 20;
  const plan = tankRepairPlan(vehicle);
  return { id: vehicle.id, vehicleId: vehicle.id, x: vehicle.x + Math.cos(angle) * reach, y: vehicle.y + Math.sin(angle) * reach,
    label: plan?.label || `Repair ${vehicle.name.toLowerCase()}`, duration: plan?.duration || ARMOR_LIMITS.repairDuration, radius: ARMOR_LIMITS.repairRange, available: true,
    ...(plan ? { component: plan.component, detail: plan.detail } : {}) };
}

export function repairVehicle(state, id, component) {
  const vehicle = findArmoredVehicle(state, id);
  if (!vehicle || vehicle.wreck || vehicle.team === 'enemy' || !activeHull(vehicle)) return false;
  if (vehicle.kind === 'tank' || getVehicleProfile(vehicle)) {
    if (!repairTankComponent(state, vehicle, component)) return false;
  } else { vehicle.mobility = vehicle.maxMobility || 100; vehicle.disabled = false; }
  // One repair restores one component. Hull health and ammunition stay finite.
  vehicle.repairedAt = state.time; vehicle.repairProgress = 0;
  return true;
}

export function releaseVehicle(state, id) {
  const vehicle = findArmoredVehicle(state, id), control = state.armorControl?.units.find(unit => unit.vehicleId === vehicle?.id);
  if (!vehicle || !control || vehicle.wreck) return false;
  control.locked = false; control.active = true; vehicle.active = true; vehicle.holdPosition = false; vehicle.repairLocked = false;
  return true;
}

export function issueArmorOrder(state, order, id = null) {
  if (!['hold', 'advance'].includes(order)) return false;
  let changed = false;
  for (const control of state.armorControl?.units || []) {
    const vehicle = findArmoredVehicle(state, control.vehicleId);
    if (!vehicle || vehicle.team === 'enemy' || vehicle.wreck || id !== null && vehicle.id !== id && vehicle.armorKey !== id) continue;
    const driver = vehicle.crewEnabled && crewActor(state, vehicle, 'driver');
    if (driver && humanCrew(state, driver, {})) continue;
    if (order === 'advance' && control.locked) continue;
    vehicle.holdPosition = order === 'hold'; control.active = order === 'advance'; vehicle.active = control.active; changed = true;
  }
  return changed;
}

/** Explicit network whitelist. Visibility is decided by the caller; no routes,
 * targets, search timers or other armorControl fields can leak through it. */
export function publicVehicleView(vehicle) {
  const view = {};
  for (const key of ['id', 'kind', 'armorKey', 'name', 'team', 'x', 'y', 'angle', 'turretAngle', 'hp', 'maxHp', 'mobility', 'maxMobility',
    'disabled', 'wreck', 'destroyed', 'armored', 'hullLength', 'hullWidth', 'w', 'h', 'collidable', 'active', 'convoy', 'holdPosition', 'moving', 'visible',
    'waiting', 'preparing', 'preparingUntil', 'shotAt', 'lastWeapon', 'muzzleUntil', 'lastHitAt', 'repairedAt', 'repairProgress', 'repairLocked',
    'crewEnabled', 'speed', 'engineRunning', 'directionalArmor', 'cannonReload', 'profileId']) if (vehicle[key] !== undefined) view[key] = vehicle[key];
  if (vehicle.ammo) view.ammo = { cannon: vehicle.ammo.cannon, mg: vehicle.ammo.mg };
  if (vehicle.kind === 'tank' || getVehicleProfile(vehicle)) view.tankDamage = publicTankDamage(vehicle);
  if (vehicle.operation) view.operation = publicVehicleOperation(vehicle);
  if (vehicle.crewEnabled) view.crew = Object.fromEntries(vehicleSeats(vehicle).map(seat => [seat, vehicle.crew?.[seat] ?? null]));
  return view;
}
