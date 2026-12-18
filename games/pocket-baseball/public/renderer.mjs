import { addParkSurfaces } from './park-surfaces.mjs?v=0.16.0';
import { parkCamera, plateView } from './park-views.mjs?v=0.16.0';
import { drawScoreboard, rightCenterBoard } from './scoreboards.mjs?v=0.16.0';
import { tagReach } from './tag-motion.mjs?v=0.16.0';
import { catcherSlot, pastCatcher, trackPitch } from './catcher.mjs?v=0.16.0';
import { paintDiamond, plateDirt, soil, PLATE } from './diamond.mjs?v=0.16.0';
import { battingMotion, battingElbow, battingFoot, finishingSwing } from './batting-motion.mjs?v=0.16.0';
import * as THREE from './vendor/three.module.js';
import { BASES, STEP, STRIKE_ZONE, AIM_AREA, PITCH_AIM_AREA, MOUND_RULES, FIGHT_ACTIONS, inStrikeZone } from './engine.mjs?v=0.16.0';
import { getPark, resolveParkId, fieldRadius, fenceHeight, getWallSegments } from './parks.mjs?v=0.16.0';
import { DELIVERIES, getRoster, getBatter, getBatterHand, getPitcher, playerUniformName } from './rosters.mjs?v=0.16.0';
import { getExteriorProps, getLegacyExteriorProps, getOutfieldStandSurfaces } from './exterior-props.mjs?v=0.16.0';
import { broadcastShot, broadcastRevision, presentationCelebration, scoreboardRevision } from './broadcast.mjs?v=0.16.0';
import { getParkScenery, yankeeSpectator } from './park-scenery.mjs?v=0.16.0';
import { normalizeGraphicsQuality, normalizeRunnerOpacity } from './graphics-settings.mjs?v=0.16.0';
import { sheaSpectator } from './stadium-bowl.mjs?v=0.16.0';
import { presentationRunner, tagReplayShot, fieldCues, possessionFielder } from './play-presentation.mjs?v=0.16.0';
import { BATTING_ROUTINES, resolvePlayerStyle, resolveBattingRoutine } from './player-styles.mjs?v=0.16.0';

// The simulation uses +x toward first base. Mirror x in the view so first base
// appears on the right from behind home, without changing authoritative state.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const COLORS = { dirt: 0xb88258, chalk: 0xf1ebd6, wall: 0x173d35,
  home: 0xf0e7cf, homeCap: 0x173d35, away: 0xb5403e, awayCap: 0x1b2f45 };
const outfieldSeats = new Map();
export function outfieldSeatPosition(parkId, index) {
  if(!outfieldSeats.has(parkId))outfieldSeats.set(parkId,getOutfieldStandSurfaces(parkId).filter(p=>p.id.endsWith('-tread')));
  const seats=outfieldSeats.get(parkId);if(!seats.length)return null;
  const seat=seats[(index*37)%seats.length],u=.045+((Math.imul(index+23,747796405)^(index*214013+2531011))>>>0)/4294967296*.91,[a,b,c,d]=seat.points;
  const x=mix(mix(a.x,b.x,u),mix(d.x,c.x,u),.46),z=mix(mix(a.z,b.z,u),mix(d.z,c.z,u),.46);
  return {x,y:a.y+.45,z,angle:Math.atan2(x,z)};
}

export function playerAppearance(actor = {}, number = actor.number || 1) {
  const a=actor.appearance || {},style=resolvePlayerStyle(actor);
  // These small, stable facial differences survive a role/hand change. Keep
  // anonymous reserve rigs in the same four shared geometry families.
  const identity=String(actor.playerId||actor.id||number%4);
  let face=0;for(let i=0;i<identity.length;i++)face=(face*31+identity.charCodeAt(i))>>>0;
  return { ...a, skin:a.skin || ['#c68e62','#986444','#d6aa80','#b57a51'][number%4],
    hair:a.hair || '#352b25', height:clamp(a.height || 1,.78,1.16), build:clamp(a.build || 1,.80,1.25),
    hairStyle:a.hairStyle || 'short', wheelchair:!!a.wheelchair,
    faceWidth:clamp(a.faceWidth??(.96+(face%5)*.02),.88,1.14),
    jaw:clamp(a.jaw??(.92+((face>>>3)%5)*.035),.82,1.22),
    nose:clamp(a.nose??(.88+((face>>>6)%4)*.07),.75,1.26),
    brow:clamp(a.brow??1,.75,1.3),eyes:clamp(a.eyes??1,.85,1.15),
    bodyType:style.bodyType,battingStance:style.battingStance,swingStyle:style.swingStyle,battingRoutine:resolveBattingRoutine(actor).id,physique:style.body };
}
const personIdentity = (actor,number) => actor?.appearance ? `${actor.playerId || actor.id || JSON.stringify(actor.appearance)}:${resolvePlayerStyle(actor).bodyType}` : `shared-${number%4}`;
export const playerJerseyName = actor => String(actor?.name||'').trim().split(/\s+/).at(-1)?.toUpperCase() || '';

const torsoShapes=new Map();
// Both pictures use the same shoulder/chest/waist outline. These are mesh
// proportions only: stature is independent, and rig joint anchors stay intact.
export function playerTorsoRings(physique) {
  if(!torsoShapes.has(physique.id))torsoShapes.set(physique.id,Object.freeze([
    [.04,.184*physique.waist],[.13,.184*physique.waist],[.33,.213*physique.chest],
    [.44,.243*physique.shoulders],[.49,.228*physique.shoulders],[.56,.115],
  ].map(Object.freeze)));
  return torsoShapes.get(physique.id);
}
export function playerTorsoRadius(physique,y) {
  const rings=playerTorsoRings(physique);
  for(let i=1;i<rings.length;i++)if(y<=rings[i][0])return mix(rings[i-1][1],rings[i][1],clamp((y-rings[i-1][0])/(rings[i][0]-rings[i-1][0]),0,1));
  return rings.at(-1)[1];
}
export function playerTorsoCenter(physique,y) {
  return (physique.belly||0)*Math.sin(Math.PI*clamp((y-.04)/.45,0,1));
}
export function playerTorsoSurface(physique,x,y,side=1) {
  return playerTorsoCenter(physique,y)+side*(Math.sqrt(Math.max(.001,playerTorsoRadius(physique,y)**2-x*x))*.67*(physique.depth||1)+.010);
}

// A resolved pitch still belongs to the batter who saw it. The rules may have
// advanced the lineup already; retain this player for the follow-through/recoil.
export function presentationBatter(state) {
  if (state?.brawl && ['brawl', 'result'].includes(state.phase)) return state.brawl.batter;
  if (state?.pitch?.batter && (['windup', 'pitch', 'result'].includes(state.phase) || finishingSwing(state))) return state.pitch.batter;
  const batter = getBatter(state);
  return { ...batter, hand: getBatterHand(state) };
}

export function presentationHand(state, role, actor = {}) {
  if (actor.brawlSide !== undefined) return actor.hand || actor.throws || 'R';
  if (role === 'batter') return actor.hand || presentationBatter(state).hand || 'R';
  if (role === 'pitcher' && state?.pitch && ['windup', 'pitch'].includes(state.phase)) return state.pitch.hand || actor.throws || 'R';
  return actor.throws || (role === 'pitcher' ? getPitcher(state)?.throws : null) || 'R';
}

// The fight is an authoritative timed interlude. These world positions are
// only staging: no actor here can change a base award, score, or combat result.
export function presentationBrawl(state) {
  const b = state?.brawl;
  if (!b || !['brawl', 'result'].includes(state.phase)) return null;
  const time = state.time || 0, age = Math.max(0, time - (b.stageStartedAt ?? b.startedAt ?? time));
  const charge = b.stage === 'charge' ? smooth(age / MOUND_RULES.chargeDuration) : 1;
  const separate = b.stage === 'done' ? 1 : b.stage === 'separate' ? smooth(age / MOUND_RULES.separateDuration) : 0;
  const startX = b.batter?.hand === 'L' ? 1.02 : -1.02;
  const contactZ = 18.1;
  const fighters = [b.batter, b.pitcher].map((person, i) => {
    const side = i ? b.pitchingSide : b.battingSide, direction = i ? 1 : -1;
    const x = i ? mix(0, .60, charge) + separate * .9 : mix(startX, -.60, charge) - separate * .9;
    const z = i ? mix(18.44, contactZ, charge) + separate * .35 : mix(-.04, contactZ, charge) - separate * .35;
    return { ...person, x, z, role: i ? 'pitcher' : 'batter', brawlSide: side,
      facing: direction * Math.PI / 2, moving: b.stage === 'charge' && !i && charge < .99,
      // Charge faces upfield, then turns toward the pitcher before stopping.
      displayFacing: !i && b.stage === 'charge' ? mix(0, -Math.PI / 2, smooth((charge - .76) / .24)) : direction * Math.PI / 2 };
  });
  const focusZ = mix(9, contactZ, charge);
  return { fighters, stage: b.stage, charge, separate, focusZ, age };
}

export function brawlCamera(state, portrait = false) {
  const staged = presentationBrawl(state);
  if (!staged) return null;
  const approach = staged.charge;
  return {
    eye: { x: mix(8, portrait ? 3.2 : 3.0, approach), y: mix(7.5, 2.65, approach), z: mix(-5, portrait ? 11.0 : 12.3, approach) },
    look: { x: 0, y: mix(1.0, 1.13, approach), z: staged.focusZ },
    fov: portrait ? 47 : 45,
  };
}

function sampleBrawlMotion(state, actor, base) {
  const b = state?.brawl, fighter = b?.fighters?.[actor.brawlSide];
  if (!b || !fighter) return null;
  const p = base, t = state.time || 0, stageAge = Math.max(0, t - (b.stageStartedAt ?? t));
  p.batVisible = false;
  if (b.stage === 'charge' && actor.role === 'batter') {
    const u = clamp(stageAge / MOUND_RULES.chargeDuration, 0, 1), run = 1 - smooth((u - .82) / .18), cycle = Math.sin(t * 18);
    p.hipY = Math.abs(cycle) * .07 * run; p.lean = .24 * run;
    p.leftHip = cycle * .90 * run; p.rightHip = -cycle * .90 * run;
    p.leftKnee = .20 + Math.max(0, -cycle) * 1.10 * run; p.rightKnee = .20 + Math.max(0, cycle) * 1.10 * run;
    p.leftArm = -.75 - cycle * .72 * run; p.rightArm = -.75 + cycle * .72 * run;
    p.leftElbow = p.rightElbow = -1.35; p.twist = cycle * .13 * run;
    return p;
  }
  const bob = Math.sin(t * 8.5 + actor.brawlSide * Math.PI), actionAge = t - (fighter.actionStartedAt ?? t);
  const action = t < (fighter.actionUntil ?? 0) ? fighter.action : 'idle';
  p.hipY = -.08 + Math.abs(bob) * .014; p.hipZ = 0; p.lean = .04;
  p.leftHip = -.23; p.rightHip = .07; p.leftKnee = .37; p.rightKnee = .26;
  p.leftArm = -.72; p.rightArm = -.88; p.leftElbow = -1.8; p.rightElbow = -1.75;
  p.leftSpread = .14; p.rightSpread = -.14; p.twist = -.13; p.head = .06;
  if (action === 'jab') {
    const windup = Math.max(.05, (fighter.impactAt ?? ((fighter.actionStartedAt ?? t) + FIGHT_ACTIONS.jab.impact)) - (fighter.actionStartedAt ?? t));
    const duration = Math.max(windup + .05, (fighter.actionUntil ?? t + FIGHT_ACTIONS.jab.duration) - (fighter.actionStartedAt ?? t));
    const out = smooth(actionAge / windup) * (1 - smooth((actionAge - windup) / (duration - windup)));
    p.rightArm = mix(-.88, -1.53, out); p.rightElbow = mix(-1.75, -.08, out);
    p.rightSpread = mix(-.14, .03, out); p.twist = -.13 + out * .39;
    p.hipZ = out * .15; p.lean = out * .13; p.leftKnee += out * .08;
  } else if (action === 'guard') {
    const lift = smooth(actionAge / .10);
    p.leftArm = p.rightArm = mix(-.8, -1.02, lift);
    p.leftElbow = p.rightElbow = -2.02; p.leftSpread = -.05; p.rightSpread = .05;
    p.lean = -.04; p.hipY -= .025;
  } else if (action === 'dodge') {
    const duration = Math.max(.05, (fighter.actionUntil ?? t + FIGHT_ACTIONS.dodge.duration) - (fighter.actionStartedAt ?? t));
    const slip = Math.sin(clamp(actionAge / duration, 0, 1) * Math.PI);
    p.hipY -= slip * .24; p.hipX = slip * .25; p.roll = -slip * .27;
    p.leftKnee += slip * .35; p.rightKnee += slip * .35; p.twist -= slip * .35;
  }
  const hitAge = fighter.hitAt == null ? -1 : t - fighter.hitAt;
  if (hitAge >= 0 && hitAge < .40) {
    const recoil = Math.sin(hitAge / .40 * Math.PI);
    p.lean -= recoil * .23; p.hipZ -= recoil * .19; p.twist -= recoil * .32;
    p.head -= recoil * .20; p.rightArm += recoil * .30;
  }
  const blockAge = fighter.blockedAt == null ? -1 : t - fighter.blockedAt;
  if (blockAge >= 0 && blockAge < .24) { p.hipZ -= Math.sin(blockAge / .24 * Math.PI) * .08; p.lean -= .06; }
  if (b.stage === 'separate' || b.stage === 'done') {
    const settle = b.stage === 'done' ? 1 : smooth(stageAge / MOUND_RULES.separateDuration);
    p.leftArm = mix(-.72, -.20, settle); p.rightArm = mix(-.88, -.20, settle);
    p.leftElbow = mix(-1.8, -.65, settle); p.rightElbow = mix(-1.75, -.65, settle);
    p.lean = -.05; p.hipZ = 0; p.twist = -.08; p.head = b.winner === actor.brawlSide ? .05 : -.12;
  }
  return fighter.hand === 'L' ? mirrorMotion(p) : p;
}

function mirrorMotion(p) {
  for (const joint of ['Hip', 'Knee', 'Arm', 'Elbow']) [p[`left${joint}`], p[`right${joint}`]] = [p[`right${joint}`], p[`left${joint}`]];
  [p.leftSpread, p.rightSpread] = [-p.rightSpread, -p.leftSpread];
  [p.leftLegOut, p.rightLegOut] = [-p.rightLegOut, -p.leftLegOut];
  [p.leftLegTurn, p.rightLegTurn] = [-p.rightLegTurn, -p.leftLegTurn];
  for (const key of ['hipX', 'roll', 'twist', 'head']) p[key] = -p[key];
  p.bat = [p.bat[0], -p.bat[1], -p.bat[2]];
  if(p.batX!=null)p.batX=-p.batX;
  if(p.routineHand)p.routineHand[0]=-p.routineHand[0];
  return p;
}

// Ease into and out of release alignment. At release the hand still meets the
// authoritative ball exactly; outside that instant it follows the full arm arc.
export function releaseHandBlend(age) {
  return smooth((age + .15) / .12) * (1 - smooth((age - .025) / .115));
}

/** A dead-ball toss shared by both pictures. It never becomes a simulated ball. */
export function presentationBallReturn(state){
  const c=state?.cadence,t=state?.time;
  if(state?.phase!=='ready'||![6,9].includes(state.options?.innings)||!c||!['reset','stepOut'].includes(c.kind)||!Number.isFinite(t)||t<c.startedAt||t>=c.resetUntil)return null;
  const duration=c.resetUntil-c.startedAt;if(duration<=.1)return null;
  const catcher=state.fielders?.find(f=>f.id==='C'),pitcher=getPitcher(state);
  const releaseAt=c.startedAt+duration*.12,catchAt=c.resetUntil-duration*.10;
  const progress=clamp((t-releaseAt)/(catchAt-releaseAt),0,1);
  const left=catcher?.throws==='L',start={x:left?-.28:.28,y:1.15*(catcher?.appearance?.height||1),z:-1.85};
  const end={x:pitcher?.throws==='L'?-.18:.18,y:1.42*(pitcher?.appearance?.height||1)+.21,z:18.18};
  return {x:mix(start.x,end.x,progress),y:mix(start.y,end.y,progress)+Math.sin(progress*Math.PI)*1.85,z:mix(start.z,end.z,progress),visible:true,
    progress,releaseAt,catchAt,start,end};
}

export function pitcherGroundOffset(state,role,actor={}){
  if(role!=='pitcher'||!state?.fielders||state.brawl||state.play||!['ready','windup','pitch','result'].includes(state.phase))return 0;
  const f=state.fielders.find(f=>f.id==='P');
  if(!f||Math.hypot(f.x,f.z-18.44)>1.6)return 0;
  return .21+.06*(actor.appearance?.height||1);
}

const PITCHER_SET = Object.freeze({ hipY: -.025, hipX: 0, hipZ: 0, lean: .025, roll: 0,
  twist: -.06, head: .025, headPitch: .015, leftHip: -.06, rightHip: .07,
  leftKnee: .17, rightKnee: .16, leftArm: -.76, rightArm: -.74,
  leftElbow: -1.55, rightElbow: -1.55, leftSpread: -.33, rightSpread: .33 });
const PITCHER_SET_KEYS = Object.keys(PITCHER_SET);
function blendPitcherSet(p, weight, breath) {
  for (const key of PITCHER_SET_KEYS) p[key] = mix(p[key], PITCHER_SET[key] + (key === 'hipY' ? breath * .006 : 0), weight);
}

// Only the authoritative long-game cadence invokes these extra motions.
// A swing, live pitch, old replay, or three-inning state never inherits them.
function sampleBattingRoutine(state,actor,p){
  const c=state?.cadence,t=state?.time||0;
  if(!c||state.phase!=='ready'||state.swing||state.options?.innings===3||t<c.startedAt||t>=c.readyAt)return;
  const from=Number.isFinite(c.routineAt)?c.routineAt:c.resetUntil,to=c.routineUntil;
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return;
  const selected=Object.hasOwn(BATTING_ROUTINES,c.routine)?c.routine:resolveBattingRoutine(actor).id;
  const id=c.fullRoutine===false&&BATTING_ROUTINES[selected].signature?'settle':selected;
  const u=clamp((t-from)/(to-from),0,1),envelope=smooth(u/.16)*(1-smooth((u-.78)/.22));
  const outKind=['walkup','stepOut','timeout'].includes(c.kind);
  const out=outKind?smooth((t-c.startedAt)/.30)*(1-smooth((t-(to-.50))/.50)):0;
  // This moves only the rendered rig. It cannot make a pitch or base runner live.
  if(!actor.appearance?.wheelchair){p.boxStep=-out*(c.kind==='walkup'?.38:.52);p.hipZ+=p.boxStep;p.hipX+=out*.08;}
  p.leftHip-=out*.10;p.rightHip+=out*.13;p.leftKnee+=out*.08;
  if(c.kind==='timeout'&&t<from){
    const lift=smooth((t-c.startedAt)/.20)*(1-smooth((t-(from-.20))/.20));
    p.batTopGripWeight=1-lift;p.rightArm=mix(p.rightArm,-2.35,lift);p.rightElbow=mix(p.rightElbow,-.22,lift);p.rightSpread=mix(p.rightSpread,-.20,lift);
  }
  if(envelope<=0)return;
  const move=(key,target)=>{p[key]=mix(p[key],target,envelope);};
  const bat=(x,y,z)=>{p.bat=[mix(p.bat[0],x,envelope),mix(p.bat[1],y,envelope),mix(p.bat[2],z,envelope)];};
  const beat=Math.sin(u*Math.PI*6),toe=Math.max(0,Math.sin(u*Math.PI*8));
  const hand=(x,y,z)=>{p.routineHand=[x,y,z];p.routineHandWeight=envelope;};
  if(id==='batTap'){
    move('batX',.025);move('batHeight',.21);move('batReach',.22);bat(2.65,0,-.12);move('hipY',-.07);move('lean',.10);move('headPitch',.15);
  }else if(id==='shoulderRoll'){
    move('batX',-.08);move('twist',.10+Math.sin(u*Math.PI*2)*.29);move('batHeight',.36);bat(.65,Math.sin(u*Math.PI*2)*.35,-.22);
  }else if(id==='toeSet'){
    move('frontLift',toe*.055);move('leftHip',-.16-toe*.16);move('leftKnee',.28+toe*.25);move('hipX',.035*beat);move('headPitch',.12);
  }else if(id==='gloveTaps'){
    move('batX',-.04);move('frontLift',toe*.055);move('batHeight',.31);move('batReach',.31);bat(-.10,0,-.10);
    hand(-.08+beat*.045,.34+Math.abs(beat)*.025,.31);move('headPitch',.12);
    move('leftHip',-.16-toe*.19);move('leftKnee',.28+toe*.28);move('rightKnee',.22+Math.max(0,-beat)*.10);
  }else if(id==='handClap'){
    move('batX',.015);move('batHeight',.32);move('batReach',.32);bat(-.12,0,-.15);
    const clap=1-Math.abs(Math.sin(u*Math.PI*4));hand(.015+clap*.035,.38,.32+.16*(1-clap));
    move('hipY',-.07);move('leftLegOut',.10);move('rightLegOut',-.10);move('twist',-.12+beat*.055);
  }else if(id==='batWaggle'){
    move('batHeight',.50);move('batReach',.22);bat(-.53+Math.sin(u*Math.PI*16)*.37,Math.sin(u*Math.PI*16+.4)*.15,.52+Math.sin(u*Math.PI*16)*.24);
    move('twist',-.22+Math.sin(u*Math.PI*8)*.075);move('leftKnee',.33);
  }else if(id==='batPoint'){
    move('batX',.38);move('batHeight',.50);move('batReach',.27);bat(.05,0,-.10);move('hipY',.01);move('twist',-.08);
    hand(.14,.33,.20);move('head',1.36);move('leftLegOut',.025);move('rightLegOut',-.025);
  }else if(id==='tallSet'){
    move('hipY',.035);move('leftKnee',.13);move('rightKnee',.13);move('batHeight',.60);move('batReach',.20);bat(-.12,0,.10);
    move('headPitch',-.045);move('twist',-.12);
  }else if(id==='highHands'){
    move('hipY',.025);move('leftLegOut',-.035);move('rightLegOut',.035);move('batHeight',.61+beat*.035);move('batReach',.17);bat(.08,0,.12);
    move('batTopGrip',.24);move('headPitch',-.02);move('leftKnee',.17);move('rightKnee',.17);
  }else{
    move('hipY',-.035+Math.sin(u*Math.PI)*.012);move('twist',-.17+beat*.025);
  }
}

// Both renderers sample the same joint poses. These are presentation values;
// they never move a runner, change a throw, or influence a collision result.
export function samplePlayerMotion(state, role, { moving = false, actor = {}, index = 0, facing } = {}) {
  const time = state?.time || 0, phase = state?.phase || 'ready', pitch = state?.pitch, play = state?.play;
  // A roster identity, not a renderer's iteration order, sets the gait phase.
  // Replays and both pictures therefore give the same person the same motion.
  const identity = Number.isFinite(actor.number) ? actor.number : index;
  const breath = Math.sin(time * 2.4 + identity * .63);
  const p = { hipY: breath * .008, hipX: 0, hipZ: 0, roll: 0, lean: 0, twist: 0, head: 0, headPitch: 0, stride: 0,
    leftHip: .08, rightHip: .08, leftKnee: .12, rightKnee: .12,
    leftLegOut: .035, rightLegOut: -.035, leftLegTurn: 0, rightLegTurn: 0,
    leftArm: -.12, rightArm: -.12, leftElbow: -.16, rightElbow: -.16,
    leftSpread: .08, rightSpread: -.08, bat: [-.25, 0, -.32], batVisible: role === 'batter',
    batHeight: .42, batReach: .27, batTopGrip: .145, batTopGripWeight: 1, slide: 0 };
  if (state?.brawl && ['brawl', 'result'].includes(phase) && actor.brawlSide !== undefined) return sampleBrawlMotion(state, actor, p) || p;
  if (moving) {
    const observed=Number.isFinite(actor.prevX)&&Number.isFinite(actor.prevZ)
      ? Math.hypot(actor.x-actor.prevX,actor.z-actor.prevZ)/STEP : actor.speed||6.8;
    const effort=clamp(observed/7.6,.08,1),beat=time*15*(1+(1-(actor.appearance?.height||1))*.24)+identity*.73,cycle=Math.sin(beat),opposite=-cycle;
    // The feet gather beneath the hips before the next drive. A player taking
    // a short adjustment step no longer uses the same stride as a full sprint.
    p.hipY = -.025+Math.abs(cycle)*.061*effort;p.hipX=cycle*.018*effort;p.roll=cycle*.027*effort;
    p.lean=.04+.19*effort;p.stride=cycle*effort;
    p.leftHip=-.10+cycle*(.22+.57*effort);p.rightHip=-.10-cycle*(.22+.57*effort);
    p.leftKnee=.18+Math.max(0,-cycle)*(.35+.90*effort);p.rightKnee=.18+Math.max(0,-opposite)*(.35+.90*effort);
    p.leftArm=-.15-cycle*(.18+.52*effort);p.rightArm=-.15+cycle*(.18+.52*effort);
    p.leftElbow=-.75-.32*effort-Math.max(0,cycle)*.20;p.rightElbow=-.75-.32*effort-Math.max(0,-cycle)*.20;
    p.twist=-cycle*.13*effort;p.head=cycle*.06*effort;p.hipZ=Math.cos(beat*2)*.018*effort;
    p.headPitch=-p.lean*.65;
    p.leftLegOut=.035+.025*effort;p.rightLegOut=-p.leftLegOut;
    p.leftLegTurn=cycle*.06*effort;p.rightLegTurn=-cycle*.06*effort;
    // Near a bag, shorten the stride and bank the torso into the next leg of
    // the route. The authoritative runner still touches exactly the same bag.
    if(role==='runner' && !actor.retired && Number.isFinite(actor.pathPosition)) {
      const bag=Math.round(actor.pathPosition),rounding=bag>=1&&bag<=3&&actor.targetBase>bag;
      const gather=rounding?1-smooth(Math.abs(actor.pathPosition-bag)/.12):0;
      p.roll-=.14*gather*effort;p.hipY-=.035*gather;p.head+=.18*gather;
      p.leftHip*=1-.18*gather;p.rightHip*=1-.18*gather;p.stride*=1-.18*gather;
    }
  } else if (role === 'fielder') {
    const ready=phase==='pitch'||phase==='windup'||phase==='live';
    const shift=Math.sin(time*1.55+identity*.79),anticipate=phase==='windup'&&pitch?smooth((time-pitch.releaseAt+.24)/.20):0;
    p.hipY=(ready?-.09:-.035)+breath*.008-anticipate*.025;p.lean=(ready?.13:.035)+breath*.008;p.leftHip=p.rightHip=ready?-.19:-.08;
    p.leftKnee=p.rightKnee=ready?.36:.20;p.leftElbow=ready?-.72:-.42;p.rightElbow=ready?-.58:-.30;
    p.leftArm=ready?-.23:-.08;p.rightArm=ready?-.18:-.08;
    p.hipX=shift*(ready?.010:.027);p.roll=-shift*.015;
    p.leftLegOut=ready?.09:.045;p.rightLegOut=-p.leftLegOut;
    p.leftKnee+=anticipate*.05;p.rightKnee+=anticipate*.05;
    p.headPitch=-p.lean*.45;
  }
  if (role === 'pitcher' && !moving && !play && ['ready','windup','pitch','result'].includes(phase)) blendPitcherSet(p,1,breath);
  if (role === 'pitcher' && pitch && (['windup', 'pitch'].includes(phase) || phase==='result'&&!play)) {
    const release = time - pitch.releaseAt, delivery = pitch.delivery || 'classic';
    const duration = pitch.windupDuration || DELIVERIES[delivery]?.duration || .65;
    const highKick = delivery === 'highKick', compact = delivery === 'compact', sidearm = delivery === 'sidearm', submarine = delivery === 'submarine';
    const liftHeight = highKick ? 1.9 : compact ? .55 : sidearm ? .95 : submarine ? .72 : 1.35;
    if (release < 0) {
      const u = clamp(1 + release / duration, 0, 1), lift = Math.sin(clamp(u / (highKick ? .43 : .62), 0, 1) * Math.PI / 2), drive = smooth((u - (compact ? .38 : highKick ? .66 : .55)) / (compact ? .62 : highKick ? .34 : .45));
      p.leftHip = -liftHeight * lift + drive * liftHeight * .48; p.leftKnee = liftHeight * 1.12 * lift * (1 - drive) + .22;
      p.rightHip = .10; p.rightKnee = .16; p.hipY = .055 * lift - drive * .09;
      p.lean = drive * .23; p.twist = -(highKick ? .88 : compact ? .24 : .58) * Math.sin(u * Math.PI);
      p.leftArm = -1.3 + drive * .6; p.leftElbow = -.9;
      p.rightArm = -.7 - u * 1.9; p.rightElbow = -1.35 + drive * .85; p.rightSpread = -.35 - drive * .25;
      if (highKick) { const overhead = Math.sin(clamp(u / .56, 0, 1) * Math.PI); p.leftArm -= overhead * .8; p.rightArm -= overhead * .45; }
      if (highKick) { p.hipY += .17 * drive; p.hipZ = .12 * drive; }
      if (compact) { p.hipY -= .035; p.leftArm = -.9 + drive * .2; p.rightArm = -1.05 - drive * 1.55; }
      if (sidearm || submarine) {
        p.twist = -Math.sin(u * Math.PI) * (submarine ? 1.03 : .91);
        p.rightArm = mix(-.55, submarine ? .18 : -1.10, drive); p.rightSpread = mix(-.24, submarine ? -1.20 : -1.48, drive);
        p.rightElbow = mix(-1.15, -.22, drive); p.lean = drive * (submarine ? .95 : .21);
        p.hipY -= drive * (submarine ? .18 : .035); p.rightKnee += drive * (submarine ? .34 : .10);
        if (submarine) p.hipZ = -.05 * drive;
      }
      p.headPitch=-p.lean*.50;p.head=0;
      // Gather from the set before separating the hands; no first-frame snap.
      blendPitcherSet(p,1-smooth(u/.20),breath);
    } else if (release < 1.0) {
      const u = smooth(release / (compact ? .27 : .37)), recover = smooth((release - (compact ? .27 : .37)) / .55);
      // Every value at u=0 matches the final windup pose. The rear leg then
      // swings through as the glove tucks and the throwing arm crosses the body.
      p.rightArm=(submarine?.18:sidearm?-1.10:-2.60)+u*(sidearm||submarine?1.25:3.25);
      p.rightElbow=(sidearm||submarine?-.22:-.50)+u*.30;
      p.rightSpread=(submarine?-1.20:sidearm?-1.48:-.60)+u*(sidearm||submarine?1.35:.70);
      p.leftArm=-.70+u*.45;p.leftElbow=-.90-u*.20;p.leftSpread=-.33;
      p.lean=(submarine?.95:sidearm?.21:.23)+u*(submarine?-.28:sidearm?.17:.25);
      p.twist=u*(sidearm||submarine?.72:.46);
      p.rightHip=.10+Math.sin(u*Math.PI)*.65;p.rightKnee=.16+(submarine?.34:sidearm?.10:0)+Math.sin(u*Math.PI)*.62;
      p.leftHip=-liftHeight*.52+u*(liftHeight*.52-.25);p.leftKnee=.22+Math.sin(u*Math.PI)*.12;
      p.hipY=-.035+(highKick?.17:compact?-.035:submarine?-.18:sidearm?-.035:0)-Math.sin(u*Math.PI)*.025;
      p.hipZ=(highKick?.12:submarine?-.05:0)+Math.sin(u*Math.PI)*.045;
      p.roll=-.075*Math.sin(u*Math.PI);p.head=-u*.13;p.headPitch=-p.lean*.50;
      blendPitcherSet(p,recover,breath);
    }
  }
  if (role === 'pitcher' && phase === 'result' && state?.result?.kind === 'strikeout') {
    const age = state.phaseTime || 0, pump = smooth(age / .18) * (1 - smooth((age - .60) / .45));
    p.rightArm = -.12 - pump * 1.25; p.rightElbow = -.16 - pump * 1.25;
    p.twist = pump * .15; p.hipY += pump * .025; p.head = -.08 * pump;
  }
  if(role==='pitcher'&&phase==='ready'){
    const returning=presentationBallReturn(state);
    if(returning){
      const reach=smooth((returning.progress-.55)/.35)*(1-smooth((time-returning.catchAt)/Math.max(.01,state.cadence.resetUntil-returning.catchAt)));
      p.leftArm=mix(p.leftArm,-1.55,reach);p.leftElbow=mix(p.leftElbow,-.45,reach);p.headPitch=-.08*reach;
    }
  }
  if (role === 'batter') {
    battingMotion(p,state,actor,resolvePlayerStyle(actor),identity,presentationHand(state,role,actor),AIM_AREA);
    sampleBattingRoutine(state,actor,p);
    const hit = pitch?.hitByPitch, hitAge = hit ? time - hit.at : -1;
    if (hitAge >= 0 && !state?.swing) {
      const flinch = Math.sin(clamp(hitAge / .5, 0, 1) * Math.PI), settle = smooth(Math.min(hitAge, 1.1) / 1.1);
      p.hipY = -.045 + flinch * .045; p.hipZ = -.15 * flinch;p.boxStep=p.hipZ;p.frontLift=.12*flinch;
      p.twist = .10 + .72 * flinch + .18 * settle; p.lean = -.16 * flinch;
      p.leftHip = -.16 - .52 * flinch; p.leftKnee = .28 + .58 * flinch;
      p.leftArm = -1.05 - .20 * flinch; p.rightArm = -1.42 + .58 * flinch;
      p.rightElbow = -1.38 - .30 * flinch; p.head = 1.30 - .94 * flinch;
      p.bat = [-.66 + .65 * flinch, .26 * flinch, .43 + .20 * flinch];
    }
  }
  if (role === 'catcher' && !moving && phase !== 'live' && !(phase === 'result' && play)) {
    p.hipY = -.61; p.lean = .14; p.leftHip = p.rightHip = -1.85; p.leftKnee = p.rightKnee = 1.85;
    p.leftArm = -1.08; p.rightArm = -.8; p.leftElbow = -1.1; p.rightElbow = -1.3;
    p.leftSpread = .12; p.rightSpread = -.12;
    const returning=phase==='ready'?presentationBallReturn(state):null;
    if(returning){
      const c=state.cadence,u=clamp((time-c.startedAt)/(c.resetUntil-c.startedAt),0,1),weight=Math.sin(Math.PI*u);
      p.hipY+=weight*.22;p.leftHip+=weight*.50;p.rightHip+=weight*.50;p.leftKnee-=weight*.35;p.rightKnee-=weight*.35;
      p.rightArm=mix(p.rightArm,-2.25+returning.progress*1.5,weight);p.rightElbow=mix(p.rightElbow,-.38,weight);
      p.twist=weight*.17;p.lean-=weight*.10;
    }
    if(!returning && !state?.brawl) trackPitch(p,state,actor,breath);
    if (phase === 'result' && !play) {
      const rise = smooth((state.phaseTime || 0) / .48); p.hipY += rise * .12;
      p.leftArm = -.9; p.leftElbow = -1.5; p.twist = Math.sin((state.phaseTime || 0) * 3) * .06 * (1 - rise);
    }
  }
  if (play && actor.id === play.fielder && ['held', 'throw'].includes(play.stage)) {
    const thrown = play.stage === 'throw', age = thrown ? time - (play.throw?.startedAt ?? time - (play.throw?.elapsed || 0)) : time - (play.heldAt ?? time);
    if (play.throw?.kind !== 'carry') {
      const u = thrown ? clamp(age / .24, 0, 1) : clamp(age / .32, 0, 1);
      const settle=thrown?smooth((age-.28)/.50):0;
      p.hipY=mix(thrown?-.02:-.16*(1-u),p.hipY,settle);
      p.lean=mix(thrown?.25*Math.sin(u*Math.PI):.25*(1-u),p.lean,settle);
      p.twist=mix(thrown?-.32+u*.72:-u*.32,p.twist,settle);
      p.leftArm=mix(thrown?-.85+u*.5:-1.25,p.leftArm,settle);p.leftElbow=mix(-1.1,p.leftElbow,settle);
      p.rightArm=mix(thrown?-2.4+u*2.9:-.8-u*1.6,p.rightArm,settle);
      p.rightElbow=mix(thrown?-.45+u*.25:-1.25+u*.8,p.rightElbow,settle);
      p.hipZ+= (thrown?.085*Math.sin(u*Math.PI):-.025*u)*(1-settle);
      if(thrown){p.leftKnee=mix(.18,p.leftKnee,settle);p.rightKnee=mix(.38,p.rightKnee,settle);}
    }
  }
  if (role === 'runner' && !moving && (actor.leadDistance > .1 || actor.stealQueued || actor.tagQueued)) {
    p.hipY = -.16; p.lean = .20; p.leftHip = p.rightHip = -.35; p.leftKnee = p.rightKnee = .65;
    p.leftArm = -.43; p.rightArm = -.40; p.leftElbow = p.rightElbow = -.8; p.head = -.18;
    const rock=Math.sin(time*3.3+identity*.73);
    p.hipX=rock*.025;p.hipY+=Math.abs(rock)*.012;p.leftLegOut=.11;p.rightLegOut=-.11;
    p.leftKnee+=rock*.025;p.rightKnee-=rock*.025;p.headPitch=-.10;
  }
  if (!['batter','runner','umpire'].includes(role) && phase === 'live' && play?.stage === 'flight' && state?.ball?.visible) {
    const ball = state.ball, reach = clamp(1 - Math.hypot((actor.x||0)-ball.x,(actor.z||0)-ball.z)/2.1,0,1);
    if (reach > 0) {
      if (ball.y < .8) {
        p.hipY -= reach*.19; p.lean += reach*.27; p.leftArm = mix(p.leftArm,-.72,reach); p.leftElbow = mix(p.leftElbow,-.25,reach);
        p.leftKnee += reach*.32; p.rightKnee += reach*.15;p.leftLegOut+=reach*.08;p.rightLegOut-=reach*.08;
        p.rightArm=mix(p.rightArm,-.68,reach*.8);p.rightElbow=mix(p.rightElbow,-.28,reach*.8);
      } else {
        const high=clamp((ball.y-1.25)/1.1,0,1);
        p.leftArm = mix(p.leftArm,-1.75-high*1.06,reach); p.leftElbow = mix(p.leftElbow,-.62+high*.43,reach);
        p.leftSpread=mix(p.leftSpread,-.17,reach);p.rightArm=mix(p.rightArm,-.85,reach*.65);
        p.lean-=reach*high*.11;p.leftKnee+=reach*.10;
      }
    }
  }
  if (!['batter','umpire'].includes(role) && phase==='live' && state?.ball?.visible && Number.isFinite(actor.x) && Number.isFinite(actor.z) && !actor.retired) {
    const ball=state.ball,dx=actor.x-ball.x,dz=ball.z-actor.z,range=Math.hypot(dx,dz);
    const movingX=actor.x-(actor.prevX??actor.x),movingZ=actor.z-(actor.prevZ??actor.z);
    const bodyFacing=Number.isFinite(facing)?facing:moving?Math.atan2(-movingX,movingZ):Math.atan2(actor.x,-actor.z);
    const look=Math.atan2(Math.sin(Math.atan2(dx,dz)-bodyFacing),Math.cos(Math.atan2(dx,dz)-bodyFacing));
    const lookWeight=role==='runner'?.45:.82,handSign=presentationHand(state,role,actor)==='L'&&role!=='runner'?-1:1;
    p.head=mix(p.head,clamp(look,-.68,.68)*handSign-p.twist,lookWeight);
    p.headPitch=clamp(-Math.atan2(ball.y-1.60,Math.max(1,range))-p.lean*.60,-.56,.30);
  }
  if (!moving && !['batter','runner','umpire'].includes(role) && play?.stage === 'throw' && actor.id === play.receiver) {
    const receive = smooth((play.throw?.elapsed || 0) / Math.max(.001, play.throw?.duration || 1));
    p.leftArm = -.5 - receive * 1.1; p.leftElbow = -.7; p.lean = .12;
  }
  if (role === 'runner' && (actor.sliding || time < (actor.slideUntil ?? -1) || actor.retiredSlide > 0)) {
    const remaining=Math.abs((actor.slideBase ?? actor.targetBase)-actor.pathPosition);
    const drop=actor.retired ? actor.retiredSlide : Number.isFinite(actor.slideStartedAt)
      ? smooth((time-actor.slideStartedAt)/.13)*(Number.isFinite(actor.slideUntil)?1-smooth((time-actor.slideUntil+.24)/.24):1)
      : Number.isFinite(remaining)?smooth((.075-remaining)/.05):1;
    p.slide=drop;p.hipY=mix(p.hipY,-.56,drop);p.lean=mix(p.lean,-.95,drop);p.roll=mix(p.roll,.06,drop);
    p.leftHip=mix(p.leftHip,-.16,drop);p.rightHip=mix(p.rightHip,-.55,drop);
    p.leftKnee=mix(p.leftKnee,.06,drop);p.rightKnee=mix(p.rightKnee,1.25,drop);
    p.leftArm=mix(p.leftArm,.55,drop);p.rightArm=mix(p.rightArm,.65,drop);p.leftElbow=mix(p.leftElbow,-.6,drop);p.rightElbow=mix(p.rightElbow,-.6,drop);
    p.leftLegOut=mix(p.leftLegOut,.035,drop);p.rightLegOut=mix(p.rightLegOut,-.09,drop);
    p.leftLegTurn=mix(p.leftLegTurn,0,drop);p.rightLegTurn=mix(p.rightLegTurn,-.16,drop);p.headPitch=mix(p.headPitch,.32,drop);
  }
  if (role === 'runner' && actor.retired && !moving && !actor.retiredSlide) {
    const react=Math.sin(clamp(actor.retiredAge/.8,0,1)*Math.PI);
    p.lean=-.04*react;p.head=-.16*react;p.leftArm=-.12;p.rightArm=.08*react;
    p.leftElbow=-.32;p.rightElbow=-.35;p.twist=.10*react;
  }
  if (state?.brawl && ['brawl', 'result'].includes(phase) && ['catcher', 'umpire'].includes(role)) {
    p.hipY = -.025; p.lean = .04; p.leftHip = -.10; p.rightHip = .10; p.leftKnee = p.rightKnee = .18;
    const stop = ['separate', 'done'].includes(state.brawl.stage);
    p.leftArm = p.rightArm = stop ? -1.35 : -.35; p.leftSpread = stop ? -.65 : .15; p.rightSpread = stop ? .65 : -.15;
    p.leftElbow = p.rightElbow = stop ? -.35 : -.7;
  }
  // Presentation follows actual possession actions, including a missed scoop.
  const actionAge=time-(actor.actionStartedAt ?? -100), actionLive=actionAge>=0&&time<(actor.actionUntil ?? -1);
  if(actionLive && !['batter','runner','umpire'].includes(role)) {
    const duration=Math.max(.12,(actor.actionUntil??time)-(actor.actionStartedAt??time)),u=clamp(actionAge/duration,0,1),pulse=Math.sin(u*Math.PI);
    if(actor.action==='pickup'||actor.action==='bobble') {
      p.hipY-=.18*pulse;p.lean+=.38*pulse;p.leftKnee+=.40*pulse;p.rightKnee+=.32*pulse;
      p.leftArm=mix(p.leftArm,-.50,pulse);p.leftElbow=mix(p.leftElbow,-.18,pulse);
      p.rightArm=mix(p.rightArm,-.70,pulse);
      if(actor.action==='bobble'){p.twist+=Math.sin(u*TAU)*.20;p.head=mix(p.head,-.20,pulse);p.rightSpread+=pulse*.25;}
    } else if(actor.action==='receive') {
      const secure=smooth(u),give=Math.sin(Math.min(1,u*2)*Math.PI),weight=1-smooth((u-.65)/.35);
      p.leftArm=mix(p.leftArm,mix(-1.65,-.90,secure),weight);p.leftElbow=mix(p.leftElbow,mix(-.35,-1.45,secure),weight);
      p.lean=mix(p.lean,.10-.055*give,weight);p.twist=mix(p.twist,-.12*pulse,weight);
      p.rightArm=mix(p.rightArm,-.82,secure*weight);p.rightElbow=mix(p.rightElbow,-1.45,secure*weight);
      p.leftSpread=mix(p.leftSpread,-.19,secure*weight);p.rightSpread=mix(p.rightSpread,.19,secure*weight);
      p.hipZ-=.045*give;p.leftKnee+=.09*pulse;p.rightKnee+=.06*pulse;
    } else if(actor.action==='tag') {
      const reach=tagReach(state,actor),weight=reach?.weight??(smooth(u/.12)*(1-smooth((u-.75)/.25)));
      const crouch=weight*(reach&&!reach.low ? .62 : 1);
      p.hipY-=.32*crouch;p.lean=mix(p.lean,.68,crouch);p.hipZ+=.10*crouch;
      p.leftArm=mix(p.leftArm,-.72,weight);p.leftElbow=mix(p.leftElbow,-.12,weight);
      p.leftSpread=mix(p.leftSpread,-.28,weight);
      // The thighs inherit torso pitch. Counter it at the hips and put one
      // foot ahead of the other, so the fielder bends at the knees.
      const bend=Math.acos(clamp((.93+p.hipY-.12)/.83,.15,1));
      for(const leg of ['left','right']){
        const step=leg==='left'?-.31:.26;
        p[leg+'Hip']=mix(p[leg+'Hip'],-p.lean-bend+step,weight);
        p[leg+'Knee']=mix(p[leg+'Knee'],bend*2,weight);
      }
      p.rightArm=mix(p.rightArm,-.84,weight);p.rightElbow=mix(p.rightElbow,-1.48,weight);
      p.hipX-=.035*crouch;p.leftLegOut+=.08*crouch;
    }
  }
  // Only detached presentation actors receive this flag. A home-run state on
  // its own never changes a live fielder, runner, pitch, or batting-practice pose.
  if(['salute','point','teammates'].includes(actor.celebration)){
    const age=Math.max(0,actor.celebrationAge||0),weight=smooth(age/.22)*(1-smooth((age-2.5)/.5));
    const pulse=Math.sin(clamp((age-.2)/1.6,0,1)*Math.PI),lead=actor.celebrationLead!==false;
    const pose={hipY:-.025,hipX:0,hipZ:0,lean:0,roll:0,twist:0,head:0,leftHip:-.08,rightHip:.04,leftKnee:.18,rightKnee:.18,
      leftArm:-.18,rightArm:-.18,leftElbow:-.6,rightElbow:-.6,leftSpread:.1,rightSpread:-.1};
    if(actor.celebration==='salute'){
      pose.rightArm=-1.75;pose.rightElbow=-1.50;pose.rightSpread=.50;pose.head=-.15;
      pose.hipX=-.035;pose.twist=.12;pose.leftArm=-.30;pose.leftElbow=-.9;
    }else if(actor.celebration==='point'){
      pose.rightArm=-2.75;pose.rightElbow=-.10;pose.rightSpread=-.24;pose.head=.16;
      pose.lean=-.045;pose.twist=.18;pose.hipX=-.04;pose.leftArm=-.50;pose.leftElbow=-1.2;
    }else{
      pose.leftArm=lead?-2.05:-1.65;pose.rightArm=lead?-1.65:-2.05;
      pose.leftElbow=pose.rightElbow=-.42;pose.leftSpread=-.30;pose.rightSpread=.30;
      pose.hipY+=.045*pulse;pose.leftKnee=.14+.14*(1-pulse);pose.rightKnee=.22;
      pose.twist=(lead?1:-1)*.22;pose.head=(lead?-1:1)*.22;pose.hipX=(lead?-1:1)*.035;
    }
    for(const key of Object.keys(pose))p[key]=mix(p[key],pose[key],weight);
    p.batVisible=false;p.slide=0;p.stride=0;
  }
  if(actor.appearance?.wheelchair || (role==='pitcher' && pitch?.delivery==='seated')) {
    p.hipY=-.35;p.leftHip=p.rightHip=-Math.PI/2;p.leftKnee=p.rightKnee=Math.PI/2;
    p.roll*=.18;p.stride=0;p.lean=clamp(p.lean,-.12,.30);
    p.leftLegOut=.035;p.rightLegOut=-.035;p.leftLegTurn=p.rightLegTurn=0;
    if(moving){const push=Math.sin(time*8);p.leftArm=p.rightArm=.20+push*.38;p.leftElbow=p.rightElbow=-.45-push*.25;p.twist=0;}
  }
  return presentationHand(state, role, actor) === 'L' && role !== 'runner' ? mirrorMotion(p) : p;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return { canvas, ctx, texture };
}

function fieldTexture(parkId = 'harbor') {
  return canvasTexture(2048, 2048, (c, w) => {
    const park = getPark(parkId), palette = park.palette;
    const scale = w / 360, px = x => (180 - x) * scale, pz = z => (z + 135) * scale;
    const path=(points,color)=>{
      c.beginPath();points.forEach(([x,z],i)=>i?c.lineTo(px(x),pz(z)):c.moveTo(px(x),pz(z)));
      c.closePath();c.fillStyle=color;c.fill();
    };
    paintDiamond(parkId,path,(x,z,r,color)=>{
      c.beginPath();c.arc(px(x),pz(z),r*scale,0,TAU);c.fillStyle=color;c.fill();
    },(x,z,q,r,width,tint)=>{
      c.beginPath();c.moveTo(px(x),pz(z));c.lineTo(px(q),pz(r));
      c.strokeStyle=tint;c.lineWidth=width*scale;c.stroke();
    });
    // Deterministic subtle grain, generated once. It never swims with the camera.
    let seed = 38721;
    for (let i = 0; i < 28000; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const x = (seed >>> 12) % w;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const y = (seed >>> 12) % w;
      c.fillStyle = i & 1 ? 'rgba(0,0,0,.028)' : 'rgba(255,255,230,.025)'; c.fillRect(x, y, 2, 2);
    }
    if (park.neighborhood) {
      // Irregular worn patches stay painted into the static grass texture.
      for (let i = 0; i < 65; i++) {
        const angle = -.70 + (i * .6180339 % 1) * 1.4, r = 41 + (i * 17 % 43);
        c.fillStyle = park.style === 'sandlot' ? 'rgba(190,164,112,.42)' : 'rgba(168,146,83,.13)';
        c.beginPath(); c.ellipse(px(Math.sin(angle)*r),pz(Math.cos(angle)*r),(1+i%4)*scale,(.6+i%3)*scale,i*.7,0,TAU);c.fill();
      }
    }
  }).texture;
}

export class BallparkRenderer {
  constructor(canvas, { onContextLost = () => {} } = {}) {
    this.canvas = canvas; this.width = this.height = 0; this.quality = 'auto';
    this.touch = matchMedia('(pointer:coarse)').matches; this.frameAverage = 1 / 60;
    this.adaptiveScale = 1; this.frameCount = 0; this.menuTime = 0; this.lastTick = -1;
    this.models = new Map(); this.runnerModels = []; this.lastBoard = ''; this.wasMenu = true;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x172c43);
    // The scene itself never moves. Static park branches can then keep their
    // world matrices instead of recomputing them with every animated player.
    this.scene.matrixAutoUpdate = false; this.scene.updateMatrixWorld(true);
    this.scene.fog = new THREE.Fog(0x354251, 215, 480);
    this.camera = new THREE.PerspectiveCamera(51, 1, .075, 700);
    this.camera.position.set(82, 53, -31); this.look = V(0, 3, 38);
    this.targetCamera = V(); this.targetLook = V(); this.scratch = V();
    this.geometries = { box: new THREE.BoxGeometry(1, 1, 1),
      sphere: new THREE.SphereGeometry(1, 10, 8), cylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
      plane: new THREE.PlaneGeometry(1, 1), disc: new THREE.CircleGeometry(1, 24) };
    this.materials = new Map();
    this.scene.add(new THREE.HemisphereLight(0xd4e3f0, 0x283b2c, 1.9));
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.2); sun.position.set(-60, 75, -20); this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xc7dcfa, 1.15); fill.position.set(30, 45, 70); this.scene.add(fill);
    this.parkId = 'harbor'; this.buildSky(); this.buildParkScene(); this.buildActors(); this.buildGuides(); this.buildEffects();
    this.onLost = event => { event.preventDefault(); this.contextLost = true; onContextLost(); };
    this.onRestored = () => { this.contextLost = false; this.resize(true); };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    this.sizeDirty = true;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => { this.sizeDirty = true; });
      this.resizeObserver.observe(canvas);
    }
    this.resize();
  }

  // Static park resources have their own lifetime. Actors and the simulation
  // remain intact when the menu changes venues or an online snapshot arrives.
  buildParkScene() {
    const previous = new Set(this.scene.children);this.videoBoard=null;
    this.wallMeshes = []; this.lastBoard = ''; this.crowd = null; this.crowdHeads = null; this.crowdSeats = null;
    const palette = getPark(this.parkId).palette;
    if(this.skyMaterial) { this.skyMaterial.uniforms.top.value.set(palette?.sky || '#101e36'); this.skyMaterial.uniforms.horizon.value.set(palette?.horizon || '#b89086'); }
    if(this.sunDisc)this.sunDisc.visible=['harbor','mesa','sandlot','tidewater'].includes(this.parkId);
    if(this.scene.fog){this.scene.fog.color.set(palette?.horizon||'#41546a');this.scene.fog.near=145;this.scene.fog.far=365;}
    if(this.skyline) this.skyline.visible = this.parkId === 'fenway';
    this.buildField(); this.buildStadium(); this.buildParkDetails(); this.buildExteriorProps();
    this.buildParkScenery();
    addParkSurfaces(this.scene,this.parkId,this.scenery,this.exteriorProps);
    const group = new THREE.Group(); group.name = `park:${this.parkId}`;
    for (const child of [...this.scene.children]) if (!previous.has(child)) group.add(child);
    this.scene.add(group); this.parkGroup = group;
    group.updateMatrixWorld(true);
    group.traverse(object => { object.matrixAutoUpdate = false; });
    group.matrixWorldAutoUpdate = false;
  }
  releasePark() {
    if (!this.parkGroup) return;
    const sharedGeometry = new Set(Object.values(this.geometries));
    const sharedMaterials = new Set(this.materials.values());
    const geometries = new Set(), materials = new Set(), textures = new Set();
    this.parkGroup.traverse(o => {
      if (o.geometry && !sharedGeometry.has(o.geometry)) geometries.add(o.geometry);
      for (const material of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        if (!sharedMaterials.has(material)) { materials.add(material); if (material.map) textures.add(material.map); }
      }
    });
    this.scene.remove(this.parkGroup);
    this.parkGroup.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    this.parkGroup = null; this.sceneryLayers = []; this.scenery = null;
  }
  setPark(id) {
    const parkId = resolveParkId(id);
    if (parkId === this.parkId) return false;
    this.releasePark(); this.parkId = parkId; this.buildParkScene(); return true;
  }
  parkRadius(angle) { return fieldRadius(angle, this.parkId); }
  standBase(angle) {
    return ['fenway','wrigley'].includes(this.parkId) && Math.abs(angle) <= Math.PI / 4 ? fenceHeight(-angle, this.parkId) + .25 : 1.6;
  }
  standRows(angle) {
    if(this.parkId==='shea')return 0; // Shea's four complete decks come from shared scenery.
    if(getPark(this.parkId).stadium?.openOutfield && Math.abs(angle)<=Math.PI/4+.02)return 0;
    return this.parkId === 'fenway' && angle >= 8 * Math.PI / 180 && angle <= Math.PI / 4 ? 3 : 12;
  }
  crowdAngle(index) {
    const fraction=index*.61803398875%1;
    if(!getPark(this.parkId).stadium?.openOutfield)return -Math.PI+fraction*TAU;
    const angle=Math.PI/4+.04+fraction*(TAU-Math.PI/2-.08);
    return angle>Math.PI?angle-TAU:angle;
  }
  crowdPosition(index) {
    if(this.parkId==='shea'){
      const p=sheaSpectator(index);
      return {x:-p.x,y:p.y,z:p.z,angle:-p.angle,seatColor:p.seatColor};
    }
    if(this.parkId==='yankee'&&index%3===1){
      const p=yankeeSpectator(Math.floor(index/3));
      return {x:-p.x,y:p.y,z:p.z,angle:-p.angle};
    }
    const angle=this.crowdAngle(index);
    if(Math.abs(angle)<=Math.PI/4){const seat=outfieldSeatPosition(this.parkId,index);if(seat)return {...seat,x:-seat.x,angle:-seat.angle};}
    const row=(index*7)%this.standRows(angle),r=this.standRadius(angle)+row*1.15+.52;
    return {x:Math.sin(angle)*r,y:this.standBase(angle)+.45+row*.58,z:Math.cos(angle)*r,angle};
  }

  material(color, options = {}) {
    const key = `${color}:${JSON.stringify(options)}`;
    if (!this.materials.has(key)) this.materials.set(key, new THREE.MeshLambertMaterial({ color, ...options }));
    return this.materials.get(key);
  }
  mesh(type, color, x, y, z, sx = 1, sy = 1, sz = 1, parent = this.scene, options = {}) {
    const m = new THREE.Mesh(this.geometries[type], this.material(color, options));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
  }
  box(color, x, y, z, sx, sy, sz, parent) { return this.mesh('box', color, x, y, z, sx, sy, sz, parent); }
  segment(a, b, radius, color, parent = this.scene) {
    const delta = b.clone().sub(a), length = delta.length();
    const m = this.mesh('cylinder', color, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2,
      radius, length, radius, parent);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize()); return m;
  }

  buildSky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(540, 20, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color('#101e36') }, horizon: { value: new THREE.Color('#b89086') } },
      vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 top;uniform vec3 horizon;
        void main(){
          vec3 v=normalize(p);
          float t=smoothstep(-.065,.43,v.y);
          gl_FragColor=vec4(mix(horizon,top,t),1.);
          #include <colorspace_fragment>
        }`
    }));
    this.skyMaterial = sky.material;this.sky=sky;sky.frustumCulled=false;
    this.scene.add(sky);
    const sun = new THREE.Mesh(this.geometries.sphere, new THREE.MeshBasicMaterial({ color: 0xffd2a0 }));
    sun.position.set(-205, 12, 255); sun.scale.setScalar(9); this.scene.add(sun);this.sunDisc=sun;
    // A quiet industrial skyline gives this original ballpark a local identity.
    this.skyline = new THREE.Group(); this.scene.add(this.skyline);
    for (let i = 0; i < 33; i++) {
      const x = -235 + i * 14, h = 9 + ((i * 29) % 33), z = 180 + (i % 5) * 10;
      this.box(i % 3 ? 0x2f414e : 0x3b4a54, x, h / 2, z, 11 + (i % 4) * 2, h, 15,this.skyline);
      if (i % 4 === 0) this.box(0x2d464b, x + 2, h + 4, z, 2, 8, 2,this.skyline);
    }
  }

  buildField() {
    const field = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), new THREE.MeshLambertMaterial({ map: fieldTexture(this.parkId) }));
    field.rotation.x = -Math.PI / 2; field.position.set(0, -.025, 45); this.scene.add(field);
    const mound=new THREE.Mesh(new THREE.CylinderGeometry(.96,2.79,.24,36),this.material(soil(this.parkId)));
    mound.position.set(0,.095,18.44);this.scene.add(mound);
    const dirt=canvasTexture(512,512,(ctx,w)=>plateDirt(ctx,w,this.parkId)).texture;
    const boxes=new THREE.Mesh(new THREE.PlaneGeometry(4,4),new THREE.MeshLambertMaterial({map:dirt}));
    boxes.rotation.x=-Math.PI/2;boxes.position.y=-.006;this.scene.add(boxes);
    // The field map is coarse at shoe level. A narrow strip continues the
    // batter's-box chalk through the infield with a crisp edge.
    for(const side of [-1,1]){
      const end=fieldRadius(side*Math.PI/4,this.parkId)/Math.SQRT2;
      const stripe=new THREE.Mesh(new THREE.PlaneGeometry(.105,Math.hypot(end-1.13,end-.935)),this.material('#fff9e4'));
      stripe.rotation.order='YXZ';stripe.rotation.x=-Math.PI/2;
      stripe.rotation.y=Math.atan2(-side*(end-1.13),end-.935);
      stripe.position.set(-side*(end+1.13)/2,-.004,(end+.895)/2);this.scene.add(stripe);
    }
    this.box(COLORS.chalk, 0, .235, 18.44, .61, .035, .15);
    for (const p of [[19.4, 19.4], [0, 38.8], [-19.4, 19.4]]) {
      const base = this.box(COLORS.chalk, p[0], .07, p[1], .46, .14, .46); base.rotation.y = Math.PI / 4;
    }
    const homeShape=new THREE.Shape(PLATE.map(([x,z])=>new THREE.Vector2(-x,-z)));
    const plate=new THREE.Mesh(new THREE.ShapeGeometry(homeShape),this.material('#fffae9'));
    plate.rotation.x=-Math.PI/2;plate.position.y=.012;this.scene.add(plate);
    const lip=new THREE.Mesh(plate.geometry,this.material('#5d3926'));
    lip.rotation.x=-Math.PI/2;lip.scale.set(1.10,1.1,1);lip.position.y=.006;this.scene.add(lip);
    // Vertices and heights come directly from physics. Only scene x is
    // mirrored, matching the players and ball in this renderer.
    this.wallMeshes ||= [];
    for (const [i, data] of getWallSegments(this.parkId).entries()) {
      const p = V(-data.a.x, 0, data.a.z), q = V(-data.b.x, 0, data.b.z);
      const outward = V(-data.normal.x, 0, data.normal.z), thickness = .6;
      const middle = p.clone().add(q).multiplyScalar(.5).addScaledVector(outward, thickness / 2);
      const wall = this.box(data.zone === 'monster' ? 0x235647 : getPark(this.parkId).palette?.wall || (i % 2 ? 0x204b3d : 0x244f40),
        middle.x, data.height / 2, middle.z, p.distanceTo(q), data.height, thickness);
      wall.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x);
      wall.userData.wallSegment = data; this.wallMeshes.push(wall);
      this.segment(p.clone().setY(data.height + .035), q.clone().setY(data.height + .035), .065, 0xd3ab62);
    }
    for (const sign of [-1, 1]) {
      const a = sign * Math.PI / 4, r = this.parkRadius(a), x = -Math.sin(a) * r, z = Math.cos(a) * r;
      const poleHeight = this.parkId === 'fenway' ? (sign < 0 ? 23 : 18) : 16.4;
      this.mesh('cylinder', getPark(this.parkId).stadium?.foulPole || 0xe0bd43, x, poleHeight / 2, z, .16, poleHeight, .16);
      for (let i = 0; i < 9; i++) this.box(getPark(this.parkId).stadium?.foulPole || 0xd2b14a, x + sign * .65, poleHeight - 8.1 + i * .9, z, 1.2, .04, .06);
      // Dugout walls and benches sit beyond the chalk, clear of live plays.
      const d = new THREE.Group(); d.position.set(sign * 28, 0, 13); d.rotation.y = sign * .66; this.scene.add(d);
      this.box(0x294b40, 0, 1.0, 0, 16, 2, .4, d);
      this.box(0x1e3832, 0, 2.1, -1.5, 16.5, .2, 3.5, d);
      this.box(0x8c7652, 0, .5, -.7, 14, .18, .5, d);
    }
  }

  standRadius(a) {
    const t = Math.abs(a);
    if (t <= Math.PI / 4) return this.parkRadius(-a) + 5;
    const corner = this.parkId !== 'harbor' ? this.parkRadius(-Math.sign(a) * Math.PI / 4) + 5 : 110;
    return mix(corner, this.parkId !== 'harbor' ? 31 : 36, clamp((t - Math.PI / 4) / (Math.PI * .53), 0, 1));
  }

  buildStadium() {
    const park=getPark(this.parkId),stadium=park.stadium;
    if(park.neighborhood) { this.buildNeighborhood(); return; }
    const sharedOutfield=getOutfieldStandSurfaces(this.parkId).length>0;
    const positions = [], colors = [];
    const vertex = (x, y, z, color) => { positions.push(x, y, z); colors.push(color.r, color.g, color.b); };
    const quad = (p, q, r, s, color) => { [p, q, r, p, r, s].forEach(v => vertex(...v, color)); };
    for (let seg = 0; seg < 100; seg++) {
      let a = -Math.PI + seg / 100 * TAU, b = -Math.PI + (seg + 1) / 100 * TAU;
      if(sharedOutfield){
        const edge=Math.PI/4;if(a>=-edge&&b<=edge)continue;
        if(a<-edge&&b>-edge)b=-edge;else if(a<edge&&b>edge)a=edge;
      }
      for (let row = 0; row < this.standRows((a + b) / 2); row++) {
        const r0 = this.standRadius(a) + row * 1.15, r1 = this.standRadius(b) + row * 1.15;
        const y = this.standBase((a + b) / 2) + row * .58;
        const color = new THREE.Color(stadium?.rowColors?.[Math.min(stadium.rowColors.length-1,Math.floor(row/3))] || (row % 3 ? 0x3b514b : 0x536258));
        quad([Math.sin(a) * r0, y, Math.cos(a) * r0], [Math.sin(b) * r1, y, Math.cos(b) * r1],
          [Math.sin(b) * (r1 + 1.15), y, Math.cos(b) * (r1 + 1.15)], [Math.sin(a) * (r0 + 1.15), y, Math.cos(a) * (r0 + 1.15)], color);
        quad([Math.sin(a) * r0, y - .58, Math.cos(a) * r0], [Math.sin(b) * r1, y - .58, Math.cos(b) * r1],
          [Math.sin(b) * r1, y, Math.cos(b) * r1], [Math.sin(a) * r0, y, Math.cos(a) * r0], color);
      }
    }
    if(positions.length){
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geo.computeVertexNormals();
      this.scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    }
    // One instanced draw for a crowd: no individual spectator update loops.
    const count = 2300, crowd = new THREE.InstancedMesh(this.geometries.box, new THREE.MeshLambertMaterial(), count);
    const dummy = new THREE.Object3D(), palette = [0xb8ab93, 0x233c4b, 0x9c4944, 0xd1bd96, 0x55717a, 0x57705a];
    for (let i = 0; i < count; i++) {
      const p=this.crowdPosition(i);
      dummy.position.set(p.x,p.y,p.z);
      dummy.scale.set(.44, .64 + (i % 3) * .07, .38); dummy.rotation.set(0, p.angle, 0); dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix); crowd.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    }
    this.scene.add(crowd); this.crowd = crowd;
    for (const [x, z] of stadium?.lights===false?[]:['fenway','wrigley'].includes(this.parkId)?[[-69,-12],[69,-12]]:[[-93, 87], [93, 87], [-69, -12], [69, -12]]) {
      this.mesh('cylinder', 0x5f6964, x, 18, z, .36, 36, .36);
      this.box(0x465657, x, 35.8, z, 8.0, 3.2, .5);
      const lamps = new THREE.MeshBasicMaterial({ color: 0xfff1ca });
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(this.geometries.box, lamps); m.scale.set(.9, .8, .13);
        m.position.set(x - 3 + (i % 5) * 1.5, 35.15 + Math.floor(i / 5) * 1.3, z - .4); this.scene.add(m);
      }
      const glow = canvasTexture(64, 64, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 1, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(255,236,177,.32)'); g.addColorStop(1, 'rgba(255,236,177,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w);
      }).texture;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.position.set(x, 35.8, z - .5); sprite.scale.set(19, 13, 1); this.scene.add(sprite);
    }
    this.videoBoard=null;this.board = canvasTexture(1024, 400, () => {});
    if (this.parkId === 'fenway') {
      const monster = getWallSegments(this.parkId)[0], t = .46;
      const x = mix(monster.a.x, monster.b.x, t) - monster.normal.x * .10;
      const z = mix(monster.a.z, monster.b.z, t) - monster.normal.z * .10;
      const angle = Math.atan2(monster.normal.x, -monster.normal.z);
      const frame = this.box(0x173e32, -x, 3.15, z, 26.5, 5.1, .14); frame.rotation.y = angle;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.7), new THREE.MeshBasicMaterial({ map: this.board.texture }));
      screen.position.set(-x + monster.normal.x * .10, 3.15, z - monster.normal.z * .10); screen.rotation.y = angle; this.scene.add(screen);
      this.boardScreen = screen;
      this.buildFenwayDetails();
      const panel=rightCenterBoard(getParkScenery(this.parkId,'low'));
      if(panel){
        this.videoBoard=canvasTexture(1024,400,()=>{});
        const video=new THREE.Mesh(new THREE.PlaneGeometry(panel.width,panel.height),new THREE.MeshBasicMaterial({map:this.videoBoard.texture,toneMapped:false}));
        video.position.set(-panel.x,panel.y,panel.z);video.rotation.y=Math.PI;this.scene.add(video);
      }
    } else if(stadium?.board) {
      // Backing is an exterior collision prop. The screen follows its front
      // face rather than inserting a generic scoreboard into deep center.
      const b=stadium.board;
      const screen=new THREE.Mesh(new THREE.PlaneGeometry(b.width-1.4,b.height-1.4),new THREE.MeshBasicMaterial({map:this.board.texture}));
      screen.position.set(-b.x,b.y,b.z-b.depth/2-.05);screen.rotation.y=Math.PI;this.scene.add(screen);this.boardScreen=screen;
    } else {
      // The board backing and supports are shared exterior collision solids.
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(28.7, 11.2), new THREE.MeshBasicMaterial({ map: this.board.texture }));
      screen.position.set(0, 12, 120.95); screen.rotation.y = Math.PI; this.scene.add(screen); this.boardScreen = screen;
      // Wrigley's stepped manual-board crown supplies its own fitted header.
      if (this.parkId !== 'wrigley') this.sign(getPark(this.parkId).shortName, 0, 21.1, 122, 32, 3.2, '#e5d6af', '#223e35');
      if(this.parkId!=='wrigley')this.sign('EST. 2003', 43, 4.6, 105, 13, 2.8, '#e8d8ae', '#264b3c', .45);
      if(this.parkId!=='wrigley')this.sign('DFE SPORTS', -43, 4.6, 105, 17, 2.8, '#d8cfb3', '#264b3c', -.45);
    }
    if(this.parkId==='wrigley') this.buildIvyDetails();
    this.boardScreen.material.toneMapped=false;this.updateBoard(null);
    for (let i = 0; i < (stadium||['wrigley','fenway'].includes(this.parkId)?0:3); i++) {
      const x = -23 + i * 23;
      this.mesh('cylinder', 0xc4c8bc, x, 20, 139, .09, 15, .09);
      this.box([0xac4940, 0xe9dfc2, 0x254b69][i], x + 1.8, 26, 139, 3.5, 1.9, .04);
    }
  }

  buildFenwayDetails() {
    const rigid = new THREE.Group(); this.scene.add(rigid);
    const walls = getWallSegments(this.parkId), monster = walls[0];
    const world = (wall, t, y, offset = 0) => V(-(mix(wall.a.x, wall.b.x, t) + wall.normal.x * offset), y,
      mix(wall.a.z, wall.b.z, t) + wall.normal.z * offset);
    // Vertical steel panel seams, the narrow ledge, and seats above the Monster.
    for (let i = 0; i <= 25; i++) this.segment(world(monster, i / 25, .1, -.035), world(monster, i / 25, monster.height - .06, -.035), .018, 0x173e34, rigid);
    for (const y of [6.1, 9.65]) this.segment(world(monster, 0, y, -.04), world(monster, 1, y, -.04), .028, 0x326a55, rigid);
    this.segment(world(monster, 0, monster.height + .5, 1.6), world(monster, 1, monster.height + .5, 1.6), .055, 0x9ca991, rigid);
    for (let i = 0; i <= 22; i++) this.segment(world(monster, i / 22, monster.height, 1.6), world(monster, i / 22, monster.height + .6, 1.6), .035, 0x7d927e, rigid);
    // Low brick rooftops sit beyond left field, outside the playable boundary.
    for (let i = 0; i < 5; i++) {
      const p = world(monster, .10 + i * .18, 0, 17), h = 8.4 + (i % 2) * 2.1;
      for (let j = 0; j < 3; j++) this.box(0x263a32, p.x - 4 + j * 4, h - 2.5, p.z - 5.6, 1.2, 1.8, .12, rigid);
    }
    // Separate bullpen lanes are behind the right-center field fence.
    for (const [i, wall] of walls.filter(w => w.zone === 'bullpen').entries()) {
      const a = world(wall, .10, .04, 1.3), b = world(wall, .90, .04, 1.3), c = world(wall, .90, .04, 5.4), d = world(wall, .10, .04, 5.4);
      const geo = new THREE.BufferGeometry().setFromPoints([a,b,c,a,c,d]); geo.computeVertexNormals();
      this.scene.add(new THREE.Mesh(geo, this.material(0xa58a65, { side: THREE.DoubleSide })));
      for (const [p,q] of [[a,b],[b,c],[c,d],[d,a]]) this.segment(p.clone().setY(1.55),q.clone().setY(1.55),.04,0x7a9a7f,rigid);
      for (const t of [.14,.86]) { const p = world(wall,t,.14,3.3); this.mesh('cylinder',0xb79266,p.x,p.y,p.z,.80,.15,.80,rigid); }
      const bench = world(wall,.5,.55,5.0); this.box(0x244a3a,bench.x,bench.y,bench.z,5,.17,.55,rigid);
    }
    this.batchWorld(rigid);
    for (const marker of getPark(this.parkId).dimensions) {
      const wall = walls.find(w => marker.angle <= Math.atan2(w.b.x,w.b.z) + 1e-7) || walls.at(-1);
      const r = this.parkRadius(marker.angle), x = Math.sin(marker.angle)*r - wall.normal.x*.12, z = Math.cos(marker.angle)*r - wall.normal.z*.12;
      const angle = Math.atan2(wall.normal.x,-wall.normal.z) - Math.PI;
      // Keep signs fully on the wall at the short right-field corner.
      this.sign(String(marker.feet),-x,Math.min(wall.height*.55,2.0),z,marker.feet===310?4.4:3.6,Math.min(1.2,wall.height*.66),'#ede8ce','#235345',angle);
    }
    const p = world(monster,.73,8.2,-.10), angle = Math.atan2(monster.normal.x,-monster.normal.z)-Math.PI;
    this.sign('FENWAY PARK',p.x,p.y,p.z,19,2.0,'#e1dfbc','#235647',angle);
  }

  buildIvyDetails() {
    const rigid=new THREE.Group(); this.scene.add(rigid);
    // Ground cover is a single ivy map, with irregular overhanging clumps
    // rather than a row of identical full-height ovals along the wall.
    for(const wall of getWallSegments(this.parkId)){
      for(let i=0;i<Math.ceil(wall.length/1.7);i++){
        const t=(i+.4)/Math.ceil(wall.length/1.7),x=-mix(wall.a.x,wall.b.x,t)+wall.normal.x*.075,z=mix(wall.a.z,wall.b.z,t)-wall.normal.z*.075;
        const bush=this.mesh('sphere',i%3?0x346729:0x507e32,x,.3+(i*1.31%2.85),z,.24+i%5*.062,.15+i%4*.08,.13,rigid);
        bush.rotation.y=Math.atan2(wall.normal.x,-wall.normal.z);
      }
    }
    for(const side of[-1,1])for(let i=0;i<5;i++) {
      const x=side*(42+i*12),z=125-i*8,h=8+(i%3)*1.3;
      for(let col=0;col<3;col++)this.box(0x304544,x-3+col*3,h-2.1,z-6.05,1.2,1.7,.08,rigid);
    }
    this.batchWorld(rigid);
    for(const marker of getPark(this.parkId).dimensions){
      const walls=getWallSegments(this.parkId),wall=walls.find(w=>marker.angle<=Math.atan2(w.b.x,w.b.z)+1e-7)||walls.at(-1),r=this.parkRadius(marker.angle);
      this.sign(String(marker.feet),-Math.sin(marker.angle)*r+wall.normal.x*.25,1.3,Math.cos(marker.angle)*r-wall.normal.z*.25,3.8,1.1,'#efe6b8','#2a5235',Math.atan2(wall.normal.x,-wall.normal.z)-Math.PI);
    }
  }

  buildNeighborhood() {
    const park=getPark(this.parkId),rigid=new THREE.Group();this.scene.add(rigid);
    const fence=getWallSegments(this.parkId);
    for(const wall of fence) {
      const count=Math.ceil(wall.length/(park.style==='backyard'?.8:4));
      for(let i=0;i<=count;i++){
        const t=i/count,x=-mix(wall.a.x,wall.b.x,t),z=mix(wall.a.z,wall.b.z,t);
        this.box(park.style==='backyard'?0xc2af86:0x899285,x,wall.height/2+.1,z,.10,wall.height+.3,.12,rigid);
      }
      if(park.style==='schoolyard'&&wall.height>3)for(let y=.5;y<wall.height;y+=.5){
        this.segment(V(-wall.a.x,y,wall.a.z-.05),V(-wall.b.x,y,wall.b.z-.05),.022,0xc79577,rigid);
      }
    }
    // A few portable bleachers retain an intimate scale, clear of all basepaths.
    for(const side of[-1,1])for(let row=0;row<3;row++){
      this.box(0x879789,side*(39+row),.55+row*.48,4,1.1,.15,9,rigid);
      for(const z of[1,7])this.box(0x64746c,side*(39+row),(.55+row*.48)/2,z,.15,.55+row*.48,.15,rigid);
    }
    if(park.style==='backyard') {
      for(let i=0;i<5;i++){
        // Match the engine-space house row used by the shared facade details
        // and the compatibility picture, reflecting x exactly once here.
        const x=70-i*34,z=108+(i%2)*9,h=5+(i%2)*1.7;
        for(const dx of[-6,6])this.box(0x4c6268,x+dx,3,z-6.6,2.4,2.1,.12,rigid);
      }
      // Shed and clothesline beyond the short fence.
      for(const x of[-72,-57])this.box(0x8c8d78,x,2.5,90,.12,5,.12,rigid);
      this.segment(V(-72,4.4,90),V(-57,4.4,90),.025,0xd0c7ad,rigid);
      for(let i=0;i<5;i++)this.box([0xd5c18e,0x7393a3,0xab6657][i%3],-70+i*2.6,3.6,90,.95,1.6,.035,rigid);
    } else if(park.style==='sandlot') {
      for(let i=0;i<4;i++)this.box(0x4c5b57,-70+i*10,5,109.9,6,8,.15,rigid);
      for(const z of[125,130])this.box(0x4d5148,25,.15,z,105,.16,.16,rigid);
      for(let x=-27;x<78;x+=2)this.box(0x776957,x,.08,127.5,.35,.15,7,rigid);
      for(let i=0;i<3;i++){
        const x=-15+i*31;
        for(const dx of[-9,9])for(const dz of[-2.8,2.8])this.mesh('sphere',0x343c38,x+dx,.8,127.5+dz,.85,.85,.30,rigid);
      }
      for(let i=0;i<7;i++)this.box(0x7c805d,60+i*2.3,.6,56+i*.6,1.6,1.2,1.3,rigid);
    } else {
      for(let i=0;i<12;i++)for(const y of[4,9])this.box(0x547277,-10+i*5.6,y,104.9,2.5,2.7,.15,rigid);
      this.box(0x696f6b,-63,.025,45,25,.05,32,rigid);
      for(const z of[33,57]){this.mesh('cylinder',0x84938b,-63,2.3,z,.1,4.6,.1,rigid);this.box(0xd2d4ba,-63,4.3,z,2.8,1.8,.12,rigid);this.box(0xa65c3d,-63,3.7,z-.5,.9,.07,.8,rigid);}
      for(const x of[62,75])this.mesh('cylinder',0x5b7974,x,2.1,68,.13,4.2,.13,rigid);
      this.box(0x607e75,68.5,4.2,68,13.4,.16,.16,rigid);
      for(const x of[65,71]){this.box(0x867451,x,1.1,68,2,.15,.7,rigid);for(const dx of[-.8,.8])this.box(0x9aab9e,x+dx,2.65,68,.035,3.1,.035,rigid);}
    }
    const z=fieldRadius(0,this.parkId)+7;
    // Neighborhood buildings, trees and board now come from shared solids.
    this.batchWorld(rigid);
    this.board=canvasTexture(1024,400,()=>{});
    const screen=new THREE.Mesh(new THREE.PlaneGeometry(16,5.4),new THREE.MeshBasicMaterial({map:this.board.texture}));
    screen.position.set(0,6.2,z-.3);screen.rotation.y=Math.PI;this.scene.add(screen);this.boardScreen=screen;
    this.sign(park.shortName,0,10.4,z,20,2.2,'#f0e6c5',park.style==='schoolyard'?'#804d39':'#324c3e');
    this.boardScreen.material.toneMapped=false;this.updateBoard(null);
  }

  batchWorld(group) {
    group.updateMatrixWorld(true);
    const positions = [], normals = [], colors = [];
    group.traverse(part => {
      if (!part.isMesh) return;
      const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
      geo.applyMatrix4(part.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      positions.push(...geo.attributes.position.array); normals.push(...geo.attributes.normal.array);
      for (let i = 0; i < geo.attributes.position.count; i++) colors.push(part.material.color.r, part.material.color.g, part.material.color.b);
      geo.dispose();
    });
    this.scene.remove(group);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.scene.add(mesh); return mesh;
  }

  buildExteriorProps() {
    const rigid = new THREE.Group(); this.scene.add(rigid);
    const polygonGeometry=[];
    this.exteriorProps = [...getExteriorProps(this.parkId), ...getLegacyExteriorProps(this.parkId), ...getOutfieldStandSurfaces(this.parkId)];
    for (const prop of this.exteriorProps) {
      if(prop.shape==='polygon'){
        const vertices=[];for(let i=1;i<prop.points.length-1;i++)for(const p of[prop.points[0],prop.points[i+1],prop.points[i]])vertices.push(-p.x,p.y,p.z);
        const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
        rigid.add(new THREE.Mesh(geometry,this.material(prop.color)));polygonGeometry.push(geometry);continue;
      }
      const x = -prop.x;
      if (prop.shape === 'sphere' || prop.shape === 'ellipsoid') {
        this.mesh('sphere', prop.color, x, prop.y, prop.z, prop.radiusX??prop.radius, prop.radiusY??prop.radius, prop.radiusZ??prop.radius, rigid);
        continue;
      }
      if (prop.shape === 'cylinder') {
        this.mesh('cylinder', prop.color, x, prop.y, prop.z, prop.radius, prop.height, prop.radius, rigid);
        continue;
      }
      // These are the exact collision volumes, with only the normal view mirror.
      this.box(prop.color, x, prop.y, prop.z, prop.width, prop.height, prop.depth, rigid);
      if (prop.kind === 'building') {
        const front = prop.z - prop.depth / 2 - .025, bottom = prop.y - prop.height / 2;
        for (let row = 0; row < Math.max(1, Math.floor(prop.height / 2.7)); row++) for (let col = -2; col <= 2; col++) {
          this.box(0xd0b783, x + col * prop.width / 6, bottom + 1.5 + row * 2.5, front, .85, 1.12, .035, rigid);
          this.box(0x4a5650, x + col * prop.width / 6, bottom + 1.5 + row * 2.5, front - .022, .09, 1.12, .018, rigid);
        }
        this.box(0x525f55, x, bottom + .55, front, 1.1, 1.1, .04, rigid);
      }
      if (prop.kind === 'bleachers') for (let col = 0, count=Math.max(1,Math.floor(prop.width/1.9)); col < count; col++) {
        this.box(0xb5b6a1, x + ((col+.5)/count-.5)*prop.width, prop.y + prop.height / 2 + .015, prop.z, Math.min(1.55,prop.width/count-.1), .025, Math.min(1.4,prop.depth-.1), rigid);
      }
      if (prop.kind === 'sign') this.sign(this.parkId==='fenway'?'EST. 1912':getPark(this.parkId).shortName.toUpperCase(), x, prop.y, prop.z - prop.depth / 2 - .025,
        prop.width * .94, prop.height * .72, '#eaddb9', prop.color);
    }
    this.exteriorMesh = this.batchWorld(rigid); this.exteriorMesh.name = 'home-run-exterior';
    this.exteriorMesh.material.side=THREE.DoubleSide;
    for(const geometry of polygonGeometry)geometry.dispose();
  }

  // Scenic detail is built once per venue. Each quality tier is one indexed,
  // vertex-coloured draw plus its few signs; moving the slider only hides tiers.
  // Physical walls and exterior landing surfaces remain in the permanent park.
  buildParkScenery() {
    const scenery = getParkScenery(this.parkId, 'high');
    this.scenery = scenery; this.sceneryLayers = [];
    const transform = new THREE.Object3D(), colours = new Map();
    for (let detail = 0; detail < 3; detail++) {
      const group = new THREE.Group(), positions = [], normals = [], colors = [], indices = [];
      group.name = `scenery:${this.parkId}:${detail}`;
      const items = scenery.items.filter(item => item.detail === detail);
      group.userData.sceneryIds = items.map(item => item.id);
      group.userData.detail = detail;
      for (const item of items) {
        if (item.kind === 'label') {
          const label = this.sign(item.text, -item.x, item.y, item.z, item.width, item.height,
            item.ink || '#f2e6c7', item.bg || item.color || '#294c3f', -(item.rotation || 0));
          label.name = item.id; group.add(label); continue;
        }
        transform.position.set(-(item.x || 0), item.y || 0, item.z || 0);
        transform.rotation.set(0, -(item.rotation || 0), 0); transform.scale.set(1, 1, 1);
        let geometry;
        if (item.kind === 'polygon') {
          // Reverse winding after reflecting engine x into the view.
          const points = item.points.flatMap(p => [-p.x, p.y, p.z]), triangles = [];
          for (let i = 1; i < item.points.length - 1; i++) triangles.push(0, i + 1, i);
          geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
          geometry.setIndex(triangles); geometry.computeVertexNormals();
          transform.position.set(0, 0, 0); transform.rotation.set(0, 0, 0);
        } else if (item.kind === 'line') {
          const a = V(-item.a.x, item.a.y, item.a.z), b = V(-item.b.x, item.b.y, item.b.z), delta = b.clone().sub(a);
          transform.position.copy(a).add(b).multiplyScalar(.5);
          transform.quaternion.setFromUnitVectors(V(0, 1, 0), delta.clone().normalize());
          transform.scale.set(item.radius || .045, delta.length(), item.radius || .045);
          geometry = this.geometries.cylinder.clone();
        } else {
          const kind = item.kind === 'box' ? 'box' : item.kind === 'cylinder' ? 'cylinder' : 'sphere';
          geometry = this.geometries[kind].clone();
          if (kind === 'box') transform.scale.set(item.width, item.height, item.depth);
          else if (kind === 'cylinder') transform.scale.set(item.radius, item.height, item.radius);
          else transform.scale.setScalar(item.radius);
        }
        transform.updateMatrix(); geometry.applyMatrix4(transform.matrix);
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        const offset = positions.length / 3;
        positions.push(...geometry.attributes.position.array); normals.push(...geometry.attributes.normal.array);
        if (geometry.index) for (const index of geometry.index.array) indices.push(index + offset);
        else for (let i = 0; i < geometry.attributes.position.count; i++) indices.push(i + offset);
        if (!colours.has(item.color)) colours.set(item.color, new THREE.Color(item.color));
        const colour = colours.get(item.color);
        for (let i = 0; i < geometry.attributes.position.count; i++) colors.push(colour.r, colour.g, colour.b);
        geometry.dispose();
      }
      if (positions.length) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.setIndex(indices); geometry.computeBoundingSphere();
        const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        mesh.name = `scenery-batch:${detail}`; group.add(mesh);
      }
      this.scene.add(group); this.sceneryLayers.push(group);
    }
    this.applySceneryQuality();
  }

  applySceneryQuality() {
    const detail = this.quality === 'low' ? 0 : this.quality === 'high' ? 2 : 1;
    for (const layer of this.sceneryLayers || []) layer.visible = layer.userData.detail <= detail;
    if (this.crowd) this.crowd.count = Math.min(this.crowd.instanceMatrix.count, [850, 1600, 2300][detail]);
    for(const layer of [this.crowdHeads,this.crowdSeats])if(layer&&this.crowd)layer.count=this.crowd.count;
  }

  buildParkDetails() {
    if(getPark(this.parkId).neighborhood) return;
    const stadium=getPark(this.parkId).stadium;
    const rigid = new THREE.Group(); this.scene.add(rigid);
    // Brick front walls, aisle portals, railings, and a covered home grandstand.
    // This permanent architecture is folded into a single rigid draw.
    for (let i = 0; i < (this.parkId==='shea'?0:72); i++) {
      const a = -Math.PI + i / 72 * TAU, b = a + TAU / 72, middle = (a + b) / 2;
      if (Math.abs(middle) < Math.PI / 4) continue;
      const r = this.standRadius(middle) - 1, width = 2 * r * Math.sin(TAU / 144);
      const wall = this.box(stadium?.deck || (i % 3 ? 0x795341 : 0x865a47), Math.sin(middle)*r, .73, Math.cos(middle)*r, width+.15, 1.46, .58, rigid);
      wall.rotation.y = middle;
      const cap = this.box(0xb0a790, Math.sin(middle)*r, 1.52, Math.cos(middle)*r, width+.18, .12, .80, rigid); cap.rotation.y = middle;
      if (i % 4 === 0) {
        const entry = this.box(0x142e2c, Math.sin(middle)*(r+6), 4.4, Math.cos(middle)*(r+6), 2.1, 3.2, .9, rigid); entry.rotation.y = middle;
        this.box(0xb6ac8e, Math.sin(middle)*(r+6), 6.1, Math.cos(middle)*(r+6), 2.5, .2, 1, rigid).rotation.y = middle;
      }
      if (this.parkId!=='yankee' && Math.abs(middle) > (this.parkId === 'fenway' ? 1.25 : 1.8)) {
        const canopyR = r + 8;
        this.box(0x29423f, Math.sin(middle)*canopyR, 11.6, Math.cos(middle)*canopyR, width+1.8, .30, 12, rigid).rotation.y = middle;
        this.box(0xeee0ba, Math.sin(middle)*(canopyR-6), 11.3, Math.cos(middle)*(canopyR-6), width+1.8, .23, .18, rigid).rotation.y = middle;
        if (i % 3 === 0) this.mesh('cylinder', 0x5b6c61, Math.sin(middle)*(r+1.2), 6.4, Math.cos(middle)*(r+1.2), .13, 10.4, .13, rigid);
      }
    }
    // A dark batter's eye keeps the ball readable against the center-field park.
    const eyeZ = this.parkId !== 'harbor' ? Math.max(...getWallSegments(this.parkId).flatMap(s=>[s.a.z,s.b.z])) + 2 : 116.9;
    if(stadium?.batterEye!==false){
      if(stadium)this.box(0x112c2a, 0, 5.0, eyeZ, 25, 8.2, .8, rigid);
      for (const x of [-12.6,12.6]) this.box(0x53635b, x, 5.0, eyeZ-.1, .18, 8.5, .9, rigid);
    }
    if(stadium)for(const marker of getPark(this.parkId).dimensions){
      const wall=getWallSegments(this.parkId).find(w=>marker.angle<=Math.atan2(w.b.x,w.b.z)+1e-7)||getWallSegments(this.parkId).at(-1),r=fieldRadius(marker.angle,this.parkId);
      this.sign(String(marker.feet),-Math.sin(marker.angle)*r+wall.normal.x*.18,Math.min(wall.height*.52,2),Math.cos(marker.angle)*r-wall.normal.z*.18,3.5,Math.min(1.1,wall.height*.55),'#f4ecd6',getPark(this.parkId).palette?.wall||'#234c38',Math.atan2(wall.normal.x,-wall.normal.z)-Math.PI);
    }
    for (const side of [-1,1]) {
      const dugout = new THREE.Group(); dugout.position.set(side*28,0,13); dugout.rotation.y=side*.66; rigid.add(dugout);
      for (const x of [-7.7,7.7]) this.box(0x65776a,x,1.02,-2.8,.17,2.1,.17,dugout);
      this.box(0x7d8c75,0,.88,-2.8,15.7,.10,.10,dugout);
      this.box(0x35574c,0,.22,-1.5,15.8,.20,3.3,dugout);
      this.mesh('cylinder',0xc86d3f,6,.72,-.65,.38,.56,.38,dugout);
      this.mesh('cylinder',0xe5dcc7,6,1.02,-.65,.40,.06,.40,dugout);
      for(let i=0;i<5;i++) {
        const x=-5+i*2;
        this.box(side<0?COLORS.away:COLORS.home,x,1.15,-.57,.36,.55,.25,dugout);
        this.mesh('sphere',0xb78a64,x,1.58,-.54,.12,.15,.12,dugout);
        this.box(side<0?COLORS.awayCap:COLORS.homeCap,x,1.70,-.51,.28,.06,.29,dugout);
      }
    }
    this.batchWorld(rigid);
    // A separate one-draw mesh adds coarse brick courses without a noisy texture.
    const netPoints=[];
    for (let x=-17;x<=17;x+=1.7) netPoints.push(V(x,1.5,-16.5),V(x,7.8,-16.5));
    for (let y=1.5;y<=7.8;y+=.7) netPoints.push(V(-17,y,-16.5),V(17,y,-16.5));
    const net=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(netPoints),new THREE.LineBasicMaterial({color:0x94a69b,transparent:true,opacity:.24,depthWrite:false}));this.scene.add(net);
    const crowdCount=2300,dummy=new THREE.Object3D();
    const heads=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.MeshLambertMaterial(),crowdCount);
    const seats=new THREE.InstancedMesh(this.geometries.box,this.material(this.parkId==='shea'?0xffffff:stadium?.seat||0x355e57),crowdCount);
    const skins=[0xba8b63,0xd6b28e,0x8f674d,0xb99c7a];
    for(let i=0;i<crowdCount;i++) {
      const p=this.crowdPosition(i);
      dummy.position.set(p.x,p.y+.43,p.z);dummy.scale.set(.14,.16,.14);dummy.rotation.set(0,p.angle,0);dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);heads.setColorAt(i,new THREE.Color(skins[i%4]));
      dummy.position.set(p.x+Math.sin(p.angle)*.30,p.y-.11,p.z+Math.cos(p.angle)*.30);dummy.scale.set(.53,.40,.07);dummy.updateMatrix();seats.setMatrixAt(i,dummy.matrix);
      if(p.seatColor)seats.setColorAt(i,new THREE.Color(p.seatColor));
    }
    this.scene.add(heads,seats);this.crowdHeads=heads;this.crowdSeats=seats;
    // Window lights and distant stars are deterministic, inexpensive instancing.
    const windows=new THREE.InstancedMesh(this.geometries.plane,new THREE.MeshBasicMaterial({color:0xe3bd7c}),480);
    for(let i=0;i<480;i++) {
      const building=i%33,x=-235+building*14,h=9+((building*29)%33),row=Math.floor(i/33),z=180+(building%5)*10;
      dummy.position.set(x+((i*7)%4-1.5)*2.1,2.5+(row%Math.max(1,Math.floor(h/2.6)))*2.6,z-7.56);
      dummy.rotation.set(0,Math.PI,0);dummy.scale.set(.58,.85,1);dummy.updateMatrix();windows.setMatrixAt(i,dummy.matrix);
    }
    windows.visible=this.parkId==='fenway';this.scene.add(windows);
    const stars=[];for(let i=0;i<70;i++){const a=i*2.399963,r=380,y=70+((i*47)%180);stars.push(Math.sin(a)*r,y,Math.cos(a)*r);}
    const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.Float32BufferAttribute(stars,3));
    const starField=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xe3e9ee,size:.75,sizeAttenuation:true,transparent:true,opacity:.38,depthWrite:false}));
    starField.visible=['fenway','harbor'].includes(this.parkId);this.scene.add(starField);
    if (this.parkId === 'harbor') {
      this.sign('115 M',0,1.2,114.35,4.6,.8,'#d8d1b7','#173a30');
      this.sign('HARBOR LINE  •  EST. 2003',-42,1.8,105,20,1.1,'#d4c6a4','#294b3b',-.45);
      this.sign('FOUNDRY ATHLETIC CLUB',42,1.8,105,20,1.1,'#d4c6a4','#294b3b',.45);
    }
  }

  buildEffects() {
    const glow=canvasTexture(48,48,(c,w)=>{const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'rgba(255,255,255,.60)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,w);}).texture;
    this.dustPositions=new Float32Array(48*3);const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(this.dustPositions,3));geo.setDrawRange(0,0);
    this.dust=new THREE.Points(geo,new THREE.PointsMaterial({color:0xcaa27a,size:.65,map:glow,transparent:true,opacity:.38,depthWrite:false,sizeAttenuation:true}));this.dust.frustumCulled=false;this.scene.add(this.dust);
  }

  updateEffects(state,menu,time) {
    let count=0;
    if(!menu)for(const original of state?.runners||[]) {
      const runner=presentationRunner(state,original);
      if(!runner||(state?.brawl && ['brawl','result'].includes(state.phase) && runner.playerId===state.brawl.batter.id))continue;
      const sliding=runner.retired?runner.retiredSlide>.4:runner.sliding||time<(runner.slideUntil??-1);
      const moving=Math.hypot(runner.x-(runner.prevX??runner.x),runner.z-(runner.prevZ??runner.z))>.002;
      if(!sliding&&!moving)continue;
      const total=sliding?10:3,phase=time*2.5+(runner.number||runner.id||1)*.37;
      for(let j=0;j<total&&count<48;j++) {
        const age=(phase+j*.29)%1,a=j*2.39996+(runner.id||0);
        this.dustPositions[count*3]=-runner.x+Math.sin(a)*age*(sliding?.8:.22);
        this.dustPositions[count*3+1]=.045+Math.sin(age*Math.PI)*(sliding?.35:.12);
        this.dustPositions[count*3+2]=runner.z+Math.cos(a)*age*(sliding?.8:.22);count++;
      }
    }
    const brawl = presentationBrawl(state);
    if (!menu && brawl?.stage === 'charge' && brawl.charge < .99) {
      const actor = brawl.fighters[0];
      for (let j=0; j<8 && count<48; j++) {
        const age=(time*3+j*.17)%1, a=j*2.39996;
        this.dustPositions[count*3]=-actor.x+Math.sin(a)*age*.35;
        this.dustPositions[count*3+1]=.04+Math.sin(age*Math.PI)*.15;
        this.dustPositions[count*3+2]=actor.z-age*.65; count++;
      }
    }
    this.dust.visible=count>0;this.dust.geometry.setDrawRange(0,count);this.dust.geometry.attributes.position.needsUpdate=true;
  }

  sign(label, x, y, z, w, h, ink, bg, angle = 0) {
    const { texture } = canvasTexture(768, 128, c => {
      c.fillStyle = bg; c.fillRect(0, 0, 768, 128); c.fillStyle = ink;
      c.font = 'bold 72px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 384, 68, 736);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
    m.position.set(x, y, z); m.rotation.y = Math.PI + angle; this.scene.add(m); return m;
  }

  updateBoard(state) {
    const key = scoreboardRevision(state);
    if (key === this.lastBoard) return; this.lastBoard = key;
    drawScoreboard(this.board.ctx,this.parkId,state);
    if(this.videoBoard){
      drawScoreboard(this.videoBoard.ctx,this.parkId,state,true);
      this.videoBoard.texture.needsUpdate=true;
    }
    this.board.texture.needsUpdate = true;
  }

  uniformMaterial(home, number, back = false,person) {
    this.uniformMaterials ||= new Map();
    const label=(back&&playerJerseyName(person))||playerUniformName(person,home),ink=person?.appearance?.trim || (home?'#1b4435':'#f4e9ce');
    const key = `${home}:${number}:${back}:${label}:${ink}`;
    if (!this.uniformMaterials.has(key)) {
      const { texture } = canvasTexture(128, 128, c => {
        c.scale(.5,.5);
        c.clearRect(0, 0, 256, 256); c.fillStyle = ink; c.textAlign = 'center';
        c.font = `bold ${back ? 32 : 34}px ${back?'Arial':'Georgia'}`; c.fillText(label, 128, 49, 232);
        c.font = `bold ${back ? 158 : 125}px Arial`; c.fillText(String(number), 128, back ? 222 : 205, 234);
      });
      this.uniformMaterials.set(key, new THREE.MeshLambertMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    }
    return this.uniformMaterials.get(key);
  }

  // Fold rigid colour details into one draw per joint. Faces, piping, cleats and
  // protective gear therefore do not each add another mobile draw call.
  batchRig(model) {
    this.rigMaterial ||= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
    model.ownedGeometries = [];
    const groups = []; model.body.traverse(o => { if (o.isGroup) groups.push(o); });
    model.chair?.traverse(o => { if(o.isGroup)groups.push(o); });
    for (const parent of groups) {
      const parts = parent.children.filter(o => o.isMesh && !o.material.map && !o.material.transparent);
      if (!parts.length) continue;
      const positions = [], normals = [], colors = [], indices = [];
      for (const part of parts) {
        part.updateMatrix();
        // Preserve shared vertices. Expanding every sphere into separate triangle
        // vertices multiplied the cached roster's memory without changing its look.
        const geometry = part.geometry.clone(), offset = positions.length / 3;
        geometry.applyMatrix4(part.matrix);
        if (!geometry.attributes.normal) geometry.computeVertexNormals();
        positions.push(...geometry.attributes.position.array); normals.push(...geometry.attributes.normal.array);
        if(geometry.index)for(const index of geometry.index.array)indices.push(index+offset);
        else for(let i=0;i<geometry.attributes.position.count;i++)indices.push(i+offset);
        const colour = part.material.color;
        for (let i = 0; i < geometry.attributes.position.count; i++) colors.push(colour.r, colour.g, colour.b);
        parent.remove(part); geometry.dispose();
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere(); model.ownedGeometries.push(geometry);
      parent.add(new THREE.Mesh(geometry, this.rigMaterial));
    }
  }

  releaseModel(model) {
    if (!model) return;
    this.releaseRunnerMaterials(model);
    this.scene.remove(model.group);
    // Player geometry belongs to the prepared template cache. Throwing it away
    // here made a lefty at-bat or a new runner rebuild and re-upload every joint.
    if (!model.sharedGeometry) for (const geometry of model.ownedGeometries || []) geometry.dispose();
  }

  numberPlayer(model, number) {
    if (model.number === number) return;
    this.releaseRunnerMaterials(model);
    model.number = number;
    if (model.frontLabel) model.frontLabel.material = this.uniformMaterial(model.home, number, false,model.person);
    if (model.backLabel) model.backLabel.material = this.uniformMaterial(model.home, number, true,model.person);
  }

  // Fade only the actual baserunner instance. Templates, defenders and the
  // celebration rig may share the same geometry and original uniform material.
  setRunnerOpacity(model, value, fade = 1) {
    const opacity = normalizeRunnerOpacity(value) * clamp(fade, 0, 1);
    if (model.runnerOpacity === opacity) return;
    if (!model.runnerMaterials && opacity < 1) {
      model.runnerMaterials = new Map(); model.runnerBindings = [];
      model.group.traverse(mesh => {
        if (!mesh.isMesh || !mesh.material) return;
        const originals = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const faded = originals.map(original => {
          if (!model.runnerMaterials.has(original)) {
            const material = original.clone();
            material.transparent = true; material.depthWrite = false;
            // One front-face blend avoids double-sided transparency passes.
            material.forceSinglePass = true; material.side = THREE.FrontSide;
            model.runnerMaterials.set(original, material);
          }
          return model.runnerMaterials.get(original);
        });
        model.runnerBindings.push({ mesh, original: mesh.material,
          faded: Array.isArray(mesh.material) ? faded : faded[0] });
      });
      this.runnerMaterialModels ||= new Set(); this.runnerMaterialModels.add(model);
    }
    for (const [original, material] of model.runnerMaterials || []) material.opacity = original.opacity * opacity;
    for (const binding of model.runnerBindings || []) binding.mesh.material = opacity < 1 ? binding.faded : binding.original;
    model.runnerOpacity = opacity;
  }

  releaseRunnerMaterials(model) {
    if (!model?.runnerMaterials) { if (model) delete model.runnerOpacity; return; }
    for (const binding of model.runnerBindings) binding.mesh.material = binding.original;
    for (const material of model.runnerMaterials.values()) material.dispose();
    this.runnerMaterialModels?.delete(model);
    delete model.runnerMaterials; delete model.runnerBindings; delete model.runnerOpacity;
  }

  playerKey(home, number, bat, role, handedness,person) {
    return `${home}:${bat ? 'batter' : role === 'pitcher' ? 'fielder' : role}:${handedness}:${personIdentity(person,number)}`;
  }

  clonePlayer(template) {
    const group = template.group.clone(true), originals = [], copies = [];
    template.group.traverse(object => originals.push(object));
    group.traverse(object => copies.push(object));
    const remap = new Map(originals.map((object, i) => [object, copies[i]]));
    const model = { ...template, group, lastX: null, lastZ: null, facing: 0, sharedGeometry: true };
    for (const [name, object] of Object.entries(template)) if (object?.isObject3D) model[name] = remap.get(object);
    return model;
  }

  player(home, number = 1, bat = false, role = 'fielder', handedness = 'R',person) {
    this.playerTemplates ||= new Map();
    const key = this.playerKey(home, number, bat, role, handedness,person);
    const template = this.playerTemplates.get(key);
    if (template) {
      const model = this.clonePlayer(template); model.role = role;
      this.numberPlayer(model, number); this.scene.add(model.group); return model;
    }
    const model = this.buildPlayer(home, number, bat, role, handedness,person);
    model.identityKey=key;
    model.sharedGeometry = true;
    // Retain a pristine transform hierarchy; live poses and numbers must never
    // alter the template used for the next hitter, runner, or defensive club.
    this.playerTemplates.set(key, this.clonePlayer(model));
    return model;
  }

  async prepare(stateOrOptions) {
    this.preparedTeams ||= new Set();
    const signature=[getRoster(0,stateOrOptions).id,getRoster(1,stateOrOptions).id].join('/');
    if(this.preparedTeams.has(signature))return;
    const wantedKeys=new Set();
    const warm = (home, person, bat, role, hand) => {
      wantedKeys.add(this.playerKey(home,person.number,bat,role,hand,person));
      const model = this.player(home, person.number, bat, role, hand,person);
      this.releaseModel(model);
    };
    for (let side = 0; side < 2; side++) {
      const home = side === 1, roster = getRoster(side,stateOrOptions);
      for (const person of [...roster.lineup, ...roster.bench]) {
        for (const hand of person.bats === 'S' ? ['R', 'L'] : [person.bats]) warm(home, person, true, 'batter', hand);
        warm(home, person, false, 'runner', 'R');
        warm(home, person, false, 'fielder', person.throws);
        if(person.position==='C'||roster.bench.includes(person))warm(home,person,false,'catcher',person.throws);
      }
      for (const person of roster.pitchers) warm(home, person, false, 'pitcher', person.throws);
      warm(home, { number: 2 }, false, 'catcher', 'R');
      // Legacy snapshots and establishing-shot extras have no identity data.
      for(let n=0;n<4;n++)for(const hand of['L','R']){
        warm(home,{number:n},true,'batter',hand);warm(home,{number:n},false,'runner','R');warm(home,{number:n},false,'fielder',hand);
      }
    }
    // A selection change keeps only the requested clubs plus anything still
    // visible during the menu/lobby handoff. Never dispose a live model's buffers.
    const activeModels=[this.batter,this.catcher,this.umpire,...(this.models?.values()||[]),...(this.runnerModels||[]),...(this.celebrationModels||[])];
    for(const model of activeModels)if(model?.identityKey)wantedKeys.add(model.identityKey);
    for(const [key,template] of this.playerTemplates)if(!wantedKeys.has(key)){
      for(const geometry of template.ownedGeometries||[])geometry.dispose();
      this.playerTemplates.delete(key);
    }
    const keptMaterials=new Set();
    const keep=object=>{for(const material of Array.isArray(object.material)?object.material:object.material?[object.material]:[])keptMaterials.add(material);};
    this.scene.traverse(keep);for(const template of this.playerTemplates.values())template.group.traverse(keep);
    for(const [key,material] of this.uniformMaterials||[])if(!keptMaterials.has(material)){material.map?.dispose();material.dispose();this.uniformMaterials.delete(key);}
    for (const material of this.uniformMaterials?.values() || []) this.renderer.initTexture?.(material.map);
    // Upload the same cached geometry that live players will use. A one-pixel
    // offscreen pass keeps shader compilation and first-use buffer uploads out
    // of the first pitch/contact, without displaying the preparation scene.
    const warmGroup = new THREE.Group();
    for (const template of this.playerTemplates.values()) warmGroup.add(template.group);
    this.scene.add(warmGroup);
    const camera = new THREE.PerspectiveCamera(70, 1, .075, 700);
    camera.position.set(0, 1.5, 5); camera.lookAt(0, 1, 0);
    let target;
    const previousTarget = this.renderer.getRenderTarget?.() || null;
    try {
      if (this.renderer.compileAsync) await this.renderer.compileAsync(this.scene, camera);
      else this.renderer.compile?.(this.scene, camera);
      if (this.renderer.setRenderTarget) {
        target = new THREE.WebGLRenderTarget(1, 1);
        this.renderer.setRenderTarget(target); this.renderer.render(this.scene, camera);
      }
    } finally {
      if (target) { this.renderer.setRenderTarget(previousTarget); target.dispose(); }
      this.scene.remove(warmGroup);
      for (const template of this.playerTemplates.values()) warmGroup.remove(template.group);
    }
    this.prepared = true;this.preparedTeams.clear();this.preparedTeams.add(signature);
  }

  buildPlayer(home, number = 1, bat = false, role = 'fielder', handedness = 'R',person) {
    const appearance=playerAppearance(person,number),physique=appearance.physique;
    const lathe=(name,points,segments=10)=>this.geometries[name] ||= new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),segments);
    const jerseyShape=`jersey-${physique.id}`;
    if(!this.geometries[jerseyShape]){
      const geometry=lathe(jerseyShape,playerTorsoRings(physique).map(([y,r])=>[r,y-.29]),12),positions=geometry.attributes.position;
      for(let i=0;i<positions.count;i++)positions.setZ(i,positions.getZ(i)*.67*physique.depth+playerTorsoCenter(physique,positions.getY(i)+.29));
      geometry.computeVertexNormals();
    }
    lathe('face',[[.018,-.143],[.062,-.132],[.089,-.103],[.112,-.045],[.119,.018],[.112,.076],[.078,.121],[.008,.143]],12);
    lathe('cap',[[.126,.055],[.133,.087],[.124,.133],[.086,.166],[.002,.181]],12);
    // Shared shaped limb meshes retain the same joint lengths as release IK.
    lathe('thigh',[[.092,-.42],[.105,-.34],[.118,-.16],[.117,-.045],[.100,.015]]);
    lathe('calf',[[.063,-.34],[.066,-.28],[.084,-.16],[.092,-.065],[.092,.015]]);
    lathe('sleeve',[[.081,-.205],[.089,-.13],[.103,-.035],[.070,.035]]);
    lathe('forearm',[[.045,-.267],[.050,-.205],[.065,-.09],[.059,-.015],[.043,.015]]);
    if(!this.geometries.bill){
      const bill=new THREE.Shape();bill.moveTo(-.117,0);bill.quadraticCurveTo(-.145,.085,-.105,.135);
      bill.quadraticCurveTo(0,.175,.105,.135);bill.quadraticCurveTo(.145,.085,.117,0);bill.quadraticCurveTo(0,-.025,-.117,0);
      this.geometries.bill=new THREE.ExtrudeGeometry(bill,{depth:.013,bevelEnabled:false,curveSegments:4,steps:1});
      this.geometries.bill.rotateX(Math.PI/2);
    }
    this.geometries.label ||= new THREE.PlaneGeometry(.35, .30);
    this.shadowMaterial ||= new THREE.MeshBasicMaterial({ color: 0x10271b, transparent: true, opacity: .23, depthWrite: false });
    const group = new THREE.Group(), body = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
    group.add(body); body.position.y = .93; body.add(torso); torso.add(head); head.position.set(0, .76, .015);
    const jersey = role === 'umpire' ? 0x38454b : appearance.jersey || (home ? COLORS.home : COLORS.away);
    const cap = role === 'umpire' ? 0x263239 : appearance.cap || (home ? COLORS.homeCap : COLORS.awayCap);
    const skin = appearance.skin,pants=appearance.pants || (home ? 0xe6dfcc : 0xd4d6d0);
    body.scale.set(appearance.build,appearance.height,appearance.build);
    this.mesh(jerseyShape, jersey, 0, .29, 0, 1, 1, 1, torso);
    this.mesh('sphere', pants, 0, .015, -.004, .199*physique.hips, .125, .142*physique.hips, body);
    for (const side of [-1,1]) this.mesh('sphere', jersey, side*.212*physique.shoulders, .44, 0, .084*physique.upperArm, .098, .105*physique.upperArm, torso);
    this.mesh('cylinder', cap, 0, .075, 0, .193*physique.waist, .042, .137*physique.waist, body);
    this.box(0xbba06c, 0, .078, .140*physique.waist, .043, .034, .014, body);
    // Collar, placket, sleeve bands and restrained pinstripes.
    this.mesh('cylinder', skin, 0, .60, .004, .059, .13, .059, torso);
    for(const side of [-1,1]){const collar=this.box(cap,side*.047,.528,.089,.096,.018,.018,torso);collar.rotation.z=side*.32;}
    const shirtFront=(x,y)=>playerTorsoSurface(physique,x,y);
    if(role!=='catcher')for(let i=0;i<4;i++){
      const y=.14+i*.095,z=shirtFront(0,y);
      this.mesh('plane',appearance.trim || (home ? 0xc0bca7 : 0x913a37),0,y,z,.014,.10,1,torso);
      this.mesh('sphere',home?0xb9af95:0xeadbc4,.017,y+.02,shirtFront(.017,y+.02)+.006,.012,.012,.008,torso);
    }
    if (appearance.uniformStyle==='pinstripes' || (!appearance.uniformStyle && home)) for (const x of [-.14, -.075, .075, .14]) {
      for(const side of [-1,1])for(let i=0;i<4;i++){
        const atX=x*physique.waist,a=.10+i*.095,b=a+.095,z1=playerTorsoSurface(physique,atX,a,side),z2=playerTorsoSurface(physique,atX,b,side);
        const stripe=this.mesh('plane',appearance.pinstripe||0xc9c4af,atX,(a+b)/2,(z1+z2)/2,.005,Math.hypot(b-a,z2-z1),1,torso);
        stripe.rotation.x=side*Math.atan2(z2-z1,b-a);stripe.rotation.y=side<0?Math.PI:0;
      }
    }
    if(appearance.uniformStyle==='shoulders')for(const side of[-1,1])this.mesh('sphere',appearance.trim||cap,side*.18*physique.shoulders,.47,-.005,.079*physique.shoulders,.025,.107*physique.shoulders,torso);
    if(appearance.uniformStyle==='chestband'){const radius=playerTorsoRadius(physique,.37)+.006;this.mesh('cylinder',appearance.trim||cap,0,.37,playerTorsoCenter(physique,.37),radius,.045,radius*.67*physique.depth,torso);}
    this.mesh('face', skin, 0, 0, .009, appearance.faceWidth,1,.94,head);
    this.mesh('sphere', skin, 0,-.102,.041,.071*appearance.jaw,.034,.053,head);
    if(role!=='catcher')this.mesh('sphere', appearance.hair, 0, .045, -.074, .108*appearance.faceWidth, .094, .045, head);
    if(role!=='catcher')for(const side of [-1,1])this.mesh('sphere',skin,side*.119*appearance.faceWidth,-.014,-.004,.022,.036,.024,head);
    this.mesh('sphere', skin, 0, -.018, .120, .021*appearance.nose, .032, .027*appearance.nose, head);
    this.box(0x785240, 0, -.076, .103, .042, .006, .008, head);
    if(['beard','stubble','goatee'].includes(appearance.facialHair)){
      const full=appearance.facialHair!=='goatee';
      this.mesh('sphere',appearance.hair,0,-.093,.069,full?.083:.039,appearance.facialHair==='beard'?.047:.026,.046,head);
      if(full)for(const side of[-1,1])this.mesh('sphere',appearance.hair,side*.09,-.054,.048,.022,.062,.041,head);
    }
    if(['beard','goatee','mustache'].includes(appearance.facialHair))for(const side of[-1,1])this.box(appearance.hair,side*.018,-.054,.127,.033,.012,.008,head);
    if(appearance.eyeBlack)for(const side of[-1,1])this.box(0x28302c,side*.057,-.004,.116,.042,.011,.008,head);
    for (const side of [-1, 1]) {
      this.mesh('sphere', 0x302923, side*.047*appearance.eyes, .023, .110, .010, .0065, .005, head);
      const brow=this.box(appearance.hair,side*.047*appearance.eyes,.048,.104,.031*appearance.brow,.006,.009,head);brow.rotation.z=-side*.08;
    }
    const strap=(a,b,radius,color,parent)=>{
      const delta=b.clone().sub(a),center=a.clone().lerp(b,.5);
      const band=this.box(color,center.x,center.y,center.z,radius*2,delta.length(),radius*1.3,parent);
      band.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());
    };
    if(role==='catcher'){
      // A fitted hockey-style shell covers the nape and carries the face cage.
      // Each piece is folded into the head's existing batched geometry.
      lathe('catcherShell',[[.04,-.123],[.112,-.093],[.141,-.033],[.145,.065],[.126,.132],[.085,.17],[.002,.187]],14);
      this.mesh('catcherShell',cap,0,0,-.027,1,1,1.09,head);
      const trim=appearance.trim||0xe9dcc4;
      for(const side of [-1,1]){
        this.mesh('sphere',cap,side*.126,-.02,.025,.033,.103,.093,head);
        this.box(0x202c33,side*.148,-.006,.023,.024,.049,.043,head);
        for(const y of [.035,.069])this.box(0x171f25,side*.064,y,-.164,.035,.012,.023,head);
        strap(V(side*.032,.168,-.119),V(side*.033,.103,-.176),.012,trim,head);
        strap(V(side*.033,.103,-.176),V(side*.035,.039,-.19),.012,trim,head);
        strap(V(side*.035,.039,-.19),V(side*.034,-.026,-.186),.012,trim,head);
        strap(V(side*.14,-.055,-.036),V(side*.083,-.059,-.171),.013,0x1e2429,head);
        strap(V(side*.13,.05,.07),V(side*.117,.060,.174),.01,0x343d41,head);
        strap(V(side*.128,-.073,.055),V(side*.097,-.11,.164),.01,0x343d41,head);
      }
      this.box(0x151c20,0,-.059,-.166,.17,.029,.021,head);
      this.box(trim,0,-.056,-.18,.04,.018,.012,head);
    }else if(!appearance.noCap){
      this.mesh('cap',cap,0,0,-.009,1,1,1.01,head);
      this.mesh('bill',appearance.capTrim||cap,0,.083,.068,1,1,1,head);
      this.mesh('sphere',cap,0,.182,-.009,.018,.009,.018,head);
      this.box(home ? 0xe6d9b7 : 0xe6d8be, 0, .119, .122, .027, .032, .008, head);
    } else this.mesh('sphere',appearance.hair,0,.085,-.020,.127,.090,.124,head);
    if(role!=='catcher'&&appearance.hairStyle==='curly')for(let i=0;i<7;i++){
      const a=i/7*TAU;this.mesh('sphere',appearance.hair,Math.sin(a)*.12,.075,Math.cos(a)*.095-.03,.066,.069,.061,head);
    }
    if(role!=='catcher'&&appearance.hairStyle==='long')for(const side of[-1,1])this.mesh('sphere',appearance.hair,side*.12,-.07,-.06,.047,.18,.052,head);
    if(appearance.hairStyle==='braids')for(const side of[-1,1])for(let knot=0;knot<5;knot++)this.mesh('sphere',appearance.hair,side*(.12+knot*.003),-.01-knot*.043,-.065,.029,.032,.030,head);
    if(role!=='catcher'&&appearance.hairBuns)for(const side of[-1,1])this.mesh('sphere',appearance.hair,side*.14,.13,-.045,.085,.09,.085,head);
    if(appearance.ponytail)this.mesh('sphere',appearance.hair,0,-.04,-.18,.065,.18,.055,head);
    if(role!=='catcher'&&appearance.pompadour)this.mesh('sphere',appearance.hair,0,.15,.055,.13,.09,.10,head);
    if(appearance.glasses){for(const side of[-1,1]){this.box(0x272b30,side*.057,.027,.133,.080,.055,.013,head);this.box(0x8399a0,side*.057,.027,.142,.056,.032,.005,head);}this.box(0x272b30,0,.034,.14,.030,.010,.014,head);}
    if(role!=='catcher'&&appearance.accessory==='headphones'){
      for(const side of[-1,1])this.mesh('sphere',0xb73b32,side*.163,.015,0,.045,.09,.067,head);
      this.box(0xb73b32,0,.205,-.02,.30,.035,.07,head);
    }
    if(appearance.freckles)for(const side of[-1,1])for(let i=0;i<3;i++)this.mesh('sphere',0xa56f49,side*(.05+i*.016),-.015-i%2*.012,.119,.006,.006,.006,head);
    if(appearance.rainbow)for(let i=0;i<4;i++)this.box([0xc96555,0xd6b35f,0x648754,0x748fac][i],0,.35+i*.026,.175,.27,.02,.008,torso);
    const helmet = !appearance.noCap && (bat || role === 'runner');
    if (helmet) {
      this.mesh('sphere', cap, bat && handedness === 'R' ? .123 : -.123, -.012, -.010, .026, .085, .087, head);
      for(const side of [-1,1])this.box(0x202b2b,side*.124,.107,-.015,.008,.014,.034,head);
    }
    const limbs = {};
    for (const side of [-1, 1]) {
      // Anatomical right is local -x. Facing home places the throwing hand at
      // scene +x, matching the mirrored engine release at x=-0.32.
      const name = side < 0 ? 'right' : 'left';
      const leg = new THREE.Group(), shin = new THREE.Group(); leg.position.set(side * .125, 0, bat ? side * .06 * (handedness === 'L' ? -1 : 1) : 0); body.add(leg);
      this.mesh('thigh',pants,0,0,-.005,physique.thigh,1,.96*physique.thigh,leg);
      this.mesh('sphere', pants, 0, -.414, .004, .091*physique.thigh, .084, .087*physique.thigh, leg);
      shin.position.set(0, -.43, 0); leg.add(shin);
      this.mesh('calf',appearance.highSocks?appearance.sockColor||cap:pants,0,0,.004,physique.calf,1,.94*physique.calf,shin);
      this.mesh('cylinder', appearance.sockColor||cap, 0, -.345, .005, .064*physique.calf, .09, .061*physique.calf, shin);
      if(appearance.highSocks)for(const y of[-.065,-.10])this.mesh('cylinder',appearance.trim||pants,0,y,.004,.075*physique.calf,.018,.071*physique.calf,shin);
      // Only a batting rig needs a separate ankle. Keep the sole down
      // through the stride and lift the rear heel around the planted toe.
      const shoe=bat ? new THREE.Group() : shin;
      if (bat) { shin.add(shoe); limbs[name+'Shoe']=shoe; }
      this.mesh('sphere',0x26302e,0,-.423,.083,.080,.054,.163,shoe);
      this.mesh('sphere',0x26302e,0,-.392,-.018,.068,.070,.072,shoe);
      this.mesh('sphere',0x151e1b,0,-.470,.085,.082,.017,.163,shoe);
      for(let lace=0;lace<3;lace++)this.box(0xb7baaa,0,-.373-lace*.005,.074+lace*.025,.075,.007,.009,shoe);
      for(const x of[-.046,.046])for(const z of[-.025,.16])this.box(0x48534b,x,-.484,z,.023,.020,.026,shoe);
      if(!appearance.highSocks)this.box(home ? 0xbfbba9 : 0xabb5b2, side*.082*physique.calf, -.15, .006, .012, .29, .014, shin);
      this.box(cap, side*.10*physique.thigh, -.20, .005, .014, .36, .017, leg);
      const arm = new THREE.Group(), forearm = new THREE.Group(), hand = new THREE.Group();
      arm.position.set(side * .255, .46, 0); torso.add(arm);
      this.mesh('sleeve',jersey,0,0,0,physique.upperArm,1,physique.upperArm,arm);
      this.mesh('cylinder', cap, 0, -.192, 0, .084*physique.upperArm, .025, .084*physique.upperArm, arm);
      const sleeveSkin=appearance.sleeveSide===name?appearance.sleeveColor||cap:skin;
      this.mesh('cylinder', sleeveSkin, 0, -.245, 0, .058*physique.upperArm, .10, .057*physique.upperArm, arm);
      this.mesh('sphere',sleeveSkin,0,-.288,.002,.053*physique.upperArm,.052,.052*physique.upperArm,arm);
      forearm.position.set(0, -.29, 0); arm.add(forearm);
      this.mesh('forearm',sleeveSkin,0,0,0,physique.forearm,1,.94*physique.forearm,forearm);
      if (bat || role === 'runner') this.mesh('cylinder', appearance.wristband||cap, 0, -.242, 0, .049*physique.forearm, .042, .047*physique.forearm, forearm);
      hand.position.set(0, -.285, 0); forearm.add(hand);
      this.mesh('sphere', bat ? 0xe8e5d7 : skin, 0, -.006, .004, .051, .066, .043, hand);
      this.mesh('sphere', bat ? 0xe8e5d7 : skin, -side*.043, -.003, .015, .023, .036, .025, hand);
      if(role==='catcher' && name===(handedness==='L'?'right':'left')){
        // Round, heavily padded rim and laced web of a catcher's mitt.
        this.mesh('sphere',0x754328,0,.012,0,.144,.142,.068,hand);
        this.mesh('sphere',0xb37743,0,.017,.044,.099,.102,.027,hand);
        this.mesh('sphere',0x9b6134,side*.01,.031,-.041,.116,.106,.045,hand);
        this.geometries.mittRim ||= new THREE.TorusGeometry(.122,.034,6,16);
        this.mesh('mittRim',0xb77941,0,.017,.004,1,1,1.2,hand);
        for(let i=0;i<12;i++){
          const angle=i*TAU/12,x=Math.cos(angle)*.12,y=Math.sin(angle)*.12+.017;
          const stitch=this.box(0x543423,x,y,-.034,.012,.052,.015,hand);
          stitch.rotation.z=angle-.4;
        }
        this.box(0x593326,0,-.052,-.079,.148,.039,.018,hand);
        this.box(0xe8bf81,0,-.05,-.091,.036,.018,.006,hand);
      }else if (name === (handedness === 'L' ? 'right' : 'left') && !bat && role !== 'runner' && role !== 'umpire') {
        this.mesh('sphere', 0x86552f, 0, -.026, .044, .102, .125, .063, hand);
        this.mesh('sphere', 0xb7804b, 0, -.022, .093, .074, .088, .022, hand);
        for(let finger=0;finger<4;finger++){
          const x=-.074+finger*.044,y=-.102+Math.abs(finger-1.5)*.010;
          this.mesh('sphere',0x9d693c,x,y,.047,.028,.084,.044,hand);
          this.box(0x64452b,x,y,.089,.008,.105,.010,hand);
        }
        const thumb=this.mesh('sphere',0x9d693c,-side*.107,-.008,.058,.041,.083,.045,hand);thumb.rotation.z=side*.52;
        this.box(0xd0a66d,-side*.078,.033,.087,.042,.058,.012,hand);
      }
      if (role === 'catcher') {
        this.box(cap, 0, -.16, .091*physique.calf, .17*physique.calf, .30, .05, shin);
        this.mesh('sphere', cap, 0, -.405, .087*physique.thigh, .13*physique.thigh, .10, .09, leg);
      }
      Object.assign(limbs, { [`${name}Leg`]: leg, [`${name}Shin`]: shin, [`${name}Arm`]: arm, [`${name}Forearm`]: forearm, [`${name}Hand`]: hand });
    }
    if (role === 'catcher') {
      const trim=appearance.trim||0xe9dcc4, dark=0x202932;
      for (let i=0;i<6;i++){
        const y=.13+i*.065;
        this.box(i%2?cap:dark,0,y,shirtFront(0,y)+.017,(.34-i*.012)*physique.chest,.058,.055,torso);
      }
      const back=(x,y)=>V(x,y,playerTorsoSurface(physique,x,y,-1)-.017);
      for(const side of [-1,1]){
        const x=side*.157*physique.shoulders;
        this.mesh('sphere',cap,x,.499,-.005,.081,.061,.132*physique.depth,torso);
        const path=[V(x,.534,-.067),back(x,.457),back(x*.52,.367),back(0,.302),back(-x*.56,.209),back(-x,.148)];
        for(let i=1;i<path.length;i++)strap(path[i-1],path[i],.025,dark,torso);
        strap(back(x,.148),back(0,.148),.023,dark,torso);
        strap(back(x,.46),back(x*.55,.38),.011,trim,torso);
        this.box(0xa9adb0,side*.112,.18,back(side*.112,.18).z-.015,.046,.034,.025,torso);
        strap(V(side*.118,.102,.167),V(side*.107,-.108,.179),.008,0xbfc1af,head);
      }
      this.box(cap,0,.30,back(0,.30).z-.012,.103,.092,.04,torso);
      this.box(trim,0,.30,back(0,.30).z-.035,.042,.024,.01,torso);
      this.box(cap,0,-.132,.131,.19,.060,.055,head);
      for(const y of [-.108,-.062,-.025,.073,.101])this.box(0xbfc1af,0,y,.181,.24,.01,.014,head);
      for(const x of [-.047,.047])this.box(0xbfc1af,x,-.067,.183,.01,.085,.014,head);
    }
    const shadow = new THREE.Mesh(this.geometries.disc, this.shadowMaterial);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .018; shadow.scale.set(.43, .34, 1); group.add(shadow);
    let batPivot;
    if (bat) {
      batPivot = new THREE.Group(); torso.add(batPivot);
      // The taper and slightly cupped end give the barrel a silhouette at
      // game scale. Keep the tape, accent rings and knob in the same draw.
      lathe('woodBat',[[.019,.17],[.021,.29],[.029,.45],[.035,.59],[.038,.88],[.037,.918],[.032,.93],[.024,.93],[.019,.919],[0,.919]],12);
      this.mesh('woodBat',0xd9ac72,0,0,0,1,1,1,batPivot);
      this.mesh('cylinder',0x45322b,0,.103,0,.022,.206,.022,batPivot);
      for(const y of [.194,.214,.553,.576])this.mesh('cylinder',cap,0,y,0,y<.3?.023:.036,.012,y<.3?.023:.036,batPivot);
      this.mesh('sphere',0xc5a374,0,.002,0,.035,.016,.035,batPivot);
    }
    let chair;
    if(appearance.wheelchair){
      chair=new THREE.Group();group.add(chair);chair.name='wheelchair';
      for(const side of[-1,1]){
        const tire=this.mesh('cylinder',0x273439,side*.38,.41,.05,.39,.075,.39,chair);tire.rotation.z=Math.PI/2;
        const hub=this.mesh('cylinder',0xaab4ad,side*.425,.41,.05,.29,.015,.29,chair);hub.rotation.z=Math.PI/2;
        this.box(0x667f8c,side*.29,.65,-.10,.055,.53,.055,chair);
        this.mesh('sphere',0x273439,side*.25,.10,.48,.095,.095,.06,chair);
      }
      this.box(0x305f8a,0,.57,.02,.58,.13,.47,chair);this.box(0x305f8a,0,.80,-.20,.57,.48,.09,chair);
      this.box(0x748a93,0,.17,.53,.5,.055,.24,chair);
      // Static frame/wheels are batched with their own root, fixed on the ground.
    }
    const model = { group, body, torso, head,chair, ...limbs, batPivot, home, number, role,person,appearance, hand: handedness, gloveSide: handedness === 'L' ? 'right' : 'left', lastX: null, lastZ: null, facing: 0, shadow };
    this.batchRig(model);
    if (role !== 'catcher' && role !== 'umpire') {
      model.frontLabel = new THREE.Mesh(this.geometries.label, this.uniformMaterial(home, number, false,person)); model.frontLabel.position.set(0, .30, shirtFront(0,.30)+.014);model.frontLabel.scale.x=physique.chest; torso.add(model.frontLabel);
      model.backLabel = new THREE.Mesh(this.geometries.label, this.uniformMaterial(home, number, true,person)); model.backLabel.position.set(0, .30, playerTorsoSurface(physique,0,.30,-1)-.014);model.backLabel.scale.x=physique.chest; model.backLabel.rotation.y = Math.PI; torso.add(model.backLabel);
    }
    model.heldBall = new THREE.Mesh(this.geometries.sphere, this.material(0xf6f0df));
    model.heldBall.scale.setScalar(.041); model.heldBall.position.set(0, -.025, .045); model.heldBall.visible = false; model[handedness === 'L' ? 'leftHand' : 'rightHand'].add(model.heldBall);
    this.scene.add(group); return model;
  }

  buildActors() {
    this.batter = this.player(false, 1, true, 'batter'); this.batter.group.position.set(1.02, 0, -.04); this.batter.group.rotation.y = -Math.PI / 2;
    this.catcher = this.player(true, 2, false, 'catcher'); this.catcher.group.position.set(0, 0, -2.1);
    this.umpire = this.player(true, 1, false, 'umpire'); this.umpire.group.position.set(.55, 0, -2.75);
    // Draw the solid ball after the ghost runners while retaining depth tests
    // against the real field and defenders, so a runner cannot tint it away.
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(.10, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff6dd, transparent: true })); this.ball.renderOrder = 3; this.scene.add(this.ball);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(.095, .008, 4, 18), new THREE.MeshBasicMaterial({ color: 0xad4939, transparent: true })); seam.renderOrder = 4; this.ball.add(seam);
    this.ballShadow = new THREE.Mesh(this.geometries.disc, new THREE.MeshBasicMaterial({ color: 0x13251b, transparent: true, opacity: .3, depthWrite: false }));
    this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.position.y = .025; this.scene.add(this.ballShadow);
    this.trailData = new Float32Array(18 * 3); const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailData, 3)); trailGeo.setDrawRange(0, 0);
    this.trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf9e7af, transparent: true, opacity: .32, depthWrite: false }));
    this.trail.frustumCulled = false; this.scene.add(this.trail); this.trailLength = 0;
  }

  buildGuides() {
    const zone = STRIKE_ZONE;
    this.zone = new THREE.Group();
    const corners = [], thirds = [], z = -.025, width = zone.right - zone.left, height = zone.top - zone.bottom;
    for (const [x, sx] of [[zone.left, 1], [zone.right, -1]]) for (const [y, sy] of [[zone.bottom, 1], [zone.top, -1]]) {
      corners.push(V(-x, y, z), V(-(x + sx * .095), y, z), V(-x, y, z), V(-x, y + sy * .13, z));
    }
    for (const f of [1 / 3, 2 / 3]) {
      const x = zone.left + width * f, y = zone.bottom + height * f;
      thirds.push(V(-x, zone.bottom, z), V(-x, zone.top, z), V(-zone.left, y, z), V(-zone.right, y, z));
    }
    const brackets = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(corners), new THREE.LineBasicMaterial({ color: 0xfff1ce, transparent: true, opacity: .73, depthTest: false }));
    const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(thirds), new THREE.LineBasicMaterial({ color: 0xf4e8c9, transparent: true, opacity: .17, depthTest: false }));
    this.zone.add(brackets, grid); brackets.renderOrder = grid.renderOrder = 5; this.scene.add(this.zone);
    this.pitchMark = new THREE.Mesh(new THREE.RingGeometry(.043, .059, 24), new THREE.MeshBasicMaterial({ color: 0xf0bd75, transparent: true, opacity: .9, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    this.pitchMark.renderOrder = 7; this.pitchMark.visible = false; this.scene.add(this.pitchMark);
    this.bodyImpact = new THREE.Mesh(new THREE.RingGeometry(.055, .071, 20), new THREE.MeshBasicMaterial({ color: 0xf0cd8b, transparent: true, opacity: .75, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    this.bodyImpact.renderOrder = 7; this.bodyImpact.visible = false; this.scene.add(this.bodyImpact);
    this.aimRing = new THREE.Mesh(new THREE.RingGeometry(.077, .087, 24), new THREE.MeshBasicMaterial({ color: 0xf4ce7b, transparent: true, opacity: .88, side: THREE.DoubleSide, depthTest: false }));
    this.aimRing.renderOrder = 6; this.scene.add(this.aimRing);
    this.aimCross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([V(-.12, 0, 0), V(-.096, 0, 0), V(.096, 0, 0), V(.12, 0, 0), V(0, -.12, 0), V(0, -.096, 0), V(0, .096, 0), V(0, .12, 0)]), new THREE.LineBasicMaterial({ color: 0xf7d994, transparent: true, opacity: .85, depthTest: false }));
    this.aimRing.add(this.aimCross);
    this.selection = new THREE.Mesh(new THREE.RingGeometry(.65, .74, 32), new THREE.MeshBasicMaterial({ color: 0xe9c672, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }));
    this.selection.rotation.x = -Math.PI / 2; this.scene.add(this.selection);
    this.ballMark = new THREE.Mesh(new THREE.RingGeometry(.47, .52, 24), new THREE.MeshBasicMaterial({ color: 0xf5e9bd, transparent: true, opacity: .48, side: THREE.DoubleSide, depthWrite: false }));
    this.ballMark.rotation.x = -Math.PI / 2; this.scene.add(this.ballMark);
    this.runnerSelection = new THREE.Mesh(new THREE.RingGeometry(.43, .52, 24), new THREE.MeshBasicMaterial({ color: 0x89d9dc, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false }));
    this.runnerSelection.rotation.x = -Math.PI / 2; this.runnerSelection.visible = false; this.scene.add(this.runnerSelection);
    this.buildPlayCues();
  }

  buildPlayCues() {
    const ring=(inside,outside,color)=>{
      const object=new THREE.Mesh(new THREE.RingGeometry(inside,outside,24),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,side:THREE.DoubleSide,depthWrite:false}));
      object.rotation.x=-Math.PI/2;object.visible=false;this.scene.add(object);return object;
    };
    this.throwTarget=ring(.78,.92,0xf2cd83);
    this.bagFlashes=Array.from({length:4},()=>ring(.37,.51,0x9ce0cf));
    this.callRing=ring(.50,.63,0xf2cd83);
    this.throwRouteData=new Float32Array(6);
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(this.throwRouteData,3).setUsage(THREE.DynamicDrawUsage));
    this.throwRoute=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xe7c887,transparent:true,opacity:.40,depthWrite:false}));
    this.throwRoute.frustumCulled=false;this.throwRoute.visible=false;this.scene.add(this.throwRoute);
    this.callCard=canvasTexture(256,72,()=>{});this.callCardKey='';
    this.callLabel=new THREE.Sprite(new THREE.SpriteMaterial({map:this.callCard.texture,transparent:true,depthTest:false,depthWrite:false}));
    this.callLabel.renderOrder=8;this.callLabel.visible=false;this.scene.add(this.callLabel);
  }

  updatePlayCues(state, options) {
    const cues=fieldCues(state,options);
    this.throwTarget.visible=!!cues?.target&&cues.guidance;
    this.throwRoute.visible=!!cues?.route&&cues.guidance;
    if(this.throwTarget.visible){this.throwTarget.position.set(-cues.target.x,.055,cues.target.z);this.throwTarget.scale.setScalar(1+Math.sin(state.time*7)*.08);}
    if(this.throwRoute.visible){const {from,to}=cues.route;this.throwRouteData.set([-from.x,.055,from.z,-to.x,.055,to.z]);this.throwRoute.geometry.attributes.position.needsUpdate=true;}
    for(let i=0;i<4;i++){
      const flash=this.bagFlashes[i],arrival=cues?.arrivals[i];flash.visible=!!arrival;
      if(arrival){flash.position.set(-arrival.point.x,.065,arrival.point.z);flash.scale.setScalar(1+arrival.age*1.5);flash.material.opacity=.8*(1-arrival.age/.6);}
    }
    const call=cues?.outcome;this.callLabel.visible=this.callRing.visible=!!call;
    if(!call)return;
    const point=call.point||BASES[call.base];if(!point){this.callLabel.visible=this.callRing.visible=false;return;}
    const safe=call.call==='safe',ink=safe?'#afe4d4':'#f1cb91';
    const label=`${call.type==='tag'?'TAG · ':call.type==='force'?'FORCE · ':''}${safe?'SAFE':'OUT'}`;
    if(label!==this.callCardKey){
      const c=this.callCard.ctx;c.clearRect(0,0,256,72);c.fillStyle='rgba(14,29,27,.86)';c.fillRect(0,0,256,72);
      c.fillStyle=ink;c.fillRect(0,0,5,72);c.font='bold 29px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(label,132,37,236);
      this.callCard.texture.needsUpdate=true;this.callCardKey=label;
    }
    this.callLabel.position.set(-point.x,options.replay?.camera==='tag'?2.38:1.95,point.z);
    const metresPerPixel=2*this.camera.position.distanceTo(this.callLabel.position)*Math.tan(this.camera.fov*Math.PI/360)/Math.max(1,this.height);
    this.callLabel.scale.set(metresPerPixel*92,metresPerPixel*26,1);this.callLabel.material.opacity=call.opacity;
    this.callRing.position.set(-point.x,.075,point.z);this.callRing.scale.setScalar(1+Math.min(call.age,.45)*1.1);
    this.callRing.material.color.set(ink);this.callRing.material.opacity=Math.max(0,.75*(1-call.age/1.4));
  }

  setQuality(quality) { this.quality = normalizeGraphicsQuality(quality); this.applySceneryQuality(); this.adaptiveScale = 1; this.pendingScale = null; this.resize(true); }
  resize(force = false) {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight);
    const cap = this.quality === 'low' ? .85 : this.quality === 'high' ? 2 : this.touch ? 1.1 : 1.25;
    const budget = this.quality === 'high' ? Infinity : this.quality === 'low' ? 1000000 : this.touch ? 850000 : 1600000;
    const dpr = Math.min(devicePixelRatio || 1, cap, Math.sqrt(budget / (w * h))) * (this.quality === 'auto' ? this.adaptiveScale : 1);
    // Avoid reallocating the WebGL drawing buffer every frame (Skyward lesson).
    if (force || w !== this.width || h !== this.height || Math.abs(dpr - (this.dpr || 0)) > .02) {
      this.width = w; this.height = h; this.dpr = dpr;
      this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    }
    this.sizeDirty = false;
  }

  getDiagnostics() {
    return { kind: 'webgl', width: Math.floor(this.width * (this.dpr || 1)), height: Math.floor(this.height * (this.dpr || 1)),
      scale: this.dpr || 1, drawCalls: this.renderer.info?.render?.calls || 0, triangles: this.renderer.info?.render?.triangles || 0,
      sceneryItems: (this.sceneryLayers || []).reduce((total, layer) => total + (layer.visible ? layer.userData.sceneryIds.length : 0), 0) };
  }

  pose(model, x, z, state, { moving = false, facing = model.facing || 0, role = model.role, actor = {}, index = 0 } = {}) {
    const ground=pitcherGroundOffset(state,role,actor);
    model.group.position.set(x, ground, z); model.group.rotation.y = facing; model.facing = facing;
    const p = samplePlayerMotion(state, role, { moving, actor, index, facing });
    model.body.position.set(p.hipX || 0, (.93 + p.hipY)*(model.appearance?.height||1), p.hipZ || 0); model.body.rotation.set(p.lean, 0, p.roll || 0);
    model.torso.rotation.set(0, p.twist, 0); model.head.rotation.set(p.headPitch || 0, p.head, 0);
    model.leftLeg.rotation.set(p.leftHip, p.leftLegTurn || 0, p.leftLegOut); model.rightLeg.rotation.set(p.rightHip, p.rightLegTurn || 0, p.rightLegOut);
    model.leftShin.rotation.set(p.leftKnee,0,0); model.rightShin.rotation.set(p.rightKnee,0,0);
    if (model.batPivot) for (const side of [-1,1]) {
      const name=side<0?'right':'left',leg=model[name+'Leg'],shin=model[name+'Shin'],shoe=model[name+'Shoe'];
      leg.scale.setScalar(1);shoe.rotation.set(0,0,0);shoe.position.set(0,0,0);
      if (!p.batVisible || model.appearance.wheelchair) continue;
      const step=battingFoot(p,model.appearance,side,model.hand==='L'),down=V(0,-1,0);
      leg.scale.setScalar(step.scale);
      leg.quaternion.setFromUnitVectors(down,step.knee.clone().sub(step.hip).normalize());
      shin.quaternion.setFromUnitVectors(down,step.ankle.clone().sub(step.knee).normalize());
      shoe.quaternion.copy(model.body.quaternion).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(step.pitch,step.turn,0,'YXZ')));
      shoe.quaternion.premultiply(shin.quaternion.clone().invert());
      shoe.position.set(0,.40,0).applyQuaternion(shoe.quaternion).addScaledVector(down,.40);
      shin.quaternion.premultiply(leg.quaternion.clone().invert());
    }
    model.leftArm.rotation.set(p.leftArm, 0, p.leftSpread); model.rightArm.rotation.set(p.rightArm, 0, p.rightSpread);
    model.leftArm.scale.setScalar(1);model.rightArm.scale.setScalar(1);
    model.leftForearm.rotation.set(p.leftElbow,0,0); model.rightForearm.rotation.set(p.rightElbow,0,0);
    if(model.role==='catcher'){
      const mitt=model[model.gloveSide+'Hand'];
      mitt.quaternion.identity();
      mitt.scale.setScalar(1);
      if(p.pocket?.weight>0){
        const {x,y,z,weight}=p.pocket;
        this.reachHand(model,model.gloveSide,V(-x,y,z),weight);
        // Keep the pocket open to the pitcher as the elbow bends around it.
        mitt.parent.getWorldQuaternion(mitt.quaternion).invert();
        mitt.scale.setScalar(1/model[model.gloveSide+'Arm'].scale.x);
      }
    }
    if (model.batPivot) {
      model.batPivot.visible = p.batVisible; model.batPivot.rotation.set(...p.bat);
      model.batPivot.position.set(p.batX??0,p.batHeight,p.batReach);
      if (p.batVisible) {
        model.group.updateMatrixWorld(true);
        const lefty=model.hand==='L', top=lefty?'left':'right', bottom=lefty?'right':'left';
        const rear=battingElbow(p,true,lefty?1:-1);
        this.reachHand(model,bottom,model.batPivot.localToWorld(V(0,.055,0)),1,battingElbow(p,false,lefty?-1:1));
        this.reachHand(model,top,model.batPivot.localToWorld(V(0,p.batTopGrip,0)),p.batTopGripWeight,rear);
        if(p.routineHand)this.reachHand(model,top,model.torso.localToWorld(V(...p.routineHand)),p.routineHandWeight,rear);
      }
    }
    model.shadow.position.y=ground?.228-ground:.018;
    model.shadow.scale.set(p.slide ? .8 : .43, p.slide ? .25 : .34, 1);
    model.lastX = x; model.lastZ = z; return p;
  }

  reachHand(model, side, target, weight = 1, bend = null) {
    if(weight<=0)return;
    model.group.updateMatrixWorld(true);
    // Scratch vectors are shared by sequential IK calls. Do not allocate seven
    // vectors per hand, per frame while the batter and pitcher are close up.
    const ik=this.armIK ||= {target:V(),local:V(),direction:V(),plane:V(),elbow:V(),end:V(),down:V(0,-1,0)};
    const arm = model[`${side}Arm`], forearm = model[`${side}Forearm`];
    if(weight<1)model[`${side}Hand`].getWorldPosition(ik.target).lerp(target,weight);else ik.target.copy(target);
    const local = model.torso.worldToLocal(ik.local.copy(ik.target)).sub(arm.position);
    // Retarget a fixed release/contact anchor across short and tall bodies.
    // A bounded chain extension is only applied while reaching; pose() restores
    // the resting proportions next frame. The actual ball never moves to fit.
    const stretch=clamp(local.length()/.572,1,1.65),upper=.29*stretch,lower=.285*stretch;
    arm.scale.setScalar(stretch);
    const distance = clamp(local.length(), .04, .572*stretch);
    const direction = ik.direction.copy(local).normalize(), plane = bend ? ik.plane.fromArray(bend) : ik.plane.set(side === 'right' ? -1 : 1, .15, -.25);
    plane.addScaledVector(direction, -plane.dot(direction)).normalize();
    const cos = clamp((upper * upper + distance * distance - lower * lower) / (2 * upper * distance), -1, 1);
    const elbow = ik.elbow.copy(direction).multiplyScalar(upper * cos).addScaledVector(plane, upper * Math.sqrt(Math.max(0, 1 - cos * cos)));
    arm.quaternion.setFromUnitVectors(ik.down, elbow.normalize()); arm.updateMatrixWorld(true);
    const end = arm.worldToLocal(ik.end.copy(ik.target)).sub(forearm.position).normalize();
    forearm.quaternion.setFromUnitVectors(ik.down, end);
    model.group.updateMatrixWorld(true);
  }

  render(state, dt = 1 / 60, options = {}) {
    if (this.contextLost) return;
    const parkId = resolveParkId(state?.options?.park ?? options.park ?? this.parkId);
    if (parkId !== (this.parkId || 'harbor')) this.setPark(parkId);
    dt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0, .08);
    // ResizeObserver and the app's resize handler cover actual layout changes.
    // Reading clientWidth here after HUD writes forced layout on every frame.
    if (this.sizeDirty) this.resize();
    this.frameAverage = mix(this.frameAverage, dt || 1 / 60, .02);
    const menu = Boolean(options.menu || !state), t = state?.time || 0;
    this.menuTime += dt;
    const phase = state?.phase || 'ready', brawl = !menu && presentationBrawl(state),returningBall=menu?null:presentationBallReturn(state);
    // Optional property chains require a null absent scene, not boolean false.
    const celebration = menu ? null : presentationCelebration(state, options), replay = !!options.replay?.active;
    const shot = !menu && (tagReplayShot(state, this.width < this.height, options) || broadcastShot(state, this.width < this.height, options));
    const overview=parkCamera(this.parkId,state,options,this.width/this.height,this.menuTime);
    const revision=overview?'park/'+this.parkId+'/'+(menu?options.tourView||'aerial':'half'):broadcastRevision(state,options,shot);
    const cut=this.broadcastKey!==revision&&(!!overview||this.broadcastKey!=null);
    if (cut) { this.trailLength = 0; this.lastTick = -1; }
    this.broadcastKey = revision;
    this.qualityAge = (this.qualityAge || 0) + dt;
    if (this.quality === 'auto' && this.qualityAge >= 2) {
      if (this.frameAverage > .025) this.pendingScale = Math.max(.60, this.adaptiveScale - .12);
      else if (this.frameAverage < .018 && this.qualityAge >= 10) this.pendingScale = Math.min(1, this.adaptiveScale + .04);
      if (this.pendingScale != null) this.qualityAge = 0;
    }
    const safeToResize = menu || options.paused || ['ready', 'result', 'half', 'final'].includes(phase);
    if (safeToResize && this.pendingScale != null) {
      const changed = Math.abs(this.pendingScale - this.adaptiveScale) > .001;
      this.adaptiveScale = this.pendingScale; this.pendingScale = null;
      if (changed) this.resize(true);
    }
    const fielding = !menu && (phase === 'live' || (phase === 'result' && !!state?.play));
    const aim = options.aim || { x: 0, y: 0 }, guidance = options.guidance || state?.guidance || 'simple';
    if(overview){
      this.targetCamera.copy(overview.eye);this.targetLook.copy(overview.look);
    } else if (shot) {
      this.targetCamera.set(shot.eye.x, shot.eye.y, shot.eye.z); this.targetLook.set(shot.look.x, shot.look.y, shot.look.z);
    } else if (brawl) {
      const shot = brawlCamera(state, this.width < this.height);
      this.targetCamera.set(shot.eye.x, shot.eye.y, shot.eye.z); this.targetLook.set(shot.look.x, shot.look.y, shot.look.z);
    } else if (fielding) {
      const b = state.ball || { x: 0, y: 0, z: 40 };
      this.targetCamera.set(-b.x * .24, 25 + clamp(b.y * .25, 0, 13), -18 + clamp(b.z * .18, 0, 20));
      this.targetLook.set(-b.x * .65, Math.max(2, b.y * .38), Math.max(27, b.z * .68));
    } else {
      const battingView=plateView(this.width/this.height);
      this.targetCamera.copy(battingView.eye);this.targetLook.copy(battingView.look);
    }
    const ease = 1 - Math.exp(-dt * (menu ? 1.5 : fielding ? 5.5 : 7));
    // Starting a game settles immediately; subsequent baseball camera cuts ease.
    if (cut || this.wasMenu && !menu) { this.camera.position.copy(this.targetCamera); this.look.copy(this.targetLook); }
    else { this.camera.position.lerp(this.targetCamera, ease); this.look.lerp(this.targetLook, ease); }
    const fov = overview ? overview.fov : shot ? shot.fov : brawl ? brawlCamera(state, this.width < this.height).fov : fielding ? (this.width / this.height < 1 ? 71 : 58) : plateView(this.width/this.height).fov;
    this.camera.fov = cut ? fov : mix(this.camera.fov, fov, ease); this.camera.updateProjectionMatrix(); this.camera.lookAt(this.look); this.wasMenu = menu;
    if(this.sky)this.sky.position.copy(this.camera.position);
    if(this.scene.fog){
      const distance=this.camera.position.distanceTo(this.look);
      this.scene.fog.near=125+distance*.87;this.scene.fog.far=310+distance;
    }

    const fallback = [ ['P',0,18.44],['1B',19,21],['2B',12,35],['SS',-12,35],['3B',-21,21],['LF',-48,73],['CF',0,88],['RF',48,73] ];
    const fielders = state?.fielders?.length ? state.fielders : fallback.map(([role,x,z], id) => ({ id, role, x, z }));
    const homeDefense = !state || state.battingSide === 0;
    const batterActor = presentationBatter(state), batterHand = batterActor.hand || 'R';
    const appearanceTeams=[getRoster(0,state).id,getRoster(1,state).id].join('/');
    if (this.homeDefense !== homeDefense || this.appearanceTeams !== appearanceTeams) {
      this.appearanceTeams=appearanceTeams;
      this.homeDefense = homeDefense;
      for (const model of this.models.values()) this.releaseModel(model); this.models.clear();
      this.releaseModel(this.batter); this.batter = this.player(!homeDefense, batterActor.number || 1, true, 'batter', batterHand,batterActor);
      const catcherPerson=state?.fielders?.find(f=>f.id==='C');
      this.releaseModel(this.catcher); this.catcher = this.player(homeDefense, catcherPerson?.number || 2, false, 'catcher',catcherPerson?.throws||'R',catcherPerson);
      for (const model of this.runnerModels) this.releaseModel(model); this.runnerModels = [];
      for (const model of this.celebrationModels || []) this.releaseModel(model); this.celebrationModels = [];
    }
    const currentCatcher=fielders.find(f=>f.id==='C'||f.role==='C');
    if(currentCatcher && this.catcher.identityKey!==this.playerKey(homeDefense,currentCatcher.number||2,false,'catcher',currentCatcher.throws||'R',currentCatcher)){this.releaseModel(this.catcher);this.catcher=this.player(homeDefense,currentCatcher.number||2,false,'catcher',currentCatcher.throws||'R',currentCatcher);}
    const alpha = clamp(options.interpolationAlpha ?? 1, 0, 1), active = new Set();
    for (const p of fielders) {
      const catching = p.role === 'C' || p.role === 'catcher' || p.id === 'C';
      if (catching && !fielding) continue;
      const id = String(p.id); active.add(id);
      const pitcher = p.role === 'P' || p.role === 'pitcher' || p.id === 'P';
      const actor = pitcher ? brawl ? { ...brawl.fighters[1], id: p.id } : { ...p, ...getPitcher(state), playerId:getPitcher(state).id, id: p.id, x: p.x, z: p.z } : p;
      const actorRole = catching ? 'catcher' : pitcher ? 'pitcher' : 'fielder', hand = presentationHand(state, actorRole, actor);
      if (!catching && this.models.get(id)?.identityKey !== this.playerKey(homeDefense,actor.number||this.models.size+3,false,actorRole,hand,actor)) { this.releaseModel(this.models.get(id)); this.models.delete(id); }
      if (!catching && !this.models.has(id)) this.models.set(id, this.player(homeDefense, actor.number || this.models.size + 3, false, actorRole, hand,actor));
      const model = catching ? this.catcher : this.models.get(id), x = brawl && pitcher ? -actor.x : -mix(p.prevX ?? p.x, p.x, alpha), z = brawl && pitcher ? actor.z : mix(p.prevZ ?? p.z, p.z, alpha);
      this.numberPlayer(model, actor.number || model.number);
      const dx = -(p.x - (p.prevX ?? p.x)), dz = p.z - (p.prevZ ?? p.z), moving = Math.hypot(dx, dz) > .001;
      let direction = moving ? Math.atan2(dx, dz) : model.facing || Math.atan2(-x, -z);
      if (pitcher && ['ready', 'windup', 'pitch'].includes(phase)) direction = Math.PI;
      if (brawl) direction = pitcher ? actor.displayFacing : Math.atan2(-x, 18.1 - z);
      const source = state?.play?.fielder === p.id, throwData = state?.play?.throw;
      if (source && ['held', 'throw'].includes(state?.play?.stage)) {
        const base = throwData?.base ?? state.play.throwBase ?? state.play.queuedBase ?? 1, target = throwData?.to || BASES[base] || BASES[1];
        direction = Math.atan2(-target.x - x, target.z - z);
      }
      const swipe=tagReach(state,p);
      if(swipe)direction=swipe.facing;
      this.pose(model, x-(swipe?.plantX||0), z+(swipe?.plantZ||0), state, { moving, facing: direction, role: actorRole, actor, index: this.models.size });
      model.group.visible = true;
      model.heldBall.visible = pitcher && !fielding && ['ready', 'windup'].includes(phase)&&!returningBall;
      if(pitcher&&returningBall&&returningBall.progress>.62){
        const target=returningBall.end,weight=smooth((returningBall.progress-.62)/.38);
        this.reachHand(model,model.gloveSide,V(-target.x,target.y,target.z),weight);
      }
      const release = state?.pitch ? t - state.pitch.releaseAt : -100;
      if (pitcher && !fielding && !brawl && release > -.15 && release < .14) {
        const start = state.pitch.start;
        this.reachHand(model, hand === 'L' ? 'left' : 'right', V(-start.x, start.y, start.z),releaseHandBlend(release));
      }
      if (source && throwData?.kind !== 'carry' && state?.play?.stage === 'throw' && t - (throwData?.startedAt ?? t) < .05) {
        const from = throwData?.from;
        if (from) this.reachHand(model, hand === 'L' ? 'left' : 'right', V(-from.x, from.y, from.z));
      }
      if(swipe)this.reachHand(model,model.gloveSide,V(-swipe.x,swipe.y,swipe.z),swipe.weight);
      if (model.frontLabel) { const near = this.camera.position.distanceTo(model.group.position) < 52; model.frontLabel.visible = model.backLabel.visible = near; }
    }
    for (const [id, model] of this.models) model.group.visible = active.has(id);

    if (this.batter.identityKey !== this.playerKey(!homeDefense,batterActor.number||1,true,'batter',batterHand,batterActor)) { this.releaseModel(this.batter); this.batter = this.player(!homeDefense, batterActor.number || 1, true, 'batter', batterHand,batterActor); }
    this.numberPlayer(this.batter, state?.play?.batter?.number || batterActor.number || 1);
    const battingActor = brawl ? brawl.fighters[0] : batterActor;
    this.pose(this.batter, brawl ? -battingActor.x : batterHand === 'L' ? -1.02 : 1.02, brawl ? battingActor.z : -.04, state, { moving: !!brawl && battingActor.moving, facing: brawl ? battingActor.displayFacing : (batterHand === 'L' ? 1 : -1) * Math.PI / 2, role: 'batter', actor: battingActor });
    const followThrough=finishingSwing(state);
    this.batter.group.visible = !celebration && (!fielding || followThrough);
    if (brawl) {
      const enter = brawl.charge, separate = brawl.separate;
      this.pose(this.catcher, mix(0, -1.65 + separate * .55, enter), mix(-2.1, 17.1, enter), state, { moving: brawl.stage === 'charge', facing: .35, role: 'catcher' });
    } else if (!fielding) this.pose(this.catcher, -catcherSlot(currentCatcher), -2.1, state, { facing: 0, role: 'catcher',actor:currentCatcher||{} });
    if(returningBall&&returningBall.progress<.12){
      const target=returningBall.start;
      this.reachHand(this.catcher,this.catcher.hand==='L'?'left':'right',V(-target.x,target.y,target.z),1-smooth(returningBall.progress/.12));
    }
    this.catcher.group.visible = !celebration;
    // The broadcast camera occupies the umpire's view; his model is shown in the
    // establishing shot, without placing his head across the live strike zone.
    this.umpire.group.visible = menu && options.tourView!=='plate' || !!brawl;
    if (brawl) this.pose(this.umpire, .35, mix(-2.75, 19.4 - brawl.separate * 1.3, brawl.charge), state, { facing: Math.PI, moving: brawl.stage === 'charge', role: 'umpire' });
    else if (menu) this.pose(this.umpire, .55, -2.75, state, { facing: 0, role: 'catcher' });

    const runners = state?.runners || [];
    for (let i = 0; i < Math.max(runners.length, this.runnerModels.length); i++) {
      const original = runners[i], runner=presentationRunner(state,original);
      if (runner && this.runnerModels[i]?.identityKey !== this.playerKey(!homeDefense,runner.number||1,false,'runner','R',runner)) { this.releaseModel(this.runnerModels[i]); this.runnerModels[i] = this.player(!homeDefense,runner.number||1,false,'runner','R',runner); }
      const model = this.runnerModels[i]; if (!model) continue;
      model.group.visible = !!runner && !menu && !celebration && !(followThrough && runner.id===state.play.batter.id) && (!brawl || runner.playerId !== state.brawl.batter.id);
      if (runner) {
        this.numberPlayer(model, runner.number || 1);
        this.setRunnerOpacity(model, options.runnerOpacity, runner.presentationOpacity ?? 1);
        const x = -mix(runner.prevX ?? runner.x, runner.x || 0, alpha), z = mix(runner.prevZ ?? runner.z, runner.z || 0, alpha);
        const dx = -(runner.x - (runner.prevX ?? runner.x)), dz = runner.z - (runner.prevZ ?? runner.z);
        const moving = Math.hypot(dx, dz) > .0005;
        const target = BASES[runner.targetBase ?? Math.min(4, (runner.fromBase || 0) + 1)];
        const direction = runner.displayFacing ?? (moving ? Math.atan2(dx, dz) : model.facing || (target ? Math.atan2(-target.x - x, target.z - z) : 0));
        this.pose(model, x, z, state, { moving, facing: direction, role: 'runner', actor: runner, index: i });
        if (model.frontLabel) { const near = this.camera.position.distanceTo(model.group.position) < 52; model.frontLabel.visible = model.backLabel.visible = near; }
      }
    }
    const selectedRunner = runners.find(r => r.id === options.selectedRunnerId && !r.out && !r.scored);
    this.runnerSelection.visible = !!selectedRunner && !menu && !brawl && !celebration && !replay;
    if (selectedRunner) this.runnerSelection.position.set(-selectedRunner.x, .035, selectedRunner.z);

    this.celebrationModels ||= [];
    for (let i = 0; i < Math.max(celebration?.actors.length || 0, this.celebrationModels.length); i++) {
      const actor = celebration?.actors[i];
      if (actor && this.celebrationModels[i]?.identityKey !== this.playerKey(!homeDefense, actor.number || 1, false, 'runner', 'R', actor)) {
        this.releaseModel(this.celebrationModels[i]); this.celebrationModels[i] = this.player(!homeDefense, actor.number || 1, false, 'runner', 'R', actor);
      }
      const model = this.celebrationModels[i]; if (!model) continue;
      model.group.visible = !!actor;
      if (actor) this.pose(model, -actor.x, actor.z, state, { role: 'runner', actor, facing: actor.displayFacing, index: i });
    }

    const ball = returningBall || state?.ball;
    const ballInMotion = ['pitch', 'live'].includes(phase) || !!state?.homeRun?.active;
    this.ball.visible = !menu && !brawl && !celebration && !!ball?.visible && !pastCatcher(state);
    this.ballShadow.visible = this.ball.visible; this.ballMark.visible = this.ball.visible && fielding && !state?.homeRun && !replay && guidance !== 'expert';
    if (ball) {
      const alpha = clamp(options.interpolationAlpha ?? 1, 0, 1);
      const x = mix(ball.prevX ?? ball.x, ball.x, alpha), y = mix(ball.prevY ?? ball.y, ball.y, alpha), z = mix(ball.prevZ ?? ball.z, ball.z, alpha);
      this.ball.position.set(-x, y, z);
      const flutter=state?.pitch?.flutter;
      if(phase==='pitch'&&Number.isFinite(flutter?.spinRps)){
        const spin=(state.time-state.pitch.releaseAt)*TAU*flutter.spinRps;
        this.ball.rotation.set(.35+spin*.24,spin,.7+spin*.16);
      }else this.ball.rotation.set(t * 12, t * 16, t * 8);
      const possession = possessionFielder(state);
      if (possession && fielding) {
        const holder = possession.id === 'C' ? this.catcher : this.models.get(String(possession.id));
        if (holder) {
          holder.group.updateMatrixWorld(true);
          const transferAge = t - (state.play.heldAt ?? t);
          const tagging=tagReach(state, possession);
          (transferAge < .14 || tagging ? holder[`${holder.gloveSide}Hand`] : holder[holder.hand === 'L' ? 'leftHand' : 'rightHand']).getWorldPosition(this.ball.position);
        }
      }
      // A modest visual ball scale keeps it legible on a phone; physics radius is unchanged.
      this.ball.scale.setScalar(fielding ? clamp(this.camera.position.distanceTo(this.ball.position) / 45, 1.2, 3) : 1.15);
      this.ballShadow.position.set(this.ball.position.x, .028, this.ball.position.z); this.ballShadow.scale.setScalar(.18 + Math.min(y, 20) * .018);
      this.ballMark.position.set(-x, .035, z);
      if (possession && fielding) this.trailLength=0;
      else if (state.tick !== this.lastTick && this.ball.visible && ballInMotion) {
        this.trailData.copyWithin(3, 0, 51); this.trailData[0] = -x; this.trailData[1] = y; this.trailData[2] = z;
        this.trailLength = Math.min(18, this.trailLength + 1);
        this.trail.geometry.attributes.position.needsUpdate = true; this.trail.geometry.setDrawRange(0, this.trailLength);
      }
    }
    if (!ballInMotion) this.trailLength = 0;
    this.trail.visible = !menu && this.ball.visible && this.trailLength > 1;
    this.lastTick = state?.tick;
    this.zone.visible = !menu && !brawl && !fielding && !replay && guidance !== 'expert' && !['half', 'final'].includes(phase);
    // A completed pitch may be reviewed; an active pitch never exposes its
    // destination or a live ball/strike classification.
    this.pitchMark.visible = !menu && !replay && !state?.homeRun && phase === 'result' && !!state?.pitch?.resolved && !state.pitch.hitByPitch && guidance !== 'expert';
    if (this.pitchMark.visible) {
      const crossing = state.pitch.target;
      this.pitchMark.position.set(-crossing.x, crossing.y, -.04);
      this.pitchMark.material.color.set(inStrikeZone(crossing) ? 0xefbf77 : 0x88d0d7);
    }
    const impact = state?.pitch?.hitByPitch, impactAge = impact ? t - impact.at : -1;
    this.bodyImpact.visible = !menu && !brawl && !state?.swing && impactAge >= 0 && impactAge < .22;
    if (this.bodyImpact.visible) {
      this.bodyImpact.position.set(-impact.point.x, impact.point.y, impact.point.z);
      this.bodyImpact.quaternion.copy(this.camera.quaternion); this.bodyImpact.scale.setScalar(1 + impactAge * 7);
      this.bodyImpact.material.opacity = .75 * (1 - impactAge / .22);
    }
    if (brawl) {
      const struck = brawl.fighters.find(actor => { const hit = state.brawl.fighters[actor.brawlSide]?.hitAt; return hit != null && t - hit >= 0 && t - hit < .18; });
      if (struck) {
        const age = t - state.brawl.fighters[struck.brawlSide].hitAt;
        this.bodyImpact.visible = true; this.bodyImpact.position.set(-struck.x, 1.25, struck.z);
        this.bodyImpact.quaternion.copy(this.camera.quaternion); this.bodyImpact.scale.setScalar(1 + age * 9); this.bodyImpact.material.opacity = .65 * (1 - age / .18);
      }
    }
    this.aimRing.visible = !options.tourView && !menu && !brawl && !fielding && !replay && !['half', 'final', 'result'].includes(phase);
    const aimArea = options.batting === false ? PITCH_AIM_AREA : AIM_AREA;
    this.aimRing.position.set(-(aim.x || 0) * aimArea.x, aimArea.centerY + (aim.y || 0) * aimArea.y, -.045);
    const fielder = possessionFielder(state);
    this.selection.visible = !menu && fielding && !replay && !state?.homeRun && !!fielder;
    if (fielder) this.selection.position.set(-fielder.x, .035, fielder.z);
    this.updatePlayCues(state, options);
    if (!menu) this.updateBoard(state);
    this.updateEffects(state, menu, t);
    this.renderer.render(this.scene, this.camera);
  }

  project(x, y, z) {
    const p = this.scratch.set(-x, y, z).project(this.camera);
    return { x: (p.x * .5 + .5) * this.width, y: (-p.y * .5 + .5) * this.height, visible: p.z > -1 && p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2 };
  }
  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.resizeObserver?.disconnect();
    for (const model of [...(this.runnerMaterialModels || [])]) this.releaseRunnerMaterials(model);
    const geometries = new Set(), materials = new Set(), textures = new Set();
    const collect = o => { if (o.geometry) geometries.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { materials.add(m); if (m.map) textures.add(m.map); } };
    this.scene.traverse(collect);
    for (const template of this.playerTemplates?.values() || []) template.group.traverse(collect);
    for (const material of this.uniformMaterials?.values() || []) { materials.add(material); if (material.map) textures.add(material.map); }
    for (const t of textures) t.dispose(); for (const m of materials) m.dispose(); for (const g of geometries) g.dispose(); this.renderer.dispose();
  }
}
