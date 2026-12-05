import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DOWNSIGHT_TOUCH_DEFAULTS,normalizeDownsightTouchSettings,restoreDownsightTouchSettings,cameraLookSensitivity,isPageMagnified,pageZoomScale} from '../public/mobile-settings.mjs';

test('new and untouched older mobile preferences get slower defaults without altering unrelated settings',()=>{
  assert.equal(restoreDownsightTouchSettings().touchSensitivity,.30);
  assert.equal(restoreDownsightTouchSettings().touchAdsSensitivity,.30);
  const stored={touchSensitivity:.85,adsSensitivity:.42,opacity:.63,moveSize:148,rightLift:72,volume:.22};
  const migrated={...stored,...restoreDownsightTouchSettings(stored)};
  assert.equal(migrated.touchSensitivity,.30);
  assert.equal(migrated.touchAdsSensitivity,.30);
  for(const key of ['opacity','moveSize','rightLift','volume','adsSensitivity'])assert.equal(migrated[key],stored[key]);
  assert.deepEqual(stored,{touchSensitivity:.85,adsSensitivity:.42,opacity:.63,moveSize:148,rightLift:72,volume:.22});
});

test('custom look and legacy aimed sensitivities survive the migration and subsequent reloads',()=>{
  const migrated=restoreDownsightTouchSettings({touchSensitivity:.65,adsSensitivity:.57,lookSize:140});
  assert.equal(migrated.touchSensitivity,.65);
  assert.equal(migrated.touchAdsSensitivity,.57);
  assert.equal(migrated.lookSize,140);
  assert.deepEqual(restoreDownsightTouchSettings(JSON.parse(JSON.stringify(migrated))),migrated);
  // After migration, explicitly choosing the old numeric default is respected.
  assert.equal(restoreDownsightTouchSettings({...migrated,touchSensitivity:.85}).touchSensitivity,.85);
});

test('malformed touch sensitivity values recover while valid very slow choices remain usable',()=>{
  for(const bad of [undefined,null,'',true,false,NaN,Infinity,'fast']){
    const s=normalizeDownsightTouchSettings({touchSensitivity:bad,touchAdsSensitivity:bad});
    assert.equal(s.touchSensitivity,.30);assert.equal(s.touchAdsSensitivity,.30);
  }
  assert.equal(normalizeDownsightTouchSettings({touchSensitivity:.1}).touchSensitivity,.1);
  assert.equal(normalizeDownsightTouchSettings({touchSensitivity:4}).touchSensitivity,2);
  assert.equal(normalizeDownsightTouchSettings({touchAdsSensitivity:-3}).touchAdsSensitivity,.1);
  assert.equal(normalizeDownsightTouchSettings({touchAdsSensitivity:'0.25'}).touchAdsSensitivity,.25);
});

test('mobile aim and binocular response are independent from mouse settings',()=>{
  const s={...DOWNSIGHT_TOUCH_DEFAULTS,sensitivity:.85,adsSensitivity:.42};
  for(const context of [{aiming:true},{aiming:true,scoped:true,zoom:6},{binoculars:true,binocularZoom:24}]){
    const original=cameraLookSensitivity(s,{touch:true,...context});
    assert.equal(cameraLookSensitivity({...s,sensitivity:2,adsSensitivity:1},{touch:true,...context}),original);
    assert.equal(cameraLookSensitivity({...s,touchAdsSensitivity:.6},{touch:true,...context}),original*2);
    assert.equal(cameraLookSensitivity({...s,touchSensitivity:2,touchAdsSensitivity:1},context),cameraLookSensitivity(s,context));
  }
});

test('slower defaults reduce normal look by 65% and aimed response by 75% with the same optical scaling',()=>{
  const next={...DOWNSIGHT_TOUCH_DEFAULTS,sensitivity:.85,adsSensitivity:.42};
  const old={...next,touchSensitivity:.85,touchAdsSensitivity:.42};
  assert.ok(cameraLookSensitivity(next,{touch:true})/cameraLookSensitivity(old,{touch:true})<.36);
  const scope={touch:true,aiming:true,scoped:true,zoom:6};
  assert.ok(cameraLookSensitivity(next,scope)/cameraLookSensitivity(old,scope)<.26);
  assert.ok(cameraLookSensitivity(next,{...scope,zoom:12})<cameraLookSensitivity(next,scope));
  assert.ok(cameraLookSensitivity(next,{touch:true,binoculars:true,binocularZoom:48})<cameraLookSensitivity(next,{touch:true,binoculars:true,binocularZoom:8}));
  assert.equal(cameraLookSensitivity(next,{...scope,freelook:true}),cameraLookSensitivity(next,{touch:true}));
});

test('desktop camera response remains numerically unchanged in every optical mode',()=>{
  const s={...DOWNSIGHT_TOUCH_DEFAULTS,sensitivity:.85,adsSensitivity:.42};
  assert.equal(cameraLookSensitivity(s),.00165*.85);
  assert.equal(cameraLookSensitivity(s,{aiming:true}),.00165*.85*.42);
  assert.equal(cameraLookSensitivity(s,{aiming:true,scoped:true,zoom:6}),.00165*.85*(.42/1.5));
  assert.equal(cameraLookSensitivity(s,{binoculars:true,binocularZoom:8}),.00165*.85*(.42/(8*.28)));
});

test('page zoom detection tolerates rounding and missing visual viewport support',()=>{
  assert.equal(isPageMagnified(undefined),false);
  for(const scale of [0,NaN,Infinity,-2])assert.equal(pageZoomScale({scale}),1);
  assert.equal(isPageMagnified({scale:1.04}),false);
  assert.equal(isPageMagnified({scale:1.6}),true);
});
