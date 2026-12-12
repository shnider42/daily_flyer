import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, SETTINGS_KEY, SAVE_KEY, readSettings, normalizeSettings, renderDensity } from '../public/state.mjs';
import { LEGACY_CONTROLS_KEY, CONTROL_ACTIONS, createDefaultBindings, normalizeBindings, actionForToken, actionHeld, eventToken, rebindControl, primaryBindings } from '../public/control-bindings.mjs';
import { SETTINGS_KEYS, SETTINGS_TABS, SETTING_FIELDS, renderSettingsPanel, settingsResetPatch } from '../public/settings-panel.mjs';

test('existing settings receive toggle crouch while an explicit hold preference survives reload',()=>{
  const read=raw=>readSettings({getItem:key=>key===SETTINGS_KEY?JSON.stringify(raw):null});
  assert.equal(read({volume:.2}).crouchMode,'toggle');
  const held=read({crouchMode:'hold',volume:.2});assert.equal(held.crouchMode,'hold');assert.equal(held.volume,.2);
  assert.equal(read({crouchMode:'invalid'}).crouchMode,'toggle');
  assert.equal(settingsResetPatch(held,'audio').crouchMode,'hold');
  assert.equal(settingsResetPatch(held,'controls').crouchMode,'toggle');
});

test('legacy settings and controls migrate together without writing or changing the campaign', () => {
  const campaign = JSON.stringify({ version: 1, chapterIndex: 12, flags: { leaveEarly: true } });
  const values = new Map([
    [SAVE_KEY, campaign],
    [SETTINGS_KEY, JSON.stringify({ volume: .2, textSize: 1.2, reducedMotion: true })],
    [LEGACY_CONTROLS_KEY, JSON.stringify({ fire: 'KeyF', interact: 'Mouse0', hold: null })],
  ]);
  const readKeys = [], storage = { getItem(key) { readKeys.push(key); return values.get(key) ?? null; }, setItem() { throw Error('Migration must be read only.'); } };
  const settings = readSettings(storage);
  assert.equal(settings.volume, .2); assert.equal(settings.textSize, 1.2); assert.equal(settings.reducedMotion, true);
  assert.deepEqual(settings.keyBindings.fire, ['KeyF', null]);
  assert.deepEqual(settings.keyBindings.interact, ['Mouse0', null]);
  assert.deepEqual(settings.keyBindings.hold, [null, null]);
  assert.equal(actionForToken('KeyF', settings.keyBindings), 'fire');
  assert.equal(settings.keyBindings.assist.includes('KeyF'), false, 'inherited defaults must not steal explicit saved assignments');
  assert.equal(settings.storyMode, 'full'); assert.equal(settings.autoReload, true);
  assert.deepEqual(readKeys, [SETTINGS_KEY, LEGACY_CONTROLS_KEY]); assert.equal(values.get(SAVE_KEY), campaign);
});

test('new binding settings take precedence over the obsolete separate control file', () => {
  const modern = createDefaultBindings(); modern.fire = ['KeyZ', 'Mouse0'];
  const reads = [], storage = { getItem(key) {
    reads.push(key);
    return key === SETTINGS_KEY ? JSON.stringify({ keyBindings: modern }) : JSON.stringify({ fire: 'KeyX' });
  } };
  const settings = readSettings(storage);
  assert.deepEqual(reads, [SETTINGS_KEY]);
  assert.equal(actionForToken('KeyZ', settings.keyBindings), 'fire');
  assert.equal(actionForToken('KeyX', settings.keyBindings), null);
});

test('malformed storage cannot crash preferences or share mutable binding arrays with defaults', () => {
  for (const raw of [null, [], 'text', 42, new Date(), Object.create({ muted: true })]) {
    const clean = normalizeSettings(raw);
    assert.equal(clean.muted, false); assert.equal(clean.storyMode, 'full');
    clean.keyBindings.fire[0] = 'KeyL';
    assert.equal(DEFAULT_SETTINGS.keyBindings.fire[0], 'Mouse0');
  }
  assert.equal(readSettings({ getItem() { throw Error('Storage denied'); } }).volume, .48);
  const clean = normalizeSettings({ volume: NaN, weaponVolume: Infinity, explosionVolume: -4, fogDensity: 0, frameLimit: 999,
    graphicsQuality: 'ultra', renderScale: .2, autoReload: 'false', unknown: true, keyBindings: { fire: ['F5', 'Escape'] } });
  assert.equal(clean.volume, .48); assert.equal(clean.weaponVolume, 1); assert.equal(clean.explosionVolume, 0);
  assert.equal(clean.fogDensity, .35); assert.equal(clean.frameLimit, 60); assert.equal(clean.graphicsQuality, 'balanced');
  assert.equal(clean.renderScale, 'auto'); assert.equal(clean.autoReload, true); assert.equal(clean.unknown, undefined);
  assert.deepEqual(clean.keyBindings.fire, ['Mouse0', null]);
});

test('settings reset is scoped to its tab and never resets unrelated preferences', () => {
  const settings = normalizeSettings({ volume: .1, weaponVolume: .2, difficulty: 'veteran', storyMode: 'brief', fogDensity: .9,
    aimAssist: false, keyBindings: { fire: 'KeyZ' } });
  const audio = settingsResetPatch(settings, 'audio');
  assert.equal(audio.volume, DEFAULT_SETTINGS.volume); assert.equal(audio.weaponVolume, DEFAULT_SETTINGS.weaponVolume);
  assert.equal(audio.difficulty, 'veteran'); assert.equal(audio.storyMode, 'brief'); assert.equal(audio.fogDensity, .9);
  assert.deepEqual(audio.keyBindings.fire, ['KeyZ', null]);
  const controls = settingsResetPatch(settings, 'controls');
  assert.equal(controls.aimAssist, true); assert.deepEqual(controls.keyBindings.fire, ['Mouse0', null]);
  assert.equal(controls.volume, .1); assert.equal(controls.storyMode, 'brief');
  const all = settingsResetPatch(settings);
  assert.deepEqual(all, normalizeSettings(DEFAULT_SETTINGS));
  assert.equal(settings.aimAssist, false); assert.equal(settings.volume, .1);
});

test('rebinding requires deliberate conflict replacement and preserves a second independent slot', () => {
  const original = createDefaultBindings();
  let result = rebindControl(original, 'fire', 1, 'KeyE');
  assert.equal(result.ok, false); assert.equal(result.conflicts[0].action, 'interact');
  assert.deepEqual(original.fire, ['Mouse0', null]); assert.deepEqual(original.interact, ['KeyE', null]);
  result = rebindControl(original, 'fire', 1, 'KeyE', { resolveConflict: true });
  assert.equal(result.ok, true); assert.deepEqual(result.bindings.fire, ['Mouse0', 'KeyE']);
  assert.deepEqual(result.bindings.interact, [null, null]);
  assert.equal(actionForToken('KeyE', result.bindings), 'fire');
  assert.equal(actionHeld('fire', new Set(['KeyE']), result.bindings), true);
  assert.equal(actionHeld('fire', new Set(['Mouse0']), result.bindings), true);
  assert.equal(actionHeld('interact', new Set(['KeyE']), result.bindings), false);
  result = rebindControl(result.bindings, 'fire', 0, null);
  assert.equal(primaryBindings(result.bindings).fire, 'KeyE');
});

test('Escape and browser shortcuts stay available during binding changes', () => {
  const bindings = createDefaultBindings();
  assert.equal(rebindControl(bindings, 'fire', 0, 'Escape').ok, false);
  assert.equal(rebindControl(bindings, 'fire', 0, 'Tab').ok, false);
  assert.equal(rebindControl(bindings, 'fire', 0, 'F5').ok, false);
  assert.equal(eventToken({ code: 'KeyR', ctrlKey: true }), null);
  assert.equal(eventToken({ code: 'KeyW', metaKey: true }), null);
  assert.equal(eventToken({ pointerType: 'touch', button: 0 }), null);
  assert.equal(eventToken({ pointerType: 'mouse', button: 2 }), 'Mouse2');
  assert.equal(actionForToken('Escape', normalizeBindings({ pause: [null, null] })), 'pause');
  assert.equal(actionHeld('pause', new Set(['Escape']), normalizeBindings({ pause: [null, null] })), true);
  assert.equal(new Set(CONTROL_ACTIONS.map(action => action.id)).size, CONTROL_ACTIONS.length);
});

test('high resolution screens use a bounded pixel budget with explicit quality choices', () => {
  const performance = renderDensity(2560, 1440, 2, 'auto', 'performance');
  const balanced = renderDensity(2560, 1440, 2, 'auto', 'balanced');
  const high = renderDensity(2560, 1440, 2, 'auto', 'high');
  assert.ok(performance < balanced && balanced < high);
  assert.ok(2560 * 1440 * balanced ** 2 <= 2073600.01);
  assert.equal(renderDensity(390, 844, 3, 'auto', 'performance'), 1);
  assert.equal(renderDensity(390, 844, 3, 1, 'high'), 2);
  assert.equal(renderDensity(390, 844, 2, .75, 'high'), 1.5);
  assert.ok(Number.isFinite(renderDensity(NaN, Infinity, null, 'auto', '__proto__')));
});

test('the panel exposes every supported setting once, with linked tab panels and descriptions', () => {
  const html = renderSettingsPanel(DEFAULT_SETTINGS, { initialTab: 'audio', audioPreview: true });
  const fields = [...html.matchAll(/data-preference="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(fields).size, fields.length);
  assert.deepEqual([...fields, 'keyBindings'].sort(), [...SETTINGS_KEYS].sort());
  assert.deepEqual([...SETTINGS_KEYS].sort(), Object.keys(DEFAULT_SETTINGS).sort());
  for (const tab of SETTINGS_TABS) {
    assert.ok(html.includes(`aria-controls="preference-panel-${tab.id}"`));
    assert.ok(html.includes(`aria-labelledby="preference-tab-${tab.id}"`));
  }
  assert.match(html, /data-preference-tab="audio" role="tab"[^>]*aria-selected="true"/);
  assert.equal([...html.matchAll(/data-settings-audio=/g)].length, 5);
  assert.equal(renderSettingsPanel(DEFAULT_SETTINGS).includes('data-settings-audio='), false, 'no dead sound-test buttons when no preview callback exists');
  assert.equal([...html.matchAll(/data-bind-action=/g)].length, CONTROL_ACTIONS.length * 2);
});

test('native range steps represent every default exactly instead of silently rounding stored preferences',()=>{
  for(const field of SETTING_FIELDS.filter(field=>field.type==='range')){
    const steps=(DEFAULT_SETTINGS[field.key]-field.min)/field.step;
    assert.ok(Math.abs(steps-Math.round(steps))<1e-8,`${field.key}: native slider must retain the displayed default`);
  }
});
