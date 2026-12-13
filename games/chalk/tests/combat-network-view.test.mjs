import test from 'node:test';
import assert from 'node:assert/strict';
import { publicCombatSoundView } from '../public/combat-network-view.mjs';
import { acousticArrivalTime, acousticHearingRange } from '../public/acoustics.mjs';
import { createScenarioGame, scenarioView, setScenarioHumans } from '../public/scenario-combat.mjs';

const knownSourceIds = new Set([1, 2]), ownedIds = new Set([1]);
const options = { knownSourceIds, ownedIds };

test('unseen gunfire keeps an audible approximate location and no exact firing clock or source identity', () => {
  const event = { id: 40, type: 'shot', time: 2.137, sourceTime: 2.124, x: 2537, y: 1333,
    actorId: 999, sourceActorId: 999, team: 'enemy', weapon: 'hostile', originX: 2537, originY: 1333,
    firedAt: 2.124, angle: .55, speedMps: 700, bulletId: 39, privateTarget: { id: 1, x: 200, y: 300 } };
  const original = structuredClone(event), out = publicCombatSoundView(event, options);
  assert.equal(out.coarse, true); assert.equal(out.x, 2560); assert.equal(out.y, 1280);
  assert.equal(out.time, 2.1); assert.equal(out.sourceTime, 2.1);
  assert.ok(Math.abs(out.sourceTime - event.sourceTime) <= .05);
  for (const key of ['actorId','sourceActorId','originX','originY','firedAt','angle','speedMps','bulletId','privateTarget']) assert.equal(Object.hasOwn(out, key), false, key);
  const listener = { x: 200, y: 300 }, world = { width: 4200, height: 3360 };
  assert.ok(Math.hypot(out.x-listener.x, out.y-listener.y) < acousticHearingRange(out.type, world));
  assert.ok(acousticArrivalTime(out, listener) > out.sourceTime, 'district sound still has direction and propagation delay');
  assert.deepEqual(event, original);
});

test('local near-pass audio retains its closest point and arrival without muzzle or firing metadata', () => {
  const event = { id: 44, type: 'near_pass', time: 2.2, sourceTime: 2.173, x: 220, y: 300,
    closestX: 220, closestY: 300, victimId: 1, actorId: 1, sourceId: 999, sourceActorId: 999,
    weapon: 'hostile', team: 'squad', speedMps: 700, missDistance: 20,
    originX: 2400, originY: 300, firedAt: 1.8, directionX: -1, directionY: 0,
    segmentStart: { x: 320, y: 300 }, segmentEnd: { x: 160, y: 300 }, bulletId: 39 };
  const listener = { id: 1, x: 200, y: 300 }, out = publicCombatSoundView(event, options);
  assert.equal(out.victimId, listener.id); assert.equal(out.speedMps, 700); assert.equal(out.missDistance, 20);
  assert.equal(out.closestX, 220); assert.equal(out.closestY, 300);
  assert.equal(acousticArrivalTime(out, listener), acousticArrivalTime(event, listener));
  for (const key of ['sourceId','sourceActorId','originX','originY','firedAt','directionX','directionY','segmentStart','segmentEnd','bulletId']) assert.equal(Object.hasOwn(out, key), false, key);
  assert.equal(publicCombatSoundView({ ...event, victimId: 999 }, { ...options, visible: true }), null);
});

test('visible impacts and owned reports retain exact timing but never unknown source IDs', () => {
  const event = { id: 50, type: 'impact', time: 2.2, sourceTime: 2.173, x: 400, y: 300,
    sourceActorId: 999, actorId: 999, owner: 999, targetId: 10, material: 'metal', normalX: -1, normalY: 0,
    segmentStart: { x: 200, y: 300 }, segmentEnd: { x: 400, y: 300 } };
  const out = publicCombatSoundView(event, { ...options, visible: true });
  assert.equal(out.sourceTime, event.sourceTime); assert.equal(out.x, event.x); assert.equal(out.material, 'metal');
  assert.equal(out.normalX, -1); assert.equal(Object.hasOwn(out, 'sourceActorId'), false);
  assert.equal(Object.hasOwn(out, 'targetId'), false); assert.equal(Object.hasOwn(out, 'segmentStart'), false);
  const own = publicCombatSoundView({ ...event, type: 'shot', actorId: 1, sourceActorId: 1 }, { ...options, owned: true });
  assert.equal(own.actorId, 1); assert.equal(own.sourceActorId, 1); assert.equal(own.sourceTime, event.sourceTime);
});

test('an unseen casualty cannot become a known exact hit because the shooter owns the bullet', () => {
  const hit = { id: 51, type: 'victim_hit', actorId: 999, victimId: 999, sourceActorId: 1,
    x: 1400, y: 300, time: 2, sourceTime: 2, damage: 24, alive: false };
  assert.equal(publicCombatSoundView(hit, { ...options, owned: true }), null);
  assert.equal(publicCombatSoundView({ ...hit, type: 'reload_start' }, options), null);
  const ownHit = publicCombatSoundView({ ...hit, actorId: 1, victimId: 1, sourceActorId: 999 }, { ...options, owned: true });
  assert.equal(ownHit.victimId, 1); assert.equal(ownHit.damage, 24); assert.equal(Object.hasOwn(ownHit, 'sourceActorId'), false);
});

test('heard armor damage keeps its sound category without a hidden hull ID or private component state', () => {
  const out = publicCombatSoundView({ id: 52, type: 'tank_damage', time: 3.141, x: 1300, y: 900,
    actorId: 999, vehicleId: 999, tankEventId: '999:12:secret', tankEventType: 'cookoff-burst',
    component: 'ammoRack', weapon: 'tank-cannon', team: 'enemy' }, options);
  assert.equal(out.tankEventType, 'cookoff-burst'); assert.equal(out.tankEventId, 'heard:52');
  for (const key of ['actorId','vehicleId','component']) assert.equal(Object.hasOwn(out, key), false);
});

test('audible hidden alarm and fear performances retain anonymous coarse cues without actor knowledge', () => {
  for (const type of ['hostile_shout','civilian_fear']) {
    const event = { id: 53, type, time: 3.141, x: 700, y: 300, actorId: 999, victimId: 999,
      team: type === 'hostile_shout' ? 'enemy' : 'civilian', alive: true, downed: false, variant: 1, intent: 'contact' };
    const out = publicCombatSoundView(event, options);
    assert.equal(out.coarse, true); assert.equal(out.alive, true); assert.equal(out.downed, false);
    assert.equal(out.x, 640); assert.equal(out.y, 320);
    if (type === 'hostile_shout') assert.equal(out.variant, 1);
    for (const key of ['actorId','victimId','intent']) assert.equal(Object.hasOwn(out, key), false);
    assert.equal(publicCombatSoundView({ ...event, alive: false }, options), null);
  }
});

test('generated-operation projection shares coarse hidden timing and does not expose a hidden friendly NPC muzzle', () => {
  const s = createScenarioGame({ config: { seed: 142, mapSeed: 221, mapSize: 1800, mapType: 'rural', playMode: 'versus',
    alliedSquads: 0, enemySquads: 0, civilians: false, vehicles: false, dynamicEvents: false,
    reinforcements: false, fogOfWar: true, gameType: 'elimination' } });
  setScenarioHumans(s, s.squad.map(a => a.id));
  Object.assign(s.world, { buildings: [], streetSolids: [], structuralSolids: [], navigationSolids: [], walls: [{ x: 500, y: 100, w: 5, h: 600 }] });
  s.world.geometryRevision++;
  for (const [i, actor] of s.squad.entries()) Object.assign(actor, { x: 200 + (i % 4) * 25, y: 300 + (i % 4) * 25 });
  const shot = { id: 9001, type: 'shot', time: .137, sourceTime: .124, x: 850, y: 300, actorId: 999,
    sourceActorId: 999, faction: 'red', weapon: 'rifle' };
  s.soundEvents = [shot, { ...shot, id: 9002, faction: 'blue', actorId: 998, sourceActorId: 998 }];
  const view = scenarioView(s, 'blue'); assert.equal(view.soundEvents.length, 2);
  for (const event of view.soundEvents) {
    assert.equal(event.coarse, true); assert.equal(event.time, .1); assert.equal(event.sourceTime, .1);
    assert.equal(event.x, 800); assert.equal(Object.hasOwn(event, 'actorId'), false);
  }
});
