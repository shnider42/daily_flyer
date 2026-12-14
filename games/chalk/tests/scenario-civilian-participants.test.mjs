import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, scenarioCommand, scenarioView, setScenarioHumans } from '../public/scenario-combat.mjs';
import { createScenarioSpectator, scenarioSpectatorView, scenarioNetworkSpectatorView } from '../public/scenario-spectator.mjs';
import { initializeScenarioCivilianParticipant, getScenarioCivilianParticipant, setScenarioCivilianParticipantInput,
  releaseScenarioCivilianParticipant, scenarioCivilianParticipantView, civilianObserverSightState } from '../public/scenario-civilian-observer.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { solidContainsPoint } from '../public/terrain-geometry.mjs';
import { pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';

const config = { seed: 1642, mapSeed: 1642, mapSize: 1800, mapType: 'rural', playMode: 'versus',
  aiFill: true, alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
  dynamicEvents: false, reinforcements: false, artillery: false, airSupport: false,
  gameType: 'sectors', timeLimit: 600, scoreLimit: 300, tickets: 2, fogOfWar: true };
const game = extra => createScenarioGame({ config: { ...config, ...extra } });
function clearMap(s) {
  Object.assign(s.world, { buildings: [], walls: [], streetSolids: [], structuralSolids: [],
    navigationSolids: [], props: [], terrain: [] });
  s.world.geometryRevision++;
  for (const [i, a] of s.squad.entries()) Object.assign(a, {
    x: a.faction === 'blue' ? 60 : s.world.width - 60, y: 1000 + (i % 4) * 50,
    ammo: 0, reserve: 0, grenades: 0, rockets: 0, frags: 0, flashbangs: 0,
  });
  rebuildNavigationGrid(s);
}

const own = (s, id) => initializeScenarioCivilianParticipant(s, `participant-${id}`);
const input = (s, id, value = {}) => setScenarioCivilianParticipantInput(s, `participant-${id}`, value);
const view = (s, id) => scenarioCivilianParticipantView(s, `participant-${id}`);

test('eight civilian participants get distinct safe native bodies even with the NPC population disabled', () => {
  for (const mapType of ['rural', 'urban', 'industrial', 'river']) {
    const s = game({ mapType }), baseline = game({ mapType }), rng = s.rngState;
    setScenarioHumans(s, [s.squad[0].id, s.squad[4].id]);
    const humans = [...s.humanIds], civilians = Array.from({ length: 8 }, (_, i) => own(s, i));
    assert.ok(civilians.every(Boolean), mapType);
    assert.equal(new Set(civilians.map(a => a.id)).size, 8);
    assert.equal(s.civilians.length, 8); assert.equal(s.squad.length, 8);
    assert.equal(own(s, 0), civilians[0]); assert.equal(own(s, 8), null, 'authority body cap is bounded');
    assert.deepEqual(s.humanIds, humans); assert.equal(s.rngState, rng);
    const repeats = Array.from({ length: 8 }, (_, i) => own(baseline, i));
    for (const [i, a] of civilians.entries()) {
      assert.equal(a.team, 'civilian'); assert.equal(a.faction, undefined);
      assert.equal(s.squad.some(b => b.id === a.id), false);
      assert.ok(!getMovementSolids(s.world).some(w => solidContainsPoint(w, a, a.radius)), mapType);
      assert.ok(!pointBlockedByVehicle(s, a.x, a.y, a.radius));
      assert.ok(civilians.every(b => a === b || Math.hypot(a.x - b.x, a.y - b.y) >= 29.99));
      assert.deepEqual([a.id, a.x, a.y], [repeats[i].id, repeats[i].x, repeats[i].y]);
    }
  }
});

test('civilian assignments reuse different existing residents and never exist in public display data', () => {
  const s = game({ civilians: true, civilianCount: 8 }), count = s.civilians.length, nextId = s.nextId;
  const owned = Array.from({ length: 8 }, (_, i) => own(s, i));
  assert.equal(new Set(owned.map(a => a.id)).size, 8);
  assert.equal(s.civilians.length, count); assert.equal(s.nextId, nextId);
  const projection = scenarioNetworkSpectatorView(s);
  assert.equal(initializeScenarioCivilianParticipant(projection, 'untrusted'), null);
  assert.equal(scenarioCivilianParticipantView(projection, 'participant-0'), null);
  assert.equal(input(s, 'unassigned', { moveX: 1 }), false);
  assert.equal(initializeScenarioCivilianParticipant(game({ playMode: 'solo' }), 'untrusted'), null);
  assert.equal(JSON.stringify(projection).includes('participant-0'), false);
});

test('four civilians move independently alongside two combatants per side and neutral frames stop all civilian AI', () => {
  const s = game(); clearMap(s);
  setScenarioHumans(s, [s.squad[0].id, s.squad[1].id, s.squad[4].id, s.squad[5].id]);
  const people = Array.from({ length: 4 }, (_, i) => own(s, i));
  const starts = people.map((a, i) => ({ x: 400 + i * 200, y: 300 }));
  people.forEach((a, i) => Object.assign(a, starts[i], { panicked: 10, shelter: { x: 1500, y: 500 } }));
  const movement = [{ moveX: 1 }, { moveX: -1 }, { moveY: 1 }, { moveY: -1, sprint: true }];
  movement.forEach((value, i) => assert.equal(input(s, i, { ...value, actorId: people[(i + 1) % 4].id,
    fire: true, interact: true, frag: true, reload: true, aimX: 0, aimY: 0 }), true));
  const orders = structuredClone(Object.fromEntries(Object.entries(s.teams).map(([k, v]) => [k, v.order])));
  stepScenario(s, {}, 1 / 30);
  const delta = (a, i) => ({ x: a.x - starts[i].x, y: a.y - starts[i].y });
  assert.ok(Math.abs(delta(people[0], 0).x - 112 / 30) < 1e-8);
  assert.ok(Math.abs(delta(people[1], 1).x + 112 / 30) < 1e-8);
  assert.ok(Math.abs(delta(people[2], 2).y - 112 / 30) < 1e-8);
  assert.ok(Math.abs(delta(people[3], 3).y + 166 / 30) < 1e-8);
  assert.ok(people.every(a => a.ammo === undefined && a.frags === undefined));
  assert.equal(s.bullets.length, 0); assert.equal(s.grenades.length, 0);
  assert.deepEqual(Object.fromEntries(Object.entries(s.teams).map(([k, v]) => [k, v.order])), orders);
  for (const a of people) for (const command of [{ type: 'order', order: 'hold' },
    { type: 'callin', kind: 'artillery', point: a }, { type: 'tactical_ping', point: a }]) {
    assert.equal(scenarioCommand(s, a.id, command).ok, false);
  }
  const positions = people.map(a => [a.x, a.y]);
  stepScenario(s, {}, 1 / 30);
  assert.deepEqual(people.map(a => [a.x, a.y]), positions, 'samples are consumed; panic AI cannot take reserved bodies');
  people.forEach((a, i) => { input(s, i, { moveX: 1 }); input(s, i, {}); });
  stepScenario(s, {}, 1 / 30);
  assert.deepEqual(people.map(a => [a.x, a.y]), positions, 'neutral/disconnect input clears pending movement');
});

test('each civilian has personal sight, hearing and flash effects without military or other-civilian knowledge', () => {
  const s = game({ fogOfWar: false }); clearMap(s);
  const left = own(s, 0), right = own(s, 1);
  Object.assign(left, { x: 400, y: 300 }); Object.assign(right, { x: 1200, y: 300 });
  s.world.walls = [{ id: 'barrier', x: 850, y: 0, w: 30, h: s.world.height }]; s.world.geometryRevision++;
  const leftSoldier = s.squad[4], rightSoldier = s.squad[0];
  Object.assign(leftSoldier, { x: 430, y: 300 }); Object.assign(rightSoldier, { x: 1210, y: 300 });
  setScenarioHumans(s, [leftSoldier.id, rightSoldier.id]);
  s.vehicleRecon = { version: 1, flares: [{ faction: 'blue', x: 1200, y: 300, radius: 300, expiresAt: 100, contacts: [] }] };
  s.time = 5;
  s.soundEvents = [leftSoldier, rightSoldier].map((a, i) => ({ id: 9000 + i, type: 'reload_start',
    x: a.x, y: a.y, actorId: a.id, faction: a.faction, time: 5, sourceTime: 5 }));
  s.pendingSupport = [{ kind: 'artillery', faction: 'blue', owner: rightSoldier.id, point: rightSoldier, at: 9 }];
  s.pings = [{ x: 1200, y: 300, faction: 'blue', expiresAt: 10 }];
  const before = JSON.stringify(s), a = view(s, 0), b = view(s, 1);
  assert.equal(a.playerId, left.id); assert.equal(b.playerId, right.id);
  assert.equal(a.role, 'civilian'); assert.equal(a.participantRole, 'civilian');
  assert.equal(a.coop, true); assert.equal(a.networkObserver, true); assert.equal(a.scenarioConfig.team, null);
  assert.equal(a.civilianObserver.id, left.id); assert.equal(b.civilianObserver.id, right.id);
  assert.ok(a.enemies.some(actor => actor.id === leftSoldier.id));
  assert.equal(a.squad.some(actor => actor.id === rightSoldier.id), false, 'Blue flare cannot lend military visibility');
  assert.equal(a.civilians.some(actor => actor.id === right.id), false);
  assert.ok(b.squad.some(actor => actor.id === rightSoldier.id));
  assert.equal(b.enemies.some(actor => actor.id === leftSoldier.id), false);
  assert.deepEqual(a.soundEvents.map(e => e.id), [9000]); assert.deepEqual(b.soundEvents.map(e => e.id), [9001]);
  for (const projected of [a, b]) {
    assert.deepEqual(projected.radio, []); assert.deepEqual(projected.pings, []);
    assert.deepEqual(projected.scenarioState.scores, {}); assert.deepEqual(projected.scenarioState.pendingSupport, []);
    assert.equal(projected.spectatorOmniscient, false); assert.deepEqual(projected.spectatorRoster, []);
  }
  const leftSight = civilianObserverSightState(s, left), rightSight = civilianObserverSightState(s, right);
  assert.notEqual(leftSight, rightSight); assert.equal(civilianObserverSightState(s, left), leftSight);
  assert.equal(squadCanSeePoint(leftSight, rightSoldier), false); assert.equal(squadCanSeePoint(rightSight, rightSoldier), true);
  a.civilianObserver.x = 0; a.enemies[0].x = 0;
  assert.equal(JSON.stringify(s), before, 'public mutation cannot alter authority or another participant');
  Object.assign(left, { flashStartedAt: s.time, flashUntil: s.time + 3, flashStrength: 1 });
  assert.equal(view(s, 0).enemies.some(actor => actor.id === leftSoldier.id), false);
  assert.equal(view(s, 1).squad.some(actor => actor.id === rightSoldier.id), true);
});

test('death and removal end only that civilian life while other participants and the battle continue', () => {
  const s = game(); clearMap(s); const a = own(s, 0), b = own(s, 1), tickets = [s.teams.blue.tickets, s.teams.red.tickets];
  Object.assign(a, { x: 400, y: 300, hp: 0, downed: true, bleed: 0, bleedDuration: 24 });
  assert.equal(getScenarioCivilianParticipant(s, 'participant-0'), a);
  assert.equal(view(s, 0).civilianObserver.downed, true);
  input(s, 0, { moveX: 1, sprint: true }); stepScenario(s, {}, 1 / 30); assert.equal(a.x, 400);
  a.bleed = 23.99; const before = s.time; stepScenario(s, {}, 1 / 30);
  assert.equal(a.alive, false); assert.equal(view(s, 0), null); assert.equal(own(s, 0), null);
  assert.equal(getScenarioCivilianParticipant(s, 'participant-0', { includeLost: true }), a);
  assert.equal(input(s, 0, { moveX: 1 }), false);
  assert.ok(view(s, 1)); assert.equal(getScenarioCivilianParticipant(s, 'participant-1'), b);
  assert.equal(s.status, 'playing'); assert.ok(s.time > before);
  assert.deepEqual([s.teams.blue.tickets, s.teams.red.tickets], tickets);
  const spectator = scenarioNetworkSpectatorView(s);
  assert.equal(spectator.participantRole, 'spectator'); assert.equal(spectator.playerId, null);
  assert.equal(spectator.spectatorRoster.find(row => row.id === a.id).followable, false);
  assert.equal(spectator.spectatorRoster.find(row => row.id === b.id).followable, true);
  a.alive = true; a.hp = 45;
  assert.equal(getScenarioCivilianParticipant(s, 'participant-0'), null, 'an ended assignment never silently revives');
  s.civilians = s.civilians.filter(actor => actor !== b);
  assert.equal(view(s, 1), null); assert.equal(own(s, 1), null, 'removal cannot claim a different resident');
});

test('lobby releases allow safe reassignment and fresh matches restore new civilian lives', () => {
  const s = game(); const a = own(s, 0), b = own(s, 1);
  assert.equal(releaseScenarioCivilianParticipant(s, 'participant-0'), true);
  assert.equal(getScenarioCivilianParticipant(s, 'participant-0'), null); assert.equal(a.civilianObserver, undefined);
  assert.equal(input(s, 0, { moveX: 1 }), false);
  const returned = own(s, 0); assert.ok(returned); assert.notEqual(returned.id, b.id);
  returned.alive = false; assert.equal(own(s, 0), null);
  const fresh = game(); assert.ok(own(fresh, 0));
});

test('explicit network spectator projection is public and omniscient without changing ordinary team visibility or local guards', () => {
  const s = game(); clearMap(s); const civilian = own(s, 0);
  s.world.walls = [{ id: 'barrier', x: 850, y: 0, w: 30, h: s.world.height }]; s.world.geometryRevision++;
  setScenarioHumans(s, [s.squad[0].id, s.squad[4].id]);
  s.reservedHumanIds = [...s.humanIds];
  const normal = scenarioView(s, 'blue'), before = JSON.stringify(s), observed = scenarioNetworkSpectatorView(s);
  assert.equal(normal.enemies.length, 0); assert.ok(observed.enemies.length >= 4);
  assert.equal(observed.coop, true); assert.equal(observed.networkObserver, true);
  assert.equal(observed.role, 'spectator'); assert.equal(observed.participantRole, 'spectator');
  assert.equal(observed.playerId, null); assert.equal(observed.spectatorView, true); assert.equal(observed.spectatorOmniscient, true);
  assert.equal(observed.spectatorState.speed, 1); assert.equal(observed.spectatorState.battlePaused, false);
  assert.equal(observed.civilianObserverView, false); assert.equal(observed.civilianObserver, null);
  assert.equal(observed.spectatorRoster.find(row => row.id === civilian.id).team, 'civilian');
  assert.ok(observed.spectatorSummary.teams.blue.standing > 0);
  assert.equal(scenarioSpectatorView(s, createScenarioSpectator()), null, 'local mode did not gain online access');
  assert.equal(scenarioNetworkSpectatorView(observed), null, 'display projections are not simulation authority');
  for (const row of observed.spectatorRoster) for (const key of ['path', 'target', 'contacts', 'human']) assert.equal(Object.hasOwn(row, key), false);
  assert.equal(JSON.stringify(s), before);
  assert.equal(scenarioView(s, 'blue').enemies.length, 0);
});
