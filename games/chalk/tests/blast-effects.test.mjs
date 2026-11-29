import test from 'node:test';
import assert from 'node:assert/strict';
import { BlastPresentation, BLAST_LIMITS, blastProfile, blastStrength, sampleBlast, breachRubble } from '../public/blast-effects.mjs';
import { createGame, step, rebuildNavigationGrid } from '../public/sim.mjs';
import { prepareBuildingInteriors } from '../public/building-geometry.mjs';
import { breachAtBlast, createDestructionState, syncBuildingDamage } from '../public/destruction.mjs';
import { CoopRooms } from '../server/rooms.mjs';

const blast = (id = 1, extra = {}) => ({ id, type: 'explosion', weapon: 'grenade', x: 180, y: 200, radius: 76, time: 1, sourceTime: 1, ...extra });
const state = events => ({ seed: 17, missionIndex: 0, time: 1, status: 'playing', soundEvents: events, smokes: [], rngState: 123 });
function presentation(event = blast(), view = {}) {
  const s = state([event]), effects = new BlastPresentation(); effects.update(s, { time: 10, ...view }, () => true);
  return { s, effects, effect: effects.active[0] };
}

test('only actual visible explosions create seeded finite presentation without changing gameplay', () => {
  const events = [blast(1, { type: 'shot' }), blast(2, { type: 'flashbang' }), blast(3, { type: 'smoke' }), blast(4)], s = state(events);
  const before = structuredClone(s), a = new BlastPresentation(), b = new BlastPresentation();
  a.update(s, { time: 10 }, () => true); b.update(structuredClone(s), { time: 10 }, () => true);
  assert.equal(a.active.length, 1); assert.equal(a.active[0].id, 4); assert.deepEqual(a.active, b.active);
  assert.deepEqual(sampleBlast(a.active[0], 10.22), sampleBlast(b.active[0], 10.22));
  assert.deepEqual(s, before, 'cosmetic smoke never enters authoritative LOS, damage, RNG or geometry');
  const hidden = new BlastPresentation(); hidden.update(s, { time: 10 }, () => false); hidden.update(s, { time: 10.1 }, () => true);
  assert.equal(hidden.active.length, 0, 'an unwitnessed explosion cannot pop in after turning a corner');
});

test('repeated co-op packets, stale history and presentation epochs do not replay a blast', () => {
  const { s, effects, effect } = presentation(blast(1, { sourceTime: .87 }));
  assert.equal(effect.born, 9.955);
  assert.ok(sampleBlast(effect, 10).heat, 'a fresh co-op event retains a brief hot core despite snapshot delay');
  s.soundEvents = structuredClone(s.soundEvents); effects.update(s, { time: 10.03 }, () => true);
  assert.equal(effects.active.length, 1); assert.equal(effects.active[0], effect);
  effects.update(s, { time: 10.1, effectEpoch: 2 }, () => true); assert.equal(effects.active.length, 0);
  s.soundEvents.push(blast(2, { sourceTime: .1 }), blast(3, { sourceTime: 1.2 }));
  effects.update(s, { time: 10.2, effectEpoch: 2 }, () => true); assert.equal(effects.active.length, 0);
  s.soundEvents.push(blast(4)); effects.update(s, { time: 10.3, effectEpoch: 2 }, () => true);
  assert.equal(effects.active.length, 1);
  effects.update(s, { time: 14, effectEpoch: 2 }, () => true); assert.equal(effects.active.length, 0);
  s.time = .05; s.soundEvents = [blast(1, { sourceTime: .05, time: .05 })];
  effects.update(s, { time: 14.1, effectEpoch: 2 }, () => true); assert.equal(effects.active.length, 1, 'a genuine simulation restart accepts the new sequence');
});

test('pause, map, menus, completed levels and the zero slider consume without future replay', () => {
  for (const mode of [{ paused: true }, { showMap: true }, { menu: true }, { finished: true }, { blastEffects: 0 }]) {
    const { s, effects } = presentation();
    s.soundEvents.push(blast(2)); effects.update(s, { time: 10.1, ...mode }, () => true); assert.equal(effects.active.length, 0);
    effects.update(s, { time: 10.2 }, () => true); assert.equal(effects.active.length, 0);
  }
  const { s, effects } = presentation(); s.status = 'won'; effects.update(s, { time: 10.1 }, () => true); assert.equal(effects.active.length, 0);
});

test('bursts, puffs, chips and canonical rubble have strict mobile budgets', () => {
  for (const quality of ['balanced', 'performance']) {
    const effects = new BlastPresentation(), s = state(Array.from({ length: 48 }, (_, i) => blast(i + 1, { weapon: 'tank-cannon', impact: { kind: 'wall', x: 180, y: 200, normalX: -1, normalY: 0 } })));
    effects.update(s, { time: 10, quality }, () => true);
    assert.equal(effects.active.length, quality === 'performance' ? BLAST_LIMITS.performanceActive : BLAST_LIMITS.active);
    for (const effect of effects.active) {
      const sample = sampleBlast(effect, 10.3, { quality });
      assert.ok(sample.smoke.length <= (quality === 'performance' ? BLAST_LIMITS.performanceSmoke : BLAST_LIMITS.smoke));
      assert.ok(sample.chips.length <= (quality === 'performance' ? BLAST_LIMITS.performanceChips : BLAST_LIMITS.chips));
    }
  }
});

test('surface chips travel from the actual exposed wall face and vehicle strikes stay metallic', () => {
  const { effect } = presentation(blast(1, { impact: { kind: 'wall', material: 'concrete', x: 180, y: 200, normalX: -1, normalY: 0 } }));
  assert.equal(effect.origin.x, 179); assert.equal(effect.origin.y, 200);
  assert.ok(effect.chips.every(chip => chip.vx < 0), 'fragments leave the impacted face, not its protected side');
  const sample = sampleBlast(effect, 10.2); assert.ok(sample.chips.every(chip => chip.x < 179 && chip.material === 'concrete'));
  const metal = presentation(blast(2, { impact: { kind: 'vehicle', x: 180, y: 200, normalX: 0, normalY: 2 } })).effect;
  assert.equal(metal.surface.material, 'metal'); assert.equal(metal.surface.normalY, 1);
  const invalid = presentation(blast(3, { impact: { kind: 'wall', x: 1e6, y: 200, normalX: -1, normalY: 0 } })).effect;
  assert.equal(invalid.surface, null, 'malformed remote metadata cannot create a displaced wall effect');
});

test('heavy rounds have longer, larger dust while reduced motion removes flashes and flying debris', () => {
  assert.ok(blastProfile('tank-cannon').duration > blastProfile('frag').duration);
  assert.ok(blastProfile('tank-cannon').weight > blastProfile('frag').weight);
  const { effect } = presentation(blast(1, { weapon: 'tank-cannon' }));
  const a = sampleBlast(effect, 10.4, { reducedMotion: true }), b = sampleBlast(effect, 10.8, { reducedMotion: true });
  assert.equal(a.heat, null); assert.equal(a.pressure, null); assert.deepEqual(a.chips, []);
  assert.deepEqual(a.smoke.map(({ x, y, radius }) => ({ x, y, radius })), b.smoke.map(({ x, y, radius }) => ({ x, y, radius })));
  assert.ok(a.smoke[0].alpha > b.smoke[0].alpha); assert.equal(sampleBlast(effect, 10, { blastEffects: 0 }), null);
  assert.equal(blastStrength({ blastEffects: NaN }), 1); assert.equal(blastStrength({ blastEffects: 100 }), 1.5);
  const strong = sampleBlast(effect, 10.02, { blastEffects: 1.5 });
  assert.ok([strong.heat, strong.pressure, strong.dust, ...strong.smoke, ...strong.chips].every(piece => !piece || piece.alpha <= 1));
});

test('rubble is stable across real canonical destruction and co-op reconstruction', () => {
  const makeWorld = () => prepareBuildingInteriors({ width: 2400, height: 1900, buildings: [{ id: 'home', x: 100, y: 100, w: 240, h: 240 }] });
  const world = makeWorld(), destruction = createDestructionState();
  const result = breachAtBlast(world, destruction, { x: 99, y: 180, wallId: 'home:west' }); assert.equal(result.changed, true);
  const rubble = breachRubble(result.created[0]); assert.equal(rubble.length, BLAST_LIMITS.rubble);
  assert.equal(rubble, breachRubble(result.created[0])); assert.ok(Object.isFrozen(rubble));
  const remote = makeWorld(); syncBuildingDamage(remote, JSON.parse(JSON.stringify(destruction)));
  assert.deepEqual(breachRubble(remote.buildings[0].breaches[0]), rubble);
  assert.deepEqual(breachRubble({ width: NaN }), []);
});

function arena() {
  const s = createGame({ seed: 17 });
  s.world = prepareBuildingInteriors({ width: 2400, height: 1900, buildings: [{ id: 'home', x: 400, y: 400, w: 240, h: 240 }], props: [], roads: [] });
  s.enemies = []; s.allies = []; s.civilians = []; s.survivors = []; s.vehicles = []; s.convoyVehicleIds = [];
  s.armorControl = { version: 1, units: [] }; s.maxEnemies = 0; s.spawnTimer = 1e6; s.waitUntil = 1e6;
  for (const actor of s.squad) { actor.x = 100; actor.y = 1500; }
  rebuildNavigationGrid(s); return s;
}
function launchedRound(s, weapon = 'grenade') {
  const hand = weapon === 'frag';
  s.grenades.push({ id: ++s.nextId, kind: hand ? 'hand' : undefined, weapon, x: 399, y: 480, px: 399, py: 480,
    startX: 399, startY: 480, targetX: 500, targetY: 480, progress: 0, duration: .1,
    owner: s.playerId, team: 'squad', firedAt: s.time, fuseUntil: s.time + .02 });
  step(s, {}, 1 / 30); step(s, {}, 1 / 30);
  return s.soundEvents.find(event => event.type === 'explosion' && event.weapon === weapon);
}

test('real explosive wall collisions retain the impacted normal after authoritative breach reconstruction', () => {
  const s = arena(), event = launchedRound(s);
  assert.ok(event?.breached); assert.equal(s.destruction.revision, 1);
  assert.deepEqual(event.impact, { kind: 'wall', material: 'concrete', x: 400, y: 480, normalX: -1, normalY: 0 });
  assert.ok(s.effects.some(effect => effect.type === 'explosion' && effect.eventId === event.id));
  assert.equal(s.smokes.length, 0, 'a structural blast does not create gameplay concealment');
  const frag = arena(), fragEvent = launchedRound(frag, 'frag');
  assert.equal(fragEvent.breached, false); assert.equal(frag.destruction.revision, 0);
  assert.equal(fragEvent.impact.kind, 'wall'); assert.equal(fragEvent.impact.normalX, -1);
});

test('real rocket hull collisions publish only the optional surface contract through co-op projection', () => {
  const s = arena(); s.world.walls = []; s.world.buildings = [];
  const vehicle = { id: ++s.nextId, kind: 'tank', team: 'enemy', name: 'Test armor', x: 500, y: 480, angle: 0, turretAngle: 0,
    hullLength: 94, hullWidth: 56, hp: 420, maxHp: 420, mobility: 100, maxMobility: 100, armored: true, active: false,
    ammo: { cannon: 0, mg: 0 } };
  s.vehicles = [vehicle];
  s.bullets.push({ id: ++s.nextId, owner: s.playerId, team: 'squad', weapon: 'rocket', x: 440, y: 480,
    vx: 1000, vy: 0, ttl: 1, rangeRemaining: 1000, damage: 90, armorDamage: 240, blastRadius: 72 });
  step(s, {}, 1 / 30);
  const event = s.soundEvents.find(item => item.type === 'explosion' && item.weapon === 'rocket');
  assert.equal(event.impact.kind, 'vehicle'); assert.equal(event.impact.material, 'metal'); assert.equal(event.impact.normalX, -1);
  assert.deepEqual(Object.keys(event.impact).sort(), ['kind', 'material', 'normalX', 'normalY', 'x', 'y']);
  const rooms = new CoopRooms(), player = { id: 'player', slot: 0, seq: 0, name: 'Tester', peer: {} };
  const snapshot = rooms.snapshotFor({ game: s, tick: 1, seed: s.seed, mission: 0, difficulty: 'standard', epoch: 1,
    squadRoles: s.squadRoles, players: [player], hostId: player.id, status: 'playing' }, player);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot.state.soundEvents)).find(item => item.id === event.id).impact, event.impact);
});
