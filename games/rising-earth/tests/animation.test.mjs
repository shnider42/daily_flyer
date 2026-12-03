import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createActor} from '../dist/actors.mjs';

const boneNames=['rig','head','torso','arm-left','arm-right','forearm-left','forearm-right','leg-left','leg-right','shin-left','shin-right'];
const bone=(actor,name)=>actor.group.getObjectByName(`bone:${name}`);
const rotations=actor=>boneNames.flatMap(name=>bone(actor,name).rotation.toArray().slice(0,3));
const largestDifference=(a,b)=>Math.max(...a.map((value,i)=>Math.abs(value-b[i])));

function advance(actor,seconds,hz,state={}) {
  const steps=Math.round(seconds*hz);
  for(let i=1;i<=steps;i++)actor.update(seconds/steps,{time:i*seconds/steps,...state});
}
function attackAt(phase,combo=1,attackKind='melee') {
  const actor=createActor('hero'),duration=attackKind==='disc'?.8:.46;
  const steps=Math.max(1,Math.ceil(phase*duration*120));
  for(let i=1;i<=steps;i++)actor.update(phase*duration/steps,{time:0,attackActive:true,attacking:phase*i/steps,combo,attackKind});
  actor.group.updateMatrixWorld(true);
  return actor;
}

test('guard, charge, flight and dodge enter and leave without a single-frame pose snap',()=>{
  for(const state of [{blocking:true},{charging:true},{flying:true},{dodging:1}]) {
    const actor=createActor('hero');advance(actor,.6,120);
    const idle=rotations(actor);
    actor.update(.001,{time:.6,...state});
    assert.ok(largestDifference(idle,rotations(actor))<.04,'one millisecond of a new state must not replace the complete pose');
    advance(actor,.4,120,state);
    const active=rotations(actor);
    assert.ok(largestDifference(idle,active)>.10,'the transition must actually reach a distinct pose');
    actor.update(.001,{time:.4});
    assert.ok(largestDifference(active,rotations(actor))<.04,'releasing the action must blend back out');
    actor.dispose();
  }
});

test('locomotion and state transitions remain consistent at 30, 60 and 120 animation updates',()=>{
  for(const state of [{flying:true},{blocking:true},{moving:1,moveSpeed:9},{moving:.55,moveSpeed:3.5}]) {
    const poses=[];
    for(const hz of [30,60,120]) {
      const actor=createActor('hero');advance(actor,1,hz,state);poses.push(rotations(actor));actor.dispose();
    }
    assert.ok(largestDifference(poses[0],poses[2])<.04,`30/120 Hz differ by more than 2.3 degrees for ${JSON.stringify(state)}`);
    assert.ok(largestDifference(poses[1],poses[2])<.04);
  }
});

test('the melee combo visibly alternates hands and finishes with a kick at impact',()=>{
  const jab=attackAt(.39,1),cross=attackAt(.39,2),kick=attackAt(.39,3);
  assert.ok(bone(jab,'arm-left').rotation.x<bone(jab,'arm-right').rotation.x-.5,'first hit should extend the left arm');
  assert.ok(bone(cross,'arm-right').rotation.x<bone(cross,'arm-left').rotation.x-.5,'second hit should extend the right arm');
  assert.ok(bone(kick,'leg-right').rotation.x<-1.3,'finisher leg must be extended by the live impact phase');
  const recovered=attackAt(1,3);
  assert.ok(Math.abs(bone(recovered,'leg-right').rotation.x)<.15,'finisher recovers before the next action');
  for(const actor of [jab,cross,kick,recovered])actor.dispose();
});

test('Destructo Disc has an overhead preparation followed by a forward throwing pose',()=>{
  const held=attackAt(.5,1,'disc'),released=attackAt(.83,1,'disc');
  const handTip=actor=>bone(actor,'forearm-right').localToWorld(new THREE.Vector3(0,-.32,.045));
  const head=bone(held,'head').getWorldPosition(new THREE.Vector3());
  assert.ok(handTip(held).y>head.y+.15,'disc hand should rise above the head');
  assert.ok(handTip(released).z>handTip(held).z+.35,'throw should sweep forward from the overhead pose');
  assert.ok(handTip(released).y<handTip(held).y-.25,'arm should follow through the release');
  held.dispose();released.dispose();
});

test('Krillin is an intentional shorter articulated fighter and all new poses stay finite',()=>{
  const krillin=createActor('krillin'),hero=createActor('hero');
  assert.equal(krillin.group.name,'actor:krillin');
  assert.ok(krillin.height<hero.height*.8);
  for(const kind of ['krillin','hero','saibaman','piccolo','kingkai']) {
    const actor=kind==='krillin'?krillin:kind==='hero'?hero:createActor(kind);
    for(const state of [
      {moving:1,moveSpeed:15,flying:true,verticalSpeed:18},
      {moving:.8,dodging:1},
      {attackActive:true,attacking:.4,combo:3},
      {attackActive:true,attacking:.45,attackKind:'disc'},
      {attackActive:true,attacking:.8,attackKind:'beam'},
      {dead:true,hurt:.8},
    ]) {
      actor.update(1/60,{time:1,...state});actor.group.updateMatrixWorld(true);
      actor.group.traverse(object=>assert.ok(object.matrixWorld.elements.every(Number.isFinite),`${kind} has an invalid animated transform`));
    }
    actor.update(Number.NaN,{time:Number.NaN,moving:Number.NaN,verticalSpeed:Number.NaN});
    actor.group.updateMatrixWorld(true);
    actor.group.traverse(object=>assert.ok(object.matrixWorld.elements.every(Number.isFinite)));
    actor.dispose();
  }
});
