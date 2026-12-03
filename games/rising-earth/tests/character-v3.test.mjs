import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {createActor} from '../dist/actors.mjs';

const mentors=['bulma','roshi','krillin','piccolo','dende','elder','kingkai'];
function resources(actor){
  const geometries=new Set(),materials=new Set(),meshes=[];
  actor.group.traverse(object=>{if(!object.isMesh)return;meshes.push(object);geometries.add(object.geometry);for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);});
  return {geometries,materials,meshes};
}
function animate(actor,state={},seconds=1,hz=60){for(let i=1;i<=Math.round(seconds*hz);i++)actor.update(1/hz,{time:i/hz,...state});actor.group.updateMatrixWorld(true);}
const bone=(actor,name)=>actor.group.getObjectByName(`bone:${name}`);

test('Bulma resolves to a dedicated Capsule field model with bob hair and a working radar',()=>{
  const actor=createActor('bulma',{outfit:'wanderer'});animate(actor);
  assert.equal(actor.group.name,'actor:bulma');
  const hair=actor.group.getObjectByName('feature:bulma-bob'),radar=actor.group.getObjectByName('prop:dragon-radar');
  assert.ok(hair&&radar&&actor.group.getObjectByName('outfit:capsule-vest'));
  const colors=new Set([...resources(actor).materials].map(m=>m.color?.getHex()));
  assert.ok(colors.has(0x37b9ae),'hair must have its dedicated teal material');
  assert.ok(colors.has(0xe4bd4f),'field vest must keep its mustard palette');
  assert.ok(!colors.has(0xf17827)&&!colors.has(0x7b5192),'Bulma must not inherit a Turtle gi or generic wanderer outfit');
  const radarPosition=radar.getWorldPosition(new THREE.Vector3());
  assert.ok(radarPosition.y>actor.height*.55&&radarPosition.z>.25,'idle pose must actually hold the radar up to read');
  let lowest=Infinity,highest=-Infinity,outward=0,samples=0;
  hair.traverse(object=>{if(!object.isMesh||object.material.color.getHex()!==0x37b9ae)return;
    const position=object.geometry.attributes.position,normal=object.geometry.attributes.normal;
    for(let i=0;i<position.count;i++){
      lowest=Math.min(lowest,position.getY(i));highest=Math.max(highest,position.getY(i));
      if(position.getY(i)<-.19){outward+=position.getX(i)*normal.getX(i)+(position.getZ(i)+.025)*normal.getZ(i);samples++;}
    }
  });
  assert.ok(highest-lowest<.7&&highest<.4,'bob silhouette should stay rounded at the jaw, without fighter spikes');
  assert.ok(samples>0&&outward/samples>0,'side/back hair faces must point outward so they render from outside');
  actor.dispose();
});

test('mentors retain distinct proportions, authored props and complete combat-compatible rigs',()=>{
  const actors=Object.fromEntries(mentors.map(kind=>[kind,createActor(kind)])),hero=createActor('hero');
  assert.ok(actors.krillin.height<hero.height*.8);
  assert.ok(actors.dende.height<actors.bulma.height*.8);
  assert.ok(actors.piccolo.height>hero.height);
  assert.ok(actors.elder.group.getObjectByName('bone:rig').scale.x>1.2,'Elder should have a broader silhouette than a scaled Dende');
  assert.ok(actors.roshi.group.getObjectByName('prop:roshi-staff'));
  assert.ok(actors.kingkai.group.getObjectByName('feature:kingkai-emblem'));
  for(const actor of Object.values(actors))for(const name of ['rig','torso','head','arm-left','arm-right','forearm-left','forearm-right','leg-left','leg-right','shin-left','shin-right'])assert.ok(bone(actor,name),`${actor.group.name} is missing ${name}`);
  for(const actor of [...Object.values(actors),hero])actor.dispose();
});

test('talking, head tracking and working poses animate actual joints while combat can override them',()=>{
  const idle=createActor('bulma'),talking=createActor('bulma'),working=createActor('bulma');
  animate(idle);animate(talking,{talking:true,lookYaw:.6,lookPitch:.2});animate(working,{activity:'working'});
  assert.ok(Math.abs(bone(talking,'arm-right').rotation.x-bone(idle,'arm-right').rotation.x)>.2,'dialogue must gesture, not only set metadata');
  assert.ok(bone(talking,'head').rotation.y-bone(idle,'head').rotation.y>.5,'lookYaw should guide the head toward the speaker');
  assert.ok(bone(working,'forearm-right').rotation.x<bone(idle,'forearm-right').rotation.x-.4,'working activity must use the free hand');
  const paused=bone(talking,'arm-right').rotation.x;
  talking.update(.001,{time:1,talking:false});
  assert.ok(Math.abs(bone(talking,'arm-right').rotation.x-paused)<.04,'ending dialogue must blend rather than snap');
  animate(working,{activity:'working',attacking:.39,attackActive:true,combo:2},.2);
  assert.ok(bone(working,'arm-right').rotation.x<-1.4,'combat pose must override the civilian idle layer');
  idle.dispose();talking.dispose();working.dispose();
});

test('bounded blinking and every mentor activity preserve finite transforms',()=>{
  for(const kind of mentors){
    const actor=createActor(kind),eyes=actor.group.getObjectByName('face:eyes');
    let minEye=1,maxEye=0;
    for(let i=0;i<480;i++){
      actor.update(.01,{time:i*.01,talking:true,lookYaw:Math.sin(i*.01)*.7,lookPitch:.3});
      if(eyes){minEye=Math.min(minEye,eyes.scale.y);maxEye=Math.max(maxEye,eyes.scale.y);}
    }
    if(eyes){assert.ok(minEye>=.05&&minEye<.12,`${kind} should blink without inverted geometry`);assert.ok(maxEye>.99);}
    for(const activity of ['idle','working','radar','meditating','healing','relaxed','teaching']){
      actor.update(1/60,{time:6,activity,talking:1,lookYaw:Infinity,lookPitch:Number.NaN});actor.group.updateMatrixWorld(true);
      actor.group.traverse(object=>assert.ok(object.matrixWorld.elements.every(Number.isFinite),`${kind}/${activity}: invalid transform`));
    }
    actor.dispose();
  }
});

test('character detail stays batched and animation does not allocate scene geometry or materials',()=>{
  for(const kind of mentors){
    const actor=createActor(kind),before=resources(actor);
    const triangles=before.meshes.reduce((sum,mesh)=>sum+(mesh.geometry.index?.count||mesh.geometry.attributes.position.count)/3,0);
    assert.ok(before.meshes.length<=46,`${kind} exceeds the bounded per-character draw budget`);
    assert.ok(triangles<12000,`${kind} exceeds the authored geometry budget`);
    animate(actor,{talking:true,activity:'working',lookYaw:.2},2,120);
    const after=resources(actor);
    assert.deepEqual(after.geometries,before.geometries);assert.deepEqual(after.materials,before.materials);
    assert.equal(after.meshes.length,before.meshes.length);
    actor.dispose();
  }
});

test('owned resources dispose once and repeated tinting never changes another actor or leaks clones',()=>{
  for(const kind of ['bulma','raditz']){
    const first=createActor(kind),other=createActor(kind),otherResources=resources(other);
    const untouched=new Map([...otherResources.materials].filter(m=>m.color).map(m=>[m,m.color.getHex()]));
    first.setTint(0xff6677);const firstTint=resources(first).materials;
    first.setTint(0x5599ee);assert.deepEqual(resources(first).materials,firstTint,'repeat tinting must reuse actor-owned material clones');
    for(const [material,color] of untouched)assert.equal(material.color.getHex(),color,'tint leaked into another actor');
    const own=resources(first),counts=new Map();
    for(const item of [...own.geometries,...own.materials]){counts.set(item,0);item.addEventListener('dispose',()=>counts.set(item,counts.get(item)+1));}
    first.dispose();first.dispose();
    for(const [item,count] of counts){const shared=otherResources.geometries.has(item)||otherResources.materials.has(item);assert.equal(count,shared?0:1,'dispose must release each owned resource exactly once and retain shared resources');}
    animate(other,{talking:true});other.group.traverse(object=>assert.ok(object.matrixWorld.elements.every(Number.isFinite)));
    other.dispose();
  }
});
