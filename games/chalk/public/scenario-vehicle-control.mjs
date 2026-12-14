// Random Operations binds actual crew and local AI knowledge to the shared
// drivetrain, ammunition and component systems. Empty seats never become bots.
import { getSolidWalls } from './building-geometry.mjs';
import { vehiclePoseClear, vehiclesBlockLine } from './armored-vehicles.mjs';
import { getVehicleProfile, vehicleSeats } from './vehicle-profiles.mjs';
import { advanceVehicleOperation, vehicleDriveStep, vehicleOperationPermissions, takeVehicleShot,
  selectVehicleAmmo, drainVehicleOperationEvents, requestVehicleOperation } from './vehicle-operation.mjs';
import { advanceTankDamage, tankCapabilities } from './tank-damage.mjs';
import { syncVehicleCrew } from './vehicle-crew.mjs';
import { scenarioVehicleRoute } from './scenario-generator.mjs';
import { scenarioPerception, scenarioContactVisible } from './scenario-awareness.mjs';
import { scenarioFriendlyLaneClear } from './scenario-tactics.mjs';
import { scenarioCivilianFireClear } from './scenario-fire-discipline.mjs';
import { squadCanSeePoint } from './visibility.mjs';
import { cleanInput } from './coop-protocol.mjs';
import { requestVehicleService } from './vehicle-logistics.mjs';

const controls = new WeakMap();
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const standing = actor => actor?.active !== false && actor?.alive && !actor.downed;
const point = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
const human = (s, a) => !!a && (a.human === true || (s.humanIds || []).includes(a.id));

function stateFor(vehicle) {
  let c = controls.get(vehicle);
  if (!c) { c = { route: [], routeGoal: null, routeRevision: null, authority: null, gunnerAuthority: null,
    contactId: null, contactAt: 0, lastSeenAt: 0, engineSoundAt: -Infinity, ramAt: -Infinity,
    lastFlareAt: -Infinity, flareTarget: null, weaponRevision: -1, serviceBackoff: 0, servicing: false }; controls.set(vehicle, c); }
  return c;
}
function rayHitsBox(from, to, b) {
  let lo = 0, hi = 1;
  for (const [origin, delta, min, max] of [[from.x, to.x - from.x, b.x, b.x + b.w], [from.y, to.y - from.y, b.y, b.y + b.h]]) {
    if (Math.abs(delta) < 1e-9) { if (origin < min || origin > max) return false; }
    else { let a = (min - origin) / delta, z = (max - origin) / delta; if (a > z) [a, z] = [z, a]; lo = Math.max(lo, a); hi = Math.min(hi, z); if (lo > hi) return false; }
  }
  return true;
}
function crewFor(s, v, roster) {
  const seats = Object.fromEntries(vehicleSeats(v).map(seat => [seat, roster.find(a => a.id === v.crew?.[seat] &&
    standing(a) && a.faction === v.faction && a.vehicleId === v.id && a.vehicleSeat === seat) || null]));
  let driver = seats.driver, gunner = seats.gunner;
  // The occupied human station has priority over an unclaimed assisted role.
  // Reconnect reservations are checked by the shared permission function.
  for (const a of Object.values(seats).filter(a => human(s, a))) {
    const allowed = vehicleOperationPermissions(s, v, a);
    if (allowed.canDrive && !human(s, driver)) driver = a;
    if (allowed.canFire && !human(s, gunner)) gunner = a;
  }
  return { driver, gunner, spotter: seats.spotter };
}
function aiDrive(s, v, c, hooks, serviceGoal = null) {
  if (v.holdPosition) return { throttle: 0, steer: 0, brake: true };
  const goal = serviceGoal || hooks.goal?.(v);
  if (!point(goal)) return { throttle: 0, steer: 0, brake: true };
  if (!c.routeGoal || distance(c.routeGoal, goal) > 90 || c.routeRevision !== s.world.geometryRevision) {
    c.route = scenarioVehicleRoute(s.world, v, goal, Math.hypot(v.hullLength, v.hullWidth) / 2 + 3);
    c.routeGoal = { x: goal.x, y: goal.y }; c.routeRevision = s.world.geometryRevision;
  }
  while (c.route.length && distance(v, c.route[0]) < 15) c.route.shift();
  const target = c.route[0];
  if (!target) return { throttle: 0, steer: 0, brake: true };
  const delta = angleDelta(v.angle, Math.atan2(target.y - v.y, target.x - v.x)), gap = distance(v, target);
  const steer = clamp(delta * 2, -1, 1), brakingDistance = v.speed * v.speed / (2 * getVehicleProfile(v).brake);
  // Stop before a road corner, then pivot. The full hull remains collision checked.
  const needsTurn = Math.abs(delta) > .2;
  // Arrival is handled by consuming the waypoint above. Braking outside that
  // radius strands a stopped hull just short of the point it needs to consume.
  return { throttle: needsTurn ? 0 : clamp((gap - 10) / Math.max(45, brakingDistance + 15), 0, 1),
    steer, brake: needsTurn && Math.abs(v.speed) > 3 };
}
function aiService(s, v, c, driver) {
  if (v.operation.serviceDepotId) { c.servicing = true; return { hold: true, goal: null }; }
  if (c.servicing) { c.servicing = false; c.serviceBackoff = s.time + 20; c.routeGoal = null; }
  const needsService = v.ammo.cannon < 3 || v.operation.fuel < 20 || v.hp < v.maxHp * .45;
  if (!needsService || s.time < c.serviceBackoff || ['burning', 'cookoff'].includes(v.tankDamage?.fire)) return null;
  const depot = (s.vehicleLogistics?.depots || []).find(d => d.faction === v.faction &&
    (v.ammo.cannon < 3 && d.supplies.ammo > 1 || v.operation.fuel < 20 && d.supplies.fuel > 0 || v.hp < v.maxHp * .45 && d.supplies.parts >= 2));
  if (!depot) { c.serviceBackoff = s.time + 30; return null; }
  if (distance(v, depot) > depot.radius - 15) return { hold: false, goal: depot };
  if (Math.abs(v.speed) <= 1 && !v.moving) {
    if (v.engineRunning || v.operation.engineStartRemaining > 0) requestVehicleOperation(s, v, driver, 'engine');
    const result = requestVehicleService(s, v, driver);
    if (result.ok) c.servicing = true;
    else c.serviceBackoff = s.time + 15;
  }
  return { hold: true, goal: depot };
}
function moveHull(s, v, step, c, hooks) {
  let rotated = false, moved = false;
  if (Math.abs(step.turn) > 1e-9) {
    const pose = { x: v.x, y: v.y, angle: v.angle + step.turn };
    if (vehiclePoseClear(s, v, pose)) {
      if (!tankCapabilities(v).canTraverse) v.turretAngle += step.turn;
      v.angle = pose.angle; rotated = true;
    }
  }
  const count = Math.max(1, Math.ceil(Math.abs(step.travel) / 3));
  for (let i = 0; i < count && step.travel; i++) {
    const pose = { x: v.x + Math.cos(v.angle) * step.travel / count, y: v.y + Math.sin(v.angle) * step.travel / count, angle: v.angle };
    let clear = vehiclePoseClear(s, v, pose);
    if (!clear && Math.abs(v.speed) > 16 && s.time >= c.ramAt && hooks.ram) {
      c.ramAt = s.time + .45;
      if (hooks.ram(v, pose)) clear = vehiclePoseClear(s, v, pose);
    }
    if (!clear) { v.speed = 0; break; }
    v.x = pose.x; v.y = pose.y; moved = true;
  }
  v.moving = moved || rotated;
}
function aiTarget(s, v, c, p, gunner, hooks) {
  const targets = scenarioPerception(s, v).visible.filter(contact => distance(v, contact) < Math.min(1050, p.range) && scenarioContactVisible(s, v, contact));
  targets.sort((a, b) => (a.vehicle ? -400 : 0) - (b.vehicle ? -400 : 0) + distance(v, a) - distance(v, b));
  let target = targets[0] || null;
  if (c.flareTarget && (v.operation.chamberedAmmo === 'FLARE' || v.operation.loadingAmmo === 'FLARE')) return c.flareTarget;
  c.flareTarget = null;
  if (!target && p.class === 'recon' && v.operation.inventory.FLARE > 0 && !v.operation.chamberedAmmo && !v.operation.loadRemaining && s.time - c.lastFlareAt > 40) {
    const goal = hooks.goal?.(v);
    if (point(goal) && distance(v, goal) > 100) {
      const angle = Math.atan2(goal.y - v.y, goal.x - v.x), reach = Math.min(650, distance(v, goal));
      c.flareTarget = { x: v.x + Math.cos(angle) * reach, y: v.y + Math.sin(angle) * reach, utility: true };
      selectVehicleAmmo(v, 'FLARE'); return c.flareTarget;
    }
  }
  if (target) {
    const desired = target.vehicle ? 'AP' : 'HE';
    if (!selectVehicleAmmo(v, desired)) selectVehicleAmmo(v, desired === 'AP' ? 'HE' : 'AP');
    if (c.contactId !== target.id || s.time - c.lastSeenAt > 3) { c.contactId = target.id; c.contactAt = s.time + .65; }
    c.lastSeenAt = s.time;
  }
  return target;
}
function aiShotSafe(s, v, target, gunner, p) {
  if (target.utility) return true;
  const roster = [...(s.squad || []), ...(s.allies || [])], friendly = roster.filter(a => a.faction === v.faction);
  const type = v.operation.chamberedAmmo, blastRadius = type === 'HE' ? p.blastRadius : 28;
  if (distance(v, target) < blastRadius + v.hullLength / 2 + 15 || !scenarioFriendlyLaneClear(v, target, friendly)) return false;
  if (friendly.some(a => a.alive && distance(a, target) < blastRadius + 20)) return false;
  if ((s.vehicles || []).some(other => other !== v && other.faction === v.faction && !other.wreck && distance(other, target) < blastRadius + other.hullLength / 2 + 10)) return false;
  const canSee = civilian => squadCanSeePoint({ ...s, squad: [gunner] }, civilian);
  if ((s.civilians || []).some(a => a.alive && canSee(a) && distance(a, target) < blastRadius + 15)) return false;
  return scenarioCivilianFireClear(gunner, target, { time: s.time, seed: s.seed, civilians: s.civilians || [], canSee });
}
function updateGun(s, v, c, p, gunner, target, input, dt, hooks) {
  const caps = tankCapabilities(v), isHuman = human(s, gunner);
  const authority = gunner ? `${gunner.id}:${isHuman}:${gunner.vehicleSeat}:${gunner.vehicleReadyAt || 0}` : null;
  if (c.gunnerAuthority !== authority || v.operation.fireAuthority !== authority || c.weaponRevision !== (v.tankDamage?.weaponRevision || 0)) {
    c.gunnerAuthority = authority; v.operation.fireAuthority = authority; v.operation.triggerArmed = false;
    c.weaponRevision = v.tankDamage?.weaponRevision || 0;
  }
  if (!gunner || s.time < finite(gunner.vehicleReadyAt)) return;
  if (!caps.canFireCannon) v.operation.triggerArmed = false;
  else if (isHuman && !input.fire) v.operation.triggerArmed = true;
  if (!point(target)) return;
  const desired = Math.atan2(target.y - v.y, target.x - v.x), rate = p.turretRate * caps.traverseScale;
  if (caps.canTraverse) v.turretAngle += clamp(angleDelta(v.turretAngle, desired), -rate * dt, rate * dt);
  const requested = isHuman ? input.fire && v.operation.triggerArmed : target.utility || s.time >= c.contactAt && scenarioContactVisible(s, v, target) && aiShotSafe(s, v, target, gunner, p);
  if (!requested || Math.abs(angleDelta(v.turretAngle, desired)) > .1 || !caps.canFireCannon || !v.operation.chamberedAmmo || v.operation.loadRemaining > 0) return;
  const reach = v.hullLength / 2 + 18, muzzle = { x: v.x + Math.cos(v.turretAngle) * reach, y: v.y + Math.sin(v.turretAngle) * reach };
  if (getSolidWalls(s.world).some(w => rayHitsBox(v, muzzle, w)) || vehiclesBlockLine(s, v, muzzle, v.id)) return;
  const shot = takeVehicleShot(s, v, { actorId: gunner.id });
  if (!shot) return;
  if (shot.ammoType === 'FLARE') { c.lastFlareAt = s.time; c.flareTarget = null; }
  v.muzzleUntil = s.time + .15;
  hooks.fire?.(v, target, { ...shot, ...muzzle, angle: v.turretAngle });
}

export function updateScenarioVehicles(s, inputs = {}, dt = 1 / 30, hooks = {}) {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  dt = Math.min(dt, .1); syncVehicleCrew(s);
  const roster = [...(s.squad || []), ...(s.allies || [])];
  for (const v of s.vehicles || []) {
    const p = getVehicleProfile(v);
    if (!p || !v.operation) continue;
    for (const event of advanceTankDamage(s, v, dt)) hooks.onTankEvent?.(v, event);
    if (v.wreck || v.hp <= 0) { v.engineRunning = false; v.speed = 0; v.moving = false; continue; }
    const c = stateFor(v), { driver, gunner, spotter } = crewFor(s, v, roster);
    const drivingHuman = human(s, driver), firingHuman = human(s, gunner);
    const driverReady = !!driver && s.time >= finite(driver.vehicleReadyAt);
    const service = driverReady && !drivingHuman ? aiService(s, v, c, driver) : null;
    const gunnerReady = !!gunner && s.time >= finite(gunner.vehicleReadyAt) && (firingHuman || !v.operation.serviceDepotId);
    const driveInput = drivingHuman ? cleanInput(inputs[driver.id] || {}) : null;
    let drive = driverReady ? drivingHuman
      ? { throttle: finite(driveInput.vehicleThrottle, -driveInput.moveY), steer: finite(driveInput.vehicleSteer, driveInput.moveX), brake: driveInput.vehicleBrake === true }
      : service?.hold ? { throttle: 0, steer: 0, brake: true } : aiDrive(s, v, c, hooks, service?.goal) : { throttle: 0, steer: 0, brake: false };
    const driveAuthority = driver ? `${driver.id}:${drivingHuman}` : null;
    if (c.authority !== driveAuthority) { c.authority = driveAuthority; c.routeGoal = null; }
    const gunInput = firingHuman ? cleanInput(inputs[gunner.id] || {}) : {};
    const target = gunnerReady ? firingHuman
      ? point({ x: gunInput.aimX, y: gunInput.aimY }) ? { x: gunInput.aimX, y: gunInput.aimY } : null
      : aiTarget(s, v, c, p, gunner, hooks) : null;
    advanceVehicleOperation(s, v, dt, {
      driverActive: driverReady, automaticDriver: driverReady && !service?.hold && (!drivingHuman || v.operation.difficulty !== 'hardcore'),
      gunnerActive: gunnerReady, automaticGunner: gunnerReady && (!firingHuman || v.operation.difficulty !== 'hardcore'),
      throttle: drive.throttle, steer: drive.steer,
    });
    const motion = vehicleDriveStep(v, dt, { ...drive, automatic: !drivingHuman });
    moveHull(s, v, motion, c, hooks);
    if (spotter && s.time >= finite(spotter.vehicleReadyAt)) {
      const input = human(s, spotter) ? cleanInput(inputs[spotter.id] || {}) : null;
      if (input && Number.isFinite(input.aimX) && Number.isFinite(input.aimY) && Math.hypot(input.aimX - v.x, input.aimY - v.y) > 3)
        v.operation.spotterAngle = Math.atan2(input.aimY - v.y, input.aimX - v.x);
      else if (!input) v.operation.spotterAngle = finite(v.operation.spotterAngle) + dt * .35;
    }
    updateGun(s, v, c, p, gunnerReady ? gunner : null, target, gunInput, dt, hooks);
    for (const event of drainVehicleOperationEvents(v)) if (event.type !== 'shot') hooks.sound?.('tank_damage', v,
      { weapon: 'tank-cannon', tankEventType: event.type, vehicleId: v.id, tankEventId: `op:${v.id}:${event.revision}` });
    if (v.engineRunning && s.time >= c.engineSoundAt) {
      c.engineSoundAt = s.time + 1; hooks.sound?.('vehicle_engine', v, { weapon: 'vehicle-engine', vehicleId: v.id,
        vehicleEventType: 'engine-running', engineLoad: Math.min(1, Math.abs(v.speed) / p.forwardSpeed) });
    }
  }
  syncVehicleCrew(s);
}
