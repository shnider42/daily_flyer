import {moveWorld,rail,wrapAngle} from './movement.js';
// The race belongs to the parked car. A driver has separate road coordinates
// to ensure a bicycle can never move the timing transponder or earn a place.
import {spill,stepFall,canStand} from './spill.js';
import {wallDistance} from './landmarks.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const unit=x=>clamp(x,0,1);
const follow=(a,b,k,dt)=>a+(b-a)*Math.min(1,k*dt);
export function canExit(c){
 return !c.rider&&!c.finishTime&&c.serviceTime<=0&&!c.wallRun&&!c.wreckActive&&
   (!c.dnf||c.wreckAge>=2.7)&&Math.hypot(c.speed,c.sideSpeed)<1.15&&Math.abs(c.yawRate)<.55
}
export function stepOut(race,c){
 if(!canExit(c))return false;
 const side=c.d<0?1:-1;
 // Stand beside the door, or beyond the nose if the car finished sideways.
 const clearance=1.83+Math.abs(Math.sin(c.angle))*1.32;
 c.rider={mode:'foot',s:c.s,d:c.d+side*clearance,speed:0,side:0,angle:0,
  electric:false,assist:0,slipTime:0,grace:1.35,fall:null,cycle:0,wheel:0,steer:0,lean:0,sprint:false,tuck:false,energy:1,spent:false,
  cadence:0,grade:0,draft:0,effort:0,distance:0,offroad:false};
 Object.assign(c,{speed:0,sideSpeed:0,slip:0,throttle:0,yawRate:0,rpm:0,steer:0,
  braking:false,drift:0,drafting:false,reverseTime:0,ghost:1,clean:false});
 if(c.started)c.interrupted=true;
 return true
}
export function changeMode(race,c,action){
 if(action==='exit')return stepOut(race,c);
 const r=c.rider;
 if(!r)return false;
 if(action==='return'){
  c.rider=null;c.ghost=1.65;c.rpm=c.dnf?0:940;
  c.gear=1;c.shiftTime=0;c.nextPlan=0;c.blockedFor=0;return true
 }
 if(action==='bail')return spill(race,c,'bail',Math.abs(r.speed));
 if(action==='stand'){
  if(!canStand(r))return false;
  Object.assign(r,{speed:0,side:0,angle:0,fall:null,grace:2.3});
  action='walk'
 }else if(r.fall)return false;
 else if(action==='walk'){
  if(r.mode!=='bike'||r.speed>1.5)return false
 }else if(!['bike','ebike'].includes(action)||r.mode!=='foot')return false;
 Object.assign(r,{mode:action==='walk'?'foot':'bike',electric:action==='ebike',speed:Math.max(0,r.speed),side:0,
  cycle:0,wheel:0,lean:0,steer:0,sprint:false,tuck:false,cadence:0,effort:0,draft:0,assist:0,slipTime:0});
 return true
}
// Adapt the power, braking, cadence and tuck model from DFE Pocket Peloton.
// Steering changes the rider's heading in the world. The centreline is
// sampled for surface forces and collisions, never to aim the bike.
export function stepRider(race,c,input,dt){
 const r=c.rider,t=race.track;
 if(c.started&&!c.dnf)c.lapTime=race.time-c.lapStart;
 if(r.fall)return stepFall(t,r,dt);
 r.grace=Math.max(0,r.grace-dt);
 const brake=unit(input?.brake||0),power=unit(input?.gas||0);
 const v=r.speed,ride=r.mode==='bike';
 const p=t.at(r.s),arc=clamp(1-r.d*p.curve,.5,2);
 const next=t.at(r.s+3),prev=t.at(r.s-3);
 const grade=(next.y-prev.y+r.d*(next.bank-prev.bank))/(6*arc);
 const slope=grade*Math.cos(r.angle)+p.bank*Math.sin(r.angle);
 const cross=p.bank*Math.cos(r.angle)-grade*Math.sin(r.angle);
 r.grade=slope;
 let yaw=p.heading+r.angle,turn=0;
 r.offroad=Math.abs(r.d)>t.width*.5+.12;
 r.steer=follow(r.steer,clamp(input?.steer||0,-1,1),ride?10:16,dt);
 if(r.spent&&r.energy>.16&&!input?.handbrake)r.spent=false;
 r.sprint=!!input?.handbrake&&!r.spent&&brake<.05;
 r.tuck=ride&&!!input?.tuck&&!r.sprint&&brake<.05;
 if(ride){
  let draft=0;
  for(const other of race.cars){
   const lead=other.rider;
   if(lead===r||lead?.mode!=='bike'||lead.fall||lead.speed<4)continue;
   const gap=race.distance(r.s,lead.s);
   if(gap>.7&&gap<13&&Math.abs(r.angle)<.65&&Math.abs(lead.angle)<.65)draft=Math.max(draft,unit((13-gap)/9)*unit(1.42-Math.abs(lead.d-r.d)*1.35))
  }
  r.draft=draft;
  const pedal=r.sprint?1:r.tuck||brake>.05?0:power;
  r.energy=unit(r.energy+dt*(r.sprint?(r.electric?-.136:-.079):(r.electric?.041:.007)+.017*draft+.037*(1-pedal)+brake*(r.electric?.065:0)));
  r.effort=(360*(1+clamp(r.grade*6.2,0,.68))+(r.sprint?780:0))*pedal*(r.spent?.76:1);
  const air=.193*(1-.38*draft)*(r.tuck?.65:1)*v*v/79;
  const rolling=r.offroad?.14+1.66*unit((v-2)/5):.049;
  // Motor torque is immediate at low speed and rolls off at its governor.
  // Boost uses the same reserve as sprint. Braking recovers charge.
  const motor=r.electric?pedal*unit(((r.sprint?32:24)-v)/5):0;
  r.assist=motor;
  const drive=Math.min(r.sprint?2.95:2.2,r.effort/(79*Math.max(3,v)))+motor*(r.sprint?4.65:3.58);
  const gravity=-9.81*r.grade*(pedal?1:unit(v*2));
  r.speed=clamp(v+(drive-air-rolling+gravity-brake*(r.electric?9.7:6.9))*dt,0,32);
  const revs=(r.sprint?115:73+Math.min(24,v*1.55))*unit(v*.36);
  r.cadence=follow(r.cadence,pedal?revs:0,8,dt);
  r.cycle+=r.cadence*Math.PI/30*dt;r.wheel+=r.speed*dt/.34;
  // Angular velocity comes from wheel lock and available tire force.
  // At speed the tire can saturate before the steering reaches full lock.
  const requested=r.steer*r.speed*r.speed/(4.6+r.speed*r.speed/16.4);
  const downhill=-9.81*cross/(1+slope*slope+cross*cross);
  const limit=(r.offroad?5.25:11.6)*(1-.28*brake);
  const demand=requested-downhill,force=clamp(demand,-limit,limit);
  const excess=Math.abs(demand)-limit;
  r.slipTime=clamp(r.slipTime+dt*(v>10&&excess>.4?Math.min(3,.42+excess*.3):-1.65),0,.48);
  if(r.slipTime>=.48)return spill(race,c,'slide',v);
  turn=(force+downhill)*dt/Math.max(1,r.speed)+r.steer*1.55*dt*unit(1-r.speed/1.6);
  r.lean=follow(r.lean,clamp(Math.atan(force/9.81),-.93,.93)*unit(r.speed*.32),8,dt)
 }else{
  const run=r.sprint?5.85:2.85,front=power-brake;
  r.sprint=r.sprint&&(Math.abs(front)+Math.abs(r.steer)>.05);
  r.speed=follow(v,front*run,11,dt);
  turn=r.steer*2.7*dt;
  r.energy=unit(r.energy+dt*(r.sprint?-.043:.064));
  r.cycle+=r.speed*dt*(r.sprint?2.53:3.65)
 }
 if(r.energy===0)r.spent=true;
 const dx=r.speed*Math.sin(yaw+turn*.5),dz=-r.speed*Math.cos(yaw+turn*.5);
 yaw+=turn;
 const q=moveWorld(t,r,dx*dt,dz*dt,p);
 r.angle=wrapAngle(yaw-q.heading);
 r.side=r.speed*Math.sin(r.angle);
 r.distance+=Math.abs(r.speed)*dt;
 const normal=rail(t,r,q,.56,wallDistance);
 if(normal){
  const hit=dx*normal.x+dz*normal.z;
  if(hit<=0)return;
  if(ride&&hit>3.2&&r.speed>6){
   const vx=.75*dx-1.04*hit*normal.x,vz=.75*dz-1.04*hit*normal.z;
   return spill(race,c,'wall',r.speed,vx*Math.cos(q.heading)+vz*Math.sin(q.heading),
    vx*Math.sin(q.heading)-vz*Math.cos(q.heading))
  }
  if(ride){
   // At a shallow scrape shed only the outward component. A stopped
   // cyclist can pivot away from the rail with the bars.
   const vx=dx-1.08*hit*normal.x,vz=dz-1.08*hit*normal.z;
   r.speed=Math.hypot(vx,vz)*.97;
   r.angle=wrapAngle(Math.atan2(vx,-vz)-q.heading);
   r.side=r.speed*Math.sin(r.angle)
  }
 }
}
