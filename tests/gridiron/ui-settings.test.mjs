import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UI_DEFAULTS, uiPreferences, uiStyleProperties, gridironStickInput,
} from '../../daily_flyer/themes/pocket_gridiron_assets/ui-settings.js';
import { stickInput } from '../../daily_flyer/themes/pocket_gridiron_assets/controls.js';

test('old or malformed saved preferences receive safe defaults without losing valid zero settings', () => {
  for (const input of [undefined, null, true, false, 4, '', 'settings', [], [0]]) {
    assert.deepEqual(uiPreferences(input), UI_DEFAULTS);
  }
  const input = { controlOpacity: 0, hudOpacity: '0', edgeInset: 0, bottomLift: '0', deadZone: 0, compactHud: false };
  const prefs = uiPreferences(input);
  for (const key of ['controlOpacity', 'hudOpacity', 'edgeInset', 'bottomLift', 'deadZone']) assert.equal(prefs[key], 0, key);
  assert.equal(prefs.compactHud, false);
  assert.equal(uiStyleProperties(prefs)['--pg-control-alpha'], '0');
  assert.equal(uiStyleProperties(prefs)['--pg-hud-alpha'], '0');
  assert.equal(uiStyleProperties(prefs)['--pg-control-active-alpha'], '0.24');
  assert.equal(UI_DEFAULTS.controlOpacity, .28);
  assert.ok(Object.isFrozen(UI_DEFAULTS));
});

test('non-finite values, booleans, objects and empty strings cannot enter CSS or coerce into settings', () => {
  const numericKeys = Object.keys(UI_DEFAULTS).filter(key => key !== 'compactHud');
  for (const invalid of [NaN, Infinity, -Infinity, 'Infinity', 'NaN', '', '  ', null, true, false, {}, [], [1], 'red; display:none']) {
    const raw = Object.fromEntries(numericKeys.map(key => [key, invalid]));
    raw.compactHud = 'false';
    assert.deepEqual(uiPreferences(raw), UI_DEFAULTS);
    assert.deepEqual(uiStyleProperties(raw), uiStyleProperties());
  }
  const inherited = Object.create({ controlOpacity: 1, compactHud: false });
  inherited.unknown = 'ignored';
  assert.deepEqual(uiPreferences(inherited), UI_DEFAULTS);
  assert.deepEqual(Object.keys(uiPreferences({ extra: 42 })), Object.keys(UI_DEFAULTS));
});

test('settings clamp at usable bounds and numeric strings are accepted without mutating storage', () => {
  const low = uiPreferences({ controlOpacity: -1, hudOpacity: '-3', joystickScale: -2, buttonScale: 0, edgeInset: -12, bottomLift: -8, deadZone: -.2 });
  assert.deepEqual(low, { controlOpacity: 0, hudOpacity: 0, joystickScale: .75, buttonScale: .85, edgeInset: 0, bottomLift: 0, deadZone: 0, compactHud: true });
  const high = uiPreferences({ controlOpacity: 3, hudOpacity: 2, joystickScale: 9, buttonScale: 9, edgeInset: 70, bottomLift: 200, deadZone: 1 });
  assert.deepEqual(high, { controlOpacity: 1, hudOpacity: 1, joystickScale: 1.35, buttonScale: 1.3, edgeInset: 36, bottomLift: 64, deadZone: .3, compactHud: true });
  const raw = Object.freeze({ joystickScale: ' 1.1 ', buttonScale: '1.2', edgeInset: '24', bottomLift: '16', controlOpacity: '.4' });
  const prefs = uiPreferences(raw);
  assert.equal(prefs.joystickScale, 1.1);
  assert.equal(prefs.buttonScale, 1.2);
  assert.equal(prefs.edgeInset, 24);
  assert.equal(prefs.bottomLift, 16);
  assert.equal(raw.joystickScale, ' 1.1 ');
});

test('styles preserve readable action feedback and constrain the physical control layout', () => {
  assert.deepEqual(uiStyleProperties(), {
    '--pg-control-alpha': '0.28',
    '--pg-control-active-alpha': '0.52',
    '--pg-hud-alpha': '0.82',
    '--pg-stick-size': '100px',
    '--pg-button-height': '54px',
    '--pg-action-width': '216px',
    '--pg-edge-inset': '12px',
    '--pg-bottom-lift': '8px',
  });
  const larger = uiStyleProperties({ joystickScale: 1.1, buttonScale: 1.2, controlOpacity: .9 });
  assert.equal(larger['--pg-stick-size'], '110px');
  assert.equal(larger['--pg-button-height'], '64.8px');
  assert.equal(larger['--pg-action-width'], '259.2px');
  assert.equal(larger['--pg-control-active-alpha'], '1');
  assert.ok(parseFloat(uiStyleProperties({ buttonScale: 0 })['--pg-button-height']) >= 44);
});

test('adjustable dead zone suppresses thumb drift without hiding the knob or reducing full speed', () => {
  const drift = gridironStickInput(4, 3, 40, .2);
  assert.equal(Math.hypot(drift.x, drift.y), 0);
  assert.equal(drift.px, 4);
  assert.equal(drift.py, 3);
  const responsive = gridironStickInput(4, 3, 40, 0);
  assert.ok(Math.abs(Math.hypot(responsive.x, responsive.y) - .125) < 1e-12);
  const half = gridironStickInput(24, 0, 40, .2);
  assert.ok(Math.abs(half.x - .5) < 1e-12);
  for (const deadZone of [0, .12, .3]) {
    const full = gridironStickInput(120, -120, 40, deadZone);
    assert.ok(Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-12);
    assert.ok(Math.abs(Math.hypot(full.px, full.py) - 40) < 1e-12);
    assert.ok(full.x > 0 && full.y > 0 && full.py < 0);
  }
});

test('invalid stick geometry stays neutral and the default matches existing Gridiron movement', () => {
  for (const args of [[0, 0, 0], [8, 8, -1], [NaN, 0, 40], [0, Infinity, 40], [5, 5, NaN], ['5', 5, 40], [null, 0, 40], [Number.MAX_VALUE, Number.MAX_VALUE, 40]]) {
    assert.deepEqual(gridironStickInput(...args), { x: 0, y: 0, px: 0, py: 0 });
  }
  for (const radius of [24, 32, 43.2]) {
    for (const [dx, dy] of [[0, 0], [2, -1], [16, 0], [10, -20], [-34, 13], [80, -80]]) {
      assert.deepEqual(gridironStickInput(dx, dy, radius), stickInput(dx, dy, radius));
    }
  }
  assert.deepEqual(gridironStickInput(10, -5, 40, NaN), gridironStickInput(10, -5, 40));
});
