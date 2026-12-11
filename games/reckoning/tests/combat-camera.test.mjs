import test from 'node:test';
import assert from 'node:assert/strict';
import { combatPlayableRect, updateCombatCamera } from '../public/combat-camera.mjs';

const screen=(point,camera,viewport)=>({x:(point.x-camera.x)*camera.scale+viewport.w/2,y:(point.y-camera.y)*camera.scale+viewport.h/2});
const world={width:1900,height:1200};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);

test('portrait touch framing keeps the soldier clear of HUD and thumb pads at every world edge',()=>{
  const viewport={w:390,h:664},insets={top:86,bottom:192,left:12,right:12},camera={};
  for(const player of [{x:13,y:13},{x:1887,y:13},{x:1887,y:1187},{x:13,y:1187}]){
    updateCombatCamera(camera,{player,world,viewport,touch:true,insets});
    const onScreen=screen(player,camera,viewport),safe=camera.safeRect;
    close(onScreen.x,safe.cx);close(onScreen.y,safe.cy);
    assert.ok(onScreen.y>insets.top&&onScreen.y<viewport.h-insets.bottom);
  }
});

test('touch zoom, browser-bar resize and landscape rotation preserve the same usable center',()=>{
  const player={x:575,y:470},camera={};let viewport={w:390,h:664};
  const frame=options=>updateCombatCamera(camera,{player,world,viewport,touch:true,...options});
  frame({});const initialScale=camera.scale;
  frame({zoom:1.3,dt:1/120});assert.ok(camera.scale>initialScale&&camera.scale<initialScale*1.3);
  close(screen(player,camera,viewport).y,camera.safeRect.cy);
  viewport={w:390,h:742};frame({zoom:1.3,dt:0,insets:{top:92,bottom:190}});
  close(screen(player,camera,viewport).x,camera.safeRect.cx);close(screen(player,camera,viewport).y,camera.safeRect.cy);
  viewport={w:844,h:320};frame({dt:0,insets:{top:78,bottom:128,left:40,right:40}});
  close(screen(player,camera,viewport).y,camera.safeRect.cy);
  player.x+=6;player.y-=4;frame({dt:0});
  close(screen(player,camera,viewport).x,camera.safeRect.cx);close(screen(player,camera,viewport).y,camera.safeRect.cy);
});

test('desktop easing depends on elapsed time while tiny viewports remain valid',()=>{
  const viewport={w:1000,h:650},start={x:700,y:500},target={x:1000,y:700};
  const run=hz=>{
    const camera={};updateCombatCamera(camera,{player:start,world,viewport});
    for(let tick=0;tick<hz/2;tick++)updateCombatCamera(camera,{player:target,world,viewport,dt:1/hz});
    return camera;
  };
  const slow=run(30),fast=run(120);close(slow.x,fast.x);close(slow.y,fast.y);close(slow.scale,fast.scale);
  const safe=combatPlayableRect({w:80,h:70},{touch:true,insets:{top:300,bottom:300,left:300,right:300}});
  assert.ok(safe.width>0&&safe.height>0);assert.ok(safe.cx>=0&&safe.cx<=80);assert.ok(safe.cy>=0&&safe.cy<=70);
});
