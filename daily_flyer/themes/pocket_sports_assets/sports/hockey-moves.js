import { cageSweep, goalY } from "./hockey-geometry.js";
// Short, authoritative skill windows. Nothing here depends on frame rate, a
// browser's clock, or a player ID supplied by a remote client.
import { clamp, distance, norm } from "../core/math.js";
import { planAction, releaseAction } from "../core/ballistics.js";
import { hockeyActive, hockeyContact, hockeyShot } from "./hockey.js";

export function hockeyIcons(g, p) {
  const result = new Map();
  if (!p || p.keeper) return result;
  for (const q of g.players) {
    if (q.id === p.id || q.side !== p.side || q.keeper || q.changing || !hockeyActive(q)) continue;
    result.set(q.id, "ABXY"[result.size]);
    if (result.size === 4) break;
  }
  return result;
}

function iconPass(g, p, name, input) {
  if (g.ball.owner !== p.id) return false;
  const icon = name.slice(-1).toUpperCase();
  const id = [...hockeyIcons(g, p)].find(([, label]) => label === icon)?.[0];
  const receiver = g.players[id];
  if (!receiver) return false;
  const plan = planAction(g, p, "ground", input, .65, { receiver });
  if (!plan) return false;
  const result = releaseAction(g, p, plan);
  Object.assign(g.ball, {
    receiver: id, passTarget: { ...result.target },
    lock: clamp((distance(p, receiver) - 38) / result.speed, .02, .14),
    passer: p.id, passerLock: .28,
  });
  return true;
}

function spend(p, skill, cost, cooldown, duration = .34) {
  p.skillName = skill;
  p.moveTime = duration;
  p.skillCooldown = cooldown;
  p.stamina = Math.max(0, p.stamina - cost);
  return true;
}

function moveContact(g, p, skill, input) {
  const q = g.owner;
  if (!q || cageSweep(p,q) || q.side === p.side || q.keeper || q.protectTime > 0 || p.tackleCooldown > 0) return false;
  const range = distance(p, q);
  const direction = norm(q.x - p.x, q.y - p.y);
  if (skill === "hip") {
    // Hip contact commits more momentum than a shoulder check, but has
    // shorter reach and leaves the attacker less able to turn afterward.
    if (range > 52 || Math.hypot(p.vx, p.vy) < 40) return false;
    if (!hockeyContact(g, p, input)) return false;
    if (g.ball.owner === null) {
      q.vx += direction.x * 270; q.vy += direction.y * 270;
      q.stun = .88;
    }
    p.stun = .16;
    return spend(p, "HIP CHECK", .035, 1);
  }
  if (skill === "pin") {
    const wall = Math.min(q.x, q.y, g.rules.width - q.x, g.rules.height - q.y);
    if (range > 48 || wall > 48 || !hockeyContact(g, p, direction)) return false;
    q.stun = .93; p.stun = .62;
    q.vx = q.vy = p.vx = p.vy = 0;
    g.ball.vx *= .25; g.ball.vy *= .25;
    return spend(p, "BOARD PIN", .05, 1.3, .62);
  }
  // A stick lift is a closer, less forceful alternative to the poke.
  if (range > 44 || !hockeyContact(g, p, direction, true)) return false;
  q.stun = .23;
  g.ball.vx *= .12; g.ball.vy *= .12;
  g.ball.passer = q.id; g.ball.passerLock = .25;
  return spend(p, "STICK LIFT", .02, .66);
}

export function hockeyMove(g, p, name, input = {}) {
  if (g.phase !== "play" || !hockeyActive(p) || p.keeper || p.stun > 0 || p.shotWindup > 0) return false;
  if (name === "hockey-vision") {
    p.visionTime = .4;
    return true;
  }
  if (name === "hockey-block") {
    if (g.ball.owner === p.id || p.stamina < .025) return false;
    p.blockTime = .42;
    return true;
  }
  if (/^hockey-icon-[abxy]$/.test(name)) return iconPass(g, p, name, input);
  if (p.skillCooldown > 0 || p.stamina < .04) return false;
  if (["hockey-lift", "hockey-hip", "hockey-pin"].includes(name))
    return moveContact(g, p, name.slice(7), input);
  if (g.ball.owner !== p.id) return false;
  const hand = input.x > .1 ? 1 : input.x < -.1 ? -1 : p.x < g.rules.width / 2 ? 1 : -1;
  const attack = p.side ? 1 : -1;
  if (name === "hockey-reverse") {
    const target = g.players.filter(q => q.side !== p.side && !q.keeper && hockeyActive(q) &&
      distance(p, q) < 52 && !cageSweep(p,q)).sort((a, b) => distance(p, a) - distance(p, b))[0];
    if (target) {
      const away = norm(target.x - p.x, target.y - p.y);
      target.vx += away.x * 235; target.vy += away.y * 235;
      target.stun = Math.max(target.stun || 0, .35);
      g.emit("hit", { side: p.side, player: p.id });
    }
    p.vx *= .62; p.vy *= .62;
    p.protectTime = .21;
    return spend(p, "REVERSE HIT", .08, 1.2);
  }
  if (name === "hockey-deke" || name === "hockey-toe") {
    const toe = name === "hockey-toe";
    const cut = toe ? 230 : 152;
    p.vx = p.vx * .55 + hand * cut;
    p.vy = p.vy * (toe ? .28 : .78) + attack * (toe ? -48 : 62);
    p.protectTime = toe ? .2 : .14;
    return spend(p, toe ? "TOE DRAG" : "DEKE", toe ? .065 : .04, toe ? .82 : .54);
  }
  if (name === "hockey-legs" || name === "hockey-lacrosse") {
    const scoop = name === "hockey-lacrosse";
    // Clear the post before scooping. A stick cannot go through the mesh.
    const line = goalY(1-p.side);
    const goalDistance = distance(p, { x: g.rules.width / 2, y: line });
    if (scoop && (goalDistance > 190 || (line-p.y)*attack <= 0)) return false;
    const aimX = Math.abs(input.x || 0) > .1 ? input.x : -hand * .73;
    if (!hockeyShot(g, p, { ...input, x: aimX }, scoop ? .44 : .68)) return false;
    g.ball.shotStyle = p.shotStyle = scoop ? "lacrosse" : "legs";
    if (scoop) {
      // Solve for a short arc that reaches the goal at pad height.
      const t = clamp((goalDistance - 21) / Math.hypot(g.ball.vx, g.ball.vy), .035, .39);
      g.ball.z = 18;
      g.ball.vz = (24 - g.ball.z) / t + 360 * t;
      g.ball.airTime = t;
    } else {
      p.vx *= .56; p.vy *= .56;
    }
    return spend(p, scoop ? "LACROSSE" : "BETWEEN LEGS", .07, 1);
  }
  return false;
}

export function stepHockeyMoves(g, p, dt) {
  for (const key of ["blockTime", "protectTime", "visionTime", "moveTime", "skillCooldown"]) {
    if (p[key] > 0) p[key] = Math.max(0, p[key] - dt);
  }
  if (p.blockTime > 0) {
    if (g.owner?.id === p.id) p.blockTime = 0;
    else {
      const brake = Math.exp(-dt * 10);
      p.vx *= brake; p.vy *= brake;
      p.stamina = Math.max(0, p.stamina - dt * .045);
    }
  }
  if (p.visionTime > 0 || p.blockTime > 0) {
    const look = g.owner === p ? { x: g.rules.width / 2, y: goalY(1-p.side) } : g.ball;
    const facing = norm(look.x - p.x, look.y - p.y);
    p.fx = facing.x;
    p.fy = facing.y;
  }
}
