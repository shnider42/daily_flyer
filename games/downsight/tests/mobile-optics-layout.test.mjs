import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitShooterLayout, TOUCH_DEFAULTS, TOUCH_LIMITS} from '../public/dfe-controls/layout.mjs';
import {fitMobileOpticsLayout} from '../public/mobile-optics-layout.mjs';

const intersects = (a, b) => a.left < b.left + b.width - .01 && a.left + a.width > b.left + .01 && a.top < b.top + b.height - .01 && a.top + a.height > b.top + .01;
const cases = [[320,568], [390,844], [430,932], [844,390], [932,430], [568,320], [667,375]];
const minimum = Object.fromEntries(Object.entries(TOUCH_LIMITS).map(([key, range]) => [key, range[0]]));
const maximum = Object.fromEntries(Object.entries(TOUCH_LIMITS).map(([key, range]) => [key, range[1]]));
const preferences = {
  default: TOUCH_DEFAULTS,
  minimum,
  maximum,
  'large sticks, small buttons': {...maximum, buttonSize: 44, rightInset: 0, rightLift: 8},
  'small sticks, large buttons': {...minimum, buttonSize: 80, rightInset: 64, rightLift: 120},
  'large movement, raised right thumb': {...TOUCH_DEFAULTS, moveSize: 160, rightLift: 120},
};

function headerButtons(width, safe) {
  const right = width - safe.right - 14;
  return [
    {id: 'range-desk', left: right - 100, top: safe.top + 10, width: 100, height: 44},
    {id: 'scorecard', left: right - 192, top: safe.top + 10, width: 84, height: 44},
  ];
}

for (const [width, height] of cases) {
  const safes = [
    {left:0,right:0,top:0,bottom:0},
    width > height ? {left:44,right:44,top:0,bottom:21} : {left:0,right:0,top:47,bottom:34},
  ];
  for (const safe of safes) for (const [name, settings] of Object.entries(preferences)) {
    test(`optics stays clear at ${width}×${height}, ${name}, ${JSON.stringify(safe)}`, () => {
      const {controls} = fitShooterLayout({width, height, safe, settings});
      const before = structuredClone(controls);
      const obstacles = headerButtons(width, safe);
      const rect = fitMobileOpticsLayout({width, height, safe, controls, obstacles});
      assert.equal(rect.fits, true, JSON.stringify(rect));
      assert.deepEqual(rect.overlaps, []);
      assert.deepEqual(controls, before, 'placement must never move the shared controls');
      assert.equal(rect.height, 58);
      assert.ok(rect.width >= 212 && rect.width <= 296, '44px buttons must fit without scaling');
      assert.ok(rect.left >= safe.left + 14 - .01);
      assert.ok(rect.left + rect.width <= width - safe.right - 14 + .01);
      assert.ok(rect.top >= safe.top + 8 - .01);
      assert.ok(rect.top + rect.height <= height - safe.bottom - 8 + .01);
      for (const [id, control] of Object.entries(controls)) assert.equal(intersects(rect, control), false, id);
      for (const button of obstacles) assert.equal(intersects(rect, button), false, button.id);
      assert.equal(intersects(rect, {left:width/2-32,top:height/2-32,width:64,height:64}), false, 'central reticle');
    });
  }
}

test('landscape uses the open bottom-center gap instead of covering the sight picture', () => {
  const width = 844, height = 390;
  const {controls} = fitShooterLayout({width, height});
  const rect = fitMobileOpticsLayout({width, height, controls});
  assert.equal(rect.left + rect.width / 2, width / 2);
  assert.equal(rect.top + rect.height, height - 8);
});

test('portrait places the row just above the thumb controls when room is available', () => {
  const width = 390, height = 844;
  const {controls} = fitShooterLayout({width, height});
  const rect = fitMobileOpticsLayout({width, height, controls});
  assert.equal(rect.left + rect.width / 2, width / 2);
  assert.ok(Math.abs(rect.top + rect.height + 6 - Math.min(...Object.values(controls).map(c=>c.top))) < .01);
});

test('raised portrait controls send optics above the reticle', () => {
  const width = 320, height = 568;
  const {controls} = fitShooterLayout({width, height, settings:maximum});
  const rect = fitMobileOpticsLayout({width, height, controls});
  assert.equal(rect.fits, true);
  assert.ok(rect.top + rect.height <= height / 2 - 32 - 6 + .01);
});

test('a short notched landscape keeps full-size buttons in a compact upper-left row', () => {
  const width = 568, height = 320, safe = {left:44,right:44,top:0,bottom:21};
  const {controls} = fitShooterLayout({width, height, safe});
  const rect = fitMobileOpticsLayout({width, height, safe, controls, obstacles:headerButtons(width, safe)});
  assert.equal(rect.fits, true);
  assert.equal(rect.width, 248);
  assert.equal(rect.height, 58);
  assert.ok(rect.top + rect.height < height / 2);
});

test('an impossible layout reports a bounded fallback without moving or hiding controls', () => {
  const width = 390, height = 844;
  const controls = {blocked:{left:0,top:0,width,height}};
  const rect = fitMobileOpticsLayout({width, height, controls});
  assert.equal(rect.fits, false);
  assert.ok(rect.overlaps.some(hit => hit.id === 'blocked' && hit.area > 0));
  assert.ok(rect.width >= 248 && rect.width <= 296);
  assert.equal(rect.height, 58);
  assert.ok(rect.left >= 14 && rect.left + rect.width <= width - 14);
  assert.ok(rect.top >= 8 && rect.top + rect.height <= height - 8);
  assert.deepEqual(controls, {blocked:{left:0,top:0,width,height}});
});

test('hidden or malformed obstacle rectangles cannot poison otherwise usable geometry', () => {
  const rect = fitMobileOpticsLayout({width:390,height:844,obstacles:[null,{left:0,top:0,width:0,height:44},{left:NaN,top:0,width:50,height:50}]});
  assert.equal(rect.fits, true);
  for (const key of ['left','top','width','height']) assert.ok(Number.isFinite(rect[key]));
});
