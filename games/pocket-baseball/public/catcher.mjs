// Rendering only. The catcher stays at the simulation's home position during a
// live play. In the squat the mitt is centered, with the mask just off the plate.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = value => { const u = clamp(value, 0, 1); return u*u*(3-2*u); };
const mix = (a,b,t) => a+(b-a)*t;
const pocketZ = -1.80;
export const catcherSlot = catcher => catcher?.throws === 'L' ? -.35 : .35;

// The engine keeps sampling the pitch for the late input window. The picture
// must not show a second ball sailing out of the mitt or frozen after a miss.
export function pastCatcher(state) {
  return state?.phase === 'pitch' && state.ball?.z <= pocketZ ||
    state?.phase === 'result' && !state.play && !!state.pitch?.resolved;
}

// The visible ball alone drives the catch. Work in a right-throwing stance
// before the shared player mirror. The pocket stays in field coordinates.
export function trackPitch(pose, state, actor, breath) {
  const {ball,phase,pitch} = state || {};
  const sign = actor.throws === 'L' ? -1 : 1;
  // During the input grace period the sampled ball may already be hidden
  // beyond the mitt. Finish absorbing it there until the call settles.
  const collected = ball?.z <= pocketZ && state.time >= pitch?.contactAt;
  const receiving = phase === 'pitch' && (ball?.visible || collected) && ball.z < 5 && !pitch?.hitByPitch;
  const settled = phase === 'result' && pitch?.resolved && !pitch.hitByPitch && ball?.z <= 0;
  const fade = settled ? 1-smooth(((state.phaseTime || 0)-.09)/.26) : 1;
  const reach = receiving || settled ? smooth((5-ball.z)/4)*fade : 0;
  const x = reach ? clamp(sign*ball.x,-1.55,1.55) : 0;
  const y = reach ? clamp(ball.y,.15,1.75) : .84;
  const low = smooth((.64-y)/.48)*reach, high = smooth((y-1.10)/.62)*reach;
  const stand = pitch?.type === 'pitchout' ? reach : high*.63;
  const give = reach ? smooth((pocketZ-ball.z)/1.3)*fade : 0;
  pose.hipX = reach ? -x*(.28+smooth((Math.abs(x)-.25)/.65)*.34)*reach : 0;
  const rockBack = .10*(1-reach);
  pose.hipZ = -.28-rockBack;
  pose.hipY += .36*stand - .045*low + breath*.006;
  pose.leftHip = pose.rightHip = mix(-1.85,-1.06,stand);
  pose.leftKnee = pose.rightKnee = mix(1.85,1.19,stand);
  pose.leftLegOut = .24 + .13*low - .11*stand;
  pose.rightLegOut = -pose.leftLegOut;
  pose.lean += .15*low - .1*stand;
  pose.headPitch = -.10 + clamp((.9-y)*.22,-.18,.23)*reach;
  pose.head = -.10 - x*.23*reach;
  pose.roll = x*.10*reach;
  // Keep bare fingers tucked away from the path of a foul tip.
  pose.rightArm = .08;
  pose.rightElbow = -1.64;
  pose.rightSpread = -.15;
  pose.pocket = {
    x:sign*mix(-.08,x,reach), y:mix(.565+breath*.012,y,reach)-.04*give,
    z:pocketZ-rockBack-.11*give, weight:fade
  };
}
