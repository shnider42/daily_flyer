import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BallparkRenderer, playerAppearance, playerTorsoRings, samplePlayerMotion } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { BaseballGame, STEP } from '../public/engine.mjs';
import { presentationCelebration } from '../public/broadcast.mjs';
import { TEAM_ROSTERS, getRoster } from '../public/rosters.mjs';
import { DELIVERIES } from '../public/rosters.mjs';
import { BODY_TYPES, BATTING_STANCES, SWING_STYLES, BATTING_ROUTINES } from '../public/player-styles.mjs';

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

test('both boxes keep the bat behind the rear shoulder and the lead cleat plants before impact',()=>{
  const r=renderer(),at=(joint,y=0,z=0)=>joint.localToWorld(new THREE.Vector3(0,y,z));
  const pitch={releaseAt:1,contactAt:1.44};
  for(const hand of ['L','R'])for(const battingStance of Object.keys(BATTING_STANCES)){
    const actor={id:'setup',hand,number:7,appearance:{height:1,build:1,battingStance}};
    const m=r.player(false,7,true,'batter',hand,actor),side=hand==='L'?1:-1;
    const lead=hand==='L'?m.rightShoe:m.leftShoe,rear=hand==='L'?m.leftShoe:m.rightShoe;
    const sample=(time,phase)=>{
      r.pose(m,-side*1.02,-.04,{time,phase,pitch},{actor,facing:side*Math.PI/2});
      const head=at(m.head),top=at(hand==='L'?m.leftHand:m.rightHand),tip=at(m.batPivot,.93);
      const id=hand+'/'+battingStance+'/'+phase;
      assert(at(m.head,0,.11).z>head.z+.07,id+' turns away from the mound');
      assert(top.z<head.z-.08,id+' has the top hand on the lead side');
      assert(tip.z<top.z-.075,id+' points the bat toward the mound');
      return {front:at(lead,-.485,.08),back:at(rear,-.485,.08)};
    };
    const set=sample(.3,'ready'),loaded=sample(1.06,'pitch'),planted=sample(1.41,'pitch');
    assert(loaded.front.y>set.front.y+.075,'front cleat should gather at release');
    assert(Math.abs(planted.front.y-set.front.y)<.015,'lead cleat should land before contact');
    assert(planted.front.z>set.front.z+.045,'stride toward the pitcher');
    assert(loaded.back.distanceTo(planted.back)<.015,'the pivot foot slid during the gather');
  }
});

test('the bat meets the selected pitch height and location with either hand',()=>{
  const r=renderer();
  for(const hand of ['L','R']){
    const actor={id:'contact',number:7,hand,appearance:{height:1,build:1}},side=hand==='L'?1:-1;
    const m=r.player(false,7,true,'batter',hand,actor);
    for(const x of [-.15,0,.15])for(const y of [-.35,0,.35]){
      const state={time:2,phase:'pitch',swing:{time:2,aim:{x,y}}};
      r.pose(m,-side*1.02,-.04,state,{actor,facing:side*Math.PI/2});
      const bat=new THREE.Line3(m.batPivot.localToWorld(new THREE.Vector3(0,.44,0)),m.batPivot.localToWorld(new THREE.Vector3(0,.93,0)));
      const ball=new THREE.Vector3(-x*.65,1+y*.70,0);
      const error=bat.closestPointToPoint(ball,true,new THREE.Vector3()).distanceTo(ball);
      assert(error<.025,hand+' missed the intended contact point by '+error+' m');
    }
  }
});

test('the barrel clears the helmet as both hands return to the rear shoulder',()=>{
  const head=new THREE.Vector3(0,.76,.015);
  for(const swingStyle of Object.keys(SWING_STYLES))for(const battingStance of Object.keys(BATTING_STANCES)){
    const actor={hand:'R',appearance:{swingStyle,battingStance}};
    for(let time=.25;time<.95;time+=.01){
      const p=samplePlayerMotion({time,phase:'result',swing:{time:0}},'batter',{actor});
      const knob=new THREE.Vector3(p.batX,p.batHeight,p.batReach);
      const tip=new THREE.Vector3(0,.93,0).applyEuler(new THREE.Euler(...p.bat)).add(knob);
      const closest=new THREE.Line3(knob,tip).closestPointToPoint(head,true,new THREE.Vector3());
      assert(closest.distanceTo(head)>.18,swingStyle+'/'+battingStance+' clipped the helmet at '+time);
    }
  }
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

test('each delivery has continuous joints at release and eases back into the set',()=>{
  for(const delivery of Object.values(DELIVERIES))for(const hand of ['R','L']){
    const state={time:1,phase:'pitch',pitch:{releaseAt:1,delivery:delivery.id,windupDuration:delivery.duration,hand}},actor={number:21,throws:hand,appearance:{wheelchair:delivery.id==='seated'}};
    const before=samplePlayerMotion({...state,time:1-1e-7},'pitcher',{actor});
    const after=samplePlayerMotion({...state,time:1+1e-7},'pitcher',{actor});
    for(const key of Object.keys(before))if(typeof before[key]==='number')assert(Math.abs(before[key]-after[key])<.00001,`${delivery.id}/${hand} jumps at ${key}`);
    const recovered=samplePlayerMotion({...state,time:2},'pitcher',{actor});
    const set=samplePlayerMotion({...state,time:2,phase:'ready',pitch:null},'pitcher',{actor});
    for(const key of ['hipY','hipZ','lean','twist','leftArm','rightArm','leftKnee','rightKnee'])assert(Math.abs(recovered[key]-set[key])<1e-10,`${delivery.id} did not recover ${key}`);
  }
});

test('the same player keeps the same cadence regardless of renderer iteration order or replay seeking',()=>{
  const actor={id:'LF',number:27,throws:'R',appearance:{height:1.04},x:2,z:30,prevX:2-6.8*STEP,prevZ:30};
  const state={time:1.13,phase:'live',play:{stage:'flight'},ball:{x:6,y:7,z:34,visible:true}};
  const before=JSON.stringify([state,actor]),first=samplePlayerMotion(state,'fielder',{actor,moving:true,index:1});
  assert.deepEqual(first,samplePlayerMotion(state,'fielder',{actor,moving:true,index:8}));
  samplePlayerMotion({...state,time:5.4},'fielder',{actor,moving:true,index:2});
  assert.deepEqual(first,samplePlayerMotion(state,'fielder',{actor,moving:true,index:2}));
  assert.equal(JSON.stringify([state,actor]),before);
});

test('fielders track visible fly-ball elevation and never read a hidden target',()=>{
  const actor={id:'CF',number:8,x:0,z:70,prevX:0,prevZ:70,throws:'R'};
  const state={time:2,phase:'live',play:{stage:'flight'},ball:{x:0,y:8,z:60,visible:true}};
  const high=samplePlayerMotion(state,'fielder',{actor,facing:Math.PI});
  const ground=samplePlayerMotion({...state,ball:{...state.ball,y:.2}},'fielder',{actor,facing:Math.PI});
  assert(high.headPitch<ground.headPitch-.25,'the head should follow a high fly above eye level');
  const hidden={...state,ball:{...state.ball,visible:false}};
  assert.deepEqual(samplePlayerMotion(hidden,'fielder',{actor}),samplePlayerMotion({...hidden,pitch:{target:{x:99,y:99,z:99}}},'fielder',{actor}));
});

test('power swings share the contact frame and use a stronger planted finish',()=>{
  const actor=getRoster(0).lineup[0],state={phase:'pitch',time:2,swing:{time:2,power:false}};
  const contact=samplePlayerMotion(state,'batter',{actor});state.swing.power=true;
  assert.deepEqual(samplePlayerMotion(state,'batter',{actor}),contact);
  state.time=2.2;const power=samplePlayerMotion(state,'batter',{actor});state.swing.power=false;
  const normal=samplePlayerMotion(state,'batter',{actor});
  assert(power.twist>normal.twist+.14);assert(power.hipY<normal.hipY-.02);
  assert(power.rightLegTurn>.30,'the rear leg should turn through the planted finish');
});

test('a continuing runner banks around the bag while a runner stopping there keeps a straight stride',()=>{
  const state={time:1.1,phase:'live'},actor={number:7,x:19.4,z:19.4,prevX:19.4-.04,prevZ:19.4-.04,pathPosition:1,targetBase:2};
  const corner=samplePlayerMotion(state,'runner',{actor,moving:true});
  const stopping=samplePlayerMotion(state,'runner',{actor:{...actor,targetBase:1},moving:true});
  assert(corner.roll<stopping.roll-.10);assert(Math.abs(corner.stride)<Math.abs(stopping.stride));
});

test('received catches and tags finish smoothly even when their timestamp starts at zero',()=>{
  for(const action of ['receive','tag']){
    const actor={id:'SS',number:4,throws:'R',action,actionStartedAt:0,actionUntil:.46};
    const state={phase:'live',time:.46-1e-7};
    const before=samplePlayerMotion(state,'fielder',{actor}),after=samplePlayerMotion({...state,time:.46+1e-7},'fielder',{actor});
    for(const key of ['hipY','hipX','hipZ','lean','twist','leftArm','rightArm','leftElbow','rightElbow','leftSpread','leftKnee','rightKnee'])assert(Math.abs(before[key]-after[key])<.00001,`${action} snapped at ${key}`);
    const future=samplePlayerMotion({phase:'live',time:-.1},'fielder',{actor});
    assert.deepEqual(future,samplePlayerMotion({phase:'live',time:-.1},'fielder',{actor:{...actor,action:null}}));
  }
});

test('all twelve physiques reshape torso and limbs without moving joint anchors or adding draw calls',()=>{
  const r=renderer(),silhouettes=[];
  for(const body of Object.values(BODY_TYPES)){
    const actor={id:'profile-inspection',number:7,name:'Player Seven',appearance:{height:1,build:1,bodyType:body.id}},model=r.player(false,7,false,'fielder','R',actor);
    assert.deepEqual(model.appearance.physique,body);assert.equal(model.body.scale.x,1);assert.equal(model.body.scale.y,1);
    assert.deepEqual(model.leftArm.position.toArray(),[.255,.46,0]);assert.deepEqual(model.leftShin.position.toArray(),[0,-.43,0]);assert.deepEqual(model.leftForearm.position.toArray(),[0,-.29,0]);
    const jersey=r.geometries[`jersey-${body.id}`];jersey.computeBoundingBox();
    const width=jersey.boundingBox.max.x-jersey.boundingBox.min.x;
    const arm=model.leftArm.children.find(o=>o.isMesh&&o.material===r.rigMaterial);arm.geometry.computeBoundingBox();
    const armWidth=arm.geometry.boundingBox.max.x-arm.geometry.boundingBox.min.x;
    silhouettes.push([width,armWidth,playerTorsoRings(body)[0][1]].map(v=>v.toFixed(4)).join('/'));
    let draws=0;model.group.traverse(o=>{if(o.isMesh&&o.visible)draws++;if(o.geometry)for(const key of ['position','normal'])assert(o.geometry.attributes[key].array.every(Number.isFinite));});
    assert(draws<=16,`${body.id} added unbatched body parts`);r.releaseModel(model);
  }
  assert.equal(new Set(silhouettes).size,12,'physiques must change actual meshes, not only their labels');
  assert(playerTorsoRings(BODY_TYPES.stocky)[0][1]>playerTorsoRings(BODY_TYPES.lean)[0][1]*1.25);
  assert(playerTorsoRings(BODY_TYPES.broad)[3][1]>playerTorsoRings(BODY_TYPES.lean)[3][1]*1.20);
});

test('compatibility silhouettes use the same distinct physique contours with unchanged contact hands',()=>{
  const software=new CompatibilityRenderer(canvas()),outlines=[],hands=[];
  const original=software.drawPolygon.bind(software);
  for(const body of Object.values(BODY_TYPES)){
    const points=[];software.drawPolygon=(vertices,color)=>{if(/^rgb\(\d+,0,0\)$/.test(color))points.push(...vertices);return original(vertices,color);};
    const actor={id:'profile-inspection',number:7,hand:'R',throws:'R',x:0,z:0,appearance:{height:1,build:1,bodyType:body.id,jersey:'#c10000'}};
    hands.push(software.person(actor,{time:1,phase:'pitch',swing:{time:1}},false,'batter',0));
    assert(points.length>0);for(const point of points)assert(Object.values(point).every(Number.isFinite));
    outlines.push([Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x)),Math.min(...points.map(p=>p.z)),Math.max(...points.map(p=>p.z))].map(v=>v.toFixed(5)).join('/'));
  }
  assert.equal(new Set(outlines).size,12,'compatibility picture reused a generic torso');
  for(const grip of hands)assert.deepEqual(grip,hands[0],'mesh proportions must not move the timed hand contact');
});

test('eight stances vary hands, feet, shoulder set and load without shifting the impact pose',()=>{
  const state={time:1.4,phase:'ready'},poses={};
  for(const stance of Object.values(BATTING_STANCES))poses[stance.id]=samplePlayerMotion(state,'batter',{actor:{number:7,appearance:{battingStance:stance.id}}});
  assert.equal(new Set(Object.values(poses).map(p=>JSON.stringify([p.hipY,p.twist,p.batHeight,p.leftLegOut,p.leftLegTurn,p.bat]))).size,8);
  assert(poses.highHands.batHeight-poses.lowHands.batHeight>.26);
  assert(poses.wide.leftLegOut-poses.balanced.leftLegOut>.12);
  assert(poses.open.leftLegTurn-poses.closed.leftLegTurn>.40);
  const contact={...state,swing:{time:state.time}},reference=samplePlayerMotion(contact,'batter',{actor:{number:7}});
  for(const stance of Object.values(BATTING_STANCES))assert.deepEqual(samplePlayerMotion(contact,'batter',{actor:{number:7,appearance:{battingStance:stance.id}}}),reference);
});

test('all body, stance, swing and hand combinations preserve exact batting contact and finite poses',()=>{
  const r=renderer(),impact={time:2,phase:'pitch',swing:{time:2,power:false}},tips=new Map();
  const source={id:'style-contract',name:'Contract Player',number:7,appearance:{height:1,build:1}};
  for(const bodyType of Object.keys(BODY_TYPES))for(const hand of ['R','L']){
    const base={...source,hand,throws:hand,appearance:{...source.appearance,bodyType}},model=r.player(false,7,true,'batter',hand,base),face=(hand==='L'?1:-1)*Math.PI/2;
    for(const battingStance of Object.keys(BATTING_STANCES))for(const swingStyle of Object.keys(SWING_STYLES)){
      const actor={...base,appearance:{...base.appearance,battingStance,swingStyle}},before=JSON.stringify(actor);
      for(const time of [1.9,2,2.12,2.30,2.55,2.90]){
        const pose=samplePlayerMotion({...impact,time},'batter',{actor});
        for(const value of Object.values(pose))if(typeof value==='number')assert(Number.isFinite(value));assert(pose.bat.every(Number.isFinite));
      }
      const pose=r.pose(model,hand==='L'?-1.02:1.02,-.04,impact,{role:'batter',actor,facing:face});assert.equal(pose.batTopGripWeight,1);
      for(const [side,height]of[[hand==='L'?'right':'left',.055],[hand==='L'?'left':'right',pose.batTopGrip]]){
        const wanted=model.batPivot.localToWorld(new THREE.Vector3(0,height,0)),actual=model[`${side}Hand`].getWorldPosition(new THREE.Vector3());
        assert(wanted.distanceTo(actual)<.006,`${bodyType}/${battingStance}/${swingStyle}/${hand} lost its contact grip`);
      }
      const tip=model.batPivot.localToWorld(new THREE.Vector3(0,.94,0));
      if(!tips.has(hand))tips.set(hand,tip);else assert(tips.get(hand).distanceTo(tip)<1e-10,'style altered the timed bat path');
      assert.equal(JSON.stringify(actor),before);
    }
    r.releaseModel(model);
  }
  const right=tips.get('R'),left=tips.get('L');assert(Math.abs(left.x+right.x)<1e-10);assert(Math.abs(left.y-right.y)<1e-10);assert(Math.abs(left.z-right.z)<1e-10);
});

test('one-handed finishes release only the top hand after contact in both pictures',()=>{
  const r=renderer(),software=new CompatibilityRenderer(canvas()),signatures=[];
  software.eye={x:3,y:2.4,z:4};software.look={x:0,y:1,z:0};software.cameraBasis();
  for(const swingStyle of Object.keys(SWING_STYLES)){
    const actor={id:'swing-inspection',number:7,appearance:{height:1,build:1,swingStyle}},state={time:2.28,phase:'pitch',swing:{time:2}};
    const p=samplePlayerMotion(state,'batter',{actor});signatures.push(JSON.stringify([p.twist,p.bat,p.batHeight,p.batTopGripWeight,p.hipZ]));
    assert.equal(p.batTopGripWeight,SWING_STYLES[swingStyle].finishHands===1?0:1);
  }
  assert.equal(new Set(signatures).size,6);
  for(const hand of ['R','L']){
    const actor={id:'one-hand-player',name:'Finish Player',number:7,hand,throws:hand,x:hand==='L'?1.02:-1.02,z:-.04,appearance:{height:1,build:1,swingStyle:'oneHand'}};
    const model=r.player(false,7,true,'batter',hand,actor),state={time:2.30,phase:'pitch',swing:{time:2}},face=(hand==='L'?1:-1)*Math.PI/2;
    const p=r.pose(model,-actor.x,actor.z,state,{role:'batter',actor,facing:face}),hands=software.person(actor,state,false,'batter',face);
    const top=hand==='L'?'left':'right',bottom=hand==='L'?'right':'left';
    const grip=model.batPivot.localToWorld(new THREE.Vector3(0,.055,0));assert(grip.distanceTo(model[`${bottom}Hand`].getWorldPosition(new THREE.Vector3()))<.006);
    const released=model[`${top}Hand`].getWorldPosition(new THREE.Vector3()),topGrip=model.batPivot.localToWorld(new THREE.Vector3(0,p.batTopGrip,0));assert(released.distanceTo(topGrip)>.12);
    for(const side of ['left','right']){const v=model[`${side}Hand`].getWorldPosition(new THREE.Vector3()),w=hands[side];assert(Math.hypot(v.x+w.x,v.y-w.y,v.z-w.z)<.008,'the two pictures disagree on the released hand');}
    r.releaseModel(model);
  }
});

test('physique variants retain every anatomical pitch release and seated posture',()=>{
  const r=renderer();
  for(const bodyType of Object.keys(BODY_TYPES))for(const delivery of Object.values(DELIVERIES))for(const hand of ['R','L']){
    const actor={id:`release-${bodyType}-${delivery.id}`,number:21,throws:hand,appearance:{height:1,build:1,bodyType,wheelchair:delivery.id==='seated'}};
    const start={...delivery.start,x:delivery.start.x*(hand==='L'?-1:1)},state={time:1,phase:'pitch',pitch:{releaseAt:1,delivery:delivery.id,windupDuration:delivery.duration,hand,start}};
    const model=r.player(false,21,false,'pitcher',hand,actor),p=r.pose(model,0,18.44,state,{role:'pitcher',actor,facing:Math.PI}),side=hand==='L'?'left':'right';
    const wanted=new THREE.Vector3(-start.x,start.y,start.z);r.reachHand(model,side,wanted);
    assert(model[`${side}Hand`].getWorldPosition(new THREE.Vector3()).distanceTo(wanted)<.006,`${bodyType}/${delivery.id}/${hand} lost the pitch release`);
    if(delivery.id==='seated'){assert(model.chair);assert.equal(p.hipY,-.35);assert.equal(p.leftHip,-Math.PI/2);assert.equal(p.rightKnee,Math.PI/2);}
    r.releaseModel(model);
  }
});

test('actual short, tall, narrow and heavy rigs have visibly different standing dimensions',()=>{
  const r=renderer(),sizes=[];
  for(const [height,build,bodyType]of[[.85,.8,'wiry'],[1.16,.8,'rangy'],[.85,1.25,'heavyweight'],[1.16,1.25,'powerful']]){
    const actor={id:`size-${height}-${build}-${bodyType}`,number:7,appearance:{height,build,bodyType}};
    const model=r.player(false,7,false,'fielder','R',actor);r.pose(model,0,0,{time:0,phase:'ready'},{actor});model.group.updateMatrixWorld(true);
    sizes.push(new THREE.Box3().setFromObject(model.body).getSize(new THREE.Vector3()));r.releaseModel(model);
  }
  assert(sizes[1].y>sizes[0].y*1.35,'height must be visible in the actual model');
  assert(sizes[2].x>sizes[0].x*1.5,'heavy players must have a substantially wider silhouette');
  assert(sizes[2].z>sizes[0].z*1.25,'weight also changes the body depth');
  assert(sizes[3].y>sizes[2].y*1.30,'short heavy and tall muscular cannot be the same scaled silhouette');
});

test('roster stature extremes preserve actual release targets for every pitching delivery',()=>{
  const r=renderer();
  const staff=TEAM_ROSTERS.flatMap(team=>team.pitchers);
  for(const actor of staff){
    const delivery=DELIVERIES[actor.delivery],hand=actor.throws;
    const start={...delivery.start,x:delivery.start.x*(hand==='L'?-1:1)},state={time:1,phase:'pitch',pitch:{releaseAt:1,delivery:delivery.id,windupDuration:delivery.duration,hand,start}};
    const model=r.player(false,actor.number,false,'pitcher',hand,actor);r.pose(model,0,18.44,state,{role:'pitcher',actor,facing:Math.PI});
    const side=hand==='L'?'left':'right',wanted=new THREE.Vector3(-start.x,start.y,start.z);r.reachHand(model,side,wanted);
    const error=model[`${side}Hand`].getWorldPosition(new THREE.Vector3()).distanceTo(wanted);
    assert(error<.008,`${actor.name} (${actor.appearance.height}/${actor.appearance.build}/${delivery.id}) release is off by ${error}`);
    r.releaseModel(model);
  }
});

const routineState=(routine,time=1.5,extra={})=>({time,phase:'ready',options:{innings:6},cadence:{kind:'walkup',routine,startedAt:0,resetUntil:.4,routineAt:.4,routineUntil:3.15,setAt:3.15,readyAt:3.95,fullRoutine:true,...extra}});
test('all everyday and signature routines have deterministic visible cues, then return to the exact ready pose',()=>{
  const poses=[];
  for(const routine of Object.keys(BATTING_ROUTINES))for(const hand of ['R','L']){
    const actor={number:7,hand,appearance:{battingRoutine:routine}},state=routineState(routine),before=JSON.stringify([state,actor]);
    const pose=samplePlayerMotion(state,'batter',{actor});
    assert.deepEqual(pose,samplePlayerMotion(state,'batter',{actor}));
    if(hand==='R')poses.push(JSON.stringify(pose));
    assert.equal(JSON.stringify([state,actor]),before);
    for(const time of [-.001,0,.05,.3,.4,.55,1.3,2.3,3.149,3.15,3.949,3.95,4.3]){
      const p=samplePlayerMotion(routineState(routine,time),'batter',{actor});
      for(const value of Object.values(p))if(typeof value==='number')assert(Number.isFinite(value));
      assert(p.bat.every(Number.isFinite));
    }
    const end=routineState(routine,3.95),neutral={...end,cadence:null};
    assert.deepEqual(samplePlayerMotion(end,'batter',{actor}),samplePlayerMotion(neutral,'batter',{actor}));
    const short={...state,options:{innings:3}};
    assert.deepEqual(samplePlayerMotion(short,'batter',{actor}),samplePlayerMotion({...short,cadence:null},'batter',{actor}));
    for(const phase of ['windup','pitch','live','result']){
      const active={...state,phase,pitch:{releaseAt:1,windupDuration:.65},swing:{time:1.5}};
      assert.deepEqual(samplePlayerMotion(active,'batter',{actor}),samplePlayerMotion({...active,cadence:null},'batter',{actor}));
    }
  }
  assert.equal(new Set(poses).size,Object.keys(BATTING_ROUTINES).length);
  const actor={number:7,hand:'R'};
  assert.deepEqual(samplePlayerMotion(routineState('batWaggle',1.5,{fullRoutine:false}),'batter',{actor}),samplePlayerMotion(routineState('settle',1.5,{fullRoutine:false}),'batter',{actor}),'a routine reset must not repeat the full signature');
});

test('routine grips and free hand cues agree between both pictures and both batting sides',()=>{
  const r=renderer(),software=new CompatibilityRenderer(canvas());
  software.eye={x:3,y:2.4,z:4};software.look={x:0,y:1,z:0};software.cameraBasis();
  for(const hand of ['R','L'])for(const routine of Object.keys(BATTING_ROUTINES)){
    const actor={id:`routine-${routine}`,number:7,hand,throws:hand,x:hand==='L'?1.02:-1.02,z:-.04,appearance:{height:1.07,build:1.12,battingRoutine:routine}};
    const model=r.player(false,7,true,'batter',hand,actor),face=(hand==='L'?1:-1)*Math.PI/2;
    for(const time of [.15,.55,1.5,2.85,3.2]){
      const state=routineState(routine,time,{kind:'timeout'}),pose=r.pose(model,-actor.x,actor.z,state,{role:'batter',actor,facing:face}),hands=software.person(actor,state,false,'batter',face);
      for(const side of ['left','right']){const v=model[`${side}Hand`].getWorldPosition(new THREE.Vector3()),w=hands[side];assert(Math.hypot(v.x+w.x,v.y-w.y,v.z-w.z)<.009,`${routine}/${hand}/${time} disagrees on ${side} hand`);}
      const bottom=hand==='L'?'right':'left',grip=model.batPivot.localToWorld(new THREE.Vector3(0,.055,0));
      assert(grip.distanceTo(model[`${bottom}Hand`].getWorldPosition(new THREE.Vector3()))<.008,`${routine}/${hand} lost the held bat`);
      assert(pose.batVisible);
    }
    r.releaseModel(model);
  }
});
