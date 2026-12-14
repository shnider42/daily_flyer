import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step, selectSquadMember, rebuildNavigationGrid, squadShotSpread } from '../public/sim.mjs';
import { roleProfile, visionRange, canUseNightVision, isSquadCommander } from '../public/squad-roles.mjs';
import { cleanInput, PROTOCOL, THROW_ACTIONS } from '../public/coop-protocol.mjs';
import { predictMovement, CoopStateHydrator } from '../public/coop-client.mjs';
import { squadCanSeePoint, sightPolygon } from '../public/visibility.mjs';
import { SnapshotDeltaDecoder } from '../public/snapshot-delta.mjs';
import { CoopRooms } from '../server/rooms.mjs';
import { ballisticProfile, enemyProfile } from '../public/combat-profiles.mjs';

function run(state, seconds, input = {}) {
  for (let frame = 0; frame < Math.ceil(seconds * 30) && state.status === 'playing'; frame++) step(state, input, 1 / 30);
}
function clearArena(state) {
  state.enemies = []; state.allies = []; state.civilians = []; state.survivors = [];
  state.maxEnemies = 0; state.spawnTimer = 1e9; state.vehicles = []; state.convoyVehicleIds = [];
  state.armorControl = { version: 1, units: [] };
  state.world.walls = []; state.world.buildings = []; state.world.streetSolids = [];
  state.world.navigationSolids = []; state.world.structuralSolids = []; state.world.props = [];
  state.world.geometryRevision = (state.world.geometryRevision || 0) + 1;
  rebuildNavigationGrid(state);
  if (state.story) state.story.opportunities = [];
  const actor = state.squad[0];
  Object.assign(actor, { x: 300, y: 500, angle: 0, cooldown: 0, suppression: 0 });
  for (const other of state.squad.slice(1)) other.alive = false;
  state.waitUntil = 10000;
  return actor;
}
function arena(role = 'sniper', mission = 0) {
  const state = createGame({ mission, seed: 63, squadRoles: [role, 'night', 'medic', 'support'] });
  return { state, actor: clearArena(state) };
}
function tank(state, extra = {}) {
  const vehicle = { id: ++state.nextId, kind: 'tank', name: 'Test armor', team: 'enemy',
    x: 650, y: 500, angle: 0, turretAngle: 0, hullLength: 94, hullWidth: 56,
    hp: 420, maxHp: 420, mobility: 100, maxMobility: 100, armored: true,
    disabled: false, wreck: false, destroyed: false, active: false, visible: false,
    ammo: { cannon: 0, mg: 0 }, ...extra };
  state.vehicles.push(vehicle); return vehicle;
}
function enemy(state, x, y, extra = {}) {
  const actor = { id: ++state.nextId, team: 'enemy', name: 'Test defender', kind: 'rifleman',
    x, y, angle: Math.PI, hp: 100, maxHp: 100, alive: true, downed: false, radius: 13,
    cooldown: 10000, suppression: 0, reloadTimer: 0, ammo: 30, magSize: 30, reserve: 90,
    accuracy: 0, path: [], pathTimer: 0, visible: false, alert: false, defensive: true,
    home: { x, y }, ...extra };
  state.enemies.push(actor); return actor;
}

test('specialist inputs are strict, finite and bounded without trusting loadout or stability claims', () => {
  assert.equal(PROTOCOL, 20); assert.ok(THROW_ACTIONS.includes('rocket'));
  for (const scopeZoom of [2, 4, 6]) assert.equal(cleanInput({ scopeZoom }).scopeZoom, scopeZoom);
  for (const scopeZoom of [null, undefined, '6', 8, -2, Infinity, NaN, {}, []]) assert.equal(cleanInput({ scopeZoom }).scopeZoom, null);
  const clean = cleanInput({ rocket: 1, nightVision: 'yes', observe: true, scopeStability: 1,
    rockets: 999, role: 'anti_tank', throwTargets: { rocket: { x: 1e10, y: -1e10 } } });
  assert.equal(clean.rocket, false); assert.equal(clean.nightVision, false);
  assert.equal('scopeStability' in clean, false); assert.equal('rockets' in clean, false); assert.equal('role' in clean, false);
  assert.deepEqual(clean.throwTargets.rocket, { x: 9600, y: -2400 });
});

test('new kits have finite distinct inventories and keep command separate from equipment', () => {
  const state = createGame({ squadRoles: ['night', 'anti_tank', 'sniper', 'night'] });
  assert.deepEqual(state.squad.map(isSquadCommander), [true, false, false, false]);
  assert.deepEqual(state.squad.map(a => a.rockets), [0, 2, 0, 0]);
  assert.equal(state.squad[1].grenades, 0, 'rocket inventory is not a renamed 40 mm launcher');
  assert.equal(canUseNightVision(state.squad[0]), true); assert.equal(canUseNightVision(state.squad[2]), false);
  assert.equal(roleProfile('night').range, 440); assert.equal(state.squad[0].ammo, 24);
  assert.ok(roleProfile('anti_tank').moveScale < roleProfile('rifleman').moveScale);
});

test('sniper stability must settle and is disturbed by movement, turning, zoom changes and firing', () => {
  const { state, actor } = arena();
  const aimed = { observe: true, aimX: 1300, aimY: 500, scopeZoom: 4 };
  step(state, aimed, 1 / 30); assert.equal(actor.scopeStability, 0, 'changing magnification unsettles the scope');
  const unsettled = squadShotSpread(actor, true);
  run(state, .9, aimed);
  assert.equal(actor.scopeStability, 1); assert.ok(squadShotSpread(actor, true) < unsettled / 5);
  step(state, { ...aimed, fire: true }, 1 / 30);
  assert.equal(actor.ammo, 4); assert.ok(actor.scopeStability < .4);
  const shot = state.bullets.find(b => b.owner === actor.id);
  assert.ok(Math.abs(Math.atan2(shot.vy, shot.vx)) < .005);
  assert.equal(Math.round(shot.rangeRemaining + shot.travelled), 2400, 'long optics do not out-range the rifle projectile');
  run(state, .9, aimed); assert.equal(actor.scopeStability, 1);
  step(state, { ...aimed, moveY: 1 }, 1 / 30); assert.equal(actor.scopeStability, 0);
  run(state, .9, aimed); assert.equal(actor.scopeStability, 1);
  step(state, { ...aimed, aimX: actor.x, aimY: 1200 }, 1 / 30); assert.equal(actor.scopeStability, 0);
  step(state, { ...aimed, scopeZoom: 6 }, 1 / 30); assert.equal(actor.scopeStability, 0);
  run(state, .9, { ...aimed, scopeZoom: 6 });
  step(state, { ...aimed, scopeZoom: 6, reload: true }, 1 / 30); assert.equal(actor.scopeStability, 0);
});

test('magnification extends the narrow forward range, retains geometry limits and cannot be granted to other kits', () => {
  const { state, actor } = arena();
  const far = { x: 2300, y: 500 }, side = { x: 1250, y: 760 };
  step(state, { observe: true, scopeZoom: 2, aimX: 1500, aimY: 500 }, 1 / 30);
  assert.equal(squadCanSeePoint(state, far), false);
  step(state, { observe: true, scopeZoom: 6, aimX: 1500, aimY: 500 }, 1 / 30);
  assert.equal(squadCanSeePoint(state, far), true); assert.equal(squadCanSeePoint(state, side), false);
  assert.equal(visionRange(actor, 0, far), 2400);
  const polygon = sightPolygon(state, actor).points;
  assert.ok(polygon.length > 20); assert.ok(polygon.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
  state.world.walls = [{ x: 850, y: 0, w: 12, h: 1900 }];
  assert.equal(squadCanSeePoint(state, far), false);
  const ordinary = arena('rifleman');
  step(ordinary.state, { observe: true, scopeZoom: 6, nightVision: true, rocket: true }, 1 / 30);
  assert.equal(ordinary.actor.observing, false); assert.equal(ordinary.actor.scopeZoom, 2);
  assert.equal(ordinary.actor.nightVision, false); assert.equal(ordinary.state.bullets.length, 0);
});

test('settled sniper fire actually reaches distant visible targets while walls and hulls stop it', () => {
  for (const obstruction of ['none', 'wall', 'hull']) {
    const { state, actor } = arena(), target = enemy(state, 2300, 500);
    if (obstruction === 'wall') state.world.walls = [{ x: 1200, y: 460, w: 4, h: 80 }];
    if (obstruction === 'hull') tank(state, { x: 1200, team: 'ally', kind: 'apc' });
    const aimed = { observe: true, scopeZoom: 6, aimX: target.x, aimY: target.y };
    run(state, .9, aimed);
    assert.equal(squadCanSeePoint(state, target), obstruction === 'none', obstruction);
    step(state, { ...aimed, fire: true }, 1 / 30);
    const shot = state.bullets.find(b => b.owner === actor.id);
    assert.ok(shot, 'the long shot remains a travelling projectile after its first frame');
    assert.equal(Math.round(shot.rangeRemaining + shot.travelled), 2400);
    assert.equal(target.hp, 100, 'a distant shot cannot hit before its travel time');
    run(state, .4, aimed);
    assert.equal(actor.ammo, 4);
    if(obstruction==='none')assert.ok(target.hp>20&&target.hp<35,'long rifle retains most of its damage around 2000 units');
    else assert.equal(target.hp,100,obstruction);
    assert.equal(state.bullets.some(b => b.owner === actor.id), false);
    if (obstruction !== 'none') {
      const impact = state.soundEvents.find(e => e.type === 'impact' && e.sourceActorId === actor.id);
      assert.ok(impact && impact.x <= 1200, `${obstruction} remains the first physical impact`);
    }
  }
});

test('long scoped sight remains directional, darker at night and blocked by smoke or flash', () => {
  const { state, actor } = arena('sniper', 2), far = { x: 2100, y: 500 };
  step(state, { observe: true, scopeZoom: 6, aimX: far.x, aimY: far.y }, 1 / 30);
  assert.equal(visionRange(actor, 2, far), 2000);
  assert.equal(visionRange(actor, 0, far), 2400);
  assert.equal(squadCanSeePoint(state, far), true);
  assert.equal(squadCanSeePoint(state, { x: 2350, y: 500 }), false, 'night still limits a clear long street');
  assert.equal(squadCanSeePoint(state, { x: 1800, y: 1000 }), false, 'higher power does not widen the observation cone');
  state.smokes = [{ x: 1200, y: 500, radius: 105, ttl: 10 }];
  assert.equal(squadCanSeePoint(state, far), false);
  state.smokes = []; actor.flashStartedAt = state.time; actor.flashUntil = state.time + 5; actor.flashStrength = 1;
  assert.equal(squadCanSeePoint(state, far), false);
});

test('long rifle physical reach is shared while enemy sniper acquisition stays unchanged', () => {
  assert.equal(ballisticProfile('sniper', 'squad').range, 2400);
  for (const team of [undefined, 'enemy', 'allied']) assert.equal(ballisticProfile('sniper', team).range, 2400);
  assert.equal(enemyProfile('sniper').range, 760); assert.equal(enemyProfile('sniper').nightRange, 520);
  const { state, actor } = arena();
  const hostile = enemy(state, 1000, 500, { kind: 'sniper', cooldown: 0, ammo: 5, magSize: 5,
    aimCharge: 1, aimTargetId: actor.id });
  step(state, {}, 1 / 30);
  const shot = state.bullets.find(b => b.owner === hostile.id);
  assert.ok(shot); assert.equal(Math.round(shot.rangeRemaining + shot.travelled), 2400);
  assert.equal(shot.weapon, 'sniper', 'existing weapon/audio identity is retained');
  const distant = arena();
  enemy(distant.state, 1800, 500, { kind: 'sniper', cooldown: 0, ammo: 5, magSize: 5 });
  run(distant.state, 2);
  assert.equal(distant.state.soundEvents.some(e => e.type === 'shot' && e.team === 'enemy'), false);
});

test('night vision adds a forward night view, narrows peripheral vision, and leaves daylight unchanged', () => {
  const { state, actor } = arena('night', 2), ahead = { x: 850, y: 500 }, side = { x: 300, y: 850 };
  assert.equal(squadCanSeePoint(state, ahead), false); assert.equal(squadCanSeePoint(state, side), true);
  step(state, { nightVision: true, aimX: 1200, aimY: 500 }, 1 / 30);
  assert.equal(actor.nightVision, true); assert.equal(squadCanSeePoint(state, ahead), true);
  assert.equal(squadCanSeePoint(state, side), false);
  assert.equal(visionRange(actor, 2, ahead), 640); assert.equal(visionRange(actor, 2, side), 270);
  assert.equal(visionRange(actor, 0, ahead), 540); assert.equal(visionRange({ ...actor, nightVision: false }, 0, ahead), 540);
  const magazine = actor.ammo;
  step(state, { nightVision: true, fire: true, aimX: 1200, aimY: 500 }, 1 / 30);
  assert.equal(actor.ammo, magazine - 1, 'goggles do not block the carbine');
  step(state, { nightVision: false }, 1 / 30); assert.equal(squadCanSeePoint(state, ahead), false);
});

test('night vision cannot reveal through walls, smoke or flash blindness', () => {
  const { state, actor } = arena('night', 2), ahead = { x: 850, y: 500 };
  step(state, { nightVision: true }, 1 / 30); assert.equal(squadCanSeePoint(state, ahead), true);
  state.world.walls = [{ x: 650, y: 0, w: 12, h: 1900 }];
  assert.equal(squadCanSeePoint(state, ahead), false);
  state.world.walls = []; state.smokes = [{ x: 600, y: 500, radius: 105, ttl: 10 }];
  assert.equal(squadCanSeePoint(state, ahead), false);
  state.smokes = []; actor.flashUntil = state.time + 5; actor.flashStartedAt = state.time; actor.flashStrength = 1;
  assert.equal(squadCanSeePoint(state, ahead), false);
});

test('AI night specialists use goggles at night and prediction preserves their independent optics state', () => {
  for (const mission of [0, 2]) {
    const { state, actor } = arena('night', mission), human = state.squad[1];
    human.alive = true; Object.assign(human, { x: 300, y: 700 });selectSquadMember(state, human.id);
    step(state, {}, 1 / 30); assert.equal(actor.nightVision, mission === 2);
  }
  const { state, actor } = arena('night', 2), input = { nightVision: true, moveX: .5, moveY: .2, aimX: 900, aimY: 500 };
  const predicted = predictMovement(actor, input, 1 / 30, state.world);
  step(state, input, 1 / 30);
  assert.equal(predicted.nightVision, true); assert.equal(predicted.observing, false);
  assert.ok(Math.hypot(actor.x - predicted.x, actor.y - predicted.y) < 1e-8);
});

test('rockets have physical flight, a finite inventory, a reload interval and meaningful armor impact', () => {
  const { state, actor } = arena('anti_tank'), vehicle = tank(state);
  const input = { rocket: true, aimX: 650, aimY: 500 };
  step(state, input, 1 / 30);
  assert.equal(actor.rockets, 1); assert.equal(actor.rocketCooldown, 4.6); assert.equal(vehicle.hp, 420);
  const projectile = state.bullets.find(b => b.weapon === 'rocket');
  assert.ok(projectile.x > actor.x && projectile.x < vehicle.x - 100);
  step(state, input, 1 / 30); assert.equal(actor.rockets, 1, 'a second press during reload cannot spend another rocket');
  run(state, .5);
  assert.equal(vehicle.hp, 132); assert.equal(vehicle.disabled, true); assert.equal(vehicle.wreck, false);
  run(state, 4.2);step(state, input, 1 / 30);run(state, .6);
  assert.equal(actor.rockets, 0);assert.equal(vehicle.wreck, true);
  run(state, 5); step(state, input, 1 / 30);
  assert.equal(actor.rockets, 0); assert.equal(state.soundEvents.filter(e => e.type === 'grenade_launch').length, 0);
});

test('rocket flight stops on the first wall or hull and its blast stays on the near side of cover', () => {
  const blocked = arena('anti_tank'), hiddenTank = tank(blocked.state);
  blocked.state.world.walls = [{ x: 450, y: 0, w: 20, h: 1900 }];
  step(blocked.state, { rocket: true, aimX: 650, aimY: 500 }, 1 / 30);run(blocked.state, .6);
  assert.equal(hiddenTank.hp, 420);
  const impact = blocked.state.soundEvents.find(e => e.type === 'explosion' && e.weapon === 'rocket');
  assert.ok(impact.x < 450 && impact.x > 448);
  const obstructed = arena('anti_tank');
  const friendly = tank(obstructed.state, { x: 500, kind: 'apc', team: 'ally', hp: 260, maxHp: 260 });
  const enemy = tank(obstructed.state, { x: 720 });
  step(obstructed.state, { rocket: true, aimX: 720, aimY: 500 }, 1 / 30);run(obstructed.state, .7);
  assert.equal(friendly.wreck, true); assert.equal(enemy.hp, 420);
});

test('rockets collide with friendly people and cause real collateral instead of passing through them', () => {
  const { state, actor } = arena('anti_tank'), friendly = state.squad[2];
  friendly.alive = true; Object.assign(friendly, { x: 450, y: 500, cooldown: 1000 });
  // Keep the ally under independent human control so the fixture does not dodge.
  state.coop = true;state.humanIds = [actor.id, friendly.id];
  const vehicle = tank(state, { x: 720 });
  // Solo step still accepts per-actor input when coop is active.
  step(state, { [actor.id]: { rocket: true, aimX: 720, aimY: 500 }, [friendly.id]: {} }, 1 / 30);
  run(state, .4);
  assert.ok(friendly.hp < friendly.maxHp); assert.equal(vehicle.hp, 420);
  assert.ok(state.soundEvents.some(e => e.type === 'victim_hit' && e.victimId === friendly.id && e.cause === 'blast'));
});

test('AI anti-tank troops fire only through a clear lane and hold rockets around friendly armor targets', () => {
  for (const blocked of [false, true]) {
    const { state, actor } = arena('anti_tank'), human = state.squad[1];
    human.alive = true; Object.assign(human, { x: blocked ? 640 : 300, y: blocked ? 590 : 700 });
    const vehicle = tank(state); selectSquadMember(state, human.id);state.waitUntil = 10000;
    run(state, .25);
    assert.equal(actor.rockets, blocked ? 2 : 1);
    if (!blocked) { run(state, .6);assert.equal(vehicle.disabled, true); }
  }
});

class Peer {
  constructor() { this.messages = []; this.states = []; this.bufferedAmount = 0; this.decoder = new SnapshotDeltaDecoder(); }
  send(packet) { this.messages.push(structuredClone(packet)); return true; }
  sendRaw(data) { const decoded = this.decoder.decode(JSON.parse(data)); assert.ok(decoded); this.states.push(decoded); return true; }
  close() {}
  get session() { return this.messages.find(packet => packet.type === 'joined')?.session; }
  get latest() { return this.states.at(-1); }
}
function roomFixture(roles = ['anti_tank', 'night', 'sniper', 'medic']) {
  let now = 100000;
  const rooms = new CoopRooms({ now: () => now, seed: () => 63 }), host = new Peer(), guest = new Peer();
  rooms.handle(host, { type: 'create', protocol: PROTOCOL, name: 'Host', mission: 2, squadRoles: roles });
  const room = rooms.rooms.get(host.session.code);
  rooms.handle(guest, { type: 'join', protocol: PROTOCOL, code: room.code, name: 'Guest' });
  rooms.handle(host, { type: 'start', id: 'start', epoch: room.epoch });
  clearArena(room.game);room.game.squad[1].alive = true;Object.assign(room.game.squad[1], { x: 300, y: 700 });
  return { rooms, room, host, guest, tick: () => { now += 1000 / 30;rooms.step(); } };
}

test('co-op preserves rocket release targets, mirrors specialist inventory and omits private simulation data', () => {
  const { rooms, room, host, guest, tick } = roomFixture(); tank(room.game);
  rooms.handle(host, { type: 'input', epoch: room.epoch, seq: 1, input: { rocket: true, throwTargets: { rocket: { x: 650, y: 500 } }, nightVision: true, scopeZoom: 6, rockets: 99 } });
  rooms.handle(host, { type: 'input', epoch: room.epoch, seq: 2, input: { aimX: 300, aimY: 1200 } });
  rooms.handle(guest, { type: 'input', epoch: room.epoch, seq: 1, input: { nightVision: true, rocket: true, scopeZoom: 6 } });
  tick();rooms.snapshot(room, { reset: true });
  const rocket = room.game.bullets.find(b => b.weapon === 'rocket');assert.ok(rocket.vx > 0);assert.equal(rocket.vy, 0);
  const [at, night] = host.latest.state.squad;
  assert.equal(at.rockets, 1);assert.equal(at.nightVision, false);assert.equal(at.scopeZoom, 2);
  assert.equal(night.rockets, 0);assert.equal(night.nightVision, true);assert.equal(night.scopeZoom, 2);
  assert.deepEqual(host.latest.state.squad, guest.latest.state.squad);
  assert.equal('armorControl' in host.latest.state, false);assert.equal('fieldSquads' in host.latest.state, false);
  const hydrated = new CoopStateHydrator().apply(host.latest, host.session.playerId).game;
  assert.equal(hydrated.squad[0].rockets, 1);assert.equal(hydrated.squad[1].nightVision, true);
  assert.equal('armorControl' in hydrated, false);
});

test('co-op cancellation drops a queued rocket and authority owns scoped stability', () => {
  const canceled = roomFixture();
  canceled.rooms.handle(canceled.host, { type: 'input', epoch: canceled.room.epoch, seq: 1, input: { rocket: true, aimX: 900, aimY: 500 } });
  canceled.rooms.handle(canceled.host, { type: 'input', epoch: canceled.room.epoch, seq: 2, cancelActions: true, input: {} });
  canceled.tick();assert.equal(canceled.room.game.squad[0].rockets, 2);assert.equal(canceled.room.game.bullets.length, 0);
  const scoped = roomFixture(['sniper', 'night', 'anti_tank', 'medic']);
  scoped.rooms.handle(scoped.host, { type: 'input', epoch: scoped.room.epoch, seq: 1, input: { observe: true, scopeZoom: 6, scopeStability: 1, aimX: 1300, aimY: 500 } });
  scoped.tick();scoped.rooms.snapshot(scoped.room, { reset: true });
  const sniper = scoped.host.latest.state.squad[0];
  assert.equal(sniper.scopeZoom, 6);assert.equal(sniper.observing, true);assert.equal(sniper.scopeStability, 0);
});
