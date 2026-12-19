import assert from 'node:assert/strict';
import {Course, Run, format,clamp} from '../dist/run.js';
import {resortClearing,addResort} from '../dist/resort.js';
import {makeRider} from '../dist/rider.js';
import {Scene} from '../dist/vendor/three.module.js';
const events=new Set();
const dt=1/120;
for(let index=0;index<3;index++)for(const free of [true,false]){
 const c=new Course(index,free);
 assert.equal(c.gates.length,free?0:c.count);
 for(const o of c.hazards)if(resortClearing(c,o.x,o.s))assert.ok(Math.abs(o.x-c.center(o.s))>c.width+3.8);
 const scene=new Scene(),update=addResort(scene,c);
 for(let s=0;s<c.length;s+=100)update(s/25,s);
 for(const board of [false,true]){
  const rig=makeRider(board);
  const r=new Run(c,board,(event)=>events.add(event));
  let seconds=0;
  while(!r.done&&r.time<180){
   const target=c.gates[r.next]||c.ramps[r.lip]||{x:c.center(c.length),s:c.length};
   const steer=r.air?0:clamp((target.x-r.x)/Math.max((target.s-r.s)*.4,7),-1,1);
   r.step(dt,{steer,tuck:1,brake:0,jump:free&&r.air>.01});
   if(r.time>=seconds){
    rig.pose(r);rig.root.updateMatrixWorld(true);
    rig.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
    seconds++;
   }
  }
  assert.ok(r.done);
  assert.equal(r.s,c.length);
  assert.equal(r.penalty,2*(c.gates.length-r.hits));
  assert.ok(r.trace.length>=r.time*9.95);
  assert.ok(r.trace.flat().every(Number.isFinite));
  if(free)assert(r.score>0);
  else assert(r.hits>c.count*.8);
  console.log(c.name,board?'board':'skis',free?'style':'race',format(r.total),r.hits,'hits',r.score,'pts',r.falls,'falls');
 }
}
const c=new Course(0);
const passive=new Run(c,false,e=>events.add(e));
while(!passive.done)passive.step(dt,{});
assert(passive.penalty>0);
for(const board of [true,false]){
 const r=new Run(c,board,e=>events.add(e));
 r.step(dt,{jump:true});
 for(let i=0;i<120;i++) r.step(dt,{jump:true,steer:i<58?1:0});
 assert(r.score>0);
 assert(!r.crash);
 const before=r.speed;
 for(let i=0;i<80;i++) r.step(dt,{brake:1});
 assert(r.speed<before);
 r.fall();
 for(let i=0;i<180;i++)r.step(dt,{});
 assert.equal(r.crash,0);
}
for(const e of ['gate','miss','jump','trick','land','grab','crash','finish'])assert(events.has(e),e);
assert.equal(format(61.2399),'1:01.23');
