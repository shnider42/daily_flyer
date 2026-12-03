import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT } from '../public/campaign.mjs';
import { orientationFromEuler } from '../public/orientation.mjs';
import { FlightSimulation, advancePlayer } from '../public/sim.mjs';
import { createArenaMission } from '../public/arena.mjs';
import { BOSS_OPERATIONS } from '../public/boss-operations.mjs';
import { availableLoadouts, normalizeLoadout, loadoutStores, createAircraftSystems,
  normalizeAircraftSystems, applyAircraftLoadout, aircraftPerformance, advanceAircraftSystems,
  damageAircraftSystems, repairAircraftSystems, operateLandingGear, countermeasureProfile,
  missileSeekerFor, deployCountermeasure, tryDecoyMissile, threatPicture, getAircraftSystemStatus, countermeasureChoice,
} from '../public/aircraft-systems.mjs';

const pilot = (aircraft = 'f18', loadout = 'balanced') => ({ id: 'pilot', lifeId: 1, aircraft,
  x: 0, y: 1000, z: 0, heading: 0, pitch: 0, roll: 0, speed: AIRCRAFT[aircraft].cruise,
  orientation: orientationFromEuler(), health: AIRCRAFT[aircraft].health, throttle: .8, engine: true, gear: false,
  systems: createAircraftSystems(aircraft, loadout) });
const missile = (seeker = 'radar', extras = {}) => ({ id: 'incoming', type: 'missile', owner: 'enemy',
  targetId: 'player', targetPlayerId: 'pilot', targetLifeId: 1, seeker, x: 0, y: 1000, z: -1200,
  vx: 0, vy: 0, vz: 430, speed: 430, life: 10, damage: 25, ...extras });
const tick = (p, seconds, a = p.aircraft) => { for (let i = 0; i < seconds * 60; i++) advanceAircraftSystems(p, a, 1 / 60); };
const flight = () => new FlightSimulation(createArenaMission({ mode: 'freeflight', mapId: 'islands' }, 'f18'));

test('standard loadout preserves all twenty airframes and never arms a passenger plane', () => {
  for (const a of Object.values(AIRCRAFT)) {
    assert.deepEqual(loadoutStores(a), { ammo: a.gun?.ammo || 0, missiles: a.missiles, bombs: a.bombs });
    const p = pilot(a.id), performance = aircraftPerformance(p, a);
    assert.equal(performance.thrust, 1); assert.equal(performance.handling, 1);
    assert.equal(performance.maxSpeed, 1); assert.equal(performance.fuelUse, 1);
  }
  for (const id of ['avro504', 'c47', 'b767']) {
    assert.deepEqual(loadoutStores(id, 'strike'), { ammo: 0, missiles: 0, bombs: 0 });
    assert.deepEqual(availableLoadouts(id).map(x => x.id), ['balanced']);
  }
  assert.equal(normalizeLoadout('unlimited', AIRCRAFT.f18), 'balanced');
});

test('air-cover, strike and reconnaissance stores have explicit costs', () => {
  const standard = loadoutStores('f18'), intercept = loadoutStores('f18', 'intercept');
  const strike = loadoutStores('f18', 'strike'), recon = loadoutStores('f18', 'recon');
  assert.equal(intercept.bombs, 0); assert.ok(intercept.ammo < standard.ammo); assert.ok(intercept.missiles > standard.missiles);
  assert.ok(strike.bombs > standard.bombs); assert.ok(strike.missiles < standard.missiles);
  assert.ok(aircraftPerformance(pilot('f18', 'strike'), 'f18').thrust < 1);
  assert.equal(recon.bombs, 0); assert.ok(recon.missiles < standard.missiles);
  assert.ok(aircraftPerformance(pilot('f18', 'recon'), 'f18').fuelUse < 1);
  const p = pilot('sr71'); applyAircraftLoadout(p, 'sr71', 'recon');
  assert.equal(p.ammo + p.missiles + p.bombs, 0, 'reconnaissance must not invent weapons');
});

test('countermeasure eligibility is independent of weapon radar', () => {
  assert.equal(AIRCRAFT.ac130.radar, false);
  const gunship = pilot('ac130'), p = { ...AIRCRAFT.f18, radar: false };
  assert.ok(countermeasureProfile('ac130').flares > 0);
  assert.equal(deployCountermeasure(gunship, 'ac130', 'flare').accepted, true);
  const hornet = pilot(); assert.equal(deployCountermeasure(hornet, p, 'chaff').accepted, true);
  assert.equal(deployCountermeasure(pilot('b767'), 'b767', 'flare').accepted, false);
});

test('correct decoys break steering while preserving missile movement and damage', () => {
  const p = pilot(), heat = missile('heat');
  assert.equal(deployCountermeasure(p, 'f18', 'flare', [heat]).accepted, true);
  const before = { life: heat.life, vx: heat.vx, vy: heat.vy, vz: heat.vz, damage: heat.damage };
  assert.equal(tryDecoyMissile(heat, p), true); assert.equal(heat.seekerLost, true);
  assert.equal(heat.decoyedBy, 'flare');
  assert.deepEqual({ life: heat.life, vx: heat.vx, vy: heat.vy, vz: heat.vz, damage: heat.damage }, before);
  assert.equal(tryDecoyMissile(heat, p), false, 'the same projectile is not repeatedly processed');
});

test('wrong defenses, late bursts and expired deployments do not cancel missiles', () => {
  const p = pilot(), radar = missile('radar');
  deployCountermeasure(p, 'f18', 'flare');
  assert.equal(tryDecoyMissile(radar, p), false);
  const tooClose = missile('heat', { z: -80 }); assert.equal(tryDecoyMissile(tooClose, p), false);
  const tooFar = missile('heat', { z: -6000 }); assert.equal(tryDecoyMissile(tooFar, p), false);
  tick(p, 2.5);
  assert.equal(tryDecoyMissile(missile('heat'), p), false);
  assert.equal(radar.life, 10);
});

test('smart countermeasure chooses the nearest eligible threat and consumes finite stores', () => {
  const p = pilot(), heat = missile('heat', { id: 'h', z: -1800 }), radar = missile('radar', { id: 'r', z: 600 });
  const result = deployCountermeasure(p, 'f18', 'countermeasure', [heat, radar]);
  assert.equal(result.type, 'chaff'); assert.equal(p.systems.chaff, p.systems.maxChaff - 1);
  assert.equal(p.systems.flares, p.systems.maxFlares);
  assert.equal(tryDecoyMissile(radar, p), true); assert.equal(tryDecoyMissile(heat, p), false);
  const before = p.systems.flares;
  assert.equal(deployCountermeasure(p, 'f18', 'countermeasure', [heat]).type, 'flare');
  assert.equal(p.systems.flares, before - 1);
  assert.equal(deployCountermeasure(p, 'f18', 'flare').accepted, false, 'cooldown blocks repeated intents');
  p.systems.flares = 0; tick(p, 4);
  assert.equal(deployCountermeasure(p, 'f18', 'flare').accepted, false);
  assert.equal(p.systems.flares, 0, 'time cannot replenish consumable defenses');
});

test('read-only defensive readiness uses the same selection policy as the actual action', () => {
  const p = pilot(), before = structuredClone(p);
  assert.deepEqual(countermeasureChoice(p), { type: 'flare', ready: true, remaining: p.systems.flares, reason: 'Flares ready' });
  assert.deepEqual(p, before, 'checking a button does not advance or consume systems');
  assert.equal(deployCountermeasure(p, 'f18').type, 'flare');
  assert.equal(countermeasureChoice(p).ready, false, 'smart flares remain cooling even if another store is ready');
  assert.equal(countermeasureChoice(p, 'f18', [], 'chaff').ready, true);
  const radar = missile('radar');
  const selected = countermeasureChoice(p, 'f18', [radar]);
  assert.equal(selected.type, 'chaff'); assert.equal(selected.ready, true);
  assert.equal(deployCountermeasure(p, 'f18', 'countermeasure', [radar]).type, selected.type);
  const oldPilot = { aircraft: 'f18' }; countermeasureChoice(oldPilot);
  assert.equal(oldPilot.systems, undefined, 'read-only status does not initialize legacy state');
});

test('ECM has an active window and longer cooldown, affects radar only and can be resisted', () => {
  const p = pilot();
  assert.equal(deployCountermeasure(p, 'f18', 'ecm').accepted, true);
  assert.ok(p.systems.ecmCooldown > p.systems.ecmActive);
  assert.equal(tryDecoyMissile(missile('radar'), p), true);
  assert.equal(tryDecoyMissile(missile('heat'), p), false);
  assert.equal(tryDecoyMissile(missile('radar', { z: -500 }), p), false, 'close threats retain a response window for chaff');
  assert.equal(tryDecoyMissile(missile('radar', { ecmResistant: true }), p), false);
  tick(p, 5);
  assert.equal(tryDecoyMissile(missile('radar'), p), false);
  assert.equal(deployCountermeasure(p, 'f18', 'ecm').accepted, false);
});

test('defenses cannot protect another pilot or an old aircraft life', () => {
  const p = pilot(); deployCountermeasure(p, 'f18', 'chaff');
  assert.equal(tryDecoyMissile(missile('radar', { targetPlayerId: 'wingman' }), p), false);
  assert.equal(tryDecoyMissile(missile('radar', { targetLifeId: 0 }), p), false);
  assert.equal(threatPicture(p, [missile('radar', { targetLifeId: 0 })]).count, 0);
});

test('host and serialized remote state resolve the same incoming seeker', () => {
  const host = pilot(), guest = structuredClone(host);
  const first = missile('heat'), second = structuredClone(first);
  const actionA = deployCountermeasure(host, 'f18', 'countermeasure', [first]);
  const actionB = deployCountermeasure(guest, 'f18', 'countermeasure', [second]);
  assert.deepEqual(actionA, actionB); assert.equal(tryDecoyMissile(first, host), tryDecoyMissile(second, guest));
  assert.deepEqual(first, second); assert.deepEqual(host.systems, guest.systems);
});

test('component hits follow aircraft-local direction including rotated airframes', () => {
  const p = pilot(), originalHealth = p.health;
  assert.equal(damageAircraftSystems(p, 'f18', 20, 'gun', { x: 0, y: 1000, z: -100 }).component, 'engine');
  assert.equal(damageAircraftSystems(p, 'f18', 20, 'gun', { x: -100, y: 1000, z: 0 }).component, 'controls');
  assert.equal(damageAircraftSystems(p, 'f18', 20, 'gun', { x: 0, y: 1000, z: 100 }).component, 'radar');
  p.orientation = orientationFromEuler(Math.PI / 2);
  assert.equal(damageAircraftSystems(p, 'f18', 20, 'gun', { x: -100, y: 1000, z: 0 }).component, 'engine');
  assert.equal(p.health, originalHealth, 'component consequences do not apply hull damage a second time');
  assert.equal(damageAircraftSystems(p, 'f18', 0, 'gun'), null);
});

test('damaged components degrade the matching functions while leaving controllable flight', () => {
  const p = pilot(); p.systems.components.engine = 0; p.systems.components.controls = 0;
  p.systems.components.radar = .1;
  const performance = aircraftPerformance(p, 'f18');
  assert.ok(performance.thrust >= .5 && performance.thrust < .8);
  assert.ok(performance.handling >= .6 && performance.handling < .8);
  assert.equal(performance.radarAvailable, false); assert.equal(performance.lockRate, 0);
  assert.ok(performance.fuelUse > 1);
  const status = getAircraftSystemStatus(p, 'f18');
  assert.match(status.warning, /disabled/); assert.equal(status.components.find(c => c.id === 'engine').percent, 0);
});

test('damaged landing gear can still extend once for recovery', () => {
  const p = pilot(); p.systems.components.gear = 0;
  assert.deepEqual(operateLandingGear(p, 'f18'), { accepted: true, emergency: true, reason: 'Emergency landing gear extended. Retraction unavailable.' });
  assert.equal(p.gear, true);
  assert.equal(operateLandingGear(p, 'f18').accepted, false); assert.equal(p.gear, true);
  assert.equal(operateLandingGear(pilot('avro504'), 'avro504').accepted, false);
});

test('ground repairs replenish defenses and restore components without changing weapons or loadout', () => {
  const p = pilot('f18', 'strike'); p.ammo = 71; p.missiles = 0; p.bombs = 1;
  p.systems.components.engine = .2; p.systems.flares = 0; p.systems.ecmCooldown = 10;
  repairAircraftSystems(p, 'f18');
  assert.equal(p.systems.loadout, 'strike'); assert.equal(p.systems.components.engine, 1);
  assert.equal(p.systems.flares, p.systems.maxFlares); assert.equal(p.systems.ecmCooldown, 0);
  assert.deepEqual([p.ammo, p.missiles, p.bombs], [71, 0, 1]);
});

test('snapshots cannot invent defensive inventory, timers or a civilian combat loadout', () => {
  const raw = { loadout: 'strike', flares: 9999, chaff: -10, ecmCapable: true, ecmActive: Infinity,
    flareActive: 400, components: { engine: -1, controls: NaN, radar: 20, gear: .4 } };
  const combat = normalizeAircraftSystems(raw, 'f18');
  assert.equal(combat.flares, countermeasureProfile('f18').flares); assert.equal(combat.chaff, 0);
  assert.equal(combat.components.engine, 0); assert.equal(combat.components.controls, 1); assert.equal(combat.components.radar, 1);
  assert.equal(combat.ecmActive, 0); assert.ok(combat.flareActive < 4);
  const civilian = normalizeAircraftSystems(raw, 'b767');
  assert.equal(civilian.loadout, 'balanced'); assert.equal(civilian.flares, 0); assert.equal(civilian.ecmCapable, false);
  assert.doesNotThrow(() => JSON.stringify(combat));
});

test('threat bearings follow the pilot, omit already decoyed missiles and stay bounded', () => {
  const p = pilot();
  const radar = missile('radar', { z: 600 }), heat = missile('heat', { id: 'heat', x: -500, z: 0 });
  let picture = threatPicture(p, [radar, heat]);
  assert.equal(picture.nearest.type, 'heat'); assert.equal(picture.nearest.sector, 'right');
  assert.equal(picture.urgent, true); assert.match(picture.label, /HEAT MISSILE/);
  p.orientation = orientationFromEuler(Math.PI); picture = threatPicture(p, [radar]);
  assert.equal(picture.nearest.sector, 'behind');
  assert.equal(threatPicture(p, [missile('radar', { seekerLost: true })]).count, 0);
  assert.equal(threatPicture(p, Array.from({ length: 40 }, (_, i) => missile('radar', { id: String(i) }))).count, 8);
});

test('energy feedback and missile profiles distinguish existing aircraft roles', () => {
  const p = pilot(); p.throttle = 1; tick(p, 2);
  assert.equal(p.systems.energy.afterburner, true); assert.ok(p.systems.energy.heat > .5);
  const a10 = pilot('a10'); a10.throttle = 1; tick(a10, 2);
  assert.equal(a10.systems.energy.afterburner, false);
  assert.equal(missileSeekerFor('harrier'), 'heat'); assert.equal(missileSeekerFor('f14'), 'radar');
  assert.equal(missileSeekerFor('harrier', { type: 'sam' }), 'radar');
});

test('real flight uses typed defenses without deleting missiles or granting damage immunity', () => {
  const sim = flight(), p = sim.player;
  sim._enemyMissile({ x: p.x + 1000, y: p.y, z: p.z, aircraft: 'mig21' }, p, 'heat');
  const incoming = sim.projectiles.find(item => item.type === 'missile'), before = { x: incoming.x, y: incoming.y, z: incoming.z };
  assert.equal(sim.action('chaff'), true);
  sim.step(.05, { throttle: .6 });
  assert.equal(incoming.seekerLost, undefined, 'a radar decoy does not defeat a heat seeker');
  assert.equal(p.systems.chaff, p.systems.maxChaff - 1);
  assert.equal(sim.action('flare'), true);
  sim.step(.05, { throttle: .6 });
  assert.equal(incoming.seekerLost, true); assert.equal(incoming.decoyedBy, 'flare');
  assert.ok(incoming.life > 0 && sim.projectiles.includes(incoming));
  assert.ok(Math.hypot(incoming.x - before.x, incoming.y - before.y, incoming.z - before.z) > 10);
  assert.equal(p.systems.flares, p.systems.maxFlares - 1);
  const health = p.health;
  assert.equal(sim._damagePlayer(10, 'gun', { x: p.x, y: p.y, z: p.z - 500 }), true);
  assert.equal(p.health, health - 10, 'an active defense does not make the pilot invulnerable');
});

test('Harrier engine damage reduces actual vertical hover lift while healthy hover stays neutral', () => {
  const m = createArenaMission({ mode: 'freeflight', mapId: 'islands' }, 'harrier');
  const healthy = new FlightSimulation(structuredClone(m)), damaged = new FlightSimulation(structuredClone(m));
  for (const sim of [healthy, damaged]) Object.assign(sim.player, { x: 0, y: 3000, z: 0, hover: true,
    throttle: .5, verticalSpeed: 0, speed: 0, vx: 0, vz: 0, pitch: 0, roll: 0,
    orientation: orientationFromEuler(), onGround: false });
  damaged.player.systems.components.engine = 0;
  for (const sim of [healthy, damaged]) advancePlayer(sim.player, { throttle: .5 }, .05, AIRCRAFT.harrier, sim.mission, sim.settings);
  assert.ok(Math.abs(healthy.player.verticalSpeed) < 1e-9, 'half thrust preserves the established healthy hover');
  assert.ok(damaged.player.verticalSpeed < -.5, 'damaged engines produce less vertical lift');
  assert.ok(damaged.player.y < healthy.player.y);
});

test('host resolves remote defenses once and publishes the same inventories and seeker loss to the guest', () => {
  const host = flight(), guest = flight(), players = [
    { id: 'lead', name: 'Lead', aircraft: 'f18', startMode: 'airborne' },
    { id: 'wing', name: 'Wing', aircraft: 'ac130', startMode: 'airborne' },
  ];
  const room = { mode: 'freeflight', config: { mapId: 'islands' }, players, hostId: 'lead', runId: 'defense-flight' };
  host.configureMultiplayer({ ...room, playerId: 'lead' }); guest.configureMultiplayer({ ...room, playerId: 'wing' });
  const p = host.participants.get('wing').pose;
  assert.equal(AIRCRAFT[p.aircraft].radar, false);
  host._enemyMissile({ x: p.x + 1000, y: p.y, z: p.z, aircraft: 'mig21' }, p, 'heat');
  const incoming = host.projectiles.find(item => item.type === 'missile');
  const intent = { runId: room.runId, lifeId: 1, actionId: 'defense-flight:1' };
  assert.equal(host.applyRemoteAction('flare', structuredClone(p), intent), true);
  assert.equal(host.applyRemoteAction('flare', structuredClone(p), intent), false, 'the relay identity deduplicates a repeated command');
  const cooldown = p.systems.flareCooldown;
  host.step(.05, { throttle: .6 });
  assert.ok(Math.abs(p.systems.flareCooldown - (cooldown - .05)) < 1e-9, 'remote defenses advance once per world tick');
  assert.equal(incoming.seekerLost, true); assert.equal(p.systems.flares, p.systems.maxFlares - 1);
  assert.equal(guest.applySnapshot(host.getSnapshot()), true);
  assert.equal(guest.player.systems.flares, p.systems.flares);
  assert.equal(guest.player.systems.flareCooldown, p.systems.flareCooldown);
  assert.equal(guest.projectiles.find(item => item.id === incoming.id).seekerLost, true);
  const rejected = host.applyRemoteAction('flare', structuredClone(p), { runId: room.runId, lifeId: 2, actionId: 'wrong-life' });
  assert.equal(rejected, false); assert.equal(p.systems.flares, p.systems.maxFlares - 1);
});

test('snapshot effect caps retain an active blast behind a newer burst of cosmetic effects', () => {
  const sim = flight();
  sim._detonateNuclear({ id: 'detonation', payload: 'atomic', x: 0, y: 3000, z: 0,
    owner: sim.player.id, ownerLifeId: 1, nuclearLives: { [sim.player.id]: 1 } });
  const nuclearId = sim.nuclearBlasts[0].effect.id;
  for (let index = 0; index < 75; index++) sim._effect('impact', index, 3000, 0, 20, 1);
  const newest = sim.effects.at(-1).id, snapshot = sim.getSnapshot();
  assert.equal(snapshot.effects.length, 60);
  assert.ok(snapshot.effects.some(effect => effect.id === nuclearId));
  assert.ok(snapshot.effects.some(effect => effect.id === newest));
  assert.equal(sim.effects.length, 76, 'transport selection leaves every authoritative effect intact');
  assert.equal(sim.getSnapshot({ complete: true }).effects.length, 76, 'checkpoints keep the complete effect state');
});

test('custom-mission checkpoints resume active blast collision history without losing or repeating damage', () => {
  const m = structuredClone(BOSS_OPERATIONS[0]); m.aircraft = 'b2'; m.payload = 'atomic';
  const sim = new FlightSimulation(m);
  Object.assign(sim.player, { x: 8000, y: 3000, z: 0 });
  for (const [id, x] of [['already-hit', 100], ['next-hit', 1900]]) sim.targets.push({ id, type: 'depot',
    x, y: 3003, z: 0, health: 10000, initialHealth: 10000, alive: true, active: true, friendly: false });
  sim._detonateNuclear({ id: 'detonation', payload: 'atomic', x: 0, y: 3000, z: 0,
    owner: sim.player.id, ownerLifeId: 1, nuclearLives: { [sim.player.id]: 1 } });
  const advance = seconds => { for (let i = 0; i < Math.round(seconds / .05); i++) sim.step(.05, { throttle: .6 }); };
  advance(1);
  const earlierHealth = sim.targets.find(target => target.id === 'already-hit').health;
  assert.ok(earlierHealth < 10000);
  assert.equal(sim.targets.find(target => target.id === 'next-hit').health, 10000);
  sim.bossState.checkpointRequested++; sim._captureCheckpoint();
  advance(2.5);
  const expectedLaterHealth = sim.targets.find(target => target.id === 'next-hit').health;
  assert.ok(expectedLaterHealth < 10000);
  assert.equal(sim.restoreCheckpoint(), true);
  assert.equal(sim.nuclearBlasts.length, 1);
  const restored = sim.nuclearBlasts[0];
  assert.ok(restored.hit instanceof Set && restored.before instanceof Map);
  assert.ok(restored.hit.has('already-hit:1')); assert.equal(restored.hit.has('next-hit:1'), false);
  assert.equal(restored.effect, sim.effects.find(effect => effect.id === restored.effect.id));
  assert.equal(sim.targets.find(target => target.id === 'next-hit').health, 10000);
  advance(2.5);
  assert.equal(sim.targets.find(target => target.id === 'already-hit').health, earlierHealth, 'the same wave cannot hit a recorded life twice');
  assert.equal(sim.targets.find(target => target.id === 'next-hit').health, expectedLaterHealth, 'the pending wave continues causing the same damage');
});
