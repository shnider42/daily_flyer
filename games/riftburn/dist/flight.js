import * as T from './vendor/three.module.js'
import {breach,ascend,navigate,guidance} from './navigation.js'
import {makeCrawler,walkCrawler} from './crawlers.js'
import {lines} from './lines.js'
import {region,missions} from './region.js'
import {craft,thrust} from './craft.js'
import {installation,pulse} from './ground.js'
const V=T.Vector3, UP=new V(0,1,0),F=new V(0,0,-1)
const temp=new V(),clamp=(x,l,h)=>Math.min(h,Math.max(l,x)),rnd=()=>Math.random()-.5
const names={strider:'Spindle',burrower:'Chitin train',relay:'Uplink',reactor:'Reactor',gun:'Flak turret',scout:'Skirmisher',heavy:'Warden',boss:'Carrier',gate:'Sync gate'}
const radius={strider:9,burrower:10,relay:14,reactor:26,gun:11,scout:7.7,heavy:11,boss:30,gate:34}
const energy={strider:49,burrower:81,relay:112,reactor:235,gun:61,scout:27,heavy:74,boss:455}
const heights={strider:7,burrower:5,relay:27,gun:10,reactor:36,gate:37}
const objects={}
let flareMap
function flare(){
 if(!flareMap){
  const data=new Uint8Array(64*64*4)
  for(let k=0;k<4096;k++){
    const r=Math.min(1,Math.hypot(k%64-31.5,Math.floor(k/64)-31.5)/32)
    data.set([255,255,255,255*Math.pow(1-r,2.35)],k*4)
  }
  flareMap=new T.DataTexture(data,64,64);flareMap.needsUpdate=true
 }
 return flareMap
}
function shine(size,c){
 if(!objects['flare'+c])objects['flare'+c]=new T.Sprite(new T.SpriteMaterial({map:flare(),color:c,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 const sprite=objects['flare'+c].clone();sprite.scale.set(size,size,1);return sprite
}
function mesh(key,g,c){
 if(!objects[key])objects[key]=new T.Mesh(g(),new T.MeshBasicMaterial({color:c}))
 return objects[key].clone()
}
function gate(crest){
 const m=new T.Group()
 const ring=mesh('ring',()=>new T.TorusGeometry(33,1.75,7,32),0x13dcff)
 m.add(ring,mesh('edge',()=>new T.TorusGeometry(35,1,7,32),0x204d60))
 for(let i=0;i<8;i++){
  const p=mesh('clamp',()=>new T.BoxGeometry(6,4,5),0xe4fcff)
  p.position.set(Math.sin(i*.785398)*34,Math.cos(i*.785398)*34,0);p.rotation.z=-i*.785398;m.add(p)
 }
 if(crest){
  const emblem=new T.Mesh(new T.PlaneGeometry(32,32),new T.MeshBasicMaterial({map:crest,transparent:true,opacity:.86,side:T.DoubleSide,depthWrite:false}))
  m.add(emblem)
 }
 return m
}
export class Flight{
 constructor(id,options,sound,crest){
   this.id=id;this.spec=missions[id];this.options=options;this.sound=sound
   this.scene=new T.Scene()
   this.env=region(this.scene,id)
   this.camera=new T.PerspectiveCamera(71,1,.22,2450);this.camera.rotation.order='YXZ'
   this.player=craft('player');this.scene.add(this.player)
   this.pos=new V(0,id===1?37:49,548);this.forward=F.clone();this.right=new V(1,0,0)
   this.time=0;this.yaw=0;this.pitch=id===1?0:-.085;this.bank=0;this.speed=0;this.lateral=0
   this.shield=100;this.hull=100;this.boost=100;this.ammo=12;this.rearm=0
   this.nextShot=0;this.nextMissile=0;this.lastHit=-9;this.confirm=0;this.kills=0;this.points=0
   this.roll=0;this.rollReady=0;this.rollDir=1;this.dirHit=null
   this.step=0;this.enemies=[];this.depots=[];this.bolts=[];this.effects=[]
   this.phase=0;this.win=false;this.done=false;this.beep=0;this.shake=0;this.hot=false
   this.spec.objectives.forEach(([x,z],i)=>{
     const m=this.spawn(['relay','gate','reactor'][id],x,z,0,true,crest)
     m.order=i
   })
   this.spec.guns.forEach(([x,z])=>this.spawn('gun',x,z))
   this.spec.bases.forEach(([x,z])=>{
      const m=installation('depot')
      m.position.set(x,this.env.floor(x,z),z)
      this.depots.push({m,pos:m.position.clone().addScaledVector(UP,15),ready:0})
      this.scene.add(m)
   })
   for(let i=0;i<this.spec.air;i++){
      const [x,z]=[[78,235],[-177,108],[285,-160],[-290,-319],[140,-387],[-198,402],[195,339]][i]
      this.spawn(i%3===2?'heavy':'scout',x,z,75+i*5)
   }
   this.stage='surface'
   if(id===0){
     this.crawler('strider',43,384)
     this.crawler('burrower',243,52)
     this.crawler('strider',-277,-141)
   }else if(id===1){
     this.crawler('strider',-45,-288)
     this.crawler('burrower',300,-413)
   }else{
     this.pos.set(0,-84,184);this.pitch=-.11
     this.crawler('burrower',-118,373)
     this.crawler('strider',224,-142)
     breach(this)
   }
   this.intro=['night','ice','cave'][id]
   this.announce(id===1?'Fly through the marked gates':id===2?'Destroy the buried core':'Destroy the three uplinks',4.5)
   this.update(.001,{},1)
 }
 spawn(kind,x,z,y=0,goal=false,crest=null){
   const targetY=this.env.floor(x,z)
   const crawler=kind==='strider'||kind==='burrower'
   const m=crawler?makeCrawler(kind):y?craft(kind):kind==='gate'?gate(crest):installation(kind)
   m.position.set(x,y?Math.max(targetY+33,y):targetY,z)
   this.scene.add(m)
   const hp=(energy[kind]||1)*(kind==='boss'&&this.id===2?1.55:1)
   const e={kind,m,goal,air:!!y,dead:false,pos:m.position.clone().addScaledVector(UP,heights[kind]||0),r:radius[kind],
     hp,max:hp,next:this.time+3+Math.random()*4,seed:Math.random()*6.28,label:names[kind],home:m.position.clone(),vel:new V()}
   e.orbital=y>520;e.crawler=crawler
   if(kind==='gate'){
     m.position.copy(e.pos)
     const i=this.spec.objectives.findIndex(q=>q[0]===x&&q[1]===z)
     const [ax,az]=this.spec.objectives[i-1]||[0,548]
     m.rotation.y=Math.atan2(ax-x,az-z)
     e.normal=new V(0,0,1).applyQuaternion(m.quaternion)
   }
   this.enemies.push(e)
   return e
 }
 crawler(kind,x,z,below=false){
   const e=this.spawn(kind,x,z)
   e.below=below
   if(below){e.m.position.y=-144;e.pos.y=-144+heights[kind]}
   return e
 }
 radio(id,optional=false){
   if(optional&&this.time<(this.radioEnd||0)+2)return
   if(!optional)this.intro=null
   this.radioEnd=this.time+lines[id][1]
   this.announce(lines[id][2],lines[id][1])
   this.sound.say?.(id)
 }
 showMarker(e){
   if(e===this.goal)return true
   if(e.shielded)return false
   if(e.goal&&e!==this.goal&&this.stage!=='surface'&&this.phase===0)return false
   if(this.pos.y<-10)return e.below
   return !e.below&&!!e.orbital===(this.pos.y>520)
 }
 encore(){
   this.stage='encore';this.guide=null
   this.phase=2;this.done=this.win=false
   this.wave=0;this.shield=this.hull=100;this.ammo=12;this.lastHit=-9
   for(const b of this.bolts)this.scene.remove(b.m)
   this.bolts.length=0
   this.enemies=this.enemies.filter(e=>{
     if(e.air&&!e.dead)this.scene.remove(e.m)
     return !e.air&&!e.dead
   })
   this.nextWave()
 }
 nextWave(){
   this.wave++
   this.shield=Math.min(100,this.shield+28)
   this.ammo=Math.min(12,this.ammo+4)
   const count=Math.min(3+this.wave,10)
   this.enemies=this.enemies.filter(e=>!e.dead)
   for(let i=0;i<count;i++){
     const a=i*2*Math.PI/count+this.yaw
     const x=clamp(this.pos.x-Math.sin(a)*340,-632,632),z=clamp(this.pos.z-Math.cos(a)*340,-632,632)
     const kind=i===0&&this.wave%3===0?'boss':(i+this.wave)%3===0?'heavy':'scout'
     this.spawn(kind,x,z,this.pos.y>520?Math.min(1080,this.pos.y+47):Math.min(300,this.pos.y+47),true)
   }
   this.radio('wave')
   this.announce('Encore  /  Wave '+this.wave+'  /  Clear the sky',3)
   this.sound.fx('gate')
 }
 announce(message,length=2.3){this.message=message;this.until=this.time+length}
 obstructed(a,b){
   const dist=a.distanceTo(b),steps=Math.ceil(dist/6)
   for(let i=1;i<steps;i++){
    temp.lerpVectors(a,b,i/steps)
    if(this.env.solid(temp))return true
    if(this.id===1&&temp.z>-125&&temp.z<175&&((Math.abs(temp.x)<61&&temp.y>70&&temp.y<88)||(Math.abs(temp.x)>48&&Math.abs(temp.x)<61&&temp.y<87)))return true
   }
   return false
 }
 targets(){
   let best=Infinity,rank=Infinity,lock=null,goal=null
   for(const e of this.enemies){
     if(e.dead)continue
     const d=e.pos.distanceTo(this.pos)
     if(e.goal&&(e.kind!=='gate'||e.order===this.step)&&d<best){best=d;goal=e}
     if(e.kind==='gate'||e.shielded||d>610||!!e.orbital!==(this.pos.y>520))continue
     const align=this.forward.dot(temp.subVectors(e.pos,this.pos).normalize())
     const off=Math.acos(clamp(align,-1,1))-Math.atan2(e.r*.75,d)
     const r=off+d*.00016-(e.goal?.032:0)
     if(off<.46&&r<rank&&!this.obstructed(this.pos,e.pos)){
       rank=r;lock=e;e.off=off
     }
   }
   if(this.guide)goal=this.guide
   else if(this.stage==='core')goal=this.core
   this.goal=goal
   this.blocked=goal&&goal.kind!=='gate'&&goal.kind!=='waypoint'&&this.obstructed(this.pos,goal.pos)
   if(lock&&lock!==this.lock&&this.time>this.beep){this.sound.fx('lock',.48);this.beep=this.time+1.5}
   this.lock=lock
   this.aim=lock&&lock.off<(this.options.assist?.154:.007)?lock:null
 }
 emit(p,dir,type,target=null,speed=100){
   const m=type==='laser'?mesh(type,()=>new T.BoxGeometry(.44,.44,13),0x88ffff):
     type==='missile'?mesh(type,()=>new T.BoxGeometry(1.25,1.25,6),0xffe460):
      mesh(type,()=>new T.OctahedronGeometry(1.63),0xff2642)
   m.position.copy(p);m.quaternion.setFromUnitVectors(F,dir)
   if(type==='laser'){
     m.add(shine(6,0x33cfff))
   }else{
     m.add(shine(type==='missile'?17:23,type==='missile'?0xff8a22:0xff260f))
   }
   this.scene.add(m)
   this.bolts.push({m,dir,type,target,speed,life:type==='laser'?1.05:4.8})
 }
 burst(point,n=16,size=1,hit=false){
   const flash=shine(10,hit?0x94f8ff:0xff8a26)
   flash.position.copy(point)
   this.effects.push({m:flash,life:hit?.14:.52,start:hit?.14:.52,s:size*(hit?24:85),velocity:new V()})
   this.scene.add(flash)
   for(let i=0;i<n;i++){
     const t=i%4
     const spark=hit||i%3===0
     const m=spark?mesh('exp'+t,()=>new T.OctahedronGeometry(1),[0xfff9cb,0xffae21,0xff4b0a,0x54343b][t]):shine(1,[0xfc5413,0xff9d16,0xff360a,0xde1c04][t])
     const velocity=new V(rnd(),rnd()+.17,rnd()).multiplyScalar(43*size)
     m.position.copy(point)
     const life=(hit?.14:.48)*(1.2+Math.random())
     this.effects.push({m,velocity,life,start:life,s:size*(spark?(.5+Math.random()*1.55):(14+Math.random()*16))})
     this.scene.add(m)
   }
 }
 hurt(e,damage){
    if(e.dead||this.done||e.shielded)return
    e.hp-=damage;this.confirm=.125
    if(e.hp>0){this.sound.fx('hit',.35);return}
    e.dead=true;this.scene.remove(e.m)
    if(e.crawler)e.m.traverse(part=>{if(part.isInstancedMesh)part.dispose()})
    if(e.kind==='gate'){this.sound.fx('gate');this.points+=500;this.shield=Math.min(100,this.shield+15)}
    else{
      this.kills++;this.points+=e.goal?1000:e.air?250:175
      this.sound.fx(e.kind==='boss'?'boss':'explode',clamp(160/e.pos.distanceTo(this.pos),.3,1))
      this.burst(e.pos,e.goal?43:21,e.r*.121)
      if(e.air)this.ammo=Math.min(12,this.ammo+1)
    }
    if(e.core){
      this.stage='escape';this.shaftZ=-408;this.shield=Math.min(100,this.shield+38)
      this.radio('escape')
      return
    }
    if(e.goal){
      if(this.phase===2){
        if(!this.enemies.some(obj=>obj.goal&&!obj.dead)){this.points+=this.wave*250;this.nextWave()}
        return
      }
      if(this.phase===1){
       this.points+=Math.round(2000*this.hull*.01+1000*this.shield*.01)
       this.win=true;this.done=true;this.sound.fx('win');this.radio('success')
      }else if(++this.step===this.spec.objectives.length){
       if(this.id===1){
         this.phase=1;this.spawn('reactor',448,-96,0,true)
         this.ammo=Math.min(12,this.ammo+5);this.radio('reactor')
       }else if(this.id===0)breach(this)
       else ascend(this)
      }else this.announce(this.id===0&&this.step===1?'Follow gold  /  Climb over the ridge':this.spec.group+'  '+this.step+' / '+this.spec.objectives.length,2.5)
    }
 }
 damage(power,source){
    if(this.done||this.roll>.07||this.time-this.lastHit<.34)return
    power*=this.options.easy?.52:1
    this.dirHit=source.clone().sub(this.pos).normalize()
    this.lastHit=this.time;this.shake=.19;this.sound.fx('damage')
    this.shield-=power
    if(this.shield<0){this.hull=Math.max(0,this.hull+this.shield);this.shield=0}
    if(this.hull<=0){this.done=true;this.sound.fx('lose');this.radio('defeat')}
    else if(this.hull<70&&!this.warnHull){this.warnHull=true;this.radio('hull',true)}
    else if(this.shield<23&&!this.warnLow){this.warnLow=true;this.radio('low',true)}
 }
 move(dt,input){
   const dy=(input.turn||0)*dt*1.95+(input.dx||0)
   const dp=((input.tilt||0)*dt*1.58+(input.dy||0))*(this.options.invert?-1:1)
   this.yaw-=dy;this.pitch=clamp(this.pitch+dp,-1.5,1.5)
   if(input.level)this.pitch*=Math.exp(-6*dt)
   this.forward.set(-Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(this.yaw)*Math.cos(this.pitch))
   this.right.set(Math.cos(this.yaw),0,-Math.sin(this.yaw))
   this.bank+=(clamp(-dy/Math.max(.04,dt*3.2)-(input.slide||0)*.22,-.68,.68)-this.bank)*(1-Math.exp(-dt*5))
   this.roll=Math.max(0,this.roll-dt)
   if(input.roll&&this.time>this.rollReady){
      this.roll=.72;this.rollDir=input.turn<0||input.slide<0?1:-1;this.rollReady=this.time+2.3;this.sound.fx('roll')
   }
   const boost=this.hot=input.boost&&this.boost>1&&this.time>=(this.cool||0)
   this.boost=clamp(this.boost+dt*(boost?-32:14),0,100)
   if(this.boost<=1)this.cool=this.time+1.4
   let speed=boost?187:(input.drive||0)*((input.drive||0)<0?63:102)
   this.speed+=(speed-this.speed)*(1-Math.exp(-dt*7.5))
   this.lateral+=((input.slide||0)*74-this.lateral)*(1-Math.exp(-dt*7))
   const prev=this.pos.clone()
   this.pos.addScaledVector(this.forward,this.speed*dt).addScaledVector(this.right,this.lateral*dt)
   this.pos.y+=clamp(input.lift||0,-1,1)*dt*(this.pos.y>270?171:98)
   const d=Math.hypot(this.pos.x,this.pos.z)
   if(d>745){
      this.pos.x*=745/d;this.pos.z*=745/d
      if(this.time>this.until)this.announce('Boundary  /  turn toward the marker',1.35)
   }
   this.env.limits(this.pos,prev)
   for(const e of this.enemies){
    if(!e.dead&&!e.air&&e.kind!=='gate'&&this.pos.distanceTo(e.pos)<e.r+5){
       const v=this.pos.clone().sub(e.pos).normalize()
       this.pos.copy(e.pos).addScaledVector(v,e.r+5);this.env.limits(this.pos,prev)
    }
   }
   if(this.id===1){
     const e=this.enemies.find(e=>e.kind==='gate'&&e.order===this.step)
     if(e&&!e.dead&&Math.abs(temp.subVectors(e.pos,this.pos).dot(e.normal))<6&&temp.length()<34){
       this.hurt(e,1)
       if(this.step===4)this.announce('Bank right  /  Over the ice shelf')
     }
   }
   for(const depot of this.depots){
     if(this.time>depot.ready&&this.pos.distanceTo(depot.pos)<32&&(this.ammo<12||this.shield<96||this.hull<100)){
       depot.ready=this.time+22;this.ammo=12;this.shield=100;this.hull=Math.min(100,this.hull+35)
       this.warnHull=this.warnLow=false;this.radio('repair',true);this.sound.fx('heal')
     }
     depot.m.visible=this.time>=depot.ready;pulse(depot.m,this.time)
   }
   this.sound.engine(.18+Math.abs(this.speed)/106)
 }
 enemiesMove(dt){
   for(const e of this.enemies){
    if(e.dead)continue
    if(!!e.orbital!==(this.pos.y>520))continue
    if(e.kind==='gate'){
      const emblem=e.m.children[10]
      if(emblem){emblem.visible=e.order===this.step;emblem.material.opacity=clamp((this.pos.distanceTo(e.pos)-9)/60,0,.98)}
      continue
    }
    const dist=e.pos.distanceTo(this.pos),boss=e.kind==='boss',u=this.time*.39+e.seed
    if(e.air){
      const active=this.pos.y>0&&!!e.orbital===(this.pos.y>520)&&dist<(boss?640:435)
      const focus=active?this.pos:e.home
      const v=new V(Math.sin(u*(boss?.44:1)),0,Math.cos(u*(boss?.44:1))).multiplyScalar(boss?190:129)
      v.add(focus)
      v.y=Math.max(this.env.floor(v.x,v.z)+(boss?62:28),focus.y+(boss?38:16)+Math.sin(1.5*u)*23)
      if(this.id===1&&v.z<219&&v.z>-176)v.y=Math.max(v.y,136)
      v.y=e.orbital?clamp(v.y,720,1110):Math.min(v.y,352)
      v.sub(e.pos).clampLength(0,boss?42:60)
      e.vel.lerp(v,1-Math.exp(-dt*2.8))
      e.pos.addScaledVector(e.vel,dt)
      e.pos.y=Math.max(this.env.floor(e.pos.x,e.pos.z)+22,e.pos.y)
      if(this.id===1&&e.pos.z<189&&e.pos.z>-144)e.pos.y=Math.max(e.pos.y,104)
      e.m.position.copy(e.pos)
      e.m.rotation.order='YXZ'
      e.m.rotation.y=Math.atan2(e.pos.x-this.pos.x,e.pos.z-this.pos.z)
      e.m.rotation.x=clamp(Math.atan2(this.pos.y-e.pos.y,dist),-.6,.6)
      e.m.rotation.z=.26*Math.sin(u)*(boss?.3:1)
      thrust(e.m,.55,u)
    }else if(e.crawler){
      const w=this.time*.49+e.seed
      const x=e.home.x+Math.sin(w)*14,z=e.home.z+Math.cos(w)*27
      const y=e.below?-144:this.env.floor(x,z)
      e.vel.set(6.86*Math.cos(w),0,-13.23*Math.sin(w))
      e.pos.set(x,y+heights[e.kind],z);e.m.position.set(x,y,z)
      e.m.rotation.y=Math.atan2(-e.vel.x,-e.vel.z)
      if(dist<550&&!!e.below===(this.pos.y<0))walkCrawler(e.m,e.kind,this.time,e.vel.length(),e.below?undefined:this.env.floor)
      if(dist<205&&!this.sawCrawler&&this.time>9){this.sawCrawler=true;this.radio('hostile',true)}
    }else {
      pulse(e.m,this.time)
      if(e.kind!=='gun')continue
      e.m.rotation.y=Math.atan2(e.pos.x-this.pos.x,e.pos.z-this.pos.z)
    }
    if(!!e.below!==(this.pos.y<0))continue
    if(dist<(boss?590:e.crawler?256:365)&&this.time>e.next&&!this.obstructed(e.pos,this.pos)){
      const aim=this.pos.clone().sub(e.pos).addScaledVector(this.forward,this.speed*dist*.0032).normalize()
      for(let i=boss?-1:0;i<=(boss?1:0);i++){
        const d=aim.clone().addScaledVector(this.right,i*.105).normalize()
        const origin=e.crawler?e.pos.clone().addScaledVector(e.vel.clone().normalize(),e.kind==='strider'?4.1:8.1):e.pos
        this.emit(origin,d,boss?'heavy':'enemy',null,boss?176:e.crawler?116:138)
      }
      e.next=this.time+(boss?1.26:e.crawler?4.25:e.kind==='gun'?2.94:3.15)+Math.random()*.81
    }
   }
 }
 fire(dt,input){
   if(this.time-this.lastHit>5)this.shield=Math.min(100,this.shield+dt*4.2)
   this.rearm+=dt
   if(this.rearm>=6){this.rearm=0;this.ammo=Math.min(12,this.ammo+1)}
   if((input.fire||input.auto&&this.aim)&&this.time>this.nextShot){
     this.nextShot=this.time+.099;this.sound.fx('laser')
     const target=this.aim
     const aim=target?target.pos.clone().addScaledVector(target.vel,target.pos.distanceTo(this.pos)/740):this.pos.clone().addScaledVector(this.forward,255)
     for(let side of [-1,1]){
       const p=this.pos.clone().addScaledVector(this.right,side*2.83).addScaledVector(this.forward,3.5)
       p.y-=.92
       this.emit(p,aim.clone().sub(p).normalize(),'laser',target,742)
     }
   }
   if(input.missile&&this.time>this.nextMissile){
     if(this.ammo>0&&this.lock){
       this.nextMissile=this.time+.64;this.ammo--;this.sound.fx('missile')
       this.emit(this.pos.clone().addScaledVector(this.forward,4),this.forward.clone(),'missile',this.lock,316)
     }else {this.announce(this.ammo?'Face a target to lock':'Missiles recharging',1);this.nextMissile=this.time+.25}
   }
   for(let i=this.bolts.length-1;i>=0;i--){
     const b=this.bolts[i],p=b.m.position,start=p.clone(),rocket=b.type==='missile'
     b.life-=dt
     if(rocket&&b.target&&!b.target.dead){
      b.dir.lerp(temp.subVectors(b.target.pos,p).normalize(),1-Math.exp(-dt*11)).normalize()
      b.m.quaternion.setFromUnitVectors(F,b.dir)
     }
     p.addScaledVector(b.dir,b.speed*dt)
     if(this.env.solid(p)||this.obstructed(start,p))b.life=-1
     if(b.life>0){
       const closest=(pt,r)=>temp.copy(start).addScaledVector(b.dir,clamp(pt.clone().sub(start).dot(b.dir),0,b.speed*dt)).distanceToSquared(pt)<r*r
       if(b.type==='laser'||rocket){
         for(const e of this.enemies){
          if(e.dead||e.shielded||e.kind==='gate'||!closest(e.pos,e.r+(rocket?3:.65)))continue
          this.burst(p,rocket?10:2,rocket?1:.47,true)
          this.hurt(e,rocket?68:4.5);b.life=-1;break
         }
       }else if(closest(this.pos,6.4)){this.damage(b.type==='heavy'?17:11,start);b.life=-1}
     }
     if(b.life<=0){this.scene.remove(b.m);this.bolts.splice(i,1)}
   }
 }
 perspective(aspect){
   const cam=this.camera,p=this.pos,roll=this.roll>0?this.rollDir*Math.PI*(1+Math.cos(Math.PI*this.roll/.72)):0
   const chase=this.options.view===1
   const tilt=chase?-.16:0
   this.player.visible=chase;this.player.position.copy(p)
   this.player.rotation.set(this.pitch,this.yaw,this.bank+roll,'YXZ')
   thrust(this.player,.38+Math.abs(this.speed)/129,this.time)
   cam.aspect=aspect
   cam.fov=clamp(70+Math.max(0,1-aspect)*35+(this.hot?7:0),65,94)
   cam.updateProjectionMatrix()
   cam.position.copy(p)
   if(chase){
     const back=aspect<1?22:17
     cam.position.addScaledVector(this.forward,-back).addScaledVector(temp.crossVectors(this.right,this.forward),back*.39)
     if(this.id!==1&&(p.y<20||this.env.solid(cam.position)))this.env.limits(cam.position,p)
     else if(this.id===1)cam.position.y=Math.max(cam.position.y,this.env.floor(cam.position.x,cam.position.z)+3)
     if(this.id===1&&Math.abs(cam.position.x)<52&&cam.position.z<181&&cam.position.z>-128&&p.y<70)cam.position.y=Math.min(cam.position.y,67)
   }
   if(this.options.shake&&this.shake>0)cam.position.addScaledVector(this.right,rnd()*this.shake*4)
   cam.rotation.set(this.pitch+tilt,this.yaw,(chase?.24:.64)*this.bank+(chase?0:roll),'YXZ')
   cam.updateMatrixWorld()
   this.env.sky.position.copy(cam.position)
   this.env.environment(cam.position.y)
   for(const e of this.enemies)e.m.visible=!!e.orbital===(cam.position.y>520)
   for(const depot of this.depots)depot.m.visible=cam.position.y<=520&&this.time>=depot.ready
 }
 update(dt,input,aspect){
   this.time+=dt;this.env.clock.value=this.time
   this.shake=Math.max(0,this.shake-dt);this.confirm=Math.max(0,this.confirm-dt)
   if(!this.done){
    if(this.intro&&this.time>2.8)this.radio(this.intro)
    input=guidance(this,input)
    this.move(dt,input);navigate(this);this.enemiesMove(dt);this.targets();this.fire(dt,input)
   }
   for(let i=this.effects.length-1;i>=0;i--){
     const e=this.effects[i];e.life-=dt
     if(e.life<=0){this.scene.remove(e.m);this.effects.splice(i,1);continue}
     e.m.position.addScaledVector(e.velocity,dt);e.m.scale.setScalar(e.s*e.life/e.start);e.velocity.y-=dt*21
   }
   this.perspective(aspect)
 }
 clear(){
   const loaded=new Set()
   this.scene.traverse(m=>{if(m.geometry)loaded.add(m.geometry);if(m.material)loaded.add(m.material);if(m.isInstancedMesh)m.dispose()})
   for(const e of this.enemies)if((e.kind==='gate'||e.core)&&e.dead)e.m.traverse(m=>{if(m.geometry)loaded.add(m.geometry);if(m.material)loaded.add(m.material)})
   for(const v of loaded)v.dispose()
   this.scene.clear()
 }
}
