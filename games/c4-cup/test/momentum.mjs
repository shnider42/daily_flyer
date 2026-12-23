import assert from 'node:assert/strict';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';
import {wrapAngle} from '../public/movement.js';

const dt=1/120,{cos,sin,PI,abs}=Math;
function circle(sign){
 const curve=sign/70,yaw=sign*(PI-.04);
 return {width:88,length:2*PI*70,at(s){
  const a=yaw+curve*s;
  return {x:(cos(yaw)-cos(a))/curve,z:(sin(yaw)-sin(a))/curve,y:0,curve,bank:0,heading:wrapAngle(a)}
 }}
}
function world(t,r){
 const p=t.at(r.s);
 return {x:p.x+r.d*cos(p.heading),z:p.z+r.d*sin(p.heading),yaw:p.heading+r.angle,y:p.y+r.d*p.bank}
}
function verify(t,r,start){
 const p=world(t,r),cross=(p.x-start.x)*cos(start.yaw)+(p.z-start.z)*sin(start.yaw);
 assert(abs(cross)<.001,'Sideways deflection of '+cross+' m');
 assert(abs(wrapAngle(p.yaw-start.yaw))<1e-7,'Road turned rider');
 if(r.fall&&r.fall.age<r.fall.flight){
  const f=r.fall;
  assert(abs(p.y+f.height-r.y0-f.age*(r.vy0-4.905*f.age))<1e-6)
 }
}
function setup(t,s,mode,speed,angle){
 const race=new Race(t,{count:1});race.driverAction('exit');
 if(mode!=='foot')race.driverAction(mode);
 const r=race.cars[0].rider;
 Object.assign(r,{s,d:0,speed,angle,side:speed*sin(angle)});
 return {race,r}
}
// Test both yaw wrap directions. The rider holds a line through a bend,
// then a bail carries the same line through flight, touchdown and rest.
for(const sign of [-1,1])for(const mode of ['foot','bike','ebike']){
 const t=circle(sign),walk=mode==='foot';
 const {race,r}=setup(t,0,mode,walk?5.85:24,sign*.23),start=world(t,r);
 for(let n=0;n<120;n++){
  race.step(dt,{gas:1,handbrake:walk});verify(t,r,start);
  assert(!r.fall)
 }
 assert(abs(wrapAngle(t.at(r.s).heading-t.at(0).heading))>.05);
 race.driverAction('bail');
 assert(r.fall);
 for(let n=0;n<600;n++){
  race.step(dt,{steer:-sign,brake:1,gas:1});verify(t,r,start)
 }
 assert(Math.hypot(r.vx,r.vz)<1e-6);
}
// Unsteered entry into a tight corner must miss the apex. Trying to force
// the turn at speed washes out, with no continuing lean input after release.
for(const steer of [0,-1]){
 const t=tracks[1],{race,r}=setup(t,2449,'ebike',29,0),start=world(t,r);
 for(let i=0;i<100&&!r.fall;i++)race.step(dt,{gas:1,steer});
 if(!steer){assert(!r.fall);verify(t,r,start);assert(r.d>7);continue}
 assert.equal(r.fall?.kind,'slide');
 const launch=world(t,r);
 assert(abs(wrapAngle(Math.atan2(r.vx,-r.vz)-launch.yaw))<1e-7);
 assert(r.fall.flight>.3);
 for(let i=0;i<36;i++){race.step(dt,{steer:1});verify(t,r,launch)}
}
console.log('Rider motion held its launch line on both arcs and through a Corkscrew washout.');
