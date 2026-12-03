import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT } from '../public/campaign.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { terrainHeight, surfaceHeight } from '../public/terrain.mjs';
import { THEATER_OPERATIONS, getTheaterOperation } from '../public/theater-operations.mjs';
import { initializeBattlefield, advanceBattlefield, updateTheaterObjective, battlefieldSummary, BATTLEFIELD_UNIT_LIMIT } from '../public/battlefield.mjs';
import { OPERATIONS } from '../public/operations.mjs';
import { advanceBosses } from '../public/bosses.mjs';
import { createSkywardServer, PROTOCOL_VERSION } from '../server.mjs';
import { WebSocket } from '../vendor/ws/wrapper.mjs';
import { orientationFromEuler } from '../public/orientation.mjs';

const unit = (sim, id) => sim.targets.find(target => target.id === id);
const air = (sim, id) => sim.enemies.find(target => target.id === id);
const kill = target => Object.assign(target, { health: 0, alive: false, active: false });
const make = id => {
  const sim = new FlightSimulation(structuredClone(getTheaterOperation(id)));
  if (!sim.battlefield) initializeBattlefield(sim);
  updateTheaterObjective(sim, 0);
  return sim;
};
function tick(sim, seconds, step = .05) {
  for (let elapsed = 0; elapsed < seconds - 1e-8 && sim.status === 'flying'; elapsed += step) {
    const dt = Math.min(step, seconds - elapsed); sim.time += dt;
    advanceBattlefield(sim, dt); updateTheaterObjective(sim, dt);
  }
}
function stopAt(sim, index, { newLanding = true } = {}) {
  const runway = sim.mission.runways[index], p = sim.player;
  Object.assign(p, { x: runway.x + (runway.carrier ? -5 : 0), z: runway.z, y: surfaceHeight(runway.x, runway.z, sim.mission) + 3,
    onGround: true, everAirborne: true, speed: 0, throttle: 0, brake: true, gear: true });
  if (newLanding) {
    p.landings = (p.landings || 0) + 1;
    p.lastLanding = { runwayIndex: index, safe: true, hover: false, time: sim.time };
  }
}
const squadronRoster = ['f18', 'f16', 'a10', 'f14'].map((aircraft, index) => ({
  id: `pilot-${index}`, name: `Pilot ${index + 1}`, aircraft, startMode: 'airborne', connected: true,
  loadout: ['balanced', 'intercept', 'strike', 'recon'][index],
}));
function squadron(sim, local = 'pilot-0') {
  sim.configureMultiplayer({ mode: 'squadron', players: squadronRoster, playerId: local, hostId: 'pilot-0',
    runId: 'battlefield-squadron', config: { lives: 3 } });
  return sim;
}
function acceptedLanding(sim, pilotId, index) {
  const record = sim.participants.get(pilotId), r = sim.mission.runways[index];
  const x = r.x + (r.carrier ? -5 : 0), z = r.z, y = surfaceHeight(x, z, sim.mission) + 3;
  Object.assign(record.pose, { x, z, y: y + 4, onGround: false });
  sim.setRemotePlayers([{ id: pilotId, lifeId: record.lifeId, x, y, z, heading: r.heading, pitch: 0, roll: 0,
    verticalSpeed: -2, speed: 0, throttle: 0, brake: true, gear: true, onGround: true }]);
  assert.equal(record.alive, true); assert.equal(record.pose.lastLanding?.safe, true);
  assert.equal(record.pose.lastLanding.runwayIndex, index);
}

test('theater operations use existing aircraft, bounded forces, useful alternatives and distinct regions', () => {
  assert.equal(THEATER_OPERATIONS.length, 3);
  assert.deepEqual(THEATER_OPERATIONS.map(m => m.regionId), ['coastal', 'alpine', 'industrial']);
  assert.equal(getTheaterOperation('missing'), null);
  for (const mission of THEATER_OPERATIONS) {
    assert.ok(AIRCRAFT[mission.aircraft]);
    assert.equal(mission.goal.task, 'theater');
    assert.ok(mission.targets.length <= BATTLEFIELD_UNIT_LIMIT);
    assert.ok(mission.start.y > surfaceHeight(mission.start.x, mission.start.z, mission) + 150);
    assert.ok(mission.runways[mission.goal.destinationRunway]);
    const sim = make(mission.id);
    assert.equal(sim.status, 'flying'); assert.ok(sim.objective.length > 8);
    assert.ok(battlefieldSummary(sim));
  }
});

test('opposing ground units engage without the player and never award NPC kills to the pilot', () => {
  const sim = make('op-breakwater'), friendly = unit(sim, 'bw-escort-1'), enemy = unit(sim, 'bw-blocker-1');
  sim.player.x = -100000; sim.player.z = -100000;
  friendly.x = enemy.x; friendly.z = enemy.z - 200;
  friendly.y = Math.max(0, terrainHeight(friendly.x, friendly.z, sim.mission)) + 5;
  const friendlyHealth = friendly.health, enemyHealth = enemy.health, score = sim.score;
  tick(sim, 13);
  assert.ok(enemy.health < enemyHealth, 'escort actually damages a hostile unit');
  assert.ok(friendly.health < friendlyHealth, 'hostile armor returns fire');
  assert.equal(sim.score, score, 'background damage does not award pilot score');
  assert.ok(friendly.lastShot?.to && enemy.lastShot?.to, 'both shots expose bounded visual receipts');
  for (const attacker of sim.targets.filter(t => t.attackTargetId)) {
    assert.notEqual(unit(sim, attacker.attackTargetId)?.faction, attacker.faction);
  }
});

test('transport is pinned by artillery and resumes its route when the covering threats are removed', () => {
  const sim = make('op-breakwater'), transport = unit(sim, 'bw-transport-1');
  const before = { x: transport.x, z: transport.z };
  tick(sim, 1);
  assert.equal(transport.order, 'pinned');
  assert.equal(transport.x, before.x); assert.equal(transport.z, before.z);
  for (const threat of sim.targets.filter(t => t.blocksRoute)) kill(threat);
  tick(sim, 5);
  assert.equal(transport.order, 'advance'); assert.ok(transport.z > before.z + 90);
  assert.ok(sim.battlefield.convoyProgress > 0);
});

test('destroying linked radar suppresses only the dependent battery', () => {
  const sim = make('op-breakwater');
  tick(sim, .2);
  assert.equal(unit(sim, 'bw-sam-linked').hazardDisabled, false);
  kill(unit(sim, 'bw-radar')); tick(sim, .2);
  assert.equal(unit(sim, 'bw-sam-linked').hazardDisabled, true);
  assert.notEqual(unit(sim, 'bw-sam-mobile').hazardDisabled, true, 'independent seeker remains active');
  const events = sim.events.filter(event => /lost its radar link/.test(event.text));
  tick(sim, 1); assert.equal(sim.events.filter(event => /lost its radar link/.test(event.text)).length, events.length);
});

test('counterattack is telegraphed, creates each bomber once and requests a solo checkpoint', () => {
  const sim = make('op-breakwater');
  sim.battlefield.elapsed = 109.9; tick(sim, .2);
  assert.equal(sim.battlefield.counterattackWarning, true);
  assert.equal(sim.battlefield.counterattackLaunched, undefined);
  sim.battlefield.elapsed = 154.9; tick(sim, .2);
  assert.equal(sim.battlefield.phase, 'counterattack');
  assert.equal(sim.battlefield.checkpointRequested, 1);
  assert.equal(sim.enemies.filter(enemy => enemy.role === 'raider').length, 2);
  tick(sim, 3);
  assert.equal(sim.enemies.filter(enemy => enemy.role === 'raider').length, 2);
});

test('capturing an airfield requires a surviving arrival and defeated perimeter defense', () => {
  const sim = make('op-breakwater'), transport = unit(sim, 'bw-transport-1');
  transport.routeIndex = transport.route.length; transport.x = -1600; transport.z = 6000; transport.order = 'arrived';
  tick(sim, .2); assert.equal(sim.battlefield.airfieldCaptured, false);
  kill(unit(sim, 'bw-blocker-2')); tick(sim, .2);
  assert.equal(sim.battlefield.airfieldCaptured, true);
  assert.equal(sim.battlefield.serviceRunway, 0);
  assert.equal(sim.battlefield.closedRunways.includes(0), false);
});

test('saving only the carrier yields partial recovery and never counts a spawn or wrong-field touchdown', () => {
  const sim = make('op-breakwater');
  kill(unit(sim, 'bw-transport-1')); kill(unit(sim, 'bw-transport-2'));
  sim.battlefield.elapsed = 155; tick(sim, .2);
  for (const enemy of sim.enemies.filter(e => e.role === 'raider')) kill(enemy);
  tick(sim, .2);
  assert.equal(sim.battlefield.outcome, 'partial'); assert.deepEqual(sim.battlefield.recoveryRunways, [1]);
  stopAt(sim, 1, { newLanding: false }); tick(sim, 3);
  assert.equal(sim.status, 'flying', 'placing the plane on a runway does not count as landing');
  stopAt(sim, 0); tick(sim, 3);
  assert.equal(sim.status, 'flying', 'hostile airfield cannot complete recovery');
  stopAt(sim, 1); tick(sim, 2.2);
  assert.equal(sim.status, 'success'); assert.equal(sim.battlefield.phase, 'complete');
  assert.match(sim.objective, /partial success/);
});

test('carrier strike aircraft damage the carrier at arrival and do not reapply an old strike', () => {
  const sim = make('op-breakwater'); sim.battlefield.elapsed = 155; tick(sim, .2);
  const bomber = air(sim, 'bw-raid-1'), carrier = unit(sim, 'bw-carrier'), before = carrier.health;
  Object.assign(bomber, { x: carrier.x, z: carrier.z }); tick(sim, .1);
  assert.equal(carrier.health, before - bomber.attackDamage);
  assert.equal(bomber.escaped, true);
  tick(sim, .5); assert.equal(carrier.health, before - bomber.attackDamage);
});

test('jammer changes shared interference and its loss restores the tactical picture', () => {
  const sim = make('op-broken-signal'); sim.battlefield.elapsed = 65; tick(sim, .2);
  assert.equal(sim.battlefield.signalJammed, true); assert.ok(sim.battlefield.jamming > .5);
  assert.equal(sim.enemies.filter(e => e.role === 'jammer').length, 1);
  kill(air(sim, 'bs-jammer')); tick(sim, .2);
  assert.equal(sim.battlefield.signalJammed, false); assert.equal(sim.battlefield.jamming, 0);
  assert.match(sim.events.at(-1).text, /restored/);
});

test('protecting the relay provides a second way to restore the shared link', () => {
  const sim = make('op-broken-signal'); sim.battlefield.elapsed = 125; tick(sim, .2);
  assert.ok(air(sim, 'bs-relay')); assert.equal(sim.battlefield.signalJammed, true);
  tick(sim, 46);
  assert.equal(sim.battlefield.relayProgress, 1); assert.equal(sim.battlefield.signalJammed, false);
  assert.ok(air(sim, 'bs-jammer').health > 0, 'jammer need not be destroyed');
});

test('visual reconnaissance remains possible after loss of the reconnaissance aircraft', () => {
  const sim = make('op-broken-signal'), command = unit(sim, 'bs-command');
  kill(air(sim, 'bs-recon')); command.speed = 0;
  Object.assign(sim.player, { x: command.x, z: command.z, y: command.y + 700 });
  tick(sim, 35);
  assert.equal(sim.battlefield.commandIdentified, true);
  assert.match(command.label, /CONFIRMED/);
  kill(command); tick(sim, .2);
  assert.equal(sim.battlefield.outcome, 'decisive');
  assert.equal(sim.battlefield.phase, 'recovery');
});

test('identified command escape is partial success; an unidentified escape fails the objective', () => {
  for (const identified of [false, true]) {
    const sim = make('op-broken-signal'), command = unit(sim, 'bs-command');
    sim.battlefield.commandIdentified = identified;
    command.routeIndex = command.route.length; command.order = 'arrived'; tick(sim, .2);
    assert.equal(sim.battlefield.outcome, identified ? 'partial' : 'failed');
    assert.equal(sim.battlefield.phase, 'recovery');
    assert.equal(sim.status, 'flying', 'flight remains under pilot control for the return');
  }
});

test('Long Way Home offers diversion without requiring more ammunition and can reopen the home field', () => {
  const sim = make('op-long-way-home');
  assert.equal(sim.player.fuel, 22); assert.ok(sim.player.health < sim.aircraft.health);
  for (const id of sim.mission.theater.strikeIds) kill(unit(sim, id));
  sim.player.ammo = 0; sim.player.missiles = 0; sim.player.bombs = 0; tick(sim, .2);
  assert.equal(sim.battlefield.phase, 'recovery'); assert.deepEqual(sim.battlefield.recoveryRunways, [1]);
  stopAt(sim, 0); tick(sim, 3); assert.equal(sim.status, 'flying', 'closed home runway is not valid');
  for (const enemy of sim.enemies.filter(e => e.role === 'raider')) kill(enemy);
  tick(sim, .2); assert.equal(sim.battlefield.homeSaved, true);
  assert.deepEqual(sim.battlefield.recoveryRunways, [0, 1]);
  stopAt(sim, 0); tick(sim, 2.2); assert.equal(sim.status, 'success');
});

test('guests cannot advance ground combat, trigger a twist, or finish an operation independently', () => {
  const sim = make('op-breakwater'); sim.worldAuthority = false; sim.battlefield.elapsed = 154.9;
  const before = JSON.stringify(sim.targets); tick(sim, 5);
  assert.equal(JSON.stringify(sim.targets), before);
  assert.equal(sim.battlefield.elapsed, 154.9);
  assert.equal(sim.battlefield.counterattackLaunched, undefined);
});

test('battlefield timing and movement agree across render-sized dt batches', () => {
  const fast = make('op-breakwater'), slow = make('op-breakwater');
  for (const sim of [fast, slow]) for (const threat of sim.targets.filter(t => t.blocksRoute)) kill(threat);
  tick(fast, 25, 1 / 60); tick(slow, 25, .05);
  assert.ok(Math.abs(fast.battlefield.elapsed - slow.battlefield.elapsed) < .00001);
  for (const id of fast.mission.theater.convoyIds) {
    assert.ok(Math.abs(unit(fast, id).x - unit(slow, id).x) < .00001);
    assert.ok(Math.abs(unit(fast, id).z - unit(slow, id).z) < .00001);
  }
});

test('real simulation ticks publish moving units and theater phase for a squadron guest', () => {
  const roster = [{ id: 'host', name: 'Host', aircraft: 'f18', startMode: 'airborne' },
    { id: 'guest', name: 'Guest', aircraft: 'f16', startMode: 'airborne' }];
  const host = make('op-breakwater'), guest = make('op-breakwater');
  for (const [sim, playerId] of [[host, 'host'], [guest, 'guest']]) sim.configureMultiplayer({
    mode: 'squadron', players: roster, playerId, hostId: 'host', runId: 'battlefield-sync', config: { lives: 3 },
  });
  for (const target of host.targets.filter(t => t.blocksRoute)) kill(target);
  host.battlefield.elapsed = 154.95;
  for (let i = 0; i < 10; i++) host.step(.05, { throttle: .6 });
  assert.equal(host.battlefield.counterattackLaunched, true);
  assert.equal(guest.applySnapshot(host.getSnapshot()), true);
  assert.deepEqual(guest.battlefield, host.battlefield);
  assert.deepEqual(unit(guest, 'bw-transport-1'), unit(host, 'bw-transport-1'));
  const worldState = JSON.stringify(guest.battlefield), vehicle = { ...unit(guest, 'bw-transport-1') };
  guest.step(.05, { throttle: .6 });
  assert.equal(JSON.stringify(guest.battlefield), worldState, 'guest prediction does not rerun battlefield decisions');
  assert.equal(unit(guest, 'bw-transport-1').z, vehicle.z);
});

test('solo checkpoint restores the same phase, intact reinforcements and pre-failure world state', () => {
  const sim = make('op-breakwater'); sim.battlefield.elapsed = 154.95;
  for (let i = 0; i < 4; i++) sim.step(.05, { throttle: .6 });
  assert.equal(sim.canRestoreCheckpoint, true);
  const saved = sim.getSnapshot(), initialTime = sim._checkpointState.time;
  kill(unit(sim, 'bw-carrier')); kill(air(sim, 'bw-raid-1'));
  sim.player.health = 0; sim.step(.05);
  assert.equal(sim.status, 'failed');
  assert.equal(sim.restoreCheckpoint(), true);
  assert.equal(sim.status, 'flying'); assert.equal(sim.time, initialTime);
  assert.ok(unit(sim, 'bw-carrier').health > 0); assert.ok(air(sim, 'bw-raid-1').health > 0);
  assert.equal(sim.battlefield.phase, saved.battlefield.phase);
  assert.equal(sim.enemies.filter(e => e.role === 'raider').length, 2);
});

test('a surviving wingmate can finish recovery while the host aircraft is lost', () => {
  const sim = make('op-long-way-home');
  sim.configureMultiplayer({ mode: 'squadron', playerId: 'host', hostId: 'host', runId: 'survivor-recovery', config: { lives: 1 },
    players: [{ id: 'host', aircraft: 'f18', startMode: 'airborne' }, { id: 'guest', aircraft: 'f16', startMode: 'airborne' }] });
  for (const id of sim.mission.theater.strikeIds) kill(unit(sim, id));
  tick(sim, .2);
  const host = sim.participants.get('host'), guest = sim.participants.get('guest');
  host.alive = false; host.health = 0; host.livesRemaining = 0; host.pose.health = 0; host.pose.alive = false;
  acceptedLanding(sim, guest.id, 1);
  tick(sim, 2.2);
  assert.equal(sim.status, 'success');
  assert.equal(sim.battlefield.outcome, 'partial');
});

test('every co-op aircraft begins Long Way Home with the authored fuel, proportional hull wear and component condition', () => {
  const host = squadron(make('op-long-way-home'));
  for (const record of host.participants.values()) {
    assert.equal(record.pose.fuel, 22);
    assert.equal(record.health, AIRCRAFT[record.aircraft].health * .84);
    assert.equal(record.pose.health, record.health);
    assert.deepEqual(record.pose.systems.components, host.mission.systemDamage);
  }
  for (const entry of squadronRoster.slice(1)) {
    const guest = squadron(make('op-long-way-home'), entry.id);
    assert.equal(guest.player.fuel, 22);
    assert.equal(guest.applySnapshot(host.getSnapshot()), true);
    assert.equal(guest.player.fuel, 22);
    assert.equal(guest.player.health, AIRCRAFT[entry.aircraft].health * .84);
    assert.deepEqual(guest.player.systems.components, host.mission.systemDamage);
  }
});

test('theater recovery requires a new safe receipt for the actual field and one pilot staying stopped', () => {
  const sim = squadron(make('op-long-way-home'));
  const first = sim.participants.get('pilot-1'), second = sim.participants.get('pilot-2');
  acceptedLanding(sim, first.id, 1);
  for (const id of sim.mission.theater.strikeIds) kill(unit(sim, id));
  tick(sim, 2.3);
  assert.equal(sim.status, 'flying', 'a safe landing before the return phase does not count');
  first.pose.landings++; first.pose.lastLanding.safe = false;
  tick(sim, 2.2); assert.equal(sim.status, 'flying', 'an unsafe landing cannot finish the sortie');
  first.pose.lastLanding = { ...first.pose.lastLanding, safe: true, runwayIndex: 0 };
  tick(sim, 2.2); assert.equal(sim.status, 'flying', 'the receipt must match the actual open field');
  acceptedLanding(sim, first.id, 1); tick(sim, 1.1);
  first.pose.speed = 8;
  acceptedLanding(sim, second.id, 1); tick(sim, 1.1);
  assert.equal(sim.status, 'flying', 'separate pilots cannot combine their stop timers');
  tick(sim, 1.1); assert.equal(sim.status, 'success');
});

test('late convoy capture opens recovery and losing the final recovery route ends Breakwater explicitly', () => {
  const late = make('op-breakwater');
  for (const threat of late.targets.filter(target => target.blocksRoute)) kill(threat);
  late.battlefield.elapsed = late.mission.theater.deadline; tick(late, .1);
  for (const enemy of late.enemies.filter(enemy => enemy.role === 'raider')) kill(enemy);
  tick(late, .1); assert.equal(late.battlefield.phase, 'recovery');
  assert.deepEqual(late.battlefield.recoveryRunways, [1]);
  const transport = unit(late, 'bw-transport-1');
  Object.assign(transport, { ...transport.route.at(-1), routeIndex: transport.route.length });
  tick(late, .1);
  assert.equal(late.battlefield.airfieldCaptured, true);
  assert.deepEqual(late.battlefield.recoveryRunways, [0, 1]);
  assert.equal(late.battlefield.outcome, 'decisive');
  kill(unit(late, 'bw-carrier')); tick(late, .1);
  assert.deepEqual(late.battlefield.recoveryRunways, [0]);
  assert.equal(late.battlefield.outcome, 'partial'); assert.equal(late.status, 'flying');
  const lost = make('op-breakwater');
  for (const id of lost.mission.theater.convoyIds) kill(unit(lost, id));
  lost.battlefield.elapsed = 155; tick(lost, .1);
  for (const enemy of lost.enemies.filter(enemy => enemy.role === 'raider')) kill(enemy);
  tick(lost, .1); assert.equal(lost.battlefield.phase, 'recovery');
  kill(unit(lost, 'bw-carrier')); tick(lost, .1);
  assert.equal(lost.status, 'failed'); assert.equal(lost.battlefield.outcome, 'failed');
  assert.match(lost.objective, /column and carrier/);
});

test('all theater ground decisions agree across 60 Hz and 10 Hz frame batches through their twists', () => {
  const decisions = sim => ({ battlefield: sim.battlefield,
    targets: sim.targets.map(({ id, x, y, z, health, routeIndex, order, pinnedBy, attackTargetId, hazardDisabled }) =>
      ({ id, x, y, z, health, routeIndex, order, pinnedBy, attackTargetId, hazardDisabled })),
    aircraft: sim.enemies.map(({ id, x, y, z, health, escaped, routeIndex }) => ({ id, x, y, z, health, escaped, routeIndex })),
  });
  for (const operation of THEATER_OPERATIONS) {
    const frequent = squadron(make(operation.id)), batched = squadron(make(operation.id));
    if (operation.theater.strikeIds) for (const sim of [frequent, batched])
      for (const id of operation.theater.strikeIds) kill(unit(sim, id));
    tick(frequent, 190, 1 / 60); tick(batched, 190, .1);
    assert.deepEqual(decisions(frequent), decisions(batched), operation.id);
  }
});

test('unopposed battlefield deadlines resolve explicitly or retain an actionable recovery route', () => {
  const breakwater = squadron(make('op-breakwater'));
  tick(breakwater, 800, .1);
  assert.equal(breakwater.status, 'failed'); assert.equal(breakwater.battlefield.outcome, 'failed');
  assert.deepEqual(breakwater.battlefield.closedRunways, [0, 1]);
  assert.match(breakwater.objective, /column and carrier/);
  const signal = squadron(make('op-broken-signal'));
  tick(signal, 910, .1);
  assert.equal(signal.status, 'flying'); assert.equal(signal.battlefield.phase, 'recovery');
  assert.equal(signal.battlefield.outcome, 'partial'); assert.deepEqual(signal.battlefield.recoveryRunways, [0]);
  assert.match(signal.objective, /Recover/); assert.equal(unit(signal, 'bs-command').escaped, true);
  const home = squadron(make('op-long-way-home'));
  for (const id of home.mission.theater.strikeIds) kill(unit(home, id));
  tick(home, 220, .1);
  assert.equal(home.status, 'flying'); assert.equal(home.battlefield.outcome, 'partial');
  assert.deepEqual(home.battlefield.closedRunways, [0]); assert.deepEqual(home.battlefield.recoveryRunways, [1]);
  assert.match(home.objective, /Westhaven/);
  for (const sim of [breakwater, signal, home]) {
    assert.ok(sim.battlefield.events.length <= 18); assert.ok(sim.enemies.length <= 4);
    assert.ok(sim.targets.length <= BATTLEFIELD_UNIT_LIMIT);
  }
});

test('actual flight touchdown and braking complete carrier, mountain-field and worn-aircraft diversion recoveries', () => {
  for (const [id, index] of [['op-breakwater', 1], ['op-broken-signal', 0], ['op-long-way-home', 1]]) {
    const sim = make(id);
    if (id === 'op-breakwater') {
      for (const convoyId of sim.mission.theater.convoyIds) kill(unit(sim, convoyId));
      sim.battlefield.elapsed = 155; tick(sim, .1);
      for (const enemy of sim.enemies.filter(enemy => enemy.role === 'raider')) kill(enemy);
    } else if (id === 'op-broken-signal') {
      sim.battlefield.commandIdentified = true; kill(unit(sim, 'bs-command'));
    } else for (const strikeId of sim.mission.theater.strikeIds) kill(unit(sim, strikeId));
    tick(sim, .1); assert.equal(sim.battlefield.phase, 'recovery');
    const runway = sim.mission.runways[index], p = sim.player;
    const x = runway.x + (runway.carrier ? -5 : 0), z = runway.z;
    Object.assign(p, { x, z, y: surfaceHeight(x, z, sim.mission) + 3.08, heading: runway.heading, pitch: -.015, roll: 0,
      orientation: orientationFromEuler(runway.heading, -.015, 0), speed: sim.aircraft.stallSpeed * 1.15,
      throttle: 0, engine: true, gear: true, flaps: true, onGround: false, everAirborne: true,
      verticalSpeed: -3, settlingSpeed: -3, vx: 0, vz: 0, brake: false });
    sim.step(.05, { throttle: 0 });
    assert.equal(p.onGround, true, `${id}: the collision surface accepts the actual touchdown`);
    assert.equal(p.lastLanding?.safe, true); assert.equal(p.lastLanding.runwayIndex, index);
    p.brake = true;
    for (let step = 0; step < 200 && sim.status === 'flying'; step++) sim.step(.05, { throttle: 0 });
    assert.equal(sim.status, 'success', `${id}: a safe landing and real braking complete recovery`);
    assert.equal(sim.battlefield.phase, 'complete'); assert.equal(p.speed, 0);
  }
});

test('stale local and remote target locks perform no terrain rays outside the useful sensor envelope', () => {
  const sim = make('op-long-way-home'); sim.enemies.length = 0;
  const target = unit(sim, 'lh-depot-1'); sim.targetId = target.id;
  let terrainReads = 0;
  function watchTerrain() {
    const region = sim.mission.regionId;
    Object.defineProperty(sim.mission, 'regionId', { configurable: true, enumerable: true,
      get() { terrainReads++; return region; } });
    terrainReads = 0;
  }
  const place = (pose, distance) => Object.assign(pose, { x: target.x, y: target.y + 500, z: target.z - distance,
    targetId: target.id, heading: 0, pitch: 0, roll: 0, orientation: orientationFromEuler(0, 0, 0) });
  watchTerrain(); place(sim.player, 1000); sim._updateLock(.05);
  assert.ok(terrainReads > 0, 'nearby selected contacts still evaluate the shared collision terrain');
  place(sim.player, 200000); terrainReads = 0; sim.lockProgress = 1;
  for (let frame = 0; frame < 100; frame++) sim._updateLock(.05);
  assert.equal(terrainReads, 0, 'a distant selected ground target causes no local terrain samples');
  assert.equal(sim.lockProgress, 0); assert.match(sim.lockReason, /Outside game missile range/);
  squadron(sim); watchTerrain();
  for (const record of sim.participants.values()) { place(record.pose, 1000); record.lockTargetId = target.id; record.lockProgress = 0; }
  sim._advanceMultiplayer(.05);
  assert.ok(terrainReads > 0, 'host validation still traces nearby remote locks');
  for (const record of sim.participants.values()) { place(record.pose, 200000); record.lockProgress = 1; }
  terrainReads = 0;
  for (let frame = 0; frame < 100; frame++) sim._advanceMultiplayer(.05);
  assert.equal(terrainReads, 0, 'three distant wingmen cause no host terrain samples for stale locks');
  for (const record of [...sim.participants.values()].slice(1)) assert.equal(record.lockProgress, 0);
});

function busyWorld(sim) {
  if (sim.battlefield) {
    if (sim.battlefield.scenario === 'breakwater') sim.battlefield.elapsed = 155;
    if (sim.battlefield.scenario === 'broken-signal') sim.battlefield.elapsed = 100;
    for (const id of sim.mission.theater.strikeIds || []) kill(unit(sim, id));
    tick(sim, .2);
  } else {
    const boss = sim.bosses[0]; boss.attackTimer = 10000;
    for (let n = 0; n < 6; n++) { boss.launchTimer = 0; sim.time += .05; advanceBosses(sim, .05); }
  }
  const participants = [...sim.participants.values()];
  for (const record of participants) {
    if (record.id !== sim.player.id) sim._remoteState(record.pose);
    sim._damageParticipant(record, 1, null, 'bullet', { x: record.pose.x + 123.4, y: record.pose.y, z: record.pose.z - 22 });
  }
  const source = sim.targets.find(target => !target.friendly && target.health > 0);
  for (let n = 0; n < 180; n++) {
    sim._enemyMissile({ ...source, x: source.x + n * 1.171, y: source.y + n * .271 }, participants[n % 4].pose, n % 2 ? 'heat' : 'radar');
  }
  for (let n = 0; n < 60; n++) sim._effect(n % 2 ? 'explosion' : 'smoke', n * 13.171, 1200 + n * .471, n * 19.177, 55, 5);
}
const nodeCount = value => 1 + (value && typeof value === 'object'
  ? Object.values(value).reduce((count, child) => count + nodeCount(child), 0) : 0);

test('all six busy four-pilot mission worlds fit relay bytes and nodes while preserving authority', t => {
  for (const operation of OPERATIONS.filter(mission => ['theater', 'boss'].includes(mission.goal?.task))) {
    const sim = squadron(new FlightSimulation(structuredClone(operation))); busyWorld(sim);
    const authoritative = structuredClone({ projectiles: sim.projectiles, effects: sim.effects, targets: sim.targets, enemies: sim.enemies });
    const snapshot = sim.getSnapshot();
    const message = { type: 'world', runId: 'battlefield-squadron', seq: 2147483647, snapshot };
    const size = Buffer.byteLength(JSON.stringify(message)), count = nodeCount(snapshot);
    assert.ok(size < 64 * 1024, `${operation.id}: ${size} encoded bytes`);
    assert.ok(count <= 6000, `${operation.id}: ${count} structural nodes`);
    assert.equal(snapshot.participants.length, 4);
    assert.equal(Object.keys(snapshot.weaponStores).length, 3, 'accepted guest weapons remain in the world');
    assert.ok(snapshot.participants.every(record => record.lastDamage && record.pose.systems));
    assert.deepEqual(snapshot.targets, sim.targets); assert.deepEqual(snapshot.enemies, sim.enemies);
    assert.deepEqual(snapshot.battlefield, sim.battlefield); assert.deepEqual(snapshot.bosses, sim.bosses);
    assert.ok(snapshot.projectiles.length > 0, 'nearby active missiles remain visible');
    assert.deepEqual({ projectiles: sim.projectiles, effects: sim.effects, targets: sim.targets, enemies: sim.enemies }, authoritative,
      'serialization does not delete authoritative entities');
    t.diagnostic(`${operation.id}: ${size} bytes / ${count} nodes / ${snapshot.projectiles.length} visible missiles`);
  }
});

class TheaterPeer {
  constructor(url) {
    this.socket = new WebSocket(url); this.messages = []; this.waiters = [];
    this.socket.on('error', () => {});
    this.socket.on('message', bytes => {
      const message = JSON.parse(bytes.toString()), index = this.waiters.findIndex(waiter => waiter.match(message));
      if (index < 0) this.messages.push(message);
      else { const waiter = this.waiters.splice(index, 1)[0]; clearTimeout(waiter.timer); waiter.resolve(message); }
    });
  }
  send(message) { this.socket.send(JSON.stringify(message)); }
  next(type, predicate = () => true) {
    const match = message => message.type === type && predicate(message), index = this.messages.findIndex(match);
    if (index >= 0) return Promise.resolve(this.messages.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { match, resolve, timer: null };
      waiter.timer = setTimeout(() => { this.waiters = this.waiters.filter(item => item !== waiter);
        reject(new Error(`Waiting for ${type}; received ${this.messages.map(message => `${message.type}:${message.code || ''}`).join(', ')}`));
      }, 3000);
      this.waiters.push(waiter);
    });
  }
  close() { for (const waiter of this.waiters) clearTimeout(waiter.timer); this.socket.terminate(); }
}

test('busy theater worlds reach all three guests through real four-pilot rooms', async t => {
  const app = await createSkywardServer({ port: 0, host: '127.0.0.1', tickMs: 30 }), peers = [];
  t.after(async () => { for (const peer of peers) peer.close(); await app.close(); });
  async function connect() {
    const peer = new TheaterPeer(`ws://127.0.0.1:${app.port}/ws`); peers.push(peer);
    await peer.next('hello'); peer.send({ type: 'hello', version: PROTOCOL_VERSION, flightProtocol: 2 });
    await peer.next('welcome'); return peer;
  }
  for (const operation of THEATER_OPERATIONS) await t.test(operation.id, async () => {
    const host = await connect(), guests = [];
    host.send({ type: 'create', missionId: operation.id, config: { mode: 'squadron', lives: 3 }, aircraft: 'f18', loadout: 'balanced' });
    const session = await host.next('session');
    for (const entry of squadronRoster.slice(1)) {
      const guest = await connect(); guests.push(guest);
      guest.send({ type: 'join', code: session.code, aircraft: entry.aircraft, loadout: entry.loadout });
      await guest.next('session'); guest.send({ type: 'ready', ready: true });
    }
    await host.next('roster', message => message.players.length === 4 && message.players.every(player => player.ready));
    host.send({ type: 'start' }); const start = await host.next('start');
    await Promise.all(guests.map(guest => guest.next('start')));
    const sim = new FlightSimulation(structuredClone(operation));
    sim.configureMultiplayer({ ...start, playerId: session.id }); busyWorld(sim);
    const snapshot = sim.getSnapshot(), message = { type: 'world', runId: start.runId, seq: 0, snapshot };
    assert.ok(Buffer.byteLength(JSON.stringify(message)) < 64 * 1024);
    assert.ok(nodeCount(snapshot) <= 6000);
    host.send(message);
    const worlds = await Promise.all(guests.map(guest => guest.next('world')));
    for (const world of worlds) {
      assert.equal(world.snapshot.participants.length, 4);
      assert.deepEqual(world.snapshot.battlefield, snapshot.battlefield);
      assert.deepEqual(world.snapshot.targets, snapshot.targets);
      assert.equal(world.snapshot.projectiles.length, snapshot.projectiles.length);
      assert.equal(Object.keys(world.snapshot.weaponStores).length, 3);
      assert.ok(world.snapshot.participants.every(record => record.pose.systems && record.lastDamage));
    }
    host.close(); for (const guest of guests) guest.close();
  });
});
