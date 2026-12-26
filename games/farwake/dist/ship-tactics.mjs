/** Bounded flight decisions. The caller owns perception, orders and the physical hull. */
import { getShipClass } from './fleet.mjs';
import { getGunneryBatteries } from './gunnery-batteries.mjs';
import { powerProfile } from './ship-power.mjs';

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const position = value => value && Number.isFinite(value.x) && Number.isFinite(value.y);
const identity = value => typeof value === 'string' && value.length <= 200 ? value : null;
const controls = () => ({ thrust: 0, turn: 0, strafe: 0, brake: 0, boost: false, flightAssist: true, fire: false, mine: false });
const alive = value => position(value) && !value.destroyed && !value.disabled && !value.capturedBy && !value.promotedVesselId && !value.canonicalVesselId && finite(value.hp, finite(value.hull, 1)) > 0;
const bounded = values => Array.isArray(values) ? values.slice(0, 64) : [];

function chooseContact(ship, contacts, memory, time) {
  const current = contacts.find(contact => contact.id === memory.targetId);
  if (current && time < memory.nextDecisionAt) return current;
  memory.nextDecisionAt = time + .45;
  let nearest = null, best = Infinity;
  for (const contact of contacts) {
    const d = distance(ship, contact);
    if (d < best) { best = d; nearest = contact; }
  }
  // Finishing a useful maneuver takes priority over tiny changes in range.
  const selected = current && (time - memory.targetSince < 4 || best > distance(ship, current) * .55) ? current : nearest;
  if (selected?.id !== memory.targetId) {
    memory.targetId = identity(selected?.id); memory.targetSince = time;
    memory.phase = 'approach'; memory.batteryId = null;
  }
  return selected;
}

function chooseBattery(ship, target, requested, memory) {
  const batteries = getGunneryBatteries(ship), explicit = batteries.find(bank => bank.id === requested);
  let bank = explicit || batteries.find(candidate => candidate.id === memory.batteryId);
  if (!bank) {
    const sides = batteries.filter(candidate => candidate.id === 'port' || candidate.id === 'starboard');
    const bearing = Math.atan2(target.y - ship.y, target.x - ship.x);
    bank = sides.length ? sides.reduce((best, candidate) => Math.abs(angle(bearing - candidate.bearing - ship.angle)) < Math.abs(angle(bearing - best.bearing - ship.angle)) ? candidate : best) : batteries[0];
  }
  memory.batteryId = bank.id;
  return bank;
}

function circlesFor(ship, obstacles, ships, destination) {
  const circles = [], seen = new Set(), ownRadius = Math.max(8, finite(ship.radius, 24));
  for (const [index, body] of bounded(obstacles).entries()) {
    if (!position(body) || body.id === ship.id) continue;
    const physical = Math.max(0, finite(body.kind === 'blackhole' ? body.warningRadius : body.radius, finite(body.radius)));
    let radius = physical + ownRadius + 24;
    // An explicitly supplied, already-authorized berth can be closer than the
    // usual traffic clearance. Its approach still cannot cross the body itself.
    if (destination?.bodyId === body.id && distance(destination, body) > physical + 8) radius = Math.min(radius, distance(destination, body) - 5);
    circles.push({ id: `body:${identity(body.id) || index}`, x: body.x, y: body.y, vx: 0, vy: 0, radius });
  }
  for (const [index, other] of bounded(ships).entries()) {
    if (!position(other) || other === ship || other.id === ship.id || other.destroyed || finite(other.hp, finite(other.hull, 1)) <= 0) continue;
    const id = `ship:${identity(other.id) || index}`;
    if (seen.has(id)) continue;
    seen.add(id);
    circles.push({ id, x: other.x, y: other.y, vx: finite(other.vx), vy: finite(other.vy), radius: ownRadius + Math.max(8, finite(other.radius, 24)) + 28 });
  }
  return circles;
}

function blocksPath(ship, goal, circle, margin = 0) {
  const dx = goal.x - ship.x, dy = goal.y - ship.y, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, cx = circle.x - ship.x, cy = circle.y - ship.y;
  const along = cx * ux + cy * uy, perpendicular = cx * uy - cy * ux, radius = circle.radius + margin;
  if (along < 0 && Math.hypot(cx, cy) >= radius || along > length + radius || Math.abs(perpendicular) >= radius) return null;
  const entry = along - Math.sqrt(Math.max(0, radius * radius - perpendicular * perpendicular));
  if (entry > length) return null;
  // Leaving a clearance circle is safe; repeatedly circling the starting berth
  // would otherwise prevent departure from an already occupied port.
  if (Math.hypot(cx, cy) < radius && (dx * cx + dy * cy) <= 0) return null;
  return Math.max(0, entry);
}

function routeAround(ship, goal, circles, memory) {
  let blocker = null, first = Infinity;
  for (const circle of circles) {
    // Hysteresis must not expand an obstacle over the actual destination berth.
    const margin = circle.id === memory.avoidId ? clamp(distance(goal, circle) - circle.radius - 3, 0, 12) : 0;
    const entry = blocksPath(ship, goal, circle, margin);
    if (entry !== null && entry < first) { first = entry; blocker = circle; }
  }
  if (!blocker) { memory.avoidId = null; memory.avoidEscape = false; return { goal, avoiding: false }; }
  const dx = ship.x - blocker.x, dy = ship.y - blocker.y, d = Math.hypot(dx, dy);
  const nx = d > .01 ? dx / d : -Math.cos(ship.angle), ny = d > .01 ? dy / d : -Math.sin(ship.angle);
  if (memory.avoidId !== blocker.id) {
    const cross = (goal.x - ship.x) * (blocker.y - ship.y) - (goal.y - ship.y) * (blocker.x - ship.x);
    memory.avoidId = blocker.id;
    memory.avoidSide = Math.abs(cross) > 1 ? Math.sign(cross) : Math.sin(ship.angle - Math.atan2(goal.y - ship.y, goal.x - ship.x)) >= 0 ? -1 : 1;
    memory.avoidEscape = false;
  }
  const outer = blocker.radius + Math.max(65, finite(ship.radius, 24) * .6);
  // Finish clearing a tight berth before beginning the tangent. A single
  // distance threshold otherwise alternates two opposite steering orders.
  if (d < blocker.radius + 16 || memory.avoidEscape && d < outer - 12) {
    memory.avoidEscape = true;
    return { goal: { x: blocker.x + nx * outer, y: blocker.y + ny * outer }, avoiding: true };
  }
  memory.avoidEscape = false;
  // The chord between the ship and this advancing tangent waypoint stays
  // outside the clearance circle. Keeping the chosen side prevents dithering.
  const arc = Math.min(Math.PI / 2, (Math.acos(clamp(blocker.radius / d, 0, 1)) + Math.acos(blocker.radius / outer)) * .78);
  const cosine = Math.cos(arc), sine = Math.sin(arc) * memory.avoidSide;
  return { goal: { x: blocker.x + (nx * cosine - ny * sine) * outer, y: blocker.y + (ny * cosine + nx * sine) * outer }, avoiding: true };
}

function collisionSoon(ship, circles, brakeRate) {
  for (const circle of circles) {
    const dx = circle.x - ship.x, dy = circle.y - ship.y, vx = finite(ship.vx) - circle.vx, vy = finite(ship.vy) - circle.vy;
    const speed = Math.hypot(vx, vy), closing = dx * vx + dy * vy;
    if (speed < 4 || closing <= 0) continue;
    const along = closing / speed, side = Math.abs(dx * vy - dy * vx) / speed;
    if (side >= circle.radius) continue;
    const gap = along - Math.sqrt(Math.max(0, circle.radius * circle.radius - side * side));
    if (gap < speed / (1.2 + brakeRate) + 26) return true;
  }
  return false;
}

function steer(ship, desired, heading, headingRate, circles, stats) {
  const input = controls(), facing = finite(ship.angle), vx = finite(ship.vx), vy = finite(ship.vy), speed = Math.hypot(vx, vy);
  const error = angle(heading - facing), omega = finite(ship.angularVelocity), angularAcceleration = Math.max(.05, finite(ship.angularAcceleration, stats.angularAcceleration));
  const angularLimit = Math.max(.05, finite(ship.maxAngularVelocity, stats.maxAngularVelocity)), damping = Math.max(.05, finite(ship.angularDamping, stats.angularDamping));
  const wantedOmega = clamp(error * 1.5 + headingRate, -angularLimit, angularLimit);
  input.turn = clamp(((wantedOmega - omega) * 2 + damping * omega) / angularAcceleration, -1, 1);
  const power = powerProfile({ ...stats, ...ship }), thrust = Math.max(1, finite(ship.thrustAcceleration, stats.thrustAcceleration) * power.thrust), lateral = Math.max(1, finite(ship.strafeAcceleration, stats.strafeAcceleration) * power.thrust);
  const forward = { x: Math.cos(facing), y: Math.sin(facing) }, side = { x: -forward.y, y: forward.x }, gain = 1.25;
  const ax = (desired.x - vx) * gain + vx * .36, ay = (desired.y - vy) * gain + vy * .36;
  const forwardDemand = ax * forward.x + ay * forward.y, lateralDemand = ax * side.x + ay * side.y;
  input.thrust = clamp(forwardDemand / thrust, 0, 1);
  input.strafe = clamp(lateralDemand / lateral, -1, 1);
  const brakeRate = 4.8 / Math.sqrt(Math.max(.1, stats.mass));
  if (forwardDemand < -2 && vx * forward.x + vy * forward.y > 2) {
    // Negative thrust is the ordinary linear brake, not reverse propulsion.
    // It can shed momentum while the real angular thrusters keep turning.
    const desiredAlong = speed > .01 ? (desired.x * vx + desired.y * vy) / speed : 0;
    const braking = clamp(((speed - desiredAlong) * gain / Math.max(1, speed) - .36) / brakeRate, 0, 1);
    input.thrust = -braking;
    input.strafe = clamp(((desired.x - vx) * side.x * gain + (desired.y - vy) * side.y * gain + (.36 + braking * brakeRate) * (vx * side.x + vy * side.y)) / lateral, -1, 1);
  }
  if (collisionSoon(ship, circles, brakeRate)) input.thrust = -1;
  if (Math.abs(input.thrust) < .005) input.thrust = 0;
  if (Math.abs(input.strafe) < .005) input.strafe = 0;
  return input;
}

/**
 * Pure planner: pass only contacts the crew can actually know about. Returned
 * memory belongs to one physical vessel and can be saved by its authority.
 * This function never fires, scans, jumps, docks, changes ownership, or grants
 * a station. Apply input through advanceShip exactly as for a human helmsman.
 */
export function planShipFlight(ship, options = {}) {
  const stats = getShipClass(ship?.classId).stats, time = Math.max(0, finite(options.time));
  const mode = ['travel', 'engage', 'withdraw'].includes(options.mode) ? options.mode : 'hold', previous = options.memory || {};
  const memory = { version: 1, mode, targetId: identity(previous.targetId), targetSince: clamp(finite(previous.targetSince, time), 0, time), nextDecisionAt: clamp(finite(previous.nextDecisionAt), 0, time + .45), batteryId: identity(previous.batteryId), phase: previous.phase === 'open-range' ? 'open-range' : previous.phase === 'engage' ? 'engage' : 'approach', avoidId: identity(previous.avoidId), avoidSide: previous.avoidSide === -1 ? -1 : 1, avoidEscape: previous.avoidEscape === true };
  const hold = () => ({ input: { ...controls(), brake: 1 }, memory: { ...memory, targetId: null, batteryId: null, avoidId: null, avoidEscape: false, phase: 'hold' }, intent: 'holding', targetId: null, batteryId: null });
  if (!position(ship) || mode === 'hold' || ship.destroyed || finite(ship.hull, 1) <= 0) return hold();
  if (previous.mode !== mode) { memory.targetId = null; memory.batteryId = null; memory.phase = 'approach'; memory.avoidId = null; }
  const contacts = bounded(options.contacts).filter(contact => alive(contact) && identity(contact.id) && contact.id !== ship.id);
  const target = mode === 'travel' ? null : chooseContact(ship, contacts, memory, time);
  if (mode !== 'travel' && !target) return hold();
  const power = powerProfile({ ...stats, ...ship }), speedLimit = Math.max(8, Math.min(finite(options.maxSpeed, finite(ship.speed, stats.speed) * .9), finite(ship.speed, stats.speed) * power.speed));
  let destination = position(options.destination) ? options.destination : null, desired = { x: 0, y: 0 }, heading = finite(ship.angle), headingRate = 0, intent = 'travel', battery = null;
  let arrivalRadius = clamp(finite(options.arrivalRadius, 12), 0, 2000), engagement = false;
  if (target) {
    const dx = target.x - ship.x, dy = target.y - ship.y, range = Math.max(.01, Math.hypot(dx, dy)), ux = dx / range, uy = dy / range;
    if (mode === 'withdraw') {
      destination = { x: ship.x - ux * 1000, y: ship.y - uy * 1000 }; arrivalRadius = 0; intent = 'withdrawing';
    } else {
      battery = chooseBattery(ship, target, options.batteryId, memory);
      const safeRange = finite(ship.radius, stats.radius) + finite(target.radius, 24) + 90;
      const preferred = clamp(finite(options.preferredRange, battery.range * .62), safeRange, Math.max(safeRange, battery.range * .83));
      const sideBattery = battery.id === 'port' || battery.id === 'starboard', bearing = Math.atan2(dy, dx);
      if (!sideBattery && battery.id !== 'aft' && range < Math.max(safeRange, preferred * .53)) memory.phase = 'open-range';
      if (memory.phase === 'open-range' && range >= preferred * .91) memory.phase = 'approach';
      if (memory.phase === 'open-range') {
        destination = { x: ship.x - ux * preferred - uy * preferred * .45, y: ship.y - uy * preferred + ux * preferred * .45 }; arrivalRadius = 0; intent = 'opening-range';
      } else if (range > preferred + (memory.phase === 'engage' ? 320 : 165)) {
        memory.phase = 'approach'; destination = { x: target.x - ux * preferred, y: target.y - uy * preferred, vx: finite(target.vx), vy: finite(target.vy) }; arrivalRadius = 0; intent = 'closing';
      } else {
        memory.phase = 'engage'; engagement = true;
        const radial = clamp((range - preferred) * .65, -speedLimit * .7, speedLimit * .8);
        heading = angle(bearing - battery.bearing);
        const tangent = sideBattery ? Math.min(speedLimit * .3, preferred * finite(ship.maxAngularVelocity, stats.maxAngularVelocity) * .4) : 0;
        desired = { x: finite(target.vx) + ux * radial + Math.cos(heading) * tangent, y: finite(target.vy) + uy * radial + Math.sin(heading) * tangent };
        headingRate = (dx * (finite(target.vy) - finite(ship.vy)) - dy * (finite(target.vx) - finite(ship.vx))) / (range * range);
        destination = { x: ship.x + desired.x * 3, y: ship.y + desired.y * 3 };
        intent = sideBattery ? 'broadside' : 'holding-range';
      }
    }
  }
  if (!destination) return hold();
  const circles = circlesFor(ship, options.obstacles, [...contacts, ...bounded(options.ships)], mode === 'travel' ? destination : null);
  const route = routeAround(ship, destination, circles, memory);
  if (!engagement || route.avoiding) {
    const dx = route.goal.x - ship.x, dy = route.goal.y - ship.y, range = Math.hypot(dx, dy), remaining = Math.max(0, range - (route.avoiding ? 4 : arrivalRadius));
    const speed = Math.min(speedLimit, remaining * .75);
    const follow = !route.avoiding && remaining < 250;
    desired = { x: (range > .01 ? dx / range * speed : 0) + (follow ? finite(destination.vx) : 0), y: (range > .01 ? dy / range * speed : 0) + (follow ? finite(destination.vy) : 0) };
    if (range > Math.max(4, arrivalRadius)) heading = Math.atan2(dy, dx);
    if (route.avoiding) { intent = 'avoiding'; headingRate = 0; }
    else if (!target && remaining < 1 && Math.hypot(desired.x, desired.y) < 1) return hold();
  }
  const speed = Math.hypot(desired.x, desired.y);
  if (speed > speedLimit) { desired.x *= speedLimit / speed; desired.y *= speedLimit / speed; }
  return { input: steer(ship, desired, heading, headingRate, circles, stats), memory, intent, targetId: target?.id || null, batteryId: battery?.id || null };
}
