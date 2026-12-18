import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BallparkRenderer, samplePlayerMotion, presentationBatter, presentationBrawl, brawlCamera, presentationBallReturn } from '../public/renderer.mjs';
import { BaseballGame, pitchPosition, AIM_AREA, PITCH_AIM_AREA } from '../public/engine.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { getWallSegments } from '../public/parks.mjs';
import { DELIVERIES, getRoster } from '../public/rosters.mjs';

// Scene/rig assertions do not pretend to test a GPU or a browser rasterizer.
// Canvas textures are inert here; actual image QA is a separate render check.
const context = new Proxy({}, { get(target, key) {
  if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
  return target[key] ?? (() => {});
}, set(target, key, value) { target[key] = value; return true; } });
const canvas = () => ({ width: 1, height: 1, clientWidth: 430, clientHeight: 932, getContext: () => context });
globalThis.document = { createElement: canvas };
globalThis.devicePixelRatio = 1;
function scene() {
  const r = Object.create(BallparkRenderer.prototype);
  Object.assign(r, { canvas: canvas(), width: 430, height: 932, dpr: 1.25, quality: 'auto', touch: true,
    frameAverage: 1/60, adaptiveScale: 1, frameCount: 0, menuTime: 0, lastTick: -1,
    models: new Map(), runnerModels: [], lastBoard: '', wasMenu: true, materials: new Map(),
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(51,430/932,.075,700),
    look: new THREE.Vector3(), targetCamera: new THREE.Vector3(), targetLook: new THREE.Vector3(), scratch: new THREE.Vector3(),
    geometries: { box: new THREE.BoxGeometry(1,1,1), sphere: new THREE.SphereGeometry(1,10,8),
      cylinder: new THREE.CylinderGeometry(1,1,1,8), plane: new THREE.PlaneGeometry(1,1), disc: new THREE.CircleGeometry(1,24) },
    renderer: { setSize() {}, setPixelRatio() {}, render(s,c) { s.updateMatrixWorld(true); c.updateMatrixWorld(true); } },
    updateBoard() {} });
  r.buildActors(); r.buildGuides(); r.buildEffects(); return r;
}
function pitchState() {
  const state = new BaseballGame({ mode: 'practice', seed: 2003 }).state;
  state.pitch = { id: 1, type: 'fastball', start: {x:-.32,y:1.88,z:18.44}, target: {x:.07,y:.91,z:0},
    releaseAt: 1, duration: .5, contactAt: 1.5, breakX: .04, breakY: .06, resolved: false };
  state.phase='pitch'; state.time=1;
  state.ball={...state.ball,...pitchPosition(state.pitch,1),visible:true}; return state;
}

test('3D scoreboard repaints new club names at an unchanged score and then reuses the texture', () => {
  const labels = [], context = new Proxy({}, { get(target, key) {
    if (key === 'fillText') return value => labels.push(String(value));
    return target[key] ?? (() => {});
  }, set(target, key, value) { target[key] = value; return true; } });
  let uploads = 0;
  const renderer = Object.create(BallparkRenderer.prototype);
  Object.assign(renderer, { parkId: 'shea', lastBoard: '', board: { ctx: context,
    texture: { set needsUpdate(value) { if (value) uploads++; } } } });
  const state = new BaseballGame({ team: 'backyard', opponentTeam: 'foundry', park: 'shea' }).state;
  renderer.updateBoard(state);
  assert(labels.includes(getRoster(0, state).abbrev));
  assert(labels.includes(getRoster(1, state).abbrev));
  assert.equal(uploads, 1);
  const score = [...state.score];
  state.options.team = 'queens'; state.options.opponentTeam = 'rivets'; labels.length = 0;
  renderer.updateBoard(state);
  assert.deepEqual(state.score, score);
  assert(labels.includes('QUE')); assert(labels.includes('PIT'));
  assert.equal(uploads, 2, 'changing clubs must upload the new scoreboard even at 0–0');
  labels.length = 0; renderer.updateBoard(state);
  assert.equal(uploads, 2); assert.equal(labels.length, 0, 'an unchanged board should retain its texture');
});

test('the 3D home screen renders its first frame without a celebration', () => {
  const renderer = scene(), state = new BaseballGame({ mode: 'exhibition', seed: 2003 }).state;
  const before = JSON.stringify(state);
  assert.doesNotThrow(() => renderer.render(state, 1/60, { menu: true }));
  assert.equal(renderer.wasMenu, true);
  assert.equal(renderer.celebrationModels.length, 0);
  assert.equal(renderer.ball.visible, false);
  assert.equal(renderer.zone.visible, false);
  assert.equal(JSON.stringify(state), before);
  // The renderer also supports a menu before the simulation has been attached.
  assert.doesNotThrow(() => renderer.render(null, 1/60, { menu: true }));
});

test('returning to either home-screen picture hides an existing celebration', () => {
  const state = new BaseballGame({ mode: 'exhibition', seed: 2003 }).state;
  Object.assign(state, { phase: 'result', time: 2, play: { stage: 'settled' },
    homeRun: { id: 'menu-return', active: false, settledAt: 1, battingSide: 0,
      batter: getRoster(0, state).lineup[0], celebrationAllowed: true,
      celebrationStyle: 'salute', celebrationDuration: 3 } });
  const renderer = scene(), software = new CompatibilityRenderer(canvas());
  renderer.render(state, 1/60, {});
  assert.equal(renderer.celebrationModels.filter(model => model.group.visible).length, 3);
  let softwareCelebrations = 0;
  const person = software.person.bind(software);
  software.person = (actor, ...rest) => { if (actor.celebration) softwareCelebrations++; return person(actor, ...rest); };
  software.render(state, 1/60, {});
  assert.equal(softwareCelebrations, 3);
  softwareCelebrations = 0;
  const before = JSON.stringify(state);
  assert.doesNotThrow(() => renderer.render(state, 1/60, { menu: true }));
  assert.doesNotThrow(() => software.render(state, 1/60, { menu: true }));
  assert(renderer.celebrationModels.every(model => !model.group.visible));
  assert.equal(softwareCelebrations, 0);
  assert.equal(renderer.wasMenu, true);
  assert.equal(software.wasMenu, true);
  assert.equal(JSON.stringify(state), before);
});

test('visual pitching hand meets the authoritative release point', () => {
  const renderer=scene(),state=pitchState(); renderer.render(state,1/60,{});
  const hand=renderer.models.get('P').rightHand.getWorldPosition(new THREE.Vector3());
  assert(hand.distanceTo(new THREE.Vector3(.32,1.88,18.44))<.006);
  renderer.scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
});

test('pitch endpoint remains hidden until resolution and respects Expert guidance', () => {
  const renderer=scene(),state=pitchState(); renderer.render(state,1/60,{});
  assert.equal(renderer.pitchMark.visible,false);
  state.phase='result';state.pitch.resolved=true;renderer.render(state,1/60,{});
  assert.equal(renderer.pitchMark.visible,true);
  renderer.render(state,1/60,{guidance:'expert'});assert.equal(renderer.pitchMark.visible,false);
});

test('a live hit shows one follow-through before the batter takes off for first in both pictures',()=>{
  const r=scene(),software=new CompatibilityRenderer(canvas()),state=pitchState();
  const hitter=state.pitch.batter=getRoster(0,state).lineup[0];
  const batter={...hitter,id:99,playerId:hitter.id,fromBase:0,targetBase:1,x:.4,z:.4,prevX:.38,prevZ:.38};
  Object.assign(state,{phase:'live',time:1.61,swing:{time:1.5},runners:[batter],play:{stage:'flight',hitAt:1.5,batter}});
  const drawn=[],draw=software.person.bind(software);
  software.person=(actor,s,home,role,...rest)=>{
    if(role==='batter'||role==='runner')drawn.push(role);
    return draw(actor,s,home,role,...rest);
  };
  for(const [time,role] of [[1.61,'batter'],[1.85,'runner']]){
    state.time=time;drawn.length=0;
    const before=JSON.stringify(state);
    r.render(state,1/60,{});software.render(state,1/60,{});
    assert.equal(r.batter.group.visible,role==='batter');
    assert.equal(r.runnerModels[0].group.visible,role==='runner');
    assert.deepEqual(drawn,[role]);
    assert.equal(JSON.stringify(state),before);
  }
});

test('lead runner stays visible and selected before the pitch', () => {
  const renderer=scene(),state=pitchState();state.phase='ready';state.pitch=null;state.ball.visible=false;
  state.runners=[{id:4,number:2,base:1,fromBase:1,targetBase:1,pathPosition:1.1,x:18.2,z:20.6,prevX:18.2,prevZ:20.6,leadDistance:1.7,stealQueued:true}];
  renderer.render(state,1/60,{selectedRunnerId:4});
  assert.equal(renderer.runnerModels[0].group.visible,true);assert.equal(renderer.runnerSelection.visible,true);
  assert.equal(renderer.runnerSelection.position.x,-18.2);
});

test('an out remains visible in both pictures through the slide and exit without remaining selectable', () => {
  const renderer=scene(),software=new CompatibilityRenderer(canvas()),state=pitchState(),batter=getRoster(0,state).lineup[0];
  Object.assign(state,{phase:'result',time:4,phaseTime:0,play:{stage:'held',fielder:'SS',outs:[{runnerId:9,type:'tag',base:2,time:4}],hitAt:1},
    closePlay:{id:'tag-nine',runnerId:9,base:2,type:'tag',call:'out',at:4,point:{x:.5,z:38.3}},
    runners:[{...batter,id:9,playerId:batter.id,x:.5,z:38.3,prevX:.54,prevZ:38.26,targetBase:2,pathPosition:1.98,out:true,outAt:4,outX:.5,outZ:38.3,outBase:2,outType:'tag',outSliding:true,outFacingX:-1,outFacingZ:1}]});
  const before=JSON.stringify(state),painted=[],draw=software.drawRunner.bind(software);
  software.drawRunner=(actor,...args)=>{painted.push(actor);return draw(actor,...args);};
  renderer.render(state,1/60,{selectedRunnerId:9,runnerOpacity:1});software.render(state,1/60,{selectedRunnerId:9,runnerOpacity:1});
  assert.equal(renderer.runnerModels[0].group.visible,true);assert.equal(renderer.runnerSelection.visible,false);
  assert.equal(painted.length,1);assert.equal(painted[0].out,true);assert.equal(painted[0].retiredSlide,1);
  assert.equal(renderer.callLabel.visible,true);assert.equal(JSON.stringify(state),before);
  state.time=6;renderer.render(state,1/60,{runnerOpacity:1});
  assert.notEqual(renderer.runnerModels[0].group.position.x,-.5,'retired runner should jog toward the dugout');
  state.time=30;painted.length=0;renderer.render(state,1/60,{});software.render(state,1/60,{});
  assert.equal(renderer.runnerModels[0].group.visible,false);assert.equal(painted.length,0);
});

test('settled possession keeps a tag ball in the glove and remains frozen when replay is paused', () => {
  const renderer=scene(),software=new CompatibilityRenderer(canvas()),state=pitchState();
  const fielder=state.fielders.find(f=>f.id==='SS');
  Object.assign(fielder,{x:.6,z:38.5,prevX:.6,prevZ:38.5,hasBall:true,action:'tag',actionStartedAt:4,actionUntil:4.32});
  Object.assign(state,{phase:'result',time:4.12,play:{stage:'settled',fielder:'SS',heldAt:3.5,throwBase:2},
    closePlay:{id:'settled-tag',runnerId:9,fielderId:'SS',base:2,type:'tag',call:'out',at:4,tagAt:4,point:{x:0,z:38.6}},
    runners:[{id:9,x:0,z:38.6,out:true,outAt:4,outSliding:true,outX:0,outZ:38.6,outBase:2}]});
  Object.assign(state.ball,{x:.6,y:1.4,z:38.5,prevX:.6,prevY:1.4,prevZ:38.5,visible:true});
  const before=JSON.stringify(state),options={replay:{active:true,camera:'tag',revision:1,playing:false},paused:true};
  renderer.render(state,1/60,options);
  const model=renderer.models.get('SS'),glove=new THREE.Vector3();model[`${model.gloveSide}Hand`].getWorldPosition(glove);
  assert(renderer.ball.position.distanceTo(glove)<1e-9,'settlement must not detach the ball to the fielder center');
  const position=renderer.ball.position.clone(),opacity=renderer.callLabel.material.opacity;
  renderer.render(state,.08,options);
  assert(renderer.ball.position.distanceTo(position)<1e-9);assert.equal(renderer.callLabel.material.opacity,opacity);
  software.render(state,1/60,options);
  const point=state.closePlay.point,facing=Math.atan2(fielder.x-point.x,point.z-fielder.z);
  const targeted=software.person(fielder,state,true,'fielder',facing),untargeted=software.person(fielder,{...state,closePlay:null},true,'fielder',facing);
  const gloveDistance=hands=>{const hand=hands[hands.gloveHand];return Math.hypot(hand.x-point.x,hand.y-.26,hand.z-point.z);};
  assert(gloveDistance(targeted)<gloveDistance(untargeted),'Canvas glove must reach toward the recorded tag point');
  let attachedBall=false;const person=software.person.bind(software),project=software.project.bind(software);
  const held={left:{x:.143,y:.251,z:38.617},right:{x:.3,y:1.1,z:38.4},gloveHand:'left',throwingHand:'right'};
  software.person=(actor,...args)=>actor.id==='SS'?held:person(actor,...args);
  software.project=(x,y,z)=>{if(x===held.left.x&&y===held.left.y&&z===held.left.z)attachedBall=true;return project(x,y,z);};
  software.render(state,1/60,options);
  assert.equal(attachedBall,true,'Canvas must use the same possessed-ball attachment after settlement');
  assert.equal(JSON.stringify(state),before);
});

test('shared animation poses remain finite and do not mutate simulation state', () => {
  const state=pitchState();state.phase='live';state.play={stage:'throw',receiver:'SS',fielder:'C',throw:{elapsed:.4,duration:.6,startedAt:.6}};
  const before=JSON.stringify(state);
  for(const role of ['pitcher','catcher','batter','runner','fielder'])for(const moving of [false,true]){
    const pose=samplePlayerMotion(state,role,{moving,actor:{id:'SS',x:0,z:30,number:3,sliding:role==='runner',leadDistance:2}});
    for(const value of Object.values(pose))if(typeof value==='number')assert(Number.isFinite(value));
    assert(pose.bat.every(Number.isFinite));
  }
  assert.equal(JSON.stringify(state),before);
});

test('all deliveries release from the correct anatomical hand for either throwing side', () => {
  const renderer=scene(),state=pitchState();
  for(const delivery of Object.values(DELIVERIES))for(const hand of ['R','L']){
    state.pitch={...state.pitch,hand,delivery:delivery.id,windupDuration:delivery.duration,
      start:{...delivery.start,x:delivery.start.x*(hand==='L'?-1:1)}};
    state.time=state.pitch.releaseAt;Object.assign(state.ball,state.pitch.start);
    renderer.render(state,1/60,{});
    const model=renderer.models.get('P'),throwing=hand==='L'?'left':'right',glove=hand==='L'?'right':'left';
    const point=model[`${throwing}Hand`].getWorldPosition(new THREE.Vector3()),wanted=new THREE.Vector3(-state.pitch.start.x,state.pitch.start.y,state.pitch.start.z);
    assert(point.distanceTo(wanted)<.006,`${delivery.id} ${hand} release misses by ${point.distanceTo(wanted).toFixed(4)}m`);
    assert.equal(model.heldBall.parent,model[`${throwing}Hand`]);assert.equal(model.gloveSide,glove);
  }
});

test('delivery silhouettes differ, use their own timing, and mirror limbs without mutating the pitch', () => {
  const state=pitchState(),poses=[];
  for(const delivery of Object.values(DELIVERIES)){
    state.phase='windup';state.pitch.delivery=delivery.id;state.pitch.windupDuration=delivery.duration;
    state.time=state.pitch.releaseAt-delivery.duration*.25;state.pitch.hand='R';
    const right=samplePlayerMotion(state,'pitcher');state.pitch.hand='L';
    const left=samplePlayerMotion(state,'pitcher');
    assert.equal(left.rightHip,right.leftHip);assert.equal(left.leftArm,right.rightArm);assert.equal(left.twist,-right.twist);
    assert.equal(left.rightSpread,-right.leftSpread);
    poses.push([right.leftHip,right.rightArm,right.rightSpread,right.lean].map(v=>v.toFixed(3)).join('/'));
  }
  assert.equal(new Set(poses).size,Object.keys(DELIVERIES).length);
});

test('left-handed batter mirrors the box, bat and grip without mirroring jersey text', () => {
  const renderer=scene(),state=pitchState(),actor=getRoster(0).lineup[0];state.swing={time:state.time};
  state.pitch.batter={...actor,hand:'R'};renderer.render(state,1/60,{});
  const rightTip=renderer.batter.batPivot.localToWorld(new THREE.Vector3(0,.94,0));
  assert.equal(renderer.batter.group.position.x,1.02);
  state.pitch.batter={...actor,hand:'L'};renderer.render(state,1/60,{});
  const leftTip=renderer.batter.batPivot.localToWorld(new THREE.Vector3(0,.94,0));
  assert.equal(renderer.batter.group.position.x,-1.02);assert.equal(renderer.batter.group.rotation.y,Math.PI/2);
  assert(Math.abs(leftTip.x+rightTip.x)<1e-8);assert(Math.abs(leftTip.y-rightTip.y)<1e-8);assert(Math.abs(leftTip.z-rightTip.z)<1e-8);
  assert.deepEqual(renderer.batter.group.scale.toArray(),[1,1,1]);
  const grip=renderer.batter.batPivot.localToWorld(new THREE.Vector3(0,.055,0)),hand=renderer.batter.rightHand.getWorldPosition(new THREE.Vector3());
  assert(grip.distanceTo(hand)<.006);
});

test('bunt holds a horizontal barrel with a split grip in both pictures and mirrors for lefties', () => {
  const renderer=scene(),software=new CompatibilityRenderer(canvas()),state=pitchState(),batter=getRoster(0).lineup[0];
  state.swing={time:state.time,bunt:true,power:false,aim:{x:0,y:0}};
  const tips=[];
  for(const hand of ['R','L']){
    state.pitch.batter={...batter,hand};
    const before=JSON.stringify(state);renderer.render(state,1/60,{});software.render(state,1/60,{batting:true});
    const model=renderer.batter,grip=model.batPivot.localToWorld(new THREE.Vector3(0,.055,0));
    const top=model.batPivot.localToWorld(new THREE.Vector3(0,.30,0)),tip=model.batPivot.localToWorld(new THREE.Vector3(0,.94,0));
    const lowerHand=hand==='L'?'right':'left',upperHand=hand==='L'?'left':'right';
    assert(Math.abs(tip.y-grip.y)<.015,'the bunt barrel should stay horizontal');
    assert(grip.distanceTo(model[`${lowerHand}Hand`].getWorldPosition(new THREE.Vector3()))<.006);
    assert(top.distanceTo(model[`${upperHand}Hand`].getWorldPosition(new THREE.Vector3()))<.006);
    assert(top.distanceTo(grip)>.20,'the top hand should slide up for the bunt');
    const fallbackHands=software.person({...batter,hand,x:hand==='L'?1.02:-1.02,z:-.04},state,false,'batter',(hand==='L'?1:-1)*Math.PI/2);
    for(const side of ['left','right']){
      const gpu=model[`${side}Hand`].getWorldPosition(new THREE.Vector3()),cpu=fallbackHands[side];
      assert(Math.hypot(gpu.x+cpu.x,gpu.y-cpu.y,gpu.z-cpu.z)<.006,'both pictures must share the bunt grip');
    }
    assert.equal(JSON.stringify(state),before);tips.push(tip);
  }
  assert(Math.abs(tips[0].x+tips[1].x)<1e-8);assert(Math.abs(tips[0].y-tips[1].y)<1e-8);assert(Math.abs(tips[0].z-tips[1].z)<1e-8);
  for(const hand of ['R','L'])for(const x of [-1,0,1])for(const y of [-1,0,1]){
    state.pitch.batter={...batter,hand};state.swing.aim={x,y};renderer.render(state,1/60,{});
    const pose=samplePlayerMotion(state,'batter'),model=renderer.batter;
    for(const [side,height] of [[hand==='L'?'right':'left',.055],[hand==='L'?'left':'right',pose.batTopGrip]]){
      const grip=model.batPivot.localToWorld(new THREE.Vector3(0,height,0));
      assert(grip.distanceTo(model[`${side}Hand`].getWorldPosition(new THREE.Vector3()))<.008,'aiming a bunt must not detach a hand');
    }
  }
});

test('bunt absorbs contact without the full swing arc and normal swing animation is unchanged', () => {
  const state=pitchState();state.swing={time:1,bunt:true,aim:{x:0,y:0}};
  for(const age of [0,.08,.20,.30]){
    state.time=1+age;const bunt=samplePlayerMotion(state,'batter');
    assert(Math.abs(bunt.twist)<.001);assert(bunt.batTopGrip>.29);assert(bunt.bat[0]>1.45);
  }
  state.time=1.15;const bunt=samplePlayerMotion(state,'batter');assert(bunt.hipZ<0);
  state.swing.bunt=false;const normal=samplePlayerMotion(state,'batter');
  delete state.swing.bunt;assert.deepEqual(samplePlayerMotion(state,'batter'),normal);
  assert(normal.twist>.3);assert.equal(normal.batTopGrip,.145);
  state.swing.bunt=true;state.time=1.73;const recovered=samplePlayerMotion(state,'batter');
  assert.equal(recovered.batTopGrip,.145);assert.equal(recovered.batHeight,.42);assert.equal(recovered.batReach,.27);
});

test('pitchout catcher responds to the visible arrival without revealing its target early', () => {
  const state=pitchState();state.pitch.type='pitchout';state.pitch.target={x:1.45,y:1.6,z:0};
  const waiting=samplePlayerMotion(state,'catcher');state.pitch.type='fastball';
  assert.deepEqual(samplePlayerMotion(state,'catcher'),waiting);
  state.pitch.type='pitchout';state.ball={...state.ball,x:1.2,y:1.5,z:1,visible:true};
  const before=JSON.stringify(state),receive=samplePlayerMotion(state,'catcher');
  assert(receive.hipY>waiting.hipY+.3);assert(receive.hipX<-.3);
  assert.equal(JSON.stringify(state),before);
  state.pitch.target={x:-1.45,y:.2,z:0};assert.deepEqual(samplePlayerMotion(state,'catcher'),receive);
  state.ball.visible=false;assert.equal(samplePlayerMotion(state,'catcher').hipX,0);
});

test('hit-by-pitch presentation keeps the struck batter through the result and starts at impact', () => {
  const renderer=scene(),state=pitchState(),struck={...getRoster(0).lineup[0],hand:'R'};
  state.pitch.batter=struck;state.pitch.hitByPitch={at:1.4,point:{x:-.82,y:1.1,z:-.04},hand:'R',playerId:struck.id};
  state.batterIndex[0]=1;state.phase='result';state.pitch.resolved=true;state.time=1.39;
  renderer.render(state,1/60,{});assert.equal(renderer.bodyImpact.visible,false);assert.equal(presentationBatter(state).id,struck.id);
  state.time=1.55;renderer.render(state,1/60,{});assert.equal(renderer.bodyImpact.visible,true);
  assert.equal(renderer.batter.number,struck.number);assert.equal(renderer.batter.hand,'R');
  assert(samplePlayerMotion(state,'batter',{actor:struck}).hipZ<-.10);
  state.phase='ready';state.pitch=null;renderer.render(state,1/60,{});
  assert.equal(renderer.batter.number,getRoster(0).lineup[1].number);assert.equal(renderer.batter.hand,'L');
  assert.equal(renderer.bodyImpact.visible,false);
});

test('compatibility renderer shares left-handed body placement and release contact', () => {
  const renderer=new CompatibilityRenderer(canvas()),state=pitchState(),lefty=getRoster(0).lineup[1];
  state.pitch.hand='L';state.pitch.delivery='sidearm';state.pitch.windupDuration=DELIVERIES.sidearm.duration;
  state.pitch.start={...DELIVERIES.sidearm.start,x:-DELIVERIES.sidearm.start.x};state.pitch.batter={...lefty,hand:'L'};
  const captured=[],person=renderer.person.bind(renderer);
  renderer.person=(actor,s,home,role,facing)=>{const hands=person(actor,s,home,role,facing);captured.push({actor,role,facing,hands});return hands;};
  renderer.render(state,1/60,{batting:true});
  const batter=captured.find(p=>p.role==='batter'),pitcher=captured.find(p=>p.role==='pitcher');
  assert.equal(batter.actor.x,1.02);assert.equal(batter.facing,Math.PI/2);assert.equal(batter.actor.number,lefty.number);
  assert.equal(pitcher.hands.throwingHand,'left');assert.equal(pitcher.hands.gloveHand,'right');assert.deepEqual(pitcher.hands.left,state.pitch.start);
});

test('pitching reticle can reach the batter while batting aim keeps its original range', () => {
  const renderer=scene(),state=pitchState();
  renderer.render(state,1/60,{batting:false,aim:{x:1,y:0}});assert.equal(renderer.aimRing.position.x,-PITCH_AIM_AREA.x);
  renderer.render(state,1/60,{batting:true,aim:{x:1,y:0}});assert.equal(renderer.aimRing.position.x,-AIM_AREA.x);
  assert(PITCH_AIM_AREA.x>1.02);assert.equal(AIM_AREA.x,.65);
});


test('Fenway wall inner faces align with mirrored simulation segments and their exact heights', () => {
  const renderer=scene();renderer.setPark('fenway');renderer.scene.updateMatrixWorld(true);
  const segments=getWallSegments('fenway');assert.equal(renderer.wallMeshes.length,segments.length);
  for(const [i,wall] of renderer.wallMeshes.entries()){
    const data=segments[i],corners=[-.5,.5].map(x=>new THREE.Vector3(x,-.5,.5).applyMatrix4(wall.matrixWorld));
    const wanted=[new THREE.Vector3(-data.a.x,0,data.a.z),new THREE.Vector3(-data.b.x,0,data.b.z)];
    for(const point of wanted)assert(corners.some(p=>p.distanceTo(point)<1e-8),`wall ${data.zone} misses its authoritative face`);
    assert.equal(wall.scale.y,data.height);
  }
  assert(renderer.wallMeshes[0].scale.y>11);assert(renderer.wallMeshes.at(-1).scale.y<1);
  renderer.scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
});

test('switching parks releases static geometry and textures without rebuilding the players', () => {
  const renderer=scene();renderer.parkId='harbor';renderer.buildParkScene();
  const batter=renderer.batter,oldPark=renderer.parkGroup,oldBoard=renderer.board.texture;
  let geometryDisposals=0,textureDisposals=0,sharedDisposals=0;
  const owned=new Set();oldPark.traverse(o=>{if(o.geometry&&!Object.values(renderer.geometries).includes(o.geometry))owned.add(o.geometry);});
  for(const geometry of owned)geometry.addEventListener('dispose',()=>geometryDisposals++);
  oldBoard.addEventListener('dispose',()=>textureDisposals++);renderer.geometries.box.addEventListener('dispose',()=>sharedDisposals++);
  assert.equal(renderer.setPark('fenway'),true);assert.equal(oldPark.parent,null);assert.equal(renderer.batter,batter);assert.equal(batter.group.parent,renderer.scene);
  assert.equal(geometryDisposals,owned.size);assert.equal(textureDisposals,1);assert.equal(sharedDisposals,0);
  const fenwayGroup=renderer.parkGroup,count=renderer.scene.children.length;
  assert.equal(renderer.setPark('fenway'),false);assert.equal(renderer.parkGroup,fenwayGroup);
  renderer.setPark('harbor');assert.equal(fenwayGroup.parent,null);assert.equal(renderer.scene.children.length,count);assert.equal(renderer.batter,batter);
});

test('compatibility park walls use simulation coordinates and keep the selected venue in menu previews', () => {
  const renderer=new CompatibilityRenderer(canvas());renderer.setPark('fenway');
  const surfaces=renderer.wallSurfaces,segments=getWallSegments('fenway');assert.equal(surfaces.length,segments.length);
  for(const [i,surface] of surfaces.entries()){
    assert.deepEqual(surface.points[0],{x:segments[i].a.x,y:0,z:segments[i].a.z});
    assert.deepEqual(surface.points[2],{x:segments[i].b.x,y:segments[i].height,z:segments[i].b.z});
  }
  assert.equal(renderer.setPark('fenway'),false);assert.equal(renderer.wallSurfaces,surfaces);
  renderer.render(null,1/60,{menu:true});assert.equal(renderer.parkId,'fenway');
  const fenwayFaceCount=renderer.static.length;renderer.setPark('harbor');renderer.setPark('fenway');assert.equal(renderer.static.length,fenwayFaceCount);
});


function moundState() {
  const game = new BaseballGame({ mode: 'practice', scenario: 'mound', humanSides: [0, 1], seed: 2003 });
  assert.equal(game.command({ type: 'chargeMound', side: 0 }), true);
  return game.state;
}

test('mound staging moves the struck player to the mound, keeps original identities and never changes the simulation', () => {
  const state=moundState(),before=JSON.stringify(state),start=presentationBrawl(state);
  assert.equal(start.fighters[0].z,-.04); assert.equal(start.fighters[0].id,state.brawl.batter.id);
  assert.equal(start.fighters[1].id,state.brawl.pitcher.id); assert.equal(JSON.stringify(state),before);
  state.time=.75;const middle=presentationBrawl(state);assert(middle.fighters[0].z>5&&middle.fighters[0].z<15);
  state.time=1.5;state.brawl.stage='fight';state.brawl.stageStartedAt=1.5;
  const fight=presentationBrawl(state);assert.equal(fight.fighters[0].z,18.1);assert.equal(fight.fighters[1].z,18.1);
  assert.equal(fight.fighters[0].displayFacing,-Math.PI/2);assert.equal(fight.fighters[1].displayFacing,Math.PI/2);
  state.phase='result';state.brawl.stage='done';state.time=14;
  const done=presentationBrawl(state);assert.equal(done.separate,1);assert(done.fighters[0].x<-1.4);assert(done.fighters[1].x>1.4);
  assert.equal(presentationBatter(state).id,state.brawl.batter.id);
});

test('fight poses distinguish jabs, guards, dodges and impacts while removing the bat', () => {
  const state=moundState();state.time=2;state.brawl.stage='fight';state.brawl.stageStartedAt=1.5;
  const actor=presentationBrawl(state).fighters[0],fighter=state.brawl.fighters[0],poses=[];
  for(const action of ['idle','jab','guard','dodge']){
    Object.assign(fighter,{action,actionStartedAt:1.72,actionUntil:2.22,impactAt:2});
    const pose=samplePlayerMotion(state,'batter',{actor});assert.equal(pose.batVisible,false);
    poses.push([pose.rightArm,pose.rightElbow,pose.hipY,pose.roll].map(n=>n.toFixed(3)).join('/'));
    for(const value of Object.values(pose))if(typeof value==='number')assert(Number.isFinite(value));
  }
  assert.equal(new Set(poses).size,4);
  // A balance update can lengthen telegraph/dodge time without desynchronizing the pose.
  Object.assign(fighter,{action:'jab',actionStartedAt:1.72,impactAt:2.14,actionUntil:2.38});state.time=2.14;
  assert.equal(samplePlayerMotion(state,'batter',{actor}).rightArm,-1.53);
  Object.assign(fighter,{action:'dodge',actionStartedAt:1.72,actionUntil:2.22});state.time=1.97;
  assert.equal(samplePlayerMotion(state,'batter',{actor}).hipX,.25);
  state.time=2;fighter.action='idle';fighter.hitAt=1.8;const recoil=samplePlayerMotion(state,'batter',{actor});
  assert(recoil.lean<-.10);assert(recoil.hipZ<-.10);
});

test('both renderers stage the same fight without a live ball, duplicate hitter or batting guides', () => {
  const renderer=scene(),software=new CompatibilityRenderer(canvas()),state=moundState();
  state.time=2;state.brawl.stage='fight';state.brawl.stageStartedAt=1.5;
  const staged=presentationBrawl(state),captured=[],person=software.person.bind(software);
  software.person=(actor,s,home,role,facing)=>{captured.push({actor,role,facing});return person(actor,s,home,role,facing);};
  renderer.render(state,1/60,{});software.render(state,1/60,{});
  assert.equal(renderer.batter.batPivot.visible,false);assert.equal(renderer.ball.visible,false);
  assert.equal(renderer.zone.visible,false);assert.equal(renderer.aimRing.visible,false);assert.equal(renderer.runnerSelection.visible,false);
  assert.equal(renderer.batter.group.position.x,-staged.fighters[0].x);assert.equal(renderer.models.get('P').group.position.x,-staged.fighters[1].x);
  assert.equal(renderer.runnerModels[0].group.visible,false);
  const hitters=captured.filter(p=>p.role==='batter');assert.equal(hitters.length,1);assert.equal(hitters[0].actor.x,staged.fighters[0].x);
  assert(!captured.some(p=>p.role==='runner'&&p.actor.playerId===state.brawl.batter.id));
  assert(captured.some(p=>p.role==='umpire'));assert.equal(renderer.umpire.group.visible,true);
  renderer.scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
});

test('fight camera frames both players at portrait and landscape sizes and clears when baseball resumes', () => {
  const state=moundState();state.time=2;state.brawl.stage='fight';state.brawl.stageStartedAt=1.5;
  for(const [width,height] of [[430,932],[932,430]]){
    const renderer=scene();renderer.canvas.clientWidth=width;renderer.canvas.clientHeight=height;
    renderer.width=width;renderer.height=height;renderer.camera.aspect=width/height;renderer.camera.updateProjectionMatrix();
    renderer.render(state,1/60,{});
    for(const actor of presentationBrawl(state).fighters)for(const y of [.1,1.8]){
      const point=renderer.project(actor.x,y,actor.z);
      assert(point.visible);assert(point.x>width*.1&&point.x<width*.9);assert(point.y>height*.15&&point.y<height*.83);
    }
    assert(Object.values(brawlCamera(state,width<height).eye).every(Number.isFinite));
    const old=state.brawl;state.brawl=null;state.phase='ready';renderer.render(state,1/60,{});
    assert.equal(renderer.batter.batPivot.visible,true);assert.equal(renderer.umpire.group.visible,false);
    assert.equal(renderer.zone.visible,true);assert.equal(presentationBrawl(state),null);
    state.brawl=old;state.phase='brawl';
  }
});


test('long-game dead-ball return uses one shared visual arc without mutating the authority',()=>{
  const game=new BaseballGame({innings:6,humanSides:[0,1]}),state=game.state,renderer=scene(),software=new CompatibilityRenderer(canvas());
  Object.assign(state,{phase:'ready',time:.55,pitch:null,cadence:{kind:'reset',startedAt:0,resetUntil:1.15,routineAt:1.15,routineUntil:2,setAt:2,readyAt:3,routine:'settle'}});
  state.ball.visible=false;
  const original=JSON.stringify(state),toss=presentationBallReturn(state);assert(toss&&toss.y>2);
  renderer.render(state,1/60,{});
  assert.equal(renderer.ball.visible,true);assert(renderer.ball.position.distanceTo(new THREE.Vector3(-toss.x,toss.y,toss.z))<1e-10);
  assert.equal(renderer.models.get('P').heldBall.visible,false,'pitcher must not hold a duplicate ball during the return');
  let matched=false;const project=software.project.bind(software);
  software.project=(x,y,z)=>{if(Math.abs(x-toss.x)+Math.abs(y-toss.y)+Math.abs(z-toss.z)<1e-9)matched=true;return project(x,y,z);};
  software.render(state,1/60,{});assert(matched,'compatibility must draw the same arc');
  assert.equal(JSON.stringify(state),original);
  for(const kind of ['timeout','walkup'])assert.equal(presentationBallReturn({...state,cadence:{...state.cadence,kind}}),null);
  for(const phase of ['windup','pitch','live','result'])assert.equal(presentationBallReturn({...state,phase}),null);
  assert.equal(presentationBallReturn({...state,options:{...state.options,innings:3}}),null);
  assert.equal(presentationBallReturn({...state,time:1.15}),null);
  renderer.render({...state,options:{...state.options,innings:3}},1/60,{});assert.equal(renderer.ball.visible,false);
});

test('pitcher ready feet and shadow sit on the mound rather than in its geometry',()=>{
  const renderer=scene(),state=new BaseballGame({innings:6}).state;state.time=1.2;
  renderer.render(state,1/60,{});
  const model=renderer.models.get('P');model.group.updateMatrixWorld(true);
  const left=new THREE.Box3().setFromObject(model.leftShin),right=new THREE.Box3().setFromObject(model.rightShin);
  const sole=Math.min(left.min.y,right.min.y);
  assert(sole>.18&&sole<.26,`pitcher sole at ${sole} misses the .21m mound`);
  assert(Math.abs(model.shadow.getWorldPosition(new THREE.Vector3()).y-.228)<1e-10);
});
