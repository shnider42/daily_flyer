import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { FlightRenderer } from '../public/renderer.mjs';
import { SoftwareFlightRenderer } from '../public/software.mjs';
import { crisisTargetParts, crisisMissilePose, crisisMissileTrail, crisisHazardViews, CRISIS_VISUAL_BUDGET } from '../public/crisis-visuals.mjs';
import { NUCLEAR_PAYLOADS } from '../public/payloads.mjs';
import { nuclearCloudState } from '../public/nuclear-aftermath.mjs';

const mission = { id: 'crisis-render-proof', aircraft: 'f18', biome: 'coast', crisis: { scenario: 'array' },
  weather: {}, runways: [], targets: [], waypoints: [], start: { x: 0, y: 1800, z: 0 } };
const gun = { id: 'array-gun', crisisRole: 'array-gun', crisisTarget: true, type: 'depot', x: 0, y: 40, z: -1200, health: 240 };
const missile = { id: 'strategic-one', crisisMissile: true, airborne: true, type: 'strategic-missile',
  x: 200, y: 1800, z: -3000, health: 80, flightPhase: 'boost', vx: 100, vy: 240, vz: -130 };
const hazard = { id: 'salvo-one', sourceId: gun.id, x: 0, y: 1800, z: -1800, radius: 520,
  phase: 'charging', remaining: 6, warningSeconds: 7, age: 1 };
function webFixture() {
  return Object.assign(Object.create(FlightRenderer.prototype), { settings: {}, mission, time: 0,
    _actors: new Map(), _targets: new Map(), _remote: new Map(), _targetProfile: 'f16',
    actorsRoot: new THREE.Group(), effectsRoot: new THREE.Group(), camera: new THREE.PerspectiveCamera() });
}
function canvas() {
  const noop = () => {}, ctx = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }) }, { get: (object, key) => object[key] ?? noop });
  return { width: 844, height: 390, getContext: () => ctx, getBoundingClientRect: () => ({ width: 844, height: 390 }) };
}

test('Crown Array parts produce a huge barrel emplacement with separate power, radar and silo silhouettes', () => {
  const renderer = webFixture(), cannon = renderer._makeTarget(gun), sam = renderer._makeTarget({ type: 'sam' });
  const cannonSize = new THREE.Box3().setFromObject(cannon).getSize(new THREE.Vector3());
  const samSize = new THREE.Box3().setFromObject(sam).getSize(new THREE.Vector3());
  assert.ok(cannonSize.x > 200 && cannonSize.z > 250 && cannonSize.y > 130);
  assert.ok(cannonSize.length() > samSize.length() * 12);
  const signatures = new Set();
  for (const role of ['array-gun', 'array-power', 'array-radar', 'silo', 'command']) {
    const parts = crisisTargetParts({ crisisRole: role }); signatures.add(JSON.stringify(parts));
    assert.ok(parts.length >= 5 && parts.length <= CRISIS_VISUAL_BUDGET.parts);
    assert.ok(parts.every(part => ['x', 'y', 'z', 'sx', 'sy', 'sz'].every(key => Number.isFinite(part[key]))));
    const model = renderer._makeTarget({ crisisRole: role }); let draws = 0;
    model.traverse(object => { if (object.isMesh) draws++; });
    assert.ok(draws <= 8, 'fixed scenery is batched by material');
  }
  assert.equal(signatures.size, 5);
});

test('WebGL missiles follow their true airborne position and velocity, shed boosters, and disappear when intercepted', () => {
  const renderer = webFixture(), target = structuredClone(missile), sim = { targets: [target], enemies: [] };
  renderer._updateEntities(sim, 1 / 60, []);
  const first = renderer._targets.get(target.id), axis = new THREE.Vector3(0, 0, 1).applyQuaternion(first.quaternion);
  const travel = new THREE.Vector3(target.vx, target.vy, target.vz).normalize();
  assert.deepEqual(first.position.toArray(), [target.x, target.y, target.z]);
  assert.ok(axis.distanceTo(travel) < 1e-8);
  assert.ok(crisisTargetParts(target).filter(part => part.glow).length >= 2, 'boost has a distinct hot exhaust');
  target.flightPhase = 'cruise'; renderer._updateEntities(sim, 1 / 60, []);
  assert.notEqual(renderer._targets.get(target.id), first, 'staging replaces the boost mesh');
  assert.equal(first.parent, null); assert.equal(crisisMissileTrail(target), null);
  target.flightPhase = 'terminal'; target.vy = -300; renderer._updateEntities(sim, 1 / 60, []);
  const reentry = renderer._targets.get(target.id);
  assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(reentry.quaternion).y < 0);
  assert.ok(crisisTargetParts(target).length < crisisTargetParts(missile).length);
  target.health = 0; target.alive = false; renderer._updateEntities(sim, 1 / 60, []);
  assert.equal(reentry.visible, false); assert.equal(crisisMissileTrail(target), null);
  renderer._updateEntities({ targets: [], enemies: [] }, 1 / 60, []);
  assert.equal(renderer._targets.size, 0); assert.equal(renderer.actorsRoot.children.length, 0);
});

test('destroyed Crown components retain dark wrecks and a disabled feed visibly powers down its gun', () => {
  const renderer = webFixture(), target = structuredClone(gun);
  renderer._updateEntities({ targets: [target] }, .016, []);
  const model = renderer._targets.get(target.id);
  target.hazardDisabled = true; renderer._updateEntities({ targets: [target] }, .016, []);
  assert.equal(model.visible, true); assert.equal(model.userData.destroyed, true);
  model.traverse(object => { if (object.isMesh) assert.equal(object.material.color.getHexString(), '30383a'); });
  target.health = 0; target.alive = false; renderer._updateEntities({ targets: [target] }, .016, []);
  assert.equal(model.visible, true, 'the destroyed emplacement remains readable on the battlefield');
});

test('Crown warning volumes match authoritative radius, warm smoothly, and reuse a fixed pool across salvos', () => {
  const renderer = webFixture(), sim = { crisisState: { hazards: [structuredClone(hazard)], elapsed: 1 }, targets: [gun] };
  const before = JSON.stringify(sim); renderer._updateCrisisVisuals(sim);
  assert.equal(renderer._crisisWarnings.length, 2); assert.equal(JSON.stringify(sim), before);
  const warning = renderer._crisisWarnings[0], geometry = warning.circles[0].geometry, firstAlpha = warning.material.opacity;
  assert.deepEqual(warning.group.position.toArray(), [hazard.x, hazard.y, hazard.z]);
  assert.equal(warning.group.scale.x, hazard.radius); assert.equal(warning.group.userData.radius, hazard.radius);
  sim.crisisState.hazards[0].remaining = .2; renderer._updateCrisisVisuals(sim);
  assert.ok(warning.material.opacity > firstAlpha); assert.ok(warning.inner.scale.x > .97);
  assert.equal(warning.circles[0].geometry, geometry, 'countdown does not allocate warning geometry');
  Object.assign(sim.crisisState.hazards[0], { phase: 'burst', burstAt: 7, age: 7, remaining: 0 }); sim.crisisState.elapsed = 7;
  renderer._updateCrisisVisuals(sim); assert.equal(warning.beam.visible, true); assert.ok(warning.material.opacity > .5);
  sim.crisisState.elapsed = 9; renderer._updateCrisisVisuals(sim); assert.equal(warning.group.visible, false);
  sim.crisisState.hazards = Array.from({ length: 20 }, (_, i) => ({ ...hazard, id: `salvo-${i}` }));
  renderer._updateCrisisVisuals(sim); assert.equal(renderer._crisisWarnings.length, 2);
  assert.equal(crisisHazardViews(sim.crisisState).length, 2);
  renderer._updateCrisisVisuals({}); assert.ok(renderer._crisisWarnings.every(item => !item.group.visible));
});

test('Canvas crisis targets use the same full missile pose and bounded world-space warning rings', () => {
  const renderer = new SoftwareFlightRenderer(canvas(), { quality: 'low' }); renderer.loadMission(mission, 'f18');
  renderer.camera.position.set(0, 1800, 0); renderer.camera.lookAt(0, 1800, -3000); renderer._view();
  renderer._terrainHides = () => false;
  const poses = [], descriptor = renderer._descriptorPart;
  renderer._descriptorPart = (part, pose, destroyed) => { poses.push({ part, pose, destroyed }); descriptor.call(renderer, part, pose, destroyed); };
  const before = JSON.stringify(missile); renderer._crisisTarget(missile);
  assert.ok(poses.length > 5); assert.ok(poses.every(item => item.pose.y === missile.y));
  assert.deepEqual(poses[0].pose, crisisMissilePose(missile)); assert.equal(JSON.stringify(missile), before);
  assert.ok(renderer._queue.some(item => item.type === 'triangle'));
  renderer._queue.length = 0;
  renderer._crisisEffects({ targets: [missile], crisisState: { hazards: [hazard] } });
  assert.ok(renderer._queue.some(item => item.type === 'line' && item.stroke === '#f5c66d'));
  assert.ok(renderer._queue.length <= 24 * 4 + 1, 'one mobile volume uses four 24-segment circles plus one trail');
  assert.ok(renderer._queue.every(item => Number.isFinite(item.depth)));
  renderer._paint(); renderer.dispose();
});

test('crisis city scenery uses the marked city site for a fighter and leaves ordinary fighter missions unchanged', () => {
  const city = { id: 'city', type: 'city', x: 9000, y: 80, z: 6000 };
  const cityMission = { ...mission, aircraft: 'f18', targets: [{ id: 'other', x: -12000, y: 0, z: -10000 }, city] };
  const web = webFixture(); web._world = new THREE.Group(); web._buildCity(cityMission);
  const buildings = web._world.children[0], transform = new THREE.Matrix4();
  assert.equal(buildings.count, 115);
  for (let i = 0; i < buildings.count; i++) { buildings.getMatrixAt(i, transform); assert.ok(Math.abs(transform.elements[12] - city.x) < 951); assert.ok(Math.abs(transform.elements[14] - city.z) < 951); }
  const renderer = new SoftwareFlightRenderer(canvas(), { quality: 'low' }); renderer.loadMission(cityMission, 'f18');
  assert.equal(renderer._city.length, 65); assert.ok(renderer._city.every(building => Math.abs(building.x - city.x) < 850 && Math.abs(building.z - city.z) < 850));
  renderer.loadMission({ ...mission, crisis: undefined, targets: [] }, 'f18'); assert.equal(renderer._city.length, 0); renderer.dispose();
});

test('nuclear flash preference scales world illumination without deleting the fireball or ordinary explosion lights', () => {
  const renderer = webFixture(); renderer._buildPools();
  const effect = { id: 'nuclear', type: 'nuclear', payload: 'atomic', x: 0, y: 50, z: -1000,
    age: .1, life: NUCLEAR_PAYLOADS.atomic.effectLife, radius: NUCLEAR_PAYLOADS.atomic.blastRadius };
  renderer.settings.nuclearFlashIntensity = 100; renderer._updatePools({ effects: [effect] });
  const full = renderer._blastLights[0].intensity; assert.ok(full > 0);
  renderer.settings.nuclearFlashIntensity = 25; renderer._updatePools({ effects: [effect] });
  assert.ok(Math.abs(renderer._blastLights[0].intensity / full - .25) < 1e-8);
  renderer.settings.nuclearFlashIntensity = 0; renderer._updatePools({ effects: [effect] });
  assert.equal(renderer._blastLights[0].intensity, 0); assert.ok(renderer._explosions.count > 10);
  renderer._updatePools({ effects: [{ ...effect, type: 'explosion', radius: 60, life: 3 }] });
  assert.ok(renderer._blastLights[0].intensity > 0);
});

test('Canvas retains a wind-drifted canopy when terrain hides only its old detonation site', () => {
  const windyMission = { ...mission, weather: { wind: { x: 25, z: 0 } } };
  const renderer = new SoftwareFlightRenderer(canvas(), { quality: 'low' }); renderer.loadMission(windyMission, 'f18');
  const effect = { id: 'old-plume', type: 'nuclear', payload: 'hydrogen', x: 0, y: 10, z: -4000,
    age: 90, life: 240, radius: 5000 }, cloud = nuclearCloudState(effect, windyMission.weather);
  renderer.camera.position.set(0, 3000, 0); renderer.camera.lookAt(cloud.center.x, cloud.center.y, cloud.center.z); renderer._view();
  const probes = []; renderer._terrainHides = (x, y, z) => { probes.push({ x, y, z }); return x < 1000; };
  renderer._effects({ effects: [effect], time: 90, targets: [] });
  assert.ok(probes.some(point => point.x === cloud.center.x && point.y === cloud.center.y));
  assert.ok(probes.length <= 2, 'cloud visibility adds at most one canopy probe to the original site check');
  assert.ok(renderer._queue.some(item => item.type === 'effect' && item.kind === 'cloud'));
  renderer.dispose();
});
