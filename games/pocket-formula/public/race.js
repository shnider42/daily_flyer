'use strict'
const colors=['#ff3b33','#32ddff','#ff9324','#a287ff','#eeeeef','#d7ff20']
let cars,me,clock,count,particles,contacts,retireTime,impactPulse
function reset(level,random=Math.random){
  cars=colors.map((color,id)=>{
    const c={color,id,s:-7-id*8,t:id%2?3:-3,v:0,u:0,wallLock:0,
      gravel:false,gravelTime:0,dust:0,finished:false,retired:0,yaw:0}
    Damage.init(c,level,random)
    return c
  })
  me=cars[5];clock=retireTime=impactPulse=0;count=3;particles=[];contacts=new Set()
}
function position(){return 1+cars.filter(c=>!c.d.out&&c.s>me.s).length}
function scatter(c,type,side,index=0,zone='side'){
  const wheel=type==='wheel',spark=type==='spark',sand=type==='sand'
  const n=spark?9:type==='shard'?4:1
  const p=point(c.s+(zone==='front'?2:zone==='rear'?-2:index<2?1.5:-1.5),c.t+side)
  for(let j=0;j<n && particles.length<180;j++){
    const v=c.v*(sand?.08:wheel?.8:.48)+Math.random()*4
    const u=(Math.random()-.5)*(spark?14:7)+side*(wheel?6:2)
    particles.push({type,color:c.color,x:p.x,y:p.y,age:0,angle:Math.random()*6,
      life:sand?.85:wheel?4:spark?.15+Math.random()*.32:2.6,
      vx:cos(p.a)*v-sin(p.a)*u,vy:sin(p.a)*v+cos(p.a)*u})
  }
}
function particlesStep(dt){
  for(let c of cars){
    for(const e of c.d.events) scatter(c,e.type,e.side,e.index,e.zone)
    c.d.events.length=0
    if(c.gravel&&c.v>3&&(c.dust-=dt)<=0){
      scatter(c,'sand',1,3);scatter(c,'sand',-1,2);c.dust=.045
    }
  }
  for(let p of particles){
    p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt
    const decay=1-dt*(p.type==='wheel'?.56:2.3)
    p.vx*=decay;p.vy*=decay;p.angle+=dt*(p.type==='wheel'?7:12)
  }
  if(particles.length)particles=particles.filter(p=>p.age<p.life)
}
function hit(c,zone,side,severity){
  Damage.impact(c,zone,side,severity)
  if(c===me)impactPulse=max(impactPulse,severity)
}
function drive(c,dt,turn,throttle){
  if(c.finished)return
  const p=at(c.s),ai=c!==me
  if(c.d.out){
    c.retired+=dt
    c.v=max(0,c.v-dt*(15+c.v*.92))
    c.u*=1-dt*3
    c.s+=dt*c.v
    c.t=clamp(c.t+dt*c.u,1.5-barrier(c.s,-1),barrier(c.s,1)-1.5)
    c.yaw+=Math.sign(c.t||1)*dt*min(1.4,c.v*.042)
    return
  }
  if(ai){
    let target=p.safe*(.895-c.id*.026)
    let lane=sin(c.s*.008+c.id*2)*2.7+clamp(at(c.s+18).k*250,-3,3)
    for(const b of cars)if(!b.finished&&!b.d.out&&b.s>c.s&&b.s-c.s<22&&abs(b.t-c.t)<3.8){
      lane=b.t>0?-4:4
      if(b.s-c.s<10)target=min(target,b.v)
    }
    // Avoid turning into a car that is still alongside.
    for(const b of cars)if(b!==c&&!b.finished&&!b.d.out&&abs(c.s-b.s)<7){
      lane=c.t<b.t?min(lane,b.t-3.25):max(lane,b.t+3.25)
    }
    lane=clamp(lane,-6,6)
    turn=clamp((lane-c.t)*.42,-1,1)
    throttle=clamp((target-c.v)*.5,-1,.85-c.id*.045)
  }
  const health=Damage.step(c,dt,throttle)
  if(c.d.out)return
  c.wallLock=max(0,c.wallLock-dt)
  const off=abs(c.t)>8.6
  c.gravel=gravel(c.s,c.t)
  c.gravelTime=c.gravel?c.gravelTime+dt:0
  // Let a slow car crawl out of gravel. A fast car retains its lateral
  // momentum while longitudinal drag builds and braking effectiveness falls.
  const loose=c.gravel?clamp(c.v/32,.18,1):0
  const grip=health.grip*(1-.8*loose)
  const drag=c.gravel?min(41,c.v*1.05):off?c.v*.76:0
  const force=throttle>0?12*health.power*(1-.65*loose):20*health.braking*(1-.6*loose)
  c.v=clamp(c.v+dt*(force*throttle-1.1-.00132*c.v*c.v-health.drag-drag),0,91)
  let slide=ai?0:clamp(-p.k*c.v*c.v*.37,-22,22)
  const lateral=turn*11*grip+slide+health.pull-(off?c.t*.49:0)+loose*2*sin(clock*16)
  c.u+=(lateral-c.u)*min(1,dt*(1+5*grip))
  c.yaw=clamp(c.u/(c.v+15),-.34,.34)+loose*.13*sin(c.gravelTime*9)
  c.t+=c.u*dt*min(1,c.v/10)
  c.s+=c.v*dt*clamp(1+c.t*p.k,.85,1.15)
  const side=c.t>0?1:-1,limit=barrier(c.s,side)-1.35
  if(abs(c.t)>=limit){
    // The barrier also slopes inward at the end of a gravel trap.
    const normal=max(0,side*c.u*min(1,c.v/10)+c.v*(barrier(c.s-2,side)-barrier(c.s+2,side))/4)
    const severity=clamp((normal+.045*c.v)/22,0,1)
    if(c.wallLock<=0&&severity>.05){
      hit(c,normal>14&&abs(c.yaw)>.26?'front':'side',side,severity)
      c.wallLock=.85
      c.v*=1-.52*severity
    }
    c.t=side*(limit-.07);c.u=-side*min(12,normal*.42)
  }
}
function collide(){
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++){
    const a=cars[i],b=cars[j],key=i*6+j
    const ds=abs(a.s-b.s),dt=abs(a.t-b.t)
    if(ds>6.2||dt>3.1){contacts.delete(key);continue}
    if(a.finished||b.finished||a.d.out||b.d.out||ds>=5.55||dt>=2.62)continue
    const side=a.t>b.t?-1:1,back=a.s<b.s?a:b,front=back===a?b:a
    const deltaV=max(0,back.v-front.v)
    const nose=ds>4.5&&5.55-ds<2.62-dt
    if(!contacts.has(key)){
      const closing=max(0,side*(a.u-b.u))
      const severity=clamp(nose?deltaV/34+closing/65:closing/21+deltaV/78,0,1)
      hit(a,nose?(a===back?'front':'rear'):'side',side,severity)
      hit(b,nose?(b===back?'front':'rear'):'side',-side,severity)
      contacts.add(key)
    }
    if(nose){
      back.s=front.s-5.56
      back.v-=deltaV*.7;front.v=min(91,front.v+deltaV*.33)
    }else{
      const d=(2.63-dt)*.5*side
      a.t-=d;b.t+=d
      const push=side*max(0,side*(a.u-b.u))*.56
      a.u-=push;b.u+=push
    }
  }
}
function simulate(dt,turn,throttle){
  count-=dt
  if(count>0)return
  if(!me.d.out)clock+=dt
  impactPulse=max(0,impactPulse-dt*2)
  for(const c of cars)drive(c,dt,turn,throttle)
  collide();particlesStep(dt)
  for(const c of cars)if(c!==me&&!c.d.out&&c.s>=L){c.finished=true;c.s=L+10}
  if(me.d.out){retireTime+=dt;return retireTime>3.2?'retired':null}
  if(me.s>=L)return 'done'
}
