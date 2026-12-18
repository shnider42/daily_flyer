// Deterministic input-to-state simulation. Each player owns one run and its
// transitions. Presentation and storage subscribe to events, never to keys.
import {tricks} from './tricks.js'
import {surface,clamp,local,world,gaps,rooms} from './parks.js'
import {newStats,goalsFor} from './goals.js'
const {sin,cos,atan2,hypot,abs,max,min,round,PI}=Math
const G=19
export const wrap=x=>atan2(sin(x),cos(x))
const dir=(x,z)=>atan2(-x,-z)
export class Run {
 constructor(park,rider,emit=()=>{},completed=[],extras=[]){
   this.park=park;this.rider=rider;this.emit=emit;this.extras=extras
   this.stats=newStats();this.goals=goalsFor(park.id);this.completed=new Set(completed)
   this.found=new Set();this.gaps=new Set();this.seen=new Set();this.rails=new Set()
   this.time=0;this.started=false;this.t=0;this.seq=0;this.spawn()
 }
 saveMarker(){
   const p=this.p
   if(!p.ground||p.manual||p.bail||p.y>.05||Math.abs(p.x)>31||Math.abs(p.z)>43)return false
   this.marker={x:p.x,z:p.z,y:0,yaw:this.heading}
   return true
 }
 returnToMarker(){
   this.spawn()
   if(this.marker){
     Object.assign(this.p,this.marker)
     this.heading=this.marker.yaw
     this.lastSafe={...this.marker}
   }
   this.event('reset')
 }
 spawn(){
   this.p={...this.park.spawn,extras:this.extras,switch:false,ground:true,charge:0,manual:false,grind:false,bail:false,phase:0,land:0,lean:0,pitch:0,
     speed:0,vy:0,vx:0,vz:0,spin:0,air:0,floor:this.park.floor,trick:null,menu:false}
   this.speedMax=12.6*this.rider.speed*(this.extras[4]?1.25:1);this.heading=0;this.pushTime=0;this.brakeTime=0
   this.lastSafe={...this.park.spawn};this.bankTime=0;this.resetLine()
   this.balance=0;this.air=null;this.anim=null;this.rail=null;this.railHold=null;this.manualHold=null;this.lock=0;this.ramp=null
   this.grace=0;this.turnLock=0;this.buffer=null
 }
 resetLine(){
   this.line={points:0,names:[],ids:[],flags:{},rails:new Set(),gaps:new Set(),manual:0,grind:0}
 }
 get score(){return Math.round(this.line.points*this.mult)}
 get mult(){return min(12,Math.max(1,this.line.names.length))}
 event(kind,details={}){this.emit(kind,{...details,tick:this.seq})}
 hint(text){this.event('hint',{text})}
 meter(key,val){this.line.flags[key]=max(this.line.flags[key]||0,val)}
 add(trick,bonus=0){
   const penalty=this.line.ids.filter(id=>id===trick.id).length
   this.line.points+=round(trick.points/(1+.36*penalty))+bonus
   this.line.names.push(trick.name);this.line.ids.push(trick.id)
 }
 check(){
   for(const g of this.goals)if(!this.completed.has(g.key)&&this.stats[g.key]>=g.target){
     this.completed.add(g.key);this.event('goal',{goal:g})
   }
 }
 bank(){
   const l=this.line,s=this.stats
   if(!l.names.length)return
   const amount=this.score
   s.score+=amount;s.combo=max(s.combo,amount);s.maxTricks=max(s.maxTricks,l.ids.length)
   s.clean++;s.total+=l.ids.length
   if(this.time<=120)s.quick=s.score
   for(const i of l.ids){
     const tr=tricks[i];this.seen.add(i)
     if(i===6)s.flip++
     if(tr.kind==='flip')s.flips++
     if(tr.group===1)s.scoop++
     if(tr.group===2)s.nose++
     if(tr.group===3)s.grabs++
     if(tr.group===4)s.late++
   }
   if(l.ids.some(i=>tricks[i].kind==='flip')&&l.ids.some(i=>tricks[i].kind==='grind')&&l.ids.some(i=>tricks[i].kind==='manual'))s.link=1
   s.variety=this.seen.size
   for(const i of l.rails)this.rails.add(i)
   s.uniqueRails=this.rails.size
   for(const [k,v] of Object.entries(l.flags))s[k]=k==='perfect'?s[k]+v:max(s[k],v)
   for(const i of l.gaps)this.gaps.add(i)
   s.gaps=this.gaps.size;s.grind=max(s.grind,l.grind);s.manual=max(s.manual,l.manual)
   this.event('bank',{amount,ids:[...l.ids],names:[...l.names],mult:this.mult})
   this.resetLine();this.bankTime=0;this.check()
 }
 bail(why){
   const p=this.p
   if(p.bail)return
   p.bail=true;p.ground=false;this.recover=this.extras[3]?2.9:1.95
   if(this.air)this.stats.bailDistance=max(this.stats.bailDistance,this.air.travel)
   this.stats.clean=0;this.check()
   this.event('bail',{why,lost:this.score})
   this.resetLine();this.bankTime=0;this.buffer=null
 }
 respawn(){
   const safe=this.lastSafe
   this.spawn()
   const p=this.p
   if(safe && Math.abs(safe.z)<40 && Math.abs(safe.x)<28 && this.park.floor(safe.x,safe.z)<.1){
      Object.assign(p,safe);this.heading=safe.yaw
   }
   this.event('reset')
 }
 turnAround(){
   const p=this.p
   if(!p.ground||p.grind||this.turnLock>0||p.bail)return
   this.heading+=PI;p.yaw=this.heading;this.turnLock=.55;p.speed=Math.min(4,p.speed);this.brakeTime=-1
   this.event('turn')
 }
 command(group,pose=0){
   const p=this.p
   if(p.bail){if(this.recover<(this.extras[3]?2.35:1.4))this.respawn();return}
   this.started=true
   if(group===5){
     if(p.grind){this.releaseRail();return}
     this.railHold={until:this.t+1.6,tr:tricks[40+pose]}
     if(!this.lockRail())this.event('arm',{text:'Rail ready'})
     return
   }
   if(group===6){
     if(p.manual){this.endBalance();return}
     const tr=tricks[48+pose]
     if(p.grind){this.manualHold=tr;this.releaseRail()}
     else if(p.ground)this.startBalance(tr)
     else {this.manualHold=tr;this.event('arm',{text:'Manual on landing'})}
     return
   }
   if(!p.ground&&!p.grind){
     if(this.grace>0&&this.air&&!this.air.popped){
       this.pop(tricks[(group%3)*8+pose],true);return
     }
     // Input queue accepts an early grab, but late releases can still bail.
     const tr=tricks[(group===1||group===4?32:24)+pose]
     if(this.anim){
       this.buffer={tr,until:this.t+.34};return
     }
     if(this.air)this.animate(tr)
     return
   }
   this.pop(tricks[(group%3)*8+pose])
 }
 animate(tr){
   const p=this.p;this.anim=tr;p.phase=0;p.trick=tr
   this.air.moves.push(tr);this.add(tr)
   this.event(tr.kind==='pop'?'pop':tr.kind,{trick:tr})
 }
 launch(vy,zone=null,vert=null){
   const p=this.p
   this.air={x:p.x,y:p.y,z:p.z,travel:0,height:0,zone,vert,moves:[],popped:false,fromRail:!!p.grind,fromManual:!!p.manual && !!this.manualScored,base:this.heading}
   p.ground=false;p.vy=vy;p.air=0;p.spin=0;p.trick=null;p.phase=0;this.grace=(zone||vert) ? .114 : 0
   this.rail=null;p.grind=false;p.manual=false;this.anim=null;this.bankTime=0
 }
 pop(tr,grace=false){
   const p=this.p
   const s=surface(this.park,p.x,p.z)
   const ramp=s.shape
   if(p.grind)this.lock=this.t+.26
   const lip=ramp && ramp.length-s.v < 1.65 && cos(this.heading-ramp.yaw)>.58
   if(!grace){
     if(lip&&ramp.type==='vert'&&p.speed>5.5)this.vert(s)
     else this.launch(0,lip&&ramp.type==='kicker'?ramp:null)
   }
   const a=this.air
   a.popped=true
   let vy=(7.18+2.85*p.charge)*this.rider.pop
   if(a.zone)vy+=p.speed*.219
   if(a.vert)vy=max(vy+4.8,p.vy+1.55)
   p.vy=vy;p.charge=0;this.grace=0
   if(a.vert)a.vert.vy=vy
   this.animate(tr)
 }
 vert(s){
   const p=this.p,shape=s.shape,vy=7.2+p.speed*.43
   this.launch(vy,null,{shape,vy,speed:p.speed,turned:false,heading:this.heading})
   p.speed=2.8;this.event('vert')
 }
 startBalance(tr){
   const p=this.p
   p.manual=true;p.ground=true;p.trick=tr;p.phase=0;p.charge=0
   this.balance=.06;this.holdTime=0;this.holdDist=0;this.bankTime=0
   this.manualScored=false;this.manualFromFlip=false;this.event('manual',{trick:tr})
 }
 endBalance(){
   const p=this.p;p.manual=false;p.trick=null;this.bankTime=.92;this.balance=0
 }
 lockRail(){
   const p=this.p
   if(!this.railHold || this.railHold.until<this.t || p.grind || this.t<this.lock||p.speed<1.5||p.bail||this.air?.vert)return false
   for(const r of this.park.rails){
     const a=p.x-r.x,b=p.z-r.z,dist=a*r.ux+b*r.uz,side=a*r.uz-b*r.ux
     if(dist<-.75||dist>r.length+.75||abs(side)>1.22)continue
     const d=clamp(dist,0,r.length),h=r.y+(r.y2-r.y)*d/r.length
     const dot=-r.ux*sin(this.heading)-r.uz*cos(this.heading),sign=dot<0?-1:1
     if(abs(dot)<.36||p.y>h+.51||p.y<h-1.18||p.vy>2.8||(sign>0?r.length-d:d)<.45)continue
     if(this.anim && p.phase<.77)continue
     if(this.air&&!this.land(true))return false
     if(p.manual)this.endBalance()
     this.heading=dir(r.ux*sign,r.uz*sign)
     this.rail={r,d,sign};p.grind=true;p.ground=false;p.vy=0;p.speed=max(p.speed,5)
     p.y=h;p.x=r.x+d*r.ux;p.z=r.z+d*r.uz;p.yaw=this.heading
     p.trick=this.railHold.tr;p.phase=0;this.railHold=null;this.holdTime=0;this.holdDist=0
     this.line.rails.add(r.id);this.add(p.trick);this.bankTime=0;this.balance=-.05
     this.event('grind',{trick:p.trick});return true
   }
   return false
 }
 releaseRail(){
   this.lock=this.t+.27;this.launch(1.9)
 }
 hold(dt,turn){
   const p=this.p
   this.holdTime+=dt;this.holdDist+=p.speed*dt
   this.balance+=dt*((.65+min(1,this.holdTime*.24))*this.balance+sin(3*this.holdTime+1.4)*.44+.12+turn*1.85)/this.rider.balance
   if(abs(this.balance)>1){this.bail('Lost balance');return}
   if(p.manual&&!this.manualScored){
     if(this.holdDist<.8)return
     this.add(p.trick);this.manualScored=true
     if(this.manualFromFlip)this.meter('flipManual',1)
   }
   this.line.points+=p.speed*dt*(p.grind?28:24)
   const k=p.grind?'grind':'manual';this.line[k]=max(this.line[k],this.holdDist)
 }
 land(rail=false){
   const p=this.p,a=this.air
   if(!a)return true
   const n=round(p.spin/PI),error=abs(p.spin-n*PI)
   if(this.anim&&p.phase<.76){this.bail(this.anim.kind==='grab'?'Held the grab too late':'Board still rotating');return false}
   if(error>.80){this.bail('Landed sideways');return false}
   const flip=a.moves.some(m=>m.kind==='flip'),grab=a.moves.some(m=>m.kind==='grab')
   if(n){
     if(abs(n)%2===1)p.switch=!p.switch
     this.add(tricks[55+min(4,abs(n))])
     if(abs(n)>4)this.line.names[this.line.names.length-1]=abs(n)*180+'°'
     this.meter('spin',abs(n)*180)
   }
   if(a.fromRail&&flip)this.meter('railFlip',1)
   if(a.fromManual&&flip)this.meter('manualFlip',1)
   if(grab&&flip)this.meter('flipGrab',1)
   if(a.vert){
     this.meter('vert',1);this.line.names.push('Vert air');this.line.points+=220
     if(grab)this.meter('vertGrab',1)
   }
   if(a.zone && a.zone.tag>=0){
     const tag=a.zone.tag,zone=this.park.zones.find(z=>z.ramp===a.zone)
     const [u,v]=local(a.zone,p.x,p.z)
     if(zone && v>=a.zone.length+zone.span-.12&&abs(u)<(tag===1?5:a.zone.width*.72)&&(!zone.room||p.y>=zone.room.h-.14)){
       this.line.gaps.add(tag);this.line.points+=tag?1200:500;this.line.names.push(gaps[this.park.id][tag])
       if(n)this.meter('gapSpin',1)
       this.event('gap',{text:gaps[this.park.id][tag]})
     }
   }
   this.meter('height',a.height);this.meter('distance',a.travel)
   const perfect=error<.17&&!this.anim&&(a.moves.length||n||a.vert)
   if(perfect){this.line.flags.perfect=(this.line.flags.perfect||0)+1;this.line.points+=65}
   p.ground=true;p.yaw=this.heading;p.vy=0;p.land=1;p.spin=0;p.air=0
   this.air=null;this.anim=null;this.buffer=null;p.trick=null;this.grace=0
   if(this.line.names.length)this.bankTime=.94
   this.event(perfect?'perfect':'land')
   if(!rail&&this.manualHold){
     this.startBalance(this.manualHold);this.manualFromFlip=flip;this.manualHold=null
   }
   return true
 }
 collect(){
   const p=this.p,s=this.stats
   for(const item of this.park.items){
     if(this.found.has(item.id)||abs(item.y-p.y-.69)>(item.type==='cone'?.75:1.5)||hypot(item.x-p.x,item.z-p.z)>(item.type==='cone'?1.15:1.55))continue
     this.found.add(item.id)
     if(item.type==='cone')s.cones++
     if(item.type==='letter')s.letters++
     if(item.type==='tape')s.tape++
     this.event(item.type==='tape'?'secret':item.type==='cone'?'bonk':'collect',{item,
      text:item.type==='tape'?rooms[this.park.id]:item.type==='cone'?'Cones  '+s.cones+' / 3':Array.from('SHRED',(c,i)=>this.found.has(i)?c:'–').join(' ')})
     this.check()
   }
 }
 step(dt,input){
   this.t+=dt;this.seq++
   const p=this.p
   if(p.bail){this.recover-=dt;if(this.recover<=0)this.respawn();return}
   const turn=clamp(input.turn||0,-1,1),push=clamp(input.push||0),brake=clamp(input.brake||0)
   if(push||abs(turn)>.2)this.started=true
   if(this.started)this.time+=dt
   this.turnLock-=dt;this.grace-=dt
   p.land=max(0,p.land-dt*4.6);p.charge=input.charge&&(!this.air||this.grace>0)?min(1,p.charge+dt*2.15):0
   if(p.manual||p.grind)this.hold(dt,turn)
   if(p.bail)return
   if(p.grind){
     const {r,sign}=this.rail
     p.speed=max(3,p.speed-dt*(.55+brake*5))
     let d=clamp(this.rail.d+=dt*sign*p.speed,0,r.length)
     p.x=r.x+r.ux*d;p.z=r.z+r.uz*d;p.y=r.y+(r.y2-r.y)*d/r.length
     p.pitch=Math.atan2((r.y2-r.y)*sign,r.length)
     p.lean=this.balance;p.vx=-sin(this.heading)*p.speed;p.vz=-cos(this.heading)*p.speed
     if(d<=0 || d>=r.length)this.releaseRail()
     this.collect();return
   }
   if(p.ground){
     const speedCurve=clamp(p.speed/this.speedMax)
     if(!p.manual)this.heading-=turn*dt*(3.3-speedCurve*1.44)
     else this.heading-=turn*dt*.29
     p.lean+=(turn-p.lean)*min(1,7*dt)
     const accel=push*(10.6-speedCurve*4.6)*(this.extras[4]?1.45:1)
     p.speed=clamp(p.speed+dt*(accel-(push>0?.55:1.26)-brake*17),0,this.speedMax)
     this.brakeTime=brake>.55&&p.speed<.12?this.brakeTime+dt:0
     if(this.brakeTime>.38)this.turnAround()
     p.yaw=this.heading
     if(this.bankTime>0&&(this.bankTime-=dt)<=0)this.bank()
   }else if(this.air){
     const a=this.air
     p.air+=dt
     if(this.anim){
       p.phase=min(1,p.phase+dt/this.anim.duration)
       if(p.phase>=1){this.anim=null;p.trick=null;if(this.buffer&&this.buffer.until>=this.t){this.animate(this.buffer.tr);this.buffer=null}}
     }
     p.spin+=turn*dt*7.9
     if(abs(turn)<.12){
       const target=round(p.spin/PI)*PI
       if(abs(target-p.spin)<1.02)p.spin+=(target-p.spin)*min(1,dt*12)
     }
     p.lean+=(turn*.3-p.lean)*min(1,dt*6)
     p.vy-=G*dt*(this.extras[0]?.7:1)
     if(a.vert){
       const v=a.vert
       if(!v.turned&&p.vy<=0){this.heading=v.heading+PI;v.turned=true}
       p.speed=v.turned?3.35:1.64
       const progress=clamp((1-p.vy/v.vy)*.5)
       p.yaw=v.heading+PI*clamp((progress-.26)*2.05)+p.spin
       p.pitch=cos(progress*PI)*.75
     }else{
       p.yaw=this.heading+p.spin
       p.pitch+=(-p.pitch+clamp(p.vy*.026,-.32,.32))*min(1,dt*7)
     }
   }
   p.vx=-sin(this.heading)*p.speed;p.vz=-cos(this.heading)*p.speed
   let x=p.x+p.vx*dt,z=p.z+p.vz*dt,y=p.y+p.vy*dt
   const room=this.park.room
   if(p.y>=room.h-.1){
     const [u,v]=local(room,x,z)
     if(v>0&&v<room.length+1&&abs(u)<room.width/2+1&&(v>room.length-.6||abs(u)>room.width/2-.4)){
       if(v>room.length-.6||p.y<room.h+.45){
         this.heading+=PI;p.speed*=.48
         ;[x,z]=world(room,clamp(u,-4.4,4.4),min(v,room.length-.77))
       }
     }
   }
   if(abs(x)>31.5||abs(z)>43.4){
     if(abs(x)>31.5)this.heading=-this.heading
     if(abs(z)>43.4)this.heading=PI-this.heading
     x=clamp(x,-31.45,31.45);z=clamp(z,-43.35,43.35);p.speed*=.7
   }
   let s=surface(this.park,x,z)
   const old=surface(this.park,p.x,p.z)
   const hit=s.h-y
   if(hit>.36 && !(s.shape?.type==='vert'&&s.shape===old.shape)){
     if(p.speed>6.8||!p.ground){this.bail(s.shape===room?'Charge and pop at the striped lip':'Clipped the ledge');return}
     this.heading+=PI;p.speed=2.2
     return
   }
   p.x=x;p.z=z
   if(p.ground){
     const f=s.shape
     const slope=(s.h-p.y)/max(.05,p.speed*dt)
     p.pitch+=(Math.atan(slope)-p.pitch)*min(1,dt*17)
     if(f?.type==='vert' && f.length-s.v<.42 && cos(this.heading-f.yaw)>.4){
        if(p.speed>5.5){p.y=s.h;this.vert(s)}
        else {this.heading+=PI;p.speed=max(p.speed,3.5);p.y=s.h}
     }else if(hit<-.21){
       const exit=old.shape
       if(exit?.type==='kicker' && old.v>=exit.length-.38&&cos(this.heading-exit.yaw)>.4){
         this.launch(3.25+p.speed*.28,exit)
       }else this.launch(.05)
     }else{
       p.y=s.h
       if(f?.type==='vert'&&slope<-.04)p.speed=min(this.speedMax,p.speed+dt*4.3)
       if(!f&&!p.manual&&p.speed>2&&this.seq%28===0){
         const bx=x-p.vx*.36,bz=z-p.vz*.36
         if(this.park.floor(bx,bz)===0)this.lastSafe={x:bx,y:0,z:bz,yaw:this.heading}
       }
     }
   }else if(this.air){
     const a=this.air
     p.y=y;a.height=max(a.height,p.y-a.y);a.travel=hypot(p.x-a.x,p.z-a.z)
     if(hit>=-.006 && p.vy<=0){
       p.y=s.h
       if(a.vert)p.speed=a.vert.speed*.88
       if(!this.land())return
     }
   }
   this.lockRail();this.collect()
 }
}
