// Render-free pose checks for the same component transforms used in both views.
import assert from 'node:assert/strict';
import {Vector3} from '../public/vendor/three.module.js';
import {liveries} from '../public/car.js';
import {createRider,drawRider} from '../public/rider.js';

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
