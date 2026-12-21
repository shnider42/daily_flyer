import {rollWreck} from './wreck.js';
// Road space: s = metres along the centre line, x = metres right of centre.
// Headings and banking are in radians, and a positive curve turns right.
const G = 9.81;
const RAD = Math.PI / 180;
const H = 1 / 120;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = t => t * t * (3 - 2 * t);
const sign = Math.sign;
const abs = Math.abs;
const follow = (a, b, rate) => a + (b - a) * (1 - Math.exp(-rate * H));

// Survey each stretch by its end station, total heading change and exit
// grade in %. Ease the curvature in and out, with a constant-radius apex.
// Each easing ramp contributes exactly half its length to the integral.
function course(id, name, region, level, width, initialGrade, survey) {
  const sections = [];
  let from = 0, g = initialGrade / 100, drop = 0;
  for (const [to, angle, slope] of survey) {
    const length = to - from;
    const grade = slope / 100;
    const ramp = Math.min(24, length * .21);
    const curve = angle * RAD / (length - ramp);
    sections.push({ from, to, curve, ramp, g, grade });
    drop += length * (g + grade) * .5;
    from = to;
    g = grade;
  }
  return { id, name, region, level, width, length: from, drop: Math.round(drop), sections };
}

// Shared stations in metres. Each pair of poles sits at the midpoint of
// a two-metre road strip, on the same line as the on-screen brake cue.
export const opening = { poles: 145, turn: 260, exit: 349, entrySpeed: 14 };
export function brakeStrip(s) {
  const position = s + 1;
  return position >= opening.poles && position < opening.turn && (position - opening.poles) % 10 === 0;
}

// On steep routes the fourth survey value places the first
// warning pole before a hairpin. The rider chooses when and how to brake.
function mountain(id,name,region,width,grade,survey) {
  const c=course(id,name,region,'Extreme',width,grade,survey);
  c.peakGrade=grade;
  c.drops=[];
  for(const [i,[exit,,,poles]] of survey.entries()){
    if(!poles)continue;
    const {from:turn,curve}=c.sections[i];
    const entrySpeed=Math.floor(Math.sqrt(4.9/abs(curve)));
    c.drops.push({poles,turn,exit,entrySpeed,curve});
  }
  return c;
}

export function mountainMarker(c,s) {
  const p=s+1;
  return !!c.drops && p%10===5 && c.drops.some(d=>p>=d.poles&&p<d.turn);
}

export const courses = [
  course('plunge', 'The Plunge', 'Norway', 'Expert', 9.6, 50, [
    [92, 0, 45], [178, 0, 8], [opening.turn, 0, 7], [opening.exit, -83, 6],
    [487, 143, 9], [555, 14, 12], [673, -122, 7], [759, -25, 13],
    [892, 147, 8], [971, -40, 9], [1078, -106, 6], [1152, 41, 14],
    [1278, 98, 8], [1398, -129, 7], [1486, 62, 10], [1550, 0, 4]
  ]),
  course('alpine', 'Brienz Pass', 'Switzerland', 'Easy', 10.8, 10, [
    [30, 0, 9], [145, 45, 8], [300, -82, 6], [425, 60, 9],
    [507, 27, 10], [662, -92, 7], [752, 38, 6], [798, 0, 10],
    [937, 53, 9], [1060, -59, 6], [1145, -29, 8], [1280, 51, 9], [1350, 0, 4]
  ]),
  course('coast', 'Pelican Bluff', 'California', 'Moderate', 10, 8, [
    [48, 0, 10], [215, -64, 12], [330, 75, 7], [470, 45, 9],
    [580, -39, 8], [700, -77, 5], [768, 0, 13], [937, 96, 11],
    [1020, 16, 6], [1154, -109, 8], [1240, 49, 10], [1335, 55, 12],
    [1428, -61, 10], [1500, 0, 6], [1605, 54, 9], [1705, -51, 8], [1780, 0, 4]
  ]),
  course('forest', 'Sugar Hollow', 'Vermont', 'Hard', 8.4, 11, [
    [42, 0, 10], [135, 49, 9], [240, -99, 7], [337, 68, 8],
    [434, -66, 11], [552, 84, 6], [628, 18, 7], [755, -118, 6],
    [817, 0, 13], [904, 46, 11], [987, 54, 7], [1057, -45, 9],
    [1144, -49, 8], [1215, 40, 12], [1284, -35, 9], [1408, 112, 7],
    [1494, -49, 10], [1550, 0, 5]
  ]),
  course('desert', 'Red Mesa', 'Utah', 'Hard', 9.8, 13, [
    [78, 0, 15], [253, 65, 12], [420, -117, 8], [568, 67, 12],
    [708, 42, 14], [832, -75, 9], [918, -40, 8], [1044, 112, 10],
    [1147, -26, 15], [1288, -79, 13], [1380, 21, 9], [1490, 83, 8],
    [1556, 0, 16], [1727, -109, 10], [1818, 33, 7], [1943, 79, 11],
    [2075, -88, 9], [2160, 0, 5]
  ]),
  course('night', 'Kiri Ridge', 'Japan', 'Expert', 8.7, 12, [
    [60, 0, 15], [192, -74, 8], [310, 144, 6], [386, 0, 13],
    [499, -146, 8], [610, 72, 11], [690, 64, 10], [800, -133, 6],
    [910, 60, 14], [988, 72, 12], [1109, -136, 7], [1182, 0, 9],
    [1285, 139, 8], [1386, -59, 12], [1503, -81, 11], [1610, 154, 7],
    [1709, -76, 10], [1792, 51, 14], [1910, -114, 8], [1994, 0, 11],
    [2104, 138, 7], [2180, -51, 9], [2260, 0, 4]
  ]),
  // Long exposed fall lines. Three separate ridges end in reversing turns.
  mountain('everest','Mount Everest','Nepal',8.1,78,[
    [128,0,68],[234,0,9],[375,0,8],[459,81,9,185],
    [590,-154,8],[673,63,13],[765,0,58],[822,0,49],[917,0,10],
    [1040,0,9],[1115,-68,8,865],[1241,149,10],[1359,-132,9],
    [1440,55,12],[1540,0,65],[1614,0,51],[1720,0,9],[1850,0,7],
    [1924,76,9,1665],[2058,-155,8],[2172,140,11],[2270,-103,12],
    [2360,48,18],[2450,0,7]
  ]),
  // Shorter volcanic shelves separated by tight, alternating bends.
  mountain('vesuvius','Mount Vesuvius','Italy',7.5,68,[
    [83,0,56],[170,0,9],[290,0,8],[363,-78,10,125],
    [482,153,8],[592,-144,9],[694,132,12],[768,-57,13],
    [856,0,48],[935,0,10],[1045,0,8],[1111,74,9,885],
    [1230,-158,10],[1346,151,8],[1456,-138,9],[1525,58,13],
    [1602,0,55],[1636,0,44],[1725,0,10],[1830,0,8],
    [1896,-68,9,1665],[2011,151,10],[2119,-136,8],[2217,121,10],
    [2290,-61,17],[2350,0,7]
  ]),
  // Four stair-steps through the cloud deck, with a final double reversal.
  mountain('olympus','Mount Olympus','Greece',7.3,86,[
    [100,0,75],[217,0,8],[355,0,8],[429,82,9,165],
    [552,-163,9],[628,81,14],[726,0,64],[781,0,55],[881,0,9],
    [1000,0,8],[1076,-81,10,825],[1199,161,9],[1312,-146,11],
    [1397,64,13],[1498,0,71],[1552,0,62],[1657,0,10],[1790,0,8],
    [1860,79,9,1595],[1977,-152,9],[2059,72,14],[2171,0,78],
    [2253,0,60],[2360,0,10],[2495,0,7],[2568,-78,8,2295],
    [2692,162,9],[2816,-159,8],[2933,145,10],[3014,-68,16],[3100,0,6]
  ]),
  // The inside line follows the tighter radius. A narrow deck saves
  // distance but leaves much less room to correct or pass.
  splitCourse('prism','Prism Skyway','Low orbit','Expert',11.2,57,[
    [90,0,48],[176,0,13],[304,0,8],[400,-63,11,155],
    [504,48,9],[544,0,8],[748,74,10],[802,0,12],[937,-124,8],
    [1020,49,12],[1100,0,39],[1180,0,9],[1304,0,8],[1396,71,9,1165],
    [1520,-51,10],[1560,0,9],[1792,-76,11],[1848,0,9],[1980,109,10],
    [2092,-91,13],[2160,0,9],[2376,73,12],[2440,0,11],
    [2550,-97,10],[2670,78,9],[2760,0,6]
  ],[[544,748,1,'Halo'],[1560,1792,-1,'Eclipse'],[2160,2376,1,'Starfall']]),
  splitCourse('cable','Cable Rush','San Francisco','Hard',10.8,36,[
    [68,0,27],[131,0,7],[216,0,8],[310,69,8,105],[423,-123,7],
    [488,0,10],[680,71,11],[764,0,9],[860,-79,7],[969,123,8],
    [1060,-50,10],[1124,0,32],[1190,0,11],[1290,0,8],[1374,47,8,1165],
    [1440,0,9],[1648,-76,10],[1710,0,10],[1831,89,9],[1950,-71,13],[2040,0,6]
  ],[[488,680,1,'Market Alley'],[1440,1648,-1,'Pier 8']]),
  splitCourse('tide','Tidebreak','South Pacific','Moderate',12,24,[
    [75,0,17],[164,0,8],[250,0,6],[356,-55,8,135],[420,0,8],
    [660,83,9],[729,0,9],[858,-90,7],[961,43,9],[1070,61,11],
    [1128,0,9],[1384,-89,10],[1440,0,8],[1575,87,11],[1702,-56,10],[1810,0,6]
  ],[[420,660,1,'Reef Cut'],[1128,1384,-1,'Falls Pier']]),
  // Three spillways. The longest free run in the series feeds a wide
  // horseshoe. Each lower gallery has less room to bleed off speed.
  beyond('dam','Spillway 9','Swiss Alps','Extreme',8.4,96,[
    [184,0,91],[248,0,74],[368,0,10],[552,0,7],
    [672,-75,8,295],[860,151,8],[968,-76,12],
    [1060,0,79],[1174,0,68],[1284,0,9],[1440,0,7],
    [1528,79,9,1215],[1666,-158,8],[1756,74,13],
    [1852,0,67],[1944,0,58],[2048,0,10],[2172,0,8],
    [2246,-70,9,1985],[2360,151,9],[2472,-146,10],
    [2552,70,16],[2660,0,6]
  ]),
  // Successive tight alleys demand small changes of edge rather than
  // the sustained braking used at the bottom of a mountain chute.
  beyond('bazaar','Lantern Run','Marrakech','Expert',7.1,32,[
    [62,0,22],[118,0,7],[190,0,6],[262,68,8,95],
    [368,-134,7],[426,57,10],[502,78,9],[604,-141,7],
    [696,114,8],[780,-98,11],[850,57,12],[904,0,22],
    [960,0,9],[1030,0,7],[1098,-69,8,935],[1204,143,8],
    [1306,-139,7],[1400,124,7],[1484,-103,9],[1544,42,12],
    [1622,71,8],[1720,-129,7],[1780,58,12],[1840,0,6]
  ]),
  // Two pairs of opposite tubes. A rider who takes both cuts must cross
  // the full road in the short space between the merge and the next fork.
  beyond('glow','Deep Signal','Mariana Trench','Expert',9.6,54,[
    [92,0,39],[178,0,9],[284,0,7],[364,69,9,135],
    [448,-70,8],[500,0,9],[686,-72,9],[758,0,10],
    [964,80,10],[1020,0,8],[1100,65,8],[1218,-150,9],
    [1302,78,12],[1380,0,50],[1432,0,42],[1518,0,9],
    [1630,0,7],[1710,-69,9,1475],[1792,69,8],[1850,0,10],
    [2048,76,9],[2124,0,8],[2320,-79,11],[2374,0,9],
    [2452,-70,8],[2570,150,8],[2688,-148,10],[2772,71,12],[2860,0,5]
  ],[[500,686,-1,'Echo'],[758,964,1,'Whale Gate'],[1850,2048,1,'Beacon'],[2124,2320,-1,'The Vent']]),
  // A broad warm-up descent with generous passing space and two optional
  // cuts. Long sweeping arcs make it a good place to practise drafting.
  beyond('orchard','Balloon Valley','Cappadocia','Moderate',12.4,18,[
    [90,0,13],[184,0,7],[330,-48,8,95],[448,45,10],
    [520,0,9],[770,78,8],[840,0,7],[1040,-116,9],
    [1196,48,10],[1290,0,8],[1540,-77,8],[1630,0,10],
    [1848,110,8],[2010,-40,8],[2110,0,4]
  ],[[520,770,1,'Rose Garden'],[1290,1540,-1,'Pigeon Pass']]),
  // Crosswinds on the exposed causeways ramp up and die away with
  // distance. The gusts are the same for every rider and every attempt.
  beyond('storm','Storm Chaser','Patagonia','Extreme',8.2,76,[
    [112,0,66],[218,0,9],[360,0,7],[438,-82,8,175],
    [566,159,9],[652,-77,13],[792,0,12],[888,0,60],
    [954,0,53],[1058,0,9],[1196,0,7],[1268,75,8,1005],
    [1384,-149,7],[1488,133,9],[1570,-59,11],[1724,0,12],
    [1822,-77,10],[1948,149,8],[2034,-72,13],[2130,0,70],
    [2220,0,56],[2322,0,8],[2464,0,7],[2542,81,8,2275],
    [2664,-162,8],[2786,160,9],[2904,-151,10],[2982,72,13],
    [3072,0,6]
  ],[],[[40,162,2.3],[658,782,-1.65],[846,984,2.4],[1584,1714,1.7],[2100,2248,-2.35]])
];

function beyond(id,name,region,level,width,grade,survey,forks=[],gusts=[]){
  const c=splitCourse(id,name,region,level,width,grade,survey,forks);
  c.series='beyond';
  if(gusts.length)c.gusts=gusts.map(([from,to,force])=>({from,to,force}));
  return c;
}
export function crosswind(c,s){
  const g=c.gusts?.find(w=>s>w.from&&s<w.to);
  return g?g.force*smooth(Math.min(1,(s-g.from)/28,(g.to-s)/28)):0;
}

function splitCourse(id,name,region,level,width,grade,survey,forks){
  const c=mountain(id,name,region,width,grade,survey);
  c.level=level;
  c.forks=forks.map(([from,to,cut,name])=>({from,to,cut,name}));
  return c;
}

// Signed offsets from the survey line. At a split the two half-width
// decks start flush, fan out and meet edge-to-edge at the other end.
// The slope here is the horizontal derivative of the offset.
function forkAt(c,s){
  return c.forks?.find(f=>s>=f.from&&s<f.to);
}
export function laneAt(c,s,side=0){
  const f=side&&c.forks?.find(f=>s>=f.from&&s<=f.to);
  if(!f)return {center:0,width:c.width,slope:0,side:0,cut:false};
  const u=(s-f.from)/(f.to-f.from),cut=f.cut===side;
  const wave=Math.sin(Math.PI*u)**2;
  const spread=(cut?8.5:15)-c.width*.25;
  const slope=side*spread*Math.PI*Math.sin(2*Math.PI*u)/(f.to-f.from);
  return {side,cut,slope,center:side*(c.width*.25+spread*wave),
    width:c.width*.5+((cut?4.1:8.6)-c.width*.5)*wave};
}
export function lanes(c,s){
  return forkAt(c,s)?[laneAt(c,s,-1),laneAt(c,s,1)]:[laneAt(c,s)];
}

export function road(course, s) {
  const sections = course.sections;
  let lo = 0, hi = sections.length - 1;
  while (lo < hi) {
    const i = (lo + hi) >> 1;
    if (sections[i].to < s) lo = i + 1;
    else hi = i;
  }
  const { from, to, curve: peak, ramp, g, grade: exit } = sections[lo];
  const u = clamp((s - from) / (to - from), 0, 1);
  const t = clamp(Math.min(s - from, to - s) / ramp, 0, 1);
  const curve = peak * smooth(t);
  return { curve, grade: g + (exit - g) * smooth(u), bank: clamp(4.35 * peak, -.1, .1) * smooth(t) };
}

// Static and kinetic tyre friction, rolling resistance, transition rates
// (per second), and speed scrub while broadside.
const compounds = {
  grip:     { mu: .865, sliding: .55, roll: .014, breakaway: 5.4, hook: 9, scrub: 5.35 },
  balanced: { mu: .765, sliding: .50, roll: .012, breakaway: 7.5, hook: 7, scrub: 4.65 },
  slide:    { mu: .665, sliding: .44, roll: .011, breakaway: 10,  hook: 5, scrub: 3.95 }
};
// Short checks leave the board at a shallow angle. Keep rotating into
// a full speed check only if the rider stays on the slide.
export const CARRY = .72;
const BROADSIDE = 1.55;

export function start(course) {
  return {
    lane:0, impact:null, draft:0, contact:0,
    s: 0, x: 0, v: 4, vx: 0, heading: 0,
    lean: 0, slide: 0, tuck: 0, brake: 0, push: 0,
    time: 0, crashed: false, finished: false, crashes: 0,
    slideMeters: 0, bestSlide: 0, currentSlide: 0, slideType: '',
    slideTime: 0, slidePulse: 0, scrub: 0,
    topSpeed: 4, offroad: false, reason: '', grip: 0,
    // Integrator, steering, weight transfer, skid and push cycle.
    remainder: 0, steer: 0, lateral: 0, skid: 0, pushClock: 0, pushQueued: false, slideDir: 0
  };
}

export function recover(r, course) {
  if (!r.crashed || r.finished) return;
  const { s, time, crashes, slideMeters, bestSlide, topSpeed } = r;
  const reset=Math.max(0,s-4);
  const f=forkAt(course,reset);
  const lane=f?(r.lane||sign(r.x)||-f.cut):0;
  Object.assign(r, start(course), {
    s:reset, lane, x:laneAt(course,reset,lane).center, time, crashes, slideMeters, bestSlide, topSpeed
  });
}

function startFall(r,reason,impact,rng){
  r.impact=impact;
  r.impact.events=rollWreck(r,r.wreckOverride,rng);
  r.crashed = true;
  r.reason = reason;
  r.crashes++;
  // Keep the last actual velocity and pose for the ragdoll launch.
}

export function crash(r, reason, kind='rail', side=sign(r.x), normal=abs(r.vx)) {
  if(r.crashed||r.finished)return;
  startFall(r,reason,{speed:r.v,side:side||1,kind,normal:abs(normal)});
}

// Commit the whole jump once. Switching cameras or rebuilding the rider
// during a fall must preserve the takeoff, rotation and detached gear.
export function bail(r,course,rng=Math.random){
  if(r.crashed||r.finished||r.test)return false;
  const {center,width}=laneAt(course,r.s,r.lane);
  const push=rng()<.5+.34*r.lean?1:-1;
  const across=clamp(r.vx+push*(1.4+3.1*rng()),-13,13);
  const side=sign(across)||push;
  const lift=3.25+1.75*rng()+.4*r.tuck;
  // A roll, a forward spill and a backwards somersault use different
  // rotation axes. Air time and the rail gap govern the risk of going over.
  const pitch=rng()*2-1;
  const spin=4+3.5*rng()+Math.min(2,r.v/18);
  const gap=width/2+.74+(center-r.x)*side;
  const reach=abs(across)*(.25+.18*lift)+.14*r.v-gap;
  const jump={across,lift,pitch,spin,reach};
  const normal=Math.hypot(across,1.65*lift);
  startFall(r,'Bailed out',{speed:r.v,kind:'bail',side,normal,jump},rng);
  return true;
}

function ride(r, course, input, options) {
  const { curve, grade, bank } = road(course, r.s);
  const wheels = compounds[options.wheels] || compounds.balanced;
  const trucks = clamp(options.trucks ?? .5, 0, 1);
  const assist = clamp(options.assist ?? .7, 0, 1);
  const regular = options.stance !== 'goofy';
  const steer = clamp(input.steer || 0, -1, 1);
  const fork=forkAt(course,r.s);
  if(fork&&!r.lane)r.lane=abs(r.x)<.12?-fork.cut:sign(r.x);
  const lane=r.lane?laneAt(course,r.s,r.lane):null;
  const edge = (lane?.width??course.width) / 2;
  const local = r.x-(lane?.center||0);
  const onGravel = abs(local) > edge - .15;

  // Slides pivot the deck independently of the rider's momentum. Ease off
  // early to hook up. Steering across centre transfers onto the other rail.
  const sliding = (input.slide || (r.slidePulse > 0 && !input.brake)) && r.v >= (r.slideDir ? 3.8 : 5);
  r.slidePulse = sliding ? Math.max(0, r.slidePulse - H) : 0;
  if (sliding) {
    r.slideDir = abs(steer) > .22 ? sign(steer) :
      r.slideDir || sign(curve) || (regular ? -1 : 1);
  } else r.slideDir = 0;
  // Swapping edges or briefly feathering the button doesn't restart the
  // carry phase. Let the wheels roll straight between separate checks.
  if (sliding) r.slideTime = Math.min(BROADSIDE, r.slideTime + H);
  else if (abs(r.slide) < .25) r.slideTime = Math.max(0, r.slideTime - 2 * H);
  r.scrub = smooth(clamp((r.slideTime - CARRY) / (BROADSIDE - CARRY), 0, 1));
  const yaw = r.slideDir * (.8 + .2 * abs(steer)) * (.64 + .36 * r.scrub);
  r.slide = follow(r.slide, yaw, sliding ? wheels.breakaway : wheels.hook);
  if (!sliding && abs(r.slide) < .01) r.slide = 0;
  const drift = abs(r.slide);
  r.brake = follow(r.brake, input.brake && !sliding ? 1 : 0, 10);
  // A tap commits to one stride. Holding repeats it at a human cadence.
  // Tuck keeps the old low-speed kick-off. Manual pushes can interrupt a
  // tuck at any speed, but braking and sliding need the same trailing foot.
  const freeFoot = !input.brake && !sliding;
  const kick = input.push || r.pushQueued || (input.tuck && r.v < 7);
  r.pushQueued = false;
  if (freeFoot && (kick || r.pushClock)) {
    r.pushClock += H;
    if (r.pushClock >= .72) r.pushClock = 0;
  } else r.pushClock = 0;
  r.push = Math.sin(Math.PI * r.pushClock / .72) ** 2;
  const tucked = freeFoot && input.tuck && !r.pushClock;
  r.tuck = follow(r.tuck, tucked ? 1 : 0, 6);

  // At a sprint the foot has much less time to match the pavement.
  // Above roughly 30 mph getting low beats continuous kicking.
  const effort = 4.45 / (1 + (r.v / 8.7) ** 4);
  const thrust = effort * r.push * (onGravel ? .64 : 1) * (1 - .22 * abs(r.lean));

  // Both fork decks lose the same elevation. The shorter line is steeper.
  const offset = 1 - r.x * curve;
  const stretch=lane?Math.hypot(offset,lane.slope):offset;
  const pitch=lane?grade/stretch:grade;
  const normal = G / Math.sqrt(1 + pitch * pitch);
  const roll = normal * wheels.roll;
  // The low stance cuts drag during a quick slide. Gravity, rolling
  // resistance and wind still act throughout, even on a steep descent.
  const low = Math.max(r.tuck, Math.min(.75, drift * 1.45) * (1 - r.scrub));
  const air = (.00414 - .00236 * low) * r.v * r.v;
  const shoulder = onGravel ? .10 + .065 * r.v + .008 * r.v * r.v : 0;
  const downhill = pitch * normal * Math.cos(r.heading);
  const scrub = wheels.scrub * drift * (.06 + .94 * r.scrub) + .014 * abs(r.lateral) + 1.9 * r.skid;
  const acceleration = downhill + thrust - roll - air - shoulder - 3.25 * r.brake - scrub;
  r.v = Math.max(0, r.v + H * acceleration);

  // Positive banking helps right-hand corners. In road coordinates the
  // faster inner lane covers more centre-line metres per second.
  const bankAccel = normal * Math.sin(bank) * Math.min(1, r.v * r.v / 16);
  const corner = curve * r.v * r.v / offset;
  const speed2 = r.v * r.v;
  const response = 7 + 6 * trucks;
  r.steer = follow(r.steer, steer, response);
  const authority = Math.min(speed2 * .18, 6.8) * (.8 + .4 * trucks);
  const broadside = drift * (.25 + .75 * r.scrub);
  const carve = authority * r.steer * (.65 + .35 * abs(r.steer)) * (1 - .16 * r.tuck - .32 * broadside);
  // Partial feed-forward only. The player must hold a line and set
  // entry speed. Damping makes a released touch settle without a snap.
  const guide = assist * (.44 * (corner - bankAccel) - .04 * local);
  const damp = (.25 + .55 * assist) * (1 - .58 * broadside);
  const demand = carve + guide - damp * r.vx;
  const traction = normal * wheels.mu * (onGravel ? .55 : 1) * (1 - .1 * r.brake);
  // Steering and assist can both request the same turn. Cap that request
  // at the wheels' grip. Only slip if the actual bend needs more force
  // than the wheels can deliver and the rider is moving to the outside.
  const required = corner - bankAccel;
  const wide = curve * r.vx < 0 && demand * sign(curve) > traction * .95;
  const excess = wide && drift < .12 ? clamp((abs(required) / traction - 1) * 1.5, 0, 1) : 0;
  const skid = excess * smooth(clamp(abs(r.vx) / 1.8, 0, 1));
  r.skid = follow(r.skid, skid, skid > r.skid ? 4 : 9);
  const slip = Math.max(broadside, r.skid);
  const limit = traction * (1 - slip * (1 - wheels.sliding / wheels.mu));
  const target = clamp(demand, -limit, limit);
  r.lateral = follow(r.lateral, target, 13 - 8 * slip);
  r.grip = clamp(abs(r.lateral) / limit, 0, 1);
  const wind=course.gusts?crosswind(course,r.s)*(1-.58*low)*Math.min(1,r.v/7):0;
  const turn = (r.lateral + bankAccel + wind - corner) * Math.cos(r.heading) / Math.max(r.v, 1);
  r.heading = clamp(r.heading + H * turn, -1.1, 1.1);
  if (r.v < 1) r.heading *= r.v;
  r.vx = r.v * Math.sin(r.heading);
  r.lean = follow(r.lean, clamp(.55 * r.steer + .65 * r.lateral / normal, -1, 1), 9);

  // Keep the original timed lines through 16% grade. For steeper pitches
  // ease into horizontal projection so gravity doesn't award extra speed
  // for travelling more metres of pavement per metre on the map.
  const projection = 1 - smooth(clamp((grade - .16) / .10, 0, 1)) * (1 - normal / G);
  // Use actual path length, including curvature and horizontal divergence.
  // Momentum remains relative to the local tangent of the selected branch.
  const ds = r.v * projection * Math.cos(r.heading) * H / stretch;
  r.s += ds;
  r.x += r.vx * H;
  if(lane){
    r.x+=laneAt(course,Math.min(r.s,fork.to),r.lane).center-lane.center;
    if(r.s>=fork.to)r.lane=0;
  }
  r.topSpeed = Math.max(r.topSpeed, r.v);
  r.offroad = abs(local+r.vx*H) > edge - .15;
  if (drift > .3 && !r.offroad && r.v > 3) {
    r.slideType = (r.slide < 0) === regular ? 'Heelside' : 'Toeside';
    const distance = r.v * H;
    r.slideMeters += distance;
    r.currentSlide += distance;
    r.bestSlide = Math.max(r.bestSlide, r.currentSlide);
  } else {
    r.currentSlide = 0;
    r.slideType = '';
  }

  if (r.s >= course.length) {
    r.time -= (r.s - course.length) * H / ds;
    r.s = course.length;
    r.finished = true;
  } else if (abs(local+r.vx*H) > edge + .6) {
    const side=sign(local);
    const divider=lane&&side===-lane.side;
    if (r.v > 2.6) crash(r, divider?'Clipped the divider':'Hit the rail', divider?'divider':'rail',side);
    else {
      r.x = (lane?.center||0)+side * (edge + .55);
      r.heading = r.vx = r.lateral = 0;
    }
  }
}

// Accumulate small render deltas so steering and grip behave the same on
// 30, 60 and 120 Hz displays. Call only while the clock should be running.
export function step(r, course, input, options, dt) {
  if (r.finished || !Number.isFinite(dt) || dt <= 0) return;
  // Latch a tap if the display refreshed between fixed simulation ticks.
  if (input.push && !r.crashed && !input.brake && !input.slide) r.pushQueued = true;
  if (input.slide && !r.slideDir && !r.crashed && r.v >= 5) r.slidePulse = .18;
  r.remainder += dt;
  while (r.remainder >= H - 1e-10 && !r.finished) {
    r.remainder -= H;
    r.time += H;
    if (!r.crashed) ride(r, course, input, options);
  }
}
