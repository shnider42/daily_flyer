// Hold the surface and inputs fixed, vary only the curvature of the reference
// line. Compare world positions, not progress or lateral distance on each lap.
import assert from 'node:assert/strict';
import {Race} from '../public/sim.js';
import {tracks} from '../public/tracks.js';

const dt=1/120, {sin,cos,PI,hypot}=Math;
function arc(curve,bank=0,heading=0){
  return {width:66,length:2000,at(s){
    const h=heading+s*curve;
    return {x:curve?(cos(heading)-cos(h))/curve:s*sin(heading),
            z:curve?(sin(heading)-sin(h))/curve:-s*cos(heading),
            y:0,curve,bank,heading:Math.atan2(sin(h),cos(h))};
  }};
}
function state(r){
  const c=r.cars[0],p=r.track.at(c.s),h=p.heading+c.angle;
  return {x:p.x+c.d*cos(p.heading),z:p.z+c.d*sin(p.heading),
          vx:c.speed*sin(h)+c.sideSpeed*cos(h),
          vz:-c.speed*cos(h)+c.sideSpeed*sin(h),h};
}
function run(track,data,controls,steps){
  const r=new Race(track,{count:1,assist:false}),c=r.cars[0];
  Object.assign(c,{s:0,d:0,speed:35,gear:3},data);
  let before=state(r);
  for(let i=0;i<steps;i++){
    r.step(dt,controls);
    const after=state(r);
    const error=hypot(after.x-before.x-after.vx*dt,after.z-before.z-after.vz*dt);
    assert(error<2e-6,'Movement and velocity disagree by '+error+' m');
    assert(Math.abs(c.angle)<=PI,'Road seam wrapped relative heading incorrectly');
    before=after;
  }
  assert(!c.impact&&!c.offroad);
  return {...before,c};
}
function compare(a,b){
  assert(hypot(a.x-b.x,a.z-b.z)<.0001,'Course turned the vehicle');
  assert(hypot(a.vx-b.vx,a.vz-b.vz)<.0001,'Course turned the velocity');
  assert(Math.abs(1-cos(a.h-b.h))<1e-9,'Course added yaw');
}
for(const sign of [-1,1]){
  const heading=sign*(PI-.08);
  const straight=arc(0,0,heading),curve=arc(sign/42,0,heading);
  // Repeat a handbrake skid through each direction of the ±π seam.
  const skid={sideSpeed:-6*sign,angle:.23*sign,yawRate:1.3*sign,drift:.8};
  const input={handbrake:true,steer:sign};
  const a=run(straight,skid,input,.9/dt),b=run(curve,skid,input,.9/dt);
  assert(Math.abs(a.c.d-b.c.d)>5&&b.c.slip>.8);
  compare(a,b);
  // Spin the shell without an impulse on its centre of mass.
  const wreck={dnf:true,yawRate:-4*sign};
  const w=run(curve,wreck,{},.9/dt);
  compare(run(straight,wreck,{},.9/dt),w);
  assert(Math.abs(w.c.d)>6);
  assert(Math.abs(w.vx*cos(heading)+w.vz*sin(heading))<1e-7);
  // An airborne wreck crossing a bank has no tire or gravity component
  // parallel to the ground until it lands.
  const air={...wreck,wreckActive:true,lift:1.2,vy:3};
  compare(run(straight,air,{},.5/dt),run(arc(sign/42,.58*sign,heading),air,{},.5/dt));
}

// A grounded shell on a bank slides downhill.
const left=run(arc(0,.5),{dnf:true},{},.8/dt);
const right=run(arc(0,-.5),{dnf:true},{},.8/dt);
assert(left.x< -1&&Math.abs(left.x+right.x)<1e-6);

// Check the first 10 m of a flight against a tight, sampled real course.
const corkscrew=tracks[1],s=corkscrew.turns.find(t=>t.number==='8').s;
const f=run(corkscrew,{s,dnf:true,angle:0,wreckActive:true,lift:1,vy:3,yawRate:3}, {},.3/dt);
const p=corkscrew.at(s);
assert(Math.abs((f.x-p.x)*cos(p.heading)+(f.z-p.z)*sin(p.heading))<.0001);
assert(Math.abs(f.c.d)>1);

// Compare with a free step to measure the incoming normal velocity at the
// instant of contact, using the wall orientation where the car arrives.
for(const sign of [-1,1]){
  const road={...arc(-sign/45),width:14};
  const hit=new Race(road,{count:1,damage:false}),free=new Race(road,{count:1,damage:false});
  free.barrier=()=>{};
  for(const r of [free,hit]){
    Object.assign(r.cars[0],{s:0,d:sign*9.84,speed:45,gear:4,angle:sign*.35,yawRate:-sign*.6});
    r.step(dt,{handbrake:true});
  }
  const a=state(free),b=state(hit),h=road.at(hit.cars[0].s).heading;
  const outward=v=>sign*(v.vx*cos(h)+v.vz*sin(h));
  assert(hit.cars[0].impact>0&&outward(a)>0);
  assert(Math.abs(outward(b)+.22*outward(a))<1e-7);
}

// Resolving a stationary overlap must not rotate either car.
{
  const road=arc(.02),r=new Race(road,{count:2});
  const [a,b]=r.cars;
  Object.assign(a,{s:0,d:0});Object.assign(b,{s:4,d:0});
  const yaw=c=>road.at(c.s).heading+c.angle,initial=r.cars.map(yaw);
  r.contact(a,b,4);
  assert(a.s<0&&b.s>4);
  r.cars.forEach((c,i)=>assert(Math.abs(yaw(c)-initial[i])<1e-8));
}
console.log('World-space skid, airborne and grounded wreck, bank, collision and heading seam checks passed.');
