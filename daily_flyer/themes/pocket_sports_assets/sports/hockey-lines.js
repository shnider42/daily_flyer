import { cageSweep, routeAroundNet } from "./hockey-geometry.js";
import { HockeyClubs } from "../data/clubs.js";
import { clamp, distance, norm } from "../core/math.js";
import { movePlayer } from "../core/movement.js";

// Physical slots stay stable for puck references, penalties and online seats.
// Roster indices identify people and keep their energy when they go to the bench.
const firstUnit = [18, 12, 13, 1, 2, 0];
export const slotFor = index => index >= 18 ? 0 : index >= 12 ? 1 + (index - 12) % 2 : [5, 3, 4][index % 3];
export const unitFor = index => index >= 18 ? index - 18 : index >= 12 ? Math.floor((index - 12) / 2) : Math.floor(index / 3);
export const roleFor = index => ["G", "LD", "RD", "LW", "RW", "C"][slotFor(index)];
export const clubFor = team => HockeyClubs[team?.short];
export const benchGate = (g, p) => ({ x: 22, y: g.rules.height * (p.side ? 0.395 : 0.605) + (p.slot - 3) * 30 });
export const localSeat = g => g?.controllers?.find(s => s.id === g.localControllerId);
export const lockFor = (g,p) => g.controllers?.find(s => s.playerId === p.id && s.mode === "skater");
export const tactics = {
  forecheck: ["Balanced", "High press", "Protect slot"],
  breakout: ["Balanced", "Stretch", "Close support"],
};
export function applyHockeyIdentity(g, p, index) {
  const r = clubFor(g.teams[p.side])?.players[index];
  if (!r) return false;
  Object.assign(p, {
    rosterIndex: index, line: unitFor(index), name: r.first + " " + r.last, number: r.number,
    hand: r.hand, role: roleFor(index), position: r.pos, speedRating: r.speed,
    physical: r.physical, defense: r.defense, overall: r.overall,
    ratings: { passing: r.pass, shooting: r.shot, lofting: Math.round(0.72*r.pass + 0.28*r.shot), crossing: r.pass },
  });
  return true;
}

export function setupLines(g, starter = null) {
  g.benches = [0,1].map(() => ({ energy: Array(20).fill(1), shifts: Array(20).fill(0) }));
  g.tactics = [0,1].map(() => ({ forecheck: 0, breakout: 0 }));
  for (const p of g.players) {
    const sameGroup = Number.isInteger(starter) && starter >= 0 && starter < 20 && !p.side &&
      (starter >= 18 ? p.keeper : starter >= 12 ? [1,2].includes(p.slot) : p.slot >= 3);
    const index = firstUnit[p.slot] + (sameGroup ? unitFor(starter) * (p.keeper ? 1 : p.slot < 3 ? 2 : 3) : 0);
    applyHockeyIdentity(g, p, index);
    Object.assign(p, { shift: 0, changing: false, butterfly: 0 });
  }
}

function nextIndex(g,p) {
  const defense = p.slot < 3;
  const count = defense ? 3 : 4;
  const energy = g.benches[p.side].energy;
  let best = null;
  for (let i = 1; i < count; i++) {
    const index = firstUnit[p.slot] + (p.line+i)%count * (defense ? 2 : 3);
    if (g.players.some(q => !q.retired && q.side === p.side && q.rosterIndex === index)) continue;
    if (energy[index] >= .72) return index;
    if (best === null || energy[index] > energy[best]) best = index;
  }
  return best;
}

export function assignReserve(g,p,reserve) {
  const next = nextIndex(g,p);
  if (next != null && applyHockeyIdentity(g, reserve, next)) {
    reserve.stamina = g.benches[p.side].energy[next];
    reserve.changing = false;
    reserve.nextIndex = null;
    reserve.shift = 0;
    reserve.freshShift = true;
  }
}

function queue(g,p,index,delay = 0) {
  if (p.offIce || p.retired || p.keeper || index == null || index === p.rosterIndex ||
      p.nextIndex != null || p.replacementFor !== undefined || p.penalty || p.changing) return false;
  p.nextIndex = index;
  p.changeAt = g.time + delay;
  return true;
}

// A locked player controls only their shift. A team controller never swaps
// out another human. Hold the puck to defer the exchange until a safe release.
export function hockeyBenchAction(g, seat, actor, name) {
  const side = actor.side;
  if (name === "hockey-forecheck" || name === "hockey-breakout") {
    const key = name.slice(7);
    const value = g.tactics[side][key] = (g.tactics[side][key]+1)%3;
    g.emit("tactic", { side, key, value });
    return true;
  }
  const locked = seat?.mode === "skater";
  let queued = 0;
  for (const p of g.players) {
    if (p.side !== side || p.keeper || p.rosterIndex == null) continue;
    if (locked) {
      if (p.id !== actor.id) continue;
      if (seat.benched && p.shift < 1.5) return false;
    } else if (lockFor(g,p) || (p.slot < 3) !== (name === "hockey-lines-d")) continue;
    if (queue(g,p,locked && seat.benched ? seat.lockIndex : nextIndex(g,p),queued * .28)) queued++;
  }
  if (queued) g.emit("change-called", {side, player:actor.id, unit: locked ? "shift" : name.endsWith("-d") ? "D" : "F" });
  return queued > 0;
}

function exchange(g,p,seat) {
  const bench = g.benches[p.side], index = p.nextIndex;
  bench.energy[p.rosterIndex] = p.stamina;
  bench.shifts[p.rosterIndex]++;
  if (g.ball.receiver === p.id) {
    g.ball.receiver = null;
    g.ball.passTarget = null;
  }
  if (g.ball.passer === p.id) g.ball.passer = null;
  if (g.fightChallenge?.target === p.id || g.fightChallenge?.from === p.id) g.fightChallenge = null;
  applyHockeyIdentity(g,p,index);
  Object.assign(p, { stamina: bench.energy[index], shift: 0, changing: false, nextIndex: null,
    freshShift:true, shotHold: 0, shotWindup: 0, pendingShot: null, shotChargeBlocked: true, fightBlocked:true, fightHold: 0,
    fightCooldown: 0, callCooldown: 0, callFlash: 0, decision: .18, tackleCooldown:0,
    vx: 125, vy: 0, fx: 1, fy: 0, stun:0 });
  if (seat) {
    seat.benched = index !== seat.lockIndex;
    seat.energy = bench.energy[seat.lockIndex];
  }
  g.emit("line-change", {side:p.side, player:p.id, index, benched:!!seat?.benched});
}

export function stepLines(g,dt) {
  if (g.phase !== "play" && g.phase !== "break") return;
  const intermission = g.phase === "break";
  for (let side=0; side<2; side++) {
    const bench = g.benches[side];
    const automatic = !g.controllers.some(s => s.side === side && s.mode === "team" && !s.detached) &&
      (g.autoplay || g.controllers.length > 0 || side === 1);
    for (let i=0; i<20; i++) bench.energy[i] = Math.min(1,bench.energy[i] + dt * (intermission ? .24 : .083));
    for (const p of g.players) {
      if (p.side !== side || p.retired || p.rosterIndex == null) continue;
      const seat = lockFor(g,p);
      if (seat) seat.energy = bench.energy[seat.lockIndex];
      if (p.offIce || intermission) {
        p.stamina = Math.min(1,p.stamina+dt*(intermission ? .24 : .04));
        if (intermission) p.shift = 0;
      }
      bench.energy[p.rosterIndex] = p.stamina;
      if (p.offIce || p.keeper || intermission) continue;
      p.shift += dt;
      if (seat?.benched && seat.energy >= .93 && p.shift >= 3.5) queue(g,p,seat.lockIndex);
      else if (!seat && automatic && p.stamina < (p.slot < 3 ? .34 : .41) && p.shift > 8)
        queue(g,p,nextIndex(g,p),p.slot*.22);
      if (p.nextIndex == null || g.time < p.changeAt || p.stun > 0 || g.ball.owner === p.id) continue;
      if (!p.changing) {
        // Leave a passing option on the ice during simultaneous F/D changes.
        if (!seat && g.players.filter(q => q.side === side && !q.offIce && !q.keeper && !q.changing).length <= 1) continue;
        p.changing = true;
        p.pendingShot = null; p.shotWindup = 0;
      }
      if (distance(benchGate(g,p),p) < 39) exchange(g,p,seat);
    }
  }
}

export function skateToBench(g,p,dt) {
  const gate = routeAroundNet(p,benchGate(g,p)), dir = norm(gate.x-p.x,gate.y-p.y);
  movePlayer(p,g.rules,dt,dir);
}

// The crease can be challenged. A pad drop widens low coverage but sacrifices
// lateral speed. A controlled save has a short outlet window before a whistle.
export function goalieAction(g,p,name,input) {
  if (name === "hockey-pass" || name === "switch" || name === "pass") {
    if (g.ball.owner === p.id) return g.pass(p,input);
    if (g.ball.owner == null && distance(p,g.ball) < 44 && !cageSweep(p,g.ball) && !(g.ball.z > 20) && g.ball.lock <= 0) {
      g.ball.owner = p.id;
      p.freeze = 2.2;
      return g.pass(p,input);
    }
    return false;
  }
  if (name === "hockey-block" || name === "hockey-hit" || name === "shoot") {
    if (g.ball.owner === p.id) {
      g.restart("GOALIE COVER · FACE-OFF", p.side, g.rules.width*.3,g.rules.height*(p.side ? .2 : .8));
    } else {
      p.butterfly = .52;
      p.stamina = clamp(p.stamina-.07,0,1);
    }
    return true;
  }
  if (name === "hockey-poke" && p.tackleCooldown <= 0) {
    p.tackleCooldown = .55;
    p.pokeTime = .25;
    if (distance(p,g.ball) <= 65 && !cageSweep(p,g.ball) && !(g.ball.z > 16) && g.owner?.side !== p.side) {
      Object.assign(g.ball,{ owner:null, vx: (g.ball.x-p.x)*5, vy:p.side ? 390 : -390,
        lock:.16, shot:false, receiver:null, passTarget:null });
      g.lastTouch = p.side;
      g.puckEpoch++;
      g.emit("poke",{side:p.side,player:p.id});
    }
    return true;
  }
  return false;
}
