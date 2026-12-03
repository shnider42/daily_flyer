import assert from 'node:assert/strict';
import test from 'node:test';
import {CameraInput} from '../public/camera-input.mjs';
import {cockpitView,chaseView} from '../public/camera-pose.mjs';
import {loadSettings,normalizeSettings,saveSettings} from '../public/settings.mjs';

function fixture(settings=normalizeSettings()){
  const listeners=new Map(),captured=new Set(),classes=new Set(),zoom=[];
  const surface={
    addEventListener(name,callback){listeners.set(name,callback);},
    classList:{add(name){classes.add(name);},remove(name){classes.delete(name);},toggle(name,on){on?classes.add(name):classes.delete(name);}},
    setPointerCapture(id){captured.add(id);},hasPointerCapture(id){return captured.has(id);},releasePointerCapture(id){captured.delete(id);},
  };
  const input=new CameraInput({getSettings:()=>settings,onZoom:step=>zoom.push(step)});
  input.attach(surface);input.setEnabled(true);
  function dispatch(name,extra={}){
    const event={pointerId:1,pointerType:'mouse',button:0,buttons:1,clientX:200,clientY:200,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};
    listeners.get(name)?.(event);return event;
  }
  function drag(dx,dy){dispatch('pointerdown');dispatch('pointermove',{clientX:200+dx,clientY:200+dy});}
  return {input,settings,zoom,dispatch,drag,captured,classes};
}

test('default click-drag reverses both legacy axes in cockpit and chase views',()=>{
  const {input,drag}=fixture();drag(100,70);
  assert.ok(input.x<0,'dragging right turns the default look angle left');
  assert.ok(input.y>0,'dragging down raises the default look angle');
  const pose={aircraft:'f16',x:0,y:1000,z:0,heading:0,pitch:0,roll:0,speed:100};
  const cockpit=cockpitView(pose,{lookX:input.x,lookY:input.y});
  assert.ok(cockpit.direction.x>0,'view turns toward the pilot’s left, which is world +X');
  assert.ok(cockpit.direction.y>0,'cockpit look tilts upward');
  const base=chaseView(pose),dragged=chaseView(pose,{lookX:input.x,lookY:input.y});
  assert.ok(dragged.position.x>base.position.x,'outside camera orbits in the reversed horizontal direction');
  assert.ok(dragged.position.y>base.position.y,'downward drag raises the outside orbit');
});

test('horizontal and vertical inversion switches operate independently',()=>{
  for(const invertX of [false,true])for(const invertY of [false,true]){
    const {input,drag}=fixture(normalizeSettings({mouseLookInvertX:invertX,mouseLookInvertY:invertY}));
    drag(100,70);
    assert.equal(Math.sign(input.x),invertX?1:-1,`horizontal switch ${invertX}`);
    assert.equal(Math.sign(input.y),invertY?-1:1,`vertical switch ${invertY}`);
    assert.ok(Math.abs(Math.abs(input.x)-.6)<1e-10,'inversion preserves sensitivity');
    assert.ok(Math.abs(Math.abs(input.y)-.42)<1e-10,'vertical sensitivity is independent of inversion');
  }
});

test('older saved preferences receive the new direction and explicit axis choices persist',()=>{
  let stored=JSON.stringify({camera:'cockpit',mouseLookSensitivity:50,keepLookAngle:true,touchPitch:'push'});
  const storage={getItem(){return stored;},setItem(_key,value){stored=value;}};
  const migrated=loadSettings(storage),old=fixture(migrated);old.drag(100,70);
  assert.ok(old.input.x<0&&old.input.y>0);
  assert.equal(migrated.touchPitch,'push','camera defaults leave flight pitch preference untouched');
  assert.equal(migrated.mouseLookSensitivity,50);
  assert.equal(migrated.keepLookAngle,true);
  assert.equal(saveSettings({...migrated,mouseLookInvertX:true,mouseLookInvertY:false},storage),true);
  const restored=fixture(loadSettings(storage));restored.drag(100,70);
  assert.ok(restored.input.x>0&&restored.input.y>0,'a horizontal-only override survives reload');
});

test('look release, retained angle and cancellation preserve their distinct behavior',()=>{
  const ordinary=fixture();ordinary.drag(100,70);ordinary.dispatch('pointerup');
  assert.equal(ordinary.input.x,0);assert.equal(ordinary.input.y,0);assert.equal(ordinary.captured.size,0);
  const held=fixture(normalizeSettings({keepLookAngle:true}));held.drag(100,70);
  const angle=[held.input.x,held.input.y];held.dispatch('pointerup');
  assert.deepEqual([held.input.x,held.input.y],angle);
  held.input.cancel();assert.deepEqual([held.input.x,held.input.y],[0,0]);
  held.drag(100,70);held.dispatch('pointercancel');assert.deepEqual([held.input.x,held.input.y],[0,0]);
  held.drag(100,70);held.dispatch('lostpointercapture');assert.deepEqual([held.input.x,held.input.y],[0,0]);
  held.drag(100,70);held.input.setEnabled(false);assert.deepEqual([held.input.x,held.input.y],[0,0]);
});

test('dragging remains mouse-only, bounded and separate from camera zoom',()=>{
  const f=fixture();
  f.dispatch('pointerdown',{pointerType:'touch'});assert.equal(f.input.pointer,null);
  f.dispatch('pointerdown',{button:2});assert.equal(f.input.pointer,null);
  f.drag(10000,10000);assert.ok(Math.abs(f.input.x)<=Math.PI);assert.equal(f.input.y,1.2);
  f.dispatch('pointermove',{pointerId:9,clientX:0,clientY:0});assert.equal(f.input.y,1.2,'unrelated pointers cannot move the camera');
  f.dispatch('pointermove',{clientX:-10000,clientY:-10000});assert.equal(f.input.y,-1.2);
  f.dispatch('pointerup');
  assert.equal(f.dispatch('wheel',{deltaY:4}).defaultPrevented,true);assert.deepEqual(f.zoom,[1]);
  assert.equal(f.dispatch('wheel',{deltaY:-4,ctrlKey:true}).defaultPrevented,false);assert.deepEqual(f.zoom,[1]);
  f.settings.camera='cockpit';assert.equal(f.dispatch('wheel',{deltaY:4}).defaultPrevented,false);
  f.input.setEnabled(false);f.dispatch('pointerdown');assert.equal(f.input.pointer,null);
});
