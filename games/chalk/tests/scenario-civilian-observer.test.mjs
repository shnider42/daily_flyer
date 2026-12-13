import test from 'node:test';
import assert from 'node:assert/strict';
import { createScenarioGame, stepScenario, scenarioCommand, scenarioView, setScenarioHumans } from '../public/scenario-combat.mjs';
import { createScenarioSpectator, scenarioSpectatorView } from '../public/scenario-spectator.mjs';
import { initializeScenarioCivilianObserver, getScenarioCivilianObserver, setScenarioCivilianInput,
  civilianObserverSightState, scenarioCivilianObserverView } from '../public/scenario-civilian-observer.mjs';
import { rebuildNavigationGrid } from '../public/sim.mjs';
import { getMovementSolids } from '../public/building-geometry.mjs';
import { solidContainsPoint } from '../public/terrain-geometry.mjs';
import { pointBlockedByVehicle } from '../public/armored-vehicles.mjs';
import { squadCanSeePoint } from '../public/visibility.mjs';
import { Renderer } from '../public/renderer.mjs';

const config = { seed: 1642, mapSeed: 1642, mapSize: 1800, mapType: 'rural', playMode: 'spectate',
  observerMode: 'civilian', alliedSquads: 0, enemySquads: 0, vehicles: false, civilians: false,
  dynamicEvents: false, reinforcements: false, artillery: false, airSupport: false,
  gameType: 'sectors', timeLimit: 600, scoreLimit: 300, tickets: 2, fogOfWar: true };
const game = extra => createScenarioGame({ config: { ...config, ...extra } });
const viewOf = s => scenarioCivilianObserverView(s, scenarioSpectatorView(s, createScenarioSpectator()));
const step = (s, input = {}) => { setScenarioCivilianInput(s, input); stepScenario(s, {}, 1 / 30); };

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

test('civilian mode creates one deterministic native body even with the civilian population off', () => {
  for (const mapType of ['rural', 'urban', 'industrial', 'river']) {
    const s = game({ mapType }), other = game({ mapType }), rng = s.rngState,
      orders = structuredClone(Object.fromEntries(Object.entries(s.teams).map(([k, v]) => [k, v.order]))),
      playerId = s.playerId, ids = s.squad.map(a => a.id), observer = initializeScenarioCivilianObserver(s),
      again = initializeScenarioCivilianObserver(other);
    assert.ok(observer); assert.equal(observer.team, 'civilian'); assert.equal(observer.kind, 'civilian');
    assert.deepEqual({ x: observer.x, y: observer.y, id: observer.id }, { x: again.x, y: again.y, id: again.id });
    assert.equal(s.civilians.length, 1); assert.equal(initializeScenarioCivilianObserver(s), observer);
    assert.equal(s.rngState, rng); assert.equal(s.playerId, playerId); assert.deepEqual(s.squad.map(a => a.id), ids);
    assert.deepEqual(s.humanIds, []); assert.deepEqual(s.reservedHumanIds, []);
    assert.ok(s.squad.every(a => !a.human)); assert.equal(observer.faction, undefined);
    assert.ok(!pointBlockedByVehicle(s, observer.x, observer.y, observer.radius));
    assert.ok(!getMovementSolids(s.world).some(w => solidContainsPoint(w, observer, observer.radius)));
    assert.deepEqual(Object.fromEntries(Object.entries(s.teams).map(([k, v]) => [k, v.order])), orders);
  }
});

test('a fallback civilian can inhabit a dry bank inside the river polygon bounding box', () => {
  const river = { x: 300, y: 150, w: 500, h: 400,
    points: [{ x: 300, y: 150 }, { x: 400, y: 150 }, { x: 800, y: 550 }, { x: 700, y: 550 }] };
  const s = { scenario: true, scenarioConfig: { playMode: 'spectate', observerMode: 'civilian' },
    seed: 3, status: 'playing', nextId: 0, squad: [], allies: [], civilians: [], vehicles: [],
    humanIds: [], reservedHumanIds: [], teams: { blue: {}, red: {} }, spawns: { blue: [], red: [] },
    world: { width: 900, height: 600, walls: [], navigationSolids: [river] } };
  const observer = initializeScenarioCivilianObserver(s);
  assert.ok(observer);
  assert.equal(observer.x, 450); assert.ok(Math.abs(observer.y - 408) < 1e-8, 'the preferred dry point does not need an artificial detour');
  assert.equal(solidContainsPoint(river, observer, observer.radius), false);
});

test('existing civilian selection reuses a living actor without inventing a squad or changing randomness', () => {
  const s = game({ civilians: true, civilianCount: 6 }), count = s.civilians.length,
    nextId = s.nextId, rng = s.rngState, actor = initializeScenarioCivilianObserver(s);
  assert.ok(s.civilians.includes(actor)); assert.equal(s.civilians.length, count);
  assert.equal(s.nextId, nextId); assert.equal(s.rngState, rng);
  assert.equal(s.squad.some(a => a.id === actor.id), false);
  assert.equal(scenarioCommand(s, actor.id, { type: 'callin', kind: 'artillery', point: actor }).ok, false);
  assert.equal(scenarioCommand(s, actor.id, { type: 'order', order: 'move', point: actor }).ok, false);
  setScenarioHumans(s, [actor.id]); assert.deepEqual(s.humanIds, []);
});

test('player, online and occupied computer modes cannot opt into civilian authority or projection', () => {
  for (const playMode of ['solo', 'coop', 'versus']) {
    const s = game({ playMode });
    // Even an injected display flag cannot turn a player or network state into a local source.
    s.scenarioConfig.observerMode = 'civilian'; s.civilianObserverView = true;
    assert.equal(initializeScenarioCivilianObserver(s), null); assert.equal(setScenarioCivilianInput(s, { moveX: 1 }), false);
    assert.equal(scenarioCivilianObserverView(s, { scenario: true, spectatorOmniscient: true }), null);
  }
  for (const claim of [s => { s.humanIds = [s.squad[0].id]; }, s => { s.reservedHumanIds = [s.squad[0].id]; }, s => { s.squad[0].human = true; }]) {
    const s = game(); claim(s); assert.equal(initializeScenarioCivilianObserver(s), null);
  }
  const s = game(), observer = initializeScenarioCivilianObserver(s); assert.ok(observer);
  assert.equal(initializeScenarioCivilianObserver(scenarioSpectatorView(s, createScenarioSpectator())), null,
    'display data is not an authoritative simulation source');
  setScenarioHumans(s, [s.squad[0].id]); assert.equal(getScenarioCivilianObserver(s), null);
  setScenarioHumans(s, []); assert.equal(initializeScenarioCivilianObserver(s), null, 'ownership changes cannot silently grant another life');
});

test('movement is normalized, sprint is faster, and unsupported actions cannot arm or command the civilian', () => {
  const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s);
  Object.assign(a, { x: 500, y: 300, shelter: { x: 1200, y: 900 }, panicked: 10 });
  const orders = JSON.stringify(s.teams), shots = s.stats.shots;
  step(s, { moveX: 99, moveY: 99, fire: true, frag: true, reload: true, interact: true,
    command: { type: 'order', order: 'move' }, aimX: 0, aimY: 0 });
  const walked = Math.hypot(a.x - 500, a.y - 300);
  assert.ok(walked > 3.7 && walked < 3.8, `bounded normal speed: ${walked}`);
  assert.equal(a.angle, Math.PI / 4); assert.equal(a.ammo, undefined); assert.equal(a.frags, undefined);
  assert.equal(s.stats.shots, shots); assert.deepEqual(s.humanIds, []);
  assert.deepEqual(Object.fromEntries(Object.entries(s.teams).map(([k, v]) => [k, v.order])),
    Object.fromEntries(Object.entries(JSON.parse(orders)).map(([k, v]) => [k, v.order])));
  Object.assign(a, { x: 500, y: 300 }); step(s, { moveX: 1, moveY: 0, sprint: true });
  assert.ok(a.x - 500 > walked + 1.7); assert.equal(a.y, 300);
  const held = { x: a.x, y: a.y }; stepScenario(s, {}, 1 / 30);
  assert.deepEqual({ x: a.x, y: a.y }, held, 'a movement sample is consumed, not latched forever');
  step(s, { moveX: Infinity, moveY: NaN, sprint: 'true' });
  assert.deepEqual({ x: a.x, y: a.y }, held);
});

test('civilian movement uses real walls, water, vehicle hulls and map bounds', () => {
  const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s);
  Object.assign(a, { x: 250, y: 300 });
  s.world.walls = [{ id: 'wall', x: 280, y: 150, w: 12, h: 500 }]; s.world.geometryRevision++;
  for (let tick = 0; tick < 30; tick++) step(s, { moveX: 1, sprint: true });
  assert.ok(a.x <= 280 - a.radius); assert.equal(a.y, 300);
  s.world.walls = []; s.world.navigationSolids = [{ id: 'water', x: 280, y: 150, w: 80, h: 500 }]; s.world.geometryRevision++;
  for (let tick = 0; tick < 12; tick++) step(s, { moveX: 1, sprint: true });
  assert.ok(a.x <= 280 - a.radius);
  s.world.navigationSolids = []; s.world.geometryRevision++;
  a.x = 240;
  s.vehicles = [{ id: 999, kind: 'tank', x: 320, y: 300, angle: 0, hullLength: 94, hullWidth: 56,
    wreck: true, collidable: true, active: false, hp: 0, crew: { driver: null, gunner: null } }];
  for (let tick = 0; tick < 12; tick++) step(s, { moveX: 1, sprint: true });
  assert.equal(pointBlockedByVehicle(s, a.x, a.y, a.radius), false); assert.ok(a.x < 273);
  s.vehicles = []; Object.assign(a, { x: 15, y: 15 });
  for (let tick = 0; tick < 12; tick++) step(s, { moveX: -1, moveY: -1, sprint: true });
  assert.ok(a.x >= a.radius && a.y >= a.radius);
});

test('downed and dragged civilians cannot move, while their conscious personal sight persists', () => {
  const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s);
  Object.assign(a, { x: 500, y: 300, downed: true, hp: 0, bleed: 1, bleedDuration: 24 });
  step(s, { moveX: 1, sprint: true }); assert.equal(a.x, 500); assert.equal(a.moving, false);
  assert.equal(getScenarioCivilianObserver(s), a);
  const sight = civilianObserverSightState(s, a);
  assert.equal(sight, civilianObserverSightState(s, a)); assert.equal(sight.squad[0].downed, false);
  assert.equal(a.downed, true); assert.equal(squadCanSeePoint(sight, { x: 600, y: 300 }), true);
  Object.assign(a, { flashUntil: s.time + 2.5, flashStartedAt: s.time, flashStrength: 1 });
  assert.equal(squadCanSeePoint(civilianObserverSightState(s, a), { x: 600, y: 300 }), false);
  a.flashUntil = 0; a.downed = false; a.draggedById = s.squad[0].id;
  step(s, { moveX: -1 }); assert.equal(a.x, 500); assert.equal(a.moving, false);
});

test('personal projection ignores team eyes, global fog toggles and remote tactical metadata', () => {
  const s = game({ fogOfWar: false }); clearMap(s); const a = initializeScenarioCivilianObserver(s);
  Object.assign(a, { x: 400, y: 300 });
  s.world.walls = [{ id: 'barrier', x: 600, y: 0, w: 30, h: s.world.height }]; s.world.geometryRevision++;
  const hiddenBlue = s.squad[0], hiddenRed = s.squad[4], localRed = s.squad[5];
  Object.assign(hiddenBlue, { x: 800, y: 300 }); Object.assign(hiddenRed, { x: 850, y: 300 });
  Object.assign(localRed, { x: 500, y: 300, tactic: 'cover', path: [{ x: 300, y: 500 }] });
  s.pendingSupport = [{ kind: 'artillery', faction: 'blue', owner: hiddenBlue.id, point: { x: 850, y: 300 }, at: 5 }];
  s.pings = [{ x: 850, y: 300, faction: 'blue', expiresAt: 10 }];
  s.effects = [{ type: 'blood', x: 850, y: 300, ttl: 1, actorId: hiddenRed.id }];
  s.bullets = [{ id: 990, x: 500, y: 300, faction: 'red', owner: hiddenRed.id, originX: 850, originY: 300 }];
  const sourceBefore = JSON.stringify(s), view = viewOf(s);
  assert.equal(view.civilianObserver.id, a.id); assert.equal(view.civilianObserverView, true);
  assert.equal(view.spectatorOmniscient, false); assert.equal(view.spectatorView, false); assert.equal(view.cleanView, true);
  assert.equal(view.scenarioConfig.fogOfWar, true); assert.equal(s.scenarioConfig.fogOfWar, false);
  assert.equal(view.squad.some(b => b.id === hiddenBlue.id), false);
  assert.equal(view.enemies.some(b => b.id === hiddenRed.id), false); assert.ok(view.enemies.some(b => b.id === localRed.id));
  assert.ok(!Object.hasOwn(view.enemies.find(b => b.id === localRed.id), 'tactic'));
  assert.equal(view.effects.length, 0); assert.equal(view.bullets.length, 1);
  assert.equal(view.bullets[0].owner, undefined); assert.equal(view.bullets[0].originX, undefined);
  assert.deepEqual(view.pings, []); assert.deepEqual(view.radio, []); assert.deepEqual(view.scenarioState.pendingSupport, []);
  assert.deepEqual(view.spectatorRoster, []); assert.equal(view.spectatorSummary, null); assert.equal(view.scenarioInteraction, null);
  view.civilianObserver.hp = -1; view.enemies[0].x += 999;
  assert.equal(JSON.stringify(s), sourceBefore, 'projection and returned display objects do not mutate the battle');
  const normal = scenarioView(s, 'blue'); assert.equal(normal.civilianObserverView, undefined);
});

test('night range, fresh smoke and blindness gate both projected contacts and the shared sight helper', () => {
  const s = game({ timeOfDay: 'night', fogOfWar: false }); clearMap(s); const a = initializeScenarioCivilianObserver(s), enemy = s.squad[4];
  Object.assign(a, { x: 400, y: 300 }); Object.assign(enemy, { x: 800, y: 300 });
  assert.equal(viewOf(s).enemies.some(b => b.id === enemy.id), false, 'night has no borrowed squad optics');
  enemy.x = 750; assert.equal(viewOf(s).enemies.some(b => b.id === enemy.id), true);
  s.smokes = [{ id: 900, x: 580, y: 300, radius: 110, ttl: 12 }];
  const smoked = viewOf(s); assert.equal(smoked.enemies.some(b => b.id === enemy.id), false);
  assert.equal(smoked.smokes.length, 1, 'visible smoke rim survives even when its center is hidden');
  assert.equal(squadCanSeePoint(civilianObserverSightState(smoked), enemy), false);
  s.smokes = []; Object.assign(a, { flashUntil: s.time + 2.5, flashStartedAt: s.time, flashStrength: 1 });
  assert.equal(viewOf(s).enemies.some(b => b.id === enemy.id), false);
});

test('a real flashbang blinds a nearby civilian, ages out, and cannot expose someone through a solid wall', () => {
  for (const blocked of [false, true]) {
    const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s);
    Object.assign(a, { x: 400, y: 300 });
    if (blocked) { s.world.walls = [{ id: 'flash-cover', x: 420, y: 200, w: 12, h: 200 }]; s.world.geometryRevision++; }
    const observedPoint = { x: 400, y: 450 };
    assert.equal(squadCanSeePoint(civilianObserverSightState(viewOf(s)), observedPoint), true);
    s.grenades.push({ id: ++s.nextId, weapon: 'flashbang', faction: 'red', owner: s.squad[4].id,
      x: 440, y: 300, startX: 440, startY: 300, targetX: 440, targetY: 300,
      progress: 1, duration: 1, fuseUntil: s.time });
    step(s); const flashed = viewOf(s);
    assert.equal(s.grenades.length, 0); assert.equal(a.hp, a.maxHp);
    assert.equal(squadCanSeePoint(civilianObserverSightState(flashed), observedPoint), blocked);
    if (!blocked) {
      assert.ok(a.flashStrength > .8); assert.equal(flashed.civilianObserver.flashStartedAt, s.time);
      assert.equal(flashed.civilianObserver.flashStrength, a.flashStrength);
      for (let tick = 0; tick < 80; tick++) step(s);
      assert.ok(s.time > a.flashUntil);
      assert.equal(squadCanSeePoint(civilianObserverSightState(viewOf(s)), observedPoint), true);
    } else assert.equal(a.flashStartedAt, undefined);
  }
});

test('civilian hearing uses local audible reports without hidden identities, exact tracks or squad radio', () => {
  const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s), hidden = s.squad[4];
  Object.assign(a, { x: 400, y: 300 }); Object.assign(hidden, { x: 850, y: 300 });
  s.world.walls = [{ id: 'barrier', x: 600, y: 0, w: 30, h: s.world.height }]; s.world.geometryRevision++;
  s.soundEvents = [
    { id: 900, type: 'shot', x: 851, y: 305, time: 0, sourceTime: 0, actorId: hidden.id, sourceId: hidden.id, faction: 'red', weapon: 'rifle' },
    { id: 901, type: 'reload_start', x: 851, y: 305, time: 0, actorId: hidden.id, faction: 'red' },
    { id: 902, type: 'victim_hit', x: a.x, y: a.y, time: 0, actorId: a.id, sourceId: hidden.id, damage: 5 },
    { id: 903, type: 'near_pass', x: a.x, y: a.y, time: 0, actorId: hidden.id, victimId: s.squad[0].id, speedMps: 840, missDistance: 10 },
    { id: 904, type: 'shot', x: 9000, y: 300, time: 0, actorId: hidden.id },
  ];
  const view = viewOf(s), shot = view.soundEvents.find(e => e.id === 900);
  assert.ok(shot?.coarse); assert.equal(shot.x, 800); assert.equal(shot.y, 320);
  for (const key of ['actorId', 'sourceId', 'sourceActorId', 'faction', 'targetId']) assert.equal(shot[key], undefined, key);
  assert.equal(view.enemies.some(b => b.id === hidden.id), false);
  assert.deepEqual(view.soundEvents.map(e => e.id), [900, 902]);
  const hit = view.soundEvents.find(e => e.id === 902); assert.equal(hit.actorId, a.id); assert.equal(hit.sourceId, undefined);
});

test('real personal and team projections never turn coarse heard cells into visible shots, impacts or explosions', () => {
  for (const personal of [true, false]) {
    const s = game(); clearMap(s); const civilian = initializeScenarioCivilianObserver(s);
    Object.assign(civilian, { x: 400, y: 300 });
    for (const actor of s.squad.filter(a => a.faction === 'blue')) Object.assign(actor, { x: 400, y: 300 });
    const source = s.squad.find(a => a.faction === 'red'); Object.assign(source, { x: 551, y: 305 });
    s.world.walls = [{ id: 'hearing-wall', x: 500, y: 0, w: 10, h: s.world.height }]; s.world.geometryRevision++;
    s.time = 10;
    const events = (firstId, x, y) => ['shot', 'impact', 'victim_hit', 'explosion'].map((type, i) => ({
      id: firstId + i, type, x, y, time: s.time, sourceTime: s.time, faction: 'red',
      actorId: source.id, victimId: type === 'victim_hit' ? source.id : undefined,
      weapon: type === 'explosion' ? 'grenade' : 'rifle', angle: 0, damage: 12, cause: 'bullet', material: 'concrete' }));
    s.soundEvents = events(990001, 551, 305);
    const project = () => personal ? viewOf(s) : scenarioView(s, 'blue'), hidden = project();
    assert.ok(hidden.soundEvents.length >= 2);
    assert.ok(hidden.soundEvents.every(event => event.coarse === true && event.x === 480 && event.y === 320));
    assert.equal(hidden.enemies.some(a => a.id === source.id), false);
    const sight = personal ? civilianObserverSightState(hidden) : hidden;
    assert.equal(squadCanSeePoint(sight, { x: 480, y: 320 }), true, 'the rounded heard cell lies on the visible side of the wall');
    const methods = { measureText: text => ({ width: String(text).length * 6 }) },
      ctx = new Proxy(methods, { get: (target, key) => key in target ? target[key] : (() => {}) }),
      renderer = new Renderer({ clientWidth: 1200, clientHeight: 900, width: 0, height: 0, getContext: () => ctx });
    renderer.resize(1200, 900, 1); renderer.camera = { x: 400, y: 300, zoom: 1 };
    const update = projected => {
      renderer.updateMuzzleFlashes(projected, { time: s.time });
      renderer.updateGunplay(projected, { time: s.time }); renderer.updateBlasts(projected, { time: s.time });
    };
    const heard = structuredClone(hidden.soundEvents); update(hidden);
    assert.equal(renderer.muzzleFlashes.length, 0); assert.equal(renderer.gunplay.remnants.length, 0);
    assert.equal(renderer.gunplay.shots.size, 0); assert.equal(renderer.gunplay.hits.size, 0);
    assert.equal(renderer.blasts.active.length, 0);
    assert.deepEqual(hidden.soundEvents, heard, 'visual filtering leaves every audible event intact');
    Object.assign(source, { x: 450, y: 300 }); s.time += .03;
    s.soundEvents.push(...events(990005, 450, 300)); const visible = project(); update(visible);
    assert.ok(visible.enemies.some(a => a.id === source.id));
    assert.equal(renderer.muzzleFlashes.length, 1);
    assert.equal(renderer.gunplay.remnants.length, 2); assert.equal(renderer.gunplay.shots.size, 1);
    assert.equal(renderer.gunplay.hits.size, 1); assert.equal(renderer.blasts.active.length, 1);
  }
});

test('a civilian death returns observer control without ending battle, spending tickets or respawning', () => {
  const s = game(); clearMap(s); const a = initializeScenarioCivilianObserver(s), watch = createScenarioSpectator(),
    tickets = [s.teams.blue.tickets, s.teams.red.tickets];
  a.alive = false; a.downed = false; a.hp = 0; a.deathTime = s.time;
  assert.equal(getScenarioCivilianObserver(s), null); assert.equal(viewOf(s), null);
  const omni = scenarioSpectatorView(s, watch); assert.equal(omni.spectatorOmniscient, true);
  const before = s.time; stepScenario(s, {}, 1 / 30);
  assert.ok(s.time > before); assert.equal(s.status, 'playing'); assert.equal(s.winner, null);
  assert.deepEqual([s.teams.blue.tickets, s.teams.red.tickets], tickets);
  assert.equal(a.respawnAt, undefined); assert.equal(initializeScenarioCivilianObserver(s), null);
  assert.equal(setScenarioCivilianInput(s, { moveX: 1, fire: true }), false); assert.equal(s.civilians.length, 1);
});

test('real incoming bullets wound the unarmed observer and central bleedout returns to the ongoing battle', () => {
  const s = game({ revives: false, friendlyFire: false }); clearMap(s);
  const a = initializeScenarioCivilianObserver(s), source = s.squad[4];
  Object.assign(a, { x: 450, y: 300 });
  s.bullets.push({ id: ++s.nextId, x: 420, y: 300, px: 420, py: 300, vx: 1400, vy: 0,
    faction: source.faction, team: source.team, owner: source.id, weapon: 'rifle', damage: 55,
    ttl: 1, rangeRemaining: 300, originX: 420, originY: 300 });
  const tickets = [s.teams.blue.tickets, s.teams.red.tickets]; step(s);
  assert.equal(a.hp, 0); assert.equal(a.alive, true); assert.equal(a.downed, true);
  assert.equal(a.injury.cause, 'bullet'); assert.equal(a.bleedDuration, 24);
  assert.equal(a.sidearmAmmo, undefined); assert.equal(s.teams.red.civilianHarm, 1);
  assert.equal(viewOf(s).civilianObserver.downed, true);
  a.bleed = a.bleedDuration - .02; const before = { x: a.x, y: a.y };
  step(s, { moveX: 1, sprint: true, fire: true });
  assert.equal(a.alive, false); assert.deepEqual({ x: a.x, y: a.y }, before);
  assert.equal(viewOf(s), null); assert.equal(scenarioSpectatorView(s, createScenarioSpectator()).spectatorOmniscient, true);
  assert.equal(s.status, 'playing'); assert.equal(s.winner, null);
  assert.ok(s.bodies.some(body => body.actorId === a.id && body.injury?.cause === 'bullet'));
  assert.deepEqual([s.teams.blue.tickets, s.teams.red.tickets], tickets);
  assert.equal(a.respawnAt, undefined); assert.equal(initializeScenarioCivilianObserver(s), null);
});
