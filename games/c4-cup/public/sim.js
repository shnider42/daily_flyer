import {moveWorld} from './movement.js';
import {riderContacts} from './spill.js';
import {changeMode,stepRider} from './explore.js';
import {wallDistance} from './landmarks.js';
import { launch, tumble } from './tumble.js';
import { newWear, strike, wallLoad, advanceHeat, tireLoss, brakeLoss, needsService, canService, repairSeconds, repair } from './damage.js';

// Distances and times are SI. Position is expressed in the road's local frame,
// but speed, lateral inertia and yaw follow the car through a change of heading.
const PI = Math.PI, TAU = 2 * PI;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const approach = (current, target, maxChange) => current + clamp(target - current, -maxChange, maxChange);
const wrap = a => a > PI ? a - TAU : a < -PI ? a + TAU : a;
const stepSign = n => n < 0 ? -1 : 1;
const HALF_W = .94, HALF_L = 2.24;
const revLimit = 6600;
const gears = [0, 20.4, 31.8, 43.2, 56, 68, 83];
const wheelForce = [0, 7.65, 5.55, 4.14, 3.36, 2.74, 2.31];
const fullLock = (speed, banking) => 1 / (5 + speed * speed / (18.8 * banking));
const bankGrip = bank => 1 + 1.6 * Math.abs(bank || 0);
const driverSkills = [1, 1.02, .964, .995, .938, .978, .922, .956];

function gridCar(id, place, width, level, solo) {
  const lane = solo ? 0 : (place % 2 ? -1 : 1) * Math.min(2.38, width * .193);
  const speedFactor = [.736, .846, .994][level] * driverSkills[id];
  return {
    id, position: place, rider:null, interrupted:false, s: -3.7 - (place - 1) * 3.37, d: lane, angle: 0,
    speed: 0, sideSpeed: 0, yawRate: 0, steer: 0, braking: false, gear: 1,
    rpm: 940, slip: 0, damage: 0, drafting: false, offroad: false, impact: 0,
    roll:0, pitch:0, rollRate:0, pitchRate:0, lift:0, vy:0, landing:0,
    wreckActive:false, wreckAge:0, wallRun:false,
    wear: newWear(), dnf: false, serviceTime: 0, serviceKind: '', holdService: false,
    lap: 1, completed: 0, lapTime: 0, lastLap: 0, bestLap: 0, finishTime: 0,
    started: false, clean: true, lastClean: true, lapStart: 0,
    // Transmission, tire and contact state
    throttle: 0, shiftTime: 0, reverseTime: 0, drift: 0, hitTimer: 0, ghost: 0,
    // AI plans at a lower frequency than the physics.
    ai: { steer: 0, gas: 0, brake: 0, handbrake: false }, lane, goal: lane,
    speedFactor, launch: .025 + ((id * 7) % 11) * .009 + (2 - level) * .036,
    nextPlan: 0, targetSpeed: 0, blockedFor: 0, passUntil: 0, passLane: 0
  };
}

// A backward braking pass tells the AI where to lift for each upcoming corner.
// Speeds are based on local corner radius and available braking distance.
function makeProfile(track) {
  const n = Math.ceil(track.length / 3), spacing = track.length / n;
  const speeds = new Float32Array(n), curves = new Float32Array(n);
  const banks = new Float32Array(n), slopes = new Float32Array(n);
  for (let i = 0; i < n; ++i) {
    const s = i * spacing, point = track.at(s);
    curves[i] = point.curve;
    banks[i] = bankGrip(point.bank);
    slopes[i] = ((track.at(s + 3).y - track.at(s - 3).y) / 6) || 0;
  }
  for (let i = 0; i < n; ++i) {
    const k = Math.abs(curves[i]) * .55 + .225 * (Math.abs(curves[(i+n-1)%n]) + Math.abs(curves[(i+1)%n]));
    speeds[i] = Math.min(78, Math.sqrt(14.25 * banks[i] / Math.max(.0001, k)));
  }
  for (let i = 2 * n - 1; i >= 0; --i) {
    const j = i % n, next = speeds[(j + 1) % n];
    speeds[j] = Math.min(speeds[j], Math.sqrt(next * next + 2 * 10.3 * spacing));
  }
  return { n, spacing, speeds, curves, banks, slopes };
}

function setGear(c, gear) {
  if (c.gear === gear) return;
  c.gear = gear;
  c.shiftTime = .145;
}

// Resolve a world-space velocity projected into the tangent and normal of the road.
function setVelocity(c, along, across) {
  const co = Math.cos(c.angle), si = Math.sin(c.angle);
  c.speed = along * co + across * si;
  c.sideSpeed = across * co - along * si;
}

// World displacement uses the same yaw as the stored body-frame velocity.
// Only after moving do we locate the car in the next section's road frame.
function moveCar(track,c,from,dt){
  const heading=from.heading+c.angle;
  const si=Math.sin(heading),co=Math.cos(heading);
  const dx=dt*(c.speed*si+c.sideSpeed*co),dz=dt*(c.sideSpeed*si-c.speed*co);
  const dest=moveWorld(track,c,dx,dz,from);
  c.angle=wrap(c.angle+wrap(from.heading-dest.heading));
}

// A runoff can narrow into the trajectory even when there is no lateral speed.
function wallAngle(track,s,side,edge){
  const slope=(wallDistance(track,s+1,side)-wallDistance(track,s-1,side))*.5*side;
  return Math.atan2(slope,Math.max(.42,1-side*edge*track.at(s).curve));
}

// Positive steering turns right. Distorting a rear toe link steers the rear
// contact patch instead, so the same corner load yaws the nose the other way.
function steerBias(w, torque) {
  const s=w.suspension, f=w.frame;
  return .24*w.rack + .09*(s[1]-s[0]) - (.09+.17*torque)*(s[3]-s[2])
    + .18*(f[1]-f[0]-f[3]+f[2]) + .12*torque*(w.axle[1]-w.axle[0]);
}

// The independent rear suspension and its mounting points set a thrust angle
// even after the driver trims the wheel to cancel the yaw.
function thrustAngle(w) {
  return .028*(w.suspension[3]-w.suspension[2]) +
    .032*(w.frame[1]-w.frame[0]) + .056*(w.frame[3]-w.frame[2]);
}

export class Race {
  constructor(track, { count = 8, laps = 3, difficulty = 1, manual = false, damage = true, assist = true } = {}) {
    this.track = track;
    this.laps = Math.max(1, laps);
    this.manual = manual;
    this.assist = assist;
    this.damage = damage;
    this.time = 0;
    this.onImpact = null;
    this.level = clamp(difficulty | 0, 0, 2);
    this.wall = track.width / 2 + 4.5;
    this.profile = makeProfile(track);
    count = clamp(count | 0, 1, 8);
    const grid = Math.min(count, 6);
    this.cars = Array.from({ length: count }, (_, id) =>
      gridCar(id, id === 0 ? grid : id < grid ? id : id + 1, track.width, this.level, count === 1));
    for (const car of this.cars) {
      car.manual = this.manual;
      car.assist = this.assist;
    }
    this.order = this.cars.slice().sort((a, b) => a.position - b.position);
  }

  driverAction(action,c=this.cars[0]){
    return changeMode(this,c,action);
  }

  shift(dir, c = this.cars[0]) {
    if (c.rider || !c.manual || c.shiftTime > 0 || c.gear < 0 || c.finishTime || c.dnf || c.serviceTime>0) return;
    const desired = clamp(c.gear + Math.sign(dir), 1, 6);
    if (c.speed <= gears[desired] * 1.03) setGear(c, desired);
  }

  service(c = this.cars[0], kind = 'full') {
    if (c.rider || !this.damage || !['quick','full'].includes(kind) || !canService(c,kind)) return false;
    c.serviceKind = kind;
    c.serviceTime = repairSeconds(c,kind);
    // Tow onto the closer shoulder without gaining any track distance.
    c.d = stepSign(c.d) * (wallDistance(this.track,c.s,c.d) - 1.5);
    c.angle = c.speed = c.sideSpeed = c.yawRate = c.steer = c.slip = c.rpm = c.throttle = 0;
    c.braking = c.drafting = c.clean = false;
    c.ghost = c.serviceTime + 1.6;
    c.offroad = true;
    return true;
  }

  resetCar(c = this.cars[0]) {
    if (c.rider || c.finishTime || c.dnf || c.serviceTime>0 || c.ghost>0) return false;
    // Never skip ahead on a reset. Prefer an open stretch behind the car.
    const lane = this.track.width * .24;
    let best = -Infinity, recovery = c.s, offset = 0;
    for (let back = 0; back <= 15; back += 5) {
      for (const d of [0, -lane, lane]) {
        let clear = 80;
        for (const other of this.cars) {
          if (other === c || other.finishTime || other.dnf || other.serviceTime>0) continue;
          const ds = this.distance(other.s, c.s - back);
          const dx = Math.abs(other.d - d);
          const gap = Math.max(0, Math.abs(ds) - (ds > 0 ? Math.max(0, other.speed) * .75 : 0));
          clear = Math.min(clear, Math.max(gap, 4 * dx));
        }
        const quality = Math.min(14, clear) - back * .15 - Math.abs(d) * .35;
        if (quality > best) {
          best = quality; recovery = c.s - back; offset = d;
        }
      }
    }
    Object.assign(c, { s: recovery, d: offset, angle: 0, speed: 0, sideSpeed: 0,
      yawRate: 0, steer: 0, gear: 1, rpm: 940, drift: 0, reverseTime: 0, slip: 0,
      ghost: 1.6, offroad: false, clean: false, blockedFor: 0, lane: offset,
      passUntil: 0, nextPlan: 0, shiftTime: 0, throttle: 0, drafting: false });
    return true;
  }

  // Signed separation around the circuit, including backmarkers and the grid.
  distance(from, to) {
    const delta = to - from;
    return delta - this.track.length * Math.round(delta / this.track.length);
  }

  step(dt, input = {}) {
    this.time += dt;
    // One control object is the single-player API. A server supplies a slot
    // per grid car. A null input delegates that slot to the AI driver.
    const perCar = Array.isArray(input);
    for (const c of this.cars) {
      const controls = perCar ? input[c.id] : c.id === 0 ? input : null;
      const bot = controls == null || !!c.finishTime;
      c.hitTimer -= dt;
      c.impact = Math.max(0, c.impact - 3 * dt);
      c.drafting = false;
      if (c.rider) { stepRider(this,c,controls,dt); continue; }
      if (c.dnf) { this.coast(c,dt); continue; }
      if (c.wallRun) { this.runToWall(c,dt); continue; }
      if (c.serviceTime>0) {
        c.serviceTime = Math.max(0,c.serviceTime-dt);
        c.ghost = c.serviceTime+1.6;
        if (c.started) c.lapTime = this.time - c.lapStart;
        if (c.serviceTime < 1e-9) {
          c.serviceTime = c.ghost = 0;
          repair(c,c.serviceKind);
          c.serviceKind = '';
          this.resetCar(c);
        }
        continue;
      }
      c.ghost = Math.max(0, c.ghost - dt);
      if (this.damage) {
        advanceHeat(c,dt);
        if (c.dnf) { this.coast(c,dt); continue; }
        if (bot && !c.holdService && !c.finishTime && needsService(c) && this.service(c)) continue;
      }
      if (c.speed > 17 && !c.offroad) {
        for (const b of this.cars) {
          if (c === b || b.ghost > 0 || b.speed < 15 || Math.abs(b.angle) > .45) continue;
          const gap = this.distance(c.s, b.s);
          if (gap > 3.6 && gap < 29 && Math.abs(c.d - b.d) < 1.67 - gap * .02) {
            c.drafting = true; break;
          }
        }
      }
      const oldS = c.s;
      if (bot) {
        this.driveAI(c, dt);
        this.physics(c, dt, c.ai, true);
      } else {
        this.physics(c, dt, controls, false);
      }
      if (!c.finishTime && !c.dnf) this.timing(c, oldS, dt);
    }
    for (let i = 0; i < this.cars.length; ++i) {
      const a = this.cars[i];
      if (a.ghost > 0) continue;
      for (let j = i + 1; j < this.cars.length; ++j) {
        const b = this.cars[j];
        if (b.ghost > 0 || Math.abs(b.d - a.d) > 5) continue;
        const gap = this.distance(a.s, b.s);
        if (Math.abs(gap) < 9) this.contact(a, b, gap);
      }
    }
    for(const c of this.cars)if(c.rider)riderContacts(this,c);
    this.order.sort((a, b) => Number(a.dnf) - Number(b.dnf) ||
      (a.finishTime && b.finishTime ? a.finishTime - b.finishTime :
      a.finishTime ? -1 : b.finishTime ? 1 : (b.retiredS ?? b.s) - (a.retiredS ?? a.s)));
    for (let i = 0; i < this.order.length; ++i) this.order[i].position = i + 1;
  }

  // On retirement the car is no longer a race participant. Carry its momentum
  // through the runout, but freeze its classification at the point of failure.
  coast(c, dt) {
    c.ghost = 1;
    c.retiredS ??= c.s;
    tumble(c,dt);
    const v = Math.hypot(c.speed,c.sideSpeed);
    if (v <= .04) {
      c.speed = c.sideSpeed = c.yawRate = c.slip = 0;
      return;
    }
    const from = this.track.at(c.s);
    // Rotate the shell independently of its momentum. While the car is in
    // the air neither the banking nor a turn in the pavement can steer it.
    const flying=c.wreckActive && c.vy!==0;
    const scrub = Math.abs(c.sideSpeed) / v;
    const broken = c.wear.wheels.some(value=>value>=.98);
    const loss = flying ? 1.5 : 5.2 + 3.8*scrub + (broken ? 2.8 : 0) + (c.offroad ? 1.4 : 0);
    const ca=Math.cos(c.angle),sa=Math.sin(c.angle);
    let along=ca*c.speed-sa*c.sideSpeed,across=sa*c.speed+ca*c.sideSpeed;
    if(!flying){
      const plan=this.profile;
      const grade=plan.slopes[(Math.round(c.s/plan.spacing)%plan.n+plan.n)%plan.n];
      const bank=from.bank||0,g=9.81/(1+grade*grade+bank*bank);
      along-=g*grade*dt;
      across-=g*bank*dt;
    }
    const scale=Math.max(0,1-loss*dt/Math.max(.00001,Math.hypot(along,across)));
    c.angle=wrap(c.angle+c.yawRate*dt);
    setVelocity(c,along*scale,across*scale);
    c.yawRate *= Math.exp(-dt*((c.wreckActive?.42:1.1)+6/(v+1)));
    moveCar(this.track,c,from,dt);
    const edge = wallDistance(this.track,c.s,c.d) - Math.abs(Math.cos(c.angle))*HALF_W - Math.abs(Math.sin(c.angle))*HALF_L;
    if (Math.abs(c.d)>edge) {
      const side=stepSign(c.d),theta=wallAngle(this.track,c.s,side,edge);
      const co=Math.cos(c.angle-theta),si=Math.sin(c.angle-theta);
      const normal=si*c.speed+co*c.sideSpeed;
      c.d=side*edge;
      if(side*normal>0){
        const tangent=approach(co*c.speed-si*c.sideSpeed,0,Math.abs(normal)*.4);
        c.yawRate-=clamp(normal*si*.09,-1.8,1.8);
        c.speed=co*tangent-si*normal*.14;
        c.sideSpeed=-si*tangent-co*normal*.14;
      }
    }
    c.offroad = Math.abs(c.d)>this.track.width*.5;
    c.slip = Math.min(1,v/5)*Math.min(1,(broken?.88:.32)+scrub+.2*Math.abs(c.yawRate));
  }

  timing(c, oldS, dt) {
    const line = c.started ? (c.completed + 1) * this.track.length : 0;
    if (c.s >= line && c.s > oldS) {
      const crossing = this.time - dt * clamp((c.s - line) / (c.s - oldS), 0, 1);
      if (c.started) {
        c.lastInterrupted = c.interrupted;
        c.completed++;
        c.lastLap = crossing - c.lapStart;
        c.lastClean = c.clean;
        if (!c.interrupted && (!c.bestLap || c.lastLap < c.bestLap)) c.bestLap = c.lastLap;
        if (c.completed >= this.laps) {
          c.finishTime = crossing;
          c.lapTime = c.lastLap;
          return;
        }
        c.lap++;
      }
      c.interrupted = false;
      c.clean = true;
      c.started = true;
      c.lapStart = crossing;
    }
    if (c.started) c.lapTime = this.time - c.lapStart;
  }

  driveAI(c, dt) {
    const ai = c.ai;
    if (this.time < c.launch) return;
    const v = Math.max(0, c.speed), plan = this.profile;
    if (this.time >= c.nextPlan) {
      c.nextPlan = this.time + .095 + .008 * (c.id % 4);
      const near = Math.round((c.s + v * .135) / plan.spacing);
      const i = (near % plan.n + plan.n) % plan.n;
      const ahead = Math.round((v * .75 + 9) / plan.spacing);
      const k = plan.curves[(i + ahead) % plan.n] * .6 + plan.curves[i] * .4;
      const width = this.track.width, outer = Math.min(width * .315, width / 2 - 1.65);
      const bias = (.5 - (c.id * .618 % 1)) * 1.5;
      const line = clamp(k * 110 + bias, -outer * .75, outer * .75);
      let target = plan.speeds[i] * c.speedFactor;
      if (c.finishTime) target *= .87;
      if (c.damage>0) {
        const w=c.wear;
        // Leave braking margin for a weak circuit or a drifting rear axle.
        const brakes=.34*(brakeLoss(w,0)+brakeLoss(w,1))+.16*(brakeLoss(w,2)+brakeLoss(w,3));
        const chassis=Math.max(...w.frame,...w.springs,...w.suspension);
        target *= Math.max(.48,1-.32*chassis-.53*brakes-.18*Math.abs(w.rack));
      }
      if (this.time < 2) c.goal = c.lane;
      else {
        // Score three passing lanes. Guard the blind spot as well as the car
        // ahead, and commit to one side until the pass is complete.
        let bestCost = Infinity, chosen = line;
        for (let slot = -1; slot <= 2; ++slot) {
          const dest = slot === 2 ? line : slot * outer;
          let cost = Math.abs(dest - line) * .54 + Math.abs(dest - c.goal) * .27;
          if (c.passUntil > this.time) cost += Math.abs(dest - c.passLane) * 1.28;
          for (const b of this.cars) {
            if (b === c || b.ghost > 0) continue;
            const gap = this.distance(c.s, b.s);
            if (gap < -13 || gap > 200) continue;
            const relative = v - b.speed * Math.cos(b.angle);
            // A stationary backmarker needs much earlier warning than
            // a close rival. Allow time to cross the lane at full speed.
            const horizon = clamp(.68 + relative * .025, .68, 2.35);
            const future = gap - relative * horizon;
            const crossing = (b.d - c.d) * (b.d - dest) <= 0;
            const clear = Math.abs(dest - b.d);
            // Do not cut back through a slower car's lane during a pass.
            if (gap > 0 && future < 8 && relative > 9 && crossing &&
              Math.abs(c.d - b.d) > 2.15) cost += 140;
            if ((Math.abs(gap) < 6.2 || Math.abs(future) < 6.2) && crossing) cost += 24;
            if (clear < 2.27) {
              if (Math.abs(gap) < 6 || Math.abs(future) < 6) cost += 40;
              else if (gap > 0 && future < 27) cost += (27 - future) * .53;
              else if (gap < 0) cost += .7;
            }
          }
          if (cost < bestCost) { bestCost = cost; chosen = dest; }
        }
        if (Math.abs(chosen - line) > 1.6 && Math.abs(chosen - c.goal) > 1) {
          c.passUntil = this.time + 1.05; c.passLane = chosen;
        }
        c.goal = chosen;
      }
      for (const b of this.cars) {
        if (b === c || b.ghost > 0) continue;
        const gap = this.distance(c.s, b.s);
        if (gap < 1 || gap > 210 || Math.abs(b.d - c.d) > 2.17) continue;
        const theirSpeed = Math.max(0, b.speed * Math.cos(b.angle));
        const safe = Math.sqrt(theirSpeed ** 2 + 2 * 10.6 * Math.max(0, gap - 5.65));
        target = Math.min(target, safe);
      }
      if (Math.abs(c.angle) > .55 || c.offroad) target = Math.min(target, 13);
      c.targetSpeed = target;
    }
    c.lane = approach(c.lane, c.goal, (2.35 + this.level * .38) * dt);
    const idx = Math.round((c.s + v * .17 + 1) / plan.spacing);
    const pi = (idx % plan.n + plan.n) % plan.n;
    const k = plan.curves[pi];
    const look = clamp(5.4 + v * .41, 6, 30);
    const delta = clamp(c.lane - c.d, -look * .7, look * .7);
    const heading = c.angle + Math.atan2(c.sideSpeed, Math.max(v, 8)) * .55;
    const curvature = k / Math.max(.6, 1 - c.d * k) + 2 * (delta / look - heading) / look;
    const trim=c.damage>0 ? steerBias(c.wear,c.throttle)*Math.min(1,v/17) : 0;
    ai.steer = clamp(curvature / fullLock(v, plan.banks[pi]) - trim, -1, 1);
    const diff = c.targetSpeed - v;
    const pace = this.time < 5.5 ? [.961, .983, 1][this.level] : [.77, .89, 1][this.level];
    ai.gas = clamp(.29 + diff * .69 + v * v * .00006, 0, 1) * pace;
    ai.brake = clamp(-diff * .6, 0, 1);
    if (v < 2.5 || Math.abs(c.angle) > 1.5) {
      c.blockedFor += dt;
      if (c.blockedFor > 3.5) this.resetCar(c);
    } else c.blockedFor = 0;
  }

  physics(c, dt, input, bot) {
    const assist = bot || c.assist, manual = !bot && c.manual;
    let gas = clamp(input.gas || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1);
    const ebrake = !!input.handbrake;
    let fwd = c.speed, lateral = c.sideSpeed;
    const v = Math.abs(fwd);
    const from = this.track.at(c.s);
    // When grip goes, replace the tire's banking bonus with gravity down
    // the slope. This component is signed and follows the surface gradient.
    const sliding=Math.max(ebrake?1:c.drift,clamp((Math.abs(lateral)-1.8)/5,0,1));
    const banking=1+(bankGrip(from.bank)-1)*(1-sliding);
    const plan = this.profile;
    const grade = plan.slopes[(Math.round(c.s / plan.spacing) % plan.n + plan.n) % plan.n];
    const bank=(from.bank||0)*sliding;
    const g=9.81*Math.min(1,Math.hypot(fwd,lateral)/3)/(1+grade*grade+bank*bank);
    const gravity=-g*(grade*Math.cos(c.angle)+bank*Math.sin(c.angle));
    const acrossGravity=g*(grade*sliding*Math.sin(c.angle)-bank*Math.cos(c.angle));
    const steer = clamp(input.steer || 0, -1, 1);
    const wheelRate = bot ? 8.1 : (c.steer * steer <= 0 || Math.abs(steer) < Math.abs(c.steer)) ?
      6.6 : 4.45 - Math.min(1.45, v * .036);
    c.steer = approach(c.steer, steer, wheelRate * dt);
    const shoulder = Math.abs(c.d) - this.track.width * .5;
    const dirt = clamp((shoulder + .45) / 1.34, 0, 1);
    c.offroad = shoulder > .2;
    c.braking = brake > .06 || ebrake;
    c.shiftTime = Math.max(0, c.shiftTime - dt);
    if (!bot && brake > .35 && gas < .08 && fwd < .25 && !ebrake) {
      c.reverseTime += dt;
      if (c.reverseTime > .34) setGear(c, -1);
    } else c.reverseTime = 0;
    if (c.gear < 0) {
      if (gas > .05 && fwd > -.35) setGear(c, 1);
      else {
        const swap = brake;
        brake = gas; gas = swap;
      }
    }
    if (!manual && c.gear > 0 && !c.shiftTime) {
      if (v > gears[c.gear] * .948 && c.gear < 6) setGear(c, c.gear + 1);
      else if (c.gear > 1 && v < gears[c.gear - 1] * .807) setGear(c, c.gear - 1);
    }
    const reverse = c.gear < 0;
    const rev = v / (reverse ? 12 : gears[c.gear]);
    const w = c.wear;
    const shaft = Math.max(w.axle[0],w.axle[1]);
    const freeRPM = 940 + gas * (c.shiftTime ? 800 : 1390 + 4000*shaft*shaft);
    const rpm = Math.max(freeRPM, Math.min(1.02, rev) * revLimit);
    c.rpm += (rpm - c.rpm) * Math.min(1, dt * 15);
    c.throttle = c.shiftTime || rev >= 1 || ebrake ? 0 : gas;
    const torque = (reverse ? -4.9 : wheelForce[c.gear]) * (1 - .7 * (rev - .655) ** 2);
    const tires=w.wheels, links=w.suspension, rails=w.frame;
    const fl=tireLoss(tires[0]), fr=tireLoss(tires[1]), rl=tireLoss(tires[2]), rr=tireLoss(tires[3]);
    const front=fl+fr, rear=rl+rr, missing=fl===1||fr===1||rl===1||rr===1;
    const frontLinks=links[0]+links[1], rearLinks=links[2]+links[3];
    const frameSet=Math.max(rails[0],rails[1],rails[2],rails[3]);
    const moving=Math.min(1,v/17);
    // Damaged U-joints shudder under torque. A severed shaft cannot carry
    // drive, but the car can still coast and brake until towed.
    const shudder = shaft>.15 ? Math.sin(c.s*6.28/2.04)*shaft*.09 : 0;
    const drive = shaft>=.98 ? 0 : clamp(1-.75*shaft*shaft+shudder,0,1);
    const power=(1-.74*w.engine)*(1-.36*w.temp*w.temp)*(1-.18*w.oil);
    const traction=(1-.29*rear)*(missing?.32:1)*(1-.14*rearLinks-.23*w.springs[1]);
    const pull=c.throttle*torque*power*traction*drive*(1-dirt*(.22+moving*.35));
    const scrubDrag=(frontLinks+rearLinks+frameSet)*(.2+.029*v);
    const rolling=(front+rear)*(.31+.048*v) + (missing ? 1.2+v*.38 : 0) + scrubDrag;
    const aero=(c.drafting ? .000207 : .000329)*(1+.32*w.front+.12*w.rear+.48*w.hood);
    const drag=.34+aero*v*v+rolling+dirt*(.3+.6*moving+v*.134);

    // Front-biased hydraulic discs. Lost pressure reduces effort at the
    // affected corners. The mechanical parking brake bypasses both circuits.
    const bl=brakeLoss(w,0), br=brakeLoss(w,1), rlLoss=brakeLoss(w,2), rrLoss=brakeLoss(w,3);
    const leftStop=.34*(1-bl)*(1-.795*fl)*(1-.23*links[0]) + .16*(1-rlLoss)*(1-.75*rl)*(1-.20*links[2]);
    const rightStop=.34*(1-br)*(1-.795*fr)*(1-.23*links[1]) + .16*(1-rrLoss)*(1-.75*rr)*(1-.20*links[3]);
    // Unloaded front wheels can lock with a bent link or a failed spring.
    // Rear-only braking after a front circuit loss promotes a spin instead.
    const pedal=ebrake ? 0 : brake;
    const hardStop=clamp((pedal-.7)/.3,0,1)*moving;
    const lockFront=hardStop*Math.max(links[0]*(1-bl),links[1]*(1-br),w.springs[0]*(1-(bl+br)*.5));
    const lockRear=hardStop*Math.max((bl+br)*.5,w.springs[1])*(1-(rlLoss+rrLoss)*.5);
    const stopping=(ebrake ? 6.8*(1-.32*rear) : pedal*14.1*(leftStop+rightStop)*(1-.16*lockFront-.10*lockRear))*(1-dirt*.43);
    const engineBrake = drive * (1 - gas) * Math.min(1.25, v * .041) * (reverse ? 1 : 1.25 - c.gear * .09);
    fwd = approach(fwd + (pull + gravity + (c.drafting ? .42 : 0)) * dt, 0, (drag + stopping + engineBrake) * dt);

    // Rear slip develops under throttle or a handbrake turn. Steering assistance
    // damps excess yaw only; it has no knowledge of track position or heading.
    const throttleSlip = gas * Math.abs(c.steer) * clamp((v - 7) / 19, 0, 1);
    const loose = ebrake ? 1 : clamp((Math.abs(lateral) - 3.25) / 7, 0, 1) * (assist ? .12 : .67);
    c.drift = approach(c.drift, loose, dt * (loose > c.drift ? 4.5 : (assist ? 2.2 : 1.55)));
    // A damaged corner pulls with its excess drag. Braking shifts load
    // forward, so the stronger tire on the other side then steers the nose.
    const tireBias=(fr-fl)*.22+(rr-rl)*.09;
    const pullRight=tireBias+steerBias(w,c.throttle)+(rightStop-leftStop)*1.92*pedal;
    const authority=(1-.18*front)*(1-.14*frontLinks-.28*w.springs[0]-.13*frameSet)*(1-.44*lockFront);
    const turn=(c.steer*authority+pullRight*moving)*fullLock(v,banking)*fwd;
    const rearLoose=lockRear*.65+w.springs[1]*(.16+.21*c.throttle)+rearLinks*.07;
    const yawDemand=turn*(1+throttleSlip*(assist?.026:.112)+c.drift*1.34+rearLoose)*(1-dirt*.42);
    const crab=thrustAngle(w)*fwd;
    const counter=assist&&!ebrake ? clamp((lateral-crab)*.036,-.52,.52) : 0;
    const yawResponse=(bot?13:10.2)/(1+c.drift*1.65+.3*frontLinks);
    c.yawRate+=(yawDemand+counter-c.yawRate)*Math.min(1,dt*yawResponse);
    // A transverse spring affects its entire axle. A bent individual link
    // hurts the most when loaded on the outside of a turn.
    const outside=Math.max(0,c.steer*(links[0]+links[2]-links[1]-links[3]));
    const adhesion=Math.max(.30,1-.10*(frontLinks+rearLinks)-.16*outside
      -.23*(w.springs[0]+w.springs[1])-.13*frameSet-.3*lockFront-.33*lockRear);
    const grip=banking*(assist?19.8:18.7)*(1-c.drift*.68)*(1-dirt*.61)
      *(1-brake*.235)*Math.max(.28,1-.29*front-.26*rear)*adhesion;
    const slide=crab-1.08*c.yawRate*Math.min(1,v*.21);
    const cornering = clamp(fwd * c.yawRate + (slide - lateral) * (assist ? 9.5 : 7.2), -grip, grip);
    lateral+=acrossGravity*dt;
    const energy = Math.hypot(fwd, lateral);
    lateral += cornering * dt;
    const norm = Math.min(1, energy / Math.max(.00001, Math.hypot(fwd, lateral)));
    const dyaw = c.yawRate * dt, cs = Math.cos(dyaw), sn = Math.sin(dyaw);
    c.speed = (fwd * cs + lateral * sn) * norm;
    c.sideSpeed = (lateral * cs - fwd * sn) * norm;
    if (Math.abs(c.speed) < .01 && Math.abs(c.sideSpeed) < .015) c.speed = c.sideSpeed = 0;
    const scrub = clamp((Math.abs(c.sideSpeed) - .45) * .23 + Math.max(0, Math.abs(cornering) - 14) * .093
      + c.drift * .75 + dirt * .38 + (front+rear)*.19 + .11*(frontLinks+rearLinks) + lockFront + lockRear, 0, 1) * Math.min(1, energy / 7);
    c.slip += (scrub - c.slip) * Math.min(1, dt * 11);

    c.angle=wrap(c.angle+dyaw);
    moveCar(this.track,c,from,dt);
    const co=Math.cos(c.angle),si=Math.sin(c.angle);
    this.barrier(c,co*c.speed-si*c.sideSpeed,si*c.speed+co*c.sideSpeed,dt);
  }

  // Only the approach is staged. It uses the same wall, energy transfer,
  // damage, run-out and rollover code as ordinary racing and the server.
  stageWall(mph,mode='nose'){
    const c=this.cars[0];
    const angle=({nose:90,corner:45,trip:20,side:0,rear:-90,brush:3})[mode]*PI/180;
    const speed=clamp(mph,5,200)/2.23694;
    const along=mode==='side'?0:Math.cos(angle)*speed;
    const across=mode==='side'?speed:Math.abs(Math.sin(angle)*speed);
    const edge=this.wall-Math.abs(Math.cos(angle))*HALF_W-Math.abs(Math.sin(angle))*HALF_L;
    let s=85,best=Infinity;
    for(let i=40;i<Math.min(200,this.track.length-25);i+=8){
      const k=Math.abs(this.track.at(i).curve)+Math.abs(this.track.at(i-16).curve)+Math.abs(this.track.at(i+16).curve);
      if(k<best){s=i;best=k}
      if(best<1e-7)break
    }
    const distance=Math.min(edge*1.8,across*.62);
    Object.assign(c,{s:s-distance*along/across,d:edge-distance,angle,wallRun:true,
      runAlong:along,runAcross:across,gear:mode==='rear'?-1:Math.min(6,1+gears.slice(1).filter(x=>speed>x).length),
      rpm:Math.min(6430,1400+speed*70)});
    setVelocity(c,along,across);
  }

  runToWall(c,dt){
    if(this.time<.5)return;
    c.s+=dt*c.runAlong;
    c.d+=dt*c.runAcross;
    this.barrier(c,c.runAlong,c.runAcross,dt);
  }

  barrier(c,along,across,dt){
    const edge=wallDistance(this.track,c.s,c.d)-Math.abs(Math.cos(c.angle))*HALF_W-Math.abs(Math.sin(c.angle))*HALF_L;
    if(Math.abs(c.d)<=edge)return;
    const side=stepSign(c.d),theta=wallAngle(this.track,c.s,side,edge);
    const co=Math.cos(theta),si=Math.sin(theta);
    [along,across]=[co*along+si*across,co*across-si*along];
    const normal=across*side;
    c.d=side*edge;
    if(normal<=0)return;
    c.wallRun=false;
    const fore=side*Math.sin(c.angle-theta), face=side*Math.cos(c.angle-theta);
    const longitudinal=clamp(fore*2.2,-1,1), transverse=clamp(face*3,-1,1);
    const arm=HALF_W*transverse*fore-HALF_L*longitudinal*face;
    const entry=Math.hypot(along,across),tangent=along;
    const force=this.damage?wallLoad(normal,tangent):normal;
    // Subtract the shear energy spent ripping a corner away before
    // reflecting the remaining velocity back into the circuit.
    along=Math.sign(tangent)*Math.sqrt(Math.max(0,entry*entry-force*force));
    along=approach(along,0,normal*.31+dt*2*Math.min(1,entry/17));
    across*=-.22;
    setVelocity(c,co*along-si*across,si*along+co*across);
    c.yawRate+=clamp(arm*force*.064,-1.9,1.9);
    this.hit(c,force,fore,face,longitudinal,transverse,{wall:true,normal,tangent,entry});
  }

  hit(c, strength, fore=1, side=0, longOffset=0, latOffset=0, source=null) {
    if (c.dnf || c.finishTime || c.serviceTime>0 || strength < 1.2) return;
    // Debounce a scrape on the same face. A sandwich in the pack can
    // damage both bumpers in one step, even when the second hit is weaker.
    const len=Math.hypot(fore,side)||1;
    const sameFace=c.hitTimer>0 && fore*c.hitFore+side*c.hitSide>.78*len;
    if (sameFace && strength<=c.lastHit*1.35) return;
    c.hitTimer = .17;
    c.hitFore=fore/len;
    c.hitSide=side/len;
    c.lastHit = strength;
    c.impact = Math.max(c.impact,clamp(strength / 20, .08, 1));
    if (strength > 4) c.clean = false;
    if (this.damage) {
      strike(c,strength,fore,side,longOffset,latOffset,source);
      if(c.dnf)launch(c,strength,c.hitFore,c.hitSide,source);
    }
    if (c.id === 0 && this.onImpact) this.onImpact(c.impact);
  }

  contact(a, b, ds) {
    const curve = this.track.at(a.s).curve;
    const scale = Math.max(.42, 1 - .5 * (a.d + b.d) * curve);
    const dx = ds * scale, dy = b.d - a.d;
    if (dx * dx + dy * dy > 24) return;
    // Four separating axes, oriented in the road frame at the midpoint.
    const ca = Math.cos(a.angle - ds * curve * .5), sa = Math.sin(a.angle - ds * curve * .5);
    const cb = Math.cos(b.angle + ds * curve * .5), sb = Math.sin(b.angle + ds * curve * .5);
    let least = Infinity, nx = 0, ny = 0;
    for (let i = 0; i < 4; ++i) {
      const x = i === 0 ? ca : i === 1 ? -sa : i === 2 ? cb : -sb;
      const y = i === 0 ? sa : i === 1 ? ca : i === 2 ? sb : cb;
      const extent = HALF_L * (Math.abs(x * ca + y * sa) + Math.abs(x * cb + y * sb)) +
        HALF_W * (Math.abs(y * ca - x * sa) + Math.abs(y * cb - x * sb));
      const sep = dx * x + dy * y;
      const overlap = extent - Math.abs(sep);
      if (overlap <= 0) return;
      if (overlap < least) { least = overlap; nx = x * stepSign(sep); ny = y * stepSign(sep); }
    }
    const push = .501 * least;
    // Separating overlapping bodies must not add yaw from the road.
    const headA=this.track.at(a.s).heading,headB=this.track.at(b.s).heading;
    a.s -= nx * push / scale; b.s += nx * push / scale;
    a.d -= ny * push; b.d += ny * push;
    a.angle=wrap(a.angle+wrap(headA-this.track.at(a.s).heading));
    b.angle=wrap(b.angle+wrap(headB-this.track.at(b.s).heading));
    const va = a.speed * ca - a.sideSpeed * sa, ua = a.speed * sa + a.sideSpeed * ca;
    const vb = b.speed * cb - b.sideSpeed * sb, ub = b.speed * sb + b.sideSpeed * cb;
    // Locate the common contact patch on the collision tangent. Parallel
    // faces share their overlap. A turned car can put just one corner into
    // another car's flank, even when the two centers are directly abeam.
    const fa=ca*nx+sa*ny, ra=ca*ny-sa*nx;
    const fb=-cb*nx-sb*ny, rb=sb*nx-cb*ny;
    const shift=dy*nx-dx*ny;
    const support=(f,r)=>{
      if (Math.abs(r)<1e-5) return [-HALF_W,HALF_W];
      if (Math.abs(f)<1e-5) return [-HALF_L,HALF_L];
      const corner=HALF_W*f*stepSign(r)-HALF_L*r*stepSign(f);
      return [corner,corner];
    };
    const [minA,maxA]=support(fa,ra), [minB,maxB]=support(fb,rb);
    const point=.5*(Math.max(minA,shift-maxB)+Math.min(maxA,shift-minB));
    const armA=clamp(point,minA,maxA), armB=-clamp(shift-point,minB,maxB);
    const force=(va-vb)*nx+(ua-ub)*ny-a.yawRate*armA+b.yawRate*armB;
    if (force<=0) return;

    // Part of the impulse goes into rotation for an off-center hit. Use the
    // same moment arms for the normal velocity, inertia and yaw response.
    const inverseInertia=.15;
    const impulse=1.22*force/(2+inverseInertia*(armA*armA+armB*armB));
    a.speed-=impulse*fa; a.sideSpeed-=impulse*ra;
    b.speed-=impulse*fb; b.sideSpeed-=impulse*rb;
    a.yawRate+=clamp(armA*impulse*inverseInertia,-2.3,2.3);
    b.yawRate-=clamp(armB*impulse*inverseInertia,-2.3,2.3);
    const strikeFace=(car,f,r,arm,entry)=>{
      const reach=HALF_L*Math.abs(f)+HALF_W*Math.abs(r);
      const longOffset=clamp((reach*f-arm*r)/HALF_L,-1,1);
      const latOffset=clamp((reach*r+arm*f)/HALF_W,-1,1);
      this.hit(car,impulse,f,r,longOffset,latOffset,{entry});
    };
    strikeFace(a,fa,ra,armA,Math.hypot(va,ua));
    strikeFace(b,fb,rb,-armB,Math.hypot(vb,ub));
  }
}
