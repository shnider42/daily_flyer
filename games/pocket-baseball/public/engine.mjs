/**
 * Pocket Baseball: deterministic, headless rules and ball simulation.
 * World units are metres. Home is (0, 0, 0), +z is centre field, +x is first.
 * Input and snapshots are deliberately independent from the browser renderer.
 */
import { fieldRadius, fenceHeight, resolveParkId, sweptParkWall } from './parks.mjs?v=0.16.0';
import { DELIVERIES, getRoster, getLineup, getBatter, getBatterHand, getPitcher, getBatterBody, resolveTeamId } from './rosters.mjs?v=0.16.0';
import { pitchPosition, pitchMovement, pitcherMovement, readVisiblePitch, createKnuckleWake } from './pitch-flight.mjs?v=0.16.0';
export { pitchPosition } from './pitch-flight.mjs?v=0.16.0';
import { BASE_TOUCH_RADIUS, armVelocity, planThrow, stepThrow, throwTravelTime } from './throwing.mjs?v=0.16.0';
import { forecastBall, chooseInterceptor, fieldingReaction, backupPoint } from './defense.mjs?v=0.16.0';
import { advanceRunner, runnerTravelTime, runnerSprintSpeed } from './running.mjs?v=0.16.0';
import { beginHomeRun, stepHomeRun } from './home-run.mjs?v=0.16.0';
import { battedBallContact } from './batted-ball.mjs?v=0.16.0';
import { runnerSlideStatus, beginRunnerSlide, advanceSlidingRunner, runnerTagRadius, tagSweepDelay, reviewTagEvidence, fieldTagCall } from './close-play.mjs?v=0.16.0';
import { usesLongCadence, createPitchCadence, restorePitchCadence, cadenceStatus } from './cadence.mjs?v=0.16.0';
export { cadenceStatus } from './cadence.mjs?v=0.16.0';
export { PARKS, FENCE_HEIGHT, FEET_TO_METRES, getPark, resolveParkId, fieldRadius, fenceHeight, getWallSegments } from './parks.mjs?v=0.16.0';
export { TEAM_ROSTERS, DELIVERIES, getRoster, getLineup, getBatter, getBatterHand, getPitcher, getBatterBody, resolveTeamId } from './rosters.mjs?v=0.16.0';
export const MOUND_RULES = Object.freeze({ hitsToOffer: 2, chargeDuration: 1.5, fightDuration: 10, separateDuration: 1.5 });
export const FIGHT_ACTIONS = Object.freeze({
  jab: Object.freeze({ label: 'Jab', cost: 23, duration: .66, cooldown: .90, impact: .42 }),
  guard: Object.freeze({ label: 'Guard', cost: 16, duration: .60, cooldown: .90 }),
  dodge: Object.freeze({ label: 'Dodge', cost: 24, duration: .50, cooldown: .90 }),
});
export const STEP = 1 / 120;
export const BALL_RADIUS = 0.037;
export const BASE_DISTANCE = Math.hypot(19.4, 19.4);
export const BASES = Object.freeze([
  { x: 0, y: 0, z: 0 }, { x: 19.4, y: 0, z: 19.4 },
  { x: 0, y: 0, z: 38.8 }, { x: -19.4, y: 0, z: 19.4 },
  { x: 0, y: 0, z: 0 },
]);
export const STRIKE_ZONE = Object.freeze({ left: -0.235, right: 0.235, bottom: 0.50, top: 1.45 });
export const AIM_AREA = Object.freeze({ x: 0.65, y: 0.70, centerY: 1.0 });
export const PITCH_AIM_AREA = Object.freeze({ x: 1.15, y: 0.70, centerY: 1.0 });
// A tactical throw outside the zone, separate from each pitcher's repertoire.
export const PITCHOUT = Object.freeze({ label: 'Pitchout', mph: 88, breakX: 0, breakY: 0.03 });
// Families and grip variants follow MLB's pitch glossary and pitcher interviews:
// mlb.com/glossary/pitch-types/{curveball,changeup,splitter}
// mlb.com/news/pirates-prospect-mike-burrows-pitching-breakdown
// mlb.com/news/palmball-throwing-holdzkom-fans-three-in-mlb-debut/c-92749558
// mlb.com/amp/news/jhoan-duran-on-his-unique-splinker-pitch.html
// Speeds, movement amounts and timing curves are playable game tuning.
export const PITCHES = Object.freeze({
  fastball: { label: 'Four-seam', shortLabel:'4-SEAM', family:'Fastball', description:'Firm, direct flight with little movement. Establish speed before changing pace.', mph: 94, breakX: -0.04, breakY: 0.06 },
  changeup: { label: 'Changeup', shortLabel:'CHANGE', family:'Offspeed', description:'Slower than the fastball, with gentle arm-side fade and drop. Punishes an early swing.', mph: 81, breakX: -0.16, breakY: 0.16 },
  curveball: { label: 'Curveball', shortLabel:'CURVE', family:'Breaking', description:'A slower, rounded break down and glove-side. Aim above where you want it to finish.', mph: 76, breakX: 0.18, breakY: 0.44 },
  slider: { label: 'Slider', shortLabel:'SLIDER', family:'Breaking', description:'A firm glove-side break with modest drop. Work it toward the edge of the plate.', mph: 86, breakX: 0.36, breakY: 0.12 },
  sinker: { label: 'Sinker', shortLabel:'SINKER', family:'Fastball', description:'Fast arm-side run with late sink. Keep its finish low for ground-ball contact.', mph: 91, breakX: -0.25, breakY: 0.24, shape: 'late' },
  cutter: { label: 'Cutter', shortLabel:'CUTTER', family:'Fastball', description:'Fastball pace with a short, late glove-side cut. Useful near the hands or outside corner.', mph: 90, breakX: 0.17, breakY: 0.07, shape: 'late' },
  splitter: { label: 'Splitter', shortLabel:'SPLIT', family:'Offspeed', description:'Looks firm before a steep late drop. Start it higher to finish near the bottom of the zone.', mph: 84, breakX: -0.05, breakY: 0.57, shape: 'late' },
  knuckleball: { label: 'Knuckleball', shortLabel:'KNUCKLE', family:'Offspeed', description:'Slow, low-spin flight with irregular drift. Good releases dance; hangers lose movement.', mph: 68, breakX: 0.02, breakY: 0.12, shape: 'flutter' },
  twoSeam: { label: 'Two-seam', shortLabel:'2-SEAM', family:'Fastball', description:'A fastball with stronger arm-side tail and less drop than the sinker.', mph: 93, breakX: -0.31, breakY: 0.17, shape: 'late' },
  sweeper: { label: 'Sweeper', shortLabel:'SWEEPER', family:'Breaking', description:'Wide, late glove-side movement. Leave room for the sweep when choosing your aim line.', mph: 81, breakX: 0.66, breakY: 0.15, shape: 'late' },
  slurve: { label: 'Slurve', shortLabel:'SLURVE', family:'Breaking', description:'A broad diagonal break between a slider and curve, with more time to read the ball.', mph: 78, breakX: 0.44, breakY: 0.35 },
  screwball: { label: 'Screwball', shortLabel:'SCREW', family:'Breaking', description:'Breaks down and arm-side, opposite a conventional curve. Change the hitter’s expected direction.', mph: 74, breakX: -0.47, breakY: 0.38 },
  eephus: { label: 'Eephus', shortLabel:'EEPHUS', family:'Offspeed', description:'A towering, very slow arc. A surprise change of pace that gives a patient hitter plenty of time.', mph: 52, breakX: 0.03, breakY: 1.85, shape: 'lob' },
  circleChange: { label: 'Circle change', shortLabel:'CIRCLE', family:'Offspeed', description:'A slower changeup with stronger arm-side fade. Pair it with a fastball from the same delivery.', mph: 79, breakX: -0.35, breakY: 0.28 },
  knuckleCurve: { label: 'Knuckle curve', shortLabel:'K-CURVE', family:'Breaking', description:'A firm spinning curve with sharp downward break. It is separate from the low-spin knuckleball.', mph: 81, breakX: 0.13, breakY: 0.56, shape: 'sharp' },
  gyroSlider: { label: 'Gyro slider', shortLabel:'GYRO', family:'Breaking', description:'A hard slider with compact sideways movement and late downward bite.', mph: 88, breakX: 0.10, breakY: 0.31, shape: 'late' },
  forkball: { label: 'Forkball', shortLabel:'FORK', family:'Offspeed', description:'A slower, deeper drop than the splitter. A low starting line can finish beneath the zone.', mph: 77, breakX: -0.07, breakY: 0.69, shape: 'drop' },
  twelveSix: { label:'12–6 curve', shortLabel:'12–6', family:'Breaking', description:'A slow, nearly vertical curve with little sideways break. Change the hitter’s eye level.', mph:74, breakX:.02, breakY:.68, shape:'sharp' },
  vulcanChange: { label:'Vulcan change', shortLabel:'VULCAN', family:'Offspeed', description:'Arm-side fade develops first, followed by a late downward tumble. Start above its intended finish.', mph:82, breakX:-.24, breakY:.49, shape:'lateFade' },
  palmball: { label:'Palmball', shortLabel:'PALM', family:'Offspeed', description:'A slow change with little sideways movement and an earlier sinking path. Disrupt timing after a firm pitch.', mph:72, breakX:-.06, breakY:.37, shape:'sinking' },
  splinker: { label:'Splinker', shortLabel:'SPLINK', family:'Fastball', description:'A hard sinker–splitter hybrid with late arm-side run and drop. Powerful movement with the reliever’s limited stamina.', mph:95, breakX:-.38, breakY:.40, shape:'powerDrop' },
});
/** Fictional gameplay profiles; repertoire and ratings are intentionally game balance. */
export const PITCHERS = Object.freeze({
  balanced: { id: 'balanced', name: 'All-round starter', label: 'Balanced', description: 'Four familiar pitches and dependable command.', pitches: ['fastball', 'changeup', 'curveball', 'slider'], velocity: {}, weights: { fastball: 0.46, changeup: 0.21, curveball: 0.17, slider: 0.16 }, control: 1, stamina: 60, maxMph: 97 },
  power: { id: 'power', name: 'Power pitcher', label: 'Power', description: 'Hard fastball, cutter and slider, plus a splitter and a sharp knuckle curve.', pitches: ['fastball', 'slider', 'cutter', 'splitter', 'knuckleCurve'], velocity: { fastball: 97, slider: 88, cutter: 93, splitter: 86, knuckleCurve: 82 }, weights: { fastball: .40, slider: .20, cutter: .14, splitter: .14, knuckleCurve: .12 }, control: .88, stamina: 50, maxMph: 100 },
  movement: { id: 'movement', name: 'Movement specialist', label: 'Movement', description: 'Running sinker and circle change, a curve, cutter and deep-dropping forkball.', pitches: ['sinker', 'circleChange', 'curveball', 'cutter', 'forkball'], velocity: {}, weights: { sinker: .34, circleChange: .22, curveball: .16, cutter: .14, forkball: .14 }, control: .96, stamina: 55, maxMph: 94 },
  knuckle: { id: 'knuckle', name: 'Knuckleball specialist', label: 'Knuckleball', description: 'Low-spin floaters drift with each release. An 82 mph fastball, changeup and sinking palmball give the hitter different speeds to judge.', pitches: ['knuckleball', 'fastball', 'changeup', 'palmball'], velocity: { knuckleball: 68, fastball: 82, changeup: 74 }, weights: { knuckleball: .65, fastball: .16, changeup: .10, palmball:.09 }, control: .83, stamina: 70, maxMph: 85 },
  heat104: { id: 'heat104', name: 'Flamethrower', label: '104 mph heat', description: 'Up to 104 mph, a compact gyro slider, a diving splitter and a hard splinker. Short stamina and loose command demand careful use.', pitches: ['fastball', 'gyroSlider', 'splitter', 'splinker'], velocity: { fastball: 103, gyroSlider: 91, splitter: 89, splinker:95 }, weights: { fastball: .46, gyroSlider: .23, splitter: .14, splinker:.17 }, control: .74, stamina: 24, maxMph: 104 },
  southpaw: { id: 'southpaw', name: 'Left-handed starter', label: 'Southpaw', description: 'A lefty with a running two-seam, wide sweeper, fading circle change and nearly vertical 12–6 curve.', pitches: ['fastball', 'twoSeam', 'sweeper', 'circleChange', 'twelveSix'], velocity: { fastball: 94, twoSeam: 92, sweeper: 81, circleChange: 80 }, weights: { fastball: .30, twoSeam: .25, sweeper: .21, circleChange: .14, twelveSix:.10 }, control: .98, stamina: 55, maxMph: 97 },
  sidearm: { id: 'sidearm', name: 'Sidearm reliever', label: 'Sidearm', description: 'A low arm slot, running two-seam, sweeping slurve and late-tumbling Vulcan change. A short relief option.', pitches: ['twoSeam', 'slider', 'changeup', 'slurve', 'vulcanChange'], velocity: { twoSeam: 91, slider: 83, changeup: 77, slurve: 75, vulcanChange:80 }, weights: { twoSeam: .35, slider: .21, changeup: .16, slurve: .15, vulcanChange:.13 }, control: .94, stamina: 28, maxMph: 94 },
  finesse: { id: 'finesse', name: 'Left-handed trickster', label: 'Finesse', description: 'Left-handed submarine delivery, screwball and a towering eephus. Slow pitches need precise location.', pitches: ['fastball', 'screwball', 'curveball', 'eephus'], velocity: { fastball: 85, screwball: 74, curveball: 71, eephus: 52 }, weights: { fastball: .34, screwball: .34, curveball: .22, eephus: .10 }, control: 1.04, stamina: 35, maxMph: 88 },
});
export const FIELDING_POSITIONS = Object.freeze([
  { id: 'P', role: 'P', x: 0, z: 18.44, speed: 6.7 },
  { id: 'C', role: 'C', x: 0, z: -2.1, speed: 5.8 },
  { id: '1B', role: '1B', x: 18.5, z: 22, speed: 6.6 },
  { id: '2B', role: '2B', x: 11.5, z: 34, speed: 7.2 },
  { id: 'SS', role: 'SS', x: -12.5, z: 33, speed: 7.4 },
  { id: '3B', role: '3B', x: -22, z: 18, speed: 6.9 },
  { id: 'LF', role: 'LF', x: -43, z: 66, speed: 7.3 },
  { id: 'CF', role: 'CF', x: 0, z: 79, speed: 7.7 },
  { id: 'RF', role: 'RF', x: 43, z: 66, speed: 7.3 },
]);
export const DEFENSIVE_ALIGNMENTS = Object.freeze({
  normal: Object.freeze({ label: 'Normal', description: 'Balanced coverage across the field.' }),
  doublePlay: Object.freeze({ label: 'Double play', description: 'Middle infielders shade second; the gaps get wider.' }),
  infieldIn: Object.freeze({ label: 'Infield in', description: 'Charge a bunt or cut off a run at home; hard grounders get through more easily.' }),
  deep: Object.freeze({ label: 'Outfield deep', description: 'Protect the gaps and extra-base hits; leave room for short singles.' }),
});
const ALIGNMENT_POSITIONS = Object.freeze({
  normal: {},
  doublePlay: { '1B': { x: 18, z: 23 }, '2B': { x: 7.7, z: 32.2 }, SS: { x: -8.3, z: 32.2 }, '3B': { x: -20, z: 19 } },
  infieldIn: { '1B': { x: 13.8, z: 16.8 }, '2B': { x: 8.0, z: 23.2 }, SS: { x: -8.6, z: 23.0 }, '3B': { x: -14.8, z: 15.4 } },
  deep: { LF: { x: -47, z: 77 }, CF: { x: 0, z: 94 }, RF: { x: 46, z: 76 } },
});
const DIFFICULTIES = Object.freeze({
  rookie: { timing: 0.205, reachX: 0.63, reachY: 0.69, pitchScale: 1.15, aiTiming: 0.14, aiAim: 0.34, aiTake: 0.80 },
  club: { timing: 0.155, reachX: 0.46, reachY: 0.53, pitchScale: 1, aiTiming: 0.080, aiAim: 0.20, aiTake: 0.82 },
  pro: { timing: 0.12, reachX: 0.36, reachY: 0.43, pitchScale: 0.92, aiTiming: 0.060, aiAim: 0.15, aiTake: 0.87 },
});
const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const aimWorld = aim => ({ x: clamp(finite(aim?.x), -1, 1) * AIM_AREA.x, y: AIM_AREA.centerY + clamp(finite(aim?.y), -1, 1) * AIM_AREA.y, z: 0 });
const pitchAimWorld = aim => ({ x: clamp(finite(aim?.x), -1, 1) * PITCH_AIM_AREA.x, y: PITCH_AIM_AREA.centerY + clamp(finite(aim?.y), -1, 1) * PITCH_AIM_AREA.y, z: 0 });
const worldAim = target => ({ x: target.x / AIM_AREA.x, y: (target.y - AIM_AREA.centerY) / AIM_AREA.y });
const BUNT_TIMING_SCALE = 1.4;
const stepProgress = (runner, portion) => clamp(portion / (runner.stepFraction || 1), 0, 1);

// A runner can stop partway through the defensive sweep. Check both the
// moving leg and the stationary remainder against the fielder in motion.
function swipeTime(runner, fielder, tickStart, gloveAt, endTime) {
  const from = clamp((gloveAt - tickStart) / STEP, 0, 1), to = clamp((endTime - tickStart) / STEP, 0, 1);
  const stop = runner.stepFraction ?? 1;
  const at = (actor, t) => ({ x: lerp(actor.prevX, actor.x, t), y: 0, z: lerp(actor.prevZ, actor.z, t) });
  function sweep(a, b) {
    const t = sweptSphereTime(at(runner, stepProgress(runner, a)), at(runner, stepProgress(runner, b)),
      at(fielder, a), at(fielder, b), runnerTagRadius(runner, fielder.fielding, tickStart + b * STEP));
    return t === null ? null : tickStart + lerp(a, b, t) * STEP;
  }
  return stop > from && stop < to ? sweep(from, stop) ?? sweep(stop, to) : sweep(from, to);
}

export const wallRadius = fieldRadius;
export function isFair(x, z) { return z >= 0 && Math.abs(x) <= z + 1e-8; }
export function inStrikeZone(point) {
  return point.x + BALL_RADIUS >= STRIKE_ZONE.left && point.x - BALL_RADIUS <= STRIKE_ZONE.right &&
    point.y + BALL_RADIUS >= STRIKE_ZONE.bottom && point.y - BALL_RADIUS <= STRIKE_ZONE.top;
}

/** First intersection of two swept spheres, including an initial overlap. */
export function sweptSphereTime(a, b, c, d, radius) {
  const rx = a.x - c.x, ry = a.y - c.y, rz = a.z - c.z;
  const vx = b.x - a.x - (d.x - c.x), vy = b.y - a.y - (d.y - c.y), vz = b.z - a.z - (d.z - c.z);
  const cc = rx * rx + ry * ry + rz * rz - radius * radius;
  if (cc <= 0) return 0;
  const aa = vx * vx + vy * vy + vz * vz;
  if (aa < 1e-12) return null;
  const bb = 2 * (rx * vx + ry * vy + rz * vz), discriminant = bb * bb - 4 * aa * cc;
  if (discriminant < 0) return null;
  const t = (-bb - Math.sqrt(discriminant)) / (2 * aa);
  return t >= 0 && t <= 1 ? t : null;
}

/** Continuous intersection against the batter's vertical body capsule. */
export function sweptBatterTime(a, b, body) {
  const radius = body.radius + BALL_RADIUS, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const rx = a.x - body.x, rz = a.z - body.z;
  const candidates = [0, 1], aa = dx * dx + dz * dz, bb = 2 * (rx * dx + rz * dz), cc = rx * rx + rz * rz - radius * radius;
  const discriminant = bb * bb - 4 * aa * cc;
  if (aa > 1e-12 && discriminant >= 0) candidates.push((-bb - Math.sqrt(discriminant)) / (2 * aa), (-bb + Math.sqrt(discriminant)) / (2 * aa));
  if (Math.abs(dy) > 1e-12) candidates.push((body.bottom - a.y) / dy, (body.top - a.y) / dy);
  let first = null;
  for (const t of candidates) {
    const y = a.y + dy * t;
    if (t >= 0 && t <= 1 && y >= body.bottom - 1e-9 && y <= body.top + 1e-9 && (rx + dx * t) ** 2 + (rz + dz * t) ** 2 <= radius * radius + 1e-9) first = first === null ? t : Math.min(first, t);
  }
  for (const y of [body.bottom, body.top]) {
    const center = { x: body.x, y, z: body.z }, t = sweptSphereTime(a, b, center, center, radius);
    if (t !== null) first = first === null ? t : Math.min(first, t);
  }
  return first;
}

export class BaseballGame {
  constructor(options = {}) {
    const difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : 'rookie';
    this.options = {
      seed: (finite(options.seed, 2003) >>> 0) || 2003,
      innings: [3, 6, 9].includes(options.innings) ? options.innings : 3,
      mode: options.mode === 'practice' ? 'practice' : 'exhibition', difficulty,
      guidance: ['simple', 'moderate', 'expert'].includes(options.guidance) ? options.guidance : 'simple',
      pitcher: Object.hasOwn(PITCHERS, options.pitcher) ? options.pitcher : 'balanced',
      opponentPitcher: Object.hasOwn(PITCHERS, options.opponentPitcher) ? options.opponentPitcher : 'balanced',
      team: resolveTeamId(options.team, 'harbor'),
      opponentTeam: resolveTeamId(options.opponentTeam, 'foundry'),
      humanSides: Array.isArray(options.humanSides) ? [...new Set(options.humanSides.filter(side => side === 0 || side === 1))] : [0],
      localSide: options.localSide === 1 ? 1 : 0,
      inputWindow: clamp(finite(options.inputWindow, 0.1), 0.1, 0.25),
      scenario: options.mode === 'practice' && ['runners', 'mound'].includes(options.scenario) ? options.scenario : null,
      park: resolveParkId(options.park),
    };
    this._accumulator = 0;
    this._events = [];
    this.lastRejection = null;
    this.state = {
      version: 1, options: { ...this.options }, rng: this.options.seed, time: 0, tick: 0,
      phase: 'ready', phaseTime: 0, phaseStartedAt: 0, inning: 1, half: 'top',
      outs: 0, balls: 0, strikes: 0, bases: [null, null, null], score: [0, 0], hits: [0, 0], errors: [0, 0], hitByPitches: [0, 0],
      lineScore: [[0], [0]], battingSide: 0, batterIndex: [0, 0], nextRunnerId: 1, nextPitchId: 1,
      ball: { x: 0, y: 1.85, z: 18.44, prevX: 0, prevY: 1.85, prevZ: 18.44, vx: 0, vy: 0, vz: 0, visible: false, bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null },
      pitch: null, swing: null, play: null, result: null, lastContact: null, homeRun: null, closePlay: null,
      fielders: [], runners: [], pending: null,
      defensiveAlignment: ['normal', 'normal'],
      hitterReads: [null, null],
      pitching: this._initialPitching(),
      lineupChanges: [{}, {}], ejections: [[], []], temper: [0, 0], confrontation: null, brawl: null,
      pickoffAttempts: 0, readyActionChecked: false, cadence: null, batterTimeUsed: false,
      practice: { pitches: 0, swings: 0, contacts: 0, hits: 0, homeRuns: 0, bestDistance: 0, hitByPitches: 0 },
    };
    this.state.fielders = this._newFielders();
    this.state.cadence = createPitchCadence(this.state, this.currentBatter, { newBatter: true });
    if (this.options.scenario === 'runners') this._setupRunningPractice();
    if (this.options.scenario === 'mound') this._setupMoundPractice();
  }

  get isBatting() { return this.options.mode === 'practice' || this.state.battingSide === this.options.localSide; }
  get isHumanBatting() { return this.options.mode === 'practice' || this.options.humanSides.includes(this.state.battingSide); }
  get isHumanFielding() { return this.options.mode !== 'practice' && this.options.humanSides.includes(1 - this.state.battingSide); }
  _commandIsBatting(input) { return (input.side ?? this.options.localSide) === this.state.battingSide; }
  get interpolationAlpha() { return this._accumulator / STEP; }
  get difficulty() { return DIFFICULTIES[this.options.difficulty]; }
  get currentBatter() { return { ...getBatter(this.state), hand: getBatterHand(this.state) }; }
  get activePitcher() {
    const person = getPitcher(this.state), profile = PITCHERS[person.profileId] || PITCHERS.balanced;
    return { ...profile, ...person, id: profile.id, playerId: person.id, hand: person.throws };
  }
  get availablePitches() { return [...this.activePitcher.pitches]; }
  get longCadence() { return usesLongCadence(this.options); }
  get canPitch() { const s = this.state; return s.phase === 'ready' && (!this.longCadence || !s.cadence || s.cadence.ready === true && s.time + 1e-9 >= s.cadence.readyAt); }
  get canCallTime() { const s = this.state; return this.longCadence && s.phase === 'ready' && !s.batterTimeUsed && !s.runners.some(r => r.stealing && !r.out && !r.scored); }
  get autoContinueAt() { const s = this.state; return this.longCadence && s.phase === 'result' && s.pending === 'pitch' && Number.isFinite(s.result?.autoContinueAt) ? s.result.autoContinueAt : null; }
  resetClock() { this._accumulator = 0; }

  _initialPitching() {
    return [0, 1].map(side => {
      const profileId = side === 0 ? this.options.pitcher : this.options.opponentPitcher;
      const person = getRoster(side, this.options).pitchers.find(p => p.profileId === profileId) || getRoster(side, this.options).pitchers[0];
      return { activeId: person.id, usedIds: [], pitchCounts: {} };
    });
  }

  getBullpen(side = this.options.localSide) {
    side = side === 1 ? 1 : 0;
    const usage = this.state.pitching[side];
    return getRoster(side, this.options).pitchers.map(person => {
      const profile = PITCHERS[person.profileId], pitchCount = usage.pitchCounts[person.id] || 0;
      const active = person.id === usage.activeId, removed = usage.usedIds.includes(person.id);
      return { ...profile, ...person, pitchCount, ejected: this.state.ejections?.[side]?.includes(person.id) || false, energy: this.options.mode === 'practice' ? 1 : Math.max(0, 1 - pitchCount / (person.stamina || profile.stamina)), active, removed, available: !active && !removed };
    });
  }

  getBench(side = this.options.localSide) {
    side = side === 1 ? 1 : 0;
    const active = new Set(getLineup(this.state, side).map(p => p.id));
    return getRoster(side, this.options).bench.map(person => {
      const ejected = this.state.ejections[side].includes(person.id);
      return { ...person, active: active.has(person.id), ejected, available: !active.has(person.id) && !ejected };
    });
  }

  _setupMoundPractice() {
    const s = this.state;
    // A self-contained drill. Reset both benches between attempts; no match statistics carry out.
    const starters = s.practice.moundStarters ||= { pitcher: this.options.pitcher, opponentPitcher: this.options.opponentPitcher };
    Object.assign(this.options, starters); Object.assign(s.options, starters);
    s.pitching = this._initialPitching(); s.lineupChanges = [{}, {}]; s.ejections = [[], []];
    s.temper = [MOUND_RULES.hitsToOffer, 0]; s.hitByPitches = [MOUND_RULES.hitsToOffer, 0];
    s.battingSide = 0; s.batterIndex = [0, 0]; s.outs = 0; s.balls = 0; s.strikes = 0;
    s.score = [0, 0]; s.lineScore = [[0], [0]]; s.pitch = null; s.swing = null; s.play = null; s.brawl = null; s.confrontation = null;
    const batter = this.currentBatter, runner = this._runner(batter);
    s.bases = [runner, null, null]; s.runners = [this._liveRunner(runner, 1)]; s.fielders = this._newFielders();
    this._advanceBatter();
    this._complete('Hit by pitch', 'Mound showdown drill: a second hit batter. Take first or charge the mound.', 'hitByPitch', 'batter');
    this._offerConfrontation(batter);
  }

  _offerConfrontation(batter) {
    const s = this.state, side = s.battingSide, pitchingSide = 1 - side;
    s.confrontation = null;
    if (s.phase !== 'result' || s.pending === 'final' || s.temper[side] < MOUND_RULES.hitsToOffer ||
        (this.options.mode === 'practice' && this.options.scenario !== 'mound') ||
        !this.getBench(side).some(p => p.available) || !this.getBullpen(pitchingSide).some(p => p.available)) return;
    const pitcher = { ...getPitcher(s), hand: getPitcher(s).throws };
    s.confrontation = { battingSide: side, pitchingSide, batter: { ...batter }, pitcher,
      hitCount: s.temper[side], pitchId: s.pitch?.id ?? s.nextPitchId, offeredAt: s.time };
    this._event('mound-offer', { side, hitCount: s.temper[side], name: batter.name, pitcherName: pitcher.name });
  }

  _chargeMound(input, cpu = false) {
    const s = this.state, offer = s.confrontation, side = input.side ?? this.options.localSide;
    if (s.phase !== 'result' || !offer || s.pending === 'final') return this._reject('There is no mound confrontation to choose.');
    if (side !== offer.battingSide) return this._reject('Only the hit batter can choose to charge.');
    if (!cpu && !this.options.humanSides.includes(side)) return this._reject('That player is controlled by the computer.');
    const replacement = this.getBench(side).find(p => p.available), pitcherReplacement = this.getBullpen(offer.pitchingSide).find(p => p.available);
    if (!replacement || !pitcherReplacement || getPitcher(s).id !== offer.pitcher.id) return this._reject('The teams cannot make the required replacements.');
    const fighters = [0, 1].map(team => {
      const role = team === side ? 'batter' : 'pitcher', person = role === 'batter' ? offer.batter : offer.pitcher;
      return { side: team, playerId: person.id, name: person.name, number: person.number, hand: person.hand || person.throws,
        role, health: 100, stamina: 100, action: 'idle', actionStartedAt: s.time, actionUntil: s.time,
        cooldownUntil: s.time, impactAt: null, impactDone: true, hitAt: null, blockedAt: null, dodgedAt: null,
        hits: 0, blocks: 0, dodges: 0, counterUntil: 0, nextAiAt: s.time + MOUND_RULES.chargeDuration + .45 + team * .12 };
    });
    s.brawl = { startedAt: s.time, stage: 'charge', stageStartedAt: s.time, fightEndsAt: s.time + MOUND_RULES.chargeDuration + MOUND_RULES.fightDuration,
      battingSide: side, pitchingSide: offer.pitchingSide, batter: { ...offer.batter }, pitcher: { ...offer.pitcher }, fighters,
      winner: null, reason: null, batterReplacement: { ...replacement }, pitcherReplacement: { ...pitcherReplacement },
      savedResult: clone(s.result), savedPending: s.pending, cpuCharge: cpu };
    s.temper[side] = 0; s.confrontation = null; s.ball.visible = false;
    this._phase('brawl');
    this._event('mound-charge', { side, battingSide: side, pitchingSide: offer.pitchingSide, batterName: offer.batter.name, pitcherName: offer.pitcher.name });
    return true;
  }

  _fightCommand(input, cpu = false) {
    const s = this.state, fight = s.brawl, side = input.side ?? this.options.localSide;
    if (s.phase !== 'brawl' || fight?.stage !== 'fight') return this._reject('Wait until the players reach the mound.');
    if (side !== 0 && side !== 1 || !Object.hasOwn(FIGHT_ACTIONS, input.action)) return this._reject('Choose jab, guard or dodge.');
    if (!cpu && !this.options.humanSides.includes(side)) return this._reject('That player is controlled by the computer.');
    const fighter = fight.fighters[side], action = FIGHT_ACTIONS[input.action];
    if (s.time + 1e-9 < fighter.cooldownUntil) return this._reject('Recover before your next move.');
    if (fighter.stamina + 1e-9 < action.cost) return this._reject('Let your stamina recover.');
    fighter.stamina = Math.max(0, fighter.stamina - action.cost);
    fighter.action = input.action; fighter.actionStartedAt = s.time; fighter.actionUntil = s.time + action.duration;
    fighter.cooldownUntil = s.time + action.cooldown; fighter.impactAt = input.action === 'jab' ? s.time + action.impact : null;
    fighter.impactDone = input.action !== 'jab';
    fighter.counter = input.action === 'jab' && s.time <= fighter.counterUntil;
    if (input.action === 'jab') fighter.counterUntil = 0;
    this._event('fight-action', { side, action: input.action, name: fighter.name });
    return true;
  }

  _cpuFight() {
    const s = this.state, brawl = s.brawl;
    for (const fighter of brawl.fighters) {
      if (this.options.humanSides.includes(fighter.side) || s.time < fighter.nextAiAt || s.time < fighter.cooldownUntil) continue;
      const opponent = brawl.fighters[1 - fighter.side];
      const incoming = opponent.action === 'jab' && !opponent.impactDone && opponent.impactAt - s.time > .05;
      // React to the opponent's visible windup, without knowing a future input.
      const chance = this._random();
      const action = incoming ? (chance < .48 && fighter.stamina >= FIGHT_ACTIONS.dodge.cost ? 'dodge' : 'guard') :
        (fighter.stamina >= 40 && chance < .80 ? 'jab' : chance < .72 ? 'guard' : 'jab');
      this._fightCommand({ side: fighter.side, action }, true);
      fighter.nextAiAt = s.time + .28 + this._random() * .36;
    }
  }

  _tickBrawl() {
    const s = this.state, fight = s.brawl;
    if (!fight) return;
    if (fight.stage === 'charge') {
      if (s.time - fight.stageStartedAt + 1e-9 >= MOUND_RULES.chargeDuration) {
        fight.stage = 'fight'; fight.stageStartedAt = s.time; fight.fightEndsAt = s.time + MOUND_RULES.fightDuration;
        this._event('fight-start', { battingSide: fight.battingSide, pitchingSide: fight.pitchingSide });
      }
      return;
    }
    if (fight.stage === 'separate') {
      if (s.time - fight.stageStartedAt + 1e-9 >= MOUND_RULES.separateDuration) this._finishBrawl();
      return;
    }
    for (const fighter of fight.fighters) {
      fighter.stamina = Math.min(100, fighter.stamina + 14 * STEP);
      if (s.time >= fighter.actionUntil && fighter.impactDone) fighter.action = 'idle';
    }
    this._cpuFight();
    // Resolve impacts in the same tick before deciding a winner, so simultaneous jabs are fair.
    for (const attacker of fight.fighters) {
      if (attacker.action !== 'jab' || attacker.impactDone || s.time + 1e-9 < attacker.impactAt) continue;
      attacker.impactDone = true;
      const defender = fight.fighters[1 - attacker.side];
      const dodged = defender.action === 'dodge' && s.time <= defender.actionUntil;
      const blocked = !dodged && defender.action === 'guard' && s.time <= defender.actionUntil;
      const damage = dodged ? 0 : blocked ? 3 : attacker.counter ? 24 : 17;
      defender.health = Math.max(0, defender.health - damage);
      if (dodged) { defender.dodges++; defender.dodgedAt = s.time; defender.counterUntil = s.time + 1.2; }
      else if (blocked) { defender.blocks++; defender.blockedAt = s.time; defender.counterUntil = s.time + 1.2; attacker.cooldownUntil += .15; }
      else { attacker.hits++; defender.hitAt = s.time; }
      this._event('fight-hit', { side: attacker.side, targetSide: defender.side, name: attacker.name, targetName: defender.name, damage, blocked, dodged });
    }
    if (fight.fighters.some(f => f.health <= 0) || s.time + 1e-9 >= fight.fightEndsAt) {
      const [a, b] = fight.fighters;
      fight.winner = a.health === b.health ? null : a.health > b.health ? 0 : 1;
      fight.reason = fight.fighters.some(f => f.health <= 0) ? 'stoppage' : 'time';
      fight.stage = 'separate'; fight.stageStartedAt = s.time;
      this._event('fight-end', { winner: fight.winner, reason: fight.reason, batterName: fight.batter.name, pitcherName: fight.pitcher.name });
    }
  }

  _finishBrawl() {
    const s = this.state, fight = s.brawl, battingSide = fight.battingSide, pitchingSide = fight.pitchingSide;
    const batter = fight.batter, pitcher = fight.pitcher, replacement = fight.batterReplacement, relief = fight.pitcherReplacement;
    const slot = getLineup(s, battingSide).findIndex(p => p.id === batter.id);
    if (slot >= 0) s.lineupChanges[battingSide][getRoster(battingSide, this.options).lineup[slot].id] = replacement.id;
    s.ejections[battingSide].push(batter.id); s.ejections[pitchingSide].push(pitcher.id);
    const usage = s.pitching[pitchingSide];
    if (!usage.usedIds.includes(pitcher.id)) usage.usedIds.push(pitcher.id);
    usage.activeId = relief.id;
    const option = pitchingSide === 0 ? 'pitcher' : 'opponentPitcher';
    this.options[option] = s.options[option] = relief.profileId;
    const hand = replacement.bats === 'S' ? (relief.throws === 'L' ? 'R' : 'L') : replacement.bats;
    for (const runner of [...s.bases.filter(Boolean), ...s.runners]) {
      if (runner.playerId === batter.id) Object.assign(runner, { playerId: replacement.id, name: replacement.name, number: replacement.number, hand, speed: replacement.speed });
    }
    this._syncFielderRoster();
    this._event('ejection', { side: battingSide, playerId: batter.id, name: batter.name, role: 'batter', replacementId: replacement.id, replacementName: replacement.name });
    this._event('ejection', { side: pitchingSide, playerId: pitcher.id, name: pitcher.name, role: 'pitcher', replacementId: relief.id, replacementName: relief.name });
    this._event('pitching-change', { side: pitchingSide, pitcherId: relief.id, name: relief.name, throws: relief.throws, delivery: relief.delivery, forced: true });
    fight.stage = 'done'; fight.finishedAt = s.time;
    const winnerName = fight.winner === null ? null : fight.fighters[fight.winner].name;
    const detail = `${winnerName ? `${winnerName} gets the better of it. ` : 'The umpire breaks it up. '}${batter.name} and ${pitcher.name} are ejected. ${replacement.name} takes first; ${relief.name} takes the mound. The hit-by-pitch award stands.`;
    this._complete('Both players ejected', detail, 'brawl', fight.savedPending, { winner: fight.winner, ejections: [batter.id, pitcher.id] });
  }

  /** Lobby/menu selection before anybody has thrown a pitch. */
  setStartingPitcher(side, profileId) {
    if (side !== 0 && side !== 1 || !Object.hasOwn(PITCHERS, profileId) || this.state.nextPitchId !== 1 || this.state.phase !== 'ready') return false;
    const person = getRoster(side, this.options).pitchers.find(p => p.profileId === profileId);
    if (!person) return false;
    this.state.pitching[side] = { activeId: person.id, usedIds: [], pitchCounts: {} };
    const key = side === 0 ? 'pitcher' : 'opponentPitcher';
    this.options[key] = this.state.options[key] = profileId;
    this._syncFielderRoster();
    return true;
  }

  setStartingTeam(side, teamId) {
    if ((side !== 0 && side !== 1) || this.state.nextPitchId !== 1 || this.state.phase !== 'ready') return false;
    const key = side === 0 ? 'team' : 'opponentTeam';
    this.options[key] = this.state.options[key] = resolveTeamId(teamId, this.options[key]);
    this.state.pitching[side] = this._initialPitching()[side];
    this.state.lineupChanges[side] = {}; this.state.ejections[side] = [];
    this._syncFielderRoster();
    if (side === this.state.battingSide) this.state.cadence = createPitchCadence(this.state, this.currentBatter, { newBatter: true });
    return true;
  }

  _changePitcher(input, cpu = false) {
    const s = this.state, side = input.side ?? this.options.localSide;
    if (!['ready', 'result', 'half'].includes(s.phase) || s.pending === 'final') return this._reject('Make a pitching change between plays.');
    if (s.confrontation && side === s.confrontation.pitchingSide) return this._reject('Wait for the hitter to take first or charge the mound.');
    const person = getRoster(side, this.options).pitchers.find(p => p.id === input.pitcherId), usage = s.pitching[side];
    if (!person) return this._reject('Choose a pitcher from your own roster.');
    if (usage.activeId === person.id) return this._reject('That pitcher is already in the game.');
    if (usage.usedIds.includes(person.id)) return this._reject('A removed pitcher cannot return to this game.');
    usage.usedIds.push(usage.activeId); usage.activeId = person.id;
    const key = side === 0 ? 'pitcher' : 'opponentPitcher';
    this.options[key] = s.options[key] = person.profileId;
    this._syncFielderRoster();
    this._event('pitching-change', { side, pitcherId: person.id, name: person.name, throws: person.throws, delivery: person.delivery, cpu });
    return true;
  }

  _cpuBullpen() {
    const s = this.state, side = 1 - s.battingSide;
    if (this.options.mode === 'practice' || this.options.humanSides.includes(side) || s.phase !== 'ready') return;
    const bullpen = this.getBullpen(side), current = bullpen.find(p => p.active);
    if (current.energy > .18) return;
    const available = bullpen.filter(p => p.available);
    // Save the short flamethrower for a close late inning; otherwise use endurance.
    const closeLate = s.inning >= this.options.innings && Math.abs(s.score[0] - s.score[1]) <= 2;
    available.sort((a, b) => (closeLate && b.profileId === 'heat104' ? 100 : b.stamina) - (closeLate && a.profileId === 'heat104' ? 100 : a.stamina));
    if (available[0]) this._changePitcher({ side, pitcherId: available[0].id }, true);
  }

  _setupRunningPractice() {
    const s = this.state;
    const roster = getRoster(s.battingSide, this.options);
    const first = this._runner(roster.lineup[1]), third = this._runner(roster.lineup[7]);
    s.bases = [first, null, third];
    s.runners = [this._liveRunner(first, 1), this._liveRunner(third, 3)];
  }

  _syncPreRunners() {
    const s = this.state;
    s.runners = s.bases.flatMap((baseRunner, i) => {
      if (!baseRunner) return [];
      const runner = s.runners.find(r => r.id === baseRunner.id && !r.out);
      return [runner || this._liveRunner(baseRunner, i + 1)];
    });
  }

  _leadCommand(input) {
    const s = this.state;
    if (s.phase !== 'ready') return this._reject('Set your lead before the pitcher starts the delivery.');
    if (s.cadence?.kind === 'timeout' && !this.canPitch) return this._reject('Time is called. Wait until the batter returns.');
    this._syncPreRunners();
    const runner = s.runners.find(r => r.id === input.runnerId);
    if (!runner || runner.stealing) return this._reject('Choose a runner holding a base.');
    let amount = input.amount;
    if (input.action === 'extend') amount = Math.min(2, (runner.leadLevel || 0) + 1);
    if (input.action === 'shorten') amount = Math.max(0, (runner.leadLevel || 0) - 1);
    if (!Number.isInteger(amount) || amount < 0 || amount > 2) return this._reject('Choose an on-base, normal or aggressive lead.');
    runner.leadLevel = amount; runner.leadDistance = [0, 2.4, 4.8][amount];
    this._event('lead', { runnerId: runner.id, level: amount });
    return true;
  }

  _stealCommand(input) {
    const s = this.state;
    if (!['ready', 'windup', 'pitch'].includes(s.phase)) return this._reject('Call the steal before or during the pitch.');
    if (s.phase === 'ready' && s.cadence?.kind === 'timeout' && !this.canPitch) return this._reject('Time is called. Wait until the batter returns.');
    this._syncPreRunners();
    const runner = s.runners.find(r => r.id === input.runnerId && !r.out && !r.scored);
    if (!runner || runner.fromBase < 1 || runner.fromBase > 3) return this._reject('Choose a runner on first, second or third.');
    if (runner.stealing) return this._reject('The runner is already going. Use RETURN when the throw is live.');
    if (s.phase === 'ready' && (input.action === 'cancel' || runner.stealQueued)) {
      runner.stealQueued = false; this._event('steal-cancel', { runnerId: runner.id }); return true;
    }
    const occupied = s.runners.find(r => r.id !== runner.id && !r.out && r.fromBase === runner.fromBase + 1);
    if (occupied && !occupied.stealQueued && !occupied.stealing) return this._reject('Advance the lead runner before stealing into an occupied base.');
    if (s.phase === 'ready') {
      runner.stealQueued = true;
      this._event('steal-queued', { runnerId: runner.id, base: runner.fromBase + 1 });
    } else this._beginSteal(runner, s.time + 0.12);
    return true;
  }

  _beginSteal(runner, reactionAt) {
    const s = this.state;
    runner.stealQueued = false; runner.stealing = true; runner.manual = true;
    runner.targetBase = Math.min(4, runner.fromBase + 1); runner.reactionAt = reactionAt; runner.safe = false;
    runner.stealStartedAt = reactionAt;
    this._event('steal', { runnerId: runner.id, base: runner.targetBase });
  }

  _updatePreRunners() {
    const s = this.state;
    this._syncPreRunners();
    const ordered = [...s.runners].sort((a, b) => b.fromBase - a.fromBase);
    for (const runner of ordered) {
      runner.prevX = runner.x; runner.prevZ = runner.z; runner.prevPathPosition = runner.pathPosition;
      let destination = runner.stealing ? runner.targetBase : runner.fromBase + (runner.leadDistance || 0) / BASE_DISTANCE;
      if (runner.reactionAt > s.time) destination = runner.pathPosition;
      const direction = Math.sign(destination - runner.pathPosition);
      let next = advanceRunner(runner, destination, STEP, BASE_DISTANCE, !runner.stealing);
      const lead = ordered.filter(r => r.fromBase > runner.fromBase && !r.scored).sort((a, b) => a.pathPosition - b.pathPosition)[0];
      if (direction > 0 && lead) next = Math.min(next, Math.max(runner.pathPosition, lead.pathPosition - 0.045));
      runner.pathPosition = clamp(next, runner.fromBase, 4);
      this._recordDeparture(runner);
      if (!runner.stealing && runner.pathPosition === runner.fromBase && runner.leftAt?.[runner.fromBase] > runner.touchedAt[runner.fromBase]) {
        runner.touchedAt[runner.fromBase] = s.time;
      }
      if (runner.stealing && Math.abs(runner.pathPosition - runner.targetBase) < 1e-8) {
        runner.base = runner.targetBase; runner.highestBase = Math.max(runner.highestBase, runner.base);
        runner.touchedAt[runner.base] ??= s.time;
        if (runner.base === 4) { runner.scored = true; runner.scoredAt ??= s.time; }
      }
      const index = Math.min(3, Math.floor(runner.pathPosition)), fraction = runner.pathPosition - index;
      runner.x = lerp(BASES[index].x, BASES[index + 1].x, fraction); runner.z = lerp(BASES[index].z, BASES[index + 1].z, fraction);
      runner.progress = runner.pathPosition - runner.fromBase;
      runner.safe = Math.abs(runner.pathPosition - Math.round(runner.pathPosition)) < 1e-8;
    }
    if (s.phase === 'windup' || s.phase === 'pitch') {
      const assigned = ['P', 'C'];
      for (const runner of ordered) {
        if (!runner.stealing || runner.pathPosition <= runner.fromBase + .04 || runner.targetBase === 4) continue;
        const receiver = this._receiverForBase(runner.targetBase, null, assigned);
        if (receiver) { this._moveFielder(receiver, BASES[runner.targetBase]); assigned.push(receiver.id); }
      }
    }
  }

  _cpuRunningDecisions() {
    const s = this.state;
    if (!s.runners.length) return;
    if (!this.isHumanBatting && !s.cpuRunnerChecked && s.phaseTime >= 0.45) {
      s.cpuRunnerChecked = true;
      for (const runner of [...s.runners].sort((a, b) => b.fromBase - a.fromBase)) {
        const pace = clamp((runner.speed - 5.5) / 2.8, 0, 1);
        runner.leadLevel = this._random() < .10 + pace * .24 ? 2 : 1;
        runner.leadDistance = [0, 2.4, 4.8][runner.leadLevel];
        const occupied = s.bases[runner.fromBase];
        const catcher = s.fielders.find(f => f.id === 'C'), pitcher = this.activePitcher;
        const delivery = DELIVERIES[pitcher.delivery] || DELIVERIES.classic;
        const runnerTime = .10 + runnerTravelTime({ ...runner, pathPosition: runner.fromBase + runner.leadDistance / BASE_DISTANCE, runVelocity: 0 }, runner.fromBase + 1, BASE_DISTANCE);
        const defenseTime = delivery.duration + 18.44 / ((pitcher.maxMph || 94) * .44704) + .26 + .70 +
          throwTravelTime({ ...BASES[4], y: 1.45 }, { ...BASES[runner.fromBase + 1], y: 1.25 }, { arm: catcher?.arm });
        // Use visible speed, lead, delivery and catcher arm. The CPU does not
        // know the pitch about to be selected or the eventual release quality.
        const matchup = clamp(.45 + (defenseTime - runnerTime) * 1.35, .05, 1.4);
        const deficit = s.score[1 - s.battingSide] - s.score[s.battingSide];
        const chance = (runner.fromBase === 1 ? .24 : runner.fromBase === 2 ? .10 : .012) * matchup * (deficit > 3 ? .4 : 1);
        if (!occupied && this._random() < chance) runner.stealQueued = true;
      }
    }
    if (!this.isHumanFielding && !s.readyActionChecked && s.phaseTime >= 2.55) {
      s.readyActionChecked = true;
      const candidate = [...s.runners].sort((a, b) => b.leadLevel - a.leadLevel || a.fromBase - b.fromBase)[0];
      if ((s.pickoffAttempts || 0) < 2 && candidate?.leadLevel > 0 && this._random() < (candidate.leadLevel === 2 ? 0.48 : 0.08)) this._startPickoff(candidate.fromBase);
    }
  }

  _pickoffCommand(input) {
    const s = this.state, base = input.base;
    if (s.phase !== 'ready') return this._reject('A pickoff must start before the delivery.');
    if (!this.canPitch) return this._reject('Wait until the batter and pitcher are ready.');
    if (!Number.isInteger(base) || base < 1 || base > 3 || !s.bases[base - 1]) return this._reject('Choose an occupied base for the pickoff.');
    if ((s.pickoffAttempts || 0) >= 2) return this._reject('Two pickoff attempts used for this batter. Deliver a pitch.');
    this._syncPreRunners(); this._startPickoff(base); return true;
  }

  _startPickoff(base) {
    const s = this.state;
    s.pickoffAttempts = (s.pickoffAttempts || 0) + 1;
    this._beginRunningPlay('pickoff', null, base);
    this._event('pickoff', { base, attempts: s.pickoffAttempts });
  }

  _beginRunningPlay(kind, pitchCall = null, pickoffBase = null) {
    const s = this.state;
    s.play = {
      kind, stage: 'held', fair: true, hitAt: s.time, age: 0, initialBases: clone(s.bases), initialOuts: s.outs,
      batter: null, outs: [], runCrossings: s.runners.filter(r => r.scored).map(r => ({ runnerId: r.id, time: r.scoredAt })),
      maxDistance: 0, ballKind: 'running', fielder: kind === 'pickoff' ? 'P' : 'C', heldAt: s.time,
      possessionAt: s.time, throw: null, throwBase: null, queuedBase: null, receiver: null,
      throwReadyAt: s.time + 0.18, transferUntil: null, decisionUntil: s.time + 1.8,
      lastActionAt: s.time, coverBase: kind === 'steal' ? 4 : null, recommendedBase: null, pitchCall,
      ...(kind === 'steal' && s.pitch?.type === 'pitchout' ? { pitchout: true, pitchoutTransferUsed: false } : {}),
    };
    for (const runner of s.runners) {
      runner.forcedBase = null;
      if (!runner.stealing || kind === 'pickoff') {
        runner.targetBase = runner.fromBase; runner.manual = false; runner.stealQueued = false;
        // A larger lead costs real return distance and a slower first reaction.
        runner.reactionAt = kind === 'pickoff' ? s.time + (runner.leadLevel === 2 ? 0.48 : 0.20) : s.time;
      }
    }
    this._phase('live');
    const holder = s.fielders.find(f => f.id === s.play.fielder);
    this._fieldBall(holder, kind === 'steal' ? 'pitch' : 'pickoff');
    s.play.coverBase = kind === 'steal' ? 4 : null;
    if (kind === 'pickoff') this._prepareThrow(pickoffBase);
    else if (!this.isHumanFielding) {
      const target = this._recommendBase(); if (target && target !== 4) this._prepareThrow(target);
    }
    this._event('running-play', { kind });
  }

  _finishRunningPlay() {
    const s = this.state, p = s.play, before = s.score[s.battingSide];
    this._saveSettlement();
    const third = s.outs >= 3 ? p.outs.at(-1) : null;
    for (const crossing of p.runCrossings) {
      if (third && crossing.time >= third.time - 1e-9) continue;
      const runner = s.runners.find(r => r.id === crossing.runnerId && !r.out);
      if (runner) this._scoreRun(runner);
    }
    const bases = [null, null, null];
    for (const runner of s.runners) {
      if (runner.out || runner.scored) continue;
      const base = Math.round(runner.pathPosition);
      if (base >= 1 && base <= 3 && !bases[base - 1]) bases[base - 1] = this._runnerRecord(runner);
    }
    s.bases = this.options.mode === 'practice' ? [null, null, null] : bases;
    const advanced = s.runners.filter(r => !r.out && r.highestBase > r.fromBase);
    const outs = p.outs.length, runs = s.score[s.battingSide] - before;
    const title = p.kind === 'pickoff' ? (outs ? 'Picked off!' : 'Back safely') : outs ? 'Caught stealing' : advanced.length ? 'Stolen base' : 'Runner holds';
    const detail = [p.pitchCall?.detail, ...p.outs.map(out => `Out at ${this._baseName(out.base)} (${out.type})`),
      ...advanced.map(r => `Runner ${r.number} reaches ${this._baseName(r.highestBase)}`), runs ? `${runs} run${runs === 1 ? '' : 's'} score` : ''].filter(Boolean).join(' · ');
    const next = s.outs >= 3 ? this._halfEndDecision() : this._isWalkoff() ? 'final' : p.pitchCall?.next || 'pitch';
    this._complete(title, detail || 'Runner returns to the bag. The count is unchanged.', p.kind === 'pickoff' ? (outs ? 'pickoff' : 'pickoffSafe') : outs ? 'caughtStealing' : advanced.length ? 'stolenBase' : p.pitchCall?.kind || 'runnerHold', next, { runs, outsOnPlay: outs });
  }

  _catchFly(fielder, time) {
    const s = this.state, p = s.play, batter = s.runners.find(r => r.id === p.batter.id);
    p.foulCatch = !p.fair; p.fair = true;
    p.caught = true; p.catchAt = time; p.catchFielder = fielder.id;
    this._fieldBall(fielder, 'catch');
    this._fielderAction(fielder, 'receive', .46);
    for (const runner of [...s.runners].sort((a, b) => b.fromBase - a.fromBase)) {
      if (runner === batter || runner.out) continue;
      runner.tagRequired = Math.abs(runner.pathPosition - runner.fromBase) > 1e-8;
      runner.tagReady = !runner.tagRequired; runner.taggedAt = runner.tagReady ? time : null;
      const nextBase = Math.min(4, runner.fromBase + 1);
      const runTime = runnerTravelTime({ ...runner, pathPosition: runner.fromBase, runVelocity: 0 }, nextBase, BASE_DISTANCE);
      const returnTime = runnerTravelTime(runner, runner.fromBase, BASE_DISTANCE);
      const throwTime = this._defensiveArrival(Math.min(4, runner.fromBase + 1));
      const cpuAdvance = !this.isHumanBatting && p.initialOuts < 2 && runner.fromBase >= 2 &&
        !this._baseBlocked(runner, nextBase) && throwTime > runTime + returnTime + .25;
      runner.tagQueued = (runner.manual && runner.targetBase > runner.fromBase) || cpuAdvance;
      runner.tagDestination = runner.tagQueued ? Math.min(4, Math.max(runner.fromBase + 1, runner.targetBase)) : null;
      runner.targetBase = runner.tagRequired ? runner.fromBase : runner.tagQueued ? runner.tagDestination : runner.fromBase;
      runner.manual = true; runner.forcedBase = null;
      if (runner.tagReady) runner.tagQueued = false;
    }
    this._event('catch', { fielder: fielder.id, tagUp: s.runners.some(r => r !== batter && !r.out) });
    this._retireRunner(batter, 1, 'catch', time);
    if (s.phase === 'live') {
      p.decisionUntil = Math.max(p.decisionUntil, s.time + (this.isHumanBatting ? 2.4 : 1.0));
      p.lastCall = { title: 'Caught', detail: 'Tag the starting base before advancing.', time };
      if (s.runners.every(r => r.out || r.scored)) this._finishLive();
    }
  }

  _newFielders() {
    const side = 1 - (this.state?.battingSide || 0), lineup = getLineup(this.state, side);
    const positions = ALIGNMENT_POSITIONS[this.state?.defensiveAlignment?.[side]] || ALIGNMENT_POSITIONS.normal;
    return FIELDING_POSITIONS.map(p => {
      const person = p.id === 'P' ? getPitcher(this.state || { options: this.options }, side) : lineup.find(player => player.position === p.id);
      let { x, z } = positions[p.id] || p;
      const length = Math.hypot(x, z), limit = fieldRadius(Math.atan2(x, z), this.options.park) - .55;
      if (length > limit) { x *= limit / length; z *= limit / length; }
      return { ...p, playerId: person?.id, name: person?.name, number: person?.number, throws: person?.throws || 'R', delivery: person?.delivery,
        speed: person?.speed || p.speed, arm: person?.arm ?? .60, accuracy: person?.accuracy ?? .76, fielding: person?.fielding ?? .78,
        appearance: person?.appearance, action: 'ready', actionStartedAt: this.state?.time || 0, actionUntil: 0,
        x, z, y: 0, prevX: x, prevZ: z, target: { x, z }, hasBall: false };
    });
  }
  _defenseCommand(input) {
    const s = this.state;
    if (!['ready', 'result', 'half'].includes(s.phase) || s.pending === 'final') return this._reject('Set the defense between plays, before the delivery.');
    if (!Object.hasOwn(DEFENSIVE_ALIGNMENTS, input.alignment)) return this._reject('Choose a listed defensive alignment.');
    const side = 1 - s.battingSide;
    s.defensiveAlignment[side] = input.alignment;
    // Dead-ball repositioning only. Live ball/player movement remains authoritative.
    if (s.phase === 'ready') s.fielders = this._newFielders();
    this._event('defense', { side, alignment: input.alignment });
    return true;
  }
  _cpuDefense() {
    const s = this.state;
    if (this.isHumanFielding || this.options.mode === 'practice') return;
    const close = Math.abs(s.score[0] - s.score[1]) <= 2;
    s.defensiveAlignment[1 - s.battingSide] = s.outs < 2 && s.bases[2] && s.inning >= 2 && close ? 'infieldIn'
      : s.outs < 2 && s.bases[0] ? 'doublePlay'
        : s.outs === 2 && this.currentBatter.power > 1.04 ? 'deep' : 'normal';
  }
  _syncFielderRoster() {
    const side = 1 - this.state.battingSide, lineup = getLineup(this.state, side);
    for (const fielder of this.state.fielders || []) {
      const person = fielder.id === 'P' ? getPitcher(this.state, side) : lineup.find(player => player.position === fielder.id);
      if (person) Object.assign(fielder, { playerId: person.id, name: person.name, number: person.number, throws: person.throws, delivery: person.delivery,
        speed: person.speed || fielder.speed, arm: person.arm ?? .60, accuracy: person.accuracy ?? .76, fielding: person.fielding ?? .78, appearance: person.appearance });
    }
  }
  _random() {
    let n = this.state.rng >>> 0;
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
    this.state.rng = n >>> 0;
    return this.state.rng / 4294967296;
  }
  _centered() { return this._random() + this._random() + this._random() - 1.5; }
  _event(type, data = {}) { this._events.push({ type, time: this.state.time, tick: this.state.tick, ...data }); }
  drainEvents() { const events = this._events; this._events = []; return events; }
  snapshot() { return clone({ version: 1, state: this.state, accumulator: this._accumulator }); }
  restore(snapshot) {
    if (snapshot?.version !== 1 || snapshot?.state?.version !== 1 || !snapshot.state.options || !Number.isFinite(snapshot.state.time)) throw new Error('Unsupported baseball snapshot');
    this.state = clone(snapshot.state);
    this.state.nextPitchId = finite(this.state.nextPitchId, finite(this.state.pitch?.id, 0) + 1);
    this.options = { humanSides: [0], localSide: 0, inputWindow: 0.1, scenario: null, ...this.state.options };
    this.options.team = resolveTeamId(this.options.team, 'harbor');
    this.options.opponentTeam = resolveTeamId(this.options.opponentTeam, 'foundry');
    this.options.park = resolveParkId(this.options.park);
    this.state.options = { ...this.options };
    this.state.errors = [0, 1].map(side => Math.max(0, Math.floor(finite(this.state.errors?.[side]))));
    this.state.hitterReads = [0, 1].map(side => Number.isFinite(this.state.hitterReads?.[side]) ? this.state.hitterReads[side] : null);
    this.state.defensiveAlignment = [0, 1].map(side => Object.hasOwn(DEFENSIVE_ALIGNMENTS, this.state.defensiveAlignment?.[side]) ? this.state.defensiveAlignment[side] : 'normal');
    const defaults = this._initialPitching();
    this.state.pitching = defaults.map((fallback, side) => {
      const previous = this.state.pitching?.[side], ids = new Set(getRoster(side, this.options).pitchers.map(p => p.id));
      return { activeId: ids.has(previous?.activeId) ? previous.activeId : fallback.activeId,
        usedIds: [...new Set((previous?.usedIds || []).filter(id => ids.has(id) && id !== previous?.activeId))],
        pitchCounts: Object.fromEntries(Object.entries(previous?.pitchCounts || {}).filter(([id]) => ids.has(id)).map(([id, n]) => [id, Math.max(0, Math.floor(finite(n)))])) };
    });
    this.state.lineupChanges = [0, 1].map(side => {
      const roster = getRoster(side, this.options), changes = this.state.lineupChanges?.[side] || {}, seen = new Set();
      return Object.fromEntries(roster.lineup.flatMap(player => {
        const id = changes[player.id];
        if (!roster.bench.some(p => p.id === id) || seen.has(id)) return [];
        seen.add(id); return [[player.id, id]];
      }));
    });
    this.state.ejections = [0, 1].map(side => {
      const roster = getRoster(side, this.options), ids = new Set([...roster.lineup, ...roster.bench, ...roster.pitchers].map(p => p.id));
      return [...new Set((this.state.ejections?.[side] || []).filter(id => ids.has(id)))];
    });
    this.state.temper = [0, 1].map(side => Math.max(0, Math.floor(finite(this.state.temper?.[side]))));
    this.state.confrontation ??= null; this.state.brawl ??= null; this.state.homeRun ??= null; this.state.closePlay ??= null;
    this.state.batterTimeUsed = this.state.batterTimeUsed === true;
    this.state.cadence = restorePitchCadence(this.state, this.currentBatter);
    if (this.state.fielders.some(f => !f.playerId)) this._syncFielderRoster();
    this._accumulator = clamp(finite(snapshot.accumulator), 0, STEP);
    this._events = [];
    this.lastRejection = null;
    if (this.state.phase === 'live') this._normaliseLive();
    return this;
  }
  _phase(phase) { this.state.phase = phase; this.state.phaseStartedAt = this.state.time; this.state.phaseTime = 0; if (phase !== 'ready') this.state.cadence = null; }
  _reject(reason) { this.lastRejection = reason; return false; }

  command(input = {}) {
    const s = this.state;
    this.lastRejection = null;
    if (input.side !== undefined && (input.side !== 0 && input.side !== 1 || !this.options.humanSides.includes(input.side))) return this._reject('That player does not control a side in this game.');
    const battingCommand = ['swing', 'run', 'lead', 'steal', 'callTime'].includes(input.type);
    const fieldingCommand = ['pitch', 'throw', 'pickoff', 'defense'].includes(input.type);
    if (battingCommand && !this._commandIsBatting(input) || fieldingCommand && this._commandIsBatting(input)) return this._reject('That action belongs to the other side.');
    // A transport can bind a command to the pitch the player actually saw.
    // Unscoped commands remain convenient for local play; IDs survive snapshots.
    if (input.pitchId !== undefined) {
      const expected = s.phase === 'ready' ? s.nextPitchId : s.pitch?.id ?? s.nextPitchId;
      if (!Number.isInteger(input.pitchId) || input.pitchId !== expected) return this._reject('This command belongs to a different pitch.');
    }
    if (input.type === 'chargeMound') return this._chargeMound(input);
    if (input.type === 'fight') return this._fightCommand(input);
    if (s.phase === 'brawl') return this._reject('Wait until the umpire separates the players.');
    if (input.type === 'defense') return this._defenseCommand(input);
    if (input.type === 'changePitcher') return this._changePitcher(input);
    if (input.type === 'challenge') return this._challengeCall(input);
    if (input.type === 'callTime') return this._callTime();
    if (input.type === 'next') {
      if (s.phase === 'result') {
        if (s.confrontation && !this.isHumanBatting) return this._reject('The hit batter is deciding whether to charge.');
        s.confrontation = null; s.homeRun = null;
        if (s.pending === 'half') { this._phase('half'); this._event('half', { inning: s.inning, half: s.half }); }
        else if (s.pending === 'final') this._final();
        else this._ready();
        return true;
      }
      if (s.phase === 'half') { this._nextHalf(); return true; }
      return this._reject('There is no completed play to advance.');
    }
    if (input.type === 'pitch') {
      if (s.phase !== 'ready' || this._commandIsBatting(input)) return this._reject('Wait until your pitcher is ready.');
      if (!this.canPitch) return this._reject(`${cadenceStatus(s).label}. Wait for the pitcher to come set.`);
      if (input.pitchType !== 'pitchout' && !Object.hasOwn(PITCHES, input.pitchType)) return this._reject('Unknown pitch.');
      if (input.pitchType !== 'pitchout' && !this.availablePitches.includes(input.pitchType)) return this._reject('That pitch is not in this pitcher’s repertoire.');
      this._startPitch(input.pitchType, pitchAimWorld(input.aim), clamp(finite(input.quality, 0.5), 0, 1));
      return true;
    }
    if (input.type === 'swing') {
      if (!this._commandIsBatting(input) || !['windup', 'pitch'].includes(s.phase) || s.swing) return this._reject('A swing is not available.');
      const time = finite(input.time, s.time);
      // The transport may provide a smaller measured budget; the engine enforces its configured hard limit.
      if (time < s.time - this.options.inputWindow - 0.000001 || time > s.time + 0.025 || time < s.pitch.releaseAt - (s.pitch.windupDuration || .65)) return this._reject('Swing timestamp is outside the local input window.');
      s.swing = { time, power: Boolean(input.power) && !input.bunt, ...(input.bunt ? { bunt: true } : {}), aim: { x: clamp(finite(input.aim?.x), -1, 1), y: clamp(finite(input.aim?.y), -1, 1) } };
      if (this.options.mode === 'practice') s.practice.swings++;
      this._event('swing', { power: s.swing.power, ...(s.swing.bunt ? { bunt: true } : {}) });
      if (s.time >= s.pitch.contactAt) this._evaluateSwing();
      return true;
    }
    if (input.type === 'throw') {
      if (this._commandIsBatting(input) || s.phase !== 'live' || !['flight', 'held', 'throw'].includes(s.play?.stage)) return this._reject('There is no live defensive play.');
      const base = input.base ?? 1;
      if (!Number.isInteger(base) || base < 1 || base > 4) return this._reject('Choose first, second, third or home.');
      if (s.play.stage === 'held' && s.play.transferUntil && s.play.throwBase === base) return true;
      s.play.queuedBase = base; s.play.lastActionAt = s.time;
      if (s.play.stage === 'held' && s.time >= s.play.throwReadyAt) this._prepareThrow(base);
      return true;
    }
    if (input.type === 'run') return this._runCommand(input);
    if (input.type === 'lead') return this._leadCommand(input);
    if (input.type === 'steal') return this._stealCommand(input);
    if (input.type === 'pickoff') return this._pickoffCommand(input);
    return this._reject('Unknown command.');
  }

  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // The caller can pause rather than simulating a background-tab backlog.
    this._accumulator += Math.min(dt, 0.25);
    while (this._accumulator + 1e-10 >= STEP) {
      this._accumulator = Math.max(0, this._accumulator - STEP);
      this._tick();
    }
  }

  _tick() {
    const s = this.state, b = s.ball;
    s.tick++; s.time = s.tick * STEP; s.phaseTime = s.time - s.phaseStartedAt;
    b.prevX = b.x; b.prevY = b.y; b.prevZ = b.z;
    for (const f of s.fielders) { f.prevX = f.x; f.prevZ = f.z; }
    if (['ready', 'windup', 'pitch'].includes(s.phase) && !(s.phase === 'ready' && s.cadence?.kind === 'timeout' && !this.canPitch)) this._updatePreRunners();
    if (s.phase === 'ready') {
      if (s.cadence && s.time + 1e-9 >= s.cadence.readyAt) s.cadence.ready = true;
      this._cpuBullpen();
      if (this.canPitch) this._cpuRunningDecisions();
      const pitchReady = s.cadence ? this.canPitch && s.time + 1e-9 >= s.cadence.cpuPitchAt : s.phaseTime >= (s.bases.some(Boolean) ? 4 : 1.6);
      if (s.phase === 'ready' && !this.isHumanFielding && pitchReady) this._cpuPitch();
    }
    else if (s.phase === 'windup') {
      if (s.time + 1e-9 >= s.pitch.releaseAt) {
        this._phase('pitch'); b.visible = true;
        this._event('pitch', { pitchId: s.pitch.id, pitchType: s.pitch.type, mph: s.pitch.mph });
      }
    } else if (s.phase === 'pitch') this._tickPitch();
    else if (s.phase === 'live') this._tickLive();
    else if (s.phase === 'brawl') this._tickBrawl();
    else if (s.phase === 'result') {
      if (s.homeRun?.active) {
        for (const impact of stepHomeRun(b, s.homeRun, this.options.park, STEP, s.time)) this._event('home-run-impact', impact);
        if (s.result) s.result.flightDistance = s.homeRun.distance;
        if (this.options.mode === 'practice') {
          const carry = s.homeRun.carryDistance === null ? s.homeRun.maxDistance : s.homeRun.carryDistance / 3.28084;
          s.practice.bestDistance = Math.max(s.practice.bestDistance, carry);
        }
      }
      if (s.confrontation && !this.isHumanBatting && s.phaseTime >= 1.0) this._chargeMound({ side: s.battingSide }, true);
      if (this.autoContinueAt !== null && s.time + 1e-9 >= this.autoContinueAt) this._ready();
    }
  }

  _callTime() {
    const s = this.state;
    if (!this.longCadence) return this._reject('Batter time is available in six- and nine-inning games.');
    if (s.phase !== 'ready') return this._reject('Call time before the pitcher begins the delivery.');
    if (s.batterTimeUsed) return this._reject('Your one time-out for this plate appearance has been used.');
    if (s.runners.some(r => r.stealing && !r.out && !r.scored)) return this._reject('A runner is already in motion. Finish the play.');
    s.batterTimeUsed = true;
    // A fresh ready-phase key invalidates a pitch meter released against the
    // old set. It does not consume a pitch or reset the count/RNG/runner plans.
    this._phase('ready');
    s.cadence = createPitchCadence(s, this.currentBatter, { timeout: true });
    for (const runner of s.runners) { runner.prevX = runner.x; runner.prevZ = runner.z; runner.prevPathPosition = runner.pathPosition; }
    this._event('batter-time', { battingSide: s.battingSide, batterId: this.currentBatter.id, readyAt: s.cadence.readyAt });
    return true;
  }

  _cpuPitch() {
    const s = this.state, practice = this.options.mode === 'practice';
    const choice = this._random(), pitcher = this.activePitcher;
    let type = pitcher.pitches[0];
    if (practice && pitcher.id === 'balanced') type = choice < 0.80 ? 'fastball' : 'changeup';
    else {
      let total = 0;
      for (const key of pitcher.pitches) { total += pitcher.weights[key]; if (choice <= total) { type = key; break; } }
    }
    const strike = practice || this._random() < (s.balls === 3 ? 0.85 : 0.68);
    const target = strike
      ? { x: this._centered() * (practice ? 0.11 : 0.18), y: 1.0 + this._centered() * (practice ? 0.16 : 0.32), z: 0 }
      : { x: (this._random() > 0.5 ? 1 : -1) * (0.31 + this._random() * 0.24), y: 0.65 + this._random() * 0.85, z: 0 };
    // The pitcher aims against the expected movement too. Execution and flutter
    // remain unknown until release, so this is not a guaranteed endpoint.
    const movement = pitcherMovement(PITCHES[type], pitcher);
    target.x -= movement.breakX * .92;
    target.y += movement.breakY * .92;
    this._startPitch(type, target, 0.82 + this._random() * 0.17, true);
  }

  _cpuBuntPlan() {
    const s = this.state, batter = this.currentBatter;
    if (this.options.mode === 'practice' || s.outs >= 2 || s.strikes >= 2 || s.bases[2]) return null;
    // Decide from the count, runners and hitter before observing the pitch.
    // Strong middle-of-the-order bats still swing away most of the time.
    const deficit = s.score[1 - s.battingSide] - s.score[s.battingSide];
    const sacrifice = !!(s.bases[0] || s.bases[1]) && deficit >= -1 && deficit <= 1 && batter.power < 1.12;
    const drag = !s.bases.some(Boolean) && batter.speed >= 7.5 && batter.power < 1.13;
    const chance = sacrifice ? (s.inning >= 2 ? .32 : .14) : drag ? .10 : 0;
    if (!chance || this._random() >= chance) return null;
    return { sacrifice, direction: (this._random() < .5 ? -1 : 1) * (sacrifice ? .72 : .92) };
  }

  _startPitch(type, intendedTarget, quality, cpu = false) {
    const s = this.state, pitchout = type === 'pitchout', profile = pitchout ? PITCHOUT : PITCHES[type], pitcher = this.activePitcher;
    const usage = s.pitching[1 - s.battingSide], count = usage.pitchCounts[pitcher.playerId] || 0;
    const fatigue = this.options.mode === 'practice' ? 0 : clamp((count / pitcher.stamina - .55) / .45, 0, 1);
    const delivery = DELIVERIES[pitcher.delivery] || DELIVERIES.classic, hand = pitcher.throws, handedness = hand === 'L' ? -1 : 1;
    const knuckle = type === 'knuckleball';
    const miss = .018 + (1 - quality) * (type === 'fastball' ? 0.51 : 0.65) / (pitcher.control * (1 - fatigue * .42)) + (knuckle ? 0.14 : 0) + fatigue * .15;
    if (pitchout) intendedTarget = { x: this.currentBatter.hand === 'L' ? -1.35 : 1.35, y: 1.35, z: 0 };
    const target = { ...intendedTarget };
    target.x += this._centered() * miss;
    target.y += this._centered() * miss;
    // A poorly released breaking pitch can hang; a bad fastball loses velocity.
    if (!cpu && type !== 'fastball' && !pitchout && quality < 0.45) target.y = lerp(target.y, 1.16, (0.45 - quality) * 1.5);
    // Even a poor pitchout stays on the empty-box side. Its cost is a ball,
    // not a chance to bean the hitter or aim a free extra fastball at the zone.
    if (pitchout) target.x = Math.sign(intendedTarget.x) * clamp(Math.abs(target.x), 1.18, 1.6);
    target.y = clamp(target.y, 0.15, 2.0);
    const baseMph = pitchout ? Math.min(PITCHOUT.mph, pitcher.velocity.fastball || PITCHES.fastball.mph) : (pitcher.velocity[type] || profile.mph);
    const mph = Math.min(pitcher.maxMph, Math.round(baseMph + this._centered() * (knuckle ? 3.5 : 2) - (type === 'fastball' ? (1 - quality) * 7 : (1 - quality) * 3) - fatigue * 7));
    let flutter = null, hanging = false;
    if (knuckle) {
      hanging = this._random() < 0.07 + Math.pow(1 - quality, 1.65) * 0.68;
      flutter = createKnuckleWake(() => this._random(), { quality, hanging, hand });
      if (hanging) { target.x = lerp(target.x, 0, 0.78); target.y = lerp(target.y, 1.17, 0.84); }
    }
    const duration = 0.86 * (94 / mph) * this.difficulty.pitchScale;
    const releaseAt = s.time + delivery.duration;
    const start = { ...delivery.start, x: delivery.start.x * handedness };
    const bendQuality = .55 + quality * .45;
    const aimTarget = { ...target, z: 0 };
    const individualMovement = pitcherMovement(profile, pitcher);
    const movement = { shape: profile.shape || 'standard', flutter,
      breakX: individualMovement.breakX * bendQuality,
      breakY: individualMovement.breakY * bendQuality,
      lobArc: individualMovement.lobArc };
    const finalBreak = pitchMovement(movement, 1);
    target.x = aimTarget.x + finalBreak.x; target.y = aimTarget.y + finalBreak.y;
    s.pitch = {
      id: s.nextPitchId++, type, mph, quality, target, aimTarget, intendedTarget: { ...intendedTarget }, start,
      pitcherId: pitcher.id, pitcherPlayerId: pitcher.playerId, pitcherName: pitcher.name, hand, delivery: delivery.id, windupDuration: delivery.duration,
      batter: this.currentBatter, ...movement, execution: { hanging, fatigue }, hitByPitch: null,
      duration, elapsed: 0, releaseAt, contactAt: releaseAt + duration, resolved: false, aiSwing: null, aiRead: null,
    };
    s.swing = null; s.result = null; s.pending = null; s.play = null;
    usage.pitchCounts[pitcher.playerId] = count + 1;
    Object.assign(s.ball, { ...start, prevX: start.x, prevY: start.y, prevZ: start.z, visible: false, bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null, vx: 0, vy: 0, vz: 0 });
    if (!this.isHumanBatting) s.pitch.aiRead = { samples: [], nextAt: releaseAt + .09, committed: false, buntPlan: this._cpuBuntPlan() };
    if (this.options.mode === 'practice') s.practice.pitches++;
    this._phase('windup');
    for (const runner of s.runners) if (runner.stealQueued) this._beginSteal(runner, s.time + 0.10);
    this._event('windup', { pitchId: s.pitch.id, pitchType: type, pitcherId: pitcher.playerId, hand, delivery: delivery.id });
  }

  _readCpuPitch() {
    const s = this.state, read = s.pitch?.aiRead;
    if (this.isHumanBatting || !read || read.committed || !s.ball.visible || s.time < read.nextAt) return;
    read.samples.push({ time: s.time, x: s.ball.x, y: s.ball.y, z: s.ball.z });
    if (read.samples.length > 3) read.samples.shift();
    read.nextAt = s.time + .055;
    const estimate = readVisiblePitch(read.samples);
    if (!estimate || estimate.remaining > .24) return;
    // Once committed, there is no last-frame correction to the hidden target,
    // pitch type, hanging flag, velocity, or exact plate-crossing time.
    read.committed = true;
    const perception = this.difficulty.aiAim * .48;
    const x = estimate.x + this._centered() * perception;
    const y = estimate.y + this._centered() * perception;
    const perceivedStrike = inStrikeZone({ x, y });
    const edgeDistance = Math.hypot(Math.max(0, Math.abs(x) - .235), Math.max(0, .50 - y, y - 1.45));
    const chase = clamp(.06 + (s.strikes === 2 ? .21 : .07) + .35 * Math.max(0, 1 - edgeDistance / .33), .05, .62);
    read.estimate = { x, y, arrival: estimate.arrival };
    const familiarSpeed = s.hitterReads[s.battingSide];
    const speedBias = familiarSpeed ? clamp((1 / familiarSpeed - 1 / estimate.speed) * 4.8, -.11, .11) : 0;
    s.hitterReads[s.battingSide] = familiarSpeed ? familiarSpeed * .35 + estimate.speed * .65 : estimate.speed;
    const bunt = !!read.buntPlan;
    if (this._random() >= (perceivedStrike ? .88 : bunt ? chase * .48 : chase)) return;
    s.pitch.aiSwing = {
      time: Math.max(s.time, estimate.arrival + speedBias + this._centered() * this.difficulty.aiTiming * 1.75),
      power: !bunt && this._random() < .18, ...(bunt ? { bunt: true } : {}),
      aim: { x: bunt ? read.buntPlan.direction : clamp(x / AIM_AREA.x, -1, 1), y: clamp((y - AIM_AREA.centerY) / AIM_AREA.y, -1, 1) },
    };
  }

  _tickPitch() {
    const s = this.state, p = s.pitch;
    p.elapsed = Math.max(0, s.time - p.releaseAt);
    // The catcher receives the rendered ball while the bounded input deadline
    // remains open; it must not fly through the camera during that grace period.
    const sampleAt = Math.min(s.time, p.contactAt + .10);
    if (!p.hitByPitch && !p.resolved) {
      const previousAt = Math.max(p.releaseAt, sampleAt - STEP), previous = pitchPosition(p, previousAt), current = pitchPosition(p, sampleAt);
      const hit = sweptBatterTime(previous, current, getBatterBody(s));
      if (hit !== null) {
        const batter = p.batter || this.currentBatter;
        p.hitByPitch = { at: lerp(previousAt, sampleAt, hit), point: { x: lerp(previous.x, current.x, hit), y: lerp(previous.y, current.y, hit), z: lerp(previous.z, current.z, hit) }, hand: batter.hand, playerId: batter.id };
      }
    }
    Object.assign(s.ball, p.hitByPitch?.point || pitchPosition(p, sampleAt));
    s.ball.visible = !p.hitByPitch && s.time <= p.contactAt + 0.12;
    this._readCpuPitch();
    if (p.aiSwing && !s.swing && s.time >= p.aiSwing.time) {
      s.swing = { ...p.aiSwing }; this._event('swing', { power: s.swing.power, ...(s.swing.bunt ? { bunt: true } : {}), cpu: true });
    }
    if (s.swing && !p.resolved && s.time + 1e-9 >= Math.max(p.contactAt, s.swing.time)) this._evaluateSwing();
    if (s.phase !== 'pitch') return;
    // Preserve the complete late timing window plus the local delivery budget.
    // Resolving sooner would silently make an advertised symmetric window early-biased.
    const deadline = this.isHumanBatting
      ? p.contactAt + this.difficulty.timing * BUNT_TIMING_SCALE * (p.batter?.contact || this.currentBatter.contact) + this.options.inputWindow + 0.001
      : Math.max(p.contactAt + .26, p.aiSwing?.time || 0);
    if (!p.resolved && s.time >= deadline) {
      p.resolved = true;
      if (p.hitByPitch) this._resolveBatterContact(false);
      else this._calledPitch(inStrikeZone(p.target), false);
    }
  }

  _evaluateSwing() {
    const s = this.state, p = s.pitch, swing = s.swing;
    if (!p || p.resolved || !swing || s.phase !== 'pitch') return;
    p.resolved = true;
    if (p.hitByPitch) { this._resolveBatterContact(true); return; }
    const aim = aimWorld(swing.aim), timing = swing.time - p.contactAt;
    const isHuman = this.isHumanBatting;
    const profile = this.difficulty;
    const batter = p.batter || this.currentBatter;
    const window = profile.timing * (swing.bunt ? BUNT_TIMING_SCALE : swing.power ? 0.76 : 1) * batter.contact;
    // A squared bat covers more of the plate. Horizontal bunt aim angles the
    // bat toward a baseline; it is not also a demand to swing at that location.
    const spatial = swing.bunt
      ? Math.hypot((p.target.x - aim.x * .3) / (profile.reachX * 1.35), (p.target.y - aim.y) / (profile.reachY * 1.08))
      : Math.hypot((p.target.x - aim.x) / profile.reachX, (p.target.y - aim.y) / profile.reachY);
    if (Math.abs(timing) > window || spatial > 1.16) {
      // The bat can miss at the plate before a glancing pitch reaches the body
      // just behind it. Keep the ball live only long enough to sample that
      // contact; do not start a catcher throw before a dead-ball ruling.
      if (s.time < p.contactAt + .10) {
        const body = getBatterBody(s);
        for (let from = s.time; from < p.contactAt + .10 - 1e-9; from += STEP) {
          const to = Math.min(from + STEP, p.contactAt + .10);
          if (sweptBatterTime(pitchPosition(p, from), pitchPosition(p, to), body) !== null) { p.resolved = false; return; }
        }
      }
      s.lastContact = { timing, timingLabel: Math.abs(timing) > window ? (timing < 0 ? 'Too early' : 'Too late') : 'Missed location', quality: 0, exitVelocity: 0, ...(swing.bunt ? { bunt: true } : {}) };
      this._calledPitch(true, true);
      return;
    }
    const timingQuality = Math.max(0, 1 - Math.abs(timing) / window);
    const quality = clamp(timingQuality * 0.66 + Math.max(0, 1 - spatial / 1.16) * 0.34, 0, 1);
    const angle = swing.bunt
      ? clamp(swing.aim.x * .78 + (timing / window) * 1.05 + this._centered() * .055, -1.45, 1.45)
      : clamp((timing / window) * 1.23 + this._centered() * 0.13 + (aim.x - p.target.x) * 0.28, -1.45, 1.45) * (batter.hand === 'L' ? -1 : 1);
    const verticalDifference = p.target.y - aim.y;
    const contact = swing.bunt ? null : battedBallContact({ quality, timingQuality, spatial, verticalDifference,
      power: swing.power, batterPower: batter.power, pitchMph: p.mph, launchNoise: this._centered(), speedNoise: this._centered() });
    const launchAngle = swing.bunt
      ? clamp(-.18 + verticalDifference * 1.75 + (1 - quality) * .46 + this._centered() * .08, -.5, 1.25)
      : contact.launchAngle;
    const speed = swing.bunt ? 8.5 + Math.abs(swing.aim.x) * 2.2 + (1 - quality) * 8 + this._centered() * .8 : contact.speed;
    const horizontal = speed * Math.cos(launchAngle);
    Object.assign(s.ball, {
      ...p.target, z: 0.18, prevX: p.target.x, prevY: p.target.y, prevZ: 0.18,
      vx: Math.sin(angle) * horizontal, vy: Math.sin(launchAngle) * speed, vz: Math.cos(angle) * horizontal,
      bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null, visible: true,
    });
    const label = Math.abs(timing) < 0.035 ? 'On time' : timing < 0 ? 'Early' : 'Late';
    s.lastContact = { timing, timingLabel: label, quality, exitVelocity: Math.round(speed * 2.236936), launchAngle: Math.round(launchAngle * 180 / Math.PI), distance: 0, foul: Math.abs(angle) > Math.PI / 4,
      ...(swing.bunt ? { bunt: true } : { squared: contact.squared, contactType: contact.contactType }) };
    const batterRunner = this._runner(), existingRunners = s.runners;
    s.play = {
      stage: 'flight', hitAt: s.time, contactAt: p.contactAt, age: 0, initialBases: clone(s.bases), batter: batterRunner,
      fair: Math.abs(angle) <= Math.PI / 4, maxDistance: 0, fielder: null, heldAt: null,
      throw: null, award: 1, landing: this._predictLanding(), firstArrival: s.time + runnerTravelTime({ ...batterRunner, pathPosition: 0, runVelocity: Math.min(2.4, runnerSprintSpeed(batterRunner)) }, 1, BASE_DISTANCE),
      initialOuts: s.outs, outs: [], runCrossings: [], ballKind: 'batted', queuedBase: null,
      throwBase: null, recommendedBase: 1, transferUntil: null, throwReadyAt: 0,
      decisionUntil: s.time + 4, lastActionAt: s.time, lastCall: null, coverBase: null, ...(swing.bunt ? { bunt: true } : {}),
    };
    s.runners = s.bases.flatMap((runner, i) => {
      if (!runner) return [];
      const running = existingRunners.find(r => r.id === runner.id);
      return [running ? { ...running, fromBase: i + 1, stealing: false, stealQueued: false } : this._liveRunner(runner, i + 1)];
    });
    s.runners.push(this._liveRunner(batterRunner, 0));
    for (const runner of s.runners) { runner.forcedBase = this._forceBase(runner) || null; runner.targetBase = Math.max(runner.manual ? runner.targetBase : runner.fromBase, runner.forcedBase || 0); }
    if (this.options.mode === 'practice') s.practice.contacts++;
    this._phase('live');
    this._event('contact', { ...s.lastContact });
  }

  _predictLanding() {
    const path = forecastBall(this.state.ball, (a, b) => this._wallContact(a, b));
    const point = path.find(p => p.y <= BALL_RADIUS + 1e-6) || path.at(-1);
    return { x: point.x, z: point.z, time: point.time };
  }

  _moveFielder(f, target, speed = f.speed) {
    if (f.action === 'bobble' && this.state.time < f.actionUntil) speed *= .25;
    const limitAt = point => isFair(point.x, point.z) ? fieldRadius(Math.atan2(point.x, point.z), this.options.park) - .55
      : Math.max(fieldRadius(-Math.PI / 4, this.options.park), fieldRadius(0, this.options.park), fieldRadius(Math.PI / 4, this.options.park)) + 17;
    const targetDistance = Math.hypot(target.x, target.z), radius = limitAt(target);
    if (targetDistance > radius) target = { x: target.x / targetDistance * radius, z: target.z / targetDistance * radius };
    f.target = { x: target.x, z: target.z };
    if (!(speed > 0)) return;
    // A coverage/relay handoff cannot grant a second movement step in one tick.
    if (f.moveTick !== this.state.tick) { f.moveTick = this.state.tick; f.movedDistance = 0; }
    const dx = target.x - f.x, dz = target.z - f.z, d = Math.hypot(dx, dz), amount = Math.min(d, Math.max(0, speed * STEP - f.movedDistance));
    if (d > 1e-6) { f.x += dx / d * amount; f.z += dz / d * amount; }
    f.movedDistance += amount;
    const playerDistance = Math.hypot(f.x, f.z), playerLimit = limitAt(f);
    if (playerDistance > playerLimit) { f.x *= playerLimit / playerDistance; f.z *= playerLimit / playerDistance; }
  }

  _positionFlightDefense() {
    const s = this.state, p = s.play, b = s.ball;
    if (!p.defense || s.time >= p.defense.nextAt) {
      const path = forecastBall(b, (a, next) => this._wallContact(a, next));
      const chosen = chooseInterceptor(s.fielders, path, { primary: p.defense?.primary, age: p.age,
        bunt: !!p.bunt, fair: p.fair, loose: p.ballKind === 'loose', time: s.time });
      if (!chosen) return;
      const primary = s.fielders.find(f => f.id === chosen.id);
      const backup = s.fielders.filter(f => f.id !== primary.id && (['LF', 'CF', 'RF'].includes(primary.id)
        ? ['LF', 'CF', 'RF'].includes(f.id) : ['P', 'C', '1B', '3B', 'SS', '2B'].includes(f.id)))
        .sort((a, c) => distance(a, chosen) / Math.max(.1, a.speed) - distance(c, chosen) / Math.max(.1, c.speed))[0];
      const finalBase = this._cutoffBase();
      const cutoff = ['LF', 'CF', 'RF'].includes(primary.id) && Math.hypot(chosen.x, chosen.z) > 48
        ? this._cutoffFor(finalBase, { ...primary, x: chosen.x, z: chosen.z }, [backup?.id]) : null;
      p.defense = { primary: primary.id, target: { x: chosen.x, z: chosen.z }, interceptAt: s.time + chosen.time,
        reachable: chosen.reachable, air: chosen.air, backup: backup?.id || null,
        backupTarget: backup ? backupPoint(chosen, b, backup) : null, cutoff,
        nextAt: s.time + .18 };
      p.landing = { x: chosen.x, z: chosen.z, time: chosen.time };
    }
    const plan = p.defense, assigned = [];
    for (const f of s.fielders) f.homePosition ??= { x: f.x, z: f.z };
    for (const [id, target, role] of [[plan.primary, plan.target, 'pursuit'], [plan.backup, plan.backupTarget, 'backup'],
      [plan.cutoff?.fielder, plan.cutoff, 'cutoff']]) {
      const f = s.fielders.find(player => player.id === id);
      if (!f || !target) continue;
      f.assignment = role; assigned.push(f.id);
      if (p.age >= fieldingReaction(f, !!p.bunt)) this._moveFielder(f, target);
    }
    this._coverBases(assigned);
  }

  _tickLive() {
    const s = this.state, b = s.ball, play = s.play;
    play.age = s.time - play.hitAt;
    this._updateRunners();
    if (play.stage === 'held') { this._tickHeld(); return; }
    if (play.stage === 'throw') { this._tickThrow(); return; }
    if (play.stage !== 'flight') return;
    const old = { x: b.x, y: b.y, z: b.z };
    const grounded = b.bounced && b.y <= BALL_RADIUS + 1e-6 && Math.abs(b.vy) < 0.05;
    const speed = Math.hypot(b.vx, b.vy, b.vz), drag = grounded ? 0.72 : 0.0038 * speed;
    b.vx -= b.vx * drag * STEP; b.vz -= b.vz * drag * STEP;
    if (grounded) b.vy = 0; else b.vy -= (9.81 + b.vy * drag) * STEP;
    const next = { x: b.x + b.vx * STEP, y: b.y + b.vy * STEP, z: b.z + b.vz * STEP };
    play.maxDistance = Math.max(play.maxDistance, Math.hypot(next.x, next.z));
    if (s.lastContact && play.ballKind === 'batted') s.lastContact.distance = play.maxDistance;
    if (this.options.mode === 'practice') s.practice.bestDistance = Math.max(s.practice.bestDistance, play.maxDistance);
    this._positionFlightDefense();
    const groundT = next.y < BALL_RADIUS && old.y > BALL_RADIUS ? (old.y - BALL_RADIUS) / (old.y - next.y) : 1;
    const wall = this._wallContact(old, next), wallT = wall?.t ?? null;
    const limitT = Math.min(groundT, wallT ?? 1);
    let catchResult = null;
    if (play.ballKind === 'batted' && !b.bounced && play.age > 0.16) {
      for (const f of s.fielders) {
        const t = sweptSphereTime(old, next, { x: f.prevX, y: 1.35, z: f.prevZ }, { x: f.x, y: 1.35, z: f.z }, 1.26);
        if (t !== null && t <= limitT && s.time >= (f.retryFieldAt || 0) && (!catchResult || t < catchResult.t)) catchResult = { f, t };
      }
    }
    if (catchResult) {
      if (this._cleanFielding(catchResult.f, 'catch', speed)) {
        this._catchFly(catchResult.f, s.time - STEP + catchResult.t * STEP); return;
      }
      // A muffed fly is live. Do not teleport the ball into a glove or count an out.
      b.vx *= .68; b.vz *= .68; b.vy = -Math.abs(b.vy) * .35;
      b.bounced = true; play.droppedFly = true;
      if (play.defense) play.defense.nextAt = 0;
    }
    Object.assign(b, next);
    if (play.ballKind === 'loose' && play.throw && this._throwOutOfPlay(b)) { this._awardOverthrow(play.throw); return; }
    if (!play.fair) {
      if (next.y <= BALL_RADIUS || play.age > 12 || Math.hypot(next.x, next.z) > fieldRadius(Math.atan2(next.x, next.z), this.options.park)) this._foul();
      return;
    }
    if (wallT !== null) {
      const hit = { x: lerp(old.x, next.x, wallT), y: lerp(old.y, next.y, wallT), z: lerp(old.z, next.z, wallT) };
      const clearsWall = wallT <= groundT && hit.y - BALL_RADIUS > wall.height;
      const touchedGround = b.groundBounced || (b.bounced && !b.wallBounced);
      // An airborne carom from ABOVE a lower wall may clear it for a home
      // run. A low-wall strike followed by escape over a higher wall is a
      // two-base ground-rule award, even without a ground bounce.
      const airborneCaromHomeRun = !touchedGround && b.wallBounced && b.wallImpactY > wall.height;
      if (play.ballKind === 'batted' && clearsWall && (!b.bounced || airborneCaromHomeRun)) {
        Object.assign(b, hit); this._hit(4, true); return;
      }
      if (clearsWall && b.bounced && play.ballKind === 'batted') {
        // Dead-ball award from the bases occupied at the pitch, not from a
        // runner's speculative destination while the ball was rolling.
        Object.assign(b, hit); this._hit(2, false, touchedGround ? 'bounce' : 'carom'); return;
      }
      const { x: nx, z: nz } = wall.normal;
      const outward = b.vx * nx + b.vz * nz;
      b.vx -= outward * nx * 1.38; b.vz -= outward * nz * 1.38;
      b.x = hit.x - nx * 0.15; b.z = hit.z - nz * 0.15;
      b.bounced = true; b.wallBounced = true; b.wallImpactY = hit.y - BALL_RADIUS;
      if (play.defense) play.defense.nextAt = 0;
      this._event('wall', { x: b.x, y: b.y, z: b.z, zone: wall.zone, speed: outward });
    }
    if (b.y < BALL_RADIUS) {
      b.y = BALL_RADIUS;
      b.vy = Math.abs(b.vy) > 1.4 ? Math.abs(b.vy) * 0.33 : 0;
      b.vx *= 0.83; b.vz *= 0.83; b.bounced = true; b.groundBounced = true;
      if (play.defense) play.defense.nextAt = 0;
      this._event('bounce');
    }
    if (b.bounced && b.y < 1.0) {
      for (const f of s.fielders) {
        const t = sweptSphereTime({ x: old.x, y: 0, z: old.z }, { x: b.x, y: 0, z: b.z }, { x: f.prevX, y: 0, z: f.prevZ }, { x: f.x, y: 0, z: f.z }, 1.15);
        if (t !== null && s.time >= (f.retryFieldAt || 0)) {
          if (this._cleanFielding(f, 'pickup', Math.hypot(b.vx, b.vz))) {
            this._fieldBall(f, 'pickup', {
              at: s.time - STEP + t * STEP, y: lerp(old.y, b.y, t),
              dx: lerp(old.x - f.prevX, b.x - f.x, t), dz: lerp(old.z - f.prevZ, b.z - f.z, t),
            });
            this._resolvePossession(f, s.time);
            return;
          }
          b.vx *= .45; b.vz *= .45; b.vy = 1.3;
          break;
        }
      }
    }
  }

  _wallContact(a, b) {
    if (this.options.park !== 'harbor') return sweptParkWall(a, b, this.options.park);
    const signed = p => Math.hypot(p.x, p.z) - fieldRadius(Math.atan2(p.x, p.z));
    if (signed(a) > 0 || signed(b) <= 0) return null;
    let lo = 0, hi = 1;
    for (let i = 0; i < 12; i++) {
      const t = (lo + hi) / 2, point = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
      if (signed(point) > 0) hi = t; else lo = t;
    }
    const hit = { x: lerp(a.x, b.x, hi), z: lerp(a.z, b.z, hi) }, length = Math.hypot(hit.x, hit.z);
    return { t: hi, height: fenceHeight(Math.atan2(hit.x, hit.z), this.options.park), normal: { x: hit.x / length, z: hit.z / length }, zone: 'harbor' };
  }
  _wallCrossing(a, b) { return this._wallContact(a, b)?.t ?? null; }

  _liveRunner(runner, base) {
    return { ...runner, fromBase: base, base, highestBase: base, targetBase: Math.max(1, base),
      pathPosition: base, prevPathPosition: base, progress: 0, x: BASES[base].x, y: 0, z: BASES[base].z,
      prevX: BASES[base].x, prevZ: BASES[base].z, safe: base > 0, out: false, scored: false,
      manual: false, sliding: false, forcedBase: null, touchedAt: base ? { [base]: this.state.time } : {}, outAt: null,
      slideBase: null, slideUsed: false, slideStartedAt: null, slideUntil: null, slideTouchAt: null,
      runVelocity: base ? 0 : Math.min(2.4, runnerSprintSpeed(runner)),
      leadLevel: 0, leadDistance: 0, stealQueued: false, stealing: false,
      tagRequired: false, tagReady: false, tagQueued: false };
  }

  _normaliseLive() {
    const s = this.state, p = s.play;
    if (!p) return;
    Object.assign(p, { initialOuts: p.initialOuts ?? s.outs, outs: p.outs || [], runCrossings: p.runCrossings || [],
      ballKind: p.ballKind || 'batted', queuedBase: p.queuedBase ?? null, throwBase: p.throwBase ?? null,
      recommendedBase: p.recommendedBase ?? 1, transferUntil: p.transferUntil ?? null,
      throwReadyAt: p.throwReadyAt ?? (p.heldAt || 0) + 0.18, decisionUntil: p.decisionUntil ?? s.time + 1.5,
      lastActionAt: p.lastActionAt ?? s.time, coverBase: p.coverBase ?? null });
    s.runners = s.runners.map(r => {
      if (Number.isFinite(r.pathPosition)) return r;
      const position = r.fromBase + (r.progress || 0), base = Math.floor(position + 1e-8);
      return { ...this._liveRunner(r, r.fromBase), ...r, pathPosition: position, prevPathPosition: position,
        base, highestBase: base, targetBase: Math.max(1, Math.ceil(position)), touchedAt: base ? { [base]: s.time } : {} };
    });
  }

  _pathAt(runner, time = this.state.time) {
    const portion = clamp((time - (this.state.time - STEP)) / STEP, 0, 1);
    return lerp(runner.prevPathPosition ?? runner.pathPosition, runner.pathPosition, stepProgress(runner, portion));
  }

  _forceBase(runner, time = this.state.time) {
    if (this.state.play?.kind === 'steal' || this.state.play?.kind === 'pickoff' || this.state.play?.caught) return 0;
    if (runner.out && (runner.outAt ?? -Infinity) <= time || runner.scored && runner.scoredAt <= time) return 0;
    const destination = runner.fromBase + 1;
    if (destination > 4) return 0;
    for (let base = 0; base < runner.fromBase; base++) {
      const trailing = this.state.runners.find(r => r.fromBase === base);
      if (!trailing || trailing.out && (trailing.outAt ?? -Infinity) <= time) return 0;
    }
    const touched = runner.touchedAt?.[destination];
    const reach = runner.slideBase === destination && runner.slideTouchAt <= time && Number.isFinite(runner.slideTouchAt) ? (runner.slideReach || 0) / BASE_DISTANCE : 0;
    if (touched !== undefined && touched <= time + 1e-9 && this._pathAt(runner, time) >= destination - reach - 1e-8) return 0;
    return destination;
  }

  _baseBlocked(runner, base) {
    if (base <= runner.pathPosition) return false;
    // A destination beyond a holding lead runner is also blocked: choosing home
    // never gives permission to run through somebody standing on second.
    return this.state.runners.some(other => other.id !== runner.id && !other.out && !other.scored &&
      other.fromBase > runner.fromBase && other.targetBase < 4 && other.targetBase <= base &&
      other.pathPosition <= base + 1e-8 && other.targetBase >= Math.floor(runner.pathPosition + 1e-8));
  }

  _runCommand(input) {
    const s = this.state, p = s.play;
    if (!this._commandIsBatting(input) || s.phase !== 'live' || !p?.fair) return this._reject('There is no live runner to direct.');
    const runner = s.runners.find(r => r.id === input.runnerId);
    if (!runner || runner.out || runner.scored) return this._reject('Choose an active runner.');
    if (input.action === 'slide') {
      const status = runnerSlideStatus(runner);
      if (!status.enabled) return this._reject(status.detail);
      if (!beginRunnerSlide(runner, s.time)) return this._reject('A slide is not available on this approach.');
      this._event('slide', { runnerId: runner.id, base: runner.slideBase, quality: runner.slideQuality, automatic: false });
      return true;
    }
    if (runner.reviewStop) return this._reject('Let the close play finish, then replay or challenge the call.');
    let target = input.base;
    if (runner.tagRequired) {
      if (input.action === 'advance' || Number.isInteger(target) && target > runner.fromBase) {
        const destination = clamp(target || runner.fromBase + 1, runner.fromBase + 1, 4);
        if (this._baseBlocked(runner, destination)) return this._reject(`${this._baseName(destination)} is occupied. Advance the lead runner first.`);
        runner.tagQueued = true; runner.tagDestination = destination;
      } else { runner.tagQueued = false; runner.tagDestination = null; }
      runner.targetBase = runner.fromBase; runner.manual = true; p.lastActionAt = s.time; p.decisionUntil = Math.max(p.decisionUntil, s.time + 1.5);
      this._event('runner-command', { runnerId: runner.id, base: runner.fromBase, tagQueued: runner.tagQueued });
      return true;
    }
    if (input.action === 'advance') target = Math.min(4, Math.max(runner.targetBase + 1, Math.floor(runner.pathPosition) + 1));
    if (input.action === 'hold') target = runner.targetBase < runner.pathPosition
      ? Math.floor(runner.pathPosition + 1e-8) : Math.ceil(runner.pathPosition - 1e-8);
    if (input.action === 'retreat') target = Math.max(1, runner.base);
    if (input.action === 'hold') target = Math.max(1, target);
    if (!Number.isInteger(target) || target < 1 || target > 4) return this._reject('Choose a base from first through home.');
    target = Math.max(runner.fromBase || 1, target);
    const forced = this._forceBase(runner);
    if (forced && target < forced) {
      if (input.action === 'hold') target = forced;
      else return this._reject(`This runner is forced to ${this._baseName(forced)}.`);
    }
    if (this._baseBlocked(runner, target)) return this._reject(`${this._baseName(target)} is occupied. Advance the lead runner first.`);
    if (target !== runner.targetBase && runner.sliding) {
      runner.sliding = false; runner.slideUntil = s.time + .18;
      runner.runVelocity *= .65;
    }
    if (target !== runner.slideBase) runner.slideUsed = false;
    runner.targetBase = target; runner.manual = true; runner.retreatUntil = 0;
    if (p.kind === 'pickoff' || p.kind === 'steal') runner.reactionAt = Math.min(runner.reactionAt || s.time, s.time);
    runner.safe = Math.abs(runner.pathPosition - target) < 1e-8 && !forced;
    p.lastActionAt = s.time; p.decisionUntil = Math.max(p.decisionUntil, s.time + 1.25);
    this._event('runner-command', { runnerId: runner.id, base: target });
    return true;
  }

  _baseName(base) { return ['home', 'first', 'second', 'third', 'home'][base] || 'base'; }

  _airborneRunLimit(runner) {
    const s = this.state, p = s.play;
    if (!runner.fromBase || s.ball.bounced || p.stage !== 'flight' || p.ballKind !== 'batted' || p.caught || p.initialOuts === 2) return 4;
    const lowBunt = p.bunt && s.ball.y < 1.3 && s.ball.vy <= 0;
    if (lowBunt) return p.age >= .10 ? 4 : runner.pathPosition;
    const plan = p.defense;
    // The first read is conservative. Once the visible flight is descending
    // beyond any reachable catch, runners may break before the actual bounce.
    if (p.age >= .28 && plan && !plan.air && s.ball.vy < 0 && s.ball.y < 8) return 4;
    if (runner.manual) return runner.fromBase + .18;
    // Keep an established lead while reading the ball, then return in time to
    // tag when a defender is settling underneath a catchable fly.
    const existingLead = Math.min(.14, (runner.leadDistance || 0) / BASE_DISTANCE);
    const returnTime = runnerTravelTime(runner, runner.fromBase, BASE_DISTANCE);
    if (plan?.air && plan.interceptAt - s.time < returnTime + .35) return runner.fromBase;
    return runner.fromBase + existingLead;
  }

  _autoRun(runner) {
    const s = this.state, p = s.play;
    if (runner.sliding || runner.reviewStop) return;
    if (runner.manual && this.isHumanBatting || p.kind || p.caught || runner.tagRequired) return;
    if ((runner.runningDecisionAt || 0) > s.time || (runner.retreatUntil || 0) > s.time) return;
    const lowBunt = p.bunt && s.ball.y < 1.3 && s.ball.vy <= 0;
    runner.runningDecisionAt = s.time + (lowBunt && p.age < .10 ? Math.max(STEP, .10 - p.age) : .18);
    if (p.initialOuts === 2 && p.ballKind === 'batted' && p.stage === 'flight' && runner.fromBase > 0) {
      runner.targetBase = Math.max(runner.targetBase, Math.min(4, runner.fromBase + 1));
    }
    if (this._airborneRunLimit(runner) < 4) {
      return;
    }
    const blocker = s.runners.filter(other => other.id !== runner.id && !other.out && !other.scored && other.fromBase > runner.fromBase &&
      other.targetBase < 4 && other.targetBase <= runner.targetBase && other.targetBase >= runner.fromBase + 1)
      .sort((a, b) => a.targetBase - b.targetBase)[0];
    if (blocker && !this._forceBase(runner)) {
      // The lead runner may change their mind after this runner committed.
      // Yield to their bag instead of waiting permanently a stride behind it.
      runner.targetBase = Math.max(runner.fromBase || 1, Math.min(Math.floor(runner.pathPosition + 1e-8), blocker.targetBase - 1));
      return;
    }
    if (p.bunt) {
      if (p.initialOuts < 2 && runner.fromBase > 0 && runner.fromBase < 3 && !this._baseBlocked(runner, runner.fromBase + 1)) runner.targetBase = Math.max(runner.targetBase, runner.fromBase + 1);
      return;
    }
    const lastBag = Math.floor(runner.pathPosition + 1e-8), fraction = runner.pathPosition - lastBag;
    if (lastBag >= 1 && fraction > .02 && fraction < .42 && runner.targetBase > runner.pathPosition && !this._forceBase(runner) && (p.stage === 'held' || p.stage === 'throw')) {
      const backTime = runnerTravelTime(runner, lastBag, BASE_DISTANCE), forwardTime = runnerTravelTime(runner, lastBag + 1, BASE_DISTANCE);
      if (this._defensiveArrival(lastBag + 1) + .25 < forwardTime && this._defensiveArrival(lastBag) > backTime + .25) {
        runner.targetBase = lastBag; runner.retreatUntil = s.time + .55; return;
      }
    }
    const next = Math.min(4, Math.max(runner.targetBase + 1, Math.floor(runner.pathPosition + 1e-8) + 1));
    if (next <= runner.pathPosition || this._baseBlocked(runner, next)) return;
    const runTime = runnerTravelTime(runner, next, BASE_DISTANCE) + .08;
    const defenseTime = this._defensiveArrival(next);
    // Human assistance takes only clear extra bases; manual HOLD/RETURN always
    // takes precedence. The CPU uses the same visible ball/defender information.
    const pace = clamp((runner.speed - 5.5) / 2.8, 0, 1);
    const primary = p.defense && s.fielders.find(f => f.id === p.defense.primary);
    const gapRead = p.stage === 'flight' && s.ball.bounced && primary && distance(s.ball, primary) > 9;
    const margin = this.isHumanBatting ? .64 - pace * .18 - (gapRead && next === 2 ? .12 : 0)
      : next === 4 && p.initialOuts === 2 ? .18 : .40 - pace * .12;
    if (defenseTime > runTime + margin) runner.targetBase = next;
  }

  _updateRunners() {
    const s = this.state, p = s.play;
    const ordered = [...s.runners].sort((a, b) => b.pathPosition - a.pathPosition || b.fromBase - a.fromBase);
    for (const runner of ordered) {
      runner.prevX = runner.x; runner.prevZ = runner.z; runner.prevPathPosition = runner.pathPosition;
      if (runner.out || runner.scored) continue;
      const force = this._forceBase(runner);
      if (force) runner.targetBase = Math.max(runner.targetBase, force);
      this._autoRun(runner);
      let destination = runner.targetBase;
      // Read airborne contact; a caught ball still requires a physical retouch.
      const airborneLimit = this._airborneRunLimit(runner);
      destination = airborneLimit < 4 && !runner.manual && runner.targetBase === runner.fromBase
        ? Math.min(runner.pathPosition, airborneLimit) : Math.min(destination, airborneLimit);
      if (p.bunt && p.stage === 'flight' && !s.ball.bounced && s.ball.y < 1.3 && s.ball.vy <= 0 && p.age < .10) destination = runner.pathPosition;
      if (runner.tagRequired) destination = runner.fromBase;
      if (runner.reactionAt > s.time) destination = runner.pathPosition;
      const direction = Math.sign(destination - runner.pathPosition);
      if (runner.sliding && (runner.slideBase !== destination || runner.slideDirection !== direction && direction)) {
        runner.sliding = false; runner.slideUntil = s.time + .18; runner.slideUsed = false;
      }
      if (!runner.sliding && runner.slideBase !== destination) runner.slideUsed = false;
      const remaining = Math.abs(destination - runner.pathPosition) * BASE_DISTANCE;
      if (!runner.sliding && !runner.tagRequired && destination === runner.targetBase && direction &&
          remaining <= 2.35 && remaining >= .75 && direction * (runner.runVelocity || 0) >= 4.2 && (p.stage === 'throw' || p.stage === 'held')) {
        if (beginRunnerSlide(runner, s.time, true)) this._event('slide', { runnerId: runner.id, base: runner.slideBase, quality: runner.slideQuality, automatic: true });
      }
      let next = runner.sliding && runner.slideBase === destination
        ? advanceSlidingRunner(runner, destination, STEP, BASE_DISTANCE)
        : advanceRunner(runner, destination, STEP, BASE_DISTANCE);
      // Runners cannot pass the lead runner or occupy the same bag.
      if (direction > 0) {
        const lead = ordered.filter(other => other.id !== runner.id && !other.out && !other.scored && other.fromBase > runner.fromBase && other.pathPosition >= runner.pathPosition - 1e-8)
          .sort((a, b) => a.pathPosition - b.pathPosition)[0];
        if (lead) next = Math.min(next, Math.max(runner.pathPosition, lead.pathPosition - 0.045));
      } else if (direction < 0) {
        const trailing = ordered.filter(other => other.id !== runner.id && !other.out && !other.scored && other.fromBase < runner.fromBase && other.pathPosition <= runner.pathPosition + 1e-8)
          .sort((a, b) => b.pathPosition - a.pathPosition)[0];
        if (trailing) next = Math.max(next, Math.min(runner.pathPosition, trailing.pathPosition + .045));
      }
      const old = runner.pathPosition;
      if (Math.abs(next - old) < 1e-12 && direction && runner.runVelocity * direction > 0) runner.runVelocity = 0;
      if (next !== destination) runner.stepFraction = 1;
      runner.pathPosition = clamp(next, Math.max(0, runner.fromBase), 4);
      const arriveAt = s.time - STEP + STEP * runner.stepFraction;
      this._recordDeparture(runner);
      // Record the leading foot meeting the bag independently of the body's
      // remaining slide. Both the tag resolver and replay use this timestamp.
      if (runner.sliding && !Number.isFinite(runner.slideTouchAt)) {
        const reach0 = runner.slideReach * clamp((s.time - STEP - runner.slideStartedAt) / .13, 0, 1);
        const reach1 = runner.slideReach * clamp((arriveAt - runner.slideStartedAt) / .13, 0, 1);
        const gap0 = Math.abs(destination - old) * BASE_DISTANCE - reach0;
        const gap1 = Math.abs(destination - runner.pathPosition) * BASE_DISTANCE - reach1;
        if (gap1 <= 1e-9) {
          const t = clamp(gap0 / Math.max(1e-9, gap0 - gap1), 0, 1);
          runner.slideTouchAt = s.time - STEP + t * STEP * runner.stepFraction;
          this._touchRunnerBase(runner, destination, runner.slideTouchAt);
        }
      }
      if (direction > 0) {
        for (let base = Math.floor(old + 1e-8) + 1; base <= Math.floor(runner.pathPosition + 1e-8); base++) {
          const time = s.time - STEP + STEP * runner.stepFraction * (base - old) / Math.max(1e-12, runner.pathPosition - old);
          if (!(runner.sliding && runner.slideBase === base && Number.isFinite(runner.slideTouchAt))) this._touchRunnerBase(runner, base, time);
        }
      } else if (direction < 0 && Math.abs(runner.pathPosition - Math.round(runner.pathPosition)) < 1e-8) {
        runner.base = Math.round(runner.pathPosition);
        if (!(runner.sliding && runner.slideBase === runner.base && Number.isFinite(runner.slideTouchAt))) this._touchRunnerBase(runner, runner.base, arriveAt);
      }
      if (runner.tagRequired && Math.abs(runner.pathPosition - runner.fromBase) < 1e-8) {
        runner.tagRequired = false; runner.tagReady = true; runner.taggedAt ??= s.time;
        if (runner.sliding) runner.reactionAt = s.time + .35;
        if (runner.tagQueued) { runner.targetBase = runner.tagDestination || Math.min(4, runner.fromBase + 1); runner.tagQueued = false; }
        this._event('tag-ready', { runnerId: runner.id, base: runner.fromBase });
      }
      const index = Math.min(3, Math.floor(runner.pathPosition)), fraction = runner.pathPosition - index;
      const a = BASES[index], b = BASES[index + 1];
      runner.x = lerp(a.x, b.x, fraction); runner.z = lerp(a.z, b.z, fraction); runner.y = 0;
      runner.progress = runner.pathPosition - runner.fromBase;
      runner.safe = !runner.out && (runner.scored || this._runnerSafeAt(runner, s.time));
      runner.forcedBase = this._forceBase(runner) || null;
      if (runner.sliding && (runner.scored || Math.abs(destination - runner.pathPosition) < 1e-8)) {
        runner.sliding = false; runner.slideUntil = s.time + .50;
      }
    }
    p.recommendedBase = this._recommendBase();
  }

  _touchRunnerBase(runner, base, time) {
    const s = this.state, p = s.play;
    // Touching a forced destination ends that force. A late throw at first
    // is a race to the bag, not a swipe against a runner who was already safe.
    if (this._forceBase(runner, time) === base) runner.forceTouchAt = time;
    if (runner.tagRequired && runner.fromBase === base) runner.taggedAt = time;
    runner.base = base; runner.highestBase = Math.max(runner.highestBase, base); runner.touchedAt[base] = time;
    if (base === 1 && runner.fromBase === 0) runner.firstBaseAt ??= time;
    if (base === 4) {
      if (!runner.scored) {
        runner.scored = true; runner.safe = true; runner.scoredAt = time;
        p.runCrossings.push({ runnerId: runner.id, time });
        this._event('runner-home', { runnerId: runner.id, base, at: time });
      }
    } else {
      this._event('safe', { runnerId: runner.id, base, at: time });
      if (this.isHumanBatting) p.decisionUntil = Math.max(p.decisionUntil, s.time + 1.15);
    }
    if (s.closePlay?.type === 'tag' && s.closePlay.runnerId === runner.id && s.closePlay.base === base && s.closePlay.call === 'safe' && !s.closePlay.reviewed) {
      s.closePlay.touchAt = time; s.closePlay.touchRecorded = true;
      const exact = reviewTagEvidence(s.closePlay);
      s.closePlay.margin = exact.margin; s.closePlay.correctCall = exact.call;
    }
  }

  _receiverForBase(base, sourceId = null, excluded = []) {
    const p = this.state.play;
    const firstCharging = p?.bunt && (p.defense?.primary === '1B' || sourceId === '1B');
    const choices = { 1: firstCharging ? ['2B', 'P'] : ['1B', '2B', 'P'], 2: ['2B', 'SS'], 3: ['3B', 'SS'], 4: ['C', 'P'] }[base];
    const source = this.state.fielders.find(f => f.id === sourceId);
    let candidates = this.state.fielders.filter(f => choices.includes(f.id) && !excluded.includes(f.id));
    if (firstCharging && candidates.some(f => f.id === '2B')) candidates = candidates.filter(f => f.id === '2B');
    if (!candidates.length) candidates = this.state.fielders.filter(f => !['LF', 'CF', 'RF'].includes(f.id) && !excluded.includes(f.id));
    if (!candidates.length) candidates = this.state.fielders.filter(f => !excluded.includes(f.id));
    return candidates.map(f => ({ f,
      score: distance(f, BASES[base]) / Math.max(0.1, f.speed) + (f.id === sourceId ? 0 : (source ? distance(source, BASES[base]) / armVelocity(source.arm) : 0)) * 0.2,
    })).sort((a, b) => a.score - b.score || a.f.id.localeCompare(b.f.id))[0]?.f;
  }

  _cutoffFor(base, source, excluded = []) {
    const bag = BASES[base], range = distance(source, bag);
    if (range < 28) return null;
    const receiver = this._receiverForBase(base, source.id, [...excluded, source.id]);
    // Leave a real receiver at the final bag. The other middle infielder goes
    // into the throwing lane; the pitcher is the emergency relay option.
    const candidates = this.state.fielders.filter(f => ['SS', '2B', 'P'].includes(f.id) &&
      f.id !== source.id && f.id !== receiver?.id && !excluded.includes(f.id));
    if (!candidates.length) return null;
    const direct = planThrow({ ...source, y: 1.45 }, { ...bag, y: 1.25 }, { arm: source.arm });
    const firstLeg = clamp(direct.carry * .86, range * .36, range * .65), fraction = (range - firstLeg) / range;
    const target = { x: bag.x + (source.x - bag.x) * fraction, z: bag.z + (source.z - bag.z) * fraction };
    const side = source.x < 0 ? 'SS' : '2B';
    candidates.sort((a, b) => distance(a, target) / Math.max(.1, a.speed) + (a.id === side ? 0 : a.id === 'P' ? .8 : .12)
      - distance(b, target) / Math.max(.1, b.speed) - (b.id === side ? 0 : b.id === 'P' ? .8 : .12));
    return { ...target, base, fielder: candidates[0].id };
  }

  _cutoffBase() {
    const s = this.state, p = s.play;
    if (p?.queuedBase || p?.throwBase) return p.queuedBase || p.throwBase;
    // An outfielder's relay prepares for the runner ahead, not an implausible
    // deep-outfield force at first merely because the batter just left home.
    if (s.runners.some(r => !r.out && !r.scored && r.fromBase >= 2)) return 4;
    if (s.runners.some(r => !r.out && !r.scored && r.fromBase === 1 && r.targetBase >= 3)) return 3;
    return Math.max(2, p?.recommendedBase || 2);
  }

  _relayFor(base, source) {
    if (!['LF', 'CF', 'RF'].includes(source.id)) return null;
    const range = distance(source, BASES[base]);
    const direct = planThrow({ ...source, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: source.arm });
    if (range < 55 || direct.carry >= range * .92) return null;
    const relay = this._cutoffFor(base, source);
    if (!relay) return null;
    const cutman = this.state.fielders.find(f => f.id === relay.fielder);
    const toRelay = throwTravelTime({ ...source, y: 1.45 }, { ...relay, y: 1.25 }, { arm: source.arm });
    const setup = distance(cutman, relay) / Math.max(.1, cutman.speed);
    const viaRelay = Math.max(toRelay, setup) + .24 + throwTravelTime({ ...relay, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: cutman.arm });
    const directTime = throwTravelTime({ ...source, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: source.arm });
    // Long, weak-arm throws still need a relay. At marginal ranges, use one
    // only when the ready cutman actually beats the direct hopping throw.
    return direct.carry < range * .70 || viaRelay + .08 < directTime ? relay : null;
  }

  _coverBases(excluded = []) {
    const s = this.state, assigned = new Set(excluded), p = s.play;
    const holder = p?.stage === 'held' && s.fielders.find(f => f.id === p.fielder);
    const cutoff = p?.relay?.stage === 'outbound' && p.stage === 'held' ? p.relay.target
      : holder && ['LF', 'CF', 'RF'].includes(holder.id) ? this._cutoffFor(this._cutoffBase(), holder) : null;
    if (cutoff) {
      const f = s.fielders.find(player => player.id === (p.relay?.stage === 'outbound' ? p.relay.receiver : cutoff.fielder));
      if (f && !assigned.has(f.id)) { f.assignment = 'cutoff'; this._moveFielder(f, cutoff); assigned.add(f.id); }
    }
    const bases = [p?.throwBase, p?.queuedBase, 1, 2, 3, 4].filter((base, i, all) => base && all.indexOf(base) === i);
    for (const base of bases) {
      if (p?.stage === 'throw' && p.throw?.leg !== 'cutoff' && p.throw?.base === base && assigned.has(p.throw.receiver) || p?.coverBase === base && assigned.has(p.fielder)) continue;
      const f = this._receiverForBase(base, p?.fielder, [...assigned]);
      if (f) { f.assignment = 'cover'; f.assignmentBase = base; this._moveFielder(f, BASES[base]); assigned.add(f.id); }
    }
    for (const f of s.fielders) {
      if (assigned.has(f.id)) continue;
      f.assignment = 'support'; f.assignmentBase = null;
      const home = f.homePosition || FIELDING_POSITIONS.find(position => position.id === f.id) || f;
      // Spare fielders protect their own area instead of joining the catch pile.
      this._moveFielder(f, home);
    }
  }

  _defensiveArrival(base) {
    const s = this.state, p = s.play, b = s.ball;
    const receiver = this._receiverForBase(base, p?.fielder);
    if (!receiver) return 99;
    const coverage = distance(receiver, BASES[base]) / Math.max(.1, receiver.speed);
    if (p?.stage === 'throw' && p.throw) {
      const throwRemaining = distance(b, p.throw.to) / Math.max(4, Math.hypot(b.vx || 0, b.vz || 0));
      const arriving = s.fielders.find(f => f.id === p.throw.receiver);
      if (p.throw.leg === 'cutoff') return Math.max(coverage, throwRemaining + .24 + throwTravelTime({ ...p.throw.to, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: arriving?.arm }));
      if (p.throw.base === base) return Math.max(coverage, throwRemaining);
      return throwRemaining + .42 + throwTravelTime({ ...p.throw.to, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: arriving?.arm });
    }
    const holder = p?.stage === 'held' ? s.fielders.find(f => f.id === p.fielder) : null;
    if (holder) {
      const returning = p.relay?.stage === 'received';
      const gather = p.pitchoutReady ? .12 + (1 - s.pitch.quality) * .08 : returning ? .14 + (1 - (holder.fielding ?? .78)) * .08
        : p.kind === 'steal' && holder.id === 'C' ? .33 + (1 - (holder.fielding ?? .78)) * .10 : (p.bunt ? .20 : .24) + (1 - (holder.fielding ?? .78)) * .10;
      const autoDelay = p.queuedBase || returning ? 0 : this.isHumanFielding ? 1.0 : p.kind === 'steal' ? .08 : .22;
      const remainingGather = p.transferUntil ? Math.max(0, p.transferUntil - s.time)
        : Math.max(0, (p.throwReadyAt || s.time) - s.time, (p.heldAt || s.time) + autoDelay - s.time) + gather;
      const relay = this._relayFor(base, holder);
      if (relay) {
        const cutman = s.fielders.find(f => f.id === relay.fielder);
        const firstLeg = throwTravelTime({ ...holder, y: 1.45 }, { ...relay, y: 1.25 }, { arm: holder.arm });
        const cutmanReady = distance(cutman, relay) / Math.max(.1, cutman.speed);
        return Math.max(coverage, Math.max(remainingGather + firstLeg, cutmanReady) + .24 +
          throwTravelTime({ ...relay, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: cutman?.arm }));
      }
      return Math.max(coverage, remainingGather + throwTravelTime({ ...holder, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: holder.arm }));
    }
    if (p?.stage === 'flight' && p.defense) {
      const f = s.fielders.find(player => player.id === p.defense.primary);
      const gather = Math.max(0, p.defense.interceptAt - s.time), target = p.defense.target;
      const relay = f && this._relayFor(base, { ...f, ...target });
      const cutman = relay && s.fielders.find(player => player.id === relay.fielder);
      const throwTime = relay ? Math.max(gather + .42 + throwTravelTime({ ...target, y: 1.45 }, { ...relay, y: 1.25 }, { arm: f.arm }),
        distance(cutman, relay) / Math.max(.1, cutman.speed)) + .24 + throwTravelTime({ ...relay, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: cutman.arm })
        : gather + .42 + throwTravelTime({ ...target, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: f?.arm });
      return Math.max(coverage, throwTime);
    }
    const target = !b.bounced && b.y > 2.7 && p?.landing ? p.landing : { x: b.x + b.vx * .2, z: b.z + b.vz * .2 };
    const fall = b.y > 1.4 ? Math.max(0, (b.vy + Math.sqrt(b.vy * b.vy + 19.62 * Math.max(0, b.y - 1.4))) / 9.81) : 0;
    let best = 99;
    for (const f of s.fielders) {
      const gather = Math.max(distance(f, target) / Math.max(.1, f.speed), fall) + Math.max(0, (f.retryFieldAt || 0) - s.time);
      const throwTime = throwTravelTime({ ...target, y: 1.45 }, { ...BASES[base], y: 1.25 }, { arm: f.arm });
      best = Math.min(best, gather + .45 + throwTime);
    }
    return Math.max(coverage, best);
  }

  _recommendBase() {
    const s = this.state, p = s.play;
    if (!p) return null;
    let best = null, bestScore = -Infinity;
    for (const runner of s.runners) {
      if (runner.out || runner.scored || runner.safe && runner.targetBase === runner.base) continue;
      const forced = this._forceBase(runner), base = runner.tagRequired ? runner.fromBase : forced || runner.targetBase;
      if (!base || base < 1 || base > 4) continue;
      const runnerTime = runnerTravelTime(runner, base, BASE_DISTANCE);
      const ballTime = this._defensiveArrival(base);
      const score = (runner.tagRequired ? 6 : 0) + (ballTime + .12 < runnerTime ? 10 : 0) + (forced ? 4 : 0) + base * 0.8 - Math.max(0, ballTime - runnerTime) * 2;
      if (score > bestScore) { bestScore = score; best = base; }
    }
    return best;
  }

  _fieldBall(f, kind = 'pickup', caught = null) {
    const s = this.state, p = s.play;
    if (p.stage === 'flight' && p.relay?.stage === 'outbound') p.relay.stage = 'missed';
    this._fielderAction(f, kind === 'receive' || kind === 'pitch' ? 'receive' : 'pickup', .38);
    f.tagRunnerId = null; f.tagReadyAt = null;
    for (const other of s.fielders) other.hasBall = false;
    f.hasBall = true; f.assignment = 'possession'; f.assignmentBase = null;
    p.stage = 'held'; p.fielder = f.id; p.heldAt = s.time;
    p.possessionAt = caught?.at ?? s.time; p.catchPoint = caught;
    const pitchoutCatch = p.kind === 'steal' && p.pitchout && f.id === 'C' && !p.pitchoutTransferUsed;
    p.pitchoutReady = !!pitchoutCatch;
    if (pitchoutCatch) p.pitchoutTransferUsed = true;
    p.throwReadyAt = s.time + (pitchoutCatch ? .07 + (1 - s.pitch.quality) * .10 : p.kind === 'steal' && f.id === 'C' ? .35 : .18); p.transferUntil = null; p.coverBase = null;
    p.recommendedBase = this._recommendBase();
    p.decisionUntil = Math.max(p.decisionUntil, s.time + (this.isHumanBatting ? 1.8 : 1.2));
    Object.assign(s.ball, { x: f.x, y: 1.4, z: f.z, vx: 0, vy: 0, vz: 0, visible: true });
    this._event('fielded', { fielder: f.id, kind, base: kind === 'receive' && p.throw?.leg !== 'cutoff' ? p.throw?.base : null });
  }

  _fielderAction(f, action, duration) {
    Object.assign(f, { action, actionStartedAt: this.state.time, actionUntil: this.state.time + duration });
  }

  _cleanFielding(f, kind, ballSpeed) {
    const s = this.state, p = s.play;
    const skill = clamp(f.fielding ?? .78, 0, 1), moving = distance(f, { x: f.prevX, z: f.prevZ }) / STEP;
    const difficulty = clamp((ballSpeed - 10) / 34, 0, 1), onRun = clamp(moving / Math.max(1, f.speed), 0, 1);
    const chance = .0007 + (1 - skill) ** 2 * .016 + difficulty * (.006 + (1 - skill) * .045) + onRun * difficulty * .016;
    // Once per encounter, never a per-frame coin toss. A bobble opens a brief
    // recovery window and keeps the ball in play for everyone else.
    if ((f.cleanFieldUntil || 0) > s.time || this._random() >= chance) return true;
    f.retryFieldAt = s.time + .42 + (1 - skill) * .42;
    f.cleanFieldUntil = f.retryFieldAt + .8;
    this._fielderAction(f, 'bobble', f.retryFieldAt - s.time);
    p.errors ??= []; p.errors.push({ fielder: f.id, kind, time: s.time });
    const batter = s.runners.find(r => r.fromBase === 0 && !r.out);
    if (batter && (kind === 'catch' || kind === 'pickup' && p.maxDistance < 35 && batter.highestBase < 1 &&
      throwTravelTime({ ...f, y: 1.45 }, { ...BASES[1], y: 1.25 }, { arm: f.arm }) + .42 < runnerTravelTime(batter, 1, BASE_DISTANCE))) p.reachedOnError = true;
    s.errors ??= [0, 0]; s.errors[1 - s.battingSide]++;
    this._event('fielding-error', { fielder: f.id, kind });
    p.lastCall = { title: 'Bobbled', detail: `${f.name || f.id} has to gather the ball.`, time: s.time };
    return false;
  }

  _runnerRecord(runner) {
    return { id: runner.id, playerId: runner.playerId, name: runner.name, number: runner.number, hand: runner.hand,
      side: runner.side, speed: runner.speed, appearance: runner.appearance };
  }

  _prepareThrow(base) {
    const s = this.state, p = s.play;
    if (p.stage !== 'held') return;
    const source = s.fielders.find(f => f.id === p.fielder), receiver = this._receiverForBase(base, p.fielder);
    if (!source || !receiver) return;
    if (s.phase === 'live' && source === receiver && distance(source, BASES[base]) < 2.5 &&
        s.runners.some(r => !r.out && !r.scored && (this._forceBase(r) === base || r.targetBase === base))) {
      // A short step with the ball in hand needs no throwing windup.
      p.coverBase = base; p.queuedBase = null; p.transferUntil = null; p.lastActionAt = s.time;
      return;
    }
    const relay = this._relayFor(base, source), returning = p.relay?.stage === 'received';
    p.queuedBase = null; p.throwBase = base; p.receiver = relay?.fielder || receiver.id;
    if (relay) {
      p.relay = { outfielder: source.id, receiver: relay.fielder, base, target: relay, stage: 'outbound' };
      this._event('cutoff', { from: source.id, receiver: relay.fielder, base });
    } else if (returning) { p.relay.stage = 'return'; p.relay.base = base; }
    else p.relay = null;
    const gather = p.pitchoutReady ? .12 + (1 - s.pitch.quality) * .08 : returning ? .14 + (1 - (source.fielding ?? .78)) * .08
      : p.kind === 'steal' && source.id === 'C' ? .33 + (1 - (source.fielding ?? .78)) * .10 : (p.bunt ? .20 : .24) + (1 - (source.fielding ?? .78)) * .10;
    p.transferUntil = Math.max(s.time, p.throwReadyAt) + gather;
    p.lastActionAt = s.time; source.throwBase = base;
    this._fielderAction(source, 'throw', p.transferUntil - s.time + .30);
    this._event('transfer', { from: p.fielder, base, receiver: p.receiver });
  }

  _releaseThrow() {
    const s = this.state, p = s.play, source = s.fielders.find(f => f.id === p.fielder);
    const receiver = s.fielders.find(f => f.id === p.receiver), base = p.throwBase;
    if (!source || !receiver) return;
    const carry = source.id === receiver.id, cutoff = p.relay?.stage === 'outbound';
    const from = { x: source.x, y: 1.45, z: source.z };
    let destination = { ...(cutoff ? p.relay.target : BASES[base]), y: 1.25 };
    if (cutoff) {
      // Lead a moving cutman only as far as he can physically get before this
      // throw arrives. A late setup can still produce a long hop or a miss.
      const duration = planThrow(from, destination, { arm: source.arm }).duration;
      const gap = distance(receiver, destination), fraction = Math.min(1, Math.max(0, receiver.speed) * duration * .86 / Math.max(.01, gap));
      destination = { x: lerp(receiver.x, destination.x, fraction), y: 1.25, z: lerp(receiver.z, destination.z, fraction) };
      p.relay.target = { ...destination, fielder: receiver.id, base };
    }
    const range = distance(from, destination), accuracy = source.accuracy ?? .76;
    const rush = clamp((.80 - (s.time - p.heldAt)) / .8, 0, 1);
    const errorChance = .001 + Math.max(0, range - 24) / 110 * (1 - accuracy) * .065 + rush * (1 - accuracy) * .02;
    const badThrow = !carry && this._random() < errorChance;
    const lateral = this._centered(), depth = this._centered();
    const plan = planThrow(from, destination, { arm: source.arm, accuracy, rush, lateral: badThrow ? Math.sign(lateral || 1) * (1 + Math.abs(lateral)) : lateral, depth, badThrow });
    source.hasBall = carry;
    p.throw = { from, to: plan.to, startedAt: s.time, elapsed: 0, kind: carry ? 'carry' : 'throw', base, leg: cutoff ? 'cutoff' : 'base',
      receiver: receiver.id, duration: carry ? Math.max(.12, range / Math.max(.1, source.speed)) : plan.duration,
      speed: plan.speed, carry: plan.carry, hops: 0, badThrow };
    const fromPitch = !p.kind && !(p.throwCount > 0) && !['LF', 'CF', 'RF'].includes(source.id) && s.runners.some(r => !r.out && r.highestBase < r.fromBase + 1);
    p.throw.awardOrigins = Object.fromEntries(s.runners.map(r => [r.id, fromPitch ? r.fromBase : Math.floor(r.pathPosition + 1e-8)]));
    p.throw.fromPitch = fromPitch; p.throwCount = (p.throwCount || 0) + 1;
    p.stage = 'throw'; p.transferUntil = null;
    Object.assign(s.ball, { ...from, vx: carry ? 0 : plan.vx, vy: carry ? 0 : plan.vy, vz: carry ? 0 : plan.vz,
      bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null });
    this._fielderAction(source, 'throw', .42);
    if (badThrow) {
      p.errors ??= []; p.errors.push({ fielder: source.id, kind: 'throw', time: s.time });
      s.errors ??= [0, 0]; s.errors[1 - s.battingSide]++;
      this._event('throwing-error', { fielder: source.id, base });
      p.lastCall = { title: 'Offline throw', detail: `${source.name || source.id} pulls the receiver off the bag.`, time: s.time };
      const batter = s.runners.find(r => r.fromBase === 0 && !r.out);
      if (base === 1 && batter && batter.highestBase < 1 && plan.duration + .1 < runnerTravelTime(batter, 1, BASE_DISTANCE)) p.reachedOnError = true;
    }
    this._event('throw', { from: source.id, base, receiver: receiver.id, leg: p.throw.leg, mph: Math.round(plan.speed * 2.23694), badThrow });
  }

  // Kept as a tiny compatibility adapter for an earlier local test harness.
  _throwFirst() { this._prepareThrow(1); }

  _tickThrow() {
    const s = this.state, p = s.play, flight = p.throw, b = s.ball;
    const receiver = s.fielders.find(f => f.id === flight.receiver);
    if (!receiver) { p.stage = 'flight'; p.ballKind = 'loose'; p.fielder = null; return; }
    flight.elapsed = s.time - flight.startedAt;
    const remaining = distance(b, flight.to) / Math.max(3, Math.hypot(b.vx, b.vz));
    const follow = flight.elapsed > flight.duration * .65 && (flight.badThrow || flight.elapsed > flight.duration || remaining < .28);
    const receivingPoint = follow ? { x: b.x + b.vx * Math.min(.16, remaining), z: b.z + b.vz * Math.min(.16, remaining) }
      : flight.leg === 'cutoff' ? p.relay.target : BASES[flight.base];
    receiver.assignment = flight.leg === 'cutoff' ? 'cutoff' : 'cover'; receiver.assignmentBase = flight.leg === 'cutoff' ? null : flight.base;
    this._moveFielder(receiver, flight.kind === 'carry' ? BASES[flight.base] : receivingPoint);
    this._coverBases([receiver.id, p.fielder]);
    if (flight.kind === 'carry') {
      Object.assign(b, { x: receiver.x, y: 1.4, z: receiver.z });
      this._resolvePossession(receiver, s.time);
      if (s.phase !== 'live' || distance(receiver, BASES[flight.base]) > BASE_TOUCH_RADIUS) return;
      this._fieldBall(receiver, 'carry'); p.coverBase = flight.base; return;
    }
    const old = { x: b.x, y: b.y, z: b.z };
    if (stepThrow(b, STEP, BALL_RADIUS)) { flight.hops++; this._event('bounce', { thrown: true, hops: flight.hops }); }
    if (this._throwOutOfPlay(b)) { this._awardOverthrow(flight); return; }
    const wall = isFair(b.x, b.z) ? this._wallContact(old, b) : null;
    if (wall) {
      const hit = { x: lerp(old.x, b.x, wall.t), y: lerp(old.y, b.y, wall.t), z: lerp(old.z, b.z, wall.t) };
      if (hit.y - BALL_RADIUS > wall.height) { this._awardOverthrow(flight); return; }
      const outward = b.vx * wall.normal.x + b.vz * wall.normal.z;
      b.vx -= outward * wall.normal.x * 1.38; b.vz -= outward * wall.normal.z * 1.38;
      b.x = hit.x - wall.normal.x * .15; b.z = hit.z - wall.normal.z * .15;
      b.bounced = true; p.stage = 'flight'; p.ballKind = 'loose'; p.fielder = null;
      this._event('wall', { x: b.x, y: b.y, z: b.z, zone: wall.zone, speed: outward }); return;
    }
    let receive = null;
    for (const f of s.fielders) {
      if (f.id === p.fielder || s.time < (f.retryFieldAt || 0)) continue;
      const skill = clamp(f.fielding ?? .78, 0, 1), gloveY = clamp((old.y + b.y) * .5, .20, 1.65);
      const t = sweptSphereTime(old, b, { x: f.prevX, y: gloveY, z: f.prevZ }, { x: f.x, y: gloveY, z: f.z }, .48 + skill * .25);
      if (t !== null && (!receive || t < receive.t)) receive = { f, t };
    }
    if (receive) {
      if (!this._cleanFielding(receive.f, 'receive', Math.hypot(b.vx, b.vy, b.vz))) {
        b.vx *= .42; b.vz *= .42; b.vy = .9;
        p.stage = 'flight'; p.ballKind = 'loose'; p.fielder = null; b.bounced = true;
        return;
      }
      const receiveTime = s.time - STEP + receive.t * STEP;
      this._fieldBall(receive.f, 'receive', {
        at: receiveTime, y: lerp(old.y, b.y, receive.t),
        dx: lerp(old.x - receive.f.prevX, b.x - receive.f.x, receive.t),
        dz: lerp(old.z - receive.f.prevZ, b.z - receive.f.z, receive.t),
      });
      if (flight.leg === 'cutoff') {
        p.relay.stage = 'received'; p.relay.receiver = receive.f.id; p.relay.caughtAt = receiveTime;
        p.queuedBase = p.queuedBase || (this.isHumanFielding ? flight.base : this._recommendBase() || 2);
        p.throwReadyAt = s.time + .10 + (1 - (receive.f.fielding ?? .78)) * .08;
        p.coverBase = null;
        this._event('relay', { from: p.relay.outfielder, fielder: receive.f.id, base: p.queuedBase });
      } else {
        // A throw cut off on the way to a bag is not possession at that bag.
        p.coverBase = distance(receive.f, BASES[flight.base]) < 3 ? flight.base : null;
        if (p.relay?.stage === 'return') p.relay.stage = 'complete';
      }
      p.lastActionAt = s.time;
      // A catch early in this step still leaves time to step on the bag.
      this._resolvePossession(receive.f, s.time);
      if (s.phase === 'live') p.decisionUntil = Math.max(p.decisionUntil, s.time + .7);
      return;
    }
    // A missed/short throw stays at its real position and velocity. Recover it
    // as a loose ball; there is no endpoint snap and no synthetic catch.
    if (flight.elapsed > flight.duration * 1.45 + .55 || Math.hypot(b.vx, b.vz) < 2) {
      p.stage = 'flight'; p.ballKind = 'loose'; p.fielder = null;
      b.bounced = true;
    }
  }

  _throwOutOfPlay(point) {
    if (isFair(point.x, point.z)) return false;
    const radius = Math.max(fieldRadius(-Math.PI / 4, this.options.park), fieldRadius(0, this.options.park), fieldRadius(Math.PI / 4, this.options.park)) + 18;
    return point.z < -18 || Math.abs(point.x) > Math.max(24, point.z + 24) || Math.hypot(point.x, point.z) > radius;
  }

  _awardOverthrow(flight) {
    const s = this.state, p = s.play;
    if (!flight.badThrow) {
      p.errors ??= []; p.errors.push({ fielder: p.fielder || flight.receiver, kind: 'overthrow', time: s.time });
      s.errors ??= [0, 0]; s.errors[1 - s.battingSide]++;
    }
    for (const runner of s.runners) {
      if (runner.out || runner.scored) continue;
      const origin = flight.awardOrigins?.[runner.id] ?? runner.fromBase, base = Math.min(4, Math.max(Math.floor(runner.pathPosition), origin + 2));
      Object.assign(runner, { pathPosition: base, prevPathPosition: base, base, highestBase: Math.max(base, runner.highestBase),
        targetBase: base, safe: true, tagRequired: false, tagQueued: false, sliding: false,
        x: BASES[base].x, prevX: BASES[base].x, z: BASES[base].z, prevZ: BASES[base].z });
      runner.touchedAt[base] = s.time;
      if (base === 4) { runner.scored = true; runner.scoredAt = s.time; p.runCrossings.push({ runnerId: runner.id, time: s.time }); }
    }
    p.overthrowAward = true;
    if (flight.fromPitch && p.batter && flight.awardOrigins?.[p.batter.id] === 0) p.reachedOnError = true;
    this._event('overthrow', { bases: 2 });
    this._finishLive();
    if (s.result) {
      s.result.title = 'Overthrow out of play';
      s.result.detail = `Two-base award ${flight.fromPitch ? 'from the bases at the pitch' : 'from the last base touched at release'}. ${s.result.detail}`;
    }
  }

  _approachTag(f, runner) {
    const s = this.state, p = s.play, bag = BASES[runner.targetBase];
    const gap = distance(f, runner), bagGap = distance(f, bag);
    const arriving = (runner.targetBase - runner.pathPosition) * runner.runVelocity > 0;
    // Set up just beside the sliding lane. With the runner reversing, blocked
    // by a teammate, or away from the bag, close the gap instead of throwing
    // to ourselves and letting the runner escape through the transfer.
    if (arriving && bagGap < 2.5 && distance(runner, bag) < 5) {
      const d = Math.max(.01, distance(runner, bag));
      const x = (runner.x - bag.x) / d, z = (runner.z - bag.z) / d;
      const side = f.throws === 'L' ? -1 : 1;
      this._moveFielder(f, { x: bag.x + x * .22 + side * z * .24, z: bag.z + z * .22 - side * x * .24 });
      p.coverBase = runner.targetBase;
    } else if (!runner.safe && !runner.scored) this._moveFielder(f, runner);
    if (gap > 2.2 || f.action === 'tag' && f.tagRunnerId === runner.id && f.actionUntil > s.time) return;
    const closingSpeed = Math.max(3, Math.abs(runner.runVelocity || 0) + (arriving && bagGap < .5 ? 0 : f.speed));
    const reach = runnerTagRadius(runner, f.fielding, s.time);
    const ready = Math.max(s.time + clamp((gap - reach) / closingSpeed, 0, .23), (p.possessionAt ?? s.time) + tagSweepDelay(f, runner, p.catchPoint));
    Object.assign(f, { action: 'tag', tagRunnerId: runner.id, actionStartedAt: s.time, tagReadyAt: ready, actionUntil: ready + .30 });
  }

  _tickHeld() {
    const s = this.state, p = s.play, f = s.fielders.find(player => player.id === p.fielder);
    if (!f) return;
    if (!p.transferUntil && !p.coverBase && p.recommendedBase && distance(f, BASES[p.recommendedBase]) < 2.5) {
      p.coverBase = p.recommendedBase;
    }
    const mustTouch = p.coverBase && s.runners.some(r => !r.out && !r.scored && (this._forceBase(r) === p.coverBase || r.tagRequired && r.fromBase === p.coverBase));
    const nearby = !p.transferUntil && !mustTouch && s.runners.filter(r => !r.out && !r.reviewStop &&
      (!r.safe && !r.scored || r.touchedAt?.[r.targetBase] > s.time - .22 && !r.tagCallAt && r.forceTouchAt !== r.touchedAt[r.targetBase]) &&
      distance(r, f) < 4).sort((a, b) => distance(a, f) - distance(b, f) || a.fromBase - b.fromBase)[0];
    if (p.coverBase && !mustTouch && !nearby && !s.runners.some(r => !r.out && !r.scored && r.targetBase === p.coverBase)) p.coverBase = null;
    if (mustTouch && distance(f, BASES[p.coverBase]) > 0.1) this._moveFielder(f, BASES[p.coverBase]);
    else if (nearby) this._approachTag(f, nearby);
    else if (!p.transferUntil && !mustTouch && p.coverBase && distance(f, BASES[p.coverBase]) > .35) this._moveFielder(f, BASES[p.coverBase]);
    this._coverBases([f.id]);
    Object.assign(s.ball, { x: f.x, y: 1.4, z: f.z });
    this._resolvePossession(f, s.time);
    if (s.phase !== 'live') return;
    p.recommendedBase = this._recommendBase();
    if (p.transferUntil) {
      if (s.time >= p.transferUntil) this._releaseThrow();
      return;
    }
    if (p.queuedBase && s.time >= p.throwReadyAt) { this._prepareThrow(p.queuedBase); return; }
    const autoDelay = this.isHumanFielding ? 1.0 : p.kind === 'steal' ? 0.08 : .22;
    if (p.recommendedBase && s.time - p.heldAt >= autoDelay) {
      const atRecommended = distance(f, BASES[p.recommendedBase]) < 0.6;
      const canTag = nearby && !nearby.out && !nearby.scored && !nearby.safe &&
        (distance(f, nearby) < 1.4 || nearby.targetBase === p.recommendedBase && distance(f, BASES[p.recommendedBase]) < 2.5);
      if (!atRecommended && !canTag && p.coverBase !== p.recommendedBase) { this._prepareThrow(p.recommendedBase); return; }
    }
    const allSettled = s.runners.every(r => r.out || r.scored || r.safe && Math.abs(r.targetBase - r.pathPosition) < 1e-8);
    if (allSettled && s.time >= p.decisionUntil && s.time - p.lastActionAt >= 0.75) this._finishLive();
  }

  _recordDeparture(r) {
    // A trailing foot protects a runner only until it leaves the bag. Returning
    // into the same radius cannot revive a touch from before a lead or rundown.
    const base = r.base;
    if (!base || base > 3 || !Number.isFinite(r.touchedAt?.[base])) return;
    const before = Math.abs(r.prevPathPosition - base) * BASE_DISTANCE;
    const after = Math.abs(r.pathPosition - base) * BASE_DISTANCE;
    const reach = r.slideBase === base && r.slideTouchAt === r.touchedAt[base] ? Math.max(.35, r.slideReach || 0) : .35;
    if (before <= reach && after > reach) {
      r.leftAt ??= {};
      r.leftAt[base] = this.state.time - STEP + STEP * (reach - before) / (after - before);
    }
  }

  _runnerSafeAt(r, time) {
    const position = this._pathAt(r, time), base = Math.round(position);
    const reach = r.slideBase === base && Number.isFinite(r.slideTouchAt) && r.slideTouchAt === r.touchedAt?.[base] && r.slideTouchAt <= time ? Math.max(.35, r.slideReach || 0) : .35;
    return base >= 1 && base <= 3 && Math.abs(position - base) * BASE_DISTANCE <= reach + 1e-9 &&
      r.touchedAt?.[base] !== undefined && r.touchedAt[base] <= time + 1e-9 &&
      !(r.leftAt?.[base] > r.touchedAt[base] && r.leftAt[base] <= time) && !this._forceBase(r, time);
  }

  _tagEvidence(runner, fielder, tagAt, base) {
    const s = this.state, p = s.play;
    const position = this._pathAt(runner, tagAt), remaining = Math.abs(position - base) * BASE_DISTANCE;
    const touched = runner.touchedAt?.[base];
    const currentTouch = Number.isFinite(touched) && (touched >= tagAt - 1e-9 && touched >= s.time - STEP - 1e-9 ||
      (this._runnerSafeAt(runner, tagAt) || runner.scored && runner.scoredAt <= tagAt) && touched >= s.time - .4);
    const reach = (runner.sliding || runner.slideUntil > tagAt) && runner.slideBase === base ? (runner.slideReach || 0) * clamp((tagAt - runner.slideStartedAt) / .13, 0, 1) : 0;
    const touchAt = currentTouch ? touched : tagAt + Math.max(0, remaining - reach) / Math.max(1.5, Math.abs(runner.runVelocity || 0), runnerSprintSpeed(runner) * .65);
    const terminal = s.runners.every(r => r.id === runner.id || r.out || r.scored || r.safe && Math.abs(r.targetBase - r.pathPosition) < 1e-8);
    const reviewable = this.options.humanSides.length === 1 && !p.caught && terminal && base === runner.targetBase &&
      remaining <= 1.25 && Math.abs(tagAt - touchAt) <= .18;
    const exact = reviewTagEvidence({ tagAt, touchAt });
    const call = fieldTagCall({ tagAt, touchAt, reviewable }, runner.id + base + (s.pitch?.id || 0));
    const portion = stepProgress(runner, (tagAt - s.time + STEP) / STEP);
    const point = { x: lerp(runner.prevX, runner.x, portion), z: lerp(runner.prevZ, runner.z, portion) };
    const returning = runner.slideDirection < 0 || runner.fromBase === base;
    const lane = position === base ? (returning ? base : base - 1) : Math.floor(position);
    const evidence = { id: `${s.inning}:${s.half}:${s.pitch?.id || 0}:${runner.id}:${s.tick}`, runnerId: runner.id,
      runnerName: runner.name || `Runner ${runner.number || runner.id}`, fielderId: fielder.id, base, type: 'tag', call,
      lane: Math.min(3, lane), shortBy: Math.max(0, remaining - reach),
      correctCall: exact.call, margin: exact.margin, tagAt, touchAt, touchRecorded: currentTouch, at: tagAt, point, reviewable, reviewed: false,
      status: 'available', challengeSide: call === 'out' ? s.battingSide : 1 - s.battingSide,
      detail: `${call === 'out' ? 'Tag out' : 'Safe'} at ${this._baseName(base)}${reviewable ? ' · Close play' : ''}.` };
    // An earlier review cannot be replaced by the same fielder checking the
    // same protected runner again while the slide finishes.
    runner.tagCallBase = base; runner.tagCallAt = tagAt;
    if (reviewable) { runner.reviewStop = true; runner.manual = true; runner.targetBase = base; }
    s.closePlay = evidence;
    p.lastCall = { title: `${call === 'out' ? 'Out' : 'Safe'} at ${this._baseName(base)}`, detail: reviewable ? 'Close tag · replay after the play' : 'Tag play', time: tagAt };
    this._event('tag-call', { runnerId: runner.id, fielder: fielder.id, base, call, close: reviewable });
    return evidence;
  }

  _recordForceRace(runner, fielder, base, time, call) {
    const s = this.state, touched = runner.touchedAt[base];
    const gap = Math.abs(this._pathAt(runner, time) - base) * BASE_DISTANCE;
    if (s.closePlay?.reviewable || gap > 1.25 || call === 'safe' && time - touched > .18) return;
    const recorded = Number.isFinite(touched) && Math.abs(time - touched) <= .18;
    s.closePlay = { id: `${s.inning}:${s.half}:${s.pitch?.id || 0}:${runner.id}:${s.tick}:force`,
      type: 'force', runnerId: runner.id, runnerName: runner.name, fielderId: fielder.id, base, call,
      at: time, point: { x: BASES[base].x, z: BASES[base].z }, reviewable: false, reviewed: false,
      touchRecorded: recorded, touchAt: recorded ? touched : null, margin: recorded ? time - touched : null };
  }

  _resolvePossession(fielder, time) {
    const s = this.state, p = s.play;
    if (!fielder?.hasBall || p.fielder !== fielder.id) return;
    const startTime = Math.max(s.time - STEP, p.possessionAt ?? time), endTime = Math.max(startTime, Math.min(time, s.time));
    const start = clamp((startTime - (s.time - STEP)) / STEP, 0, 1), end = clamp((endTime - (s.time - STEP)) / STEP, 0, 1);
    const f0 = { x: lerp(fielder.prevX, fielder.x, start), y: 0, z: lerp(fielder.prevZ, fielder.z, start) };
    const f1 = { x: lerp(fielder.prevX, fielder.x, end), y: 0, z: lerp(fielder.prevZ, fielder.z, end) };
    const touchingAt = base => {
      const at = sweptSphereTime(f0, f1, BASES[base], BASES[base], BASE_TOUCH_RADIUS);
      return at === null ? null : startTime + (endTime - startTime) * at;
    };
    // Resolve events in physical order, then recalculate forces. A glove can
    // reach a throw while the receiver's feet are still clearly off the bag.
    for (let count = 0; count < s.runners.length && s.phase === 'live'; count++) {
      const candidates = [];
      for (const r of s.runners) {
        if (r.out || r.scored && r.scoredAt < startTime - .35) continue;
        if (p.caught && r.fromBase > 0) {
          const retouchTime = touchingAt(r.fromBase);
          if (retouchTime !== null && (r.tagRequired && !Number.isFinite(r.taggedAt) || r.taggedAt > retouchTime + 1e-9)) candidates.push({ runner: r, base: r.fromBase, type: 'retouch', time: retouchTime });
        }
        const forced = this._forceBase(r, startTime) || this._forceBase(r, endTime);
        const forceTime = forced ? touchingAt(forced) : null;
        if (forceTime !== null && this._forceBase(r, forceTime) === forced) candidates.push({ runner: r, base: forced, type: 'force', time: forceTime });
        // Hand-to-runner contact and a foot on the bag are separate clocks.
        // A high or cross-body catch takes longer to bring down to a slide.
        const gloveAt = Math.max(startTime, p.catchPoint ? p.possessionAt + tagSweepDelay(fielder, r, p.catchPoint) : startTime);
        const touch = r.forceTouchAt, bag = r.fromBase + 1;
        if (Number.isFinite(touch) && touch === r.touchedAt[bag] && touch >= startTime - .18 && r.forceCallAt !== touch) {
          const footAt = touchingAt(bag);
          if (footAt !== null && footAt >= touch - 1e-9 && (r.scored || this._runnerSafeAt(r, footAt))) {
            candidates.push({ runner: r, base: bag, type: 'force', time: footAt, safe: true });
          }
        }
        if (gloveAt > endTime) continue;
        const tagTime = swipeTime(r, fielder, s.time - STEP, gloveAt, endTime);
        if (tagTime !== null) {
          const tagForce = this._forceBase(r, tagTime), tagBase = tagForce || Math.max(1, Math.min(4, Math.round(this._pathAt(r, tagTime))));
          const safe = r.scored && r.scoredAt <= tagTime || this._runnerSafeAt(r, tagTime);
          if (safe && Number.isFinite(touch) && touch === r.touchedAt[tagBase]) continue;
          const alreadyCalled = r.tagCallBase === tagBase && Number.isFinite(r.tagCallAt) && (r.reviewStop || safe);
          if (!alreadyCalled && !tagForce && (!safe || Number.isFinite(r.touchedAt?.[tagBase]) && tagTime - r.touchedAt[tagBase] < .35)) {
            candidates.push({ runner: r, base: tagBase, type: 'tag', time: tagTime });
          } else if (!safe && !alreadyCalled && tagForce) {
            candidates.push({ runner: r, base: tagBase, type: 'force', time: tagTime, swipe: true });
          }
        }
      }
      candidates.sort((a, b) => a.time - b.time || Number(b.type === 'force') - Number(a.type === 'force') || a.runner.fromBase - b.runner.fromBase);
      if (!candidates.length) return;
      const first = candidates[0];
      if (first.type === 'tag') first.evidence = this._tagEvidence(first.runner, fielder, first.time, first.base);
      if (first.type === 'force' && !first.swipe) {
        this._recordForceRace(first.runner, fielder, first.base, first.time, first.safe ? 'safe' : 'out');
        if (first.safe) { first.runner.forceCallAt = first.runner.forceTouchAt; continue; }
      }
      if (first.type === 'tag' || first.swipe) {
        const started = fielder.action === 'tag' && fielder.tagRunnerId === first.runner.id && fielder.actionUntil >= first.time
          ? fielder.actionStartedAt : first.time - .08;
        Object.assign(fielder, { action: 'tag', actionStartedAt: Math.min(started, first.time - .025), actionUntil: first.time + .30,
          tagRunnerId: first.runner.id, tagReadyAt: first.time });
      } else this._fielderAction(fielder, 'receive', .32);
      if (first.evidence?.call === 'safe') continue;
      this._retireRunner(first.runner, first.base, first.type, first.time, first.evidence);
    }
  }

  _retireRunner(runner, base, type, time, evidence = null) {
    const s = this.state, p = s.play;
    if (runner.out || runner.scored && runner.scoredAt <= time && !evidence) return;
    if (runner.scored) { runner.scored = false; p.runCrossings = p.runCrossings.filter(crossing => crossing.runnerId !== runner.id); }
    const batterBeforeFirst = !p.kind && runner.fromBase === 0 && (runner.touchedAt[1] === undefined || runner.touchedAt[1] > time);
    const portion = stepProgress(runner, (time - s.time + STEP) / STEP);
    let dx = runner.x - runner.prevX, dz = runner.z - runner.prevZ;
    if (Math.hypot(dx, dz) < 1e-8) { dx = BASES[base].x - BASES[Math.max(0, Math.min(3, base - 1))].x; dz = BASES[base].z - BASES[Math.max(0, Math.min(3, base - 1))].z; }
    const facingLength = Math.max(1e-8, Math.hypot(dx, dz));
    Object.assign(runner, { out: true, outAt: time, outType: type, outBase: base,
      outX: lerp(runner.prevX, runner.x, portion), outZ: lerp(runner.prevZ, runner.z, portion),
      outFacingX: dx / facingLength, outFacingZ: dz / facingLength,
      outSliding: runner.sliding || Number.isFinite(runner.slideUntil) && runner.slideUntil > time, safe: false, sliding: false });
    // Runner motion is advanced before the ball in each fixed step. An out
    // earlier within that step invalidates any later provisional bag award.
    if (runner.touchedAt?.[base] > time + 1e-9 || evidence?.reviewable) {
      if (runner.fromBase < base) runner.highestBase = Math.min(runner.highestBase, base - 1);
      this._events = this._events.filter(event => !(event.tick === s.tick && event.runnerId === runner.id &&
        event.base === base && (event.type === 'safe' || event.type === 'runner-home' || event.type === 'tag-ready')));
    }
    for (const other of s.runners) other.forcedBase = this._forceBase(other) || null;
    p.outs.push({ runnerId: runner.id, base, type, time, batterBeforeFirst });
    if (this.options.mode !== 'practice') s.outs++;
    p.lastCall = { title: `Out at ${this._baseName(base)}`, detail: type === 'force' ? 'Force play' : type === 'retouch' ? 'Doubled off before tagging up' : 'Tagged off the bag', time };
    p.lastActionAt = s.time;
    if (p.transferUntil) p.queuedBase ??= p.throwBase;
    p.transferUntil = null;
    this._event('out', { outs: s.outs, runnerId: runner.id, base: type === 'catch' ? null : base, kind: type });
    if (s.outs >= 3 || this.options.mode === 'practice' && runner.fromBase === 0 && !p.caught) this._finishLive();
  }

  _finishLive() {
    const s = this.state, p = s.play;
    if (s.phase !== 'live') return;
    if (p.kind === 'steal' || p.kind === 'pickoff') { this._finishRunningPlay(); return; }
    this._saveSettlement();
    const third = s.outs >= 3 ? p.outs.at(-1) : null;
    const invalidateRuns = third && (third.type === 'force' || third.type === 'catch' || third.batterBeforeFirst);
    const before = s.score[s.battingSide];
    if (!invalidateRuns) for (const crossing of p.runCrossings) {
      if (third && crossing.time >= third.time - 1e-9) continue;
      const runner = s.runners.find(r => r.id === crossing.runnerId);
      if (runner) this._scoreRun(runner);
    }
    const bases = [null, null, null];
    for (const runner of s.runners) {
      if (runner.out || runner.scored || runner.base < 1 || runner.base > 3) continue;
      const base = Math.round(runner.pathPosition);
      if (base >= 1 && base <= 3 && !bases[base - 1]) bases[base - 1] = this._runnerRecord(runner);
    }
    s.bases = this.options.mode === 'practice' ? [null, null, null] : bases;
    const batter = s.runners.find(r => r.id === p.batter.id), reaches = batter?.highestBase || 0;
    const choice = p.outs.some(out => out.runnerId !== p.batter.id && out.type === 'force');
    const isHit = reaches >= 1 && !choice && !p.caught && !p.reachedOnError;
    const award = Math.min(3, reaches);
    if (isHit) { s.hits[s.battingSide]++; if (this.options.mode === 'practice') s.practice.hits++; this._event('hit', { bases: award, homeRun: false }); }
    const multiple = p.outs.length >= 2;
    const sacrificeBunt = p.bunt && !p.caught && !multiple && batter?.out && p.initialOuts < 2 && s.outs < 3 &&
      s.runners.some(r => r.fromBase > 0 && !r.out && (r.scored || r.highestBase > r.fromBase));
    let title = multiple ? (p.outs.length > 2 ? 'Triple play!' : 'Double play!')
      : sacrificeBunt ? 'Sacrifice bunt'
      : isHit ? (award === 3 ? 'Triple' : award === 2 ? 'Double' : p.bunt ? 'Bunt single' : 'Single')
        : p.caught ? 'Caught' : choice ? 'Fielder’s choice' : batter?.out ? 'Groundout' : p.reachedOnError ? 'Reached on error' : 'Play complete';
    const runs = s.score[s.battingSide] - before;
    if (p.caught && runs > 0) title = multiple ? 'Sacrifice fly · double play' : 'Sacrifice fly';
    const detail = [p.caught ? `${p.catchFielder} makes the catch` : sacrificeBunt ? 'A runner advances as the batter is retired' : isHit ? `${s.lastContact?.exitVelocity || 0} mph off the bat` : '',
      ...p.outs.filter(out => out.type !== 'catch').map(out => `Out at ${this._baseName(out.base)} (${out.type})`),
      p.errors?.length ? `${p.errors.length} defensive error${p.errors.length === 1 ? '' : 's'}` : '',
      runs ? `${runs} run${runs === 1 ? '' : 's'} score` : '',
      invalidateRuns && p.runCrossings.length ? (third.type === 'catch' ? 'No run: third out was the caught batter' : 'No run: third out was a force') : ''].filter(Boolean).join(' · ');
    this._advanceBatter();
    const next = s.outs >= 3 ? this._halfEndDecision() : this._isWalkoff() ? 'final' : 'batter';
    this._complete(title, detail || 'Runners hold their bases.', multiple ? 'doublePlay' : p.caught ? (runs > 0 ? 'sacrificeFly' : 'catch') : sacrificeBunt ? 'sacrificeBunt' : isHit ? 'hit' : choice ? 'fieldersChoice' : p.reachedOnError && !batter?.out ? 'error' : 'groundout', next,
      { bases: award, runs, outsOnPlay: p.outs.length, distance: Math.round(p.maxDistance * 3.28084) });
  }

  _saveSettlement() {
    const s = this.state, p = s.play;
    if (p.settlementBefore) return;
    // A single bounded ledger, not a second simulation or a replay snapshot.
    // Rebuilding the result from it prevents duplicate runs, hits and batters.
    p.settlementBefore = clone({ score: s.score, hits: s.hits, lineScore: s.lineScore,
      batterIndex: s.batterIndex, practice: s.practice });
  }

  _challengeCall(input) {
    const s = this.state, p = s.play, close = s.closePlay;
    if (this.options.humanSides.length !== 1) return this._reject('Challenges are available in solo play. Online replays show the authoritative call.');
    if (s.phase !== 'result' || !close?.reviewable || close.reviewed || !p?.settlementBefore) return this._reject('There is no unreviewed close tag from this play.');
    if ((input.side ?? this.options.localSide) !== close.challengeSide) return this._reject('Only the side affected by this call can challenge it.');
    const evidence = reviewTagEvidence(close), runner = s.runners.find(r => r.id === close.runnerId);
    if (!evidence || !runner) return this._reject('This play has no complete tag and base-touch record.');
    const oldCall = close.call, changed = evidence.call !== oldCall;
    close.reviewed = true; close.correctCall = evidence.call; close.margin = evidence.margin;
    close.status = changed ? 'overturned' : 'confirmed';
    close.detail = evidence.detail;
    if (changed) {
      const phaseStartedAt = s.phaseStartedAt, phaseTime = s.phaseTime;
      for (const key of ['score', 'hits', 'lineScore', 'batterIndex', 'practice']) s[key] = clone(p.settlementBefore[key]);
      const oldOuts = p.outs.filter(out => out.runnerId === runner.id && Math.abs(out.time - close.tagAt) < STEP + 1e-7);
      p.outs = p.outs.filter(out => !oldOuts.includes(out));
      p.runCrossings = p.runCrossings.filter(crossing => crossing.runnerId !== runner.id);
      if (this.options.mode !== 'practice') s.outs = Math.max(0, s.outs - oldOuts.length);
      if (evidence.call === 'safe') {
        Object.assign(runner, { out: false, outAt: null, outType: null, outSliding: false, safe: true,
          base: close.base, highestBase: Math.max(runner.highestBase, close.base), targetBase: close.base,
          pathPosition: close.base, prevPathPosition: close.base, x: BASES[close.base].x, prevX: BASES[close.base].x,
          z: BASES[close.base].z, prevZ: BASES[close.base].z, runVelocity: 0, sliding: false, slideUntil: s.time + .35,
          scored: close.base === 4, scoredAt: close.base === 4 ? close.touchAt : null });
        runner.touchedAt[close.base] = close.touchAt;
        if (runner.scored) p.runCrossings.push({ runnerId: runner.id, time: close.touchAt });
      } else {
        const earlierBases = Object.entries(runner.touchedAt).filter(([, at]) => at < close.tagAt - 1e-9).map(([base]) => Number(base));
        const reached = Math.max(runner.fromBase, ...earlierBases, 0);
        Object.assign(runner, { out: true, outAt: close.tagAt, outType: 'tag', outBase: close.base,
          outX: close.point.x, outZ: close.point.z, outSliding: Number.isFinite(runner.slideStartedAt),
          safe: false, scored: false, scoredAt: null, sliding: false, highestBase: reached, base: reached });
        p.outs.push({ runnerId: runner.id, base: close.base, type: 'tag', time: close.tagAt,
          batterBeforeFirst: !p.kind && runner.fromBase === 0 && !(runner.touchedAt[1] < close.tagAt) });
        p.outs.sort((a, b) => a.time - b.time);
        if (this.options.mode !== 'practice') s.outs++;
      }
      runner.reviewStop = false;
      for (const other of s.runners) other.forcedBase = this._forceBase(other) || null;
      // Result computation is deterministic and reuses the original pre-result
      // totals. Preserve the replay key and leave the next inning unstarted.
      s.phase = 'live'; this._finishLive();
      s.phaseStartedAt = phaseStartedAt; s.phaseTime = phaseTime;
    }
    if (s.result) s.result.detail = `${changed ? 'Call overturned' : 'Call confirmed'} · ${evidence.detail} ${s.result.detail}`;
    p.lastCall = { title: `${changed ? 'Overturned' : 'Confirmed'} · ${evidence.call === 'out' ? 'Out' : 'Safe'}`, detail: evidence.detail, time: s.time };
    this._event('review', { runnerId: runner.id, base: close.base, call: evidence.call, overturned: changed, detail: evidence.detail });
    return true;
  }

  _restoreHeldRunners() {
    const s = this.state;
    s.runners = s.bases.flatMap((runner, i) => runner ? [this._liveRunner(runner, i + 1)] : []);
    if (s.play) s.play.runCrossings = [];
  }

  _runner(batter = this.currentBatter) {
    const hand = batter.hand || (batter.bats === 'S' ? (this.activePitcher.hand === 'L' ? 'R' : 'L') : batter.bats);
    return { id: this.state.nextRunnerId++, playerId: batter.id, name: batter.name, number: batter.number, hand, side: this.state.battingSide, speed: batter.speed, appearance: batter.appearance };
  }
  _complete(title, detail, kind, next = 'pitch', extra = {}) {
    const s = this.state;
    if (s.phase === 'pitch' && !s.pitch?.deadBall && ['strike', 'ball', 'strikeout'].includes(kind) && s.outs < 3 && s.runners.some(r => r.stealing && !r.out)) {
      this._beginRunningPlay('steal', { title, detail, kind, next, ...extra }); return;
    }
    if (s.play) s.play.stage = 'settled';
    s.result = { title, detail, kind, ...extra };
    if (this.longCadence && next === 'pitch' && ['ball', 'strike', 'foul'].includes(kind)) s.result.autoContinueAt = s.time + (kind === 'foul' ? 1.85 : 1.55);
    s.pending = next;
    this._phase('result'); this._event('result', { ...s.result });
  }
  _advanceBatter() { this.state.batterIndex[this.state.battingSide] = (this.state.batterIndex[this.state.battingSide] + 1) % 9; }

  _calledPitch(strike, swinging) {
    const s = this.state;
    if (strike) {
      s.strikes++;
      if (s.strikes >= 3) { this._out('Strikeout', swinging ? `${s.lastContact?.timingLabel || 'Swing and miss'}. Three strikes.` : 'Strike three looking.', 'strikeout'); return; }
      this._complete(swinging ? 'Swing and miss' : 'Called strike', swinging ? `${s.lastContact?.timingLabel || 'Missed the pitch'} · ${s.balls}–${s.strikes} count` : `Caught the zone · ${s.balls}–${s.strikes} count`, 'strike');
    } else {
      s.balls++;
      if (s.balls >= 4) { this._walk(); return; }
      this._complete('Ball', `Outside the zone · ${s.balls}–${s.strikes} count`, 'ball');
    }
  }
  _foul() {
    const s = this.state;
    this._restoreHeldRunners();
    if (s.swing?.bunt && s.strikes >= 2) {
      s.strikes = 3;
      this._out('Foul bunt · strike three', 'A bunt foul with two strikes retires the batter. Runners return.', 'strikeout');
      return;
    }
    if (s.strikes < 2) s.strikes++;
    this._complete(s.swing?.bunt ? 'Foul bunt' : 'Foul ball', `${s.lastContact?.timingLabel || 'Off the barrel'} · ${s.balls}–${s.strikes} count`, 'foul');
  }
  _out(title, detail, kind) {
    const s = this.state;
    if (this.options.mode === 'practice') {
      this._advanceBatter(); this._complete(title, detail, kind, 'batter'); return;
    }
    s.outs++; this._advanceBatter(); this._event('out', { outs: s.outs, kind });
    this._complete(title, detail, kind, s.outs >= 3 ? this._halfEndDecision() : 'batter');
  }
  _scoreRun(runner, allowBeyondWalkoff = false) {
    const s = this.state;
    if (this.options.mode === 'practice') return false;
    if (!allowBeyondWalkoff && s.half === 'bottom' && s.inning >= this.options.innings && s.score[1] > s.score[0]) return false;
    s.score[s.battingSide]++;
    while (s.lineScore[s.battingSide].length < s.inning) s.lineScore[s.battingSide].push(0);
    s.lineScore[s.battingSide][s.inning - 1]++;
    this._event('run', { side: s.battingSide, runner: runner.id });
    return true;
  }
  _isWalkoff() { const s = this.state; return this.options.mode !== 'practice' && s.half === 'bottom' && s.inning >= this.options.innings && s.score[1] > s.score[0]; }
  _walk() {
    this._awardFirstBase('Walk', 'Ball four. Take first base.', 'walk');
  }
  _resolveBatterContact(swinging) {
    const s = this.state, p = s.pitch, batter = p.batter || this.currentBatter;
    p.deadBall = true; s.ball.visible = false;
    // Every pitch touching the batter is dead, including a swinging third strike.
    // A runner's apparent steal progress cannot survive the dead-ball ruling.
    this._restoreHeldRunners();
    const award = !swinging && !inStrikeZone(p.target);
    this._event('hit-by-pitch', { batterId: batter.id, name: batter.name, point: p.hitByPitch?.point, award });
    if (!award) {
      if (swinging) s.lastContact = { timing: s.swing.time - p.contactAt, timingLabel: 'Hit while swinging', quality: 0, exitVelocity: 0 };
      this._calledPitch(true, swinging);
      if (s.result) s.result.detail = `${swinging ? 'Swung at the pitch' : 'Pitch was in the strike zone'} · Dead ball; runners return${s.result.kind === 'strikeout' ? ' · Strike three' : ` · ${s.balls}–${s.strikes} count`}.`;
      return;
    }
    s.hitByPitches ??= [0, 0]; s.hitByPitches[s.battingSide]++;
    if (this.options.mode === 'practice') s.practice.hitByPitches = (s.practice.hitByPitches || 0) + 1;
    this._awardFirstBase('Hit by pitch', `${batter.name} is hit. Dead ball; take first base.`, 'hitByPitch');
    if (this.options.mode !== 'practice') {
      s.temper[s.battingSide]++;
      if (s.temper[s.battingSide] === 1) this._event('mound-warning', { side: s.battingSide, hitCount: 1, name: batter.name });
      this._offerConfrontation(batter);
    }
  }
  _awardFirstBase(title, detail, kind) {
    const s = this.state, batter = this._runner();
    if (this.options.mode !== 'practice') {
      if (s.bases[0]) {
        if (s.bases[1]) { if (s.bases[2]) this._scoreRun(s.bases[2]); s.bases[2] = s.bases[1]; }
        s.bases[1] = s.bases[0];
      }
      s.bases[0] = batter;
    }
    this._advanceBatter();
    this._complete(title, detail, kind, this._isWalkoff() ? 'final' : 'batter');
  }
  _hit(bases, homeRun = false, groundRule = false) {
    const s = this.state, batter = s.play?.batter || this._runner(), scoredBefore = s.score[s.battingSide];
    s.hits[s.battingSide]++;
    if (this.options.mode === 'practice') {
      s.practice.hits++; if (homeRun) s.practice.homeRuns++;
    } else {
      const next = [null, null, null];
      const startingBases = groundRule ? (s.play?.initialBases || s.bases) : s.bases;
      for (let i = 2; i >= 0; i--) {
        if (!startingBases[i]) continue;
        const destination = i + 1 + bases;
        if (destination >= 4) this._scoreRun(startingBases[i], homeRun); else next[destination - 1] = startingBases[i];
      }
      if (bases === 4) this._scoreRun(batter, true); else next[bases - 1] = batter;
      s.bases = next;
    }
    const title = groundRule ? 'Ground-rule double' : homeRun ? 'Home run!' : bases === 3 ? 'Triple' : bases === 2 ? 'Double' : 'Single';
    const runs = s.score[s.battingSide] - scoredBefore;
    if (homeRun) { s.homeRun = beginHomeRun(s, batter, runs); s.ball.visible = true; }
    const feet = Math.round((s.play?.maxDistance || 0) * 3.28084);
    const detail = `${groundRule ? `${groundRule === 'carom' ? 'Caromed out of play' : 'Bounced over the fence'} · Two bases from the time of the pitch` : `${s.lastContact?.exitVelocity || 0} mph off the bat`}${homeRun ? ` · ${feet} ft to the wall` : ''}${runs ? ` · ${runs} run${runs === 1 ? '' : 's'} score` : ''}`;
    this._advanceBatter(); this._event('hit', { bases, homeRun, runs });
    this._complete(title, detail, groundRule ? 'groundRuleDouble' : homeRun ? 'homeRun' : 'hit', this._isWalkoff() ? 'final' : 'batter', { bases, runs, distance: feet });
  }

  _halfEndDecision() {
    const s = this.state;
    if (s.inning >= this.options.innings) {
      if (s.half === 'top' && s.score[1] > s.score[0]) return 'final';
      if (s.half === 'bottom' && s.score[0] !== s.score[1]) return 'final';
    }
    return 'half';
  }
  _ready({ newHalf = false } = {}) {
    const s = this.state, newBatter = s.pending === 'batter' || newHalf, previousKind = s.result?.kind;
    if (newBatter) { s.balls = 0; s.strikes = 0; s.pickoffAttempts = 0; s.batterTimeUsed = false; }
    s.pending = null; s.pitch = null; s.swing = null; s.play = null; s.result = null; s.homeRun = null; s.closePlay = null; s.confrontation = null; s.brawl = null; s.readyActionChecked = false; s.cpuRunnerChecked = false;
    this._cpuDefense(); s.fielders = this._newFielders();
    Object.assign(s.ball, { visible: false, x: 0, y: 1.85, z: 18.44, prevX: 0, prevY: 1.85, prevZ: 18.44, bounced: false, groundBounced: false, wallBounced: false, wallImpactY: null });
    s.runners = s.bases.flatMap((runner, i) => runner ? [this._liveRunner(runner, i + 1)] : []);
    if (this.options.scenario === 'runners') this._setupRunningPractice();
    this._phase('ready');
    s.cadence = createPitchCadence(s, this.currentBatter, { newBatter, previousKind });
    if (this.options.scenario === 'mound') this._setupMoundPractice();
  }
  _nextHalf() {
    const s = this.state;
    if (s.half === 'top') { s.half = 'bottom'; s.battingSide = 1; }
    else { s.half = 'top'; s.battingSide = 0; s.inning++; }
    for (const line of s.lineScore) while (line.length < s.inning) line.push(0);
    s.outs = 0; s.balls = 0; s.strikes = 0; s.bases = [null, null, null]; s.pending = null; s.pickoffAttempts = 0;
    this._ready({ newHalf: true });
  }
  _final() {
    const s = this.state;
    this._phase('final'); s.pending = null;
    s.result = { title: s.score[0] > s.score[1] ? 'Visitors win' : 'Home team wins', detail: `${s.score[0]}–${s.score[1]} · Final${s.inning > this.options.innings ? ` in ${s.inning}` : ''}`, kind: 'final', winner: s.score[0] > s.score[1] ? 0 : 1 };
    this._event('final', { score: [...s.score], winner: s.result.winner });
  }
}
