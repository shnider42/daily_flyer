/** Bounded, deterministic defensive reads of the ball already in flight. */
const RADIUS = .037;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const outfield = id => id === 'LF' || id === 'CF' || id === 'RF';

/** Match the live drag/bounce/carom model without advancing authoritative state. */
export function forecastBall(ball, wallContact, horizon = 8) {
  const b = { ...ball }, path = [], dt = 1 / 30;
  for (let time = 0; time <= horizon + 1e-8; time += dt) {
    path.push({ x: b.x, y: b.y, z: b.z, time, bounced: !!b.bounced, wallBounced: !!b.wallBounced });
    const old = { x: b.x, y: b.y, z: b.z };
    const grounded = b.bounced && b.y <= RADIUS + 1e-6 && Math.abs(b.vy) < .05;
    const speed = Math.hypot(b.vx, b.vy, b.vz), drag = grounded ? .72 : .0038 * speed;
    b.vx -= b.vx * drag * dt; b.vz -= b.vz * drag * dt;
    b.vy = grounded ? 0 : b.vy - (9.81 + b.vy * drag) * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const wall = wallContact(old, b);
    if (wall) {
      const hit = { x: old.x + (b.x - old.x) * wall.t, y: old.y + (b.y - old.y) * wall.t, z: old.z + (b.z - old.z) * wall.t };
      if (hit.y - RADIUS > wall.height) {
        path.push({ ...hit, time: time + dt * wall.t, bounced: !!b.bounced, outOfPlay: true });
        break;
      }
      const outward = b.vx * wall.normal.x + b.vz * wall.normal.z;
      b.vx -= outward * wall.normal.x * 1.38; b.vz -= outward * wall.normal.z * 1.38;
      b.x = hit.x - wall.normal.x * .15; b.z = hit.z - wall.normal.z * .15;
      b.bounced = true; b.wallBounced = true;
    }
    if (b.y < RADIUS) {
      b.y = RADIUS; b.vy = Math.abs(b.vy) > 1.4 ? Math.abs(b.vy) * .33 : 0;
      b.vx *= .83; b.vz *= .83; b.bounced = true;
    }
    if (grounded && speed < .08) break;
  }
  return path;
}

export function fieldingReaction(fielder, bunt = false) {
  return (bunt ? .105 : .14) + (1 - clamp(fielder.fielding ?? .78, 0, 1)) * .19;
}

/** Earliest reachable catch/pickup; otherwise meet the ball at its resting area. */
export function interceptFor(fielder, path, reaction = 0, retry = 0) {
  const speed = Math.max(.01, fielder.speed), reach = .92;
  let best = null;
  for (const point of path) {
    if (point.outOfPlay || point.time < retry || point.y > (point.bounced ? .88 : 2.35)) continue;
    const travel = distance(fielder, point) / speed;
    if (travel <= Math.max(0, point.time - reaction) + reach / speed) {
      best = { x: point.x, z: point.z, y: point.y, time: point.time, reachable: true, air: !point.bounced };
      break;
    }
  }
  if (best) return best;
  const point = path.at(-1) || fielder;
  return { x: point.x, z: point.z, y: point.y || 0,
    time: Math.max(point.time || 0, distance(fielder, point) / speed + reaction, retry), reachable: false, air: false };
}

/** Only one defender owns the ball. A small lead preserves a previous call. */
export function chooseInterceptor(fielders, path, { primary = null, age = 0, bunt = false, fair = true, loose = false, time = 0 } = {}) {
  const choices = fielders.filter(f => f.id !== 'C' || bunt || !fair || loose).map(f => {
    const reaction = Math.max(0, fieldingReaction(f, bunt) - age);
    const intercept = interceptFor(f, path, reaction, Math.max(0, (f.retryFieldAt || 0) - time));
    return { id: f.id, ...intercept, priority: f.id === 'CF' ? 0 : outfield(f.id) ? 1 : 2 };
  }).sort((a, b) => a.time - b.time || a.priority - b.priority || a.id.localeCompare(b.id));
  const previous = choices.find(c => c.id === primary), best = choices[0];
  return previous && previous.reachable === best?.reachable && previous.time <= best.time + .24 ? previous : best;
}

export function backupPoint(primary, ball, backup) {
  let dx = ball.vx || primary.x, dz = ball.vz || primary.z, length = Math.hypot(dx, dz);
  if (length < .1) { dx = 0; dz = 1; length = 1; }
  dx /= length; dz /= length;
  const side = (backup.x - primary.x) * dz - (backup.z - primary.z) * dx < 0 ? -1 : 1;
  return { x: primary.x + dx * 7 + dz * side * 4, z: primary.z + dz * 7 - dx * side * 4 };
}
