import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIO_AWARENESS_LIMITS as L, updateScenarioPerception, scenarioPerception,
  scenarioContactVisible, scenarioDangerAt, resetScenarioPerception } from '../public/scenario-awareness.mjs';
import { initializeTankDamage } from '../public/tank-damage.mjs';
import { createScenarioGame, stepScenario, setScenarioHumans, scenarioView } from '../public/scenario-combat.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';

function soldier(id, faction, x, y, extra = {}) {
  return { id, faction, x, y, hp: 120, maxHp: 120, alive: true, active: true, downed: false,
    role: 'rifleman', kind: 'rifleman', angle: 0, life: 0, squadId: `${faction}:main`, ...extra };
}
function fixture() {
  const blue = soldier(1, 'blue', 100, 100), red = soldier(2, 'red', 340, 100);
  const s = { time: 0, seed: 42, missionIndex: 0, scenarioConfig: { fogOfWar: true },
    world: { width: 2200, height: 1800, walls: [], streetSolids: [], structuralSolids: [], geometryRevision: 0 },
    squad: [blue, red], allies: [], vehicles: [], smokes: [], soundEvents: [] };
  return { s, blue, red };
}
function advance(s, seconds, dt = .05) {
  let stats;
  for (let i = 0; i < Math.ceil(seconds / dt); i++) { s.time += dt; stats = updateScenarioPerception(s, dt); }
  return stats;
}
function wall(s) { s.world.walls.push({ x: 210, y: 0, w: 28, h: 1200 }); s.world.geometryRevision++; }
function shot(s, at, extra = {}) { s.soundEvents.push({ id: `shot-${s.soundEvents.length}`, type: 'shot', x: at.x, y: at.y, actorId: at.id, faction: at.faction,
  time: s.time, sourceTime: s.time, weapon: 'rifle', ...extra }); }

test('a hidden enemy cannot drag its copied last-known point through cover', () => {
  const { s, blue, red } = fixture(); advance(s, .5);
  const seen = scenarioPerception(s, blue).visible[0]; assert.equal(seen.id, red.id);
  const last = { x: seen.x, y: seen.y, at: seen.lastSeenAt };
  wall(s); Object.assign(red, { x: 500, y: 300 }); advance(s, .5);
  let view = scenarioPerception(s, blue);
  assert.equal(view.visible.length, 0); assert.equal(view.target, null);
  assert.equal(view.remembered.length, 1);
  assert.deepEqual({ x: view.remembered[0].x, y: view.remembered[0].y }, { x: last.x, y: last.y });
  assert.equal(view.remembered[0].lastSeenAt, last.at);
  const confidence = view.remembered[0].confidence, uncertainty = view.remembered[0].uncertainty;
  Object.assign(red, { x: 1700, y: 900 }); advance(s, 1);
  view = scenarioPerception(s, blue);
  assert.deepEqual({ x: view.remembered[0].x, y: view.remembered[0].y }, { x: last.x, y: last.y });
  assert.ok(view.remembered[0].confidence < confidence);
  assert.ok(view.remembered[0].uncertainty > uncertainty);
  assert.equal(scenarioContactVisible(s, blue, seen), false);
});

test('unseen spawn, death, and hidden life changes never create or clear knowledge', () => {
  const { s, blue, red } = fixture(); wall(s); advance(s, .5);
  s.allies.push(soldier(20, 'red', 480, 400)); red.alive = false; red.hp = 0; advance(s, .5);
  let view = scenarioPerception(s, blue);
  assert.deepEqual(view.visible, []); assert.deepEqual(view.remembered, []); assert.deepEqual(view.hazards, []);
  red.alive = true; red.hp = 120; s.world.walls = []; s.world.geometryRevision++; advance(s, .5);
  const original = scenarioPerception(s, blue).visible.find(c => c.id === red.id);
  wall(s); advance(s, .5); red.alive = false; red.hp = 0; advance(s, .5);
  view = scenarioPerception(s, blue);
  assert.ok(view.remembered.some(c => c.id === red.id && c.x === original.x && c.y === original.y));
  assert.deepEqual(view.hazards, []);
  red.life++; Object.assign(red, { x: 1700, y: 700, alive: true, hp: 120 }); advance(s, .5);
  assert.ok(scenarioPerception(s, blue).remembered.some(c => c.id === red.id && c.x === original.x));
});

test('stale contacts expire even when their unseen enemies still exist', () => {
  const { s, blue } = fixture(); advance(s, .5); wall(s); advance(s, L.contactSeconds + .5);
  const view = scenarioPerception(s, blue);
  assert.deepEqual(view.visible, []); assert.deepEqual(view.remembered, []); assert.equal(view.target, null);
});

test('fresh smoke blocks the immediate firing gate and all later precise updates, even without display fog', () => {
  const { s, blue, red } = fixture(); s.scenarioConfig.fogOfWar = false; advance(s, .5);
  const seen = scenarioPerception(s, blue).visible[0]; assert.ok(scenarioContactVisible(s, blue, seen));
  s.smokes.push({ id: 50, x: 230, y: 100, radius: 95, ttl: 10 });
  assert.equal(scenarioContactVisible(s, blue, seen), false);
  assert.equal(scenarioPerception(s, blue).visible.length, 0);
  Object.assign(red, { x: 420, y: 100 }); advance(s, .6);
  const remembered = scenarioPerception(s, blue).remembered[0];
  assert.equal(remembered.x, seen.x); assert.equal(remembered.y, seen.y);
});

test('nearby hidden fire produces only an anonymous coarse cue, never an enemy contact or exact hazard', () => {
  const { s, blue, red } = fixture(); wall(s); red.x = 450; advance(s, .5);
  shot(s, red, { sourceActorId: red.id, sourceId: red.id, victimId: blue.id, angle: .23, targetId: blue.id }); advance(s, .45);
  const view = scenarioPerception(s, blue), cue = view.threat;
  assert.ok(cue); assert.deepEqual(view.visible, []); assert.deepEqual(view.remembered, []); assert.deepEqual(view.hazards, []);
  assert.notEqual(cue.x, red.x); assert.notEqual(cue.y, red.y);
  assert.ok(cue.uncertainty >= L.soundCell / Math.SQRT2);
  assert.deepEqual(Object.keys(cue).sort(), ['confidence', 'lastHeardAt', 'source', 'uncertainty', 'x', 'y']);
  assert.equal(scenarioDangerAt(s, blue, red), 0);
  advance(s, L.cueSeconds + .5); assert.equal(scenarioPerception(s, blue).threat, null);
});

test('inaudible distant shots and unseen victim-hit events cannot create cues or hazards', () => {
  const { s, blue, red } = fixture(); wall(s); red.x = 1800; advance(s, .4);
  shot(s, red); shot(s, { ...red, x: 350 }, { type: 'victim_hit', damage: 120, sourceId: 97 }); advance(s, .5);
  const view = scenarioPerception(s, blue);
  assert.equal(view.threat, null); assert.deepEqual(view.hazards, []); assert.deepEqual(view.remembered, []);
});

test('human sightings are shared only after a local delay and are never rebroadcast into a faction-wide feed', () => {
  const { s, blue, red } = fixture(); blue.human = true;
  const squadmate = soldier(3, 'blue', 100, 450), neighbor = soldier(4, 'blue', 100, 420, { squadId: 'blue:field:0' });
  const remote = soldier(5, 'blue', 1800, 1500);
  s.squad.push(squadmate, remote); s.allies.push(neighbor);
  s.world.walls.push({ x: 0, y: 270, w: 700, h: 24 }); s.world.geometryRevision++;
  advance(s, .6);
  assert.equal(scenarioPerception(s, squadmate).remembered.length, 0);
  assert.equal(scenarioPerception(s, neighbor).remembered.length, 0);
  advance(s, .4);
  const report = scenarioPerception(s, squadmate).remembered.find(c => c.id === red.id);
  assert.ok(report); assert.equal(report.source, 'shared'); assert.equal(report.x, red.x);
  assert.equal(scenarioPerception(s, squadmate).visible.length, 0);
  assert.equal(scenarioContactVisible(s, squadmate, report), false);
  assert.equal(scenarioPerception(s, neighbor).remembered.length, 0);
  advance(s, .65);
  assert.ok(scenarioPerception(s, neighbor).remembered.some(c => c.id === red.id));
  assert.equal(scenarioPerception(s, remote).remembered.length, 0);
});

test('a delayed contact report copies the old observation rather than the hidden enemy position', () => {
  const { s, blue, red } = fixture(); blue.human = true;
  const friend = soldier(3, 'blue', 100, 450); s.squad.push(friend);
  s.world.walls.push({ x: 0, y: 270, w: 700, h: 24 }); s.world.geometryRevision++;
  advance(s, .35); const original = scenarioPerception(s, blue).visible[0];
  wall(s); Object.assign(red, { x: 900, y: 900 }); advance(s, .8);
  const report = scenarioPerception(s, friend).remembered[0];
  assert.ok(report); assert.equal(report.x, original.x); assert.equal(report.y, original.y);
  assert.equal(report.lastSeenAt, original.lastSeenAt);
});

test('observed repeated fire builds a bounded danger cost which decays and expires', () => {
  const { s, blue, red } = fixture(); advance(s, .5);
  for (let i = 0; i < 5; i++) { shot(s, red); advance(s, .4); }
  const early = scenarioPerception(s, blue).hazards;
  assert.equal(early.length, 1); assert.ok(early[0].weight > .7);
  const p = { x: early[0].x, y: early[0].y }, cost = scenarioDangerAt(s, blue, p);
  assert.ok(cost > .7 && cost <= 3); assert.equal(scenarioDangerAt(s, blue, { x: 2000, y: 1500 }), 0);
  wall(s); s.soundEvents = []; advance(s, 15);
  assert.ok(scenarioDangerAt(s, blue, p) < cost * .6);
  advance(s, L.hazardSeconds); assert.deepEqual(scenarioPerception(s, blue).hazards, []);
});

test('casualty hazard requires a witnessed transition; an unseen casualty cannot alter route costs', () => {
  const { s, blue, red } = fixture(); advance(s, .5);
  red.downed = true; red.hp = 0; advance(s, .4);
  assert.ok(scenarioPerception(s, blue).hazards.some(h => h.weight > .7));
  assert.equal(scenarioPerception(s, blue).remembered.length, 0);
  const hidden = fixture(); advance(hidden.s, .5); wall(hidden.s); hidden.red.downed = true; hidden.red.hp = 0; advance(hidden.s, .5);
  assert.deepEqual(scenarioPerception(hidden.s, hidden.blue).hazards, []);
  assert.equal(scenarioPerception(hidden.s, hidden.blue).remembered.length, 1);
});

test('geometry changes are respected immediately and a later breach permits reacquisition', () => {
  const { s, blue, red } = fixture(); advance(s, .5); const contact = scenarioPerception(s, blue).visible[0];
  s.world.streetSolids.push({ x: 210, y: 0, w: 26, h: 1000 }); s.world.geometryRevision++;
  assert.equal(scenarioContactVisible(s, blue, contact), false); advance(s, .4);
  red.x = 420; s.world.streetSolids.splice(0, 1); s.world.geometryRevision++; advance(s, .5);
  const reacquired = scenarioPerception(s, blue).visible.find(c => c.id === red.id);
  assert.ok(reacquired); assert.equal(reacquired.x, 420);
});

test('vehicle perception respects damaged optics and gives sanitized armored contacts to infantry', () => {
  const { s, blue, red } = fixture(); red.x = 900;
  const tank = { id: 30, faction: 'blue', kind: 'tank', x: 100, y: 100, angle: 0, turretAngle: 0,
    hp: 420, active: true, wreck: false, hullLength: 94, hullWidth: 56 };
  initializeTankDamage(tank); s.vehicles.push(tank); advance(s, .6);
  assert.ok(scenarioPerception(s, tank).visible.some(c => c.id === red.id));
  tank.tankDamage.components.optics = 0;
  assert.equal(scenarioPerception(s, tank).visible.length, 0);
  advance(s, .5); assert.ok(scenarioPerception(s, tank).remembered.some(c => c.id === red.id));
  tank.faction = 'red'; tank.x = 330; red.x = 1800; advance(s, .5);
  const armor = scenarioPerception(s, blue).visible.find(c => c.id === tank.id);
  assert.ok(armor); assert.equal(armor.vehicle, true); assert.equal(armor.kind, 'tank');
  for (const key of ['hp', 'ammo', 'crew', 'tankDamage', 'targetId', 'path']) assert.equal(Object.hasOwn(armor, key), false);
});

test('an observed hull angle is a copied pose and cannot track hidden vehicle motion', () => {
  const { s, blue, red } = fixture(); red.x = 1800;
  const vehicle = { id: 31, faction: 'red', kind: 'apc', x: 340, y: 220, angle: .45,
    hp: 260, active: true, wreck: false, hullLength: 82, hullWidth: 44 };
  s.vehicles.push(vehicle); advance(s, .5);
  const seen = scenarioPerception(s, blue).visible.find(c => c.id === vehicle.id);
  assert.ok(seen); assert.equal(seen.angle, .45);
  wall(s); Object.assign(vehicle, { x: 800, y: 500, angle: 1.7 }); advance(s, .5);
  const remembered = scenarioPerception(s, blue).remembered.find(c => c.id === vehicle.id);
  assert.ok(remembered); assert.equal(remembered.angle, .45); assert.equal(remembered.x, 340); assert.equal(remembered.y, 220);
  assert.equal(scenarioContactVisible(s, blue, seen), false);
});

test('memory is private, returned records are copies, and new lives reset without resetting on control handoff', () => {
  const { s, blue } = fixture(); const fields = Object.keys(s), actorFields = Object.keys(blue); advance(s, .5);
  const first = scenarioPerception(s, blue).visible[0]; first.x = -999;
  assert.notEqual(scenarioPerception(s, blue).visible[0].x, -999);
  assert.deepEqual(Object.keys(s), fields); assert.deepEqual(Object.keys(blue), actorFields);
  assert.equal(JSON.stringify(s).includes('lastSeenAt'), false);
  wall(s); blue.human = true; advance(s, .4); assert.equal(scenarioPerception(s, blue).remembered.length, 1);
  blue.human = false; advance(s, .4); assert.equal(scenarioPerception(s, blue).remembered.length, 1);
  blue.life++; advance(s, .4); assert.equal(scenarioPerception(s, blue).remembered.length, 0);
  resetScenarioPerception(s); assert.equal(scenarioPerception(s, blue).updatedAt, null);
});

test('perception work and contact storage remain bounded with many nearby actors', () => {
  const { s, blue } = fixture();
  s.allies = Array.from({ length: 58 }, (_, i) => soldier(10 + i, i % 2 ? 'blue' : 'red', 250 + i % 6 * 20, 150 + Math.floor(i / 6) * 20,
    { squadId: `${i % 2 ? 'blue' : 'red'}:field:${Math.floor(i / 6)}` }));
  for (let i = 0; i < 40; i++) {
    s.time += 1 / 30; const stats = updateScenarioPerception(s, 1 / 30);
    assert.ok(stats.sampled <= L.scansPerStep); assert.ok(stats.observers <= L.observers);
  }
  const view = scenarioPerception(s, blue);
  assert.ok(view.visible.length > 0 && view.visible.length <= L.visible);
  assert.ok(view.visible.length + view.remembered.length <= L.contacts);
});

function handoffFixture(mode = 'sectors') {
  const s = createScenarioGame({ config: { seed: 601, mapSeed: 601, mapSize: 1800, playMode: 'versus',
    gameType: mode, alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
    dynamicEvents: false, artillery: false, airSupport: false, reinforcements: false,
    revives: false, tickets: 0, timeLimit: 300, fogOfWar: true } });
  Object.assign(s.world, { width: 1800, height: 1800, buildings: [], walls: [], streetSolids: [],
    structuralSolids: [], navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  s.objectives = [{ id: 'audit-goal', x: 1000, y: 500, radius: 120, owner: null, capture: 0, progress: 0 }];
  for (const a of s.squad) Object.assign(a, { x: a.faction === 'blue' ? 100 : 1600, y: 1300 + a.slot * 65,
    ammo: 0, reserve: 0, smokes: 0, rockets: 0, grenades: 0, frags: 0, medkits: 0, path: [], pathTimer: 0 });
  setScenarioHumans(s, s.squad.map(a => a.id));
  rebuildNavigationGrid(s);
  return s;
}
function combatSteps(s, count) { for (let i = 0; i < count; i++) stepScenario(s, {}, 1 / 30); }

test('an unseen recovery-carrier drop cannot reveal its location or redirect AI routes', () => {
  function droppedAt(drop) {
    const s = handoffFixture('recovery'), observer = s.squad[0], carrier = s.squad[4];
    Object.assign(observer, { x: 450, y: 500, ammo: 30, cooldown: 1000 });
    Object.assign(carrier, { x: 900, y: 500 });
    Object.assign(s.case, { x: carrier.x, y: carrier.y, carrierId: carrier.id });
    s.objectives[0].x = 900;
    s.world.walls = [{ x: 980, y: 100, w: 35, h: 1500 }]; s.world.geometryRevision++;
    rebuildNavigationGrid(s);
    setScenarioHumans(s, s.squad.filter(a => a !== observer).map(a => a.id));
    combatSteps(s, 18);
    const before = scenarioView(s, 'blue', observer.id);
    assert.ok(scenarioPerception(s, observer).visible.some(c => c.id === carrier.id));
    // This is the state change made by an off-screen carrier casualty. Both
    // simulations have identical observed history; only the hidden drop varies.
    Object.assign(carrier, { ...drop, alive: false, hp: 0 });
    Object.assign(s.case, { ...drop, carrierId: null });
    const view = scenarioView(s, 'blue', observer.id);
    assert.deepEqual({ x: view.objective.x, y: view.objective.y }, { x: before.objective.x, y: before.objective.y });
    if (view.scenarioState.recoveryCase) {
      assert.notDeepEqual({ x: view.scenarioState.recoveryCase.x, y: view.scenarioState.recoveryCase.y }, drop);
    }
    s.time += 7; combatSteps(s, 15);
    return { position: { x: observer.x, y: observer.y }, pathTarget: observer.pathTarget,
      objective: { x: view.objective.x, y: view.objective.y }, case: view.scenarioState.recoveryCase };
  }
  assert.deepEqual(droppedAt({ x: 1100, y: 320 }), droppedAt({ x: 1500, y: 1150 }));
});

test('a binocular user handed to AI lowers optics, retains observations, and can fire', () => {
  const s = handoffFixture(), grenadier = s.squad[1], target = s.squad[4];
  Object.assign(grenadier, { x: 300, y: 500, ammo: grenadier.magSize, observing: true });
  Object.assign(target, { x: 700, y: 500 });
  advance(s, .5);
  assert.ok(scenarioPerception(s, grenadier).visible.some(c => c.id === target.id));
  setScenarioHumans(s, s.squad.filter(a => a !== grenadier).map(a => a.id));
  assert.equal(grenadier.observing, false);
  assert.ok(scenarioPerception(s, grenadier).visible.some(c => c.id === target.id), 'controller change must not erase observed contacts');
  combatSteps(s, 150);
  assert.ok(s.teams.blue.stats.shots > 0, 'AI must not remain trapped in binocular observation');
  assert.ok(grenadier.ammo < grenadier.magSize);
});
