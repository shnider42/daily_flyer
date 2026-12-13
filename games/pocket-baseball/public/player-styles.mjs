/**
 * Presentation-only player proportions and batting personalities.
 * Body values shape mesh width and depth; individual stature lives in the
 * roster. They never select a playing rating. Stance and swing values are offsets
 * and multipliers for the shared pose sampler; contact timing stays unchanged.
 */
const freeze = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};

export const BODY_TYPES = freeze({
  balanced: {id:'balanced',label:'Balanced build',description:'Even shoulders, torso and legs.',
    shoulders:1,chest:1,waist:1,hips:1,upperArm:1,forearm:1,thigh:1,calf:1,depth:1,belly:0},
  lean: {id:'lean',label:'Lean build',description:'Narrow torso and lighter arms and legs.',
    shoulders:.90,chest:.81,waist:.76,hips:.84,upperArm:.78,forearm:.81,thigh:.82,calf:.78,depth:.86,belly:0},
  broad: {id:'broad',label:'Broad shoulders',description:'Wider shoulders and chest, with a tapered waist.',
    shoulders:1.26,chest:1.20,waist:.92,hips:.98,upperArm:1.17,forearm:1.07,thigh:1.03,calf:.96,depth:1.03,belly:0},
  stocky: {id:'stocky',label:'Stocky build',description:'A fuller torso with thicker arms and legs.',
    shoulders:1.13,chest:1.22,waist:1.27,hips:1.19,upperArm:1.20,forearm:1.14,thigh:1.24,calf:1.16,depth:1.10,belly:.018},
  compact: {id:'compact',label:'Compact build',description:'Narrower shoulders over a solid waist and legs.',
    shoulders:.93,chest:1.01,waist:1.08,hips:1.10,upperArm:1.03,forearm:1.02,thigh:1.16,calf:1.09,depth:1.05,belly:.012},
  solid: {id:'solid',label:'Solid build',description:'A broad midsection and a sturdy lower body.',
    shoulders:1.10,chest:1.17,waist:1.32,hips:1.28,upperArm:1.12,forearm:1.09,thigh:1.29,calf:1.20,depth:1.15,belly:.025},
  rangy: {id:'rangy',label:'Rangy build',description:'Open shoulders above a slim torso and fine limbs.',
    shoulders:1.08,chest:.88,waist:.79,hips:.85,upperArm:.86,forearm:.79,thigh:.89,calf:.80,depth:.89,belly:0},
  tapered: {id:'tapered',label:'Tapered build',description:'Defined shoulders and thighs around a narrow waist.',
    shoulders:1.15,chest:1.12,waist:.79,hips:.94,upperArm:1.11,forearm:1.02,thigh:1.12,calf:.97,depth:.96,belly:0},
  wiry: {id:'wiry',label:'Wiry build',description:'Very slender limbs and a narrow, shallow torso.',
    shoulders:.84,chest:.75,waist:.72,hips:.77,upperArm:.72,forearm:.73,thigh:.75,calf:.72,depth:.82,belly:0},
  heavyweight: {id:'heavyweight',label:'Heavy build',description:'A deep, rounded waist, wide hips and full upper arms.',
    shoulders:1.20,chest:1.31,waist:1.56,hips:1.34,upperArm:1.28,forearm:1.18,thigh:1.32,calf:1.20,depth:1.22,belly:.045},
  barrel: {id:'barrel',label:'Barrel build',description:'A rounded middle above relatively lighter arms and legs.',
    shoulders:1.04,chest:1.18,waist:1.44,hips:1.16,upperArm:1.04,forearm:.98,thigh:1.06,calf:.98,depth:1.20,belly:.065},
  powerful: {id:'powerful',label:'Muscular build',description:'A thick upper chest, defined arms and strong thighs.',
    shoulders:1.27,chest:1.30,waist:1.03,hips:1.09,upperArm:1.34,forearm:1.22,thigh:1.29,calf:1.14,depth:1.14,belly:0},
});

const routine=(id,label,description,duration,signature=false)=>({id,label,description,duration,signature});
export const BATTING_ROUTINES=freeze({
  settle:routine('settle','Quiet settle','A small breath, planted feet and an ordinary bat waggle.',1.15),
  batTap:routine('batTap','Plate tap','A short tap beside the plate, then a relaxed return to the shoulder.',1.35),
  shoulderRoll:routine('shoulderRoll','Shoulder roll','A loose shoulder turn and easy practice cut before settling.',1.45),
  toeSet:routine('toeSet','Toe set','A small toe scrape and weight shift before setting the feet.',1.30),
  gloveTaps:routine('gloveTaps','Gloves and toe taps','Alternating glove adjustments and quick toe taps before the hands settle.',2.15,true),
  handClap:routine('handClap','Clap and settle','The palms come together, then a broad, measured settle with the bat.',1.95,true),
  batWaggle:routine('batWaggle','Fast bat waggle','A fast, pronounced bat waggle behind the shoulder that settles before delivery.',1.80,true),
  batPoint:routine('batPoint','Bat point and sleeve','An upright bat held toward the pitcher, a sleeve touch, then the hitting stance.',2.05,true),
  tallSet:routine('tallSet','Towering set','A tall, quiet stretch with the bat held high and a measured reach.',1.85,true),
  highHands:routine('highHands','High hands bob','Close feet and very high, separated hands bob before joining on the bat.',1.95,true),
});

export function resolveBattingRoutine(actor={}) {
  const id=actor?.appearance?.battingRoutine;
  return typeof id==='string'&&Object.hasOwn(BATTING_ROUTINES,id)?BATTING_ROUTINES[id]:BATTING_ROUTINES.settle;
}

// All joint and bat values are additive offsets from the balanced pose.
// stride/coil are load multipliers; waggle/rate drive only the waiting pose.
const STANCE_DEFAULTS = {
  hipY:0,hipX:0,hipZ:0,lean:0,twist:0,head:0,
  leftHip:0,rightHip:0,leftKnee:0,rightKnee:0,
  leftLegOut:0,rightLegOut:0,leftLegTurn:0,rightLegTurn:0,
  batHeight:0,batReach:0,batTilt:0,batYaw:0,batAngle:0,
  waggle:.035,waggleRate:3.2,stride:1,coil:1,
};
const stance = (id,label,description,values={}) => ({id,label,description,...STANCE_DEFAULTS,...values});
export const BATTING_STANCES = freeze({
  balanced:stance('balanced','Balanced','An even setup with a small bat waggle.'),
  upright:stance('upright','Upright','A taller setup with quieter feet and the bat held high.',
    {hipY:.06,lean:-.04,leftKnee:-.08,rightKnee:-.07,batHeight:.08,batReach:-.035,batTilt:.10,batAngle:.15,waggle:.022,waggleRate:2.4,stride:.80,coil:.90}),
  crouched:stance('crouched','Crouched','Bent knees and a lower center of gravity, with the hands closer to the belt.',
    {hipY:-.09,lean:.055,leftHip:-.12,rightHip:-.10,leftKnee:.18,rightKnee:.17,leftLegOut:.025,rightLegOut:-.025,batHeight:-.07,batReach:.015,batTilt:-.10,waggle:.018,waggleRate:2.8,stride:1.10,coil:1.05}),
  open:stance('open','Open','A turned front foot and slightly open chest that coil into the swing.',
    {hipX:-.035,hipZ:.018,twist:.18,head:-.13,leftHip:-.08,rightHip:.04,leftLegOut:.06,rightLegOut:-.025,leftLegTurn:.25,rightLegTurn:.08,batHeight:.015,batReach:.025,batTilt:-.035,batAngle:-.17,waggle:.045,waggleRate:3.5,stride:1.15,coil:1.12}),
  closed:stance('closed','Closed','The front shoulder stays tucked, with a more coiled starting position.',
    {hipX:.035,hipZ:-.025,twist:-.16,head:.12,leftHip:.04,rightHip:-.08,leftLegOut:-.01,rightLegOut:.01,leftLegTurn:-.16,rightLegTurn:-.10,batReach:-.025,batYaw:-.14,batAngle:.10,waggle:.030,waggleRate:2.9,stride:1.05,coil:1.18}),
  wide:stance('wide','Wide base','The feet spread farther apart, with a short stride and a steady upper body.',
    {hipY:-.065,lean:.02,leftHip:-.04,rightHip:-.04,leftKnee:.10,rightKnee:.08,leftLegOut:.13,rightLegOut:-.13,leftLegTurn:.10,rightLegTurn:-.10,batHeight:-.02,batReach:.035,batTilt:-.05,waggle:.020,waggleRate:2.3,stride:.72,coil:.95}),
  highHands:stance('highHands','High hands','The bat starts above the shoulder with a visible waggle before the load.',
    {hipY:.025,lean:-.025,leftKnee:-.025,rightKnee:-.02,batHeight:.145,batReach:-.055,batTilt:.20,batYaw:.04,batAngle:.24,waggle:.055,waggleRate:3.1,stride:1.05,coil:1.10}),
  lowHands:stance('lowHands','Low hands','The hands begin low and forward, lifting into the hitting position.',
    {hipY:-.025,lean:.03,leftKnee:.05,rightKnee:.06,batHeight:-.13,batReach:.06,batTilt:-.18,batYaw:-.04,batAngle:-.28,waggle:.042,waggleRate:3.7,stride:1.12,coil:.90}),
});

const SWING_DEFAULTS = {load:1,legLift:1,stride:1,rotation:1,lift:1,finishHeight:0,wrap:1,recovery:1,finishHands:2};
const swing = (id,label,description,values={}) => ({id,label,description,...SWING_DEFAULTS,...values});
export const SWING_STYLES = freeze({
  compact:swing('compact','Compact swing','A small load, short stride and quick, contained finish.',
    {load:.78,legLift:.65,stride:.78,rotation:.80,lift:.62,finishHeight:-.04,wrap:.66,recovery:.82}),
  level:swing('level','Level swing','An even stride and a level extension through the hitting position.',
    {legLift:.88,lift:.75,finishHeight:-.015,wrap:.98}),
  uppercut:swing('uppercut','Uppercut finish','A rising finish with a stronger upward extension after contact.',
    {load:1.10,legLift:1.10,stride:1.05,rotation:1.06,lift:1.33,finishHeight:.14,wrap:1.06,recovery:1.12}),
  longArc:swing('longArc','Long arc','A longer load and stride, followed by a broad wraparound finish.',
    {load:1.16,legLift:1.10,stride:1.18,rotation:1.20,lift:1.08,finishHeight:.055,wrap:1.25,recovery:1.16,finishHands:1}),
  twoHand:swing('twoHand','Two-handed finish','Both hands stay together as the bat finishes firmly around the shoulder.',
    {load:.98,legLift:.92,stride:.95,rotation:1.10,lift:.94,finishHeight:.01,wrap:.82,recovery:.95}),
  oneHand:swing('oneHand','One-handed finish','The top hand lets go after contact for a loose, extended follow-through.',
    {load:1.06,legLift:1.02,stride:1.08,rotation:1.15,lift:1.15,finishHeight:.08,wrap:1.20,recovery:1.10,finishHands:1}),
});

// Resolve to a fixed set of shared records. Sampling a live/replay actor
// neither creates a per-frame style object nor grows a cache with player IDs.
const resolved = freeze(Object.fromEntries(Object.keys(BODY_TYPES).map(bodyType => [bodyType,
  Object.fromEntries(Object.keys(BATTING_STANCES).map(battingStance => [battingStance,
    Object.fromEntries(Object.keys(SWING_STYLES).map(swingStyle => [swingStyle,{
      bodyType,battingStance,swingStyle,
      body:BODY_TYPES[bodyType],stance:BATTING_STANCES[battingStance],swing:SWING_STYLES[swingStyle],
    }])),
  ])),
])));
const valid = (catalog,value,fallback) => typeof value === 'string' && Object.hasOwn(catalog,value) ? value : fallback;

/** Old snapshots and anonymous rigs retain a neutral, bounded visual style. */
export function resolvePlayerStyle(actor={}) {
  const appearance=actor?.appearance || {};
  const bodyType=valid(BODY_TYPES,appearance.bodyType,'balanced');
  const battingStance=valid(BATTING_STANCES,appearance.battingStance,'balanced');
  const swingStyle=valid(SWING_STYLES,appearance.swingStyle,'level');
  return resolved[bodyType][battingStance][swingStyle];
}
