// All coordinates are presentation-only. In the right-handed rig, +x points
// toward the pitcher, -x toward the catcher and +z out across home plate.
// The shared sampler mirrors the completed pose for a left-handed hitter.
import { Vector3, Euler } from './vendor/three.module.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const smooth = value => { const u = clamp(value, 0, 1); return u*u*(3-2*u); };
const mix = (a,b,t) => a+(b-a)*t;
const alignment = (p, height, build, x, y, z) => {
  // Invert the independent hip tilt, translation and player proportions.
  const v = new Vector3(x-p.hipX, y-(.93+p.hipY)*height, z-p.hipZ);
  v.applyEuler(new Euler(-p.lean, 0, -p.roll, 'ZYX'));
  v.x /= build; v.y /= height; v.z /= build;
  return v;
};

const STANCE_JOINTS = ['hipY','hipX','hipZ','lean','twist','head','leftHip','rightHip','leftKnee','rightKnee','leftLegOut','rightLegOut','leftLegTurn','rightLegTurn','batHeight','batReach'];

export function battingMotion(p, state, actor, {stance, swing}, identity, hand, aimArea) {
  const {pitch, phase, time=0} = state || {};
  const age = state?.swing ? time-state.swing.time : -1;
  const drive = .42*swing.recovery, reset = .30*swing.recovery;
  const bunt = !!state?.swing?.bunt;
  const recovery = age < 0 ? 1 : bunt ? smooth((age-.30)/.42) : smooth((age-drive)/reset);
  const active = 1-recovery;
  const breathe = Math.sin(time*2.4+identity*.63);
  const waggle = Math.sin(time*stance.waggleRate+identity*.23)*stance.waggle;
  // Trail hand on top of the grip, barrel outside the rear ear. The front
  // shoulder points down the baseline, with the chin turned to the mound.
  Object.assign(p, {
    hipY:-.06+.006*breathe, leftHip:-.16, rightHip:.12, leftKnee:.28, rightKnee:.22,
    leftArm:-1.05, rightArm:-1.42, leftElbow:-1.28, rightElbow:-1.38,
    leftSpread:-.10, rightSpread:.12, twist:.10, lean:.055, head:1.30, headPitch:.035,
    leftLegOut:.045, rightLegOut:-.045, batX:-.175, batHeight:.42, batReach:.27,
    bat:[-.66+waggle, Math.sin(time*stance.waggleRate*.72+identity*.31)*stance.waggle*.72, .43+waggle*.5],
    frontLift:0, strideOut:0, heelTurn:0, elbowDrop:0
  });
  for (const key of STANCE_JOINTS) p[key]+=stance[key];
  p.bat[0]+=stance.batTilt;
  p.bat[1]+=stance.batYaw;
  p.bat[2]+=stance.batAngle*.65;
  // Time the gather to the release, then plant before the pitch arrives.
  // A take also gets a complete weight transfer. No intended target, CPU
  // swing decision or hidden pitch type is consulted.
  if (age < 0 && pitch && Number.isFinite(pitch.releaseAt) && ['windup','pitch','result'].includes(phase)) {
    const release = pitch.releaseAt, contact = pitch.contactAt ?? release+.44;
    const gather = smooth((time-release+.38)/.46);
    const plant = smooth((time-contact+.31)/.24);
    const ready = 1-smooth((time-contact-.03)/.40);
    const coil = gather*(1-plant), shift = plant*ready;
    p.hipX += (-.070*coil+.055*shift)*swing.stride*stance.stride;
    p.hipY += .018*coil-.025*shift;
    p.twist += -.23*coil*swing.load*stance.coil+.12*shift;
    p.frontLift = coil*.155*swing.legLift;
    p.strideOut = (.115*shift-.045*coil)*swing.stride*stance.stride;
    p.batX -= .029*coil*swing.load;
    p.batHeight += .065*coil*swing.load-.025*shift;
    p.bat[0] += .22*coil-.18*shift;
    p.bat[2] += .27*shift;
    p.elbowDrop = .55*shift;
    const track = phase==='pitch' && state.ball?.visible && Number.isFinite(state.ball.z) ? smooth(1-state.ball.z/12) : 0;
    p.head = clamp(1.42-p.twist-track*.76,.1,1.52);
    if (track) p.headPitch += track*clamp((1.65-(state.ball.y??1))*.37,-.08,.4);
  }
  if (active <= 0) return;
  // Interpolate from a shared impact frame into each player's normal
  // stance, including their live waggle. No pop when recovery ends.
  const set = (key,value) => { p[key]=mix(value,p[key],recovery); };
  const setBat = (x,y,z) => { p.bat=[mix(x,p.bat[0],recovery),mix(y,p.bat[1],recovery),mix(z,p.bat[2],recovery)]; };
  const aimX = clamp(state.swing.aim?.x||0,-1,1), aimY = clamp(state.swing.aim?.y||0,-1,1);
  if (bunt) {
    const give = Math.sin(clamp(age/.30,0,1)*Math.PI)*.035;
    set('hipY',-.13+aimY*.14); set('lean',.08); set('twist',0);
    set('head',.36); set('headPitch',.24); set('leftHip',-.34); set('rightHip',-.20);
    set('leftKnee',.52); set('rightKnee',.46); set('hipZ',-give);
    set('batX',.026); set('batHeight',.34+aimY*.20); set('batReach',.19-give);
    set('batTopGrip',.30-.04*Math.abs(aimX)-.11*Math.max(0,-aimY));
    set('elbowDrop',1); setBat(Math.PI/2-.08,0,aimX*.16);
    return;
  }

  // The control timestamp already represents impact. Open the hips, bring
  // the rear elbow in and direct the barrel through the player's aim point.
  // Use the hitter's actual stature to avoid a chest-high swing at low pitches.
  const h=clamp(actor.appearance?.height||1,.78,1.16), build=clamp(actor.appearance?.build||1,.80,1.25);
  const seated=!!actor.appearance?.wheelchair;
  const across = aimX*aimArea.x*(hand==='L'?-1:1);
  const aimHeight=aimArea.centerY + aimY*aimArea.y;
  const waist = seated ? -.35 : clamp(-.08+(aimHeight/h-1)*.22,-.24,-.025);
  const impact = {hipX:.06,hipY:waist,hipZ:clamp(.025+.31*across,-.09,.19),
    lean:seated?.085:clamp(.11-aimY*.12,.01,.24),roll:seated?-.008:-.045,twist:.64};
  const x=-.186, y=clamp(aimHeight/h-.93-waist+.21,.115,.56);
  const reach=clamp(.32+.27*across+.21*(1-build),.19,.44);
  const target=alignment(impact,h,build,.04,aimHeight,Math.max(.70,1.02+across));
  target.applyEuler(new Euler(0,-impact.twist,0)).sub(new Vector3(x,y,reach)).normalize();
  const barrelPitch=Math.atan2(target.z,target.y), barrelRoll=-Math.asin(clamp(target.x,-1,1));
  // Accelerate through the zone, extend both arms, then fold around the
  // lead shoulder. Leave time to hold the finish before resetting.
  const extend=1-(1-clamp(age/(drive*.46),0,1))**2;
  const wrap=smooth((age-drive*.17)/(drive*.63));
  const peak=Math.sin(Math.PI*clamp(age/drive,0,1));
  const power=state.swing.power?1:0;
  set('hipX',impact.hipX+.052*peak*swing.stride);
  set('hipY',mix(waist,-.035,wrap)-.032*peak*power);
  set('hipZ',mix(impact.hipZ,.05,extend));
  set('lean',mix(impact.lean,.05,wrap)+peak*power*.035);
  set('roll',mix(impact.roll,-.12,wrap));
  set('twist',impact.twist+(.60*extend+.36*wrap)*swing.rotation+peak*power*.19);
  set('head',mix(-.45,-.14,wrap)-.25*peak);
  set('headPitch',mix(clamp(.30-.17*aimY,.08,.47),-.06,wrap));
  set('leftHip',-.20); set('rightHip',.24); set('leftKnee',.17); set('rightKnee',.34);
  set('leftLegOut',.045); set('rightLegOut',-.045);
  set('rightLegTurn',.12+.48*extend*swing.rotation); set('leftLegTurn',.20);
  set('strideOut',.115+.022*peak*swing.stride); set('heelTurn',.44+.56*extend);
  set('batX',x+.245*extend+.165*wrap);
  set('batHeight',mix(y,.48,wrap)+swing.finishHeight*smooth(age/.20));
  set('batReach',mix(reach,.255,wrap)+.085*peak*swing.stride);
  setBat(mix(barrelPitch,-.54*swing.lift,wrap)-.23*peak*swing.lift,0,
    mix(mix(barrelRoll,-.14,extend),-.87*swing.wrap,wrap));
  // Bring the barrel forward while crossing the chest on the way back.
  // A straight interpolation between shoulders cuts through the helmet.
  p.bat[0] += 1.04*Math.sin(recovery*Math.PI);
  set('elbowDrop',1-.52*wrap);
  if (swing.finishHands===1) {
    p.batTopGripWeight=1-smooth((age-.075)/.145)*active;
    set('rightArm',-.68); set('rightElbow',-.52); set('rightSpread',-.47);
  }
}

// Pole vectors for a lead arm folded across the chest and a rear elbow
// that slots in beside the ribs. Used by both two-link arm solvers.
export function battingElbow(p, top, side) {
  return top ? [side*(1-.72*p.elbowDrop),-.44-.68*p.elbowDrop,-.12]
             : [side*.66,-.78,.82];
}

// Plant the cleats in batter's-box space while the pelvis translates. A
// two-link solve lets the knee flex without sliding the shoe over the clay.
export function battingFoot(p, appearance, side, lefty) {
  const hand = lefty ? -1 : 1, front = hand===side;
  const {height:h,build} = appearance;
  const spread = side>0 ? p.leftLegOut : -p.rightLegOut;
  const width = .30+(spread-.045)*.80;
  const lift = front ? p.frontLift : .068*p.heelTurn;
  const x = side*(width+(front?p.strideOut:0));
  const z = front ? .03-.17*(lefty?-p.rightLegTurn:p.leftLegTurn) : -.03;
  const ankle = alignment(p,h,build,x*build,(.094+lift)*h,z*build+(p.boxStep||0));
  const hip = new Vector3(side*.125,0,side*.06*hand);
  const dir = ankle.clone().sub(hip);
  const distance = Math.max(.02,dir.length()),scale = Math.max(1,distance/.83);
  dir.normalize();
  const bend = new Vector3(side*.18+hand*(front?0:p.heelTurn*.82),0,1);
  bend.addScaledVector(dir,-bend.dot(dir)).normalize();
  const thigh=.43*scale,calf=.40*scale,along=(thigh*thigh-calf*calf+distance*distance)/(2*distance);
  const knee=hip.clone().addScaledVector(dir,along).addScaledVector(bend,Math.sqrt(Math.max(0,thigh*thigh-along*along)));
  const turn=front ? (lefty?p.rightLegTurn:p.leftLegTurn)+hand*.13 : hand*(p.heelTurn*.94-.08);
  return {hip,knee,ankle,scale,turn,pitch:front?p.frontLift*.8:p.heelTurn*.33};
}

// Briefly retain the real swing before showing the same player as a runner.
export function finishingSwing(state) {
  const play=state?.play;
  return state?.phase==='live' && !!state.swing && play?.batter?.id!=null &&
    state.time-play.hitAt < (state.swing.bunt ? .115 : .205);
}
