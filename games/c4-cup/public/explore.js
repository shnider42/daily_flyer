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
 if(action==='bail')return spill(race,c,'bail',Math.hypot(r.speed,r.side));
 if(action==='stand'){
  if(!canStand(r))return false;
  Object.assign(r,{speed:0,side:0,fall:null,grace:2.3});
  action='walk'
 }else if(r.fall)return false;
 else if(action==='walk'){
  if(r.mode!=='bike'||r.speed>1.5)return false
 }else if(!['bike','ebike'].includes(action)||r.mode!=='foot')return false;
 Object.assign(r,{mode:action==='walk'?'foot':'bike',electric:action==='ebike',speed:Math.max(0,r.speed),side:0,
  angle:0,cycle:0,wheel:0,lean:0,steer:0,sprint:false,tuck:false,cadence:0,effort:0,draft:0,assist:0,slipTime:0});
 return true
}
// Adapt the power, braking, cadence and tuck model from DFE Pocket Peloton.
// Steering chooses a line across the track. Speed and bend radius determine
// lean and how far the front tire runs wide when grip runs out.
export function stepRider(race,c,input,dt){
 const r=c.rider,t=race.track;
 if(c.started&&!c.dnf)c.lapTime=race.time-c.lapStart;
 if(r.fall)return stepFall(t,r,dt);
 r.grace=Math.max(0,r.grace-dt);
 const brake=unit(input?.brake||0),power=unit(input?.gas||0);
 const v=r.speed,ride=r.mode==='bike';
 const p=t.at(r.s),arc=clamp(1-r.d*p.curve,.5,2);
 const next=t.at(r.s+3),prev=t.at(r.s-3);
 r.grade=(next.y-prev.y+r.d*(next.bank-prev.bank))/(6*arc);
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
   if(gap>.7&&gap<13)draft=Math.max(draft,unit((13-gap)/9)*unit(1.42-Math.abs(lead.d-r.d)*1.35))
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
  const bend=v*v*p.curve/arc+9.81*p.bank,limit=r.offroad?4.3:8.65;
  // Brief slides are recoverable. Sustained lateral overload breaks grip.
  const overload=Math.abs(bend)+brake*2.4-(r.offroad?8.2:12.8);
  r.slipTime=clamp(r.slipTime+dt*(v>15&&overload>0?Math.min(3,.36+overload*.2):-1.65),0,.48);
  if(r.slipTime>=.48)return spill(race,c,'slide',v,r.side*.65-Math.sign(bend)*2.7);
  const drift=.038*bend+Math.sign(bend)*Math.max(0,Math.abs(bend)-limit)*.69;
  const sideLimit=Math.min(4.9,r.speed*.72);
  const sideAccel=(clamp(r.steer*4.15-drift,-sideLimit,sideLimit)-r.side)*6.5;
  r.side=clamp(r.side+sideAccel*dt,-sideLimit,sideLimit);
  r.lean=follow(r.lean,clamp(Math.atan((bend+sideAccel*.28)/9.81),-.89,.89),8,dt);
  r.angle=follow(r.angle,Math.atan2(r.side,Math.max(1.5,r.speed)),10,dt);
 }else{
  const run=r.sprint?5.85:2.85,front=power-brake;
  r.sprint=r.sprint&&(Math.abs(front)+Math.abs(r.steer)>.05);
  r.speed=follow(v,front*run,11,dt);
  r.side=follow(r.side,r.steer*run*.91,12,dt);
  r.angle=follow(r.angle,Math.atan2(r.side,Math.abs(r.speed)+.12),12,dt);
  r.energy=unit(r.energy+dt*(r.sprint?-.043:.064));
  r.cycle+=Math.hypot(r.speed,r.side)*dt*(r.sprint?2.53:3.65)*(r.speed<-.3?-1:1)
 }
 if(r.energy===0)r.spent=true;
 const along=ride?Math.sqrt(Math.max(0,r.speed*r.speed-r.side*r.side)):r.speed;
 r.s+=along*dt/arc;
 r.d+=r.side*dt;
 const edge=wallDistance(t,r.s,r.d)-.56;
 if(Math.abs(r.d)>edge){
  const sign=Math.sign(r.d);
  const hit=Math.max(0,sign*r.side);
  r.d=sign*edge;
  if(ride&&r.speed>8&&(hit>3.2||r.speed>17&&hit>1.25||r.speed>23))
   return spill(race,c,'wall',r.speed,-sign*(2+hit),r.speed*.61);
  r.side=0;
  if(ride)r.speed*=Math.exp(-1.7*dt)
 }
 r.distance+=Math.hypot(along,r.side)*dt
}
