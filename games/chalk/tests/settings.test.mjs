import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDefaults, normalizePreferences, renderDensity } from '../public/settings.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);

test('defaults respect system motion and optional touch detection without sharing campaign data', () => {
  const first = createDefaults({ reducedMotion: true, touchControls: false });
  const second = createDefaults();
  assert.equal(first.reducedMotion, true); assert.equal(first.touchControls, false);
  assert.equal(second.graphicsQuality, 'balanced'); assert.equal(second.renderScale, 'auto');
  assert.equal(second.frameLimit, 60); assert.equal(second.aimLine, true);
  assert.equal(second.bloodEffects, true); assert.equal(second.distressVolume, .65); assert.equal(second.reflectionsVolume, .8);
  assert.equal(Object.hasOwn(second, 'touchControls'), false);
  first.completed.cordon = true;
  assert.deepEqual(second.completed, {});
});

test('saved and form settings normalize numeric strings, clamp ranges, and reject unknown keys', () => {
  const settings = normalizePreferences({
    role: 'member', difficulty: 'veteran', guidance: 'expert', graphicsQuality: 'high',
    renderScale: '0.75', frameLimit: '120', cameraZoom: 8, cameraLookahead: -5,
    crosshairStyle: 'ring', crosshairScale: .1, aimColor: 'teal',
    masterVolume: '0.4', effectsVolume: -1, ambienceVolume: 4, distressVolume: '0.25', bloodEffects: false, hudScale: 9,
    hudDetail: 'compact', sound: false, showFPS: true, autoReload: false,
    touchControls: false, callsign: '  Red\n Fox  ', debugGodMode: true,
  });
  assert.equal(settings.renderScale, .75); assert.equal(settings.frameLimit, 120);
  assert.equal(settings.cameraZoom, 2); assert.equal(settings.cameraLookahead, 0);
  assert.equal(settings.crosshairScale, .5); assert.equal(settings.masterVolume, .4);
  assert.equal(settings.effectsVolume, 0); assert.equal(settings.ambienceVolume, 1);
  assert.equal(settings.distressVolume, .25); assert.equal(settings.bloodEffects, false);
  assert.equal(settings.hudScale, 1.8); assert.equal(settings.callsign, 'Red Fox');
  assert.equal(settings.touchControls, false); assert.equal(settings.autoReload, false);
  assert.equal(Object.hasOwn(settings, 'debugGodMode'), false);
});

test('malformed storage restores validated defaults without treating strings as boolean toggles', () => {
  const defaults = createDefaults({ reducedMotion: true });
  const result = normalizePreferences({
    role: 'commander', guidance: 'maximum', renderScale: 20, frameLimit: 10000,
    sound: 'false', reducedMotion: null, bloodEffects: 'false', distressVolume: Infinity, aimLine: 0, cameraZoom: NaN,
    masterVolume: Infinity, hudScale: {}, touchControls: 'false', completed: [],
  }, defaults);
  assert.deepEqual(result, normalizePreferences({}, defaults));
  assert.deepEqual(normalizePreferences(null), normalizePreferences([]));
  assert.deepEqual(normalizePreferences({}, { cameraZoom: -100, sound: 'yes' }).cameraZoom, .5);
  assert.equal(normalizePreferences({}, { sound: 'yes' }).sound, true);
});

test('valid saved mission results survive normalization and malformed records cannot count as wins', () => {
  const completed = JSON.parse('{"cordon":{"time":412,"squad":4,"civilianHarm":0,"role":"leader","extra":"ignored"},"first-crash":true,"night-relief":{"time":-1,"squad":4,"civilianHarm":0,"role":"member"},"__proto__":{"polluted":true},"constructor":true}');
  const result = normalizePreferences({ completed });
  assert.deepEqual(result.completed, { cordon: {time:412,squad:4,civilianHarm:0,role:'leader'}, 'first-crash': true });
  result.completed.cordon.time = 99;
  assert.equal(completed.cordon.time, 412);
  assert.equal({}.polluted, undefined);
});

test('existing desktop preferences gain independent mobile defaults without overwriting either device setup', () => {
  const old = { cameraZoom: 1.3, hudScale: 1.2, hudDetail: 'standard', completed: { cordon: true } };
  const migrated = normalizePreferences(old);
  assert.equal(migrated.mobileCameraZoom, .75); assert.equal(migrated.mobileHudScale, .85); assert.equal(migrated.mobileHudDetail, 'compact');
  assert.equal(migrated.cameraZoom, 1.3); assert.equal(migrated.hudScale, 1.2); assert.equal(migrated.hudDetail, 'standard');
  assert.deepEqual(migrated.completed, { cordon: true });
  const customized = normalizePreferences({ ...migrated, mobileCameraZoom: '0.6', mobileHudScale: '1.1', mobileHudDetail: 'standard' });
  assert.equal(customized.mobileCameraZoom, .6); assert.equal(customized.mobileHudScale, 1.1); assert.equal(customized.mobileHudDetail, 'standard');
  assert.equal(customized.cameraZoom, 1.3); assert.equal(customized.hudScale, 1.2);
  const bounded = normalizePreferences({ mobileCameraZoom: 0, mobileHudScale: 5, mobileHudDetail: 'hidden' });
  assert.equal(bounded.mobileCameraZoom, .45); assert.equal(bounded.mobileHudScale, 1.5); assert.equal(bounded.mobileHudDetail, 'compact');
});

test('combat control transparency migrates without hiding controls or changing the saved layout', () => {
  const previous = { mobileHudScale: 1.1, hudScale: 1.2, completed: { cordon: true } };
  const migrated = normalizePreferences(previous);
  assert.equal(migrated.combatHudOpacity, 1);
  assert.equal(migrated.mobileHudScale, previous.mobileHudScale);
  assert.equal(migrated.hudScale, previous.hudScale);
  assert.deepEqual(migrated.completed, previous.completed);
  assert.equal(normalizePreferences({ ...migrated, combatHudOpacity: '0.45' }).combatHudOpacity, .45);
  assert.equal(normalizePreferences({ combatHudOpacity: 0 }).combatHudOpacity, .15);
  assert.equal(normalizePreferences({ combatHudOpacity: -2 }).combatHudOpacity, .15);
  assert.equal(normalizePreferences({ combatHudOpacity: 2 }).combatHudOpacity, 1);
  for (const value of [null, '', {}, NaN, Infinity, true])
    assert.equal(normalizePreferences({ combatHudOpacity: value }).combatHudOpacity, 1);
});

test('touch firing distance migrates independently and survives saved slider values', () => {
  const older = normalizePreferences({ mobileHudScale: 1.1, cameraZoom: 1.2 });
  assert.equal(older.touchFireThreshold, .88);
  const saved = normalizePreferences(JSON.parse(JSON.stringify({ ...older, touchFireThreshold: '0.94' })));
  assert.equal(saved.touchFireThreshold, .94);
  assert.equal(saved.mobileHudScale, 1.1); assert.equal(saved.cameraZoom, 1.2);
  assert.equal(normalizePreferences({ touchFireThreshold: -1 }).touchFireThreshold, .72);
  assert.equal(normalizePreferences({ touchFireThreshold: 2 }).touchFireThreshold, .96);
  for (const value of [null, '', {}, NaN, Infinity]) {
    assert.equal(normalizePreferences({ touchFireThreshold: value }).touchFireThreshold, .88);
  }
});

test('older preferences gain asymmetric stick defaults without changing firing distance or saved progress', () => {
  const older = normalizePreferences({
    touchFireThreshold: .94, mobileHudScale: 1.1, mobileCameraZoom: .9,
    hudScale: 1.2, cameraZoom: 1.3, completed: { cordon: true },
  });
  assert.equal(older.touchMoveSize, .8); assert.equal(older.touchAimSize, 1.5);
  assert.equal(older.touchFireThreshold, .94);
  assert.equal(older.mobileHudScale, 1.1); assert.equal(older.mobileCameraZoom, .9);
  assert.equal(older.hudScale, 1.2); assert.equal(older.cameraZoom, 1.3);
  assert.deepEqual(older.completed, { cordon: true });
  const saved = normalizePreferences(JSON.parse(JSON.stringify({ ...older, touchMoveSize: '0.65', touchAimSize: '1.9' })));
  assert.equal(saved.touchMoveSize, .65); assert.equal(saved.touchAimSize, 1.9);
  assert.equal(saved.touchFireThreshold, .94); assert.equal(saved.mobileHudScale, 1.1);
  const changedLeft = normalizePreferences({ ...saved, touchMoveSize: 1.1 });
  assert.equal(changedLeft.touchMoveSize, 1.1); assert.equal(changedLeft.touchAimSize, 1.9);
  const changedRight = normalizePreferences({ ...saved, touchAimSize: 1.2 });
  assert.equal(changedRight.touchMoveSize, .65); assert.equal(changedRight.touchAimSize, 1.2);
});

test('stick-size preferences clamp each independent range and reject malformed saved values', () => {
  const minimum = normalizePreferences({ touchMoveSize: -2, touchAimSize: 0 });
  assert.equal(minimum.touchMoveSize, .4); assert.equal(minimum.touchAimSize, .6);
  const maximum = normalizePreferences({ touchMoveSize: 99, touchAimSize: 99 });
  assert.equal(maximum.touchMoveSize, 1.6); assert.equal(maximum.touchAimSize, 2.5);
  for (const value of [null, '', {}, [], NaN, Infinity]) {
    const restored = normalizePreferences({ touchMoveSize: value, touchAimSize: value });
    assert.equal(restored.touchMoveSize, .8); assert.equal(restored.touchAimSize, 1.5);
  }
  const reset = createDefaults();
  assert.equal(reset.touchMoveSize, .8); assert.equal(reset.touchAimSize, 1.5);
});

test('automatic rendering observes pixel budgets and quality DPR caps at desktop and mobile sizes', () => {
  for (const [quality, pixels, maxDpr] of [['performance',1_600_000,1],['balanced',2_073_600,1.5],['high',5_300_000,2]]) {
    const density = renderDensity(2560, 1440, 2, 'auto', quality);
    assert.ok(2560 * 1440 * density ** 2 <= pixels + .001);
    assert.ok(density <= maxDpr);
    near(renderDensity(390, 844, 3, 'auto', quality), maxDpr);
  }
  near(renderDensity(2560,1440,1,'auto','balanced'),.75);
  near(renderDensity(2560,1440,2,'auto','performance'),Math.sqrt(1_600_000/(2560*1440)));
  assert.equal(renderDensity(7680,4320,3,'auto','performance'),.5);
});

test('explicit resolution scales capped native DPR independently of effects quality', () => {
  for (const quality of ['performance', 'balanced', 'high']) {
    near(renderDensity(2560,1440,1,.75,quality),.75);
    near(renderDensity(2560,1440,2,'0.75',quality),1.5);
    near(renderDensity(2560,1440,3,1,quality),2);
    near(renderDensity(2560,1440,.5,.75,quality),.5);
  }
  assert.ok(Number.isFinite(renderDensity(NaN,0,Infinity,'invalid','unknown')));
});


test('older saves gain slower scoped aim and stronger close reports while preserving user choices', () => {
  const saved = { cameraZoom:1.25, mobileCameraZoom:.65, masterVolume:.35, effectsVolume:.7,
    fogDensity:.6, completed:{cordon:true}, sound:false };
  const migrated = normalizePreferences(saved);
  for (const [key,value] of Object.entries(saved)) assert.deepEqual(migrated[key],value);
  assert.equal(migrated.scopeSensitivity,.5);
  assert.equal(migrated.scopeSmoothing,.12);
  assert.equal(migrated.scopeDistance,1200);
  assert.equal(migrated.nearGunfireVolume,2);
  assert.equal(migrated.armorVolume,1);
  assert.equal(migrated.battlefieldBrightness,1);
  assert.equal(migrated.battlefieldContrast,1);
  assert.equal(migrated.blastEffects,1);
  const customized = normalizePreferences({...migrated,scopeSensitivity:'0.25',scopeSmoothing:'0',scopeDistance:'1800',nearGunfireVolume:'1.5'});
  assert.equal(customized.scopeSensitivity,.25); assert.equal(customized.scopeSmoothing,0);
  assert.equal(customized.scopeDistance,1800); assert.equal(customized.nearGunfireVolume,1.5);
  assert.deepEqual(normalizePreferences(JSON.parse(JSON.stringify(customized))),customized);
});

test('every advertised slider endpoint survives storage instead of hitting a narrower hidden clamp', async () => {
  const html = await readFile(new URL('../public/index.html',import.meta.url),'utf8');
  let count=0;
  for (const match of html.matchAll(/<input[^>]*data-setting="([^"]+)"[^>]*type="range"[^>]*min="([^"]+)"[^>]*max="([^"]+)"/g)) {
    const [,key,min,max]=match;
    for (const value of [Number(min),Number(max)]) {
      const stored=JSON.parse(JSON.stringify(normalizePreferences({[key]:String(value)})));
      assert.equal(normalizePreferences(stored)[key],value,`${key} advertises ${value}`);
    }
    count++;
  }
  assert.ok(count>=25,'the rendered controls expose the extended visual and scope settings');
});

test('expanded resolution choices remain bounded and work on ordinary-density screens', () => {
  for (const scale of [.5,1.25,1.5]) {
    assert.equal(normalizePreferences({renderScale:String(scale)}).renderScale,scale);
    near(renderDensity(2560,1440,1,scale,'balanced'),scale);
    assert.ok(renderDensity(2560,1440,3,scale,'high')<=2);
  }
});
