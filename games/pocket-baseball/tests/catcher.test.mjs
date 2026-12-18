import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BallparkRenderer, samplePlayerMotion } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';
import { catcherSlot, pastCatcher } from '../public/catcher.mjs';

const actor = hand => ({id:'C',throws:hand,number:2,appearance:{height:1,build:1}});
const sample = (x,y,z) => ({phase:'pitch',time:2,pitch:{contactAt:1.98,type:'fastball'},ball:{visible:true,x,y,z}});

test('catcher sets off the plate, then tracks only the observed pitch on either throwing side',()=>{
  for (const hand of ['R','L']){
    const player=actor(hand),state=sample(.26,1.15,8);
    const motion=()=>samplePlayerMotion(state,'catcher',{actor:player});
    const set=motion();
    assert(Math.abs(catcherSlot(player))>.3);
    assert(set.pocket.y<.6);
    state.pitch.target={x:1.5,y:1.85,z:0};
    assert.deepEqual(motion(),set);
    state.ball.visible=false;state.ball.z=1;
    assert.deepEqual(motion(),set);
    Object.assign(state.ball,{visible:true,z:-1});
    const before=JSON.stringify(state),receive=motion();
    assert(Math.abs(receive.pocket.x-.26)<1e-9&&Math.abs(receive.pocket.y-1.15)<1e-9);
    assert.equal(JSON.stringify(state),before);
    state.ball.y=.19;
    assert(motion().hipY<receive.hipY&&motion().lean>receive.lean,'the receiver should block a low pitch');
    state.phase='live';
    assert.equal(motion().pocket,undefined,'a live tag must have full control of the glove');
  }
});

test('a taken pitch remains visible to the mitt, then disappears through the input grace period',()=>{
  const state=sample(.18,.9,-1.7);
  assert.equal(pastCatcher(state),false);
  state.ball.z=-1.9;
  assert.equal(pastCatcher(state),true);
  state.phase='result';state.pitch.resolved=true;
  assert.equal(pastCatcher(state),true);
  state.phase='live';state.play={stage:'held',fielder:'C'};
  assert.equal(pastCatcher(state),false);
});

test('the 3D and compatibility gloves reach matching field points without moving the ball',()=>{
  const ctx=new Proxy({}, {get:(t,k)=>k==='createRadialGradient'||k==='createLinearGradient'?()=>({addColorStop(){}}):t[k]??(()=>{})});
  const canvas=()=>({width:1,height:1,clientWidth:430,clientHeight:932,getContext:()=>ctx});
  globalThis.document={createElement:canvas};
  const software=new CompatibilityRenderer(canvas());
  software.eye={x:0,y:3.5,z:-7.6};software.look={x:0,y:1.6,z:16};software.cameraBasis();
  const renderer=Object.assign(Object.create(BallparkRenderer.prototype),{
    scene:new THREE.Scene(),materials:new Map(),geometries:{
      box:new THREE.BoxGeometry(),sphere:new THREE.SphereGeometry(1,10,8),
      cylinder:new THREE.CylinderGeometry(1,1,1,8),plane:new THREE.PlaneGeometry(),disc:new THREE.CircleGeometry(1,24)
    }
  });
  for(const hand of ['L','R']){
    const catcher=actor(hand),x=catcherSlot(catcher);
    const model=renderer.player(false,2,false,'catcher',hand,catcher);
    for(const [ballX,y] of [[-.20,.55],[.21,1.20],[0,.83]]){
      const state=sample(ballX,y,-1.75),before=JSON.stringify(state);
      renderer.pose(model,-x,-2.1,state,{role:'catcher',actor:catcher});
      const glove=model[model.gloveSide+'Hand'].getWorldPosition(new THREE.Vector3());
      const hands=software.person({...catcher,x,z:-2.1},state,false,'catcher',0),mitt=hands[hands.gloveHand];
      assert(Math.hypot(glove.x+ballX,glove.y-y,glove.z+1.8)<.01);
      assert(Math.hypot(glove.x+mitt.x,glove.y-mitt.y,glove.z-mitt.z)<.01);
      assert.equal(JSON.stringify(state),before);
    }
    renderer.pose(model,0,0,{phase:'live',time:3},{role:'catcher',actor:catcher});
    assert(model[model.gloveSide+'Hand'].quaternion.equals(new THREE.Quaternion()));
  }
});
