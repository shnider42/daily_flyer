import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioCommand, scenarioView } from '../public/scenario-combat.mjs';
import { getScenarioNavigationDiagnostics } from '../public/scenario-navigation.mjs';
import { SCENARIO_ROUTE_APPROACHES } from '../public/scenario-squad-plans.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';

const DT = 1 / 30;
function game(extra = {}) {
  const s = createScenarioGame({ config: { seed: 601, mapSeed: 601, mapSize: 1800, playMode: 'versus',
    gameType: 'sectors', alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
    dynamicEvents: false, artillery: false, airSupport: false, reinforcements: false,
    timeLimit: 300, scoreLimit: 300, revives: false, tickets: 0, ...extra } });
  for (const a of [...s.squad, ...s.allies]) Object.assign(a, { ammo: 0, reserve: 0, smokes: 0, rockets: 0,
    grenades: 0, frags: 0, medkits: 0, cooldown: 1000 });
  return s;
}
function step(s) {
  stepScenario(s, {}, DT);
  const d = getScenarioNavigationDiagnostics(s);
  assert.ok(d.tick.expanded <= d.budget.expanded); assert.ok(d.tick.work <= d.budget.work);
}

test('actual route work exposes only an own-side AI approach label, never private navigation records', () => {
  const s = game({ fogOfWar: false, alliedSquads: 1, enemySquads: 1 });
  const human = s.squad.find(a => a.faction === 'blue'), otherHuman = s.squad.find(a => a.faction === 'red');
  setScenarioHumans(s, [human.id, otherHuman.id]);
  for (let i = 0; i < 90; i++) step(s);
  const diagnostic = getScenarioNavigationDiagnostics(s, { actors: true });
  assert.ok(diagnostic.totals.started > 0 && diagnostic.actors.some(a => a.channels.length));
  for (const faction of ['blue', 'red']) {
    const view = scenarioView(s, faction);
    assert.ok(view.enemies.length > 0, 'the no-fog fixture must exercise visible opposing projections');
    for (const a of [...view.squad, ...view.allies]) {
      if (a.human || a.vehicleId != null) assert.equal(Object.hasOwn(a, 'routeApproach'), false);
      else assert.ok(Object.hasOwn(SCENARIO_ROUTE_APPROACHES, a.routeApproach));
    }
    for (const a of view.enemies) assert.equal(Object.hasOwn(a, 'routeApproach'), false);
    for (const a of [...view.squad, ...view.allies, ...view.enemies]) {
      for (const key of ['path', 'pathTarget', 'targetId', 'squadId', 'squadIndex', 'routeId', 'origin', 'anchor',
        'profile', 'variationSeed', 'sideBias', 'hazards', 'channels', 'job', 'goal', 'retryAt']) {
        assert.equal(Object.hasOwn(a, key), false, `private actor field ${key} entered a projection`);
      }
    }
    for (const key of ['navigation', 'nav', 'jobs', 'routeRecords', 'navigationDiagnostics']) assert.equal(Object.hasOwn(view, key), false);
  }
});

function wreckFixture({ hidden = false, alternate = false } = {}) {
  const s = game({ vehicles: true, vehicleCount: 1, vehicleType: 'apc' });
  Object.assign(s.world, { width: 1800, height: 1800, buildings: [], walls: [], streetSolids: [],
    structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  const observer = s.squad.find(a => a.faction === 'blue'), enemy = s.squad.find(a => a.faction === 'red'),
    wreck = s.vehicles.find(v => v.faction === 'red');
  setScenarioHumans(s, [enemy.id]);
  for (const a of s.squad) Object.assign(a, { active: a === observer || a === enemy, alive: a === observer || a === enemy });
  Object.assign(observer, { x: 300, y: 700 }); Object.assign(enemy, { x: 1650, y: 1500 });
  Object.assign(wreck, { x: 650, y: 700, angle: 0, hp: 0, wreck: true, destroyed: true,
    collidable: true, holdPosition: true, speed: 0, moving: false, ammo: { cannon: 0, mg: 0 } });
  s.vehicles = [wreck];
  if (hidden) {
    Object.assign(wreck, alternate ? { x: 1720, y: 1100, angle: Math.PI / 3 } : { x: 1650, y: 300, angle: 0 });
    s.world.walls = [{ x: 650, y: 500, w: 80, h: 400 }, { x: 1540, y: 0, w: 35, h: 1800 }];
  }
  s.objectives = [{ id: 'destination', x: 1200, y: 700, radius: 140, owner: null, capture: 0, progress: 0 }];
  s.world.geometryRevision++; rebuildNavigationGrid(s);
  // The sole active soldier's ordinary approach slot is 100 units south of
  // this explicit order; its actual endpoint is the marked sector at1200,700.
  assert.equal(scenarioCommand(s, observer.id, { type: 'order', order: 'move', point: { x: 1200, y: 600 } }).ok, true);
  return { s, observer, wreck };
}

test('an actually visible hostile wreck is avoided as physical terrain without becoming a live target', () => {
  const { s, observer, wreck } = wreckFixture();
  assert.equal(squadCanSeePoint({ ...s, squad: [observer] }, wreck), true);
  let crossed = false, lateral = 0;
  for (let i = 0; i < 750 && s.status === 'playing'; i++) {
    step(s);
    assert.equal(pointBlockedByVehicle(s, observer.x, observer.y, observer.radius), false, 'a soldier entered the wreck hull');
    if (observer.x > 590 && observer.x < 720) lateral = Math.max(lateral, Math.abs(observer.y - wreck.y));
    if (observer.x > 1000) crossed = true;
  }
  assert.ok(crossed, 'the soldier must get past the visible wreck rather than wait permanently');
  assert.ok(lateral > wreck.hullWidth / 2 + observer.radius);
  assert.ok(Math.hypot(observer.x - 1200, observer.y - 700) < 35);
  assert.equal(s.teams.blue.stats.shots, 0);
  assert.ok(getScenarioNavigationDiagnostics(s).totals.completed > 0);
});

test('moving or rotating an unseen hostile wreck cannot change a physical route or its pending target', () => {
  const first = wreckFixture({ hidden: true }), second = wreckFixture({ hidden: true, alternate: true });
  let moved = false;
  for (let i = 0; i < 420; i++) {
    for (const f of [first, second]) {
      step(f.s);
      assert.equal(squadCanSeePoint({ ...f.s, squad: [f.observer] }, f.wreck), false);
    }
    const channel = f => getScenarioNavigationDiagnostics(f.s, { actors: true }).actors
      .find(a => a.id === f.observer.id)?.channels.find(c => c.channel === 'mission');
    assert.deepEqual({ x: first.observer.x, y: first.observer.y, angle: first.observer.angle },
      { x: second.observer.x, y: second.observer.y, angle: second.observer.angle });
    assert.deepEqual(channel(first), channel(second));
    moved ||= first.observer.x > 800;
  }
  assert.ok(moved, 'privacy equality cannot pass merely because both soldiers stopped');
});
