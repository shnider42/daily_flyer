import test from "node:test";
import assert from "node:assert/strict";
import { skaterPose, iceOrder, drawSkaters } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-skaters.js";
import { IceResolution } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-detail.js";
import { defaultCameraSettings, loadSettings } from "../../daily_flyer/themes/pocket_sports_assets/core/storage.js";

const skater = Object.freeze({id:5, side:0, name:"David Pastrnak", number:88, x:340,y:500,
  fx:0, fy:-1, vx:0,vy:-200, hand:"R"});
const pose = (changes={}, rotated=false) => skaterPose({...skater,...changes},.25,rotated,true,false,false);
const spread = p=>Math.hypot(...p.feet[0].skate.map((n,i)=>n-p.feet[1].skate[i]));

test("the blade meets the carried puck on both hands, including a partial stick deflection", () => {
  for (const hand of ["L","R"]) for (const rotated of [false,true]) {
    const {heel,toe} = pose({hand,fy:-.42},rotated);
    assert.ok(Math.abs(toe[0] - (rotated?16:0))<.01);
    assert.ok(Math.abs(toe[1] - (rotated?0:-16))<1);
    assert.equal(Math.sign(heel[rotated?1:0]),hand==="L"?-1:1);
  }
});

test("head, upper body and hips remain stacked for all headings and goalie saves",()=>{
  for(const rotated of [true,false]) for(let i=0;i<24;i++) for (const extra of [
    {},{keeper:true,butterfly:.4},{stun:.7},{blockTime:.4},{hitTime:.2},{shotHold:.55}
  ]) {
    const {head,chest,hips}=pose({fx:Math.sin(i*Math.PI/12),fy:Math.cos(i*Math.PI/12),...extra},rotated);
    assert.ok(head[1]<chest[1] && chest[1]<hips[1]);
  }
  for(const rotated of [true,false]) {
    const ready=pose({keeper:true},rotated), save=pose({keeper:true,butterfly:.4},rotated);
    assert.ok(spread(save)>spread(ready)+15);
    assert.ok(save.head[1]>ready.head[1]);
  }
});

test("replay time drives the stride, reduced motion steadies it, and shot and poke poses have reach",()=>{
  const sample=(time,reduced)=>skaterPose(skater,time,false,false,false,reduced);
  assert.notDeepEqual(sample(1,false).feet,sample(1.1,false).feet);
  assert.deepEqual(sample(1,true),sample(1.1,true));
  assert.ok(pose({pokeTime:.22}).heel[1]<pose().heel[1]-18);
  assert.notDeepEqual(pose({shotHold:.5}).heel,pose({shotPoseTime:.33}).heel);
});

test("painter order is camera-relative without reordering game slots or drawing the bench",()=>{
  const roster = Object.freeze([skater, {...skater,id:1,x:500,y:100}, {...skater,id:2,offIce:true}]);
  assert.deepEqual(iceOrder(roster,false).map(p=>p.id),[1,5]);
  assert.deepEqual(iceOrder(roster,true).map(p=>p.id),[5,1]);
  assert.deepEqual(roster.map(p=>p.id),[5,1,2]);
});

test("drawing a locked shift keeps the game read-only and removes selection on the bench",()=>{
  const game = Object.freeze({time:.85,players:Object.freeze([skater]),controlled:5,ball:Object.freeze({owner:5})});
  let depth=0;
  const labels=[];
  const c={save(){depth++},restore(){depth--},beginPath(){},fill(){},stroke(){},strokeText(){},closePath(){},
    fillText(text){labels.push(text)},measureText(){return {width:42}},roundRect(){},scale(){},rotate(){},
    ellipse(){},moveTo(){},lineTo(){},translate(){}};
  for(const benchView of [true,false]) {
    labels.length=0;
    drawSkaters(c,game,[{colors:["#171717","#f3b501"]}],{rotated:true,scale:.7,benchView});
    assert.equal(depth,0);
    assert.equal(labels.includes("Pastrnak"),!benchView);
    assert.ok(labels.includes("88"));
  }
});

test("Auto adapts to sustained slowdowns and recovers gradually, ignoring pauses and resume gaps",()=>{
  const auto = new IceResolution(), first=auto.budget;
  for(let i=0;i<100;i++){auto.sample(.07,false);auto.sample(.8,true)}
  assert.equal(auto.budget,first);
  for(let i=0;i<20;i++) auto.sample(.05,true);
  assert.equal(auto.budget,first);
  for(let i=0;i<240;i++) auto.sample(.05,true);
  const low = auto.budget;
  assert.equal(low,720000);
  // Finish the partially slow window, then give Auto two fully fast windows.
  for(let i=0;i<330;i++) auto.sample(1/60,true);
  assert.ok(auto.budget>low && auto.budget<first);
  auto.reset();
  assert.equal(auto.budget,first);
});

test("render budgets are separate from CSS coordinates at phone and desktop sizes",()=>{
  const auto = new IceResolution();
  for (const [width,height,dpr] of [[390,788,2],[844,342,3],[1280,631,1],[2560,1351,1]]) {
    let previous=0;
    for (const [mode,pixels] of [["low",720000],["auto",1750000],["high",4200000]]) {
      const scale=auto.scale(width,height,dpr,mode);
      assert.ok(scale>=previous && scale<=dpr && scale<=2);
      assert.ok(width*height*scale**2<=pixels+1);
      previous=scale;
    }
  }
});

test("artwork and quality are independent of Dynamic ice, camera preferences and resets", t=>{
  const oldStore=globalThis.localStorage,oldMedia=globalThis.matchMedia;
  t.after(()=>{
    if (oldStore === undefined) delete globalThis.localStorage; else globalThis.localStorage=oldStore;
    if (oldMedia === undefined) delete globalThis.matchMedia; else globalThis.matchMedia=oldMedia;
  });
  let saved={};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.localStorage={getItem:()=>JSON.stringify(saved)};
  const camera=defaultCameraSettings(true,"hockey");
  const fresh=loadSettings();
  assert.equal(fresh.hockeyStyle,"hybrid");
  assert.equal(fresh.hockeyGraphics,"auto");
  assert.deepEqual(fresh.camera.hockey,camera);
  saved={...fresh,hockeyStyle:"classic",hockeyGraphics:"low"};
  assert.equal(loadSettings().hockeyStyle,"classic");
  assert.equal(loadSettings().hockeyGraphics,"low");
  assert.deepEqual(loadSettings().camera.hockey,camera);
  const custom={mode:"fit",focus:"player",zoom:1.7,minimap:false};
  saved={camera:{hockey:custom},hockeyStyle:"unknown",hockeyGraphics:"huge"};
  const migrated=loadSettings();
  assert.equal(migrated.hockeyStyle,"hybrid");
  assert.equal(migrated.hockeyGraphics,"auto");
  assert.deepEqual(migrated.camera.hockey,custom);
});
