import test from 'node:test';
import assert from 'node:assert/strict';
import { fitShooterLayout, TOUCH_DEFAULTS, TOUCH_LIMITS } from '../public/dfe-controls/layout.mjs';

// Mathematical layout coverage for the profile used by app.mjs. Browser bounds
// and hit testing remain separate checks; this is not a physical-phone test.
const cases = [
  { name:'narrow phone', width:320, height:568 },
  { name:'iPhone portrait', width:390, height:844, safe:{top:47,bottom:34} },
  { name:'large phone with browser chrome', width:428, height:746, safe:{top:47,bottom:34} },
  { name:'iPhone landscape', width:844, height:390, safe:{left:47,right:47,bottom:21} },
  { name:'desktop touch preview', width:1440, height:900 },
];
const geometryKeys = ['moveSize','lookSize','buttonSize','rightInset','rightLift'];
const minimum = { ...TOUCH_DEFAULTS };
const maximum = { ...TOUCH_DEFAULTS };
for (const key of geometryKeys) {
  minimum[key] = TOUCH_LIMITS[key][0];
  maximum[key] = TOUCH_LIMITS[key][1];
}
const settingsCases = [
  ['defaults', TOUCH_DEFAULTS],
  ['minimum controls', minimum],
  ['maximum controls', maximum],
  ['large sticks and small buttons', {...maximum, buttonSize:44, rightInset:0, rightLift:8}],
  ['small sticks and large buttons', {...minimum, buttonSize:80, rightInset:64, rightLift:120}],
];
const epsilon = 1e-7;

function verifyRectangles(viewport, rectangles, label) {
  const safe = {left:0,right:0,top:0,bottom:0,...viewport.safe};
  for (const [name, rect] of Object.entries(rectangles)) {
    const description = `${label}: ${name}`;
    assert.ok(Object.values(rect).every(Number.isFinite), `${description} has finite geometry`);
    assert.ok(rect.width >= 44 && rect.height >= 44, `${description} retains a 44px target`);
    assert.ok(rect.left >= safe.left-epsilon, `${description} stays inside left safe area`);
    assert.ok(rect.top >= safe.top-epsilon, `${description} stays below top safe area`);
    assert.ok(rect.left+rect.width <= viewport.width-safe.right+epsilon, `${description} stays inside right safe area`);
    assert.ok(rect.top+rect.height <= viewport.height-safe.bottom+epsilon, `${description} stays above home indicator`);
  }
  const entries = Object.entries(rectangles);
  for (let first=0; first<entries.length; first++) {
    for (let second=first+1; second<entries.length; second++) {
      const [nameA,a]=entries[first], [nameB,b]=entries[second];
      const overlapWidth=Math.min(a.left+a.width,b.left+b.width)-Math.max(a.left,b.left);
      const overlapHeight=Math.min(a.top+a.height,b.top+b.height)-Math.max(a.top,b.top);
      assert.ok(overlapWidth<=epsilon || overlapHeight<=epsilon,
        `${label}: ${nameA} must not overlap ${nameB}`);
    }
  }
}

for (const viewport of cases) {
  test(`${viewport.name}: default and extreme fishing controls remain separate and reachable`, () => {
    for (const [name, settings] of settingsCases) {
      const before={...settings};
      const {controls}=fitShooterLayout({...viewport,settings});
      assert.deepEqual(Object.keys(controls).sort(),['aim','cycle','fire','look','move','tools']);
      verifyRectangles(viewport,controls,`${viewport.name}, ${name}, right handed`);
      const oppositeHand=Object.fromEntries(Object.entries(controls).map(([key,r])=>[
        key,{...r,left:viewport.width-r.left-r.width},
      ]));
      verifyRectangles(viewport,oppositeHand,`${viewport.name}, ${name}, left handed`);
      assert.deepEqual(settings,before,'fitting must retain the preferred saved geometry');
    }
  });
}

test('opacity and dead zone changes cannot resize or reposition fishing hit targets', () => {
  const viewport=cases[1];
  const baseline=fitShooterLayout({...viewport,settings:TOUCH_DEFAULTS}).controls;
  for (const changes of [
    {opacity:.1,moveDeadZone:.4,lookDeadZone:.04,touchSensitivity:.2},
    {opacity:1,moveDeadZone:.04,lookDeadZone:.4,touchSensitivity:2},
  ]) {
    const controls=fitShooterLayout({...viewport,settings:{...TOUCH_DEFAULTS,...changes}}).controls;
    assert.deepEqual(controls,baseline);
  }
});
