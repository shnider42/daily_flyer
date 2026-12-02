import test from 'node:test';
import assert from 'node:assert/strict';
import { fitShooterLayout, normalizeTouchSettings, TOUCH_DEFAULTS, TOUCH_LIMITS } from './layout.mjs';

// Browser bounds/hit testing are still required. These contract checks catch
// geometry failures across combinations that are cumbersome to drag by hand.
const viewports = [
  { name: 'narrow phone', width: 320, height: 568 },
  { name: 'short portrait', width: 320, height: 480, safe: { top: 20 } },
  { name: 'phone portrait with notch', width: 390, height: 844, safe: { top: 47, bottom: 34 } },
  { name: 'large phone with browser chrome', width: 428, height: 746, safe: { top: 47, bottom: 34 } },
  { name: 'large phone portrait', width: 428, height: 926, safe: { top: 47, bottom: 34 } },
  { name: 'small landscape', width: 568, height: 320 },
  { name: 'landscape with notch', width: 667, height: 375, safe: { left: 44, right: 44, bottom: 21 } },
  { name: 'phone landscape', width: 844, height: 390, safe: { left: 47, right: 47, bottom: 21 } },
  { name: 'large phone landscape', width: 926, height: 428, safe: { left: 59, right: 59, bottom: 34 } },
  { name: 'short landscape', width: 653, height: 280, safe: { left: 44, right: 44, bottom: 21 } },
  { name: 'tablet', width: 1024, height: 768, safe: { bottom: 20 } },
  { name: 'desktop touch preview', width: 1280, height: 720 },
];
const sizeAndPositionKeys = ['moveSize', 'lookSize', 'buttonSize', 'rightInset', 'rightLift'];
const rightControls = ['look', 'fire', 'tools', 'cycle', 'aim'];
const EPSILON = 1e-7;

function assertUsableLayout(viewport, settings, label) {
  const { controls } = fitShooterLayout({ ...viewport, settings });
  const safe = { left: 0, right: 0, top: 0, bottom: 0, ...viewport.safe };
  const entries = Object.entries(controls);
  assert.deepEqual(entries.map(([name]) => name).sort(), ['aim', 'cycle', 'fire', 'look', 'move', 'tools']);
  for (const [name, box] of entries) {
    const context = `${viewport.name}: ${label}: ${name}`;
    assert.ok(Object.values(box).every(Number.isFinite), `${context} has finite geometry`);
    assert.ok(box.width >= 44 && box.height >= 44, `${context} has a 44px rendered target`);
    assert.ok(box.left + EPSILON >= safe.left, `${context} clears the left safe area`);
    assert.ok(box.top + EPSILON >= safe.top, `${context} clears the top safe area`);
    assert.ok(box.left + box.width <= viewport.width - safe.right + EPSILON, `${context} clears the right safe area`);
    assert.ok(box.top + box.height <= viewport.height - safe.bottom + EPSILON, `${context} clears the bottom safe area`);
  }
  for (let first = 0; first < entries.length; first++) {
    for (let second = first + 1; second < entries.length; second++) {
      const [aName, a] = entries[first], [bName, b] = entries[second];
      const intersectWidth = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
      const intersectHeight = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
      assert.ok(intersectWidth <= EPSILON || intersectHeight <= EPSILON,
        `${viewport.name}: ${label}: ${aName} and ${bName} cannot share an active rectangle`);
    }
  }
  const leftEnd = controls.move.left + controls.move.width;
  const rightStart = Math.min(...rightControls.map(name => controls[name].left));
  assert.ok(leftEnd + 4 <= rightStart + EPSILON, `${viewport.name}: ${label}: thumb groups have a clear horizontal gap`);
  assert.ok(controls.fire.left + controls.fire.width <= controls.look.left - 4 + EPSILON,
    `${viewport.name}: ${label}: deliberate fire remains beside the look stick`);
  assert.ok(controls.tools.left < controls.cycle.left && controls.cycle.left < controls.aim.left,
    `${viewport.name}: ${label}: rotation and fitting preserve utility order`);
  return controls;
}

for (const viewport of viewports) {
  test(`${viewport.name}: default, minimum, maximum, and mixed settings remain usable`, () => {
    assertUsableLayout(viewport, TOUCH_DEFAULTS, 'defaults');
    for (let combination = 0; combination < 2 ** sizeAndPositionKeys.length; combination++) {
      const settings = { ...TOUCH_DEFAULTS };
      sizeAndPositionKeys.forEach((key, index) => {
        settings[key] = TOUCH_LIMITS[key][(combination >> index) & 1];
      });
      assertUsableLayout(viewport, settings, `size/position combination ${combination}`);
    }
  });
}

test('a narrow viewport fits controls without overwriting saved size preferences', () => {
  const preferred = Object.freeze({ ...TOUCH_DEFAULTS, moveSize: 160, lookSize: 168, buttonSize: 80, rightLift: 120, rightInset: 64 });
  const before = structuredClone(preferred);
  const phone = fitShooterLayout({ width: 320, height: 568, settings: preferred });
  assert.equal(phone.fitted, true);
  assert.ok(phone.controls.look.width < preferred.lookSize);
  assert.ok(phone.controls.aim.width < preferred.buttonSize);
  const rotated = fitShooterLayout({ width: 844, height: 390, safe: { left: 47, right: 47, bottom: 21 }, settings: preferred });
  assert.ok(rotated.controls.look.width > phone.controls.look.width);
  assert.deepEqual(preferred, before);
  assert.deepEqual(fitShooterLayout({ width: 320, height: 568, settings: preferred }), phone);
});

test('opacity, sensitivity, and dead zones never change touch geometry', () => {
  const options = { width: 390, height: 844, safe: { top: 47, bottom: 34 } };
  const geometry = fitShooterLayout({ ...options, settings: TOUCH_DEFAULTS });
  for (const settings of [
    { ...TOUCH_DEFAULTS, opacity: 0.1, touchSensitivity: 0.2, moveDeadZone: 0.04, lookDeadZone: 0.4 },
    { ...TOUCH_DEFAULTS, opacity: 1, touchSensitivity: 2, moveDeadZone: 0.4, lookDeadZone: 0.04 },
  ]) assert.deepEqual(fitShooterLayout({ ...options, settings }), geometry);
});

test('a stored valid preference survives defaults added in a later release', () => {
  const stored = Object.freeze({ opacity: 0.64, lookSize: 138, rightLift: 64, touchSensitivity: 1.15 });
  const normalized = normalizeTouchSettings(stored);
  for (const [key, value] of Object.entries(stored)) assert.equal(normalized[key], value);
  for (const key of Object.keys(TOUCH_DEFAULTS)) assert.ok(Number.isFinite(normalized[key]), `${key} is initialized`);
  assert.deepEqual(stored, { opacity: 0.64, lookSize: 138, rightLift: 64, touchSensitivity: 1.15 });
});

test('invalid individual values recover independently without resetting valid preferences', () => {
  const stored = { ...TOUCH_DEFAULTS, opacity: 0.37, moveSize: 126, lookSize: 140, buttonSize: 68, rightInset: 30, rightLift: 92, touchSensitivity: 1.1 };
  const invalidValues = [undefined, null, '', NaN, Infinity, -Infinity, 'not a setting'];
  for (const key of Object.keys(TOUCH_DEFAULTS)) {
    for (const invalid of invalidValues) {
      const result = normalizeTouchSettings({ ...stored, [key]: invalid });
      assert.equal(result[key], TOUCH_DEFAULTS[key], `${key} recovers from ${String(invalid)}`);
      for (const [otherKey, value] of Object.entries(stored)) {
        if (otherKey !== key) assert.equal(result[otherKey], value, `${otherKey} survives invalid ${key}`);
      }
    }
  }
});

test('finite out-of-range preferences are bounded, and numeric stored strings are accepted', () => {
  for (const [key, [minimum, maximum]] of Object.entries(TOUCH_LIMITS)) {
    assert.equal(normalizeTouchSettings({ [key]: minimum - 1000 })[key], minimum);
    assert.equal(normalizeTouchSettings({ [key]: maximum + 1000 })[key], maximum);
  }
  const result = normalizeTouchSettings({ opacity: '0.62', lookSize: '136', rightLift: '42' });
  assert.equal(result.opacity, 0.62);
  assert.equal(result.lookSize, 136);
  assert.equal(result.rightLift, 42);
});

test('normalizing touch preferences does not mutate unrelated stored game settings', () => {
  const stored = Object.freeze({ opacity: 0.7, moveSize: 118, volume: 0.23, quality: 'low', customBinding: 'KeyZ' });
  const result = { ...stored, ...normalizeTouchSettings(stored) };
  assert.equal(result.opacity, 0.7);
  assert.equal(result.moveSize, 118);
  assert.equal(result.volume, 0.23);
  assert.equal(result.quality, 'low');
  assert.equal(result.customBinding, 'KeyZ');
  assert.equal(Object.keys(stored).length, 5);
});
