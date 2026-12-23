// Render-free pose checks for the same component transforms used in both views.
import assert from 'node:assert/strict';
import {Vector3} from '../public/vendor/three.module.js';
import {liveries} from '../public/car.js';
import {createRider,drawRider} from '../public/rider.js';
import {sampleFall} from '../public/ragdoll.js';

const lettering=[];
const paint={fillRect(){},fillText(s){lettering.push(s)}};
globalThis.document={createElement:()=>({getContext:()=>paint})};
const point=(o,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(o.matrix);
for(const livery of liveries){
 const rig=createRider(livery);
 const set=r=>rig.userData.update(r);
 const get=name=>rig.children.filter(o=>o.name===name);
 const feet=get('foot'),wheels=get('wheel'),hands=get('hand');
 const helmet=get('helmet')[0],cranks=get('cranks')[0],bars=get('bars')[0];
 assert.deepEqual(lettering.slice(-2),[livery.team,livery.number]);
 assert(wheels.length===2&&!wheels[0].visible&&!wheels[1].visible);
 assert.equal(wheels[0].geometry,wheels[1].geometry);
 const rest=point(helmet).y;
 assert(rest>1.58&&rest<1.74);
 for(const foot of feet)assert(Math.abs(point(foot,0,-.097,0).y)<1e-5);
 set({mode:'foot',side:3,cycle:Math.PI/2});
 assert(point(feet[0]).y>point(feet[1]).y+.15);
 const ride={mode:'bike',speed:10,cycle:0,wheel:0};
 set(ride);
 const seat=point(helmet).y;
 assert(seat<rest&&wheels.every(w=>w.visible));
 const spoke=point(wheels[1],0,.3),ankle=point(feet[1]);
 set({...ride,wheel:Math.PI*.5,tuck:true});
 assert(point(helmet).y<seat-.14);
 assert(point(wheels[1],0,.3).distanceTo(spoke)>.4);
 assert(point(feet[1]).distanceTo(ankle)<1e-5);
 for(let k=0;k<48;k++){
  const cycle=k*Math.PI/12,sprint=k>=24;
  set({...ride,cycle,wheel:cycle*3.2,lean:Math.sin(cycle)*.7,steer:.73,sprint});
  for(const o of rig.children)assert(o.matrix.elements.every(Number.isFinite));
  for(let i=0;i<2;i++){
   const side=i*2-1;
   const pedal=point(cranks,side*.119,side*.166,0);
   const sole=point(feet[i],0,-.097,-.057);
   assert(sole.distanceTo(pedal)<.005);
   assert(point(hands[i]).distanceTo(point(bars,side*.202,.898,-.559))<1e-5)
  }
 }
 set({mode:'foot'});
 assert(wheels.every(w=>!w.visible));
 rig.userData.dispose();
 assert(!rig.children.length)
}

// Project both close and distant riders without a hardware renderer.
let paths=0;
const ctx={save(){},restore(){},beginPath(){},closePath(){},fill(){},stroke(){paths++},
 lineTo(x,y){assert(Number.isFinite(x+y))},transform(){},drawImage(){},
 createLinearGradient(){return {addColorStop(){}}}};
for(const scale of [15,170]){
 const project=(x,y,z)=>[320+x*scale,300-y*scale,4-z];
 drawRider(ctx,project,liveries[0],{mode:'bike',speed:8,cycle:1,lean:.4});
 assert(paths>10);paths=0
}
console.log('All eight rider kits, footfalls, pedals, steering, tuck and freewheel passed.');

// The model must replay an entire fall directly from a late network snapshot,
// including the free bicycle and bottle. Limb geometry is a unit-height loft.
{
 const rig=createRider(liveries[3]),set=r=>rig.userData.update(r);
 const parts=name=>rig.children.filter(o=>o.name===name);
 const [motor]=parts('battery'),[tire]=parts('wheel'),[frame]=parts('frame');
 const [helmet]=parts('helmet'),[bottle]=parts('bottle');
 const road=tire.geometry;
 set({mode:'bike',electric:true});
 assert(motor.visible&&parts('lamps')[0].visible&&tire.geometry!==road);
 set({mode:'bike'});
 assert(!motor.visible&&tire.geometry===road);
 const matrices=()=>rig.children.filter(o=>o.visible).flatMap(o=>o.matrix.elements);
 const world=(x,y,z)=>[300+x*81,260-y*81,6-z];
 for(let seed=1;seed<=20;seed++){
  const ride=seed%3!==0,speed=seed%2?24:-8;
  const fall={seed,kind:['traffic','wall','bail','slide','bike'][seed%5],
    age:0,speed,lift:2+(seed%6),side:Math.sin(seed)*7,mph:Math.abs(speed)*2.24};
  const r={mode:ride?'bike':'foot',electric:!!(seed%2),speed,cycle:seed*.7,fall};
  let high=0,low=10,apart=0;
  for(let sample=0;sample<=60;sample++){
   fall.age=sample/12;
   set(r);
   const y=point(helmet).y;
   high=Math.max(high,y);low=Math.min(low,y);
   assert(y>=.149&&y<5.1);
   assert(frame.visible===ride&&bottle.visible===ride);
   assert(matrices().every(Number.isFinite));
   for(const [name,length] of [['thigh',.44],['shin',.441],['sleeve',.313],['forearm',.342]]){
    for(const part of parts(name)){
     const len=point(part).distanceTo(point(part,0,1));
     assert(Math.abs(len-length)<.052,name+' stretched to '+len)
    }
   }
   if(ride){
    const ctr=point(frame,0,.49,0);
    apart=Math.max(apart,ctr.distanceTo(point(helmet)));
    if(fall.age===.5&&speed>16)assert(point(bottle,0,.487,-.073).distanceTo(point(frame,0,.487,-.073))>.18);
    assert(ctr.y>=.02&&ctr.y<4)
   }
   if(sample===6||sample===54)drawRider(ctx,world,liveries[3],r)
  }
  assert(high-low>.9&&point(helmet).y<.4);
  if(ride)assert(apart>1.1);
  const settled=matrices();
  fall.age=9;set(r);assert.deepEqual(matrices(),settled);
  // Replay with a seek instead of receiving regular frames.
  fall.age=0;set(r);fall.age=5;set(r);assert.deepEqual(matrices(),settled);
  r.leftGap=.65;r.rightGap=9;set(r);
  assert(point(helmet).x>=-.51);
  if(ride)assert(point(frame,0,.49,0).x>=-.65)
 }
 set({mode:'foot'});
 assert(!motor.visible&&!frame.visible&&!bottle.visible&&point(helmet).y>1.58);
 rig.userData.dispose()
}
console.log('E-bike conversion, articulated falls, loose bike, bottle, clearance and late replay passed.');

// Give identical throws a wide straight, a left bend and a right bend.
// The road coordinates change, but the objects must land in the same place.
{
 const rig=createRider(liveries[0]);
 function course(turn,width=80){
  return {width,at(s){
   const heading=turn*s/30;
   return {heading,curve:turn/30,bank:0,y:0,x:turn*30*(1-Math.cos(heading)),
    z:turn?-turn*30*Math.sin(heading):-s}
  }}
 }
 const fall={seed:101,kind:'bail',originS:0,originD:0,heading:0,
  vx0:0,vz0:-24,speed:24,side:0,lift:4.6,mph:54};
 const r={mode:'bike',electric:true,speed:24,fall,bodyMatrix:rig.matrix};
 const center=(name,...xyz)=>point(rig.children.find(o=>o.name===name),...xyz).applyMatrix4(rig.matrix);
 function sample(age){
  fall.age=age;
  rig.userData.update(r);
  const {bike,bottle}=sampleFall(r);
  assert(center('frame',0,.49,0).distanceTo(bike.p)<1e-6);
  assert(center('bottle',0,.487,-.073).distanceTo(bottle.p)<1e-6);
  return [bike,bottle]
 }
 const positions=age=>sample(age).map(o=>o.p.clone());
 r.track=course(0);
 const flying=positions(.8),settled=positions(5);
 for(const turn of [-1,1]){
  r.track=course(turn);
  rig.position.set(8,0,-15);rig.rotation.y=turn*.6;rig.updateMatrix();
  assert.deepEqual(positions(.8),flying);
  for(const o of sample(.8))assert(o.d*turn< -2);
  drawRider(ctx,(x,y,z)=>[300+x*41,260-y*41,120-z],liveries[0],r);
  assert.deepEqual(positions(5),settled);
  assert(sample(5).every(o=>o.asleep))
 }
 // Narrow the same bend so both objects hit the outer wall. Seeking from
 // a late packet must reproduce every impact without any rider history.
 r.track=course(1,10);
 for(let i=0;i<=50;i++){
  const [bike,bottle]=sample(i/10);
  assert(Math.abs(bike.d)<=9.5-.71&&Math.abs(bottle.d)<=9.5-.13)
 }
 const hit=positions(5);
 assert(hit.every((p,i)=>p.distanceTo(settled[i])>1));
 r.track=course(1,10);
 assert.deepEqual(positions(5),hit);
 rig.userData.dispose()
}
console.log('Detached equipment, curve independence, wall impacts and late replay passed.');
