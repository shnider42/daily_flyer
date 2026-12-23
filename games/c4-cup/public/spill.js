// The server advances a rider's centre of mass in world space. A compact
// launch record lets each camera reconstruct the loose bike and body locally.
import {wallDistance} from './landmarks.js';
import {moveWorld,rail,wrapAngle} from './movement.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Math.round(v*1000)/1000;
export function spill(race,c,kind,impact,side,forward){
 const r=c.rider;
 if(!r||r.fall)return false;
 const seed=((Math.floor(race.time*120)+1)*2654435761+(1+c.id)*83551)>>>0;
 const p=race.track.at(r.s),heading=p.heading+r.angle;
 const sn=Math.sin(p.heading),cs=Math.cos(p.heading);
 const force=Math.min(75,Math.max(0,impact));
 // A bail or a loss of grip starts from the actual incoming vector.
 // Only an external impulse (another rider, car or wall) changes it.
 const speed=forward??r.speed*Math.cos(r.angle);
 const sideways=side??r.speed*Math.sin(r.angle);
 const vx0=sn*speed+cs*sideways,vz0=-cs*speed+sn*sideways;
 const lift=clamp((kind==='bail'?3.1:kind==='slide'?1.45:2.05)+.079*force+((seed>>>9)&255)/380,2,7);
 const before=race.track.at(r.s-1),after=race.track.at(r.s+1);
 const pitch=(after.y-before.y+r.d*(after.bank-before.bank))/(2*Math.max(.28,1-r.d*p.curve));
 // The launch inherits ground velocity, then gravity acts in the vertical
 // world axis. Find where this arc meets the rising or falling road.
 const vy=lift+pitch*speed+p.bank*sideways,y=p.y+r.d*p.bank;
 const flight=flightTime(race.track,r,p,vx0,vz0,y,vy);
 r.fall={seed,kind,age:0,originS:r.s,originD:r.d,heading,vx0,vz0,speed:round(speed),
  side:round(sideways),lift:round(lift),flight,height:0,mph:Math.round(force*2.23694),travel:0};
 Object.assign(r,{speed,side:sideways,vx:vx0,vz:vz0,vy0:vy,y0:y,steer:0,lean:0,cadence:0,tuck:false,
  effort:0,draft:0,sprint:false,slipTime:0,assist:0});
 return true
}
// One bounded launch-time query, shared with the 120 Hz collision step.
// The animation can then replay the same landing from any snapshot.
function flightTime(track,r,p,vx,vz,y,vy){
 const step=1/120,o={s:r.s,d:r.d,vx,vz};
 let prev=0;
 for(let i=1;i<=300;i++){
  const time=i*step;
  p=advance(track,o,p,step,true);
  const gap=y+(vy-4.905*time)*time-(p.y+p.bank*o.d);
  if(gap<=0)return Math.max(.1,time-step*gap/(gap-prev||-1));
  prev=gap
 }
 return 2.5
}
export function canStand(r){
 return !!r?.fall&&r.fall.age>=Math.max(1.45,(r.fall.flight||0)+.18)&&Math.hypot(r.speed,r.side)<3.2
}
export function stepFall(t,r,dt){
 const f=r.fall;
 // Once the slide has stopped there is no auto-respawn or creeping downhill.
 if(f.age>=6&&r.vx===0&&r.vz===0)return;
 f.age=Math.min(6,f.age+dt);
 const p=t.at(r.s),groundTime=f.age-f.flight;
 const sn=Math.sin(p.heading),cs=Math.cos(p.heading);
 if(groundTime>=dt){
  const a=t.at(r.s-1),b=t.at(r.s+1);
  const grade=(b.y-a.y+r.d*(b.bank-a.bank))/(2*Math.max(.28,1-r.d*p.curve));
  const g=9.81/(1+grade*grade+p.bank*p.bank);
  r.vx-=g*(sn*grade+cs*p.bank)*dt;
  r.vz-=g*(-cs*grade+sn*p.bank)*dt;
  const v=Math.hypot(r.vx,r.vz);
  const friction=(r.offroad?9.6:7.2)+v*.24;
  const k=Math.max(0,1-(friction*(groundTime<.18?.56:1))*dt/Math.max(.01,v));
  r.vx*=k;r.vz*=k
 }
 const q=advance(t,r,p,dt,groundTime<dt);
 f.height=groundTime<0?Math.max(0,r.y0+(r.vy0-4.905*f.age)*f.age-q.y-r.d*q.bank):0;
 r.offroad=Math.abs(r.d)>t.width*.5;
 const distance=Math.hypot(r.vx,r.vz)*dt;
 r.distance+=distance;f.travel+=distance;
 r.angle=wrapAngle(f.heading-q.heading);
 r.speed=r.vx*Math.sin(q.heading)-r.vz*Math.cos(q.heading);
 r.side=r.vx*Math.cos(q.heading)+r.vz*Math.sin(q.heading)
}
function advance(t,r,p,dt,flying){
 if(flying){
  // Isotropic drag slows the rider without steering.
  const k=Math.exp(-.085*dt);
  r.vx*=k;r.vz*=k
 }
 const q=moveWorld(t,r,r.vx*dt,r.vz*dt,p);
 const normal=rail(t,r,q,.65,wallDistance);
 if(normal){
  const vn=r.vx*normal.x+r.vz*normal.z;
  if(vn>0){
   const k=1-Math.min(.35,vn*.028);
   r.vx=(r.vx-vn*normal.x)*k-.35*vn*normal.x;
   r.vz=(r.vz-vn*normal.z)*k-.35*vn*normal.z
  }
 }
 return q
}
// Only unprotected riders are affected. Parked vehicles and downed riders
// cannot block a race, trigger a pile-up or give another driver a penalty.
export function riderContacts(race,c){
 const r=c.rider;
 if(!r||r.fall||r.grace>0)return;
 for(const other of race.cars){
  if(other===c)continue;
  const b=other.rider;
  if(b?(b.fall||b.grace>0):other.ghost>0||other.serviceTime>0||other.lift>1.7)continue;
  const target=b||other;
  const lateral=r.d-target.d;
  if(Math.abs(lateral)>3)continue;
  const ds=race.distance(target.s,r.s);
  if(Math.abs(ds)>3.4)continue;
  const source=race.track.at(r.s),dest=race.track.at(target.s);
  const delta=dest.heading-source.heading;
  const ca=Math.cos(target.angle+delta),sa=Math.sin(target.angle+delta);
  const alongR=r.speed*Math.cos(r.angle),sideR=r.speed*Math.sin(r.angle);
  const cross=lateral*ca-ds*sa,along=ds*ca+lateral*sa;
  if(b){
   if(Math.abs(lateral)>.66||Math.abs(ds)>(r.mode==='bike'?1:.39)+(b.mode==='bike'?1:.39))continue;
   const impact=Math.hypot(alongR-b.speed*ca,sideR-b.speed*sa);
   if(impact<5.8)continue;
   const sign=Math.sign(lateral)||1;
   spill(race,c,'bike',impact,sideR*.75+sign*2.7,alongR*.86+.14*b.speed*ca);
   spill(race,other,'bike',impact,b.side*.75-sign*2.7,b.speed*Math.cos(b.angle)*.86+.14*r.speed*Math.cos(r.angle-delta));
   return
  }
  if(Math.abs(cross)>1.21||Math.abs(along)>2.36+(r.mode==='bike'?.51:0))continue;
  const vs=ca*other.speed-sa*other.sideSpeed,vd=sa*other.speed+ca*other.sideSpeed;
  const impact=Math.hypot(vs-alongR,vd-sideR);
  if(impact<4.4)continue;
  const direction=Math.sign(cross)||Math.sign(vd)||1;
  spill(race,c,'traffic',impact,clamp(vd*.42+sideR*.5+direction*(2+impact*.11),-20,20),clamp(.49*alongR+.58*vs,-35,35));
  return
 }
}
