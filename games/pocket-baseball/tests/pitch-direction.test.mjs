import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three.module.js';
import { BaseballGame, PITCHES, DELIVERIES, pitchPosition } from '../public/engine.mjs';
import { pitcherMovement } from '../public/pitch-flight.mjs';
import { BallparkRenderer } from '../public/renderer.mjs';
import { CompatibilityRenderer } from '../public/fallback-renderer.mjs';

function projections(portrait) {
  const width=portrait?430:1280,height=portrait?932:720;
  const eye={x:0,y:portrait?3.5:2.9,z:portrait?-7.6:-6.8},look={x:0,y:1.6,z:16};
  const webgl=Object.create(BallparkRenderer.prototype);
  Object.assign(webgl,{width,height,scratch:new THREE.Vector3(),camera:new THREE.PerspectiveCamera(51,width/height,.075,700)});
  webgl.camera.position.set(eye.x,eye.y,eye.z);webgl.camera.lookAt(look.x,look.y,look.z);webgl.camera.updateMatrixWorld(true);
  const software=Object.create(CompatibilityRenderer.prototype);
  Object.assign(software,{width,height,eye,look,fov:51});software.cameraBasis();
  return [webgl,software];
}

function delivery(type,hand,slot='classic') {
  const game=new BaseballGame({seed:212,humanSides:[0,1]});
  const person={...game.activePitcher,throws:hand,hand,delivery:slot};
  Object.defineProperty(game,'activePitcher',{value:person});
  game._startPitch(type,{x:0,y:1.2,z:0},1);
  return game.state.pitch;
}

test('both renderers show righty glove-side pitches moving right and arm-side pitches moving left; lefties mirror', () => {
  const directions={slider:1,sweeper:1,curveball:1,slurve:1,cutter:1,knuckleCurve:1,gyroSlider:1,twelveSix:1,
    twoSeam:-1,sinker:-1,changeup:-1,screwball:-1,circleChange:-1,forkball:-1,vulcanChange:-1,palmball:-1,splinker:-1};
  for(const portrait of [false,true]) for(const renderer of projections(portrait)) {
    assert(renderer.project(1,1,0).x>renderer.project(-1,1,0).x,'First-base side is screen right in the batting camera');
    for(const hand of ['R','L']) for(const slot of Object.keys(DELIVERIES)) for(const [type,rightyDirection] of Object.entries(directions)) {
      const pitch=delivery(type,hand,slot),expected=rightyDirection*(hand==='L'?-1:1);
      for(const progress of [.6,.85,1]) {
        const ball=pitchPosition(pitch,pitch.releaseAt+pitch.duration*progress);
        const aimLineX=pitch.start.x+(pitch.aimTarget.x-pitch.start.x)*progress;
        // Hold height/depth equal to isolate the visible horizontal movement.
        const moved=renderer.project(ball.x,ball.y,ball.z),line=renderer.project(aimLineX,ball.y,ball.z);
        assert.equal(Math.sign(moved.x-line.x),expected,`${renderer.constructor.name} ${hand} ${slot} ${type} ${progress}`);
      }
    }
  }
});

test('arm slot and pitcher identity vary movement while preserving direction, downward break, and reproducibility', () => {
  for(const type of ['slider','sweeper','twoSeam','sinker','curveball','changeup','circleChange','knuckleCurve','gyroSlider','forkball','twelveSix','vulcanChange','palmball','splinker']) {
    const values=new Set();
    for(const slot of Object.keys(DELIVERIES)) for(const playerId of ['harbor-balanced','foundry-balanced','backyard-kenny-kawaguchi']) {
      const person={delivery:slot,playerId,throws:'R'},a=pitcherMovement(PITCHES[type],person),b=pitcherMovement(PITCHES[type],{...person,throws:'L'});
      assert.deepEqual(a,pitcherMovement(PITCHES[type],person));
      assert.equal(a.breakX,-b.breakX);assert.equal(a.breakY,b.breakY);
      assert.equal(Math.sign(a.breakX),Math.sign(PITCHES[type].breakX));assert(a.breakY>0);
      assert(Math.abs(a.breakX/PITCHES[type].breakX)>.85&&Math.abs(a.breakX/PITCHES[type].breakX)<1.3);
      assert(a.breakY/PITCHES[type].breakY>.6&&a.breakY/PITCHES[type].breakY<1.2);
      values.add(`${a.breakX}:${a.breakY}`);
    }
    assert(values.size>=12,`${type} should not have one identical movement shape for the entire staff`);
  }
});

test('CPU aiming compensates for the same individual movement used by delivery', () => {
  for(const hand of ['R','L']) for(const slot of ['classic','sidearm','submarine']) for(const type of ['twoSeam','sweeper','curveball']) {
    const game=new BaseballGame({seed:103,mode:'practice',humanSides:[0]});
    const person={...game.activePitcher,id:'fixture',throws:hand,hand,delivery:slot,pitches:[type],weights:{[type]:1}};
    Object.defineProperty(game,'activePitcher',{value:person});game._cpuPitch();
    const p=game.state.pitch,expected=pitcherMovement(PITCHES[type],person),scale=.55+p.quality*.45;
    assert(Math.abs(p.breakX-expected.breakX*scale)<1e-12);
    assert(Math.abs(p.breakY-expected.breakY*scale)<1e-12);
    assert(Math.abs(p.target.x)<.25&&p.target.y>.6&&p.target.y<1.4,`${hand} ${slot} ${type} must still be aimed toward the plate`);
  }
});
