import test from 'node:test';
import assert from 'node:assert/strict';
import { Realm } from '../../server/realm.mjs';
import { EARTH_CAMPAIGN, EARTH_CAMPAIGN_ID } from '../../dist/earth-campaign-content.mjs';
import { earthStageTarget } from '../../dist/earth-campaign-rules.mjs';

const persistence = () => ({ kind: 'memory', async save(_id, version) { return { version: version + 1 }; } });
const ok = result => { assert.equal(result?.ok, true, result?.reason || JSON.stringify(result)); return result; };
const record = captain => captain.game.state.narrative.quests[EARTH_CAMPAIGN_ID];
const stage = captain => EARTH_CAMPAIGN.stages[record(captain).stage];
const action = (realm, captain, extra = {}) => realm._command(captain, 'threadAction', { threadId: EARTH_CAMPAIGN_ID, action: 'advance', ...extra });

async function fixture(seed) {
  const realm = new Realm({ id: 'SURV1234', seed, persistence: persistence() });
  const a = (await realm.createCaptain('First rescue captain')).captain;
  const b = (await realm.createCaptain('Following captain')).captain;
  for (const captain of [a, b]) {
    ok(realm.attach(captain, { close() {} }));
    captain.game.state.fleet.owned.push('tern'); captain.game._activateClass('tern', true);
    ok(action(realm, captain, { action: 'accept' }));
  }
  return { realm, a, b };
}

function setStage(captain, id) { record(captain).stage = EARTH_CAMPAIGN.stages.findIndex(step => step.id === id); assert.ok(record(captain).stage >= 0); }
function fly(realm, captain, stageId, vessel = realm.vessels.get(captain.ownedVesselId)) {
  if (stageId) setStage(captain, stageId);
  const target = earthStageTarget(captain.game, stage(captain), record(captain));
  vessel.systemId = target.systemId; vessel.dockedAt = null; vessel.helmOwner = captain.id;
  vessel.grants[captain.id] = { allowed: true, roles: ['helm'], allowBunk: true };
  realm._cabin(captain, vessel); captain.crewRole = 'helm';
  Object.assign(captain.game.state, { mode: 'ship', locationId: null, interior: null });
  realm._bindCaptain(captain); captain.game.syncNarrativeWorld();
  const point = earthStageTarget(captain.game, stage(captain), record(captain));
  Object.assign(vessel.ship, { x: point.x, y: point.y, vx: 0, vy: 0 });
  return vessel;
}
function meet(realm, captain, entityId, systemId = 'hearth', bodyId = 'kettle') {
  realm._landCharacter(captain, systemId, bodyId);
  const entity = realm._surface(captain).entities.find(value => value.id === entityId);
  assert.ok(entity, entityId); Object.assign(captain.game.state.person, { x: entity.x, y: entity.y });
}

test('one physical capsule and berth survive competing captains, an offline carrier and a restart', async () => {
  let { realm, a, b } = await fixture('single-survivor-custody');
  const carrier = fly(realm, a, 'tinbell-rescue'); fly(realm, b, 'tinbell-rescue');
  assert.equal(a.game.system.signals.filter(signal => signal.earthSurvivorId === 'engineer-aru').length, 1);
  ok(action(realm, a));
  assert.equal(realm._passengerBerths(carrier).narrative, 1);
  assert.equal(action(realm, b).ok, false, 'A second pilot at the old capsule cannot create another passenger.');
  assert.equal(record(b).earth.passenger, null);
  const earlyEvidence = structuredClone(b.game.state.knownLore), earlyFlags = structuredClone(b.game.state.flags);
  a.session = null; b.session = null;
  const saved = realm.document(), restored = new Realm({ id: realm.id, snapshot: saved, persistence: persistence() });
  a = restored.captains.get(a.id); b = restored.captains.get(b.id); realm = restored;
  assert.equal(realm.earthSurvivors.people['engineer-aru'].shipId, carrier.id);
  assert.equal(realm._passengerBerths(realm.vessels.get(carrier.id)).narrative, 1);
  assert.equal(record(b).earth.passenger, null);
  assert.deepEqual(b.game.state.knownLore, earlyEvidence); assert.deepEqual(b.game.state.flags, earlyFlags);
  ok(realm.attach(b, { close() {} }));
  meet(realm, b, 'quest:earth-vale');
  const before = b.game.state.credits;
  assert.equal(action(realm, b, { entityId: 'quest:earth-ines' }).ok, false, 'Verification still needs the actual receiving contact.');
  ok(action(realm, b, { entityId: 'quest:earth-vale' }));
  assert.equal(stage(b).id, 'kettle-drop');
  ok(action(realm, b, { entityId: 'quest:earth-vale' }));
  assert.equal(stage(b).id, 'listening-access');
  assert.deepEqual(record(b).earth.delivered, []); assert.deepEqual(record(b).earth.verified, ['engineer-aru']);
  assert.equal(b.game.state.credits, before); assert.equal(b.game.hasFlag('thread:earth_rescued:engineer-aru'), false);
  assert.equal(realm.earthSurvivors.people['engineer-aru'].status, 'aboard', 'Checking custody does not fabricate an arrival.');
});

test('actual handover pays once while another captain verifies the arrival without a second transport', async () => {
  const { realm, a, b } = await fixture('single-survivor-arrival');
  const carrier = fly(realm, a, 'tinbell-rescue'); fly(realm, b, 'tinbell-rescue'); ok(action(realm, a));
  const before = a.game.state.credits;
  carrier.dockedAt = 'kettle'; meet(realm, a, 'quest:earth-vale');
  ok(action(realm, a, { entityId: 'quest:earth-vale' }));
  assert.equal(a.game.state.credits, before + 100);
  assert.equal(realm.earthSurvivors.people['engineer-aru'].status, 'delivered');
  assert.equal(realm._passengerBerths(carrier).narrative, 0);
  const followingCredits = b.game.state.credits, followingEvidence = structuredClone(b.game.state.knownLore);
  assert.equal(stage(b).id, 'tinbell-rescue', 'Arrival does not silently advance another campaign.');
  const board = b.game.narrativeBoard().active.find(thread => thread.id === EARTH_CAMPAIGN_ID);
  assert.equal(board.target.entityId, 'quest:earth-vale'); assert.match(board.objective, /on foot/);
  meet(realm, b, 'quest:earth-vale');
  ok(action(realm, b)); ok(action(realm, b));
  assert.equal(b.game.state.credits, followingCredits); assert.equal(record(b).earth.delivered.length, 0);
  assert.deepEqual(b.game.state.knownLore, followingEvidence);
  assert.equal(realm.earthSurvivors.people['engineer-aru'].deliveredBy, a.id);
});

test('compatible old realms reconcile duplicate named passengers without revoking completed personal work', async () => {
  const { realm, a, b } = await fixture('legacy-survivor-reconcile');
  const carrier = fly(realm, a, 'tinbell-rescue'); ok(action(realm, a));
  setStage(b, 'kettle-drop');
  record(b).earth.passenger = { ...record(a).earth.passenger, shipId: b.ownedVesselId };
  record(a).earth.delivered.push('engineer-aru'); record(a).earth.passenger = null; setStage(a, 'listening-access');
  const saved = realm.document(); delete saved.earthSurvivors;
  const restored = new Realm({ id: realm.id, snapshot: saved, persistence: persistence() });
  const first = restored.captains.get(a.id), follower = restored.captains.get(b.id);
  assert.equal(restored.earthSurvivors.people['engineer-aru'].status, 'delivered');
  assert.deepEqual(record(first).earth.delivered, ['engineer-aru']);
  assert.equal(record(follower).earth.passenger, null); assert.equal(stage(follower).id, 'kettle-drop');
  assert.equal(restored._passengerBerths(restored.vessels.get(carrier.id)).narrative, 0);
  assert.equal(restored._passengerBerths(restored.vessels.get(b.ownedVesselId)).narrative, 0);
  assert.equal(first.game.state.credits, a.game.state.credits); assert.equal(follower.game.state.credits, b.game.state.credits);
});

test('a permitted relief captain can complete the one transport and later hull loss cannot undo that arrival', async () => {
  const { realm, a, b } = await fixture('shared-survivor-handover');
  const carrier = fly(realm, a, 'tinbell-rescue'); fly(realm, b, 'tinbell-rescue'); ok(action(realm, a));
  meet(realm, b, 'quest:earth-vale'); ok(action(realm, b));
  assert.equal(stage(b).id, 'kettle-drop');
  carrier.dockedAt = 'kettle'; carrier.grants[b.id] = { allowed: true, roles: ['helm'], allowBunk: true };
  const before = b.game.state.credits; ok(action(realm, b));
  assert.equal(b.game.state.credits, before + 100); assert.deepEqual(record(b).earth.delivered, ['engineer-aru']);
  assert.equal(realm.earthSurvivors.people['engineer-aru'].deliveredBy, b.id);
  realm._destroyVessel(carrier);
  assert.equal(realm.earthSurvivors.people['engineer-aru'].status, 'delivered');
  assert.equal(record(a).earth.recoveries, 0); assert.equal(stage(a).id, 'kettle-drop');
  assert.equal(record(a).earth.passenger, null);
  meet(realm, a, 'quest:earth-vale'); const firstCredits = a.game.state.credits; ok(action(realm, a));
  assert.equal(a.game.state.credits, firstCredits); assert.deepEqual(record(a).earth.delivered, []);
});

test('carrier loss uses its actual distant system and resumes a completed escort at the delivery leg', async () => {
  let { realm, a, b } = await fixture('distant-survivor-recovery');
  const carrier = fly(realm, a, 'sable-rescue'); ok(action(realm, a));
  setStage(a, 'bastion-drop');
  carrier.systemId = 'nacre';
  const port = realm._room('nacre').runtime.bodies.find(body => body.id === 'bastion');
  Object.assign(carrier.ship, { x: port.x + port.radius + 20, y: port.y });
  meet(realm, a, 'quest:earth-vale'); // The passenger's custodian is ashore in another system.
  const before = a.game.state.credits;
  realm._destroyVessel(carrier);
  assert.equal(a.game.state.systemId, 'hearth');
  assert.equal(record(a).earth.recovery.systemId, 'nacre'); assert.equal(record(a).earth.recovery.anchorBody, 'bastion');
  assert.equal(stage(a).id, 'sable-rescue'); assert.equal(a.game.state.credits, before);
  let target = earthStageTarget(a.game, stage(a), record(a)); assert.equal(target.systemId, 'nacre');
  const saved = realm.document(); realm = new Realm({ id: realm.id, snapshot: saved, persistence: persistence() });
  a = realm.captains.get(a.id); b = realm.captains.get(b.id); ok(realm.attach(a, { close() {} }));
  assert.deepEqual(earthStageTarget(a.game, stage(a), record(a)), target);
  const replacement = realm.vessels.get(b.ownedVesselId); fly(realm, a, null, replacement);
  ok(action(realm, a));
  assert.equal(stage(a).id, 'bastion-drop', 'A completed escort is not replayed after the onward pickup.');
  assert.equal(record(a).earth.passenger.shipId, replacement.id); assert.equal(record(a).earth.recovery, null);
  assert.equal(realm._passengerBerths(replacement).narrative, 1); assert.equal(a.game.state.credits, before);
});

test('only a successful physical Sol capsule transfer marks the carrying hull for containment screening', async () => {
  const { realm, a, b } = await fixture('screened-survivor-transfer');
  const carrier = fly(realm, a, 'sol-rescue');
  const oldBerths = carrier.ship.berths; carrier.ship.berths = 1;
  assert.equal(action(realm, a).code, 'capacity'); assert.equal(carrier.ship.solScreening?.pending, undefined);
  carrier.ship.berths = oldBerths; ok(action(realm, a));
  assert.equal(carrier.ship.solScreening.pending, true); assert.equal(carrier.ship.solScreening.contained, true);
  setStage(b, 'sol-rescue'); b.game._flag('vault_recovered'); b.game._flag('homeward_signal'); b.game._flag('threshold_answered');
  meet(realm, b, 'quest:earth-lio', 'sol', 'earth');
  const before = structuredClone(realm.vessels.get(b.ownedVesselId).ship.solScreening);
  ok(action(realm, b));
  assert.deepEqual(realm.vessels.get(b.ownedVesselId).ship.solScreening, before, 'Reading custody is not a material transfer.');
});

test('another captain’s onward pickup preserves each captain’s own completed escort work', async () => {
  const { realm, a, b } = await fixture('relief-handoff-after-loss');
  const carrier = fly(realm, a, 'sable-rescue'); ok(action(realm, a));
  setStage(a, 'bastion-drop'); carrier.systemId = 'nacre';
  meet(realm, a, 'quest:earth-vale');
  realm._destroyVessel(carrier);
  assert.equal(record(a).earth.recovery.resumeStage, EARTH_CAMPAIGN.stages.findIndex(step => step.id === 'bastion-drop'));
  const onwardCarrier = fly(realm, b, 'sable-rescue'); ok(action(realm, b));
  assert.equal(stage(b).id, 'sable-escort', 'A later captain still completes their own unperformed relief work.');
  assert.equal(realm.earthSurvivors.people['witness-sada'].shipId, onwardCarrier.id);
  meet(realm, a, 'quest:earth-sef', 'nacre', 'bastion'); const before = a.game.state.credits;
  ok(action(realm, a));
  assert.equal(stage(a).id, 'bastion-drop', 'An explicit custody check keeps the original captain’s completed escort.');
  assert.equal(record(a).earth.recovery, null); assert.equal(record(a).earth.passenger, null);
  ok(action(realm, a));
  assert.equal(a.game.state.credits, before); assert.deepEqual(record(a).earth.delivered, []);
  assert.equal(realm.earthSurvivors.people['witness-sada'].status, 'aboard');
});

test('an escort’s passenger display follows a relief crew’s actual handover without completing the escort', async () => {
  const { realm, a, b } = await fixture('relief-handoff-during-escort');
  const carrier = fly(realm, a, 'sable-rescue'); ok(action(realm, a));
  setStage(b, 'sable-rescue'); meet(realm, b, 'quest:earth-sef', 'nacre', 'bastion'); ok(action(realm, b));
  setStage(b, 'bastion-drop');
  carrier.systemId = 'nacre'; carrier.dockedAt = 'bastion';
  carrier.grants[b.id] = { allowed: true, roles: ['helm'], allowBunk: true };
  ok(action(realm, b));
  const board = a.game.narrativeBoard().active.find(thread => thread.id === EARTH_CAMPAIGN_ID);
  assert.equal(board.stageId, 'sable-escort');
  assert.equal(board.campaign.carriedPassenger, null, 'An older personal pickup record cannot claim someone is still aboard.');
  assert.match(board.text, /Its own crew/); assert.doesNotMatch(board.text, /passenger seat/);
  assert.deepEqual(record(a).earth.delivered, []);
});
