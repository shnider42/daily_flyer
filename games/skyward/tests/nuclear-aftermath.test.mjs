import test from 'node:test';
import assert from 'node:assert/strict';
import { NUCLEAR_PAYLOADS } from '../public/payloads.mjs';
import { nuclearCloudState, sampleNuclearExposure, sampleNuclearFlash } from '../public/nuclear-aftermath.mjs';
import { sampleCombatEffects } from '../public/combat-visuals.mjs';

const burst = (payload = 'atomic', age = 60, extra = {}) => ({ id: `burst-${payload}`, type: 'nuclear',
  payload, x: 0, y: 0, z: 0, radius: NUCLEAR_PAYLOADS[payload].blastRadius,
  life: NUCLEAR_PAYLOADS[payload].effectLife, age, ...extra });
const point = (x = 0, y = 100, z = 0) => ({ x, y, z });
const forward = { x: 0, y: 0, z: 1 };
const radiation = (effect, position = point(1000), weather) => sampleNuclearExposure([effect], position, weather).intensity;

test('all three warhead classes retain a cloud and a decaying local hazard long after the pressure wave', () => {
  const radii = [], lifetimes = [], radiationAtRange = [];
  for (const id of Object.keys(NUCLEAR_PAYLOADS)) {
    const profile = NUCLEAR_PAYLOADS[id], effect = burst(id, 60);
    assert.ok(effect.age > profile.blastRadius / profile.waveSpeed * 5);
    const exposure = sampleNuclearExposure([effect], point(1000));
    assert.ok(exposure.hazard && exposure.intensity > .2);
    assert.ok(exposure.clicksPerSecond > 1 && exposure.clicksPerSecond <= 24);
    assert.ok(exposure.nearest.remaining > 60);
    const lateCloud = sampleCombatEffects([effect]);
    assert.ok(lateCloud.some(layer => layer.kind === 'cloud' && layer.alpha > .4));
    assert.ok(lateCloud.some(layer => layer.kind === 'dust'));
    assert.ok(!lateCloud.some(layer => ['glow', 'fire', 'core', 'wave'].includes(layer.kind)), 'a lingering cloud never repeats its initial blast');
    assert.ok(radiation(burst(id, 120)) < exposure.intensity, 'radiation eases with elapsed sortie time');
    assert.equal(radiation(burst(id, profile.effectLife)), 0);
    assert.equal(sampleCombatEffects([burst(id, profile.effectLife)]).length, 0);
    radii.push(exposure.nearest.radius); lifetimes.push(profile.effectLife);
    radiationAtRange.push(radiation(effect, point(4000)));
  }
  assert.ok(radii[0] < radii[1] && radii[1] < radii[2]);
  assert.ok(lifetimes[0] < lifetimes[1] && lifetimes[1] < lifetimes[2]);
  assert.equal(radiationAtRange[0], 0);
  assert.ok(radiationAtRange[1] > 0 && radiationAtRange[2] > radiationAtRange[1]);
});

test('leaving the contaminated area or climbing clear eases the meter; returning before clearance restores it', () => {
  const effect = burst('hydrogen', 70);
  const nearby = sampleNuclearExposure([effect], point(500));
  const edge = sampleNuclearExposure([effect], point(5000));
  const distant = sampleNuclearExposure([effect], point(25000));
  assert.ok(nearby.intensity > edge.intensity && edge.intensity > distant.intensity);
  assert.equal(distant.hazard, false); assert.equal(distant.clicksPerSecond, 0);
  assert.equal(radiation(effect, point(500, 15000)), 0);
  assert.deepEqual(sampleNuclearExposure([effect], point(500)), nearby, 'sampling has no permanent exit exemption');
  const cloud = nuclearCloudState(effect);
  assert.ok(radiation(effect, cloud.center) > .15, 'the rising cloud itself remains hazardous');
  assert.ok(radiation(effect, { ...cloud.center, y: cloud.center.y + 15000 }) < .001);
});

test('wind drifts both the visible plume and the wider contamination downwind without mutating source effects', () => {
  const effect = Object.freeze(burst('atomic', 80)), weather = Object.freeze({ wind: Object.freeze({ x: 20, z: 0 }) });
  const before = JSON.stringify({ effect, weather });
  const still = nuclearCloudState(effect), windy = nuclearCloudState(effect, weather);
  assert.ok(windy.center.x > still.center.x && windy.center.y === still.center.y);
  const downwind = radiation(effect, point(2000), weather), upwind = radiation(effect, point(-2000), weather);
  assert.ok(downwind > upwind * 1.7);
  const layers = sampleCombatEffects([effect], { wind: weather.wind });
  assert.ok(layers.filter(layer => layer.kind === 'cloud').some(layer => layer.x > windy.center.x));
  assert.equal(JSON.stringify({ effect, weather }), before);
  assert.deepEqual(nuclearCloudState(effect, weather), windy, 'snapshot age reproduces the same plume pose');
});

test('a high airburst retains a suspended cloud but creates far less ground residue than a surface burst', () => {
  const surface = burst('hydrogen', 60), air = burst('hydrogen', 60, { y: 4000, groundY: 0, burst: 'airburst' });
  assert.ok(radiation(air, point()) < radiation(surface, point()) * .15);
  assert.ok(radiation(air, nuclearCloudState(air).center) > .1);
  const earlyAir = sampleCombatEffects([{ ...air, age: 1 }]);
  assert.ok(earlyAir.some(layer => layer.kind === 'wave'));
  assert.ok(!earlyAir.some(layer => ['ground-ring', 'dust'].includes(layer.kind)), 'a wave still aloft does not draw a ground skirt');
  assert.ok(!sampleCombatEffects([air]).some(layer => layer.kind === 'dust'), 'a high burst has no permanent surface dust wall');
  assert.ok(sampleCombatEffects([surface]).some(layer => layer.kind === 'dust'));
});

test('flash exposure respects camera angle, range, warhead scale and reduced-effects preference', () => {
  const effect = burst('atomic', .05), eye = point(0, 0, -2000);
  const front = sampleNuclearFlash([effect], eye, forward);
  const side = sampleNuclearFlash([effect], eye, { x: 1, y: 0, z: 0 });
  const behind = sampleNuclearFlash([effect], eye, { x: 0, y: 0, z: -1 });
  const distant = sampleNuclearFlash([effect], point(0, 0, -10000), forward);
  assert.ok(front.intensity > .75 && front.exposure > front.intensity);
  assert.ok(side.intensity < front.intensity * .05);
  assert.ok(behind.intensity < side.intensity && distant.intensity < front.intensity * .2);
  assert.equal(sampleNuclearFlash([effect], point(0, 0, -100000), forward).intensity, 0);
  const big = sampleNuclearFlash([burst('tsar', .05)], eye, forward);
  assert.ok(big.exposure > front.exposure && big.afterimageDuration > front.afterimageDuration);
  const reduced = sampleNuclearFlash([effect], eye, forward, { reducedMotion: true });
  assert.ok(reduced.intensity > 0 && reduced.intensity <= front.intensity * .13);
  const off = sampleNuclearFlash([effect], eye, forward, { flashIntensity: 0 });
  assert.equal(off.intensity, 0); assert.equal(off.afterimage, 0);
  const half = sampleNuclearFlash([effect], eye, forward, { flashIntensity: .5 });
  assert.ok(Math.abs(half.exposure - front.exposure * .5) < 1e-9);
});

test('flash and afterimage end predictably and an old cloud cannot supply a new latched exposure', () => {
  const id = 'hydrogen', profile = NUCLEAR_PAYLOADS[id], eye = point(0, 0, -2000);
  const first = sampleNuclearFlash([burst(id, .01)], eye, forward);
  const fading = sampleNuclearFlash([burst(id, 1)], eye, forward);
  assert.ok(fading.intensity < first.intensity && fading.afterimage < first.afterimage);
  const late = sampleNuclearFlash([burst(id, profile.flashSeconds + .1)], eye, forward);
  assert.equal(late.exposure, 0); assert.equal(late.intensity, 0);
  assert.ok(late.afterimage > 0, 'the pure recovery envelope remains available to a controller that saw the flash');
  assert.equal(sampleNuclearFlash([burst(id, profile.afterimageSeconds)], eye, forward).afterimage, 0);
  assert.equal(sampleNuclearFlash([burst(id, 100)], eye, forward).sourceId, null);
});

test('multiple old clouds preserve fresh impacts and recognizable plumes under mobile layer budgets', () => {
  const effects = Array.from({ length: 6 }, (_, i) => burst('hydrogen', 80 + i, { id: `cloud-${i}`, x: i * 25000 }));
  effects.push({ id: 'near-hit', type: 'impact', x: -5000, y: 100, z: 0, age: .025, life: .45, radius: 22 });
  const mobile = sampleCombatEffects(effects, { capacity: 192 }), desktop = sampleCombatEffects(effects, { capacity: 576 });
  assert.ok(mobile.some(layer => layer.kind === 'core' && layer.x === -5000));
  assert.ok(mobile.filter(layer => layer.kind === 'ember').length >= 8, 'fresh weapon feedback survives the lingering clouds');
  assert.ok(mobile.some(layer => layer.kind === 'cloud' && layer.x > 95000), 'several plumes survive in the mobile budget');
  assert.ok(mobile.length <= 192 && desktop.length <= 576);
  for (const layers of [mobile, desktop]) assert.ok(layers.every(layer => ['x', 'y', 'z', 'radius', 'alpha', 'stretch', 'angle'].every(key => Number.isFinite(layer[key]))));
});

test('overlap stays bounded, malformed inputs stay quiet, and a serialized cloud preserves exposure', () => {
  const effects = [burst('atomic'), burst('hydrogen', 50, { x: 1000 })], position = point(700);
  const one = sampleNuclearExposure(effects.slice(0, 1), position), overlap = sampleNuclearExposure(effects, position);
  assert.ok(overlap.intensity >= one.intensity && overlap.intensity <= 1);
  assert.equal(overlap.sources, 2); assert.ok(overlap.doseRate <= 4);
  assert.deepEqual(sampleNuclearExposure(JSON.parse(JSON.stringify(effects)), position), overlap);
  for (const invalid of [null, {}, { x: NaN, y: 0, z: 0 }, { x: 0, y: Infinity, z: 0 }]) {
    assert.equal(sampleNuclearExposure(effects, invalid).intensity, 0);
    assert.equal(sampleNuclearFlash(effects, invalid, forward).intensity, 0);
  }
  assert.equal(sampleNuclearExposure([{ type: 'nuclear', payload: '__proto__', x: 0, y: 0, z: 0 }], position).intensity, 0);
  assert.equal(sampleNuclearFlash(effects, point(), { x: 0, y: 0, z: 0 }).intensity, 0);
  const expired = Array.from({ length: 40 }, (_, id) => burst('atomic', 160, { id })), fresh = burst('hydrogen', .05);
  assert.ok(sampleNuclearExposure([...expired, fresh], point(700)).intensity > .2, 'old retained records do not hide a new hazard');
  assert.ok(sampleNuclearFlash([...expired, fresh], point(0, 0, -2000), forward).exposure > .7);
});
