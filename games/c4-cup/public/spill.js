// The server advances a rider's centre of mass along the road. A compact
// launch record lets each camera reconstruct the loose bike and body locally.
import {wallDistance} from './landmarks.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Math.round(v*1000)/1000;
export function spill(race,c,kind,impact,side,forward){
 const r=c.rider;
 if(!r||r.fall)return false;
 const seed=((Math.floor(race.time*120)+1)*2654435761+(1+c.id)*83551)>>>0;
 const sign=(seed&4096)?1:-1;
 const force=Math.min(75,Math.max(0,impact));
 const speed=clamp(forward??r.speed*.88,-23,33);
 const sideways=clamp(side??r.side+sign*(1.3+force*.057),-10,10);
 const lift=clamp((kind==='bail'?3.1:kind==='slide'?1.45:2.05)+.079*force+((seed>>>9)&255)/380,2,7);
 r.fall={seed,kind,age:0,speed:round(speed),side:round(sideways),lift:round(lift),mph:Math.round(force*2.23694),travel:0};
 Object.assign(r,{speed,side:sideways,steer:0,lean:0,angle:0,cadence:0,tuck:false,
  effort:0,draft:0,sprint:false,slipTime:0,assist:0});
 return true
}
export function canStand(r){
 return !!r?.fall&&r.fall.age>=1.45&&Math.hypot(r.speed,r.side)<3.2
}
export function stepFall(t,r,dt){
 const f=r.fall;
 // Once the slide has stopped there is no auto-respawn or creeping downhill.
 if(f.age>=6)return;
 f.age=Math.min(6,f.age+dt);
 const p=t.at(r.s),v=Math.hypot(r.speed,r.side),landed=f.age>=2*f.lift/9.81;
 const arc=clamp(1-r.d*p.curve,.55,1.8);
 if(landed){
  // A short initial bounce followed by a scrub into the grass or asphalt.
  const groundTime=f.age-2*f.lift/9.81;
  const grade=(t.at(r.s+1).y-t.at(r.s-1).y)*.5;
  const friction=(r.offroad?9.6:7.2)+v*.24;
  const k=Math.max(0,1-(friction*(groundTime<.18?.56:1))*dt/Math.max(.01,v));
  r.speed=(r.speed-9.81*grade*dt)*k;
  r.side=(r.side-6.2*p.bank*dt)*k;
 }else{
  r.side*=1-.32*dt;
  r.speed*=1-.14*dt
 }
 const dist=Math.hypot(r.speed,r.side)*dt;
 f.travel+=dist;r.distance+=dist;
 r.s+=r.speed*dt/arc;r.d+=r.side*dt;
 r.offroad=Math.abs(r.d)>t.width*.5;
 const edge=wallDistance(t,r.s,r.d)-.65;
 if(Math.abs(r.d)>edge){
  r.d=Math.sign(r.d)*edge;r.side=-Math.sign(r.d)*Math.abs(r.side)*.43;
  r.speed*=.87
 }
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
  const ca=Math.cos(target.angle),sa=Math.sin(target.angle);
  const cross=lateral*ca-ds*sa,along=ds*ca+lateral*sa;
  if(b){
   if(Math.abs(lateral)>.66||Math.abs(ds)>(r.mode==='bike'?1:.39)+(b.mode==='bike'?1:.39))continue;
   const impact=Math.hypot(r.speed-b.speed,r.side-b.side);
   if(impact<5.8)continue;
   const sign=Math.sign(lateral)||1;
   spill(race,c,'bike',impact,r.side*.45+sign*3);
   spill(race,other,'bike',impact,b.side*.45-sign*3);
   return
  }
  if(Math.abs(cross)>1.21||Math.abs(along)>2.36+(r.mode==='bike'?.51:0))continue;
  const vs=ca*other.speed-sa*other.sideSpeed,vd=sa*other.speed+ca*other.sideSpeed;
  const impact=Math.hypot(vs-r.speed,vd-r.side);
  if(impact<4.4)continue;
  const direction=Math.sign(cross)||Math.sign(vd)||1;
  spill(race,c,'traffic',impact,vd*.42+direction*(2+impact*.11),.49*r.speed+.58*vs);
  return
 }
}
