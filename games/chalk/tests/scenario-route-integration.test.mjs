import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioCommand } from '../public/scenario-combat.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { rebuildNavigationGrid, segmentRectEntry } from '../public/sim.mjs';
import { applyEnvironmentBlast } from '../public/destruction.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';
import { pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { getScenarioNavigationDiagnostics, scenarioNavigationTarget } from '../public/scenario-navigation.mjs';
import { scenarioRouteProfile } from '../public/scenario-squad-plans.mjs';

const DT = 1 / 30;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const actors = s => [...s.squad, ...s.allies];
const standing = a => a.active !== false && a.alive && !a.downed;
const base = { seed: 601, mapSeed: 601, mapType: 'rural', mapSize: 1800, playMode: 'spectate',
  alliedSquads: 0, enemySquads: 0, civilians: false, vehicles: false, vehicleCount: 1,
  vehicleType: 'tank', dynamicEvents: false, reinforcements: false, artillery: false,
  airSupport: false, friendlyFire: false, gameType: 'sectors', timeLimit: 600,
  scoreLimit: 1000, fogOfWar: true, revives: false, tickets: 0 };

function quietGame(config = {}) {
  const s = createScenarioGame({ config: { ...base, ...config } }), size = s.scenarioConfig.mapSize;
  Object.assign(s.world, { width: size, height: size, size, buildings: [], walls: [],
    streetSolids: [], structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  s.objectives = [{ id: 'route-objective', x: size - 350, y: size / 2, radius: 140,
    owner: null, capture: 0, progress: 0 }];
  let index = 0;
  for (const a of actors(s)) {
    const blue = a.faction === 'blue';
    Object.assign(a, { active: blue, alive: blue, human: false,
      x: blue ? 180 + index % 4 * 60 : size - 100,
      y: blue ? size / 2 + Math.floor(index / 4) * 60 : size - 100,
      path: [], pathTimer: 0, cooldown: 1000, smokes: 0, grenades: 0,
      frags: 0, rockets: 0, medkits: 0 });
    if (blue) index++;
  }
  for (const v of s.vehicles) Object.assign(v, { holdPosition: true, ammo: { cannon: 0, mg: 0 }, fireCooldown: 1000 });
  rebuildNavigationGrid(s);
  return s;
}

function only(s, wanted, humans = []) {
  setScenarioHumans(s, humans.map(a => a.id));
  for (const a of actors(s)) Object.assign(a, { active: wanted.includes(a), alive: wanted.includes(a) });
}

function walls(s, rectangles) {
  s.world.walls = rectangles;
  s.world.geometryRevision++;
  rebuildNavigationGrid(s);
}

function moveOrder(s, commander, goal = s.objectives[0]) {
  assert.equal(scenarioCommand(s, commander.id, { type: 'order', order: 'move', point: goal }).ok, true);
}

function clearOfWalls(s, a) {
  assert.ok(!getMovementSolids(s.world).some(w => a.x >= w.x - a.radius &&
    a.x <= w.x + w.w + a.radius && a.y >= w.y - a.radius && a.y <= w.y + w.h + a.radius),
  `${a.name} entered a solid at ${a.x.toFixed(1)},${a.y.toFixed(1)}`);
}

function tick(s, input = {}) {
  stepScenario(s, input, DT);
  const d = getScenarioNavigationDiagnostics(s);
  for (const counter of ['expanded', 'work', 'localChecks', 'initializations']) {
    assert.ok(d.tick[counter] <= d.budget[counter], `navigation exceeded its per-tick ${counter} allowance`);
  }
  for (const a of actors(s).filter(standing)) clearOfWalls(s, a);
  return d;
}

function run(s, seconds, input = {}, after = () => {}) {
  for (let i = 0; i < Math.ceil(seconds / DT) && s.status === 'playing'; i++) after(tick(s, input), i);
}

function channel(s, a, name) {
  return getScenarioNavigationDiagnostics(s, { actors: true }).actors.find(item => item.id === a.id)
    ?.channels.find(item => item.channel === name);
}

test('a mission route survives a real cover interruption and resumes after contact is lost', () => {
  const s = quietGame(), a = s.squad.find(a => a.faction === 'blue'), foe = s.squad.find(a => a.faction === 'red');
  only(s, [a, foe], [foe]);
  Object.assign(a, { x: 260, y: 900 });
  Object.assign(foe, { x: 1650, y: 1500 });
  walls(s, [{ id: 'central-block', x: 820, y: 400, w: 80, h: 1000 },
    { id: 'upper-shelter', x: 350, y: 760, w: 70, h: 100 },
    { id: 'lower-shelter', x: 350, y: 940, w: 70, h: 100 }]);
  moveOrder(s, a);
  let route;
  for (let i = 0; i < 90 && !route; i++) {
    tick(s);
    const candidate = channel(s, a, 'mission');
    if (candidate?.routeId != null && candidate.remaining > 0) route = candidate;
  }
  assert.ok(route, 'the initial mission route must finish its incremental search');
  const before = getScenarioNavigationDiagnostics(s).totals;
  Object.assign(foe, { x: 650, y: 900 });
  a.suppression = .9;
  let enteredTactical = false;
  run(s, 2, {}, () => {
    const diagnostic = getScenarioNavigationDiagnostics(s, { actors: true }).actors.find(item => item.id === a.id);
    enteredTactical ||= diagnostic?.activeChannel === 'tactical';
    assert.equal(channel(s, a, 'mission')?.routeId, route.routeId, 'cover movement discarded the retained mission route');
  });
  assert.ok(enteredTactical, 'the observed threat must trigger an actual tactical interruption');
  const shelteredAt = { x: a.x, y: a.y };
  Object.assign(foe, { x: 1650, y: 1500 });
  a.suppression = 0;
  let resumed = false;
  run(s, 15, {}, () => {
    const diagnostic = getScenarioNavigationDiagnostics(s, { actors: true }).actors.find(item => item.id === a.id);
    if (diagnostic?.activeChannel === 'mission' && channel(s, a, 'mission')?.routeId === route.routeId) resumed = true;
  });
  assert.ok(resumed, 'the original mission route must be reattached after the brief threat');
  assert.ok(getScenarioNavigationDiagnostics(s).totals.restored > before.restored);
  assert.ok(distance(a, shelteredAt) > 60, 'resuming the route must produce real movement');
});

function approachFixture(singlePassage) {
  const s = quietGame({ alliedSquads: 3 }), commander = s.squad.find(a => a.faction === 'blue');
  const leaders = [...new Map(s.allies.filter(a => a.faction === 'blue').map(a => [a.squadId, a])).values()];
  const selected = ['cautious', 'wide'].map(strategy => leaders.find(a => scenarioRouteProfile(s, a).strategy === strategy));
  assert.ok(selected.every(Boolean));
  only(s, [commander, ...selected], [commander]);
  Object.assign(commander, { x: 100, y: 120 });
  selected.forEach((a, index) => Object.assign(a, { x: 240 + index * 65, y: 900 }));
  s.spawns.blue[0] = { x: 240, y: 900 };
  walls(s, singlePassage ? [{ id: 'upper-barrier', x: 800, y: 0, w: 80, h: 800 },
    { id: 'lower-barrier', x: 800, y: 1000, w: 80, h: 800 }]
    : [{ id: 'island', x: 800, y: 500, w: 80, h: 800 }]);
  // Autonomous advance may choose a squad approach. A precise human move
  // order deliberately bypasses that preference.
  assert.equal(scenarioCommand(s, commander.id, { type: 'order', order: 'advance' }).ok, true);
  return { s, selected };
}

for (const single of [false, true]) test(single
  ? 'different squad approaches converge on the sole real passage and complete the objective'
  : 'different squads take distinct real approaches to the same public destination', () => {
  const { s, selected } = approachFixture(single), crossings = new Map();
  let previous = new Map(selected.map(a => [a.id, { x: a.x, y: a.y }]));
  run(s, 45, {}, () => {
    for (const a of selected) {
      const old = previous.get(a.id);
      if (!crossings.has(a.id) && old.x < 840 && a.x >= 840) {
        crossings.set(a.id, old.y + (a.y - old.y) * (840 - old.x) / (a.x - old.x));
      }
    }
    previous = new Map(selected.map(a => [a.id, { x: a.x, y: a.y }]));
  });
  assert.equal(crossings.size, 2, 'both squads must physically cross the barrier');
  if (single) {
    for (const y of crossings.values()) assert.ok(y >= 813 && y <= 987, `a squad used a nonexistent passage at y=${y}`);
  } else {
    for (const a of selected) {
      const side = scenarioRouteProfile(s, a).sideBias, y = crossings.get(a.id);
      assert.ok(side < 0 ? y < 487 : y > 1313, `${scenarioRouteProfile(s, a).strategy} approach used the wrong real opening at y=${y}`);
    }
  }
  assert.equal(s.objectives[0].owner, 'blue');
  assert.ok(selected.every(a => distance(a, s.objectives[0]) < 180), 'route variety must still reach the actual objective');
});

test('an actual explosive breach invalidates a failed route and opens a usable passage', () => {
  const s = quietGame(), a = s.squad.find(a => a.faction === 'blue');
  only(s, [a]);
  Object.assign(a, { x: 240, y: 900 });
  s.world.structuralSolids = [{ id: 'sealed-wall', x: 800, y: 0, w: 40, h: 1800, kind: 'wall', material: 'wood' }];
  s.world.geometryRevision++;
  rebuildNavigationGrid(s);
  moveOrder(s, a);
  run(s, 3);
  const before = getScenarioNavigationDiagnostics(s);
  assert.ok(a.x < 780);
  assert.ok(before.totals.failed > 0, 'the sealed lane must first produce a completed failed search');
  assert.ok(before.totals.started < 8, 'an unreachable route must not be searched again every simulation frame');
  let destroyed = 0;
  for (let i = 0; i < 6 && !destroyed; i++) {
    const result = applyEnvironmentBlast(s.world, s.destruction,
      { x: 820, y: 900, radius: 90, weapon: 'rocket', time: s.time, sourceId: a.id, sourceTeam: 'blue' });
    destroyed += result.coverDestroyed.length;
  }
  assert.ok(destroyed, 'ordnance must remove an actual structural cover section');
  rebuildNavigationGrid(s);
  tick(s);
  assert.ok(getScenarioNavigationDiagnostics(s).totals.started > before.totals.started,
    'new geometry must immediately release the failed-route retry delay');
  run(s, 25);
  assert.ok(a.x > 1000, 'the soldier must use the new opening');
  assert.equal(s.objectives[0].owner, 'blue');
});

test('hidden opposing infantry and hull poses cannot redirect a route', () => {
  function fixture(variant) {
    const s = quietGame({ vehicles: true }), a = s.squad.find(a => a.faction === 'blue'), foe = s.squad.find(a => a.faction === 'red');
    const hull = s.vehicles.find(v => v.faction === 'red');
    only(s, [a, foe], [foe]);
    s.vehicles = [hull];
    Object.assign(a, { x: 240, y: 900 });
    Object.assign(foe, variant ? { x: 1750, y: 1100 } : { x: 1700, y: 600 });
    Object.assign(hull, variant ? { x: 1720, y: 350 } : { x: 1720, y: 1450 });
    Object.assign(s.objectives[0], { x: 1250, y: 900 });
    walls(s, [{ id: 'central-island', x: 650, y: 650, w: 120, h: 500 },
      { id: 'hidden-area', x: 1600, y: 0, w: 35, h: 1800 }]);
    moveOrder(s, a);
    return { s, a, foe, hull };
  }
  const left = fixture(false), right = fixture(true);
  for (let i = 0; i < 300; i++) {
    for (const item of [left, right]) {
      tick(item.s);
      assert.equal(squadCanSeePoint({ ...item.s, squad: [item.a] }, item.foe), false);
      assert.equal(squadCanSeePoint({ ...item.s, squad: [item.a] }, item.hull), false);
    }
    assert.equal(left.a.x, right.a.x, 'hidden positions changed the horizontal route');
    assert.equal(left.a.y, right.a.y, 'hidden positions changed the vertical route');
    assert.equal(left.a.angle, right.a.angle, 'hidden positions changed facing');
    assert.deepEqual(channel(left.s, left.a, 'mission')?.next, channel(right.s, right.a, 'mission')?.next);
  }
  assert.ok(left.a.x > 800, 'privacy must coexist with real route progress');
});

test('a temporary friendly hull obstruction clears without losing the mission destination', () => {
  const s = quietGame({ vehicles: true }), a = s.squad.find(a => a.faction === 'blue'), hull = s.vehicles.find(v => v.faction === 'blue');
  only(s, [a]);
  s.vehicles = [hull];
  Object.assign(a, { x: 240, y: 900 });
  Object.assign(hull, { x: 650, y: 1250, angle: Math.PI / 2 });
  moveOrder(s, a);
  run(s, 1.5);
  const goal = channel(s, a, 'mission')?.goal;
  assert.ok(goal);
  Object.assign(hull, { x: 650, y: 900 });
  run(s, 2, {}, () => assert.equal(pointBlockedByVehicle(s, a.x, a.y, a.radius), false, 'the soldier entered an occupied hull'));
  Object.assign(hull, { x: 650, y: 1250 });
  run(s, 7);
  assert.deepEqual(channel(s, a, 'mission')?.goal, goal);
  assert.ok(a.x > 1000, 'the temporary obstruction became a permanent route blockage');
});

test('a teammate crossing at a different time is not retained as a static route wall', () => {
  const s = quietGame(), [a, crossing] = s.squad.filter(a => a.faction === 'blue');
  only(s, [a, crossing], [crossing]);
  Object.assign(a, { x: 240, y: 900, squadId: 'blue:route-unit' });
  Object.assign(crossing, { x: 640, y: 900, squadId: 'blue:crossing-unit' });
  moveOrder(s, a);
  run(s, 3.5);
  const before = getScenarioNavigationDiagnostics(s).totals;
  run(s, 2, { [crossing.id]: { moveY: 1 } });
  run(s, 7);
  assert.ok(a.x > 1100, 'the old teammate position prevented later passage');
  assert.ok(getScenarioNavigationDiagnostics(s).totals.started - before.started <= 2,
    'ordinary teammate timing must not repeatedly restart global search');
  assert.ok(distance(a, crossing) >= 25);
});

test('queued maze searches obey every tick budget while an immediate tactical escape stays available', () => {
  const s = quietGame({ mapSize: 4200, alliedSquads: 3 }), commander = s.squad.find(a => a.faction === 'blue');
  const maze = Array.from({ length: 6 }, (_, i) => ({ id: `baffle-${i}`, x: 600 + i * 520,
    y: i % 2 ? 700 : 0, w: 60, h: 3500 }));
  walls(s, maze);
  moveOrder(s, commander);
  let busyTicks = 0, immediate = false, progressed = false;
  for (let i = 0; i < 1800 && !progressed; i++) {
    const report = tick(s);
    if (report.queue > 0 && report.tick.expanded > 0) busyTicks++;
    if (!immediate && report.queue > 0 && report.tick.expanded > 0) {
      const cover = { x: commander.x, y: commander.y - 64 };
      const next = scenarioNavigationTarget(s, commander, cover,
        { channel: 'tactical', exact: true, arrival: 7, profile: scenarioRouteProfile(s, commander), vehicles: [],
          hazards: [{ x: commander.x, y: commander.y, radius: 45, weight: 2 }] });
      assert.ok(next, 'a clear escape from current danger must not wait behind global route searches');
      assert.ok(!getMovementSolids(s.world).some(w => Number.isFinite(segmentRectEntry(commander, next, w, commander.radius))));
      immediate = true;
    }
    progressed = actors(s).some(a => a.faction === 'blue' && standing(a) && a.x > 680);
  }
  const final = getScenarioNavigationDiagnostics(s);
  assert.ok(busyTicks >= 3, 'the fixture must actually spread expensive work over multiple ticks');
  assert.ok(immediate);
  assert.ok(final.totals.completed > 0);
  assert.ok(progressed, 'bounded searching must eventually produce movement through the first baffle');
});
