/** Original CHALK casualty artwork. These poses describe cloth and anatomy;
 * health, missing limbs, treatment and weapons remain simulation decisions. */
import { personAppearance, personAppearanceKey } from './person-appearance.mjs';
import { drawPersonHead, drawPersonLimb, drawPersonTorso, drawPersonNightVision, drawPersonWeapon } from './human-art.mjs';
import { canUseDownedSidearm, casualtyLimbMissing } from './casualties.mjs';

const TAU = Math.PI * 2;
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const civilian = actor => actor?.team === 'civilian' || actor?.team === 'survivor';
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};

// A fall has weight at the hips and shoulders, bent joints and an uneven rest.
// All six fit the same 80 x 64 logical sprite. There is no per-frame pose roll.
const FALLS = freeze([
  {
    name: 'forward', faceDown: true, head: [11.7, -.5, -.12], torsoAngle: -.025,
    leftArm: [[3.8,-6.4],[10,-12.5],[17,-10.5]], rightArm: [[3.8,6.3],[7.5,12.5],[2.5,17]],
    leftLeg: [[-9.8,-3.5],[-19,-5],[-28,-8]], rightLeg: [[-9.8,3.5],[-18,8.8],[-27,12]],
    helmet: [18,-19,-.45], weapon: [-1,22,-.14], droppedHelmet: false,
  },
  {
    name: 'side', faceDown: false, head: [11.2,-1.2,-.3], torsoAngle: -.075,
    leftArm: [[3.8,-6.4],[7.8,-10.6],[11,-4]], rightArm: [[3.8,6.3],[-1,11],[5,4.8]],
    leftLeg: [[-9.8,-3.5],[-18,-7.8],[-22,-16]], rightLeg: [[-9.8,3.5],[-19,8],[-24,3]],
    helmet: [18,18,.7], weapon: [-4,20,.04], droppedHelmet: true,
  },
  {
    name: 'folded-knee', faceDown: true, head: [11.7,.5,.22], torsoAngle: .035,
    leftArm: [[3.8,-6.4],[-1.5,-12],[7,-15]], rightArm: [[3.8,6.3],[12,10],[18,4]],
    leftLeg: [[-9.8,-3.5],[-20,-4],[-29,-2]], rightLeg: [[-9.8,3.5],[-17,10.5],[-12,18]],
    helmet: [21,-16,.25], weapon: [-1,-24,.13], droppedHelmet: false,
  },
  {
    name: 'open', faceDown: false, head: [11.5,1.1,.3], torsoAngle: .055,
    leftArm: [[3.8,-6.4],[.5,-13.5],[-5,-17]], rightArm: [[3.8,6.3],[11.5,12.7],[18,10.5]],
    leftLeg: [[-9.8,-3.5],[-18,-8],[-26,-14]], rightLeg: [[-9.8,3.5],[-20,5],[-30,5]],
    helmet: [21,-17,-.7], weapon: [-4,21,-.08], droppedHelmet: true,
  },
  {
    name: 'shoulder', faceDown: true, head: [11.3,.8,.12], torsoAngle: .075,
    leftArm: [[3.8,-6.4],[10,-10],[5.5,-3]], rightArm: [[3.8,6.3],[.6,12],[-7,15]],
    leftLeg: [[-9.8,-3.5],[-18,-4.5],[-25,-14]], rightLeg: [[-9.8,3.5],[-17,8],[-28,11]],
    helmet: [21,18,.3], weapon: [-2,-23,-.12], droppedHelmet: false,
  },
  {
    name: 'turned', faceDown: true, head: [11.8,-.7,-.17], torsoAngle: -.05,
    leftArm: [[3.8,-6.4],[4,-13],[13,-17]], rightArm: [[3.8,6.3],[-2,10],[5,2]],
    leftLeg: [[-9.8,-3.5],[-19,-8],[-29,-4]], rightLeg: [[-9.8,3.5],[-15,11.5],[-22,19]],
    helmet: [22,14,.9], weapon: [-6,-24,.09], droppedHelmet: true,
  },
]);

// The recoverable posture folds toward the chest. A capable soldier's upper
// hand stays at the existing sidearm grip; a civilian never acquires that pose.
const DOWN = freeze({
  name: 'guarded', faceDown: false, head: [10.9,-.3,-.13], torsoAngle: -.035,
  leftArm: [[3.8,-6.4],[7.5,-9.5],[9.2,-3.5]], rightArm: [[3.8,6.3],[-.8,10.2],[4.6,3]],
  leftLeg: [[-9.8,-3.5],[-18,-6],[-22.8,-13]], rightLeg: [[-9.8,3.5],[-17,9],[-21,4.5]],
});
const DOWN_ARMED = freeze({ ...DOWN, name: 'guarded-sidearm', leftArm: [[3.8,-6.4],[7.4,-8.1],[11,-5]] });

function appearanceFor(actor, supplied) {
  return supplied || personAppearance(actor || {});
}

/** A bounded choice that stays identical after replacing a co-op snapshot. */
export function fallenPersonPose(actor = {}) {
  const source = Number.isFinite(actor.pose) ? actor.pose : appearanceFor(actor).seed;
  return FALLS[Math.abs(Math.trunc(finite(source))) % FALLS.length];
}

export function downedPersonPose(actor = {}) {
  return canUseDownedSidearm(actor) ? DOWN_ARMED : DOWN;
}

/** Bitmap identity includes material identity and physical injury, never age. */
export function fallenPersonKey(actor = {}) {
  const injury = actor.injury, appearance = appearanceFor(actor);
  const commander = actor.commander === true || actor.commander === undefined && actor.role === 'leader';
  return `${appearance.materialKey || personAppearanceKey(actor)}:${actor.team || ''}:${actor.role || ''}:${actor.kind || ''}:${+commander}:${+!!actor.nightVision}:${fallenPersonPose(actor).name}:${injury?.amputated ? injury.region : 'intact'}`;
}

function line(ctx, color, width, points) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(...points[0]);
  for (let index = 1; index < points.length; index++) ctx.lineTo(...points[index]);
  ctx.stroke();
}

function ellipse(ctx, color, x, y, rx, ry, angle = 0) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, TAU); ctx.fill();
}

function stump(points) {
  return [points[0][0] + (points[1][0] - points[0][0]) * .53, points[0][1] + (points[1][1] - points[0][1]) * .53];
}

/** Match the clothed stump rather than painting a fixed mark over empty ground. */
export function casualtyWoundAnchor(actor = {}, { body = false } = {}) {
  const pose = body ? fallenPersonPose(actor) : downedPersonPose(actor);
  const side = casualtyLimbMissing(actor, 'leftLeg') ? 'leftLeg' : casualtyLimbMissing(actor, 'rightLeg') ? 'rightLeg' : null;
  if (!side) return { x: -.5, y: 1.5, angle: -.18, width: 4.2, leg: false };
  const points = pose[side], [x, y] = stump(points);
  return { x, y, angle: Math.atan2(points[1][1] - points[0][1], points[1][0] - points[0][0]), width: 2.7, leg: true };
}

function legs(ctx, actor, appearance, pose, detail) {
  for (const name of ['leftLeg', 'rightLeg']) {
    const points = pose[name], missing = casualtyLimbMissing(actor, name);
    drawPersonLimb(ctx, appearance, {
      points: missing ? [points[0], stump(points)] : points,
      kind: 'trouser', width: 5.1 * clamp(finite(appearance.width, 1), .85, 1.18),
      boot: !missing, detail,
    });
  }
}

function arm(ctx, appearance, points, detail) {
  drawPersonLimb(ctx, appearance, {
    points, kind: 'sleeve', width: 4.1 * clamp(finite(appearance.width, 1), .85, 1.18), hand: true, detail,
  });
}

function droppedEquipment(ctx, actor, appearance, pose, profile, detail) {
  if (civilian(actor)) return;
  const [x, y, angle] = pose.weapon;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ellipse(ctx, 'rgba(15,19,18,.2)', 15, 3, 15, 2.9, 0);
  // Keep the exact physical firearm size and materials from this person's
  // living kit; being dropped must not make it larger or a different weapon.
  drawPersonWeapon(ctx, actor, { profile, appearance, detail });
  ctx.restore();

  if (appearance.headwear === 'helmet' && pose.droppedHelmet) {
    const [hx, hy, ha] = pose.helmet;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ha);
    ellipse(ctx, 'rgba(16,24,19,.26)', 1.3, 2, 6.2, 4.6, -.1);
    ellipse(ctx, appearance.gearDark || '#343e34', 0, 0, 5.7, 4.3, -.1);
    ellipse(ctx, appearance.uniform, -.5, -.55, 5.1, 3.7, -.1);
    ellipse(ctx, appearance.gearDark || '#343e34', .7, .6, 3.5, 2.2, -.1);
    line(ctx, appearance.clothLight || '#a5ac91', .8, [[-4,-1.3],[-1.8,-3.1],[1.5,-2.8]]);
    line(ctx, appearance.gearDark || '#343e34', .85, [[-3,2.4],[-.5,5.4],[3.2,2.5]]);
    ctx.restore();
  }
}

function headEquipment(ctx, actor, appearance, pose, profile, fallen, breathing = 0) {
  if (civilian(actor) || !(profile?.hasNightVision || actor.role === 'night')) return;
  const dropped = fallen && appearance.headwear === 'helmet' && pose.droppedHelmet;
  const [x, y, angle] = dropped ? pose.helmet : pose.head;
  drawPersonNightVision(ctx, appearance, { x, y: y + (dropped ? 0 : breathing), angle, raised: !actor.nightVision,
    powered: !fallen && actor.alive !== false && !!actor.nightVision });
}

function clothWear(ctx, appearance, seed = 0) {
  // A finite set of worn folds gives cloth some weight without texture noise.
  const flip = seed % 2 ? -1 : 1;
  line(ctx, 'rgba(32,35,29,.24)', .8, [[-8,flip*3],[-5,flip*3.6],[-3,flip*3.2]]);
  line(ctx, 'rgba(190,187,159,.2)', .6, [[1,flip*5],[4,flip*5.5]]);
  if (!appearance.pack) {
    ellipse(ctx, 'rgba(31,34,27,.19)', -3, -2, 1.7, .45, -.35);
    ellipse(ctx, 'rgba(31,34,27,.17)', 3, 3.8, 1.2, .4, .2);
  }
}

/** Draw a permanent body at local 0,0, facing +X. The caller owns rotation,
 * clipping, blood, fog and a bounded bitmap cache. No UI is painted here. */
export function drawFallenPerson(ctx, actor = {}, { appearance: supplied, profile, detail = true } = {}) {
  const appearance = appearanceFor(actor, supplied), pose = fallenPersonPose(actor);
  ctx.save();
  ellipse(ctx, 'rgba(13,20,17,.27)', -4, 3, 25, 10.8, .035);
  ellipse(ctx, 'rgba(12,17,15,.12)', -1, 2, 18.5, 7.5, -.05);
  droppedEquipment(ctx, actor, appearance, pose, profile, detail);
  legs(ctx, actor, appearance, pose, detail);
  arm(ctx, appearance, pose.leftArm, detail);
  arm(ctx, appearance, pose.rightArm, detail);
  drawPersonTorso(ctx, actor, appearance, { angle: pose.torsoAngle, fallen: true, profile, detail });
  if (detail) clothWear(ctx, appearance, finite(appearance.seed));
  // Hands crossing the chest sit over the plate carrier instead of vanishing.
  for (const points of [pose.leftArm, pose.rightArm]) {
    if (Math.abs(points[2][1]) < 5.5 && points[2][0] < 11.5) {
      drawPersonLimb(ctx, appearance, { points: [points[1],points[2]], kind: 'sleeve', width: 3.7, hand: true, detail });
    }
  }
  const [x, y, angle] = pose.head;
  drawPersonHead(ctx, appearance, { x, y, angle, faceDown: pose.faceDown,
    helmet: !(appearance.headwear === 'helmet' && pose.droppedHelmet), detail });
  headEquipment(ctx, actor, appearance, pose, profile, true);
  ctx.restore();
}

/** Draw a conscious/aid-target casualty in local +X coordinates. The caller
 * adds the real sidearm and wound from current simulation state. */
export function drawDownedPerson(ctx, actor = {}, { appearance: supplied, profile, time = 0, reducedMotion = false, detail = true } = {}) {
  const appearance = appearanceFor(actor, supplied), pose = downedPersonPose(actor);
  const breathing = reducedMotion || actor.alive === false ? 0 : Math.sin(finite(time)*2.1 + finite(appearance.phase)) * .13;
  ctx.save();
  ellipse(ctx, 'rgba(13,21,17,.29)', -4, 3, 22.5, 9.8, -.07);
  legs(ctx, actor, appearance, pose, detail);
  arm(ctx, appearance, pose.leftArm, detail);
  arm(ctx, appearance, pose.rightArm, detail);
  drawPersonTorso(ctx, actor, appearance, { y: breathing, angle: pose.torsoAngle, fallen: true, profile, detail });
  drawPersonLimb(ctx, appearance, { points: [pose.rightArm[1],pose.rightArm[2]], kind: 'sleeve', width: 3.7, hand: true, detail });
  const [x, y, angle] = pose.head;
  drawPersonHead(ctx, appearance, { x, y: y+breathing, angle, faceDown: false, helmet: true, detail });
  headEquipment(ctx, actor, appearance, pose, profile, false, breathing);
  ctx.restore();
}
