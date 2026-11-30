import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BallparkRenderer, playerAppearance, samplePlayerMotion } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { BaseballGame, STEP } from '../public/engine.mjs';
import { presentationCelebration } from '../public/broadcast.mjs';
import { getRoster } from '../public/rosters.mjs';

// Geometry/pose checks complement the existing release-point and real-browser
// image checks. They measure proportions, batching, and behavior, never FPS.
const labels=[],fills=[];
const context=new Proxy({}, {get:(target,key)=>{
  if(key==='createRadialGradient'||key==='createLinearGradient')return()=>({addColorStop(){}});
  if(key==='fillText')return(text,...args)=>labels.push({text,args});
  return target[key]??(()=>{});
},set:(target,key,value)=>{target[key]=value;if(key==='fillStyle')fills.push(value);return true;}});
const canvas=()=>({width:1,height:1,clientWidth:430,clientHeight:932,getContext:()=>context,removeEventListener(){}});
globalThis.document={createElement:canvas};globalThis.devicePixelRatio=1;
function renderer(){
  const r=Object.create(BallparkRenderer.prototype);
  Object.assign(r,{scene:new THREE.Scene(),materials:new Map(),renderer:{},geometries:{
    box:new THREE.BoxGeometry(1,1,1),sphere:new THREE.SphereGeometry(1,10,8),
    cylinder:new THREE.CylinderGeometry(1,1,1,8),plane:new THREE.PlaneGeometry(1,1),disc:new THREE.CircleGeometry(1,24)}});
  return r;
}

test('player silhouettes retain natural head scale and tapered limbs within a fixed joint draw budget',()=>{
  const r=renderer(),actor={id:'harbor-shape-check',name:'Luis Moreno',number:7,appearance:{height:1,build:1}};
  const m=r.player(false,7,false,'fielder','R',actor);r.pose(m,0,0,{time:0,phase:'ready'},{actor});m.group.updateMatrixWorld(true);
  const head=new THREE.Box3().setFromObject(m.head).getSize(new THREE.Vector3());
  const body=new THREE.Box3().setFromObject(m.body).getSize(new THREE.Vector3());
  assert(head.y/body.y<.19,`head occupies ${head.y/body.y} of the player height`);
  assert(head.x<.34,'a cap and ears should not create an oversized head');
  const radiusAt=(geometry,y)=>{
    const p=geometry.attributes.position;let radius=0;
    for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-y)<.001)radius=Math.max(radius,Math.hypot(p.getX(i),p.getZ(i)));
    return radius;
  };
  assert(radiusAt(r.geometries.thigh,-.16)>radiusAt(r.geometries.thigh,-.42)*1.20,'thigh should taper into the knee');
  assert(radiusAt(r.geometries.forearm,-.09)>radiusAt(r.geometries.forearm,-.267)*1.30,'forearm should taper into the wrist');
  let draws=0;m.group.traverse(o=>{if(o.isMesh&&o.visible)draws++;if(o.isGroup)assert(o.children.filter(v=>v.isMesh&&v.material===r.rigMaterial).length<=1);});
  assert(draws<=16,`rig adds ${draws} visible draws despite rigid-part batching`);
  const duplicate=r.player(false,7,false,'fielder','R',actor);
  assert.equal(duplicate.ownedGeometries[0],m.ownedGeometries[0]);
});

test('facial identity and surname uniforms survive role changes without per-frame textures',()=>{
  const r=renderer(),actor={id:'backyard-sally-dobbs',name:'Sally Dobbs',number:7,appearance:{glasses:true,hairBuns:true,skin:'#d8ab87'}};
  const a=playerAppearance(actor),b=playerAppearance({...actor,role:'pitcher',throws:'L'});
  assert.deepEqual(a,b);assert(a.faceWidth>=.91&&a.faceWidth<=1.08);
  labels.length=0;
  const front=r.uniformMaterial(false,7,false,actor),back=r.uniformMaterial(false,7,true,actor);
  assert(labels.some(v=>v.text==='BACKYARD'));assert(labels.some(v=>v.text==='DOBBS'));
  assert.notEqual(front,back);assert.equal(r.uniformMaterial(false,7,true,actor),back);
  assert.equal(back.map.image.width,128);assert.equal(back.map.image.height,128);
  assert.equal(labels.filter(v=>v.text==='DOBBS').length,1,'cached name should be drawn only when the texture is created');
});

test('short adjustment steps have a smaller stride and lower drive than sprinting',()=>{
  const state={time:Math.PI/30,phase:'live'},slow={x:.6*STEP,z:0,prevX:0,prevZ:0,speed:7.6},fast={...slow,x:7.6*STEP};
  const before=JSON.stringify([state,slow,fast]);
  const shuffle=samplePlayerMotion(state,'runner',{moving:true,actor:slow}),sprint=samplePlayerMotion(state,'runner',{moving:true,actor:fast});
  assert(Math.abs(sprint.stride)>Math.abs(shuffle.stride)*5);
  assert(sprint.lean>shuffle.lean+.12);assert(sprint.leftHip>shuffle.leftHip+.4);
  assert(sprint.rightKnee>shuffle.rightKnee+.6,'the trailing knee should fold during the recovery phase');
  assert.equal(JSON.stringify([state,slow,fast]),before);
});

test('four batting stances change the setup pose but share the timed contact pose',()=>{
  const stances=['balanced','upright','crouched','open'],ready={time:2,phase:'ready'},contact={time:2,phase:'pitch',swing:{time:2}};
  const poses=stances.map(battingStance=>samplePlayerMotion(ready,'batter',{actor:{appearance:{battingStance}}}));
  assert.equal(new Set(poses.map(p=>JSON.stringify([p.hipY,p.twist,p.bat,p.leftKnee]))).size,4);
  const swings=stances.map(battingStance=>samplePlayerMotion(contact,'batter',{actor:{appearance:{battingStance}}}));
  for(const pose of swings)assert.deepEqual(pose,swings[0]);
});

test('new clubs retain their own wordmark and batched visual equipment across home and away',()=>{
  const r=renderer();
  const drawCount=model=>{let n=0;model.group.traverse(o=>{if(o.isMesh&&o.visible)n++;});return n;};
  const baseline=r.player(false,7,true,'batter','R',{number:7,appearance:{}}),baselineDraws=drawCount(baseline);
  for(const team of ['queens','rivets','seals','outlaws']){
    const roster=getRoster(0,{team}),actor=roster.lineup.find(p=>p.appearance.facialHair==='beard');
    labels.length=0;
    const a=r.player(false,actor.number,true,'batter',actor.bats,actor),b=r.player(true,actor.number,true,'batter',actor.bats,actor);
    assert(labels.some(l=>l.text===actor.appearance.wordmark));
    assert.equal(a.appearance.facialHair,'beard');assert.deepEqual(a.appearance,b.appearance);
    assert(drawCount(a)<=baselineDraws,'identity details add live draw calls beyond the standard batting rig');
    r.releaseModel(a);r.releaseModel(b);
  }
});

test('a fielding throw transfers weight and then returns to the ready pose',()=>{
  const actor={id:'RF',throws:'R'},play={stage:'throw',fielder:'RF',throw:{startedAt:1,duration:1.4,elapsed:.9,kind:'throw'}};
  const drive=samplePlayerMotion({time:1.12,phase:'live',play},'fielder',{actor});
  assert(drive.hipZ>.07);assert(drive.rightKnee>drive.leftKnee);
  const late=samplePlayerMotion({time:1.9,phase:'live',play},'fielder',{actor});
  const ready=samplePlayerMotion({time:1.9,phase:'live'},'fielder',{actor});
  for(const key of ['hipY','hipZ','lean','twist','leftArm','rightArm','leftElbow','rightElbow','leftKnee','rightKnee'])assert(Math.abs(late[key]-ready[key])<1e-10,`${key} stayed stuck after the throw`);
});

test('a runner gathers into a feet-first slide as the bag approaches',()=>{
  const state={time:1,phase:'live'},actor={targetBase:2,sliding:true,speed:7.2};
  const enter=samplePlayerMotion(state,'runner',{moving:true,actor:{...actor,pathPosition:1.93}});
  const arrive=samplePlayerMotion(state,'runner',{moving:true,actor:{...actor,pathPosition:1.98}});
  assert(enter.slide<.05);assert.equal(arrive.slide,1);
  assert(arrive.hipY<enter.hipY-.4);assert(arrive.lean<-.9);assert(arrive.rightKnee>arrive.leftKnee+1);
});

test('explicit celebration actors have three deterministic poses and retain seated identity',()=>{
  const state={time:5,phase:'result',homeRun:{celebrationAllowed:true}},actor={id:'backyard-kenny-kawaguchi',throws:'R'},before=JSON.stringify(state),poses=[];
  assert.deepEqual(samplePlayerMotion(state,'runner',{actor}),samplePlayerMotion({...state,homeRun:undefined},'runner',{actor}));
  for(const celebration of ['salute','point','teammates']){
    const performer={...actor,celebration,celebrationAge:1.2,celebrationLead:true};
    const p=samplePlayerMotion(state,'runner',{actor:performer});
    assert.deepEqual(p,samplePlayerMotion(state,'runner',{actor:performer}));assert.equal(p.batVisible,false);assert.equal(p.stride,0);
    poses.push(JSON.stringify([p.leftArm,p.rightArm,p.leftElbow,p.rightElbow,p.twist]));
    const seated=samplePlayerMotion(state,'runner',{actor:{...performer,appearance:{wheelchair:true}}});
    assert.equal(seated.leftHip,-Math.PI/2);assert.equal(seated.rightKnee,Math.PI/2);assert.equal(seated.hipY,-.35);
    const software=new CompatibilityRenderer(canvas());
    const hands=software.person({...performer,x:0,z:0,number:7,appearance:{wheelchair:true}},state,false,'runner',0);
    assert(hands&&Object.values(hands.left).every(Number.isFinite));
  }
  assert.equal(new Set(poses).size,3);assert.equal(JSON.stringify(state),before);
});

test('celebration aliases reuse prepared runner rigs with bare hands, and fallback omits batting gloves',async()=>{
  const r=renderer(),state=new BaseballGame({mode:'exhibition',team:'backyard'}).state;
  await r.prepare(state);
  const batter=getRoster(0,state).lineup[0];
  Object.assign(state,{phase:'result',time:2,homeRun:{id:'bare-hands',active:false,settledAt:1,batter,battingSide:0,celebrationAllowed:true,celebrationStyle:'point',celebrationDuration:3}});
  const build=r.buildPlayer;r.buildPlayer=()=>{throw new Error('Celebration rebuilt an already prepared runner');};
  r.celebrationModels=[];
  const software=new CompatibilityRenderer(canvas());
  for(const actor of presentationCelebration(state).actors){
    const key=r.playerKey(false,actor.number,false,'runner','R',actor),template=r.playerTemplates.get(key);
    assert(template,'the custom celebration ID should resolve to the actual player template');
    const model=r.player(false,actor.number,false,'runner','R',actor);
    r.celebrationModels.push(model);
    assert.equal(model.ownedGeometries[0],template.ownedGeometries[0]);assert.equal(model.batPivot,undefined);
    const skin=new THREE.Color(model.appearance.skin);
    for(const side of ['left','right']){
      const mesh=model[side+'Hand'].children.find(o=>o.isMesh&&o.material===r.rigMaterial),colors=mesh.geometry.attributes.color;
      for(let i=0;i<colors.count;i++)assert(Math.abs(colors.getX(i)-skin.r)<1e-6&&Math.abs(colors.getY(i)-skin.g)<1e-6&&Math.abs(colors.getZ(i)-skin.b)<1e-6,'runner hand contains a mitt or batting glove');
    }
    fills.length=0;software.person(actor,state,false,'runner',actor.displayFacing);
    assert(!fills.includes('#eeeadd'),'celebration still paints white batting gloves');
    assert(!fills.includes('#86552f'),'celebration still paints a fielding mitt');
  }
  fills.length=0;
  software.person({...batter,x:0,z:0},state,false,'runner',0);
  assert(fills.includes('#eeeadd'),'the explicit celebration exception should not change ordinary runner presentation');
  // Preparing the next menu selection must not invalidate the scene that is
  // still displayed during the handoff to render().
  r.buildPlayer=build;let disposed=0;
  for(const model of r.celebrationModels)model.ownedGeometries[0].addEventListener('dispose',()=>disposed++);
  await r.prepare({team:'foundry',opponentTeam:'harbor'});
  assert.equal(disposed,0);assert(r.celebrationModels.every(model=>r.playerTemplates.has(model.identityKey)));
});

test('the salute hand reaches the forehead instead of stopping below the chin',()=>{
  const r=renderer(),actor={id:'harbor-salute',number:7,appearance:{height:1,build:1},celebration:'salute',celebrationAge:1,celebrationLead:true};
  const m=r.player(false,7,false,'runner','R',actor);r.pose(m,0,0,{time:2,phase:'result'},{role:'runner',actor});
  m.group.updateMatrixWorld(true);
  const hand=m.rightHand.getWorldPosition(new THREE.Vector3()),forehead=m.head.localToWorld(new THREE.Vector3(-.07,.055,.12));
  assert(hand.distanceTo(forehead)<.16,`salute hand is ${hand.distanceTo(forehead)}m from the brow`);
  assert(hand.y>m.head.getWorldPosition(new THREE.Vector3()).y+.02);
});
