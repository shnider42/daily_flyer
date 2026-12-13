import test from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_ACTIONS,DEFAULT_BINDINGS,resolveInputMode,normalizeInputMode,normalizeMouseAim,normalizeBindings,rebindAction,actionForKey,keyboardAimVector,bindingLabel,aimFromScreen } from '../public/input-settings.mjs';

test('automatic controls follow the current input while explicit choices stay put',()=>{
  assert.equal(resolveInputMode('auto',true),'touch');assert.equal(resolveInputMode('auto',false),'desktop');
  assert.equal(resolveInputMode('auto',true,'mouse'),'desktop');assert.equal(resolveInputMode('auto',false,'touch'),'touch');
  assert.equal(resolveInputMode('desktop',true,'touch'),'desktop');assert.equal(resolveInputMode('touch',false,'keyboard'),'touch');
  assert.equal(normalizeInputMode('unknown'),'auto');assert.equal(normalizeMouseAim(null),'field');assert.equal(normalizeMouseAim('pad'),'pad');
});
test('default bindings keep context-dependent baseball and showdown commands distinct',()=>{
  const b=normalizeBindings();assert.equal(INPUT_ACTIONS.length,Object.keys(b).length);
  assert.equal(actionForKey(b,'Space','bat'),'primary');assert.equal(actionForKey(b,'Space','fight'),'jab');
  assert.equal(actionForKey(b,'Space','fielding'),'primary','Space retains the selected-base throw action');
  assert.equal(actionForKey(b,'KeyS','bat'),'aimDown');assert.equal(actionForKey(b,'KeyS','fight'),'guard');
  assert.equal(actionForKey(b,'Digit4','fielding'),'slot4');assert.equal(actionForKey(b,'Digit5','running'),null);
  assert.equal(actionForKey(b,'Escape','fight'),'pause');assert.equal(actionForKey(b,'KeyV','running'),'slide');
  assert.equal(actionForKey(b,'KeyT','bat'),'callTime');assert.equal(actionForKey(b,'KeyT','pitch'),null);
});
test('adding Time preserves older saved batting bindings that already use T',()=>{
  const legacy={...normalizeBindings(),bunt:['KeyT']};delete legacy.callTime;
  const migrated=normalizeBindings(legacy);
  assert.equal(actionForKey(migrated,'KeyT','bat'),'bunt');
  assert.equal(actionForKey(migrated,migrated.callTime[0],'bat'),'callTime');
  assert.deepEqual(normalizeBindings(migrated),migrated,'new Time mapping survives the next reload');
  const remapped=rebindAction(migrated,'callTime','KeyG');
  assert.equal(remapped.ok,true);assert.equal(actionForKey(remapped.bindings,'KeyG','bat'),'callTime');
  assert.equal(rebindAction(migrated,'callTime','Space').ok,false,'Time cannot also swing');
});
test('rebinding rejects simultaneous conflicts and preserves separate contexts',()=>{
  const b=normalizeBindings(),before=JSON.stringify(b);
  assert.equal(rebindAction(b,'bunt','Space').ok,false);assert.equal(rebindAction(b,'pause','KeyV').ok,false);
  const changed=rebindAction(b,'bunt','KeyQ');assert.equal(changed.ok,true);
  assert.equal(actionForKey(changed.bindings,'KeyQ','bat'),'bunt');assert.equal(actionForKey(changed.bindings,'KeyQ','running'),'hold');
  assert.equal(actionForKey(changed.bindings,'KeyF','bat'),null);assert.equal(JSON.stringify(b),before);
});
test('saved controls validate keys and preserve defaults without sharing mutable arrays',()=>{
  const b=normalizeBindings({primary:['Tab'],bunt:['KeyG'],power:['MetaLeft'],aimUp:['KeyS'],slide:['KeyN']});
  assert.deepEqual(b.primary,['Space']);assert.deepEqual(b.bunt,['KeyG']);assert.deepEqual(b.power,['ShiftLeft','ShiftRight']);
  assert.deepEqual(b.aimUp,['KeyW','ArrowUp']);assert.deepEqual(b.slide,['KeyN']);assert.equal(bindingLabel(b,'bunt'),'G');
  b.primary.push('KeyJ');assert.deepEqual(DEFAULT_BINDINGS.primary,['Space']);
  for(const code of ['Tab','ControlLeft','MetaLeft','AltRight','F5','F11','F12','Escape'])assert.equal(rebindAction(normalizeBindings(),'bunt',code).ok,false);
});
test('valid custom bindings survive reload after reusing a released default key',()=>{
  let bindings=normalizeBindings();
  for(const [action,code] of [['bunt','KeyG'],['primary','KeyF']]){
    const change=rebindAction(bindings,action,code);assert.equal(change.ok,true);bindings=change.bindings;
  }
  const restored=normalizeBindings(JSON.parse(JSON.stringify(bindings)));
  assert.deepEqual(restored,bindings,'reload must validate against the whole saved layout, not old defaults');
  assert.equal(actionForKey(restored,'KeyF','bat'),'primary');assert.equal(actionForKey(restored,'KeyG','bat'),'bunt');
});
test('aim keys exchanged through the controls UI retain their meaning after reload',()=>{
  let bindings=normalizeBindings();
  for(const [action,code] of [['aimUp','KeyI'],['aimDown','KeyW'],['aimUp','KeyS']]){
    const change=rebindAction(bindings,action,code);assert.equal(change.ok,true);bindings=change.bindings;
  }
  const restored=normalizeBindings(JSON.parse(JSON.stringify(bindings)));
  assert.deepEqual(restored,bindings);
  assert.deepEqual(keyboardAimVector(new Set(['KeyW']),restored),{x:0,y:-1});
  assert.deepEqual(keyboardAimVector(new Set(['KeyS']),restored),{x:0,y:1});
});
test('held remapped keys move aim, cancel opposites and ignore former bindings',()=>{
  const b=rebindAction(normalizeBindings(),'aimUp','KeyI').bindings;
  assert.deepEqual(keyboardAimVector(new Set(['KeyI','ArrowRight']),b),{x:1,y:1});
  assert.deepEqual(keyboardAimVector(new Set(['KeyW']),b),{x:0,y:0});
  assert.deepEqual(keyboardAimVector(new Set(['KeyA','KeyD','KeyS']),b),{x:0,y:-1});
});
test('mouse aim inverts affine and perspective projections in either view orientation',()=>{
  const area={x:.58,y:.42,centerY:.98};
  for(const flip of [-1,1])for(const perspective of [0,.13]){
    const project=(x,y)=>{const u=x/area.x,v=(y-area.centerY)/area.y,den=1+perspective*u+.07*v;return {x:(640+flip*73*u+8*v)/den,y:(400+12*u-94*v)/den};};
    for(const x of [-1,-.55,0,.5,1])for(const y of [-1,-.3,0,.8,1]){
      const screen=project(x*area.x,area.centerY+y*area.y),aim=aimFromScreen(screen,project,area);
      assert.ok(Math.abs(aim.x-x)<1e-9,`${flip} ${perspective} x${x}`);assert.ok(Math.abs(aim.y-y)<1e-9);
    }
  }
});
test('mouse aim clamps outside the plate area and declines broken projections',()=>{
  const area={x:1,y:1,centerY:1},project=(x,y)=>({x:500+x*100,y:300-(y-1)*100});
  assert.deepEqual(aimFromScreen({x:800,y:100},project,area),{x:1,y:1});
  assert.deepEqual(aimFromScreen({x:100,y:900},project,area),{x:-1,y:-1});
  assert.equal(aimFromScreen({x:NaN,y:0},project,area),null);
  assert.equal(aimFromScreen({x:1,y:1},()=>({x:2,y:2}),area),null);
});
