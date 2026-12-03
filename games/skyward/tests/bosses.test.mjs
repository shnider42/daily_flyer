import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightSimulation, surfaceHeight, terrainHeight } from '../public/sim.mjs';
import { BOSS_OPERATIONS } from '../public/boss-operations.mjs';
import { BOSS_PROFILES, advanceBosses, updateBossObjective } from '../public/bosses.mjs';
import { getAircraft } from '../public/campaign.mjs';
import { basis, orientationFromEuler } from '../public/orientation.mjs';

const mission = id => structuredClone(BOSS_OPERATIONS.find(item => item.id === id));
const encounter = (id = 'op-iron-anvil') => new FlightSimulation(mission(id));
const component = (sim, key) => sim.targets.find(target => target.bossId && target.key === key);
const disable = (sim, key) => sim._damage(component(sim, key), 10000, 'gun', sim.player.id, sim.player);
// Advance the encounter clock independently of flying the pilot. Weapon-hit and
// touchdown tests below use the real fixed-step flight loop instead.
function encounterTime(sim, seconds) {
  for (let elapsed = 0; elapsed < seconds && sim.status === 'flying'; elapsed += .05) {
    sim.time += .05; advanceBosses(sim, .05); sim._updateObjective(.05);
  }
}
function fly(sim, seconds, input = { throttle: .6 }) {
  for (let elapsed = 0; elapsed < seconds && sim.status === 'flying'; elapsed += .05) sim.step(.05, input);
}
function aimAt(sim, target, range = 1100) {
  Object.assign(sim.player, { x: target.x, y: target.y, z: target.z - range, heading: 0, pitch: 0, roll: 0,
    orientation: orientationFromEuler(0, 0, 0), speed: 230, throttle: .6, onGround: false, gear: false,
    brake: false, flaps: false, engine: true, verticalSpeed: 0, settlingSpeed: 0 });
  sim.targetId = target.id; sim.player.targetId = target.id; sim.radarOn = true;
}
function touchdown(sim) {
  const runway = sim.mission.runways[sim.mission.goal.destinationRunway], p = sim.player, before = p.landings;
  Object.assign(p, { x: runway.x, z: runway.z, y: runway.y + 3.08, heading: runway.heading, pitch: -.015, roll: 0,
    orientation: orientationFromEuler(runway.heading, -.015, 0), speed: getAircraft(p.aircraft).stallSpeed * 1.15,
    throttle: 0, engine: true, gear: true, flaps: true, onGround: false, everAirborne: true,
    verticalSpeed: -3, settlingSpeed: -3, vx: 0, vz: 0, brake: false });
  sim.step(.05, { throttle: 0 });
  assert.equal(p.crashed, undefined, p.crashCause);
  assert.equal(p.onGround, true); assert.equal(p.landings, before + 1);
  assert.equal(p.lastLanding.safe, true);
  p.brake = true; fly(sim, 8, { throttle: 0 });
}
function finishFortress(sim) { disable(sim, 'payload'); encounterTime(sim, .05); }
function startDescent(sim) {
  disable(sim, 'engine-left'); disable(sim, 'engine-right'); encounterTime(sim, .05);
  assert.equal(sim.bossState.stage, 'descent'); assert.equal(sim.bosses[0].phase, 'descent');
}
function squadron(id, localId = 'lead') {
  const players = ['lead', 'wing', 'three', 'four'].map((name, index) => ({ id: name, name,
    aircraft: index === 3 ? 'f16' : 'f18', startMode: 'airborne', connected: true }));
  const sim = encounter(id);
  sim.configureMultiplayer({ mode: 'squadron', config: { lives: 3 }, players, playerId: localId, hostId: 'lead', runId: 'boss-sortie' });
  return sim;
}

test('all three boss operations construct safe encounters with independently targetable systems', () => {
  assert.equal(BOSS_OPERATIONS.length, 3);
  assert.deepEqual(new Set(BOSS_OPERATIONS.map(item => item.bossEncounter.type)), new Set(['fortress', 'carrier', 'jammer']));
  for (const operation of BOSS_OPERATIONS) {
    const sim = encounter(operation.id), boss = sim.bosses[0], profile = BOSS_PROFILES[boss.type];
    assert.equal(sim.status, 'flying'); assert.equal(sim.mission.goal.task, 'boss');
    assert.equal(boss.components.length, profile.parts.length);
    assert.equal(new Set(boss.components.map(part => part.id)).size, profile.parts.length);
    assert.equal(boss.maxHealth, profile.parts.reduce((sum, part) => sum + part.health, 0));
    assert.ok(sim.player.y > surfaceHeight(sim.player.x, sim.player.z, sim.mission) + 150);
    assert.ok(sim.mission.runways[sim.mission.goal.destinationRunway]);
    for (const part of boss.components) {
      const target = component(sim, part.key);
      assert.equal(target.type, 'boss-component'); assert.equal(target.componentId, part.id);
      assert.equal(target.bossId, boss.id); assert.equal(target.health, part.health);
      assert.ok(target.airborne && target.alive && target.active && target.hitRadius > 0);
      assert.ok(Math.hypot(target.x - boss.x, target.y - boss.y, target.z - boss.z) < boss.span);
    }
    const position = { x: boss.x, y: boss.y, z: boss.z };
    fly(sim, .5);
    assert.ok(Math.hypot(boss.x - position.x, boss.z - position.z) > 20, 'boss travels during normal flight');
    for (const part of boss.components) {
      const target = component(sim, part.key);
      assert.deepEqual([target.x, target.y, target.z], [part.x, part.y, part.z]);
    }
  }
});

test('boss hit volumes follow full heading, pitch and bank in the aircraft coordinate system', () => {
  for (const operation of BOSS_OPERATIONS) {
    const sim = encounter(operation.id), boss = sim.bosses[0];
    Object.assign(boss, { heading: 1.13, pitch: -.1, roll: .23 });
    sim._damage(component(sim, 'engine-left'), 1, 'gun', sim.player.id);
    const axes = basis(orientationFromEuler(boss.heading, boss.pitch, boss.roll));
    for (const part of boss.components) for (const axis of ['x', 'y', 'z']) {
      const expected = boss[axis] - axes.right[axis] * part.local.x
        + axes.up[axis] * part.local.y + axes.forward[axis] * part.local.z;
      assert.ok(Math.abs(part[axis] - expected) < 1e-8, `${boss.type}/${part.key} ${axis} remains on the rendered airframe`);
      assert.equal(component(sim, part.key)[axis], part[axis]);
    }
  }
});

test('normal gun and guided missile actions damage the selected moving boss component', () => {
  const sim = encounter(), target = component(sim, 'engine-left');
  const health = target.health, beforeStores = { ammo: sim.player.ammo, missiles: sim.player.missiles };
  aimAt(sim, target, 400);
  assert.equal(sim.action('fire'), true);
  assert.equal(target.health, health - sim.aircraft.gun.damage);
  assert.equal(sim.player.ammo, beforeStores.ammo - 1);
  sim.lockProgress = 1;
  assert.equal(sim.action('missile'), true);
  const missile = sim.projectiles.find(item => item.type === 'missile');
  assert.equal(missile.targetId, target.id);
  assert.equal(sim.player.missiles, beforeStores.missiles - 1);
  fly(sim, 3);
  assert.ok(missile.life <= 0, 'a swept missile impact consumes the actual projectile');
  assert.equal(target.health, Math.max(0, health - sim.aircraft.gun.damage - sim.aircraft.missileDamage));
  assert.equal(component(sim, 'engine-right').health, component(sim, 'engine-right').initialHealth);
});

test('component damage rejects invalid amounts, synchronizes health and scores destruction once', () => {
  const sim = encounter(), target = component(sim, 'turret-left'), before = sim.score;
  for (const amount of [NaN, Infinity, -100, 0]) sim._damage(target, amount, 'gun', sim.player.id);
  assert.equal(target.health, target.initialHealth);
  disable(sim, target.key);
  assert.equal(target.alive, false); assert.equal(target.active, false); assert.equal(target.disabled, true);
  assert.equal(sim.bosses[0].components.find(part => part.key === target.key).health, 0);
  assert.equal(sim.score, before + 150);
  disable(sim, target.key); assert.equal(sim.score, before + 150);
});

test('radar and battery damage change guided fire, approach safety and damage to the defended objective', () => {
  const sim = encounter(), boss = sim.bosses[0];
  boss.heading = 0;
  Object.assign(sim.player, { x: boss.x + 600, y: boss.y, z: boss.z, onGround: false });
  sim._damage(component(sim, 'engine-left'), 1, 'gun', sim.player.id);
  boss.turretTimer = 0; boss.attackTimer = 0; encounterTime(sim, .05);
  assert.equal(sim.bossState.defense, 88);
  assert.equal(sim.projectiles.filter(item => item.type === 'missile' && item.seeker === 'radar').length, 1);
  disable(sim, 'radar'); sim.projectiles = [];
  boss.turretTimer = 0; boss.attackTimer = 0; encounterTime(sim, .05);
  assert.equal(sim.bossState.defense, 83, 'without tracking radar, strikes lose precision');
  assert.equal(sim.projectiles.filter(item => item.type === 'missile').length, 0);
  assert.equal(sim.projectiles.filter(item => item.type === 'bullet').length, 1);
  disable(sim, 'turret-left'); sim.projectiles = [];
  boss.turretTimer = 0; encounterTime(sim, .05);
  assert.equal(sim.projectiles.length, 0, 'the disabled battery opens its side of the aircraft');
  assert.ok(component(sim, 'turret-right').health > 0, 'the opposite battery remains intact');
});

test('a lost engine slows a boss and each fortress victory path ends attacks without an airborne mission win', () => {
  for (const route of ['payload', 'engines']) {
    const sim = encounter(), boss = sim.bosses[0], initialSpeed = boss.speed;
    if (route === 'payload') disable(sim, 'payload');
    else {
      disable(sim, 'engine-left'); encounterTime(sim, .05);
      assert.ok(boss.speed < initialSpeed && boss.speed > 0); assert.equal(sim.bossState.stage, 'engage');
      disable(sim, 'engine-right');
    }
    encounterTime(sim, .05);
    assert.equal(sim.bossState.stage, 'return'); assert.equal(sim.bossState.outcome, 'disabled');
    assert.equal(sim.status, 'flying'); assert.equal(sim.phase, 'landing');
    assert.equal(boss.phase, 'retreat');
    const score = sim.score, defense = sim.bossState.defense, reserve = boss.escortReserve;
    boss.attackTimer = 0; boss.launchTimer = 0; encounterTime(sim, 20);
    assert.equal(sim.bossState.defense, defense); assert.equal(boss.escortReserve, reserve); assert.equal(sim.score, score);
    assert.ok(sim.targets.filter(target => target.bossId).every(target => target.narrative));
  }
});

test('jamming weakens per antenna, guns remain functional, and the command aircraft withdraws', () => {
  const sim = encounter('op-dead-air');
  assert.equal(sim._interference, .65);
  disable(sim, 'antenna-left'); encounterTime(sim, .05);
  assert.equal(sim.bossState.jamming, .325); assert.equal(sim._interference, .325);
  assert.equal(sim.bossState.stage, 'engage');
  const target = component(sim, 'antenna-right'), health = target.health;
  sim.player.systems.components.radar = 0; sim.radarOn = false; aimAt(sim, target, 700); sim.radarOn = false;
  assert.equal(sim.action('fire'), true); assert.ok(target.health < health, 'visual guns work with a disabled radar');
  disable(sim, 'antenna-right'); encounterTime(sim, .05);
  assert.equal(sim.bossState.jamming, 0); assert.equal(sim.bossState.outcome, 'withdrawn');
  assert.equal(sim.bossState.stage, 'return'); assert.equal(sim.status, 'flying');
});

test('escort aircraft are finite, and disabling both carrier bays stops new launches', () => {
  for (const operation of BOSS_OPERATIONS) {
    const sim = encounter(operation.id), boss = sim.bosses[0], reserve = boss.escortReserve;
    boss.attackTimer = 10000;
    for (let wave = 0; wave < reserve + 3; wave++) {
      for (const enemy of sim.enemies) { enemy.health = 0; enemy.alive = false; }
      boss.launchTimer = 0; encounterTime(sim, .05);
    }
    assert.equal(sim.enemies.filter(enemy => enemy.bossEscort === boss.id).length, reserve);
    assert.equal(boss.escortReserve, 0);
  }
  const carrier = encounter('op-undertow'), boss = carrier.bosses[0];
  disable(carrier, 'bay-left'); boss.launchTimer = 0; encounterTime(carrier, .05);
  assert.equal(carrier.enemies.length, 1, 'the surviving bay can still launch');
  const remaining = boss.escortReserve;
  disable(carrier, 'bay-right'); boss.launchTimer = 0; encounterTime(carrier, .05);
  assert.equal(carrier.enemies.length, 1); assert.equal(boss.escortReserve, remaining);
});

test('carrier descent introduces a new objective and flight controls can divert the wreck', () => {
  const sim = encounter('op-undertow'); startDescent(sim);
  const altitude = sim.bosses[0].y;
  assert.equal(sim.phase, 'evacuation'); assert.match(sim.objective, /descending/);
  assert.ok(sim.bossState.checkpointRequested >= 2);
  disable(sim, 'controls'); encounterTime(sim, 105);
  assert.ok(sim.bosses[0].y < altitude); assert.equal(sim.bossState.redirected, true);
  assert.equal(sim.bossState.outcome, 'destroyed'); assert.equal(sim.bossState.stage, 'return');
  assert.equal(sim.bosses[0].phase, 'destroyed'); assert.equal(sim.status, 'flying');
  assert.equal(sim.bossState.defense, 100);
});

test('carrier evacuation corridor gives a partial victory even after earlier fleet damage', () => {
  const sim = encounter('op-undertow'); sim.bossState.defense = 40;
  disable(sim, 'bay-left'); disable(sim, 'bay-right'); startDescent(sim); encounterTime(sim, 105);
  assert.equal(sim.bossState.escapeProgress, 1); assert.equal(sim.bossState.redirected, false);
  assert.equal(sim.bossState.outcome, 'partial'); assert.equal(sim.bossState.stage, 'return');
  assert.equal(sim.status, 'flying'); assert.ok(sim.bossState.defense > 0 && sim.bossState.defense < 40);
});

test('destroying flight controls just above land cannot instantly declare an open-water diversion', () => {
  const sim = encounter('op-undertow'); startDescent(sim);
  const boss = sim.bosses[0];
  assert.ok(terrainHeight(boss.x, boss.z, sim.mission) > 0);
  boss.y = terrainHeight(boss.x, boss.z, sim.mission) + 95;
  disable(sim, 'controls'); encounterTime(sim, 1);
  assert.equal(sim.bossState.redirected, true);
  assert.equal(sim.bossState.outcome, 'partial', 'the wreck must reach real water before a full diversion succeeds');
  assert.ok(terrainHeight(boss.x, boss.z, sim.mission) > 0);
  assert.equal(sim.bossState.defense, 55);
});

test('unredirected descent costs a healthy harbor, but loses an already weakened fleet', () => {
  const healthy = encounter('op-undertow'); startDescent(healthy); encounterTime(healthy, 105);
  assert.equal(healthy.bossState.outcome, 'partial'); assert.equal(healthy.bossState.defense, 55);
  assert.equal(healthy.status, 'flying');
  const damaged = encounter('op-undertow'); damaged.bossState.defense = 40; startDescent(damaged); encounterTime(damaged, 105);
  assert.equal(damaged.bossState.outcome, 'fleet-lost'); assert.equal(damaged.status, 'failed');
  assert.match(damaged.objective, /before a diversion or evacuation/);
});

test('ignored boss strikes can fail the defended objective instead of granting automatic victory', () => {
  const sim = encounter(); sim.bossState.defense = 10; sim.bosses[0].attackTimer = 0;
  encounterTime(sim, .05);
  assert.equal(sim.status, 'failed'); assert.equal(sim.bossState.outcome, 'objective-lost');
  assert.equal(sim.bossState.defense, 0);
});

test('boss mission recovery requires a new safe landing on the designated field and a braked stop', () => {
  const sim = encounter(); finishFortress(sim);
  const runway = sim.mission.runways[0], p = sim.player;
  Object.assign(p, { x: runway.x, y: runway.y + 3, z: runway.z, onGround: true, gear: true,
    brake: true, throttle: 0, speed: 0 });
  updateBossObjective(sim, 3); assert.equal(sim.status, 'flying', 'ground placement is not a new touchdown');
  p.landings++;
  p.lastLanding = { runwayIndex: 0, safe: false }; updateBossObjective(sim, 3);
  assert.equal(sim.status, 'flying', 'unsafe contact is not a recovery');
  p.lastLanding = { runwayIndex: 1, safe: true }; updateBossObjective(sim, 3);
  assert.equal(sim.status, 'flying', 'a landing record on another runway is not accepted');
  p.landings = 0; p.lastLanding = null;
  touchdown(sim);
  assert.equal(sim.status, 'success'); assert.equal(sim.bossState.stage, 'complete');
});

test('each boss mission can complete only after its encounter and a real physical recovery', () => {
  for (const operation of BOSS_OPERATIONS) {
    const sim = encounter(operation.id);
    if (operation.bossEncounter.type === 'fortress') finishFortress(sim);
    else if (operation.bossEncounter.type === 'jammer') {
      disable(sim, 'antenna-left'); disable(sim, 'antenna-right'); encounterTime(sim, .05);
    } else { startDescent(sim); disable(sim, 'controls'); encounterTime(sim, 105); }
    assert.equal(sim.status, 'flying'); assert.equal(sim.phase, 'landing');
    touchdown(sim);
    assert.equal(sim.status, 'success', operation.id); assert.equal(sim.operationState.stage, 'complete');
  }
});

test('host boss state synchronizes to guests and guests cannot advance or damage the shared encounter', () => {
  const host = squadron('op-undertow'), guest = squadron('op-undertow', 'wing');
  disable(host, 'bay-left'); startDescent(host); encounterTime(host, 2);
  const snapshot = host.getSnapshot();
  assert.equal(guest.applySnapshot(snapshot), true); assert.equal(guest.worldAuthority, false);
  assert.deepEqual(guest.bosses, host.bosses); assert.deepEqual(guest.bossState, host.bossState);
  assert.deepEqual(guest.targets, host.targets);
  const frozen = structuredClone({ bosses: guest.bosses, state: guest.bossState, targets: guest.targets, score: guest.score });
  disable(guest, 'controls'); advanceBosses(guest, 30); guest.step(.05, { throttle: .6 });
  assert.deepEqual(guest.bosses, frozen.bosses); assert.deepEqual(guest.bossState, frozen.state);
  assert.deepEqual(guest.targets, frozen.targets); assert.equal(guest.score, frozen.score);
  disable(host, 'controls'); encounterTime(host, 105);
  assert.equal(guest.applySnapshot(host.getSnapshot()), true);
  assert.equal(guest.bossState.stage, 'return'); assert.equal(guest.bossState.outcome, 'destroyed');
});

test('a squadron wingmate can complete recovery using the host-stamped safe landing receipt', () => {
  const sim = squadron('op-iron-anvil'); finishFortress(sim);
  const p = sim.participants.get('wing').pose, runway = sim.mission.runways[0], before = p.landings;
  Object.assign(p, { x: runway.x, y: runway.y + 3.08, z: runway.z, heading: runway.heading, pitch: -.015, roll: 0,
    orientation: orientationFromEuler(runway.heading, -.015, 0), speed: getAircraft(p.aircraft).stallSpeed * 1.15,
    throttle: 0, gear: true, flaps: true, brake: false, onGround: false, verticalSpeed: -3 });
  sim.setRemotePlayers([{ ...p, y: runway.y + 3, onGround: true, landings: 9999, lastLanding: { safe: false, runwayIndex: 7 } }]);
  assert.equal(p.landings, before + 1, 'guest-supplied landing counts cannot replace authority');
  assert.equal(p.lastLanding.safe, true); assert.equal(p.lastLanding.runwayIndex, 0);
  sim.setRemotePlayers([{ ...p, speed: 0, brake: true, throttle: 0 }]);
  updateBossObjective(sim, 2.1);
  assert.equal(sim.status, 'success'); assert.equal(sim.player.onGround, false, 'the shared mission can recover through a surviving wingmate');
});

test('solo encounter checkpoints restore the active branch, health and finite escort reserve', () => {
  const sim = encounter('op-undertow');
  disable(sim, 'bay-left'); startDescent(sim); sim._captureCheckpoint();
  assert.equal(sim.canRestoreCheckpoint, true);
  const reserve = sim.bosses[0].escortReserve;
  disable(sim, 'controls'); sim.player.health = 1;
  assert.equal(sim.restoreCheckpoint(), true); assert.equal(sim.worldAuthority, true);
  assert.equal(sim.bossState.stage, 'descent'); assert.equal(component(sim, 'bay-left').health, 0);
  assert.equal(component(sim, 'engine-left').health, 0); assert.equal(sim.bosses[0].escortReserve, reserve);
  assert.ok(component(sim, 'controls').health > 0); assert.ok(sim.player.health > 1);
  const network = squadron('op-undertow'); startDescent(network); network._captureCheckpoint();
  assert.equal(network.canRestoreCheckpoint, false, 'solo checkpoint controls do not rewind a shared sortie');
});
