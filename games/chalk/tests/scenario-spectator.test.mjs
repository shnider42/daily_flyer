import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, scenarioView } from '../public/scenario-combat.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { scenarioMarkers } from '../public/scenario-rendering.mjs';
import { canObserveScenario, createScenarioSpectator, scenarioSpectatorRoster, scenarioSpectatorSummary,
  setScenarioSpectatorTeam, setScenarioSpectatorSpeed, setScenarioSpectatorPaused,
  selectScenarioSpectator, cycleScenarioSpectator, reconcileScenarioSpectator, scenarioSpectatorView } from '../public/scenario-spectator.mjs';

const config = { seed: 601, mapSeed: 601, mapSize: 1800, mapType: 'rural', playMode: 'spectate',
  alliedSquads: 2, enemySquads: 2, vehicles: true, vehicleCount: 2, vehicleType: 'mixed',
  civilians: false, dynamicEvents: false, reinforcements: false, artillery: false, airSupport: false,
  gameType: 'sectors', timeLimit: 600, scoreLimit: 300, tickets: 1, fogOfWar: true };
const game = extra => createScenarioGame({ config: { ...config, ...extra } });
const actors = s => [...s.squad, ...s.allies];
const snapshot = s => JSON.stringify(s);

function divided(s) {
  Object.assign(s.world, { buildings: [], walls: [{ id: 'sight-barrier', x: 880, y: 0, w: 40, h: 1800 }],
    streetSolids: [], structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  for (const a of actors(s)) Object.assign(a, { x: a.faction === 'blue' ? 200 : 1600, y: 300 + a.slot * 50 });
  for (const v of s.vehicles) Object.assign(v, { x: v.faction === 'blue' ? 400 : 1400, y: 950 });
  rebuildNavigationGrid(s);
}

test('observer roster includes main squads, independent groups, actual vehicle crew and armor as copied display metadata', () => {
  const s = game(), roster = scenarioSpectatorRoster(s);
  for (const team of ['blue', 'red']) {
    const own = roster.filter(a => a.team === team);
    assert.equal(own.filter(a => a.type === 'soldier' && a.vehicleId == null).length, 10, 'four main soldiers plus six field infantry');
    assert.equal(own.filter(a => a.type === 'soldier' && a.vehicleId != null).length, 4, 'two actual crew members for each of two vehicles');
    assert.equal(own.filter(a => a.type === 'soldier').length, 14);
    assert.equal(own.filter(a => a.type === 'vehicle').length, 2);
    const vehicles = s.vehicles.filter(vehicle => vehicle.faction === team);
    assert.deepEqual([...new Set(own.map(a => a.groupId))], [`${team}:main`, `${team}:field:0`, `${team}:field:1`, ...vehicles.map(vehicle => `${team}:crew:${vehicle.id}`), `${team}:armor`]);
    for (const vehicle of vehicles) for (const seat of ['driver', 'gunner']) {
      const crew = own.find(row => row.id === vehicle.crew[seat]);
      assert.equal(crew?.type, 'soldier'); assert.equal(crew.vehicleId, vehicle.id);
      assert.equal(crew.x, vehicle.x); assert.equal(crew.y, vehicle.y);
    }
    assert.ok(own.every(a => a.followable && a.label && a.groupLabel && a.roleLabel));
  }
  assert.deepEqual(roster.map(a => a.id), scenarioSpectatorRoster(s).map(a => a.id));
  for (const row of roster) for (const key of ['path', 'goal', 'hazards', 'contacts', 'profile', 'preferences', 'human']) {
    assert.equal(Object.hasOwn(row, key), false, key);
  }
  const raw = actors(s).find(a => a.id === roster[0].id), x = raw.x;
  roster[0].x += 100; roster[0].hp = 0;
  assert.equal(raw.x, x); assert.ok(raw.hp > 0);
});

test('team filter changes browsing and cycle choices without silently changing the selected target', () => {
  const s = game(), watch = createScenarioSpectator(), red = s.squad.find(a => a.faction === 'red');
  assert.equal(selectScenarioSpectator(s, watch, String(red.id)), true);
  assert.equal(setScenarioSpectatorTeam(s, watch, 'blue'), true);
  assert.equal(reconcileScenarioSpectator(s, watch).id, red.id);
  const blue = scenarioSpectatorRoster(s, { team: 'blue' }).filter(a => a.followable);
  assert.equal(cycleScenarioSpectator(s, watch, 1), true); assert.equal(watch.targetId, blue[0].id);
  cycleScenarioSpectator(s, watch, -1); assert.equal(watch.targetId, blue.at(-1).id);
  cycleScenarioSpectator(s, watch, 1); assert.equal(watch.targetId, blue[0].id);
  assert.equal(selectScenarioSpectator(s, watch, 'unknown'), false);
  assert.equal(watch.targetId, blue[0].id);
});

test('downed targets stay selected; real death chooses a squadmate and a respawn does not steal focus', () => {
  const s = game(), watch = createScenarioSpectator(), target = s.allies.find(a => a.faction === 'red');
  selectScenarioSpectator(s, watch, target.id);
  Object.assign(target, { downed: true, hp: 0 });
  assert.equal(reconcileScenarioSpectator(s, watch).id, target.id);
  assert.equal(scenarioSpectatorView(s, watch).spectatorTarget.status, 'downed');
  Object.assign(target, { alive: false, downed: false, respawnAt: s.time + .03 });
  const replacement = reconcileScenarioSpectator(s, watch);
  assert.equal(replacement.team, 'red'); assert.equal(replacement.groupId, target.squadId);
  assert.notEqual(replacement.id, target.id); assert.match(watch.notice, /was lost/);
  stepScenario(s, {}, 1 / 30);
  assert.equal(target.alive, true); assert.equal(target.life, 1);
  assert.equal(reconcileScenarioSpectator(s, watch).id, replacement.id);
});

test('inactive or removed targets retain their remembered team and squad for a single stable fallback', () => {
  for (const remove of [false, true]) {
    const s = game(), watch = createScenarioSpectator(), target = s.allies.find(a => a.faction === 'red');
    selectScenarioSpectator(s, watch, target.id);
    if (remove) s.allies = s.allies.filter(a => a !== target); else target.active = false;
    const next = reconcileScenarioSpectator(s, watch);
    assert.equal(next.team, 'red'); assert.equal(next.groupId, target.squadId);
    assert.match(watch.notice, /was lost/);
    assert.equal(reconcileScenarioSpectator(s, watch).id, next.id);
  }
});

test('armor can be followed while disabled or burning, with safe fallback on wreck or total losses', () => {
  const s = game(), watch = createScenarioSpectator(), target = s.vehicles.find(a => a.faction === 'red');
  assert.equal(selectScenarioSpectator(s, watch, target.id), true);
  target.x += 60; target.disabled = true;
  assert.equal(scenarioSpectatorView(s, watch).spectatorTarget.x, target.x);
  assert.equal(reconcileScenarioSpectator(s, watch).status, 'disabled');
  target.tankDamage.fire = 'burning'; assert.equal(reconcileScenarioSpectator(s, watch).status, 'burning');
  Object.assign(target, { wreck: true, destroyed: true, hp: 0 });
  const next = reconcileScenarioSpectator(s, watch);
  assert.equal(next.team, 'red'); assert.equal(next.type, 'vehicle'); assert.match(watch.notice, /was destroyed/);
  assert.equal(selectScenarioSpectator(s, watch, target.id), false);
  for (const a of actors(s)) Object.assign(a, { alive: false, hp: 0, downed: false });
  for (const v of s.vehicles) Object.assign(v, { wreck: true, hp: 0 });
  assert.equal(reconcileScenarioSpectator(s, watch), null); assert.equal(watch.targetId, null);
  assert.equal(cycleScenarioSpectator(s, watch), false);
  assert.equal(scenarioSpectatorView(s, watch).spectatorTarget, null);
});

test('overview counts include actual crew, independent squads, casualties, vehicles, scores and finite tickets', () => {
  const s = game(), blue = s.squad.filter(a => a.faction === 'blue');
  Object.assign(blue[0], { downed: true, hp: 0 }); Object.assign(blue[1], { alive: false, hp: 0 });
  s.vehicles.find(a => a.faction === 'blue').wreck = true;
  s.teams.blue.score = 12.7; s.teams.red.score = 8.4; s.teams.blue.tickets = 0; s.time = 23.5;
  const summary = scenarioSpectatorSummary(s);
  assert.equal(actors(s).filter(actor => actor.faction === 'blue' && actor.vehicleId != null).length, 4);
  assert.deepEqual(summary.teams.blue, { score: 12, standing: 12, downed: 1, lost: 1, vehicles: 1, tickets: 0 });
  assert.equal(summary.teams.red.standing, 14); assert.equal(summary.teams.red.score, 8);
  assert.equal(summary.timeRemaining, 576.5);
  s.scenarioConfig.timeLimit = 0; assert.equal(scenarioSpectatorSummary(s).timeRemaining, null);
  s.status = 'won'; s.winner = 'red'; assert.equal(scenarioSpectatorSummary(s).winner, 'red');
});

test('observer selection and playback controls do not mutate actor ownership, orders or the battle', () => {
  const s = game(), watch = createScenarioSpectator(), before = snapshot(s);
  for (const row of scenarioSpectatorRoster(s)) {
    selectScenarioSpectator(s, watch, row.id); scenarioSpectatorView(s, watch);
  }
  setScenarioSpectatorTeam(s, watch, 'red'); cycleScenarioSpectator(s, watch, -1);
  setScenarioSpectatorSpeed(watch, 2); setScenarioSpectatorPaused(watch, true);
  assert.equal(watch.speed, 2); assert.equal(watch.battlePaused, true);
  const view = scenarioSpectatorView(s, watch);
  assert.equal(view.playerId, s.squad.find(a => a.faction === 'blue').id);
  assert.deepEqual(view.squad.map(a => a.id), s.squad.filter(a => a.faction === 'blue').map(a => a.id));
  assert.equal(view.scenarioInteraction, null); assert.equal(view.objective.interaction, false);
  view.spectatorTarget.x += 999; view.spectatorRoster[0].hp = -1;
  assert.equal(snapshot(s), before);
  assert.deepEqual(s.humanIds, []); assert.deepEqual(s.reservedHumanIds, []);
});

test('watching both teams and switching playback metadata cannot change autonomous battle outcomes', () => {
  const options = { gameType: 'recovery', alliedSquads: 1, enemySquads: 1, vehicles: false }, observed = game(options), baseline = game(options), watch = createScenarioSpectator();
  for (let tick = 0; tick < 240; tick++) {
    if (tick % 11 === 0) {
      setScenarioSpectatorTeam(observed, watch, tick % 2 ? 'red' : 'blue');
      cycleScenarioSpectator(observed, watch, tick % 2 ? 1 : -1);
      setScenarioSpectatorSpeed(watch, tick % 2 ? .5 : 2);
      setScenarioSpectatorPaused(watch, tick % 3 === 0);
    }
    scenarioSpectatorView(observed, watch);
    // Playback only determines how many fixed steps the application schedules.
    // Identical simulation inputs/steps must always produce identical outcomes.
    stepScenario(observed, {}, 1 / 30); stepScenario(baseline, {}, 1 / 30);
    if (tick % 30 === 0) assert.equal(snapshot(observed), snapshot(baseline), `observing changed tick ${tick}`);
  }
  assert.equal(snapshot(observed), snapshot(baseline));
  assert.ok(observed.time > 7);
});

test('player or online states cannot opt into the local observer projection', () => {
  for (const playMode of ['solo', 'coop', 'versus']) {
    const s = game({ playMode }), watch = createScenarioSpectator({ spectator: true, targetId: s.squad[0].id });
    assert.equal(canObserveScenario(s), false); assert.equal(scenarioSpectatorView(s, watch), null);
    assert.deepEqual(scenarioSpectatorRoster(s), []); assert.equal(scenarioSpectatorSummary(s), null);
    assert.equal(selectScenarioSpectator(s, watch, s.squad[0].id), false);
    assert.equal(setScenarioSpectatorTeam(s, watch, 'red'), false);
  }
  for (const mutate of [s => { s.humanIds = [s.squad[0].id]; }, s => { s.reservedHumanIds = [s.squad[0].id]; }, s => { s.squad[0].human = true; }]) {
    const s = game(); mutate(s); assert.equal(scenarioSpectatorView(s, createScenarioSpectator()), null);
  }
});

test('local observer sees hidden actors and case location while ordinary projections retain fog and private-field boundaries', () => {
  const s = game({ gameType: 'recovery' }), watch = createScenarioSpectator(); divided(s);
  const hidden = s.squad.find(a => a.faction === 'red');
  Object.assign(hidden, { tactic: 'cover', path: [{ x: 123, y: 456 }], secretGoal: { x: 789, y: 888 } });
  Object.assign(s.case, { x: hidden.x, y: hidden.y, carrierId: hidden.id });
  s.pendingSupport = [{ kind: 'artillery', point: { x: 1000, y: 500 }, at: 5, faction: 'red', owner: hidden.id }];
  s.effects = [{ type: 'blood', x: hidden.x, y: hidden.y, ttl: 1, seen: false }];
  const normal = scenarioView(s, 'blue');
  assert.equal(normal.enemies.length, 0); assert.equal(normal.scenarioState.recoveryCase.lastKnown, true);
  assert.deepEqual(normal.scenarioState.pendingSupport, []);
  assert.equal(Object.hasOwn(normal, 'spectatorView'), false);
  const view = scenarioSpectatorView(s, watch), row = view.enemies.find(a => a.id === hidden.id);
  assert.ok(row); assert.equal(row.tactic, 'cover'); assert.ok(row.routeApproach);
  assert.equal(Object.hasOwn(row, 'path'), false); assert.equal(Object.hasOwn(row, 'secretGoal'), false);
  assert.deepEqual(view.scenarioState.recoveryCase, { x: hidden.x, y: hidden.y, carried: true, carrierTeam: 'red', lastKnown: false });
  assert.deepEqual(view.scenarioState.pendingSupport, [{ kind: 'artillery', x: 1000, y: 500, at: 5, team: 'red' }]);
  assert.equal(view.effects[0].seen, true); assert.equal(s.effects[0].seen, false);
  const after = scenarioView(s, 'blue');
  assert.equal(after.enemies.length, 0); assert.equal(after.scenarioState.recoveryCase.lastKnown, true);
  assert.deepEqual(after.scenarioState.recoveryCase, normal.scenarioState.recoveryCase);
});

test('observer recovery markers name both extraction zones and keep opposing support arrivals distinct', () => {
  const s = game({ gameType: 'recovery' }), watch = createScenarioSpectator();
  s.pendingSupport = ['blue', 'red', 'red'].map((faction, index) => ({ kind: 'artillery', faction, point: { x: 900 + index * 5, y: 800 }, at: 5 + index * .2 }));
  const view = scenarioSpectatorView(s, watch), markers = scenarioMarkers(view);
  assert.deepEqual(markers.filter(m => m.kind === 'extraction').map(m => m.label), ['BLUE EXTRACTION', 'RED EXTRACTION']);
  assert.deepEqual(markers.filter(m => m.kind === 'support').map(m => m.label), ['BLUE ARTILLERY · 5s', 'RED ARTILLERY ×2 · 6s']);
  assert.equal(new Set(markers.map(m => m.id)).size, markers.length);
  for (const changed of [{ coop: true }, { spectatorView: false }, { scenarioConfig: { ...view.scenarioConfig, playMode: 'versus' } }]) {
    assert.deepEqual(scenarioMarkers({ ...view, ...changed }).filter(m => m.kind === 'extraction').map(m => m.label), ['YOUR EXTRACTION']);
  }
});
