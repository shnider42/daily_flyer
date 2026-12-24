import test from "node:test";
import assert from "node:assert/strict";
import { ICE_TOUCH, fitIceControls, hockeyTouchSettings, iceOpening } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-viewport.js";
import { SPORTS_TOUCH_DEFAULTS } from "../../daily_flyer/themes/pocket_sports_assets/dfe-controls/layout.mjs";
import { SportsCamera } from "../../daily_flyer/themes/pocket_sports_assets/core/sports-camera.js";
import { defaultCameraSettings, loadSettings } from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";
import { SPORTS } from "../../daily_flyer/themes/pocket_sports_assets/sports/rules.js";
import { goalY } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-geometry.js";

const devices = [[320,568],[360,640],[375,667],[390,844,47,34],[428,926,47,34],
  [568,320],[667,375],[844,390,0,21,47],[926,428,0,21,47],[768,1024],[1024,768]];
function framing([width,height,top=0,bottom=0,side=0],settings) {
  const layout=fitIceControls({width,height,safe:{top,left:side,right:side,bottom},settings});
  const stageTop=48+top;
  const sh=height-stageTop-bottom;
  const o=iceOpening(layout,width,sh,stageTop);
  const camera=new SportsCamera();
  camera.resize(width-o.left-o.right,sh-o.top-o.bottom,SPORTS.hockey,o.wide);
  return {camera,layout,o,stageTop};
}
test("saved hockey defaults upgrade once without replacing a customized layout or camera", t=>{
  const old = { ...SPORTS_TOUCH_DEFAULTS, sensitivity:1.2, leftHanded:true };
  assert.deepEqual(hockeyTouchSettings({hockeyTouch:old}),{...ICE_TOUCH,sensitivity:1.2,leftHanded:true});
  assert.deepEqual(hockeyTouchSettings({hockeyTouch:old,hockeyTouchVersion:1}),old);
  const custom={...old,buttonSize:52,opacity:.28};
  assert.deepEqual(hockeyTouchSettings({hockeyTouch:custom}),custom);
  const prevMedia=globalThis.matchMedia, prevStore=globalThis.localStorage;
  t.after(()=>{globalThis.matchMedia=prevMedia;globalThis.localStorage=prevStore;});
  const hockey={mode:"dynamic",zoom:2.05,focus:"play",minimap:true};
  const settings={hockeyCameraVersion:2,camera:{hockey}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.localStorage={getItem:()=>JSON.stringify(settings)};
  const next=loadSettings();
  assert.equal(next.hockeyCameraVersion,3);
  assert.equal(next.camera.hockey.zoom,1.7);
  settings.camera.hockey.zoom=2;
  assert.deepEqual(loadSettings().camera.hockey,hockey);
  settings.camera.hockey.zoom=2.05;
  settings.hockeyCameraVersion=3;
  assert.deepEqual(loadSettings().camera.hockey,hockey);
});

test("both hands and the largest preferred touch sizes leave a clear play area and 44px targets",()=>{
  for (const d of devices) for (const leftHanded of [false,true]) for(const custom of [
    {},{buttonSize:80,moveSize:160,inset:64,lift:120},{buttonSize:44,moveSize:72,inset:0,lift:8}
  ]) {
    const [w,h,t=0,b=0,side=0]=d;
    const {camera,layout,o,stageTop}=framing(d,{...ICE_TOUCH,...custom,leftHanded});
    const controls=Object.values(layout.controls);
    const intersects=(a,b)=>a.left<b.left+b.width && a.left+a.width>b.left && a.top<b.top+b.height && a.top+a.height>b.top;
    const window={left:o.left,top:stageTop+o.top,width:camera.width,height:camera.height};
    assert.ok(window.width>=210 && window.height>=184,JSON.stringify([d,window]));
    for (const [i,c] of controls.entries()) {
      const tag=JSON.stringify([d,custom,c]);
      assert.ok(c.width>=44 && c.height>=44,tag);
      assert.ok(c.left>=side && c.left+c.width<=w-side && c.top>=48+t && c.top+c.height<=h-b,tag);
      assert.ok(!intersects(c,window),tag);
      if (o.wide) assert.ok(c.top >= stageTop+68,"overview and shift corner: "+tag);
      assert.ok(!controls.slice(i+1).some(other=>intersects(c,other)),tag);
    }
    const {pass,through,lob,shoot}=layout.controls;
    assert.equal(pass.left,through.left);
    assert.equal(lob.top,shoot.top);
    assert.ok(pass.top>lob.top && through.top<lob.top && lob.left<pass.left && shoot.left>pass.left);
    if(!o.wide && !custom.buttonSize) assert.ok(o.mapSlot[1]-o.mapSlot[0] >= (w<350?56:62),JSON.stringify([w,o.mapSlot]));
  }
});

test("a hard clearance, both wraparound lanes and the selected goalie stay in the phone camera",()=>{
  for (const d of devices) for (const leftHanded of [false,true]) {
    const {camera:c}=framing(d,{...ICE_TOUCH,leftHanded});
    const p={id:0,x:440,y:700,side:0}, ball={x:440,y:700,owner:null};
    const game={sport:"hockey",controlled:0,players:[p],ball};
    const settings=defaultCameraSettings(true,"hockey");
    function visible(point) {
      const q=c.screen(c.project(point));
      assert.ok(q.x>=17 && q.y>=17 && q.x<=c.width-17 && q.y<=c.height-17,JSON.stringify({d,point,q}));
    }
    for (const y of [700,1355,40,1370,95]) for (const x of [440,74,804,440]) {
      Object.assign(ball,{x,y,vy:y<700?-910:910});
      c.update({game,settings});
      visible(ball);
    }
    game.localControllerId="own";
    game.controllers=[{id:"own",mode:"skater"}];
    for(const side of [0,1]) {
      p.side=side;
      p.keeper=true;
      p.y=goalY(side)+(side?32:-32);
      ball.y=goalY(1-side);
      for(let i=0;i<20;i++)c.update({game,settings});
      visible(p);
      visible({x:440,y:side?48:1352});
    }
  }
});
