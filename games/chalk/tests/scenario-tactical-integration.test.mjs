import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioCommand } from '../public/scenario-combat.mjs';
import { getSolidWalls, getMovementSolids } from '../public/building-geometry.mjs';
import { rebuildNavigationGrid, segmentRectEntry } from '../public/sim.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';
import { pointBlockedByVehicle } from '../public/armored-vehicles.mjs';

const DT = 1 / 30;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const standing = a => a.alive && !a.downed && a.active !== false;
const base = { seed: 601, mapSeed: 601, mapSize: 1800, mapType: 'rural', playMode: 'spectate',
  alliedSquads: 0, enemySquads: 0, civilians: false, vehicles: false, dynamicEvents: false,
  reinforcements: false, artillery: false, airSupport: false, friendlyFire: false,
  timeLimit: 300, scoreLimit: 500, fogOfWar: true, revives: false, tickets: 0 };

function flatGame(config = {}) {
  const s = createScenarioGame({ config: { ...base, gameType: 'sectors', ...config } });
  Object.assign(s.world, { width: 1800, height: 1800, size: 1800, buildings: [], walls: [],
    streetSolids: [], structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  s.objectives = [{ id: 'practice-sector', x: 1200, y: 500, radius: 130, owner: null, capture: 0, progress: 0 }];
  for (const a of s.squad) {
    const own = a.faction === 'blue';
    Object.assign(a, { x: own ? 200 : 1600, y: own ? 350 + a.slot * 70 : 1400 + a.slot * 65,
      path: [], pathTimer: 0, aiThink: 0, smokes: 0, grenades: 0, frags: 0, rockets: 0, medkits: 0 });
  }
  setScenarioHumans(s, s.squad.filter(a => a.faction === 'red').map(a => a.id));
  rebuildNavigationGrid(s);
  return s;
}

function placeWalls(s, walls) {
  s.world.walls = walls;
  s.world.geometryRevision++;
  rebuildNavigationGrid(s);
}

function run(s, seconds, inputs = {}, afterStep = () => {}) {
  for (let i = 0; i < Math.ceil(seconds / DT) && s.status === 'playing'; i++) {
    stepScenario(s, inputs, DT);
    afterStep(s, i);
  }
  return s;
}

function groundTruthCover(s, a, threat) {
  // Evaluation sees the threat's actual location. The AI receives its own
  // perception; this helper never changes simulation state or supplies a goal.
  return getSolidWalls(s.world).some(w => {
    const near = Math.hypot(Math.max(w.x - a.x, 0, a.x - w.x - w.w), Math.max(w.y - a.y, 0, a.y - w.y - w.h));
    return near <= 60 && Number.isFinite(segmentRectEntry(threat, a, w));
  });
}

function assertClear(s, a) {
  assert.ok(!getMovementSolids(s.world).some(w =>
    a.x >= w.x - a.radius && a.x <= w.x + w.w + a.radius &&
    a.y >= w.y - a.radius && a.y <= w.y + w.h + a.radius), `${a.name} entered solid cover`);
}

test('a patrol in an MG lane takes distinct real shelter and does not repeatedly walk into the lane', () => {
  const s = flatGame(), blue = s.squad.filter(a => a.faction === 'blue'), gunner = s.squad.find(a => a.faction === 'red' && a.role === 'support');
  const patrol = blue.slice(0, 2);
  setScenarioHumans(s, s.squad.filter(a => !patrol.includes(a)).map(a => a.id));
  Object.assign(patrol[0], { x: 440, y: 500, ammo: 0, reserve: 0 });
  Object.assign(patrol[1], { x: 440, y: 560, ammo: 0, reserve: 0 });
  Object.assign(gunner, { x: 960, y: 530, angle: Math.PI });
  // The patrol is out of ammunition. Fixed, lethal near-pass fire tests the
  // escape decision without a lucky return shot ending the controlled threat.
  placeWalls(s, [{ id: 'upper-cover', x: 500, y: 390, w: 60, h: 80, material: 'concrete' },
    { id: 'lower-cover', x: 500, y: 590, w: 60, h: 80, material: 'concrete' }]);
  const sheltered = new Set();
  let overlapSeconds = 0;
  run(s, 8, { [gunner.id]: { fire: true, aimX: 200, aimY: 530 } }, () => {
    for (const a of patrol) {
      assertClear(s, a);
      if (standing(a) && groundTruthCover(s, a, gunner)) sheltered.add(a.id);
    }
    if (patrol.every(standing) && distance(...patrol) < 25) overlapSeconds += DT;
  });
  assert.equal(sheltered.size, 2, 'both soldiers must physically reach the protected side of real cover');
  assert.ok(patrol.every(standing), 'the patrol must not re-enter the fixed MG lane until downed');
  assert.ok(overlapSeconds < .25, `the patrol overlapped for ${overlapSeconds.toFixed(2)} seconds`);
});

test('a converging squad clears a real narrow passage without sustained body overlap or permanent waiting', () => {
  const s = flatGame(), blue = s.squad.filter(a => a.faction === 'blue');
  for (const a of blue) Object.assign(a, { x: 200, y: 395 + a.slot * 70 });
  placeWalls(s, [{ id: 'upper-passage', x: 590, y: 100, w: 45, h: 350 },
    { id: 'lower-passage', x: 590, y: 550, w: 45, h: 900 }]);
  assert.equal(scenarioCommand(s, blue[0].id, { type: 'order', order: 'move', point: { x: 1200, y: 500 } }).ok, true);
  let overlapSeconds = 0;
  run(s, 30, {}, () => {
    for (const a of blue) assertClear(s, a);
    if (blue.some((a, i) => blue.slice(i + 1).some(b => distance(a, b) < 25))) overlapSeconds += DT;
  });
  assert.ok(blue.every(a => a.x > 800), 'every soldier must eventually clear the passage');
  assert.ok(overlapSeconds < .5, `friendly bodies overlapped for ${overlapSeconds.toFixed(2)} seconds`);
});

for (const mode of ['elimination', 'recovery']) test(`unseen ${mode === 'recovery' ? 'case-carrier' : 'enemy'} movement cannot redirect an observer to exact hidden coordinates`, () => {
  function fixture() {
    const s = flatGame({ gameType: mode }), observer = s.squad[0], target = s.squad[4];
    setScenarioHumans(s, s.squad.filter(a => a.id !== observer.id).map(a => a.id));
    Object.assign(observer, { x: 450, y: 500, angle: 0, ammo: observer.magSize, reserve: 0, cooldown: 1000 });
    Object.assign(target, { x: 900, y: 500, ammo: 0, reserve: 0 });
    if (mode === 'recovery') Object.assign(s.case, { x: target.x, y: target.y, carrierId: target.id });
    // An alternative route exists, but takes longer than the observation
    // window. Every step below also verifies that neither contact is visible.
    placeWalls(s, [{ id: 'occluder', x: 980, y: 100, w: 35, h: 1500 }]);
    assert.equal(squadCanSeePoint({ ...s, squad: [observer] }, target), true);
    run(s, .6);
    return { s, observer, target };
  }
  const left = fixture(), right = fixture();
  Object.assign(left.target, { x: 1100, y: 320 });
  Object.assign(right.target, { x: 1500, y: 1150 });
  for (const f of [left, right]) assert.equal(squadCanSeePoint({ ...f.s, squad: [f.observer] }, f.target), false);
  for (let i = 0; i < 90; i++) {
    stepScenario(left.s, {}, DT);stepScenario(right.s, {}, DT);
    for (const f of [left, right]) assert.equal(squadCanSeePoint({ ...f.s, squad: [f.observer] }, f.target), false);
    assert.equal(left.observer.x, right.observer.x, 'hidden movement changed the observer\'s horizontal route');
    assert.equal(left.observer.y, right.observer.y, 'hidden movement changed the observer\'s vertical route');
    assert.equal(left.observer.angle, right.observer.angle, 'hidden movement changed the observer\'s aim');
    assert.equal(left.s.teams.blue.stats.shots, 0);
    assert.equal(right.s.teams.blue.stats.shots, 0);
  }
});

test('cautious computer movement still physically captures an uncontested sector', () => {
  const s = flatGame();
  run(s, 40);
  assert.equal(s.objectives[0].owner, 'blue');
  assert.ok(s.teams.blue.score > 5);
  assert.ok(s.squad.some(a => a.faction === 'blue' && distance(a, s.objectives[0]) < s.objectives[0].radius));
});

test('a computer recovery team completes the pickup, return and extraction instead of camping near cover', () => {
  const s = flatGame({ gameType: 'recovery' });
  const home = { x: 200, y: 550 };
  s.spawns.blue[0] = home;
  Object.assign(s.case, { x: 900, y: 550, carrierId: null, progress: 0, extraction: 0, atHome: false });
  placeWalls(s, [{ id: 'north-cover', x: 520, y: 370, w: 160, h: 55 },
    { id: 'south-cover', x: 520, y: 690, w: 160, h: 55 }]);
  run(s, 50);
  assert.equal(s.status, 'won');
  assert.equal(s.winner, 'blue');
  assert.ok(s.case.extraction >= 4);
  const carrier = s.squad.find(a => a.id === s.case.carrierId);
  assert.ok(carrier && distance(carrier, home) < 130, 'the case must actually reach the home zone');
});

test('a computer demolition team plants the charge, leaves the footprint, and wins on actual collapse', () => {
  const s = createScenarioGame({ config: { ...base, mapType: 'industrial', gameType: 'demolition' } });
  // Remove opposition from this objective-work fixture. It exercises generated
  // doors, routes and the real charge/collapse sequence without a firefight.
  for (const a of s.squad.filter(a => a.faction === 'red')) Object.assign(a, { active: false, alive: false });
  const blue = s.squad.filter(a => a.faction === 'blue'), structure = s.world.buildings.find(b => b.id === s.demolition.buildingId);
  assert.ok(structure?.enterable);
  let armedAt = null, unstableAt = null;
  run(s, 90, {}, () => {
    if (s.demolition.planted && armedAt === null) armedAt = s.time;
    if (structure.structuralDamage?.condition === 'unstable' && unstableAt === null) {
      unstableAt = s.time;
      assert.equal(s.status, 'playing', 'arming the collapse must not finish the mission early');
      assert.ok(blue.every(a => !(a.x >= structure.x && a.x <= structure.x + structure.w &&
        a.y >= structure.y && a.y <= structure.y + structure.h)), 'the team must leave the marked footprint before it falls');
    }
  });
  assert.notEqual(armedAt, null, 'AI must physically reach and arm the objective');
  assert.notEqual(unstableAt, null, 'the charge must enter the real collapse warning');
  assert.ok(unstableAt - armedAt >= 25 - DT);
  assert.equal(structure.collapsed, true);
  assert.equal(s.winner, 'blue');
  assert.ok(blue.every(standing), 'an unopposed demolition team must survive its own planned charge');
});

test('field squads spawn clear of their own armor and can leave the deployment area', () => {
  const s = createScenarioGame({ config: { ...base, seed: 20261212, mapSeed: 20261212,
    mapType: 'industrial', mapSize: 4200, alliedSquads: 3, enemySquads: 3,
    vehicles: true, vehicleCount: 2, vehicleType: 'mixed', loadoutPreset: 'heavy' } });
  const actors = [...s.squad, ...s.allies], crew = actors.filter(a => a.vehicleId != null);
  for (const a of actors.filter(a => a.vehicleId == null)) {
    assert.equal(pointBlockedByVehicle(s, a.x, a.y, a.radius), false,
      `${a.name} started inside a vehicle's collision clearance`);
  }
  assert.equal(crew.length, s.vehicles.length * 2, 'each computer vehicle has a real driver and gunner');
  const assertCrewAttached = () => {
    for (const a of crew.filter(actor => actor.vehicleId != null)) {
      const vehicle = s.vehicles.find(v => v.id === a.vehicleId);
      assert.ok(vehicle); assert.equal(vehicle.crew[a.vehicleSeat], a.id);
      assert.equal(a.x, vehicle.x); assert.equal(a.y, vehicle.y);
    }
  };
  assertCrewAttached();
  const flankLeaders = s.allies.filter(a => a.vehicleId == null && a.slot === 0), start = new Map(flankLeaders.map(a => [a.id, { x: a.x, y: a.y }]));
  run(s, 3);
  assert.ok(flankLeaders.every(a => distance(a, start.get(a.id)) > 40),
    'an unobstructed field squad leader must be able to take its first route away from the armor');
  assertCrewAttached();
});
