import test from 'node:test';
import assert from 'node:assert/strict';
import {segmentCylinderHit,segmentSphereHit} from '../dist/physics.mjs';
const c={x:0,z:0,r:2,height:6};
test('cover blocks a direct projectile while objects behind it do not',()=>{
  assert.equal(segmentCylinderHit({x:-5,y:2,z:0},{x:5,y:2,z:0},c,0,0),.3);
  assert.equal(segmentCylinderHit({x:5,y:2,z:0},{x:10,y:2,z:0},c,0,0),1);
  assert.equal(segmentCylinderHit({x:-10,y:2,z:0},{x:-5,y:2,z:0},c,0,0),1);
});
test('airborne shots clear roofs and descending attacks hit the solid top',()=>{
  assert.equal(segmentCylinderHit({x:-5,y:8,z:0},{x:5,y:8,z:0},c,0,0),1);
  assert.equal(segmentCylinderHit({x:0,y:10,z:0},{x:0,y:0,z:0},c,0,0),.4);
  assert.equal(segmentCylinderHit({x:0,y:-2,z:0},{x:0,y:-5,z:0},c,0,0),1);
});
test('an origin inside a solid is blocked but a tangential miss stays clear',()=>{
  assert.equal(segmentCylinderHit({x:0,y:2,z:0},{x:5,y:2,z:0},c,0,0),0);
  assert.equal(segmentCylinderHit({x:-5,y:2,z:3},{x:5,y:2,z:3},c,0,0),1);
});

test('swept target contacts distinguish a target before cover from one behind it',()=>{
  const from={x:0,y:1,z:0},to={x:20,y:1,z:0};
  const wall=segmentCylinderHit(from,to,{x:10,z:0,r:1,height:4},0,0);
  const near=segmentSphereHit(from,to,{x:5,y:1,z:0},1);
  const far=segmentSphereHit(from,to,{x:15,y:1,z:0},1);
  assert.equal(near,.2);assert.equal(wall,.45);assert.equal(far,.7);
  assert.ok(near<wall&&wall<far);
  assert.equal(segmentSphereHit(from,to,{x:-5,y:1,z:0},1),1);
  assert.equal(segmentSphereHit(from,to,{x:25,y:1,z:0},1),1);
});

test('sphere sweep handles inside, stationary, and vertical contact without NaN',()=>{
  const center={x:0,y:2,z:0};
  assert.equal(segmentSphereHit(center,{x:10,y:2,z:0},center,1),0);
  assert.equal(segmentSphereHit(center,center,center,1),0);
  assert.equal(segmentSphereHit({x:2,y:2,z:0},{x:2,y:2,z:0},center,1),1);
  assert.equal(segmentSphereHit({x:0,y:8,z:0},{x:0,y:-2,z:0},center,1),.5);
  assert.equal(segmentSphereHit({x:1,y:2,z:0},{x:3,y:2,z:0},center,1),0);
});

test('sphere tangency and point contact are finite while near misses stay clear',()=>{
  const center={x:0,y:0,z:0};
  assert.equal(segmentSphereHit({x:-5,y:1,z:0},{x:5,y:1,z:0},center,1),.5);
  assert.equal(segmentSphereHit({x:-5,y:1.001,z:0},{x:5,y:1.001,z:0},center,1),1);
  assert.equal(segmentSphereHit({x:-5,y:0,z:0},{x:5,y:0,z:0},center,0),.5);
  assert.equal(segmentSphereHit({x:-2,y:0,z:0},{x:-1,y:0,z:0},center,1),1);
  assert.equal(segmentSphereHit({x:NaN,y:0,z:0},{x:5,y:0,z:0},center,1),1);
  assert.equal(segmentSphereHit({x:-5,y:0,z:0},{x:5,y:0,z:0},center,-1),1);
  const close=segmentSphereHit({x:1.0000001,y:0,z:0},{x:0,y:0,z:0},center,1);
  assert.ok(Number.isFinite(close)&&close>0&&close<.000001);
});
