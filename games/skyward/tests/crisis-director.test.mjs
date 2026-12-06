import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT } from '../public/campaign.mjs';
import { FlightSimulation } from '../public/sim.mjs';
import { surfaceHeight } from '../public/terrain.mjs';
import { orientationFromEuler } from '../public/orientation.mjs';
import { CRISIS_OPERATIONS, getCrisisOperation } from '../public/crisis-missions.mjs';
import { initializeCrisis, advanceCrisis, updateCrisisObjective, CRISIS_LIMITS } from '../public/crisis-director.mjs';

const target = (sim, id) => sim.targets.find(unit => unit.id === id) || sim.enemies.find(unit => unit.id === id);
const kill = unit => Object.assign(unit, { health: 0, alive: false, active: false });
const make = (id, patch = {}) => {
  const mission = structuredClone(getCrisisOperation(id)); Object.assign(mission, patch);
  const sim = new FlightSimulation(mission);
  if (!sim.crisisState) initializeCrisis(sim);
  updateCrisisObjective(sim);
  return sim;
};
function tick(sim, seconds, step = .05, projectiles = false) {
  for (let time = 0; time < seconds - 1e-8 && sim.status === 'flying'; time += step) {
    const dt = Math.min(step, seconds - time); sim.time += dt;
    advanceCrisis(sim, dt);
    if (projectiles) sim._advanceProjectiles(dt);
    updateCrisisObjective(sim, dt);
  }
}
function enterExit(sim) {
  Object.assign(sim.player, sim.crisisState.escape, { onGround: false });
}
function cleanLaunchers(sim, exceptId = null) {
  for (const launch of sim.mission.crisis.launches) if (launch.id !== exceptId) kill(target(sim, launch.launcherId));
}

test('eight linked chapters retain a conventional opening and distinct playable objectives', () => {
  assert.equal(CRISIS_OPERATIONS.length, 8); assert.equal(getCrisisOperation('missing'), null);
  assert.equal(new Set(CRISIS_OPERATIONS.map(mission => mission.id)).size, 8);
  for (const [index, mission] of CRISIS_OPERATIONS.entries()) {
    assert.ok(AIRCRAFT[mission.aircraft]); assert.equal(mission.operation.category, 'Crisis campaign');
    assert.equal(mission.operation.chapter, index + 1); assert.equal(mission.goal.task, 'crisis');
    assert.equal(mission.operation.previousId, CRISIS_OPERATIONS[index - 1]?.id || null);
    assert.equal(mission.operation.nextId, CRISIS_OPERATIONS[index + 1]?.id || null);
    assert.ok(mission.start.y > surfaceHeight(mission.start.x, mission.start.z, mission) + 150);
    assert.ok(mission.crisis.escape.radius >= 1500, 'phone escape gate is deliberately broad');
    const sim = make(mission.id); assert.ok(sim.objective.length > 8); assert.equal(sim.status, 'flying');
  }
  assert.ok(CRISIS_OPERATIONS.slice(0, 4).every(mission => !mission.crisis.launches && !mission.crisis.detonation && !mission.crisis.aftermath));
  assert.equal(CRISIS_OPERATIONS.filter(mission => mission.crisis.launches || mission.crisis.detonation).length, 3);
});

test('the harbor raid has actual consequences, and eliminating both bombers enables physical egress', () => {
  const saved = make('crisis-opening-skies');
  for (const id of saved.mission.crisis.primaryIds) saved._damage(target(saved, id), 1000, 'missile', saved.player.id);
  tick(saved, .2); assert.equal(saved.crisisState.phase, 'egress'); assert.equal(saved.status, 'flying');
  enterExit(saved); tick(saved, 2.2); assert.equal(saved.status, 'success'); assert.equal(saved.crisisState.outcome, 'full');
  const lost = make('crisis-opening-skies');
  const score = lost.score; tick(lost, 110);
  assert.equal(lost.status, 'failed'); assert.equal(target(lost, 'os-harbor').health, 0);
  assert.equal(lost.score, score, 'NPC conventional strikes award no pilot kills');
});

test('radar relay destruction disables linked SAMs but does not finish the reconnaissance route early', () => {
  const sim = make('crisis-blind-corridor');
  kill(target(sim, 'bc-relay-a')); kill(target(sim, 'bc-relay-b')); tick(sim, .2);
  assert.equal(target(sim, 'bc-sam-a').hazardDisabled, true); assert.equal(target(sim, 'bc-sam-b').hazardDisabled, true);
  assert.notEqual(sim.crisisState.phase, 'egress');
  tick(sim, 175); assert.equal(sim.crisisState.phase, 'egress');
  enterExit(sim); tick(sim, 2.1); assert.equal(sim.status, 'success');
  const lost = make('crisis-blind-corridor'); kill(target(lost, 'bc-recon')); tick(lost, .2);
  assert.equal(lost.status, 'failed');
});

test('Crown tracking locks its burst location, gives time to evade and damages once', () => {
  const hit = make('crisis-crown-of-iron'); tick(hit, 14.1);
  assert.equal(hit.crisisState.hazards.length, 1);
  const warning = { ...hit.crisisState.hazards[0] };
  assert.equal(warning.phase, 'charging'); assert.ok(warning.remaining > 6.8);
  Object.assign(hit.player, { x: warning.x, y: warning.y, z: warning.z });
  const before = hit.player.health; tick(hit, 6.8); assert.equal(hit.player.health, before);
  tick(hit, .4); assert.ok(hit.player.health < before);
  const after = hit.player.health; tick(hit, 1.2); assert.equal(hit.player.health, after);
  const dodge = make('crisis-crown-of-iron'); tick(dodge, 14.1);
  const fixed = { ...dodge.crisisState.hazards[0] };
  Object.assign(dodge.player, { x: fixed.x + fixed.radius + 600, y: fixed.y, z: fixed.z });
  const healthy = dodge.player.health; tick(dodge, 7.2);
  assert.equal(dodge.player.health, healthy);
  assert.equal(dodge.crisisState.hazards[0].x, fixed.x, 'the telegraph cannot chase the aircraft');
});

test('destroying an array power feed cancels its charging shot; radar loss weakens later salvos', () => {
  const sim = make('crisis-crown-of-iron'); tick(sim, 14.1);
  const source = target(sim, sim.crisisState.hazards[0].sourceId); kill(target(sim, source.powerId)); tick(sim, .2);
  assert.equal(source.hazardDisabled, true); assert.equal(sim.crisisState.hazards.length, 0);
  kill(target(sim, 'ci-radar')); tick(sim, 18);
  const degraded = sim.crisisState.hazards.find(hazard => hazard.phase === 'charging');
  assert.ok(degraded); assert.ok(degraded.radius < sim.mission.crisis.array.radius);
  assert.ok(degraded.warningSeconds > sim.mission.crisis.array.warningSeconds);
  for (const id of sim.mission.crisis.array.gunIds) kill(target(sim, target(sim, id).powerId));
  tick(sim, .2); assert.equal(sim.crisisState.phase, 'egress');
});

test('a steady flight path meets the Crown burst while an early heading change clears it', () => {
  for (const evade of [false, true]) {
    const sim = make('crisis-crown-of-iron');
    Object.assign(sim.player, { vx: 0, vz: 225, heading: 0, speed: 225 }); tick(sim, 14.1);
    const health = sim.player.health, warning = { ...sim.crisisState.hazards[0] };
    for (let n = 0; n < 72; n++) {
      sim.player.x += evade ? 22.5 : 0; sim.player.z += evade ? 0 : 22.5;
      tick(sim, .1);
    }
    assert.equal(sim.crisisState.hazards[0].x, warning.x, 'warning remains at its announced location');
    if (evade) assert.equal(sim.player.health, health, 'turning early leaves the volume');
    else assert.ok(sim.player.health < health, 'flying straight is not an automatic dodge');
  }
});

test('cargo scans accumulate only in range, reveal a decoy, and require the real convoy outcome', () => {
  const sim = make('crisis-dead-channel'); tick(sim, 7);
  assert.ok(sim.crisisState.scans.every(scan => scan.progress === 0));
  for (const id of sim.mission.crisis.scanIds) {
    const cargo = target(sim, id); Object.assign(sim.player, { x: cargo.x, y: cargo.y + 900, z: cargo.z });
    tick(sim, 6.2);
  }
  assert.equal(sim.crisisState.identified, true); assert.equal(sim.crisisState.phase, 'strike');
  assert.match(target(sim, 'dc-decoy').label, /decoy/);
  sim._damage(target(sim, 'dc-command'), 500, 'gun', sim.player.id); tick(sim, .2);
  assert.equal(sim.crisisState.phase, 'egress'); assert.equal(sim.crisisState.outcome, 'full');
});

test('destroyed launchers prevent departures exactly once and cannot complete before the exit gate', () => {
  const sim = make('crisis-broken-seal'); cleanLaunchers(sim); tick(sim, .2);
  assert.deepEqual(sim.crisisState.counts, { prevented: 3, intercepted: 0, detonated: 0, nuclearDetonations: 0 });
  assert.equal(sim.targets.filter(unit => unit.crisisMissile).length, 0); assert.equal(sim.status, 'flying');
  tick(sim, 5); assert.equal(sim.crisisState.counts.prevented, 3);
  enterExit(sim); tick(sim, 2.2); assert.equal(sim.status, 'success');
});

test('a departed missile survives destruction of its empty launcher; interception cancels its impact', () => {
  const sim = make('crisis-broken-seal'); cleanLaunchers(sim, 'bs-bravo');
  const detonations = []; sim.detonateNuclearAt = input => { detonations.push(input); return input; };
  tick(sim, 205.2); const launch = sim.crisisState.launches.find(item => item.id === 'bs-bravo');
  assert.equal(launch.status, 'in-flight'); const missile = target(sim, launch.missileId);
  assert.equal(missile.airborne, true); assert.equal(missile.hitRadius, 70);
  kill(target(sim, 'bs-launch-b')); tick(sim, 1); assert.equal(launch.status, 'in-flight');
  sim._damage(missile, 130, 'missile', sim.player.id); tick(sim, .2);
  assert.equal(launch.status, 'intercepted'); tick(sim, 120);
  assert.equal(detonations.length, 0); assert.equal(sim.crisisState.counts.intercepted, 1);
});

test('both F-16 and Hornet lock and intercept the moving strategic target using their ordinary missiles', () => {
  for (const aircraft of ['f16', 'f18']) {
    const sim = make('crisis-broken-seal', { aircraft }); cleanLaunchers(sim, 'bs-bravo'); tick(sim, 240);
    const launch = sim.crisisState.launches.find(item => item.id === 'bs-bravo'), missile = target(sim, launch.missileId);
    Object.assign(sim.player, { x: missile.x, y: missile.y, z: missile.z - 1700, heading: 0, pitch: 0, roll: 0,
      orientation: orientationFromEuler(0, 0, 0), speed: 230, radarOn: true });
    sim.targetId = missile.id; sim.player.targetId = missile.id; sim.radarOn = true;
    for (let n = 0; n < 24; n++) sim._updateLock(.1);
    assert.ok(sim.lockProgress >= .98, `${aircraft}: normal lock can acquire the airborne target`);
    assert.equal(sim._launchMissile(sim.player, missile), true);
    tick(sim, 12, .05, true);
    assert.equal(launch.status, 'intercepted', `${aircraft}: the ordinary homing projectile reaches and destroys it`);
    assert.equal(sim.crisisState.counts.detonated, 0);
  }
});

test('unintercepted warheads produce one detonation each, an impact marker and an actionable partial escape', () => {
  const sim = make('crisis-broken-seal'); cleanLaunchers(sim, 'bs-bravo');
  const detonations = []; sim.detonateNuclearAt = input => { detonations.push(input); return input; };
  tick(sim, 311); assert.equal(detonations.length, 1);
  assert.equal(detonations[0].payload, 'atomic'); assert.equal(detonations[0].burst, 'surface');
  assert.equal(sim.crisisState.phase, 'egress'); assert.equal(sim.crisisState.outcome, 'partial');
  assert.ok(sim.crisisState.impactCenters.some(center => center.id === 'bs-bravo'));
  tick(sim, 30); assert.equal(detonations.length, 1);
  enterExit(sim); tick(sim, 2.2); assert.equal(sim.status, 'success');
});

test('Whiteout warns explicitly, cannot end before its guaranteed detonation, and permits an earned escape', () => {
  const sim = make('crisis-whiteout'); const detonations = [];
  sim.detonateNuclearAt = input => { detonations.push(input); return input; };
  tick(sim, 18.2); const state = sim.crisisState;
  assert.equal(state.phase, 'escape'); assert.equal(state.alert.kind, 'escape');
  assert.match(state.alert.detail, /impossible/); assert.ok(state.detonation.remaining > 60);
  enterExit(sim); tick(sim, 5); assert.equal(sim.status, 'flying'); assert.equal(detonations.length, 0);
  tick(sim, state.detonation.remaining + .2); assert.equal(detonations.length, 1);
  assert.equal(sim.status, 'flying', 'reaching the gate early cannot freeze the expanding wave');
  tick(sim, 14); assert.equal(sim.status, 'success'); assert.equal(state.outcome, 'escaped');
  assert.equal(state.counts.nuclearDetonations, 1);
});

test('Whiteout allows the selected slow aircraft time to reach the authored escape route', () => {
  const sim = make('crisis-whiteout', { aircraft: 'camel' });
  tick(sim, 18.1); const distance = Math.hypot(sim.player.x - sim.crisisState.escape.x, sim.player.z - sim.crisisState.escape.z);
  assert.ok(sim.crisisState.detonation.remaining >= distance / (AIRCRAFT.camel.cruise * .68));
});

test('Ash Relay seeds an aged plume exactly once and rescue success depends on surviving aircraft', () => {
  const sim = make('crisis-ash-relay'); const seeded = [];
  sim.detonateNuclearAt = input => { seeded.push(input); return input; };
  tick(sim, .2); assert.equal(seeded.length, 1); assert.equal(seeded[0].age, 45);
  kill(target(sim, 'ar-relief-b')); tick(sim, 160);
  assert.equal(seeded.length, 1); assert.equal(sim.crisisState.phase, 'egress'); assert.equal(sim.crisisState.outcome, 'partial');
  assert.equal(sim.crisisState.counts.nuclearDetonations, 0, 'old aftermath is not credited as a new detonation');
  enterExit(sim); tick(sim, 2.2); assert.equal(sim.status, 'success');
});

test('authored interceptors actually damage their assigned relief aircraft with normal guns and missiles', () => {
  const sim = make('crisis-ash-relay'), escort = target(sim, 'ar-relief-b'), attacker = target(sim, 'ar-interceptor');
  kill(target(sim, 'ar-interceptor-2'));
  const initialHealth = escort.health, pilotHealth = sim.player.health;
  const positionAttacker = separation => {
    Object.assign(attacker, { x: escort.x, y: escort.y, z: escort.z - separation, heading: 0, pitch: 0, roll: 0, speed: 225 });
    // A closer pilot cannot steal the authored interceptor's escort priority.
    Object.assign(sim.player, { x: attacker.x + 250, y: attacker.y, z: attacker.z + 100 });
  };
  positionAttacker(2300); Object.assign(attacker, { missiles: true, missileTimer: 0, fireTimer: 100 });
  sim._advanceEnemies(.05);
  const missile = sim.projectiles.find(projectile => projectile.type === 'missile');
  assert.ok(missile); assert.equal(missile.targetId, escort.id); assert.equal(missile.targetPlayerId, undefined);
  for (let n = 0; n < 140; n++) sim._advanceProjectiles(.05);
  assert.ok(escort.health < initialHealth, 'ordinary hostile homing missile damages the second friendly aircraft');
  assert.equal(sim.player.health, pilotHealth, 'the friendly-aircraft shot is not silently redirected to the player');

  sim.projectiles.length = 0; positionAttacker(1000);
  Object.assign(attacker, { missileTimer: 100, fireTimer: 0 }); sim._advanceEnemies(.05);
  const bullet = sim.projectiles.find(projectile => projectile.type === 'bullet');
  assert.ok(bullet); assert.equal(bullet.targetId, escort.id);
  const beforeBullet = escort.health;
  for (let n = 0; n < 50; n++) sim._advanceProjectiles(.05);
  assert.ok(escort.health < beforeBullet, 'normal gunfire also reaches the assigned escort');

  sim.projectiles.length = 0; positionAttacker(2300);
  sim._enemyMissile(attacker, escort);
  positionAttacker(1000); Object.assign(attacker, { missileTimer: 100, fireTimer: 0 }); sim._advanceEnemies(.05);
  assert.ok(sim.projectiles.some(projectile => projectile.type === 'missile' && projectile.targetId === escort.id));
  assert.ok(sim.projectiles.some(projectile => projectile.type === 'bullet' && projectile.targetId === escort.id));
  const safeHealth = escort.health; escort.escaped = true;
  for (let n = 0; n < 160; n++) sim._advanceProjectiles(.05);
  assert.equal(escort.health, safeHealth, 'shots already in flight cannot hit an escort that reached friendly airspace');

  sim.projectiles.length = 0; positionAttacker(2300);
  Object.assign(attacker, { missileTimer: 0, fireTimer: 100 }); sim._advanceEnemies(.05);
  assert.ok(sim.projectiles.every(projectile => projectile.targetId !== escort.id), 'an arrived escort is no longer a target');
});

test('aircraft loss overrides an already secured objective outcome in the crisis debrief', () => {
  const sim = make('crisis-broken-seal'); cleanLaunchers(sim); tick(sim, .2);
  assert.equal(sim.crisisState.outcome, 'full');
  sim._damagePlayer(10000, 'flak'); sim.step(.05);
  assert.equal(sim.status, 'failed'); assert.equal(sim.crisisState.outcome, 'failed');
  assert.equal(sim.crisisState.phase, 'complete'); assert.equal(sim.crisisState.summary, sim.objective);
  assert.equal(sim.crisisState.alert, null);
});

test('finale command destruction buys time only once, and a surviving high-altitude weapon stays airborne', () => {
  const sim = make('crisis-last-horizon');
  const oldTimes = sim.crisisState.launches.map(launch => launch.launchAt);
  kill(target(sim, 'lh-command')); tick(sim, .2);
  assert.deepEqual(sim.crisisState.launches.map(launch => launch.launchAt), oldTimes.map(time => time + 50));
  tick(sim, 1); assert.deepEqual(sim.crisisState.launches.map(launch => launch.launchAt), oldTimes.map(time => time + 50));
  cleanLaunchers(sim, 'lh-charlie'); kill(target(sim, 'lh-power'));
  const detonations = []; sim.detonateNuclearAt = input => { detonations.push(input); return input; };
  tick(sim, 411); assert.equal(detonations.length, 1);
  assert.equal(detonations[0].burst, 'airburst'); assert.equal(detonations[0].y, 4200);
});

test('guest prediction cannot advance clocks or spawn hazards, and all fixed ticks are frame-batch independent', () => {
  const guest = make('crisis-last-horizon'); guest.worldAuthority = false;
  const before = JSON.stringify(guest.crisisState); tick(guest, 100);
  assert.equal(JSON.stringify(guest.crisisState), before);
  const decisions = sim => {
    const state = structuredClone(sim.crisisState); delete state.tickDebt;
    return { state, targets: sim.targets, enemies: sim.enemies, health: sim.player.health };
  };
  for (const id of ['crisis-crown-of-iron', 'crisis-broken-seal']) {
    const frequent = make(id), batched = make(id);
    for (const sim of [frequent, batched]) sim.detonateNuclearAt = () => null;
    tick(frequent, 240, 1 / 60); tick(batched, 240, .1);
    assert.deepEqual(decisions(frequent), decisions(batched), id);
    assert.ok(frequent.crisisState.events.length <= CRISIS_LIMITS.events);
    assert.ok(frequent.crisisState.hazards.length <= CRISIS_LIMITS.hazards);
    assert.ok(frequent.crisisState.launches.length <= CRISIS_LIMITS.launches);
  }
});

test('active crisis state fits the four-pilot relay budget and survives host snapshots and solo checkpoints', () => {
  const roster = ['host', 'wing-one', 'wing-two', 'wing-three'].map(id => ({ id, name: id, aircraft: 'f16', startMode: 'airborne' }));
  const host = make('crisis-last-horizon'), guest = make('crisis-last-horizon');
  for (const [sim, playerId] of [[host, 'host'], [guest, 'wing-one']]) sim.configureMultiplayer({ mode: 'squadron',
    config: { lives: 3 }, players: roster, playerId, hostId: 'host', runId: 'crisis-snapshot' });
  tick(host, 236);
  const snapshot = host.getSnapshot(), envelope = { type: 'world', runId: 'crisis-snapshot', seq: 15, snapshot };
  const nodes = value => 1 + (value && typeof value === 'object' ? Object.values(value).reduce((sum, item) => sum + nodes(item), 0) : 0);
  assert.ok(Buffer.byteLength(JSON.stringify(envelope)) < 64 * 1024); assert.ok(nodes(snapshot) < 6000);
  assert.equal(guest.applySnapshot(snapshot), true);
  assert.deepEqual(guest.crisisState, host.crisisState);
  assert.deepEqual(guest.targets.filter(unit => unit.crisisMissile), host.targets.filter(unit => unit.crisisMissile));
  const copied = JSON.stringify(guest.crisisState); tick(guest, 4); assert.equal(JSON.stringify(guest.crisisState), copied);

  const solo = make('crisis-broken-seal'); cleanLaunchers(solo, 'bs-bravo'); tick(solo, 206);
  solo._captureCheckpoint(); assert.equal(solo.canRestoreCheckpoint, true);
  const savedLaunch = structuredClone(solo.crisisState.launches.find(launch => launch.id === 'bs-bravo'));
  kill(target(solo, savedLaunch.missileId)); tick(solo, .2);
  assert.equal(solo.crisisState.counts.intercepted, 1);
  assert.equal(solo.restoreCheckpoint(), true);
  assert.deepEqual(solo.crisisState.launches.find(launch => launch.id === 'bs-bravo'), savedLaunch);
  assert.equal(solo.targets.filter(unit => unit.id === savedLaunch.missileId).length, 1);
  assert.ok(target(solo, savedLaunch.missileId).health > 0);
});
