import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../dist/engine.mjs';
import { EARTH_CAMPAIGN, EARTH_CAMPAIGN_ID } from '../dist/earth-campaign-content.mjs';
import { earthStageTarget } from '../dist/earth-campaign-rules.mjs';

const ok = result => { assert.equal(result?.ok, true, result?.reason); return result; };
const record = game => game.state.narrative.quests[EARTH_CAMPAIGN_ID];
const stage = game => EARTH_CAMPAIGN.stages[record(game).stage];
const act = (game, action = 'advance') => game.threadAction({ threadId: EARTH_CAMPAIGN_ID, action });
function move(game, systemId) { game._persistRuntime(); game.state.systemId = systemId; game._loadSystem(systemId); }

test('real solo hull destruction preserves the survivor at a local recovery rendezvous across save and replacement', () => {
  let game = new Game('solo-survivor-loss');
  game.state.credits = 2000; ok(act(game, 'accept'));
  record(game).stage = EARTH_CAMPAIGN.stages.findIndex(step => step.id === 'sable-rescue');
  move(game, 'sable'); Object.assign(game.state.ship, earthStageTarget(game, stage(game))); ok(act(game));
  record(game).stage = EARTH_CAMPAIGN.stages.findIndex(step => step.id === 'bastion-drop');
  move(game, 'nacre'); const port = game.system.bodies.find(body => body.id === 'bastion');
  Object.assign(game.state.ship, { x: port.x + port.radius + 20, y: port.y });
  const lostId = game.state.ship.id, before = game.state.credits;
  game._damageShip(999999);
  assert.equal(game.ownsShip, false); assert.notEqual(game.state.ship.id, lostId);
  assert.equal(record(game).earth.passenger, null); assert.equal(record(game).earth.recoveries, 1);
  assert.equal(record(game).earth.recovery.systemId, 'nacre'); assert.equal(record(game).earth.recovery.anchorBody, 'bastion');
  assert.equal(game.state.credits, before); assert.equal(stage(game).id, 'sable-rescue');
  const target = earthStageTarget(game, stage(game));
  game = Game.fromSave(game.save()); assert.deepEqual(earthStageTarget(game, stage(game)), target);
  ok(game.buyShip('sparrow')); ok(game.launch());
  Object.assign(game.state.ship, target); ok(act(game));
  assert.equal(stage(game).id, 'bastion-drop'); assert.equal(record(game).earth.passenger.shipId, game.state.ship.id);
  assert.equal(record(game).earth.recovery, null);
});

test('medical evacuation of an ashore captain leaves the survivor in the intact carrying hull', () => {
  const game = new Game('solo-survivor-medical'); ok(act(game, 'accept'));
  record(game).stage = EARTH_CAMPAIGN.stages.findIndex(step => step.id === 'tinbell-rescue');
  Object.assign(game.state.ship, earthStageTarget(game, stage(game))); ok(act(game));
  const passenger = structuredClone(record(game).earth.passenger), port = game.system.bodies.find(body => body.id === 'kettle');
  Object.assign(game.state.ship, { x: port.x, y: port.y + port.radius + 60 }); ok(game.dock('kettle'));
  game.state.person.health = 0; game.state.person.down = true;
  ok(game.recoverMedicalCasualty('Station medics recovered you.'));
  assert.deepEqual(record(game).earth.passenger, passenger);
  assert.equal(record(game).earth.recoveries, 0); assert.equal(record(game).earth.recovery, null);
  assert.equal(stage(game).id, 'kettle-drop'); assert.equal(game.narrativeBerths(), 1);
});
