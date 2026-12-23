import {moveWorld,wrapAngle as shortest} from './movement.js';
import {newWear} from './damage.js';
// Room and resume credentials are separate. Only the public code belongs in a URL.
export const productionServer='wss://dfe-c4-cup-race.onrender.com/ws';
export function serverURL(){
 const {hostname,protocol}=location;
 return ['localhost','127.0.0.1'].includes(hostname)&&protocol==='http:'?
   'ws://'+hostname+':8787/ws':productionServer;
}
const savedKey='dfe.c4.rejoin.v1';
export function savedRoom(){
 try{
  const item=JSON.parse(sessionStorage.getItem(savedKey));
  if(item?.token&&item?.code)return item
 }catch{}
 return null
}
function remember(data){
 try{if(data)sessionStorage.setItem(savedKey,JSON.stringify(data));else sessionStorage.removeItem(savedKey)}catch{}
}

export class RoomClient{
 constructor(url,events){
  this.url=url;this.events=events;this.socket=null;this.token=null;this.room=null;
  this.id=null;this.ping=0;this.closed=false;this.retry=0;this.seq=0;
 }
 connect(first){
  this.first=first;this.started=performance.now();this.attempt()
 }
 attempt(){
  if(this.closed)return;
  const rejoin=this.token||this.first.type==='resume';
  this.events.link(rejoin?'reconnecting':'connecting');
  let ws;
  try{ws=this.socket=new WebSocket(this.url)}catch{return this.fail('Could not reach the race server.')}
  this.ready=false;
  const current=()=>this.socket===ws&&!this.closed;
  const openTimer=setTimeout(()=>{if(current()&&!this.ready)ws.close()},20000);
  ws.onopen=()=>{
   if(!current())return;
   this.send(this.token?{type:'resume',code:this.code,token:this.token}:this.first)
  };
  ws.onmessage=e=>{
   if(!current())return;
   this.heard=performance.now();
   let msg;try{msg=JSON.parse(e.data)}catch{return}
   switch(msg.type){
    case 'welcome':
     clearTimeout(openTimer);
     this.ready=true;this.code=msg.code;this.token=msg.token;this.id=msg.id;
     this.retry=0;this.started=0;
     remember({token:this.token,code:this.code});
     this.events.link('online');
     this.check=setInterval(()=>{
      if(!current())return;
      if(performance.now()-this.heard>11000){ws.close();return}
      this.send({type:'ping',t:Math.trunc(performance.now())})
     },3000);
     this.send({type:'ping',t:Math.trunc(performance.now())});break;
    case 'room':this.room=msg;this.events.room(msg);break;
    case 'state':
     if(this.room&&this.room.round===msg.round)this.events.state(msg);break;
    case 'pong':{
     const age=performance.now()-msg.t;
     if(age>=0&&age<5000)this.ping=Math.round(this.ping?this.ping*.7+age*.3:age);
     break
    }
    case 'error':
     if(!this.ready||msg.reason==='invalid_session')this.fail(msg.message||'Room unavailable.');
     else this.events.error(msg.message||'Request declined.');
     break;
    case 'left':this.fail('The session ended.');break
   }
  };
  ws.onerror=()=>{}; // The close event owns retries.
  ws.onclose=()=>{
   clearTimeout(openTimer);if(!current())return;
   clearInterval(this.check);this.ready=false;
   this.started||=performance.now();
   if(performance.now()-this.started>82000)return this.fail('Unable to reconnect. Please try again.');
   this.events.link(this.token?'reconnecting':'connecting');
   this.timer=setTimeout(()=>this.attempt(),Math.min(4500,550*1.7**this.retry++))
  }
 }
 get host(){return this.room?.host===this.id}
 send(msg){
  if(this.closed||this.socket?.readyState!==1)return false;
  if(msg.type==='input'&&this.socket.bufferedAmount>8192)return false;
  this.socket.send(JSON.stringify(msg));return true
 }
 controls(c,away=false,force=false){
  if(!this.ready)return;
  const now=performance.now();
  if(!force&&now-this.sent<1000/30-1)return;
  this.sent=now;
  this.send({type:'input',steer:+(c.steer||0).toFixed(3),gas:+(c.gas||0).toFixed(3),brake:+(c.brake||0).toFixed(3),handbrake:!!c.handbrake,...(c.tuck?{tuck:true}:{}),away,seq:++this.seq})
 }
 action(action){if(this.ready)this.send({type:'action',action})}
 fail(message){this.leave();this.events.error(message)}
 leave(){
  if(this.closed)return;
  clearInterval(this.check);clearTimeout(this.timer);
  if(this.ready)this.send({type:'leave'});
  this.closed=true;this.ready=false;remember(null);
  this.socket?.close()
 }
}

// Preserve the game's existing local-driver-at-index-zero convention. The server
// always owns standings, physics, damage, service timers and the checkered flag.
export function localSlots(grid,id){
 const me=grid.findIndex(p=>p.id===id);
 if(me<0)return [];
 return [me,...grid.map((_,i)=>i).filter(i=>i!==me)]
}
// Packets carry station/offset for compactness. Reconstruct the actual
// chord and world yaw so a dropped packet cannot steer a crash around a turn.
function blendPose(track,out,a,b,f){
 const p=track.at(a.s),q=track.at(b.s);
 const dx=q.x-p.x+b.d*Math.cos(q.heading)-a.d*Math.cos(p.heading);
 const dz=q.z-p.z+b.d*Math.sin(q.heading)-a.d*Math.sin(p.heading);
 out.s=a.s;out.d=a.d;
 const r=moveWorld(track,out,dx*f,dz*f,p),yaw=p.heading+a.angle;
 out.angle=shortest(yaw+shortest(q.heading+b.angle-yaw)*f-r.heading)
}
function project(track,origin,vx,vz,t,p){
 const pos={s:origin.s,d:origin.d};
 const q=moveWorld(track,pos,vx*t,vz*t,p);
 pos.heading=q.heading;
 return pos
}
export class RaceFeed{
 constructor(race,slots){
  this.race=race;this.slots=slots;this.latest=null;this.lastRendered=0;
  this.impact=0;this.end=Infinity;this.phase='countdown'
 }
 push(msg,now=performance.now()){
  if(msg.cars.length!==this.slots.length||this.latest&&msg.time<this.latest.time)return;
  // A static site and a race server can finish rolling out a few seconds apart.
  for(const car of msg.cars)if(car.wear&&!car.wear.collapse)car.wear={...newWear(),...car.wear};
  const p=msg.cars[this.slots[0]];
  if(p.impact>(this.latest?.cars[this.slots[0]]?.impact||0)+.04)this.impact=Math.max(this.impact,p.impact);
  this.prior=this.latest;this.latest=msg;this.at=now;this.end=msg.limit;this.phase=msg.phase;
 }
 sample(now=performance.now(),rtt=0,controls={}){
  const msg=this.latest;if(!msg)return null;
  const race=this.race;
  const age=Math.max(0,(now-this.at)/1000);
  const inRace=msg.phase==='race';
  const ahead=inRace?Math.min(.135,age+Math.min(.065,rtt/2000)):0;
  const dt=Math.min(.2,Math.max(0,(now-this.lastRendered)/1000));
  const snap=age>=.135||!this.lastRendered||!inRace||now-this.lastRendered>220;this.lastRendered=now;
  race.time=msg.time+ahead;
  for(let i=0;i<this.slots.length;i++){
   const slot=this.slots[i],src=msg.cars[slot],dst=race.cars[i],old=this.prior?.cars[slot];
   const prevS=dst.s,prevD=dst.d,prevHeading=dst.angle;
   Object.assign(dst,src,{id:i});
   if(src.rider){
    const r=dst.rider={...src.rider},prev=old?.rider;
    const delta=msg.time-(this.prior?.time??msg.time);
    if(inRace&&prev?.mode===r.mode&&!!prev.electric===!!r.electric&&prev.fall?.seed===r.fall?.seed&&delta>.01&&delta<.21&&!snap){
     const f=Math.min(1,age/delta);
     if(r.fall){
      const a=prev.fall,b=r.fall;
      r.fall={...b,age:a.age+(b.age-a.age)*f,travel:a.travel+(b.travel-a.travel)*f};
      if(b.height!=null)r.fall.height=a.height+(b.height-a.height)*f
     }
     blendPose(race.track,r,prev,src.rider,f);
     for(const k of ['cycle','wheel','lean','steer']){
      r[k]=prev[k]+(r[k]-prev[k])*f
     }
    }
    continue
   }
   // A rolling shell is no longer a race participant, but still travels
   // many metres between snapshots. Interpolate the unwrapped rotation.
   if(inRace&&src.dnf&&old?.dnf&&src.wreckAge<5.35&&!snap){
    const interval=msg.time-this.prior.time;
    if(interval>.01&&interval<.21){
     const f=Math.min(1,age/interval);
     for(const k of ['roll','pitch','lift','wreckAge']){
      if(Number.isFinite(old[k])&&Number.isFinite(src[k]))dst[k]=old[k]+(src[k]-old[k])*f
     }
     blendPose(race.track,dst,old,src,f)
    }
   }
   if(!inRace||dst.dnf||dst.serviceTime>0)continue;
   const track=race.track,p=track.at(src.s),yaw=p.heading+src.angle;
   const ca=Math.cos(yaw),sa=Math.sin(yaw);
   const vx=sa*src.speed+ca*src.sideSpeed,vz=-ca*src.speed+sa*src.sideSpeed;
   const delta=msg.time-(this.prior?.time??msg.time);
   const turning=old&&delta>.008&&delta<.22?shortest(yaw-track.at(old.s).heading-old.angle)/delta:0;
   const target=project(track,src,vx,vz,ahead,p);
   const {s,d}=target;
   // A small steering preview bridges the input trip without predicting contact.
   const steerAhead=i===0&&!src.ghost&&src.speed>4?
    ((controls.steer||0)-src.steer)*Math.min(.055,ahead)*Math.min(1,src.speed/14):0;
   target.angle=shortest(yaw+turning*ahead+steerAhead-target.heading);
   if(snap||Math.abs(s-prevS)>12||Math.abs(d-prevD)>3||src.impact>.2||src.ghost>0){
    dst.s=s;dst.d=d;dst.angle=target.angle
   }else{
    const k=1-Math.exp(-dt*(i===0?28:20));
    const before=track.at(prevS);
    const predicted=project(track,{s:prevS,d:prevD},vx,vz,dt,before);
    predicted.angle=before.heading+prevHeading+turning*dt-predicted.heading;
    blendPose(track,dst,predicted,target,k)
   }
   dst.angle=shortest(dst.angle);
   if(dst.started&&!dst.finishTime)dst.lapTime+=ahead;
  }
  race.order.sort((a,b)=>a.position-b.position);
  if(this.impact){race.onImpact?.(this.impact);this.impact=0}
  return {countdown:msg.phase==='countdown'?Math.max(.01,msg.countdown-age):0,stale:age>1.35}
 }
}
