// Detached objects use world positions and velocities from release onwards.
// Station and lateral offset only sample the local contact plane and barriers.
import {Euler,Matrix4,Quaternion,Vector3} from './vendor/three.module.js';
import {moveWorld,rail} from './movement.js';
import {wallDistance} from './landmarks.js';

const axis=new Vector3(),offset=new Vector3(),side=new Vector3();
const flat=new Vector3(0,1,0),rot=new Euler(),turn=new Quaternion();
const terrainY=(p,d)=>p.y+p.bank*d;
function floor(o,road){
 const t=o.track,s=o.s,d=o.d,c=Math.cos(road.heading),h=Math.sin(road.heading);
 const arc=Math.max(.28,1-d*road.curve);
 const grade=(terrainY(t.at(s+1.45),d)-terrainY(t.at(s-1.45),d))/(2.9*arc);
 o.normal.set(-road.bank*c-grade*h,1,-road.bank*h+grade*c).normalize();
 o.floor=terrainY(road,d)+.026;
 o.road=road
}

export function release(o,r){
 const {track,fall:f}=r;
 o.normal=flat;o.floor=0;
 if(!track||![f.originS,f.originD,f.heading,f.vx0,f.vz0].every(Number.isFinite))return;
 const s=f.originS,d=f.originD,p=track.at(s);
 o.track=track;o.s=s;o.d=d;o.normal=new Vector3();
 floor(o,p);
 // Same pitch/bank and rotation order as the rider's root at release.
 const grade=(terrainY(track.at(s+1.45),d)-terrainY(track.at(s-1.45),d))/2.9;
 const q=new Quaternion().setFromEuler(rot.set(Math.atan(grade),-p.heading,Math.atan(p.bank),'YXZ'));
 q.multiply(turn.setFromAxisAngle(flat,p.heading-f.heading));
 o.initial=q;
 const v=o.velocity||o.v;
 // The launch velocity in the race plane is shared. Each object has
 // its own small release impulse, its own contact times, and its own drag.
 if(o.angular){v.x*=.71;v.z-=1.3}
 const vertical=-(o.normal.x*f.vx0+o.normal.z*f.vz0)/o.normal.y;
 v.applyAxisAngle(flat,-f.heading);v.x+=f.vx0;v.z+=f.vz0;v.y+=vertical;
 offset.copy(o.p).applyQuaternion(q);
 o.p.set(p.x+Math.cos(p.heading)*d,o.floor,p.z+Math.sin(p.heading)*d).add(offset);
 floor(o,moveWorld(track,o,offset.x,offset.z,p));
 if(o.angular){
  o.angular.applyQuaternion(q);o.rotation.copy(q);
  o.shadow=new Matrix4()
 }
}

export function advance(o,v,dt){
 const t=o.track,p=o.p;
 v.y-=9.81*dt;
 v.multiplyScalar(t?1-(o.angular?.079:.132)*dt:.997);
 p.addScaledVector(v,dt);
 if(!t)return;
 const road=moveWorld(t,o,v.x*dt,v.z*dt,o.road);
 const hit=rail(t,o,road,o.angular?.71:.13,wallDistance);
 if(hit){
  const c=Math.cos(road.heading),h=Math.sin(road.heading);
  side.set(hit.x,0,hit.z);
  const impact=v.dot(side);
  p.x=road.x+c*o.d;p.z=road.z+h*o.d;
  if(impact>0){
   v.addScaledVector(side,-1.37*impact);
   v.x*=.85;v.z*=.85;
   if(o.angular)o.angular.addScaledVector(axis.crossVectors(flat,side),Math.min(6,.6*impact))
  }
 }
 floor(o,road)
}

// Surface friction opposes motion in the contact plane. Decrease only
// the tangential speed, preserving normal separation during a bounce.
export function scrub(o,v,dt,impulse){
 if(!o.track)return;
 const n=o.normal;
 axis.copy(v).addScaledVector(n,-n.dot(v));
 const gravel=Math.abs(o.d)>.5*o.track.width;
 const speed=axis.length(),friction=o.angular?(gravel?8.7:5.9)+.13*speed:(gravel?11.4:7.2)+.2*speed;
 const loss=friction*dt+impulse*(o.angular?.10:.38);
 v.addScaledVector(axis,-Math.min(1,loss/Math.max(.00001,speed)))
}

export function bikeShadow(b){
 if(!b.shadow)return;
 turn.setFromUnitVectors(flat,b.normal);
 b.shadow.makeRotationFromQuaternion(turn).setPosition(b.p.x,b.floor+.01,b.p.z)
}
