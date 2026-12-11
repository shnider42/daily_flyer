/**
 * Repeatable, isolated gameplay checks. These definitions never read or write a
 * campaign save. The caller owns entering, pausing, resetting and leaving a test.
 * Campaign missions supply the era and equipment context; small authored test
 * grounds expose a specific behavior without a story or travel prerequisite.
 */
import { CHAPTERS } from './campaign.mjs';

const TAU = Math.PI * 2;
const clone = value => structuredClone(value);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

export const FIELD_TEST_GROUPS = freeze([
  { id: 'movement-squad', title: 'Movement & squad', description: 'Quiet spaces for touch control, spacing and corners.' },
  { id: 'weapons-audio', title: 'Weapons & audio', description: 'Repeat the same shot, reload and movement without incoming fire.' },
  { id: 'artillery-casualties', title: 'Artillery & casualties', description: 'Observe blast timing, sound and casualty presentation.' },
  { id: 'era-comparison', title: 'WWI / WWII combat', description: 'Enter distinct battlefield situations immediately.' },
]);

const DEFINITIONS = freeze([
  {
    id: 'squad-spacing', group: 'movement-squad', title: 'Squad spacing', era: 'WWII', year: 1944,
    description: 'An empty yard with two companions. Give move orders, switch soldiers, and check their health and ammunition without incoming fire.',
    focus: ['Touch movement', 'Independent facing', 'Orders and switching'],
    checks: ['Turn in place: companions should keep their own watch sectors.', 'Right-click to send the squad; use Squad on touch. Switch with 1 / 2 / 3 or the squad cards.', 'Each person keeps their own ammunition, health and position when you switch.'],
    sourceChapterId: 'different-order', fixture: 'movement-yard',
    mission: { terrain: 'village', mode: 'advance', enemyCount: 0, artillery: 0, weather: 'clear', weapon: 'kar98k', squadSize: 2 },
    options: { enemyBehavior: 'none', unlimitedReserve: true, squadFire: false },
  },
  {
    id: 'doorway-spacing', group: 'movement-squad', title: 'Doorways & corners', era: 'WWII', year: 1944,
    description: 'Lead two companions through a narrow entrance, a second doorway and an outside corner. There are no attackers.',
    focus: ['Single-file passage', 'Wall avoidance', 'Regroup after corners'],
    checks: ['Enter the ruined room from the south, then leave through the east doorway.', 'Stop beyond the second corner: both companions should find space beside or behind you.'],
    sourceChapterId: 'different-order', fixture: 'doorway-course',
    mission: { terrain: 'ruins', mode: 'advance', enemyCount: 0, artillery: 0, weather: 'clear', weapon: 'kar98k', squadSize: 2 },
    options: { enemyBehavior: 'none', unlimitedReserve: true, squadFire: false },
  },
  {
    id: 'ww1-rifle-range', group: 'weapons-audio', title: '1918 · bolt-action rifle', era: 'WWI', year: 1918,
    description: 'A quiet firing lane for the rifle report, manual bolt cycle and five-round reload. Targets do not return fire.',
    focus: ['Bolt cycle', 'Reload cadence', 'Rifle sound'],
    checks: ['Hold fire: each shot must wait for the full manual cycle.', 'Fire five rounds, reload, and repeat from the same position.'],
    sourceChapterId: 'last-offensive', fixture: 'range',
    mission: { operation: null, terrain: 'trench', mode: 'advance', enemyCount: 3, artillery: 0, weather: 'clear', weapon: 'g98', squadSize: 0, boltCycle: 1.35, reloadTime: 3.6 },
    options: { enemyBehavior: 'stationary-targets', unlimitedReserve: true, squadFire: false, weaponChoices: ['g98'] },
  },
  {
    id: 'ww2-weapons-range', group: 'weapons-audio', title: '1944 · weapon comparison', era: 'WWII', year: 1944,
    description: 'Compare German, American, British and Soviet rifles, submachine guns and support weapons. Switch equipment and reset without leaving the range.',
    focus: ['Weapon cadence', 'Recoil recovery', 'Distinct reports'],
    checks: ['Compare single shots from each weapon at the same target.', 'Compare a full magazine, reload and short burst without changing distance.'],
    sourceChapterId: 'different-order', fixture: 'range',
    mission: { terrain: 'village', mode: 'advance', enemyCount: 3, artillery: 0, weather: 'clear', weapon: 'g43', squadSize: 0 },
    options: { enemyBehavior: 'stationary-targets', unlimitedReserve: true, squadFire: false, weaponChoices: ['kar98k','g43','mp40','mg34','mg42','garand','thompson','bar','leeEnfield','bren','mosin','ppsh','dp27'] },
  },
  {
    id:'destruction-yard',group:'artillery-casualties',title:'Walls, breaches & visibility',era:'WWII',year:1944,
    description:'A quiet yard with masonry, a wooden fence and a hedge. Detonate a test charge from the pause menu, then walk through the breach and inspect the changed sightline.',
    focus:['Destruction changes routes','Stable visibility','Squad move orders'],
    checks:['Pause and use Detonate test charge. Repeat to bring down the masonry section.','Walk through the breach: the destroyed wall must stop blocking movement and observation.','Move around the remaining walls. Explored ground should fade gently while enemies still require a current sightline.'],
    sourceChapterId:'different-order',fixture:'destruction-yard',
    mission:{terrain:'ruins',mode:'advance',enemyCount:0,artillery:0,weather:'clear',weapon:'kar98k',squadSize:2},
    options:{enemyBehavior:'none',unlimitedReserve:true,squadFire:false,testCharge:{x:620,y:430,radius:130,power:260}},
  },
  {
    id: 'ww1-rolling-barrage', group: 'artillery-casualties', title: '1918 · rolling barrage', era: 'WWI', year: 1918,
    description: 'Start inside the occupied trench with no infantry attack. Hear a barrage build from distant reports into nearby impacts and return to a lull.',
    focus: ['Distant and nearby layers', 'Unmarked impacts', 'Cover and shake'],
    checks: ['Listen through a full rolling phase and the following lull.', 'Compare an exposed position with the trench: warnings must not mark a future impact point.'],
    sourceChapterId: 'last-offensive',
    mission: { enemyCount: 0, artillery: .35, weapon: 'g98', squadSize: 0 },
    options: { enemyBehavior: 'none', unlimitedReserve: true, squadFire: false, initialBombardmentDelay: 1.5 },
  },
  {
    id: 'casualty-gallery', group: 'artillery-casualties', title: 'Casualty presentation', era: 'WWII', year: 1944,
    description: 'A quiet ruined courtyard with fixed casualty samples. Compare body weight, varied poses and blast injuries in Full and Reduced detail.',
    focus: ['Body proportions', 'Varied resting poses', 'Full / Reduced detail'],
    checks: ['Inspect the same samples in Full and Reduced detail.', 'The recoverable wounded sample must remain anatomically intact.'],
    sourceChapterId: 'different-order', fixture: 'casualties',
    mission: { terrain: 'ruins', mode: 'advance', enemyCount: 0, artillery: 0, weather: 'clear', weapon: 'kar98k', squadSize: 0 },
    options: {
      enemyBehavior: 'none', unlimitedReserve: true, squadFire: false, casualtyModes: ['full', 'reduced'],
      casualtySamples: [
        { id: 'rifle-fall-a', x: 440, y: 400, angle: .55, side: 'enemy', nation: 'american', cause: 'bullet', severity: .55, lethal: true, revivable: false, seed: 101 },
        { id: 'rifle-fall-b', x: 620, y: 400, angle: 2.1, side: 'ally', nation: 'german', cause: 'bullet', severity: .6, lethal: true, revivable: false, seed: 205 },
        { id: 'rifle-fall-c', x: 800, y: 400, angle: 4.2, side: 'enemy', nation: 'british', cause: 'bullet', severity: .7, lethal: true, revivable: false, seed: 309 },
        { id: 'blast-fall', x: 440, y: 600, angle: 3.5, side: 'enemy', nation: 'american', cause: 'blast', severity: .7, lethal: true, revivable: false, seed: 407 },
        { id: 'severe-blast', x: 620, y: 600, angle: 5.3, side: 'ally', nation: 'german', cause: 'blast', severity: 1, lethal: true, revivable: false, seed: 11 },
        { id: 'recoverable-wound', x: 800, y: 600, angle: -.4, side: 'ally', nation: 'german', cause: 'blast', severity: .9, lethal: false, revivable: true, seed: 11 },
      ],
    },
  },
  {
    id: 'ww1-occupied-trench', group: 'era-comparison', title: '1918 · occupied trench', era: 'WWI', year: 1918,
    description: 'Enter the actual opening defense with the full trench population, NPC orders and the first attack beginning within seconds. You are a rifleman, without squad command.',
    focus: ['Crowded trench', 'Whistles and orders', 'Manual rifle under pressure'],
    checks: ['Check the soldiers already occupying the trench before the first wave.', 'Fire, crouch through the bolt cycle, and follow the officer’s orders.'],
    sourceChapterId: 'last-offensive',
    mission: { weapon: 'g98' },
    options: { enemyBehavior: 'contact', unlimitedReserve: false, squadFire: true },
  },
  {
    id: 'ww2-bocage-contact', group: 'era-comparison', title: '1944 · hedgerow contact', era: 'WWII', year: 1944,
    description: 'A squad starts close to a hedgerow contact, with low cover and a gap between fields. Compare this interrupted sightline with the 1918 firing trench.',
    focus: ['Hedgerow sightlines', 'Squad approach', 'Cover and return fire'],
    checks: ['Contact is ahead immediately; use the nearby cover before crossing the gap.', 'Hold the squad, move around a hedge, then Regroup beyond the opening.'],
    sourceChapterId: 'second-shore', fixture: 'bocage',
    mission: { weapon: 'g43', artillery: 0, enemyCount: 3, squadSize: 2, weather: 'clear' },
    options: { enemyBehavior: 'contact', unlimitedReserve: true, squadFire: true, weaponChoices: ['kar98k', 'g43', 'mp40'] },
  },
  {
    id: 'ww2-ruins-contact', group: 'era-comparison', title: '1944 · ruined streets', era: 'WWII', year: 1944,
    description: 'A squad enters a broken street with immediate contact, masonry cover and routes around building corners. No campaign lead-in is required.',
    focus: ['Short sightlines', 'Corner movement', 'Close contact'],
    checks: ['Compare the first open lane with the sightline behind a ruined building.', 'Bring both companions around the corner without occupying the same position.'],
    sourceChapterId: 'different-order', fixture: 'ruins',
    mission: { weapon: 'mp40', artillery: 0, enemyCount: 3, squadSize: 2, weather: 'rain' },
    options: { enemyBehavior: 'contact', unlimitedReserve: true, squadFire: true, weaponChoices: ['kar98k', 'g43', 'mp40'] },
  },
  {
    id: 'ww2-winter-withdrawal', group: 'era-comparison', title: '1941 · winter withdrawal', era: 'WWII', year: 1941,
    description: 'Start beside a scattered winter position with the squad and an immediate threat. Compare snow, cover visibility and a bolt-action loadout with the late-war tests.',
    focus: ['Winter visibility', 'Withdrawal spacing', 'Earlier WWII rifle'],
    checks: ['Use the broken wall to disengage from the first contact.', 'Move toward the next covered position and check whether companions keep up.'],
    sourceChapterId: 'no-short-war', fixture: 'winter',
    mission: { weapon: 'kar98k', artillery: 0, enemyCount: 3, squadSize: 2 },
    options: { enemyBehavior: 'contact', unlimitedReserve: true, squadFire: true, weaponChoices: ['kar98k'] },
  },
]);

/** Immutable menu entries. No mutable campaign mission object escapes here. */
export const FIELD_TESTS = freeze(DEFINITIONS.map(({ mission, options, fixture, ...metadata }) => clone(metadata)));

/**
 * A valid id returns an independent launch record; an unknown/non-string id
 * returns null. The mission is cloned from the real campaign every time.
 */
export function getFieldTest(id) {
  if (typeof id !== 'string') return null;
  const definition = DEFINITIONS.find(test => test.id === id);
  if (!definition) return null;
  const chapter = CHAPTERS.find(entry => entry.id === definition.sourceChapterId);
  if (!chapter?.mission) throw new Error(`Field test ${id} refers to a missing campaign mission.`);
  const { fixture, mission: patch, options, ...metadata } = clone(definition);
  const mission = {
    ...clone(chapter.mission), ...patch,
    id: `field-test:${id}`, fieldTestId: id,
    title: metadata.title, objective: metadata.description,
    era: metadata.era, year: metadata.year,
    // A stable scenario seed keeps a restart comparable with the previous run.
    seed: `field-test:${id}:1`,
  };
  if (fixture) {
    mission.fieldTestFixture = fixture;
    mission.tasks = [];
    // An authored range borrowed from a WWI mission must not run its waves.
    delete mission.operation;
    delete mission.npcCommander;
    delete mission.commandRole;
    delete mission.ceasefireAt;
  }
  return {
    ...metadata, sourceMissionId: chapter.mission.id, mission,
    options: { noObjectiveCompletion: true, ...options },
  };
}

/** Convenience for callers that keep the launch options in their own context. */
export function createFieldTestMission(id) {
  return getFieldTest(id)?.mission ?? null;
}

function obstacle(world, x, y, w, h, type = 'ruin') {
  world.obstacles.push({ x, y, w, h, type, opaque: type !== 'sandbag', seed: world.rng(), broken: type === 'ruin' });
}

function enemy(world, x, y, index, { target = false, nation = 'american', weaponClass = 'self-loading' } = {}) {
  world.enemies.push({
    id: `field-enemy-${index}`, x, y, home: { x, y }, health: 80, r: 12,
    angle: Math.atan2(world.spawn.y - y, world.spawn.x - x),
    cooldown: 1.4 + index * .3, reload: 0, ammo: 5, alert: target ? 0 : 6,
    seen: false, path: [], pathAge: 0, suppression: 0, side: 'enemy',
    step: world.rng() * 10, down: false, nation, weaponClass, isPracticeTarget: target,
  });
}

function setRoute(world, points) {
  world.route = points.map(([x, y]) => ({ x, y }));
  world.spawn = { ...world.route[0] };
}

const FIXTURES = {
  'destruction-yard'(world){
    setRoute(world,[[620,690],[900,690],[900,360],[620,340],[360,340],[360,690]]);
    obstacle(world,420,420,160,26,'wall');obstacle(world,580,420,80,26,'wall');obstacle(world,660,420,160,26,'wall');
    obstacle(world,290,280,26,320,'wall');obstacle(world,920,280,26,320,'wall');
    obstacle(world,400,270,120,20,'fence');obstacle(world,720,270,130,30,'hedge');
    for(const o of world.obstacles){o.material=o.type==='fence'?'wood':o.type==='hedge'?'foliage':'masonry';o.destructible=true;}
  },
  'movement-yard'(world) {
    setRoute(world, [[300, 720], [600, 700], [940, 700], [940, 300], [600, 300], [300, 300], [300, 720]]);
    obstacle(world, 470, 420, 330, 130, 'house');
    obstacle(world, 260, 430, 110, 26, 'sandbag');
    obstacle(world, 760, 770, 150, 26, 'sandbag');
    obstacle(world, 1030, 400, 48, 48, 'tree');
  },
  'doorway-course'(world) {
    setRoute(world, [[315, 760], [315, 605], [440, 500], [620, 500], [660, 330], [920, 330], [1050, 330], [1050, 700], [880, 700]]);
    // An entrance 100 units across, then an 84-unit exit. Both fit the real
    // navigation grid and actor radius while requiring the squad to file out.
    for (const rect of [[160, 200, 28, 440], [160, 200, 420, 28], [160, 640, 105, 28], [365, 640, 215, 28], [552, 200, 28, 260], [552, 544, 28, 124], [720, 400, 280, 28], [972, 400, 28, 260]]) obstacle(world, ...rect);
    world.testFixture.doorways = [{ x: 315, y: 654, width: 100 }, { x: 566, y: 502, width: 84 }];
  },
  range(world, mission) {
    // Start close enough to inspect the targets above landscape thumb controls;
    // the clear yard behind this line still allows longer-distance comparison.
    setRoute(world, [[620, 550], [360, 600], [360, 700], [620, 700], [900, 680]]);
    obstacle(world, 240, 760, 500, 26, 'sandbag');
    obstacle(world, 430, 350, 400, 40);
    obstacle(world, 850, 480, 150, 26, 'sandbag');
    obstacle(world, 920, 580, 40, 40, 'tree');
    for (const [index, [x, y]] of [[480, 500], [620, 460], [740, 540]].entries()) {
      enemy(world, x, y, index, { target: true, nation: mission.year === 1918 ? 'british' : 'american', weaponClass: mission.year === 1918 ? 'bolt' : 'self-loading' });
    }
    world.testFixture.firingPosition = { ...world.spawn };
  },
  casualties(world) {
    setRoute(world, [[620, 500], [620, 680], [900, 500], [620, 300], [340, 500], [620, 680]]);
    obstacle(world, 260, 200, 720, 35);
    obstacle(world, 240, 200, 35, 470);
    obstacle(world, 960, 200, 35, 470);
    obstacle(world, 260, 710, 200, 28, 'sandbag');
    obstacle(world, 780, 710, 200, 28, 'sandbag');
  },
  bocage(world) {
    setRoute(world, [[300, 720], [600, 620], [620, 480], [840, 470], [1000, 300]]);
    obstacle(world, 180, 450, 380, 42, 'hedge');
    obstacle(world, 180, 780, 500, 42, 'hedge');
    obstacle(world, 720, 530, 42, 300, 'hedge');
    obstacle(world, 660, 220, 42, 180, 'hedge');
    obstacle(world, 820, 580, 220, 120, 'house');
    obstacle(world, 360, 610, 100, 24, 'sandbag');
    obstacle(world, 960, 210, 145, 25, 'sandbag');
    [[600, 660], [650, 430], [1000, 400]].forEach(([x, y], i) => enemy(world, x, y, i, { weaponClass: i === 1 ? 'automatic' : 'self-loading' }));
  },
  ruins(world) {
    setRoute(world, [[280, 720], [500, 740], [660, 740], [660, 560], [810, 500], [860, 280]]);
    for (const rect of [[100, 440, 260, 180], [470, 300, 180, 230], [700, 600, 250, 120], [920, 200, 160, 320], [310, 810, 220, 28]]) obstacle(world, ...rect);
    obstacle(world, 390, 590, 85, 24, 'sandbag');
    [[560, 650], [790, 470], [1130, 330]].forEach(([x, y], i) => enemy(world, x, y, i, { weaponClass: i === 1 ? 'automatic' : 'self-loading' }));
  },
  winter(world) {
    setRoute(world, [[320, 740], [570, 650], [790, 510], [1000, 330]]);
    obstacle(world, 180, 440, 220, 36);
    obstacle(world, 230, 620, 110, 26, 'sandbag');
    obstacle(world, 550, 700, 150, 26, 'sandbag');
    obstacle(world, 650, 320, 180, 120);
    obstacle(world, 1010, 660, 55, 55, 'tree');
    obstacle(world, 440, 200, 50, 50, 'tree');
    [[600, 560], [880, 420], [1040, 260]].forEach(([x, y], i) => enemy(world, x, y, i, { nation: 'soviet', weaponClass: 'bolt' }));
  },
};

/**
 * Returns an authored world for a known fixture, otherwise null so the caller
 * can generate the real campaign map. Supply the combat generator's seeded RNG
 * and terrain palette. No shared state, timers, DOM, audio or storage are used.
 */
export function createFieldTestWorld(mission, rng, palette) {
  const definition = DEFINITIONS.find(test => test.id === mission?.fieldTestId);
  const build = definition?.fixture && FIXTURES[definition.fixture];
  if (!build || mission.fieldTestFixture !== definition.fixture) return null;
  if (typeof rng !== 'function') throw new TypeError('A seeded random function is required for a field-test world.');
  const world = {
    width: 1280, height: 960, terrain: mission.terrain, palette: { ...palette }, rng,
    spawn: null, route: [], obstacles: [], decor: [], smokes: [], enemies: [], friendlies: [], tasks: [],
    testFixture: { id: definition.id, kind: definition.fixture },
  };
  build(world, mission);
  for (let i = 0; i < 160; i++) world.decor.push({ x: rng() * world.width, y: rng() * world.height, r: 3 + rng() * 18, type: rng(), a: rng() * TAU });
  world.testFixture.checkpoints = world.route.slice(1).map(point => ({ ...point }));
  world.testFixture.initialEnemies = clone(world.enemies);
  return world;
}
