// Northline vehicle dynamics. World units are pixels; HUD km/h = |speed| * 0.32.
// Steering is relative to the car: positive turns right, including in reverse.
export const CAR_SPECS = Object.freeze([
  { id:'metro', name:'Fable Metro 1.6', year:1993, drive:'FWD', class:'Club', kind:'hatch', price:0, color:'#e9d6a8', power:112, mass:990, topSpeed:440, accel:156, brake:330, grip:8.2, steer:2.8, gears:5, length:38, width:21, description:'Light, forgiving, and easy to place. Your first set of keys.' },
  { id:'kestrel', name:'Arden Kestrel', year:1987, drive:'RWD', class:'Street', kind:'coupe', price:12500, color:'#c25338', power:164, mass:1120, topSpeed:505, accel:178, brake:340, grip:6.4, steer:2.9, gears:5, length:43, width:22, description:'An honest rear-drive coupe. Brake early and feed in the throttle.' },
  { id:'tempest', name:'Morrow Tempest V8', year:1971, drive:'RWD', class:'Muscle', kind:'muscle', price:24000, color:'#7f9ca5', power:302, mass:1540, topSpeed:555, accel:222, brake:310, grip:5.2, steer:2.5, gears:4, length:48, width:24, description:'A long hood, a big V8, and a rear axle with its own opinions.' },
  { id:'vector', name:'Koya Vector RS', year:1998, drive:'AWD', class:'Sport', kind:'rally', price:35000, color:'#587e9f', power:276, mass:1290, topSpeed:595, accel:235, brake:395, grip:9.4, steer:2.7, gears:6, length:43, width:23, description:'All-wheel traction and a turbocharged shove out of every corner.' },
  { id:'sprite', name:'Linden Sprite R', year:2001, drive:'RWD', class:'Sport', kind:'roadster', price:42500, color:'#d7bb58', power:224, mass:830, topSpeed:610, accel:240, brake:425, grip:8.5, steer:3.1, gears:6, length:37, width:22, description:'Low mass, quick responses, and very little between you and the road.' },
  { id:'aurora', name:'Vesper Aurora GT', year:2005, drive:'RWD', class:'GT', kind:'gt', price:72000, color:'#d4e0d8', power:468, mass:1375, topSpeed:750, accel:284, brake:455, grip:9.1, steer:2.65, gears:6, length:46, width:25, description:'A long-legged grand tourer that comes alive on a fast circuit.' },
]);

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : lo));
const level = n => Math.round(clamp(Number(n) || 0, 0, 3));
const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const length = (x, y) => Math.hypot(x, y);

export function vehicleStats(spec, upgrades = {}, tune = {}) {
  const engine = level(upgrades.engine), tires = level(upgrades.tires);
  const brakes = level(upgrades.brakes), weight = level(upgrades.weight);
  const gearing = clamp(Number(tune.gearing) || 1, .8, 1.2);
  const balance = clamp(Number(tune.balance) || 0, -1, 1);
  return {
    topSpeed: spec.topSpeed * (1 + engine * .055) * gearing,
    accel: spec.accel * (1 + engine * .105 + weight * .045) / gearing,
    brake: spec.brake * (1 + brakes * .12 + weight * .025),
    grip: spec.grip * (1 + tires * .095) * (1 - balance * .055),
    steer: spec.steer * (1 + balance * .08),
    mass: spec.mass * (1 - weight * .045),
    power: Math.round(spec.power * (1 + engine * .105)),
    gearing, balance,
  };
}

export function createCar(spec = CAR_SPECS[0], x = 0, y = 0, heading = 0, upgrades = {}, tune = {}) {
  if (typeof spec === 'string') spec = CAR_SPECS.find(c => c.id === spec) || CAR_SPECS[0];
  return {
    spec, id:spec.id, x, y, heading, vx:0, vy:0, speed:0,
    width:spec.width || 22, length:spec.length || 42, radius:(spec.width || 22) * .7,
    stats:vehicleStats(spec, upgrades, tune), upgrades:{...upgrades}, tune:{...tune},
    slip:0, rpm:850, gear:1, damage:0, steering:0, yawRate:0,
    skidding:false, braking:false, reversing:false, throttle:0,
    reverseTimer:0, collisionCooldown:0, aiTarget:1, aiLaps:0,
    _gearUp:false, _gearDown:false,
  };
}

export function stepCar(car, input = {}, dt = 1 / 60, surface = 1) {
  dt = clamp(dt, 0, .12);
  if (!dt) return car;
  const s = car.stats || (car.stats = vehicleStats(car.spec, car.upgrades, car.tune));
  const throttle = clamp(Number(input.throttle) || 0, 0, 1);
  const brake = clamp(Number(input.brake) || 0, 0, 1);
  const steering = clamp(Number(input.steer) || 0, -1, 1);
  const handbrake = Boolean(input.handbrake);
  const automatic = input.automatic !== false;
  if (!automatic) {
    if (input.gearUp && !car._gearUp) car.gear = clamp(car.gear + 1, 1, car.spec.gears);
    if (input.gearDown && !car._gearDown) car.gear = clamp(car.gear - 1, 1, car.spec.gears);
  }
  car._gearUp = Boolean(input.gearUp); car._gearDown = Boolean(input.gearDown);
  surface = clamp(surface, .25, 1.15);
  const steps = Math.ceil(dt / (1 / 120)), h = dt / steps;
  for (let i = 0; i < steps; i++) {
    car.steering += (steering - car.steering) * (1 - Math.exp(-12 * h));
    const oldCos = Math.cos(car.heading), oldSin = Math.sin(car.heading);
    let forward = car.vx * oldCos + car.vy * oldSin;
    let lateral = -car.vx * oldSin + car.vy * oldCos;
    const absSpeed = Math.abs(forward);
    car.reverseTimer = brake > .1 && throttle < .1 && forward < 6
      ? Math.min(1, car.reverseTimer + h) : 0;

    const gear = Math.max(1, car.gear);
    const manualLimit = automatic ? 1 : Math.min(1, (gear + .12) / (car.spec.gears * .9));
    const maxSpeed = s.topSpeed * manualLimit * (.75 + .25 * surface);
    const speedRatio = clamp(Math.max(0, forward) / maxSpeed, 0, 1.2);
    const wrongGear = automatic ? 1 : clamp(1 - Math.max(0, gear - 1 - absSpeed / (s.topSpeed / car.spec.gears)) * .2, .4, 1);
    let acceleration = throttle * s.accel * Math.max(-.3, 1 - speedRatio * speedRatio) * wrongGear;
    if (forward < -5 && throttle > .1) acceleration = throttle * s.brake;
    if (brake > .01) {
      if (forward > 3) acceleration -= s.brake * brake;
      else if (car.reverseTimer > .16) acceleration -= s.accel * .58 * brake * Math.max(0, 1 - Math.abs(Math.min(0, forward)) / 115);
      else acceleration -= forward * 15 * brake;
    }
    if (handbrake) acceleration -= Math.sign(forward) * (85 + absSpeed * .11);
    const coast = (9 + .000075 * absSpeed * absSpeed + (1 - surface) * 100) * Math.sign(forward);
    if (Math.abs(forward) < Math.abs(coast * h) && !throttle && !brake) forward = 0;
    else forward -= coast * h;
    const beforeAccel = forward;
    forward += acceleration * h;
    if (brake && beforeAccel > 0 && forward < 0 && car.reverseTimer <= .16) forward = 0;
    forward = clamp(forward, -115, s.topSpeed * 1.04);

    // A speed-sensitive yaw response makes braking meaningful without making
    // keyboard steering twitchy. Rear-drive throttle adds a small rotation bias.
    const yawSpeed = Math.min(absSpeed / 85, 1) * s.steer / (1 + absSpeed / 330);
    const rotationBias = car.spec.drive === 'RWD' ? 1 + throttle * .07 : car.spec.drive === 'FWD' ? 1 - throttle * .06 : 1;
    const wantedYaw = car.steering * yawSpeed * Math.sign(forward || 1) * rotationBias * (handbrake ? 1.38 : 1);
    car.yawRate += (wantedYaw - car.yawRate) * (1 - Math.exp(-8 * h));
    const rotation = car.yawRate * h;
    car.heading = angle(car.heading + rotation);
    // Reproject the old velocity into the newly turned body frame. Grip removes
    // lateral velocity over time; it never snaps the velocity to the new heading.
    const projectedForward = forward * Math.cos(rotation) + lateral * Math.sin(rotation);
    lateral = -forward * Math.sin(rotation) + lateral * Math.cos(rotation);
    forward = projectedForward;
    let lateralGrip = s.grip * surface;
    if (handbrake) lateralGrip *= car.spec.drive === 'AWD' ? .22 : .13;
    if (car.spec.drive === 'RWD' && throttle > .8 && absSpeed < 160) lateralGrip *= .89;
    lateral *= Math.exp(-lateralGrip * h);
    const cos = Math.cos(car.heading), sin = Math.sin(car.heading);
    car.vx = forward * cos - lateral * sin;
    car.vy = forward * sin + lateral * cos;
    car.x += car.vx * h; car.y += car.vy * h;
    car.speed = forward;
    car.slip = Math.atan2(lateral, Math.max(20, Math.abs(forward)));
    car.skidding = Math.abs(lateral) > 28 || (handbrake && Math.abs(forward) > 48);
    car.braking = brake > .1 || handbrake;
    car.reversing = forward < -4;
    car.throttle = throttle;
    car.collisionCooldown = Math.max(0, car.collisionCooldown - h);
    if (automatic) car.gear = Math.max(1, Math.min(car.spec.gears, 1 + Math.floor(Math.abs(forward) / (s.topSpeed / (car.spec.gears - .35)))));
    const gearFloor = (Math.max(1, car.gear) - 1) * s.topSpeed / car.spec.gears;
    const gearRange = s.topSpeed / car.spec.gears;
    const wantedRpm = forward < -4 ? 1700 + Math.abs(forward) * 21 : clamp(1500 + (Math.abs(forward) - gearFloor) / gearRange * 4800 + throttle * 600, 850, 7400);
    car.rpm += (wantedRpm - car.rpm) * (1 - Math.exp(-10 * h));
    if (Math.abs(forward) < 2 && throttle < .1) car.rpm += (850 - car.rpm) * (1 - Math.exp(-12 * h));
  }
  return car;
}

function impactCar(car, nx, ny, penetration) {
  car.x += nx * (penetration + .05); car.y += ny * (penetration + .05);
  const normalSpeed = car.vx * nx + car.vy * ny;
  if (normalSpeed >= 0) return 0;
  car.vx -= normalSpeed * 1.15 * nx; car.vy -= normalSpeed * 1.15 * ny;
  car.vx *= .96; car.vy *= .96;
  const impact = -normalSpeed;
  if (impact > 40 && car.collisionCooldown <= 0) {
    car.damage = Math.min(100, car.damage + Math.min(9, impact * .018));
    car.collisionCooldown = .3;
  }
  car.speed = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  return impact;
}

export function resolveObstacles(car, rectangles = [], bounds) {
  let maximumImpact = 0;
  const radius = car.width * .53;
  for (const longitudinal of [-car.length * .24, car.length * .24]) {
    const cx = car.x + Math.cos(car.heading) * longitudinal;
    const cy = car.y + Math.sin(car.heading) * longitudinal;
    for (const rect of rectangles) {
      if (cx + radius < rect.x || cx - radius > rect.x + rect.w || cy + radius < rect.y || cy - radius > rect.y + rect.h) continue;
      const px = clamp(cx, rect.x, rect.x + rect.w), py = clamp(cy, rect.y, rect.y + rect.h);
      let dx = cx - px, dy = cy - py, distance = length(dx, dy), penetration;
      if (distance < .0001) {
        const edges = [
          {d:cx - rect.x, nx:-1, ny:0}, {d:rect.x + rect.w - cx, nx:1, ny:0},
          {d:cy - rect.y, nx:0, ny:-1}, {d:rect.y + rect.h - cy, nx:0, ny:1},
        ].sort((a, b) => a.d - b.d);
        dx = edges[0].nx; dy = edges[0].ny; penetration = radius + edges[0].d; distance = 1;
      } else {
        if (distance >= radius) continue;
        penetration = radius - distance;
      }
      maximumImpact = Math.max(maximumImpact, impactCar(car, dx / distance, dy / distance, penetration));
    }
  }
  if (bounds) {
    const margin = car.length * .48;
    if (car.x < margin) maximumImpact = Math.max(maximumImpact, impactCar(car, 1, 0, margin - car.x));
    if (car.x > bounds.width - margin) maximumImpact = Math.max(maximumImpact, impactCar(car, -1, 0, car.x - bounds.width + margin));
    if (car.y < margin) maximumImpact = Math.max(maximumImpact, impactCar(car, 0, 1, margin - car.y));
    if (car.y > bounds.height - margin) maximumImpact = Math.max(maximumImpact, impactCar(car, 0, -1, car.y - bounds.height + margin));
  }
  return maximumImpact;
}

export function resolveCarCollision(a, b) {
  let dx = b.x - a.x, dy = b.y - a.y, distance = length(dx, dy);
  const radii = a.radius + b.radius;
  if (distance >= radii) return 0;
  if (distance < .001) { dx = 1; dy = 0; distance = 1; }
  const nx = dx / distance, ny = dy / distance;
  const invA = 1 / (a.stats?.mass || a.spec.mass || 1000), invB = 1 / (b.stats?.mass || b.spec.mass || 1000);
  const penetration = radii - distance + .1;
  a.x -= nx * penetration * invA / (invA + invB); a.y -= ny * penetration * invA / (invA + invB);
  b.x += nx * penetration * invB / (invA + invB); b.y += ny * penetration * invB / (invA + invB);
  const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relative >= 0) return 0;
  const impulse = -1.12 * relative / (invA + invB);
  a.vx -= impulse * invA * nx; a.vy -= impulse * invA * ny;
  b.vx += impulse * invB * nx; b.vy += impulse * invB * ny;
  for (const car of [a, b]) {
    if (-relative > 40 && car.collisionCooldown <= 0) {
      car.damage = Math.min(100, car.damage + Math.min(7, -relative * .014)); car.collisionCooldown = .3;
    }
    car.speed = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  }
  return -relative;
}

function pointAhead(path, target, x, y, ahead, loop) {
  const n = path.length;
  let index = target;
  let px = x, py = y;
  for (let visited = 0; visited < n; visited++) {
    const end = path[index];
    const segment = length(end.x - px, end.y - py);
    if (segment >= ahead || (!loop && index === n - 1)) {
      const ratio = segment ? Math.min(1, ahead / segment) : 0;
      return { x:px + (end.x - px) * ratio, y:py + (end.y - py) * ratio };
    }
    ahead -= segment; px = end.x; py = end.y; index = (index + 1) % n;
  }
  return path[target];
}

export function drivePath(car, path, opts = {}) {
  if (!path || path.length < 2) return {throttle:0, brake:1, steer:0, handbrake:false};
  const loop = opts.loop !== false, n = path.length;
  car.aiTarget = clamp(Math.round(car.aiTarget ?? 1), 0, n - 1);
  let target = path[car.aiTarget];
  const reach = clamp(30 + Math.abs(car.speed) * .11, 30, 78);
  for (let tries = 0; tries < Math.min(n, 3); tries++) {
    const previous = path[(car.aiTarget - 1 + n) % n];
    const sx = target.x - previous.x, sy = target.y - previous.y;
    const segLength = length(sx, sy) || 1;
    const along = ((car.x - previous.x) * sx + (car.y - previous.y) * sy) / segLength;
    const across = Math.abs((car.x - previous.x) * sy - (car.y - previous.y) * sx) / segLength;
    if (length(target.x - car.x, target.y - car.y) > reach && !(along > segLength && across < 100)) break;
    if (!loop && car.aiTarget === n - 1) { car.aiFinished = true; break; }
    car.aiTarget = (car.aiTarget + 1) % n;
    car.aiPassed = (car.aiPassed || 0) + 1;
    if (car.aiTarget === 1) car.aiLaps = (car.aiLaps || 0) + 1;
    target = path[car.aiTarget];
  }
  if (car.aiFinished && !loop) return {throttle:0, brake:1, steer:0, handbrake:false};
  const previous = path[(car.aiTarget - 1 + n) % n];
  const sx = target.x - previous.x, sy = target.y - previous.y, seg2 = sx * sx + sy * sy || 1;
  const projection = clamp(((car.x - previous.x) * sx + (car.y - previous.y) * sy) / seg2, 0, 1);
  const onPathX = previous.x + sx * projection, onPathY = previous.y + sy * projection;
  const deviation = length(car.x - onPathX, car.y - onPathY);
  const ahead = opts.lookAhead ?? (46 + Math.abs(car.speed) * .25);
  const aim = deviation > 140 ? target : pointAhead(path, car.aiTarget, onPathX, onPathY, ahead, loop);
  const direction = Math.atan2(sy, sx);
  const lane = Number(opts.laneOffset) || 0;
  const aimX = aim.x - Math.sin(direction) * lane, aimY = aim.y + Math.cos(direction) * lane;
  const difference = angle(Math.atan2(aimY - car.y, aimX - car.x) - car.heading);
  const steer = clamp(difference * 2.65 - (car.yawRate || 0) * .12, -1, 1);
  let targetSpeed = opts.targetSpeed ?? car.stats.topSpeed * .78;
  // Preview upcoming bends and start braking before the apex. Looking beyond the
  // immediate waypoint also handles a densely sampled curve at high speed.
  const previewDistance = Math.max(190, car.speed * car.speed / (car.stats.brake * 1.5) + 110);
  let travelled = length(target.x - onPathX, target.y - onPathY);
  for (let offset = 0; offset < Math.min(10, n - 1) && travelled < previewDistance; offset++) {
    const i = (car.aiTarget + offset) % n;
    if (!loop && i >= n - 1) break;
    const a = path[(i - 1 + n) % n], b = path[i], c = path[(i + 1) % n];
    const turn = Math.abs(angle(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)));
    const segmentLength = Math.min(length(b.x - a.x, b.y - a.y), length(c.x - b.x, c.y - b.y));
    const bendRadius = turn > .65 ? 78 / Math.max(.65, turn) : segmentLength / Math.max(.03, turn);
    const cornerSpeed = clamp(Math.sqrt(bendRadius * 185), 95, 380);
    const allowable = Math.sqrt(cornerSpeed * cornerSpeed + 2 * car.stats.brake * .58 * Math.max(0, travelled - ahead));
    targetSpeed = Math.min(targetSpeed, allowable);
    travelled += length(c.x - b.x, c.y - b.y);
  }
  targetSpeed *= clamp(1 - Math.abs(difference) * .21, .28, 1);
  if (deviation > 90) targetSpeed = Math.min(targetSpeed, 150);
  const error = targetSpeed - car.speed;
  return {
    throttle:clamp(error / 65, 0, 1),
    brake:clamp(-error / 110, 0, .9),
    steer, handbrake:false, automatic:true,
  };
}
