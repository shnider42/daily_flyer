import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fitSportsLayout, normalizeSportsSettings, SPORTS_TOUCH_DEFAULTS, SPORTS_TOUCH_LIMITS,
} from './layout.mjs';

const EPSILON = 1e-7;
const viewports = [
  {name: 'narrow phone', width: 320, height: 568},
  {name: 'small portrait', width: 320, height: 480, safe: {top: 20}},
  {name: 'phone with notch', width: 390, height: 844, safe: {top: 47, bottom: 34}},
  {name: 'large phone with browser chrome', width: 428, height: 746, safe: {top: 47, bottom: 34}},
  {name: 'small landscape', width: 568, height: 320},
  {name: 'landscape with notch', width: 667, height: 375, safe: {left: 44, right: 44, bottom: 21}},
  {name: 'phone landscape', width: 844, height: 390, safe: {left: 47, right: 47, bottom: 21}},
  {name: 'short landscape', width: 653, height: 280, safe: {left: 44, right: 44, bottom: 21}},
  {name: 'small preview', width: 320, height: 240},
  {name: 'tablet', width: 1024, height: 768, safe: {bottom: 20}},
  {name: 'desktop', width: 1280, height: 720},
];

function assertUsable(viewport, settings, label) {
  const layout = fitSportsLayout({...viewport, settings});
  const {controls, groups} = layout;
  const edge = {top: 0, right: 0, bottom: 0, left: 0, ...viewport.safe};
  const entries = Object.entries(controls);
  assert.equal(layout.fitsViewport, true, `${viewport.name}: ${label} fits`);
  assert.deepEqual(Object.keys(controls).sort(), ['contain', 'lob', 'move', 'pass', 'shoot', 'sprint', 'through']);
  for (const [name, box] of entries) {
    const context = `${viewport.name}: ${label}: ${name}`;
    assert.ok(Object.values(box).every(Number.isFinite), `${context} is finite`);
    assert.ok(box.width >= 44 && box.height >= 44, `${context} retains minimum hit target`);
    assert.ok(box.left + EPSILON >= edge.left, `${context} clears left safe inset`);
    assert.ok(box.top + EPSILON >= edge.top + 64, `${context} clears scoreboard and top safe inset`);
    assert.ok(box.left + box.width <= viewport.width - edge.right + EPSILON, `${context} clears right safe inset`);
    assert.ok(box.top + box.height <= viewport.height - edge.bottom - 8 + EPSILON, `${context} clears bottom safe inset`);
  }
  for (let first = 0; first < entries.length; first++) {
    for (let second = first + 1; second < entries.length; second++) {
      const [aName, a] = entries[first], [bName, b] = entries[second];
      const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
      const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
      assert.ok(width <= EPSILON || height <= EPSILON,
        `${viewport.name}: ${label}: ${aName} and ${bName} have independent hit rectangles`);
    }
  }
  const centerX = box => box.left + box.width / 2;
  const centerY = box => box.top + box.height / 2;
  assert.equal(centerX(controls.through), centerX(controls.pass), 'Y and A retain the center column');
  assert.equal(centerY(controls.lob), centerY(controls.shoot), 'X and B retain the center row');
  assert.ok(centerX(controls.lob) < centerX(controls.pass) && centerX(controls.pass) < centerX(controls.shoot),
    'handedness must not mirror X and B');
  assert.ok(centerY(controls.through) < centerY(controls.lob) && centerY(controls.lob) < centerY(controls.pass),
    'Y stays above A');
  const left = settings.leftHanded ? groups.actions : groups.move;
  const right = settings.leftHanded ? groups.move : groups.actions;
  assert.ok(left.left + left.width + 12 <= right.left + EPSILON, 'thumb groups retain a clear gap');
  assert.ok(groups.utilities.top + groups.utilities.height + 10 <= controls.move.top + EPSILON,
    'utilities stay above movement travel');
  return layout;
}

const geometryKeys = ['moveSize', 'buttonSize', 'inset', 'lift'];
for (const viewport of viewports) {
  test(`${viewport.name}: default and all extreme preferences retain usable geometry`, () => {
    for (const leftHanded of [false, true]) {
      assertUsable(viewport, {...SPORTS_TOUCH_DEFAULTS, leftHanded}, `default, leftHanded=${leftHanded}`);
      for (let mask = 0; mask < 2 ** geometryKeys.length; mask++) {
        const settings = {...SPORTS_TOUCH_DEFAULTS, leftHanded};
        geometryKeys.forEach((key, bit) => { settings[key] = SPORTS_TOUCH_LIMITS[key][(mask >> bit) & 1]; });
        assertUsable(viewport, settings, `extrema ${mask}, leftHanded=${leftHanded}`);
      }
    }
  });
}

test('default portrait utilities stack and landscape utilities fit in one row', () => {
  const portrait = fitSportsLayout({width: 390, height: 844});
  assert.equal(portrait.utilitiesInRow, false);
  assert.equal(portrait.controls.contain.width, 80);
  assert.equal(portrait.controls.sprint.width, 80);
  assert.ok(portrait.controls.contain.top < portrait.controls.sprint.top);
  const landscape = fitSportsLayout({width: 844, height: 390});
  assert.equal(landscape.utilitiesInRow, true);
  assert.equal(landscape.controls.contain.top, landscape.controls.sprint.top);
  assert.ok(landscape.controls.contain.left < landscape.controls.sprint.left);
});

test('fitting and rotating never overwrite saved preferred sizes', () => {
  const settings = Object.freeze({...SPORTS_TOUCH_DEFAULTS, moveSize: 160, buttonSize: 80, inset: 64, lift: 120});
  const before = structuredClone(settings);
  const narrow = fitSportsLayout({width: 320, height: 568, settings});
  const wide = fitSportsLayout({width: 1280, height: 720, settings});
  assert.equal(narrow.fitted, true);
  assert.ok(narrow.controls.move.width < settings.moveSize);
  assert.ok(narrow.controls.pass.width < settings.buttonSize);
  assert.equal(wide.controls.move.width, settings.moveSize);
  assert.equal(wide.controls.pass.width, settings.buttonSize);
  assert.equal(wide.applied.inset, settings.inset);
  assert.equal(wide.applied.lift, settings.lift);
  assert.equal(wide.fitted, false);
  assert.deepEqual(settings, before);
  assert.deepEqual(fitSportsLayout({width: 320, height: 568, settings}), narrow);
});

test('transparency, dead zone, and sensitivity never alter geometry', () => {
  const viewport = {width: 390, height: 844, safe: {top: 47, bottom: 34}};
  const baseline = fitSportsLayout(viewport);
  for (const settings of [
    {opacity: .1, moveDeadZone: .04, sensitivity: .6},
    {opacity: 1, moveDeadZone: .4, sensitivity: 1.6},
  ]) assert.deepEqual(fitSportsLayout({...viewport, settings}), baseline);
});

test('saved valid values survive new defaults without mutating unrelated data', () => {
  const saved = Object.freeze({opacity: .67, buttonSize: 70, leftHanded: true, sensitivity: 1.2, volume: .2});
  const normalized = normalizeSportsSettings(saved);
  assert.equal(normalized.opacity, .67);
  assert.equal(normalized.buttonSize, 70);
  assert.equal(normalized.leftHanded, true);
  assert.equal(normalized.sensitivity, 1.2);
  assert.equal(normalized.moveSize, 96);
  assert.equal(saved.volume, .2);
  assert.equal(Object.hasOwn(normalized, 'volume'), false);
  assert.deepEqual(normalizeSportsSettings(null), SPORTS_TOUCH_DEFAULTS);
  assert.deepEqual(normalizeSportsSettings([]), SPORTS_TOUCH_DEFAULTS);
});

test('invalid values recover independently and finite numeric strings are bounded', () => {
  const good = {...SPORTS_TOUCH_DEFAULTS, opacity: .63, moveSize: 120, buttonSize: 68, inset: 28, lift: 56,
    moveDeadZone: .2, sensitivity: 1.2, leftHanded: true};
  for (const key of Object.keys(SPORTS_TOUCH_LIMITS)) {
    for (const invalid of [null, undefined, '', '  ', false, true, NaN, Infinity, -Infinity, 'invalid', {}, []]) {
      const result = normalizeSportsSettings({...good, [key]: invalid});
      assert.equal(result[key], SPORTS_TOUCH_DEFAULTS[key], `${key} recovers from ${String(invalid)}`);
      for (const [other, value] of Object.entries(good)) {
        if (other !== key) assert.equal(result[other], value, `${other} survives invalid ${key}`);
      }
    }
    const [minimum, maximum] = SPORTS_TOUCH_LIMITS[key];
    assert.equal(normalizeSportsSettings({[key]: minimum - 100})[key], minimum);
    assert.equal(normalizeSportsSettings({[key]: maximum + 100})[key], maximum);
    assert.equal(normalizeSportsSettings({[key]: String(good[key])})[key], good[key]);
  }
  for (const invalid of [undefined, null, 0, 1, '', 'true', 'false', {}, []])
    assert.equal(normalizeSportsSettings({...good, leftHanded: invalid}).leftHanded, false);
});

test('an impossible viewport reports its limitation without shrinking below minimum targets', () => {
  const layout = fitSportsLayout({width: 180, height: 160});
  assert.equal(layout.fitsViewport, false);
  for (const box of Object.values(layout.controls)) assert.ok(box.width >= 44 && box.height >= 44);
});
