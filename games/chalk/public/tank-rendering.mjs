// Tank presentation consumes authoritative damage only. It never changes hull
// geometry, ammunition, visibility, damage, or the simulation random stream.
import { getVehicleProfile } from './vehicle-profiles.mjs';
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const hash = n => { let x = (finite(n) | 0) ^ 0x45d9f3b; x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const component = (v, key) => clamp(finite(v.tankDamage?.components?.[key], 100), 0, 100);
const ellipse = (ctx, x, y, rx, ry, fill, stroke, width = 1) => {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), 0, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
};
const line = (ctx, x1, y1, x2, y2, color, width = 1) => {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
};
const polygon = (ctx, points, fill, stroke, width = 1) => {
  ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
};
const round = (ctx, x, y, w, h, r, fill, stroke, width = 1) => {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
};

export const TANK_VISUAL_LIMITS = Object.freeze({ active: 18, performanceActive: 10,
  vehicles: 6, performanceVehicles: 4, smoke: 8, performanceSmoke: 4,
  fragments: 14, performanceFragments: 6, terminalSeconds: 8 });

/** Fictional visual identities share the same real collision footprint. */
export function tankModelProfile(vehicle) {
  const chassis = getVehicleProfile(vehicle), hostile = chassis ? chassis.faction === 'red' : vehicle.team === 'enemy', wreck = !!vehicle.wreck || !!vehicle.destroyed || vehicle.hp === 0;
  return { hostile, wreck, length: finite(vehicle.hullLength, 94), width: finite(vehicle.hullWidth, 56),
    class: chassis?.class || 'medium', caliber: chassis?.caliber || 100,
    turretScale: ({ recon: .66, light: .82, medium: 1, heavy: 1.13, apc: .56 })[chassis?.class] || 1,
    silhouette: chassis ? `${chassis.class}-${hostile ? 'rounded' : 'angular'}` : hostile ? 'low-rounded-turret' : 'angular-bustle-turret',
    paint: wreck ? '#42473c' : hostile ? '#8c7458' : '#687854',
    light: wreck ? '#6a6b58' : hostile ? '#b29a73' : '#99a47b',
    shade: wreck ? '#252c25' : hostile ? '#594d3b' : '#3f503b',
    turret: wreck ? '#4c4b3b' : hostile ? '#9b8060' : '#768361',
    trim: hostile ? '#b5a184' : '#c8cbb0', glass: component(vehicle, 'optics') > 0 && !wreck ? '#a2c4b6' : '#1c2724' };
}

function localToWorld(vehicle, x, y) {
  const angle = finite(vehicle.angle), c = Math.cos(angle), s = Math.sin(angle);
  return { x: vehicle.x + x * c - y * s, y: vehicle.y + x * s + y * c };
}

export function tankTurretPose(vehicle, clock, reducedMotion = false) {
  const damage = vehicle.tankDamage, angle = finite(vehicle.turretAngle, finite(vehicle.angle));
  if (damage?.destruction !== 'ammo-detonation' || !Number.isFinite(damage.destroyedAt)) return { x: vehicle.x, y: vehicle.y, groundY: vehicle.y, angle, detached: false, lift: 0 };
  const age = Math.max(0, clock - damage.destroyedAt), t = reducedMotion ? 1 : clamp(age / 1.25, 0, 1);
  const heading = finite(vehicle.angle) + (hash(vehicle.id * 37) > .5 ? 1 : -1) * 1.9;
  const travel = 42 * (1 - (1 - t) ** 2), groundY = vehicle.y + Math.sin(heading) * travel;
  const lift = reducedMotion || t >= 1 ? 0 : Math.sin(t * Math.PI) * 38;
  return { x: vehicle.x + Math.cos(heading) * travel, y: groundY - lift, groundY,
    angle: angle + t * (hash(vehicle.id * 19) > .5 ? 2.15 : -1.65), detached: true, lift };
}

function drawRunningGear(ctx, vehicle, profile, simulationTime, reducedMotion) {
  const l = profile.length, w = profile.width, moving = vehicle.moving && !profile.wreck && !vehicle.disabled && !reducedMotion;
  const wheels = ({ recon: 4, light: 5, medium: 7, heavy: 8 })[profile.class] || 7;
  const phase = moving ? (simulationTime * Math.max(12, Math.abs(finite(vehicle.speed, 43))) * .12) % 7 : hash(vehicle.id) * 7;
  for (const side of [-1, 1]) {
    const failed = component(vehicle, side < 0 ? 'leftTrack' : 'rightTrack') <= 0;
    const y = side * (w * .5 - 6), motion = failed ? 0 : phase;
    round(ctx, -l * .48, y - 5.6, l * .96, 11.2, 5, '#222a25', '#151d19', 1.2);
    for (let i = 0; i < wheels; i++) {
      const x = -l * .37 + i * l * .74 / (wheels - 1);
      ellipse(ctx, x, y, 5.4, 4, '#535c49', '#17211d', 1);
      ellipse(ctx, x, y, 1.7, 1.4, profile.light, '#2e382d', .7);
      if (moving && !failed) line(ctx, x - Math.cos(motion) * 3, y - Math.sin(motion) * 2, x + Math.cos(motion) * 3, y + Math.sin(motion) * 2, '#828871', .7);
    }
    // The tread rhythm follows actual movement; a broken side remains still.
    for (let x = -l * .46 + motion; x < l * .47; x += 7) {
      if (failed && x > l * .05 && x < l * .3) continue;
      line(ctx, x, y - 5.5, x + 1, y - 3.5, '#9a9a80', 1.2);
      line(ctx, x, y + 3.5, x + 1, y + 5.5, '#787e69', 1.3);
    }
    if (failed) {
      const outer = side * 8;
      for (let i = 0; i < 6; i++) {
        const x = l * .07 + i * 5, drop = outer + side * Math.sin(i * .62) * 5;
        ctx.save(); ctx.translate(x, y + drop); ctx.rotate(side * (.2 + i * .11));
        round(ctx, -3, -2.6, 5.8, 5.2, .7, '#3a4036', '#a0997c', .65); ctx.restore();
      }
      line(ctx, l * .02, y, l * .1, y + outer, '#b2a58a', 2);
      ellipse(ctx, l * .28, y, 4, 3.5, '#282e26', '#b3a185', 1.3);
    }
  }
}

function drawTurret(ctx, vehicle, profile, simulationTime, reducedMotion, crewSeat, zoom) {
  const wreck = profile.wreck, l = profile.length, shotAge = simulationTime - finite(vehicle.shotAt, -100);
  const firing = !wreck && shotAge >= 0 && shotAge < .45 && vehicle.lastWeapon === 'tank-cannon';
  const kick = firing && !reducedMotion ? Math.sin(Math.min(1, shotAge / .38) * Math.PI) * 5.8 : 0;
  const gunFailed = component(vehicle, 'gun') <= 0, opticsFailed = component(vehicle, 'optics') <= 0;
  ellipse(ctx, 3, 4, 25, 20, 'rgba(13,21,17,.5)');
  if (profile.hostile) {
    ellipse(ctx, -1, 0, 24, 19, profile.shade, '#202b22', 1.3);
    ellipse(ctx, 1, -2, 22, 16.2, profile.turret, profile.light, .8);
    for (let i = -2; i <= 2; i++) {
      const a = i * .34, x = 19 * Math.cos(a), y = 17 * Math.sin(a);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); round(ctx, -4, -3, 7, 6, 1, profile.paint, profile.light, .65); ctx.restore();
    }
    round(ctx, -23, -11, 7, 22, 2, profile.shade, '#b1a080', .6);
  } else {
    polygon(ctx, [[-25,-12],[-16,-18],[9,-17],[25,-10],[27,8],[10,17],[-18,16],[-25,10]], profile.shade, '#243226', 1.4);
    polygon(ctx, [[-24,-13],[-15,-17],[10,-16],[25,-9],[24,7],[10,14],[-18,13],[-24,9]], profile.turret, profile.light, .75);
    polygon(ctx, [[9,-16],[25,-9],[24,-3],[10,-9]], profile.light);
    polygon(ctx, [[11,8],[24,3],[24,7],[10,14]], profile.paint);
    round(ctx, -31, -12, 9, 24, 1.5, profile.paint, '#a0a68a', .7);
    for (let i = 0; i < 3; i++) line(ctx, -29, -9 + i * 8, -24, -9 + i * 8, profile.shade, 1.1);
  }
  // Mantlet and recoil sleeve are separate from the barrel itself.
  round(ctx, 12 - kick, -7, 16, 14, 3, profile.shade, profile.light, .8);
  const barrel = l / 2 + 15, end = gunFailed ? 39 : barrel - kick;
  line(ctx, 21 - kick, 1.2, end, 1.2, '#17231d', 7);
  line(ctx, 21 - kick, -1.2, end - 1, -1.2, wreck ? '#646652' : '#a1aa89', 3.5);
  if (gunFailed) {
    polygon(ctx, [[33,-3],[40,-5],[38,-1],[43,1],[36,4],[32,3]], '#78715c', '#1b251e', 1);
    ctx.save(); ctx.translate(41, 5); ctx.rotate(.68); line(ctx, 0, 0, 17, 0, '#343d30', 5); line(ctx, 1, -1, 16, -1, '#8d8c70', 1); ctx.restore();
    line(ctx, 24, -4, 31, -1, '#1d2721', 1.6);
  } else {
    line(ctx, barrel - 10 - kick, -3.1, barrel - 10 - kick, 3.4, profile.shade, 2);
    round(ctx, barrel - 5 - kick, -4.2, 6, 8.4, 1, '#303d30', profile.light, .7);
    line(ctx, barrel + .7 - kick, -2.4, barrel + .7 - kick, 2.4, '#101a15', 2);
  }
  // Hatches, loader's grip, sight head, coax housing and aerial.
  ellipse(ctx, -7, -7, 6.7, 5.5, profile.shade, profile.light, .9);
  ellipse(ctx, -8, -8, 4.8, 3.7, profile.paint, '#3e4a36', .6);
  line(ctx, -10, -8, -6, -8, '#b5b99c', 1.3);
  ellipse(ctx, -9, 8, 5.2, 4.3, profile.paint, profile.light, .8);
  round(ctx, 3, -12, 9, 5.6, 1, '#26392e', profile.light, .65);
  round(ctx, 4, -12.8, 6.4, 2.2, .5, profile.glass);
  line(ctx, 10, 8, 25, 8, '#2b382c', 3);
  line(ctx, -19, 9, -25, 28, '#25372b', 1);
  ellipse(ctx, -19, 9, 1.8, 1.8, '#b3b696');
  if (opticsFailed) {
    line(ctx, 3, -14, 11, -9, '#eee2b4', .8); line(ctx, 5, -9, 9, -14, '#242d24', 1.2);
    for (let i = 0; i < 4; i++) polygon(ctx, [[3+i*3,-17-i%2],[5+i*3,-15],[2+i*3,-14]], i%2 ? '#b9d0bd' : '#667d6d');
  }
  if (component(vehicle, 'turret') <= 0) {
    line(ctx, -21, 14, -10, 19, '#b19e7e', 2); line(ctx, -20, 12, -12, 16, '#1f2921', 2.4);
    polygon(ctx, [[-17,13],[-12,10],[-10,16]], '#a79879');
  }
  if (wreck) {
    ellipse(ctx, -4, 1, 13, 10, 'rgba(19,26,20,.54)');
    line(ctx, -15, -10, -5, -2, '#8e8469', 1.1);
    if (vehicle.tankDamage?.destruction === 'cookoff') {
      ellipse(ctx, -7, -7, 4.5, 4, '#0e1712');
      polygon(ctx, [[-14,-10],[-18,-16],[-9,-18],[-4,-12]], '#434a38', '#8d8768', .8);
    }
  }
  if (crewSeat === 'gunner' && !wreck && !gunFailed) line(ctx, barrel + 8, 0, barrel + 39, 0, '#cae1bc88', 1.3 / zoom);
  if (firing && shotAge < .15 && !reducedMotion) {
    polygon(ctx, [[barrel-2,-4],[barrel+14,-8],[barrel+8,-2],[barrel+26,1],[barrel+9,4],[barrel+14,8],[barrel-2,4]], '#d99748');
    ellipse(ctx, barrel + 4, 0, 9, 4, '#fff0bd');
  }
  if (!wreck && vehicle.lastWeapon === 'vehicle-mg' && shotAge >= 0 && shotAge < .08 && !reducedMotion) {
    polygon(ctx, [[25,6],[34,4],[31,8],[37,10],[25,10]], '#f2ce83');
    ellipse(ctx, 28, 8, 3.5, 1.6, '#ffebba');
  }
}

/** The hull and turret use actual orientation. Failed traverse is never
 * animated locally; a detached turret is the only cosmetic displacement. */
export function drawTankModel(ctx, vehicle, options = {}) {
  const p = tankModelProfile(vehicle), l = p.length, w = p.width, zoom = Math.max(.1, finite(options.zoom, 1));
  const time = finite(options.simulationTime, finite(options.time)), reduced = !!options.reducedMotion;
  const turretPose = tankTurretPose(vehicle, finite(options.damageTime, time), reduced);
  ctx.save(); ctx.translate(vehicle.x, vehicle.y); ctx.rotate(finite(vehicle.angle));
  ellipse(ctx, 5, 7, l * .56, w * .55, 'rgba(11,20,15,.38)');
  if (options.crewSeat && !p.wreck) {
    round(ctx, -l/2-7, -w/2-8, l+14, w+16, 9, null, '#c4efda', 1.7/zoom);
    polygon(ctx, [[l/2+16,0],[l/2+9,-5],[l/2+9,5]], '#c4efda');
  }
  drawRunningGear(ctx, vehicle, p, time, reduced);
  polygon(ctx, [[-l*.48,-w*.34],[-l*.4,-w*.42],[l*.32,-w*.42],[l*.49,-w*.27],[l*.49,w*.27],[l*.32,w*.42],[-l*.43,w*.42],[-l*.48,w*.3]], p.shade, '#1d2b21', 1.5);
  polygon(ctx, [[-l*.47,-w*.33],[-l*.39,-w*.39],[l*.32,-w*.39],[l*.47,-w*.25],[l*.47,w*.24],[l*.3,w*.34],[-l*.45,w*.34]], p.paint, p.light, .7);
  polygon(ctx, [[l*.2,-w*.36],[l*.34,-w*.34],[l*.47,-w*.24],[l*.47,w*.22],[l*.33,w*.32],[l*.2,w*.3]], p.light);
  line(ctx, l*.31, -w*.31, l*.31, w*.28, p.shade, 1.1);
  // Rear engine grilles and access panels are visible outside the turret.
  round(ctx, -l*.44, -w*.27, l*.24, w*.51, 1.2, p.shade, p.light, .65);
  for (let i = 0; i < 7; i++) line(ctx, -l*.42+i*2.6, -w*.24, -l*.42+i*2.6, w*.21, '#273b2d', 1.3);
  for (const side of [-1,1]) {
    const y = side*w*.34;
    for (let i = 0; i < 4; i++) round(ctx, -l*.3+i*16, y-2.8, 12, 5.6, 1, p.paint, p.light, .55);
    round(ctx, -l*.46, side*w*.24-3, 8, 6, 1.2, p.hostile ? '#6c6048' : '#899475', '#26362b', .7);
    ellipse(ctx, l*.43, side*w*.23, 2.2, 1.7, p.wreck ? '#3c4235' : '#d6c99b', '#35432d', .65);
  }
  if (p.class === 'heavy') {
    // Layered side skirts make the slower, wider chassis readable at game zoom.
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const x = -l * .37 + i * l * .155, y = side * w * .4;
      polygon(ctx, [[x,y-4],[x+l*.13,y-4],[x+l*.12,y+4],[x+1,y+4]], p.paint, p.light, .8);
      line(ctx, x+3, y-1, x+l*.1, y-1, p.shade, 1.5);
    }
    round(ctx, -l*.42, -w*.2, 12, w*.4, 2, p.shade, p.light, 1);
  } else if (p.class === 'recon') {
    // Flare launcher tubes and the observation mast identify the scout role.
    for (let i = 0; i < 3; i++) {
      const y = -w*.19+i*5;
      line(ctx, -l*.32, y, -l*.43, y-2, '#c3bf91', 3);
      ellipse(ctx, -l*.43, y-2, 1.4, 1.4, '#17251e');
    }
    line(ctx, -l*.12, w*.22, -l*.28, w*.65, '#aab99a', .9);
    ellipse(ctx, -l*.28, w*.65, 2.2, 2.2, '#cad6b0');
  } else if (p.class === 'light') {
    for (const side of [-1, 1]) round(ctx, -l*.35, side*w*.21-3, 15, 6, 2, p.shade, p.light, .7);
  }
  // Tow points, spare links, exhausts and faction markings survive normal use.
  for (const side of [-1,1]) { line(ctx, -l*.48, side*12, -l*.53, side*12, '#a0a184', 2.2); ellipse(ctx,-l*.53,side*12,2,1.5,null,'#737d61',1); }
  round(ctx, -l*.43, w*.27, 16, 4, 1, '#29382a', '#919a79', .7);
  for (let i=0;i<3;i++) round(ctx, l*.25+i*4, -w*.18, 3, 7, .5, '#4b5942', p.light, .55);
  if (!p.hostile) { line(ctx, l*.35, -5, l*.39, 0, '#e0ddbd', 1.9); line(ctx, l*.39,0,l*.35,5,'#e0ddbd',1.9); }
  else { line(ctx, -l*.3,-4,-l*.3,4,'#d0bd94',2); line(ctx,-l*.34,0,-l*.26,0,'#d0bd94',1.6); }
  if (component(vehicle,'engine')<=0 || p.wreck) {
    ellipse(ctx,-l*.31,0,15,11,'rgba(15,22,17,.65)');
    for(let i=0;i<4;i++) line(ctx,-l*.43+i*5,-7,-l*.35+i*5,9,'#80765c',.85);
  }
  if (turretPose.detached) {
    ellipse(ctx,0,0,21,17,'#0c1712','#818470',2); ellipse(ctx,0,0,16,12,'#171e16');
    for(let i=0;i<6;i++) {const a=i*TAU/6;line(ctx,Math.cos(a)*13,Math.sin(a)*10,Math.cos(a)*20,Math.sin(a)*16,'#6d7560',1.5);}
  }
  if(p.wreck) {
    for(let i=0;i<9;i++){const x=(hash(vehicle.id*11+i*19)-.5)*l*.8,y=(hash(vehicle.id*13+i*23)-.5)*w*.7;line(ctx,x,y,x+6,y+3,'#202a21',1.8);}
  }
  ctx.restore();
  const turretVisible = !turretPose.detached || !options.visible || options.visible({x:turretPose.x,y:turretPose.groundY});
  if(turretVisible){
    ctx.save(); ctx.translate(turretPose.x,turretPose.y); ctx.rotate(turretPose.angle);
    const scale = p.turretScale;
    ctx.scale(scale, scale);
    // Compensate the barrel length so its muzzle remains at the physical reach.
    drawTurret(ctx,vehicle,{...p,length:(p.length+30)/scale-30},time,reduced,options.crewSeat,zoom*scale);ctx.restore();
  }
  return { profile:p,turret:turretPose };
}

export function drawAPCModel(ctx, vehicle, options = {}) {
  const p = tankModelProfile(vehicle), l = p.length, w = p.width;
  const time = finite(options.simulationTime, finite(options.time)), zoom = Math.max(.1, finite(options.zoom, 1));
  ctx.save(); ctx.translate(vehicle.x, vehicle.y); ctx.rotate(finite(vehicle.angle));
  ellipse(ctx, 5, 6, l*.55, w*.56, '#111b1480');
  if (options.crewSeat && !p.wreck) {
    round(ctx,-l/2-7,-w/2-7,l+14,w+14,7,null,'#c4efda',1.7/zoom);
    polygon(ctx,[[l/2+15,0],[l/2+8,-4],[l/2+8,4]],'#c4efda');
  }
  if (p.hostile) drawRunningGear(ctx, vehicle, p, time, !!options.reducedMotion);
  else for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = -l*.32+i*l*.32, y = side*w*.44;
    round(ctx,x-9,y-5,18,10,3,'#1d2820','#73816a',.8);
    line(ctx,x-5,y,x+5,y,'#929a7c',1.2);
  }
  polygon(ctx,[[-l*.49,-w*.34],[l*.29,-w*.42],[l*.49,-w*.25],[l*.49,w*.25],[l*.29,w*.42],[-l*.49,w*.34]],p.paint,p.light,.9);
  round(ctx,-l*.43,-w*.28,l*.45,w*.56,2,p.shade,p.light,.7);
  const passengers = getVehicleProfile(vehicle)?.passengerCount || 6;
  for (let i = 0; i < Math.min(4, Math.ceil(passengers/2)); i++) for (const side of [-1,1]) {
    round(ctx,-l*.39+i*9,side*w*.18-3,7,6,1,p.paint,p.light,.6);
  }
  // Rear troop doors, narrow driving ports and forward engine louvers.
  line(ctx,-l*.46,-w*.28,-l*.46,w*.28,p.light,1.8);
  line(ctx,-l*.49,0,-l*.4,0,p.light,1.2);
  for (const side of [-1,1]) {
    line(ctx,l*.36,side*w*.18,l*.25,side*w*.29,p.glass,2.5);
    ellipse(ctx,l*.45,side*w*.22,2,1.5,p.wreck?p.shade:'#ded7a6');
  }
  for(let i=0;i<4;i++)line(ctx,l*.22+i*3,-w*.15,l*.22+i*3,w*.15,p.shade,1.3);
  if (p.wreck || component(vehicle,'engine')<=0) ellipse(ctx,l*.28,0,14,10,'#172016bf');
  if (p.wreck) { ellipse(ctx,-l*.21,0,l*.2,w*.21,'#172016a0'); }
  ctx.restore();
  const pose = tankTurretPose(vehicle,finite(options.damageTime,time),!!options.reducedMotion);
  if (!pose.detached || !options.visible || options.visible({x:pose.x,y:pose.groundY})) {
    ctx.save();ctx.translate(pose.x,pose.y);ctx.rotate(pose.angle);ctx.scale(p.turretScale,p.turretScale);
    drawTurret(ctx,vehicle,{...p,length:(l+30)/p.turretScale-30},time,!!options.reducedMotion,options.crewSeat,zoom*p.turretScale);ctx.restore();
  }
  return {profile:p,turret:pose};
}

const eventDuration = type => type === 'ammo-detonation' ? 4.4 : type === 'hull-destroyed' ? 2.4 : type === 'cookoff-burst' ? 1.35 : type === 'cookoff-started' ? 1.8 : type === 'impact' ? .65 : 1.05;

/** Event cursors prevent repeated network snapshots replaying a hit. A short
 * terminal clock lets an already-seen loss finish without running gameplay. */
export class TankPresentation {
  constructor(){this.active=[];this.eventIds=new Map();this.ends=new Map();this.scene=null;this.baseScene=null;this.gameTime=null;this.wallTime=null;this.clock=0;this.finishTime=null;this.seen=new Set();this.finishSeen=new Set();}
  update(state,view={},canSee=()=>false){
    const game=finite(state.time),now=finite(view.time,game),base=`${state.seed}:${state.missionIndex}`,scene=`${base}:${view.effectEpoch??''}`;
    const rewind=this.gameTime!==null&&game<this.gameTime-.001;
    if(scene!==this.scene||rewind){
      this.active=[];this.clock=game;this.finishTime=null;this.finishSeen.clear();
      if(base!==this.baseScene||rewind){this.eventIds.clear();this.ends.clear();this.seen.clear();}
      this.scene=scene;this.baseScene=base;this.wallTime=now;
    }
    const dt=clamp(now-finite(this.wallTime,now),0,.25),terminal=!!state.status&&state.status!=='playing'&&!view.menu;
    const blocked=!!(view.menu||view.showMap||view.paused),effectsHidden=finite(view.blastEffects,1)<=0;
    if(terminal&&this.finishTime===null){this.finishTime=game;this.finishSeen=new Set(this.seen);}
    if(!terminal){this.finishTime=null;this.finishSeen.clear();}
    if(!blocked)this.clock=terminal?Math.min(game+TANK_VISUAL_LIMITS.terminalSeconds,Math.max(game,this.clock)+dt):Math.min(game+.15,Math.max(game,this.clock)+dt);
    this.wallTime=now;this.gameTime=game;this.seen=new Set();
    const vehicles=(state.vehicles||[]).filter(v=>v.kind==='tank'||v.kind==='apc'&&v.operation),byId=new Map(vehicles.map(v=>[v.id,v]));
    for(const v of vehicles)if(canSee(v)){this.seen.add(v.id);if(terminal)this.finishSeen.add(v.id);}
    const add=(v,event,key)=>{
      if(this.eventIds.has(key))return;
      this.eventIds.set(key,game);
      if(['ammo-detonation','hull-destroyed'].includes(event.type)&&Number.isFinite(v.tankDamage?.destroyedAt))this.ends.set(v.id,`${v.tankDamage.destroyedAt}:${v.tankDamage.destruction}`);
      const at=finite(event.at,game),age=game-at,known=this.seen.has(v.id)||terminal&&this.finishSeen.has(v.id);
      if(blocked||effectsHidden||!known||age<-.05||age>.6)return;
      let seed=v.id*127;for(const letter of key)seed=Math.imul(seed^letter.charCodeAt(0),16777619);
      this.active.push({...event,key,vehicleId:v.id,vehicleAngle:finite(v.angle),angle:finite(event.angle,finite(v.tankDamage?.lastImpact?.angle,finite(v.angle))),born:this.clock-Math.min(Math.max(0,age),.045),duration:eventDuration(event.type),seed,x:finite(event.x,v.x),y:finite(event.y,v.y)});
    };
    // The bounded authority history retains simultaneous impact and failure
    // events between network snapshots. Public last-event fields are a fallback.
    for(const effect of state.effects||[]){
      if(effect.type!=='tank-damage'||effect.eventId==null)continue;
      const v=byId.get(effect.vehicleId);if(!v)continue;
      add(v,{...effect,type:effect.tankEventType,id:effect.eventId},`${v.id}:${effect.eventId}`);
    }
    for(const v of vehicles){
      const damage=v.tankDamage;if(!damage)continue;
      if(damage.lastImpact?.id!=null)add(v,{...damage.lastImpact,type:'impact'},`${v.id}:${damage.lastImpact.id}`);
      if(damage.lastEvent?.id!=null)add(v,damage.lastEvent,`${v.id}:${damage.lastEvent.id}`);
      const end=Number.isFinite(damage.destroyedAt)?`${damage.destroyedAt}:${damage.destruction}`:null;
      if(end&&this.ends.get(v.id)!==end){
        this.ends.set(v.id,end);
        if(damage.destruction==='ammo-detonation'||damage.destruction==='hull')add(v,{type:damage.destruction==='ammo-detonation'?'ammo-detonation':'hull-destroyed',at:damage.destroyedAt,x:v.x,y:v.y},`${v.id}:end:${end}`);
      }
    }
    if(blocked||effectsHidden)this.active=[];
    else this.active=this.active.filter(e=>this.clock>=e.born&&this.clock-e.born<e.duration&&(this.seen.has(e.vehicleId)||terminal&&this.finishSeen.has(e.vehicleId)));
    const limit=view.quality==='performance'?TANK_VISUAL_LIMITS.performanceActive:TANK_VISUAL_LIMITS.active;
    if(this.active.length>limit)this.active.splice(0,this.active.length-limit);
    while(this.eventIds.size>128)this.eventIds.delete(this.eventIds.keys().next().value);
    for(const id of this.ends.keys())if(!byId.has(id))this.ends.delete(id);
    return this.clock;
  }
  terminalWitness(id){return this.finishTime!==null&&this.finishSeen.has(id);}
}

function smokePuffs(vehicle,clock,count,intensity,origin,{reducedMotion=false,engineOnly=false,fade=1}={}){
  const puffs=[],seed=vehicle.id*31,period=engineOnly?3.7:4.5;
  for(let i=0;i<count;i++){
    const phase=hash(seed+i*13)*period,t=reducedMotion?phase*.45:((clock-finite(vehicle.tankDamage?.fireAt,0)+phase)%period+period)%period;
    const progress=t/period,drift=engineOnly?7:15,radius=(engineOnly?5:9)+progress*(engineOnly?12:25);
    puffs.push({x:origin.x+progress*drift+Math.sin(seed+i)*progress*8,y:origin.y-progress*(engineOnly?30:62),radius,
      alpha:clamp((.28+intensity*.16)*(1-progress)*Math.min(1,progress*7+.22)*fade,0,.62),kind:engineOnly?'steam':'smoke'});
  }
  return puffs;
}

/** Persistent failure cues can be reconstructed by a late co-op join. */
export function sampleTankDamage(vehicle,clock,view={}){
  const d=vehicle.tankDamage,p=tankModelProfile(vehicle),strength=clamp(finite(view.blastEffects,1),0,1.5);
  const result={smoke:[],flames:[],sparks:[],dust:[],heat:[],pressure:[],fragments:[]};
  if(!d||!strength||view.menu||view.showMap)return result;
  const count=view.quality==='performance'?TANK_VISUAL_LIMITS.performanceSmoke:TANK_VISUAL_LIMITS.smoke;
  const engine=localToWorld(vehicle,-p.length*.35,0),hatch=localToWorld(vehicle,-p.length*.065,p.width*.24);
  const burning=d.fire==='burning',cooking=d.fire==='cookoff',destroyedAge=Math.max(0,clock-finite(d.destroyedAt,clock));
  const residual=p.wreck&&['ammo-detonation','cookoff'].includes(d.destruction)&&destroyedAge<18;
  const active=burning||cooking||residual;
  if(active){
    const age=Math.max(0,clock-finite(cooking?d.cookoffAt:d.fireAt,clock)),terminal=!!view.terminal;
    const remaining=Math.min(4,Math.max(Math.max(0,finite(vehicle.ammo?.cannon)),Math.ceil(Math.max(0,finite(vehicle.ammo?.mg))/8)));
    const frozenAge=Math.max(0,finite(view.terminalAt,finite(d.cookoffAt))-finite(d.cookoffAt));
    const firstFuture=Math.max(0,Math.floor((frozenAge-.35)/1.2)+1),lastFuture=Math.min(4,firstFuture+remaining);
    const venting=cooking&&(!terminal||(remaining>0&&age<.35+(lastFuture-1)*1.2+.8));
    const dying=d.fire==='burned-out'?clamp(1-destroyedAge/18,0,1):terminal&&cooking?clamp(1-age/9,.12,1):1;
    const intensity=cooking?1.2:burning?.65:.5,origin=cooking?hatch:engine;
    result.smoke=smokePuffs(vehicle,clock,count,intensity,origin,{reducedMotion:view.reducedMotion,fade:dying});
    const flameCount=view.quality==='performance'?2:3;
    for(let i=0;i<flameCount;i++){
      const pulse=view.reducedMotion ? .72 : .76+Math.sin(clock*(9+i*2)+vehicle.id+i*4)*.16;
      const base=venting?13:burning?8:5;
      result.flames.push({x:origin.x+(i-1)*5,y:origin.y+i%2*3,size:(base+i*1.5)*pulse*dying,strength:strength*dying,jet:venting&&!view.reducedMotion});
    }
    // A terminal loss freezes authority. Spend only the remaining visual burst
    // budget from finite ammunition; never invent gameplay shells or damage.
    if(terminal&&cooking&&!view.reducedMotion)for(let i=firstFuture;i<lastFuture;i++){
      const burstAt=.35+i*1.2;
      const t=age-burstAt;if(t<0||t>.22)continue;
      result.heat.push({x:hatch.x,y:hatch.y,radius:9+t*80,alpha:(1-t/.22)*.8*strength});
    }
  }else if(component(vehicle,'engine')<=0&&!p.wreck){
    result.smoke=smokePuffs(vehicle,clock,Math.min(3,count),.15,engine,{reducedMotion:view.reducedMotion,engineOnly:true});
  }
  if(vehicle.moving&&!vehicle.disabled&&!p.wreck&&!view.reducedMotion){
    for(const side of [-1,1])if(component(vehicle,side<0?'leftTrack':'rightTrack')>0){
      const track=localToWorld(vehicle,-p.length*.45,side*p.width*.4);
      for(let i=0;i<(view.quality==='performance'?1:2);i++)result.dust.push({x:track.x-Math.cos(finite(vehicle.angle))*i*10,y:track.y-Math.sin(finite(vehicle.angle))*i*10,radius:6+i*4,alpha:.11*strength});
    }
  }
  return result;
}

export function sampleTankEvent(event,clock,view={}){
  const age=clock-event.born,strength=clamp(finite(view.blastEffects,1),0,1.5),reduced=!!view.reducedMotion;
  if(age<0||age>=event.duration||!strength)return null;
  const out={smoke:[],flames:[],sparks:[],dust:[],heat:[],pressure:[],fragments:[]};
  const major=event.type==='ammo-detonation',cook=event.type==='cookoff-burst'||event.type==='cookoff-started',hull=event.type==='hull-destroyed';
  const penetrated=event.penetrated!==false,seed=event.seed,bearing=finite(event.angle,finite(event.vehicleAngle));
  if(major||cook||hull){
    const force=major?1:cook?.38:.5,life=major?4.4:cook?1.35:2.4;
    if(!hull&&!reduced&&age<(major?.35:.16))out.heat.push({x:event.x,y:event.y,radius:(major?20:8)+Math.sqrt(age)*80*force,alpha:clamp((1-age/(major?.35:.16))*strength,0,1)});
    if(!reduced&&major&&age<.8)out.pressure.push({x:event.x,y:event.y,radius:18+Math.sqrt(age/.8)*115,alpha:.5*(1-age/.8)*strength});
    if(age<(major?1.7:.7))out.dust.push({x:event.x,y:event.y,radius:(major?28:12)+Math.min(1,reduced?.38:age)*75*force,alpha:.5*(1-age/(major?1.7:.7))*strength});
    const n=view.quality==='performance'?3:major?7:4;
    for(let i=0;i<n;i++){
      const angle=hash(seed+i*17)*TAU,t=Math.max(0,(reduced?.38:age)-i*.035),distance=t*(12+hash(seed+i*23)*19)*force;
      out.smoke.push({x:event.x+Math.cos(angle)*distance,y:event.y+Math.sin(angle)*distance-t*16,radius:9+t*12*force,alpha:clamp(.5*(1-age/life)*strength,0,.7),kind:hull?'dust':'smoke'});
    }
    if(cook&&!reduced&&age<.45)out.flames.push({x:event.x,y:event.y,size:12*(1-age/.45),strength,jet:true});
  }
  const failure=event.type==='component-failed',impact=event.type==='impact';
  const fragmentCount=reduced?0:view.quality==='performance'?TANK_VISUAL_LIMITS.performanceFragments:TANK_VISUAL_LIMITS.fragments;
  const amount=major?fragmentCount:failure?Math.min(8,fragmentCount):impact?Math.min(penetrated?9:7,fragmentCount):cook?Math.min(5,fragmentCount):hull?Math.min(8,fragmentCount):0;
  for(let i=0;i<amount;i++){
    const a=major?(i%3===0?hash(seed+i*37)*TAU:bearing+(hash(seed+i*37)-.5)*2.1):hull?hash(seed+i*37)*TAU:bearing+Math.PI+(hash(seed+i*37)-.5)*1.9;
    const speed=(major?60:impact?48:30)+hash(seed+i*43)*(major?90:40),flight=major?.8:failure?.55:.4,t=Math.min(age,flight),fraction=t/flight;
    const groundY=event.y+Math.sin(a)*speed*t,alpha=clamp((1-age/(major?2.7:impact?.55:.9))*strength,0,1)*clamp(age/.055,0,1);
    if(alpha<=0)continue;
    const piece={x:event.x+Math.cos(a)*speed*t,y:groundY-Math.sin(fraction*Math.PI)*(major?34:12),groundY,
      width:(major?4:1.5)+hash(seed+i*59)*(major?8:3),height:(major?2:1)+hash(seed+i*61)*3,angle:a+age*(hash(seed+i*67)-.5)*9,alpha,shade:i%3,glass:event.component==='optics'||event.zone==='optics'};
    if(impact&&!penetrated)out.sparks.push({...piece,x2:piece.x+Math.cos(a)*7,y2:piece.y+Math.sin(a)*7});
    else out.fragments.push(piece);
  }
  if(impact&&penetrated&&!reduced&&age<.11)out.heat.push({x:event.x,y:event.y,radius:7+age*35,alpha:(1-age/.11)*strength});
  if(failure&&event.component==='engine'&&age<.8)out.smoke.push({x:event.x,y:event.y-age*15,radius:8+age*18,alpha:.4*(1-age/.8)*strength,kind:'steam'});
  return out;
}

/** Paint sampled world-space particles under the caller's shared-sight mask. */
export function drawTankDamage(ctx,sample,{sprite,visible=()=>true}={}){
  if(!sample)return;
  const puff=(item,name,color)=>{
    if(!visible(item)||item.alpha<=0)return;
    ctx.save();ctx.globalAlpha=clamp(item.alpha,0,1);
    const image=sprite?.(name);
    if(image)ctx.drawImage(image,item.x-item.radius,item.y-item.radius,item.radius*2,item.radius*2);
    else ellipse(ctx,item.x,item.y,item.radius,item.radius*.8,color);
    ctx.restore();
  };
  for(const item of sample.dust)puff(item,'tank-ground-dust','#b2a17f');
  for(const item of sample.smoke)puff(item,item.kind==='steam'?'tank-engine-smoke':item.kind==='dust'?'tank-ground-dust':'tank-black-smoke',item.kind==='steam'?'#969d89':'#373b31');
  for(const item of sample.pressure){if(!visible(item))continue;ctx.save();ctx.globalAlpha=clamp(item.alpha,0,1);ellipse(ctx,item.x,item.y,item.radius,item.radius*.76,null,'#dfd0aa',2.6);ctx.restore();}
  for(const item of sample.heat)puff(item,'tank-internal-heat','#ffe3a0');
  for(const item of sample.flames){
    if(!visible(item)||item.size<=.1)continue;
    ctx.save();ctx.globalAlpha=clamp(item.strength,0,.95);
    const s=item.size,jet=item.jet?2.6:1.4;
    polygon(ctx,[[item.x-s*.65,item.y+s*.35],[item.x-s*.4,item.y-s*.7],[item.x-s*.2,item.y-s*jet],[item.x+s*.2,item.y-s*.8],[item.x+s*.7,item.y+s*.2]],'#b75e2c');
    polygon(ctx,[[item.x-s*.4,item.y+s*.2],[item.x-s*.1,item.y-s*jet*.8],[item.x+s*.38,item.y-s*.3],[item.x+s*.32,item.y+s*.25]],'#edb454');
    ellipse(ctx,item.x,item.y-s*.15,s*.24,s*.52,'#ffdfa0');ctx.restore();
  }
  for(const chip of sample.fragments){
    if(!visible({x:chip.x,y:chip.groundY})||chip.alpha<=0)continue;
    ctx.save();ctx.globalAlpha=clamp(chip.alpha,0,1);ellipse(ctx,chip.x+2,chip.groundY+2,chip.width*.6,chip.height*.6,'rgba(14,20,15,.45)');
    ctx.translate(chip.x,chip.y);ctx.rotate(chip.angle);
    polygon(ctx,[[-chip.width/2,-chip.height/2],[chip.width*.3,-chip.height*.65],[chip.width/2,chip.height*.35],[-chip.width*.3,chip.height/2]],chip.glass?['#a4c4b1','#d2debf','#687f70'][chip.shade]:['#8b8b70','#555e4c','#b6aa83'][chip.shade],'#273326',.6);ctx.restore();
  }
  for(const spark of sample.sparks){if(!visible(spark))continue;ctx.save();ctx.globalAlpha=spark.alpha;line(ctx,spark.x,spark.y,spark.x2,spark.y2,'#f7d493',1.5);ctx.restore();}
}
