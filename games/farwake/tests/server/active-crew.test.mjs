import test from 'node:test';
import assert from 'node:assert/strict';
import { Realm } from '../../server/realm.mjs';
import { cabinLayout, getShipClass, enemyHullProfile } from '../../dist/fleet.mjs';
import { ensureDamageControl } from '../../dist/interior-damage.mjs';
import { MILITARY_RECRUITER } from '../../dist/military-content.mjs';

const storage = () => ({ kind: 'memory', async save(_id, version) { return { version: version + 1 }; } });
const ok = result => { assert.equal(result?.ok, true, result?.reason); return result; };
const near = (a, b, message = '') => assert.ok(Math.abs(a - b) < 1e-7, `${message} ${a} != ${b}`);
const turnDistance = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function tick(realm, count = 1, inputs = new Map()) {
  for (let index = 0; index < count; index++) {
    for (const [captain, input] of inputs) realm.acceptInput(captain, captain.inputSeq + 1, input);
    const at = Date.now(); realm.step(.1, realm.tick + 1, at, at);
  }
}

async function fixture({ count = 1, roles = ['gunner', 'navigator', 'engineer'], classId = 'frigate' } = {}) {
  const realm = new Realm({ id: 'CREWWORK', seed: 'active-crew-authority', persistence: storage() }), captains = [];
  for (let index = 0; index < count; index++) {
    const { captain } = await realm.createCaptain(`Crew ${index + 1}`);
    ok(realm.attach(captain, { close() {} })); captains.push(captain);
    Object.assign(realm.vessels.get(captain.ownedVesselId).ship, { x: 2000 - index * 40, y: 2000 + index * 40, vx: 0, vy: 0 });
  }
  const owner = captains[0], vessel = realm.vessels.get(owner.ownedVesselId), hull = getShipClass(classId), layout = cabinLayout(classId);
  Object.assign(vessel.ship, hull.stats, { classId, berths: hull.berths, hull: hull.stats.maxHull, shield: hull.stats.maxShield, energy: hull.stats.maxEnergy, x: 2000, y: 2000, angle: 0, vx: 0, vy: 0, angularVelocity: 0 });
  owner.game.state.crew = roles.map((role, index) => ({
    ...(layout.stations[({ gunner: 'security', navigator: 'navigation', engineer: 'engineering' })[role]] || layout.crewSpawns[index]),
    id: `working-${role}`, name: `Watch ${role}`, role, health: 100, maxHealth: 100, status: 'active' }));
  owner.game._updateStats(false); vessel.ship.energy = vessel.ship.maxEnergy;
  ensureDamageControl(vessel.ship);
  const room = realm._room(vessel.systemId);
  for (const key of ['enemies', 'bullets', 'asteroids', 'pickups', 'signals', 'traffic', 'bodies']) room.runtime[key] = [];
  vessel.allowCrew = true;
  for (const guest of captains.slice(1)) ok(realm._command(guest, 'boardShip', { vesselId: vessel.id }));
  return { realm, captains, owner, vessel, room, layout };
}

function raider(fixture, { x = fixture.vessel.ship.x + 340, y = fixture.vessel.ship.y } = {}) {
  const { room, owner, vessel } = fixture;
  const enemy = { ...enemyHullProfile('frigate'), id: 'crew-test-raider', name: 'Closing raider', faction: 'cinder',
    x, y, vx: 0, vy: 0, angle: Math.PI, hp: 10000, maxHp: 10000, active: true, speed: 0, damage: 0, cooldown: 100000, boardingCooldown: 100000,
    targetId: owner.id, targetVesselId: vessel.id, reward: 0, noLoot: true };
  room.runtime.enemies.push(enemy); room.record.spawned ||= []; room.record.spawned.push(structuredClone(enemy));
  return enemy;
}

function shotCount(captain) { return captain.events.filter(event => event.type === 'shot').length; }

test('NPC gunnery advances once for a physical hull with one or several humans aboard', async () => {
  const single = await fixture({ count: 1, roles: ['gunner'] }), shared = await fixture({ count: 3, roles: ['gunner'] });
  const oneTarget = raider(single), sharedTarget = raider(shared);
  tick(single.realm, 40); tick(shared.realm, 40);
  assert.ok(oneTarget.hp < oneTarget.maxHp, 'The hired gunner actually hits the hostile ship while the human pilots.');
  near(oneTarget.hp, sharedTarget.hp, 'Another occupant cannot multiply NPC damage.');
  near(single.vessel.ship.energy, shared.vessel.ship.energy, 'Reactor costs and recovery advance once.');
  assert.equal(shotCount(single.owner), shotCount(shared.owner));
  near(single.vessel.ship.gunneryCooldowns.fore, shared.vessel.ship.gunneryCooldowns.fore);
  assert.ok(single.owner.events.some(event => event.type === 'shot' && event.shooterId === 'npc:working-gunner'));
});

test('NPC gunners withhold fire through another physical hull and resume when its path is clear', async () => {
  const f = await fixture({ count: 2, roles: ['gunner'] }), { realm, owner, vessel, captains: [, guest] } = f;
  const enemy = raider(f), parked = realm.vessels.get(guest.ownedVesselId);
  guest.game.state.rep.cinder = 60;
  Object.assign(parked.ship, { x: vessel.ship.x + 170, y: vessel.ship.y, vx: 0, vy: 0 });
  const hull = parked.ship.hull;
  tick(realm, 20);
  assert.equal(shotCount(owner), 0, 'A parked player hull must block the NPC firing solution.');
  assert.equal(enemy.hp, enemy.maxHp); assert.equal(parked.ship.hull, hull);
  assert.ok(vessel.ship.crewWatch.gunners.some(gunner => gunner.status === 'No clear shot'));
  parked.ship.y += 250;
  tick(realm, 20);
  assert.ok(shotCount(owner) > 0); assert.ok(enemy.hp < enemy.maxHp);
  assert.equal(parked.ship.hull, hull, 'Crew assistance must not introduce player-on-player fire.');
});

test('an idle human gun view reserves its battery, fires first, and yields without resetting the mount', async () => {
  const f = await fixture({ count: 2, roles: ['gunner'] }), { realm, owner, vessel, layout, captains: [, guest] } = f;
  const enemy = raider(f);
  Object.assign(guest.game.state.person, layout.stations.security);
  ok(realm._command(guest, 'enterGunnery', {}));
  tick(realm, 15);
  assert.equal(enemy.hp, enemy.maxHp, 'The NPC must not shoot through an idle human station grant.');
  assert.equal(shotCount(owner), 0);
  tick(realm, 1, new Map([[guest, { fire: true, aiming: true, aimX: 1, aimY: 0 }]]));
  assert.ok(owner.events.some(event => event.type === 'shot' && event.shooterId === guest.id));
  const afterHuman = shotCount(owner), cooldown = vessel.ship.gunneryCooldowns.fore;
  assert.ok(cooldown > .1);
  ok(realm._command(guest, 'leaveGunnery', {}));
  tick(realm, 1);
  assert.equal(shotCount(owner), afterHuman, 'A handoff cannot clear the physical gun cooldown.');
  tick(realm, 15);
  assert.ok(shotCount(owner) > afterHuman, 'The NPC resumes after the human leaves the gun view.');
  assert.ok(owner.events.some(event => event.type === 'shot' && event.shooterId === 'npc:working-gunner'));
  assert.ok(enemy.hp < enemy.maxHp);
});

test('holding the helm trigger has the same firing cadence with NPC weapons enabled or held', async () => {
  const assisted = await fixture({ roles: ['gunner'] }), manual = await fixture({ roles: ['gunner'] });
  const assistedTarget = raider(assisted), manualTarget = raider(manual);
  ok(manual.realm._command(manual.owner, 'setCrewOrders', { weapons: 'hold' }));
  tick(assisted.realm, 35, new Map([[assisted.owner, { fire: true }]]));
  tick(manual.realm, 35, new Map([[manual.owner, { fire: true }]]));
  assert.ok(manualTarget.hp < manualTarget.maxHp);
  near(assistedTarget.hp, manualTarget.hp);
  near(assisted.vessel.ship.energy, manual.vessel.ship.energy);
  assert.equal(shotCount(assisted.owner), shotCount(manual.owner));
  assert.equal(assisted.owner.events.some(event => event.type === 'shot' && event.shooterId?.startsWith('npc:')), false);
});

test('a navigator relieves an empty or disconnected helm while a live crewmate remains aboard', async () => {
  const f = await fixture({ count: 2, roles: ['navigator'] }), { realm, owner, vessel, captains: [, guest] } = f;
  const enemy = raider(f);
  Object.assign(vessel.ship, { angle: Math.PI, angularVelocity: 0 });
  tick(realm, 10);
  near(vessel.ship.angle, Math.PI, 'NPC navigation must not turn a human-held helm.');
  const surface = realm._surface(guest);
  ok(realm._command(owner, 'enterCabin', {}));
  for (let frame = 0; frame < 800 && !vessel.ship.crewWatch.npcHelm; frame++) tick(realm);
  assert.equal(vessel.ship.crewWatch.npcHelm, true, 'The relief pilot must physically reach the helm.');
  assert.equal(realm._surface(guest), surface, 'Moving working crew must not regenerate the cabin every tick.');
  const beforeRelief = vessel.ship.angle; tick(realm, 20);
  assert.ok(turnDistance(vessel.ship.angle, beforeRelief) > .05, 'The NPC uses real steering to bring a firing arc toward the hostile contact.');
  ok(realm._command(owner, 'quickHelm', {}));
  vessel.ship.angularVelocity = 0; const humanHeading = vessel.ship.angle;
  tick(realm, 10, new Map([[owner, { turn: 0, thrust: 0 }]]));
  near(vessel.ship.angle, humanHeading); assert.equal(vessel.ship.crewWatch.npcHelm, false);
  Object.assign(vessel.ship, { angle: Math.PI, angularVelocity: 0, vx: 0, vy: 0 });
  Object.assign(enemy, { x: vessel.ship.x + 340, y: vessel.ship.y });
  realm.detach(owner, owner.session);
  for (let frame = 0; frame < 800 && !vessel.ship.crewWatch.npcHelm; frame++) tick(realm);
  assert.equal(vessel.ship.crewWatch.npcHelm, true);
  assert.equal(vessel.actor._activeCrewContext.humanHelm, false);
  assert.equal(vessel.actor._activeCrewContext.crewPresent, true);
  realm.detach(guest, guest.session); tick(realm);
  assert.equal(vessel.actor._activeCrewContext.crewPresent, false);
  assert.equal(vessel.ship.crewWatch.npcHelm, false, 'Unattended ships do not become autonomous mission participants.');
});

test('internal crew reports reach actual occupants while preserving ordinary absent-owner announcements', async () => {
  const { realm, owner, vessel, captains: [, guest] } = await fixture({ count: 2, roles: ['navigator'] });
  const { captain: observer } = await realm.createCaptain('Nearby observer'); ok(realm.attach(observer, { close() {} }));
  Object.assign(realm.vessels.get(observer.ownedVesselId).ship, { x: vessel.ship.x + 400, y: vessel.ship.y + 400, vx: 0, vy: 0 });
  realm._landCharacter(owner, vessel.systemId, 'kettle');
  for (const captain of [owner, guest, observer]) { captain.events.length = 0; captain.game.drainEvents(); }
  const actor = realm._actor(vessel); actor.drainEvents();
  actor._event('crew-duty', { contractId: 'legacy-service-watch', text: 'The service watch has returned.' });
  actor._event('service', { id: 'retained-owner-notice', text: 'The ship service record has been updated.' });
  tick(realm);
  const packets = new Map([owner, guest, observer].map(captain => [captain.id, realm.snapshotFor(captain, { compact: true, drainEvents: false })]));
  const internal = captain => packets.get(captain.id).events.filter(event => event.type === 'crew-duty' && event.vesselId === vessel.id);
  assert.ok(internal(guest).some(event => event.category === 'pilot' && event.text.includes('relieve the helm')), 'The real navigator reports to the human on this deck.');
  assert.deepEqual(internal(owner), [], 'An owner ashore must not hear the ship’s internal station reports.');
  assert.deepEqual(internal(observer), [], 'A nearby captain on another hull must not hear the internal report.');
  for (const captain of [owner, guest]) {
    const events = packets.get(captain.id).events;
    assert.ok(events.some(event => event.contractId === 'legacy-service-watch'), 'Legacy contract announcements retain their established recipients.');
    assert.ok(events.some(event => event.id === 'retained-owner-notice'), 'Other owner events retain their established recipients.');
  }
  assert.equal(packets.get(observer.id).events.some(event => event.contractId === 'legacy-service-watch' || event.id === 'retained-owner-notice'), false);
});

test('standing orders require authority aboard the real hull and cannot change an unrelated personal ship', async () => {
  const f = await fixture({ count: 2 }), { realm, owner, vessel, captains: [, guest] } = f;
  const ownShip = realm.vessels.get(guest.ownedVesselId).ship, ownOrders = structuredClone(ownShip.crewOrders);
  ok(realm._command(owner, 'setCrewOrders', { weapons: 'hold' }));
  const initial = structuredClone(vessel.ship.crewOrders);
  assert.equal(realm._command(guest, 'setCrewOrders', { weapons: 'defend', vesselId: vessel.id, captainId: owner.id }).ok, false);
  assert.deepEqual(vessel.ship.crewOrders, initial);
  assert.equal(realm.snapshotFor(guest, { compact: true, drainEvents: false }).state.multiplayer.crewOrdersAllowed, false);
  ok(realm._command(owner, 'setCrewAccess', { captainId: guest.id, allowed: true, roles: ['helm', 'weapons'] }));
  ok(realm._command(guest, 'setCrewOrders', { helm: 'withdraw', engineering: false }));
  assert.equal(vessel.ship.crewOrders.helm, 'withdraw'); assert.equal(vessel.ship.crewOrders.engineering, false);
  assert.deepEqual(ownShip.crewOrders, ownOrders);
  for (const compact of [false, true]) {
    const packet = realm.snapshotFor(guest, { compact, drainEvents: false });
    assert.equal(packet.state.multiplayer.crewOrdersAllowed, true); assert.deepEqual(packet.state.ship.crewOrders, vessel.ship.crewOrders);
  }
  const saved = structuredClone(vessel.ship.crewOrders);
  for (const invalid of [{ weapons: 'attack-everyone' }, { helm: 'teleport' }, { engineering: 'true' }, { weapons: 'hold', crew: [] }]) {
    assert.equal(realm._command(guest, 'setCrewOrders', invalid).ok, false); assert.deepEqual(vessel.ship.crewOrders, saved);
  }
  guest.game.state.person.down = true;
  assert.equal(realm._command(guest, 'setCrewOrders', { weapons: 'defend' }).ok, false); guest.game.state.person.down = false;
  ok(realm._command(owner, 'setCrewAccess', { captainId: guest.id, allowed: true, roles: ['weapons'] }));
  assert.equal(realm._command(guest, 'setCrewOrders', { weapons: 'defend' }).ok, false);
  realm._landCharacter(owner, 'hearth', 'kettle');
  assert.equal(realm._command(owner, 'setCrewOrders', { weapons: 'defend', vesselId: vessel.id }).ok, false);
  assert.deepEqual(vessel.ship.crewOrders, saved);
});

test('saved orders, mount cooldowns and crew identity survive a shared restart; station claims do not', async () => {
  const f = await fixture({ count: 2 }), { realm, owner, vessel, layout, captains: [, guest] } = f;
  ok(realm._command(owner, 'setCrewOrders', { weapons: 'hold', helm: 'withdraw', engineering: false }));
  const crew = realm._crewFor(vessel); crew.find(member => member.role === 'engineer').health = 0; crew.find(member => member.role === 'engineer').status = 'dead';
  vessel.ship.gunneryCooldowns = { fore: 1.7 };
  Object.assign(guest.game.state.person, layout.stations.security); ok(realm._command(guest, 'enterGunnery', {}));
  const orders = structuredClone(vessel.ship.crewOrders), roster = crew.map(({ id, health, status }) => ({ id, health, status }));
  const resumed = new Realm({ id: realm.id, snapshot: realm.document(), persistence: storage() }), physical = resumed.vessels.get(vessel.id);
  assert.deepEqual(physical.ship.crewOrders, orders); near(physical.ship.gunneryCooldowns.fore, 1.7);
  assert.deepEqual(resumed._crewFor(physical).map(({ id, health, status }) => ({ id, health, status })), roster);
  const returning = resumed.captains.get(guest.id); ok(resumed.attach(returning, { close() {} }));
  assert.equal(returning.game.state.stationView, null);
  const packet = resumed.snapshotFor(returning, { drainEvents: false });
  assert.deepEqual(packet.state.ship.crewOrders, orders); assert.equal(packet.state.ship.id, vessel.id);
  tick(resumed); near(physical.ship.gunneryCooldowns.fore, 1.6);
  assert.deepEqual(resumed._crewFor(physical).map(({ id, health, status }) => ({ id, health, status })), roster);
});

test('engineering repairs and visible NPC positions belong to one actual deck, independent of occupant count', async () => {
  const single = await fixture({ count: 1, roles: ['engineer'] }), shared = await fixture({ count: 3, roles: ['engineer'] });
  const prepare = f => {
    ok(f.realm._command(f.owner, 'enterCabin', {}));
    const sections = ensureDamageControl(f.vessel.ship).sections, engineer = f.realm._crewFor(f.vessel)[0];
    const section = sections.slice().sort((a, b) => Math.hypot(a.x - engineer.x, a.y - engineer.y) - Math.hypot(b.x - engineer.x, b.y - engineer.y))[0];
    Object.assign(section, { fire: 60, damage: 55, breach: 0 }); Object.assign(engineer, { x: section.x, y: section.y });
    f.realm._inventoryFor(f.vessel).cargo.ore = 8;
    return section;
  };
  const a = prepare(single), b = prepare(shared);
  tick(single.realm, 100); tick(shared.realm, 100);
  assert.ok(a.fire < 50, 'NPC suppression must make more progress than natural fire decay.');
  near(a.fire, b.fire); near(a.damage, b.damage);
  near(single.vessel.ship.energy, shared.vessel.ship.energy);
  assert.equal(single.realm._inventoryFor(single.vessel).cargo.ore, shared.realm._inventoryFor(shared.vessel).cargo.ore);
  const engineer = shared.realm._crewFor(shared.vessel)[0];
  for (const captain of shared.captains) {
    const surface = shared.realm._surface(captain), entity = surface.entities.find(item => item.data?.crewId === engineer.id);
    assert.ok(entity); near(entity.x, engineer.x); near(entity.y, engineer.y);
    const packet = shared.realm.snapshotFor(captain, { compact: true, drainEvents: false }), projected = packet.state.interior.location.crew.find(member => member.id === engineer.id);
    near(projected.x, engineer.x); near(projected.y, engineer.y);
  }
});

test('Navy personnel can see the working crew without acquiring command of the employer ship', async () => {
  const realm = new Realm({ id: 'CREWNAVY', seed: 'active-crew-navy', persistence: storage() });
  const { captain } = await realm.createCaptain('Rating', { startMode: 'hardcore' }); ok(realm.attach(captain, { close() {} }));
  const recruiter = () => {
    const entity = realm._surface(captain).entities.find(item => item.id === MILITARY_RECRUITER.id); assert.ok(entity);
    Object.assign(captain.game.state.person, { x: entity.x, y: entity.y }); captain.game.state.pendingEncounter = null; return entity.id;
  };
  ok(realm._command(captain, 'militaryCareerAction', { action: 'join', branchId: 'navy', entityId: recruiter() }));
  ok(realm._command(captain, 'militaryCareerAction', { action: 'start', entityId: recruiter() }));
  const vessel = realm.vessels.get(captain.aboard), before = structuredClone(vessel.ship.crewOrders);
  assert.ok(vessel.npcContractId);
  assert.equal(realm._command(captain, 'setCrewOrders', { helm: 'withdraw' }).ok, false);
  assert.deepEqual(vessel.ship.crewOrders, before);
  const packet = realm.snapshotFor(captain, { drainEvents: false });
  assert.equal(packet.state.multiplayer.crewOrdersAllowed, false); assert.ok(packet.state.crew.some(member => member.serviceCrew));
});
