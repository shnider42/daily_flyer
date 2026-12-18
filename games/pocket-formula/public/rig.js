'use strict'

// Circuit guest damage. The rig and its detached parts belong to the chassis,
// while a thrown rider keeps their own race entry and recovery state.
const Rig=(()=>{
  const {abs,min,max,sin,cos,round}=Math
  const q=x=>round(x*1000)/1000
  const broken=c=>c.d.out&&c.d.out!=='Driver hit'
  function init(c){
    if(c.kind==='chariot')c.rig={horses:15,wheels:3,loose:[],debris:[],runaway:0}
    if(c.kind==='pod')c.rig={engines:3,integrity:[1,1],debris:[]}
    if(c.rig)c.d.remaining=Infinity
  }
  function part(c,type,side){
    const x=type==='wheel'?-2.35:1.1,y=side*(type==='wheel'?1.14:1.26)
    const a=cos(c.yaw),b=sin(c.yaw)
    c.rig.debris.push({type,side,s:c.s+x*a-y*b,t:c.t+x*b+y*a,z:.65,yaw:c.yaw,
      v:c.v*.67*a,u:c.u*.5+side*5,rise:type==='wheel'?4.3:2.8,age:0})
  }
  function release(c,side){
    const r=c.rig
    for(const index of side<0?[0,1,2,3]:[3,2,1,0]){
      const bit=1<<index
      if(!(r.horses&bit))continue
      r.horses&=~bit
      const lane=index-1.5
      r.loose.push({index,s:c.s+1.8*cos(c.yaw)-lane*sin(c.yaw),t:c.t+lane*cos(c.yaw)+1.8*sin(c.yaw),
        yaw:c.yaw,age:0,v:clamp(c.v,7,20)})
      return
    }
  }
  function cart(c,zone,side,load,timed){
    const r=c.rig,d=c.d,bit=side<0?1:2
    if(zone==='front'||load>=16&&zone==='side'){
      const lost=load>=34?4:load>=19?2:load>=9?1:0
      for(let i=0;i<lost;i++)release(c,side)
    }
    if(zone!=='front'&&load>=(zone==='side'?11:24)&&r.wheels&bit){
      r.wheels&=~bit
      part(c,'wheel',side)
    }
    // Timed laps have no runner input or rescue. An ejection ends this run.
    if(load>=18&&!c.walk&&!r.throw){
      if(timed)d.out='Driver thrown'
      else r.throw={yaw:c.yaw,speed:c.v,tries:0}
    }
    if(!r.horses)d.out='Team broke loose'
    else if(!r.wheels)d.out='Axle collapsed'
    else if(load>=35||d.body>=1)d.out='Cart splintered'
    if(broken(c))r.runaway=0
  }
  function turbine(c,zone,side,load){
    const r=c.rig,d=c.d
    for(const i of [0,1]){
      const sign=i?1:-1,bit=1<<i
      if(!(r.engines&bit))continue
      const force=side===sign?1:zone==='side'?.09:.46
      r.integrity[i]=max(0,r.integrity[i]-force*max(0,load-1.4)/11.5)
      if(!r.integrity[i]){
        r.engines&=~bit
        part(c,'engine',sign)
        c.boosting=false;c.energy=min(c.energy,.4)
      }
    }
    if(!r.engines)d.out='Turbines lost'
    else if(load>=24||d.body>=1)d.out='Pod ruptured'
    if(broken(c)){d.fire=true;d.blast=load>=31}
  }
  function impact(c,zone,side,severity,speed,timed=false){
    const d=c.d
    if(broken(c)||speed<1.4)return
    const team=c.kind==='chariot'
    const armour=c.chaos?.motor?.armour??1
    const load=speed*(d.level==='basic'?.94:d.level==='hardcore'?1.16:1)/armour
    // A frontal snag acts on the harness. A blow at the axle can take
    // exactly one wheel without releasing a horse or dismounting the rider.
    d.body=min(1,d.body+max(0,load-2)/(team?39:27))
    if(zone!=='side')d[zone]=min(.99,d[zone]+load/42)
    c.impact=max(c.impact,severity)
    if(c===me)impactPulse=max(impactPulse,severity)
    if(team)cart(c,zone,side,load,timed)
    else turbine(c,zone,side,load)
    if(broken(c)&&!c.walk){
      c.slide={along:c.skating?.along??(c.reverse?-1:1)*c.v*cos(c.yaw),spin:side*min(4,load*.082)}
      c.skating=null
    }
  }
  function eject(c,cars){
    const r=c.rig,fall=r.throw
    if(c.walk||c.finished){delete r.throw;return}
    if(!Foot.startOnFoot(c,cars)){
      if(++fall.tries>45)delete r.throw
      return
    }
    delete r.throw
    c.bash=c.drift=0;c.boosting=false;c.engineOff=true
    c.skating=c.slide=null
    const w=c.walk
    Foot.knock(c,cars,{s:w.s-cos(fall.yaw),t:w.t-sin(fall.yaw)})
    if(!c.human)Temper.down(c)
    if(!broken(c)&&r.horses&&r.wheels&&fall.speed>3){
      r.runaway=3.75
      c.v=min(23,fall.speed);c.yaw=angle(fall.yaw)
    }
  }
  function runaway(c,dt){
    const r=c.rig
    r.runaway=max(0,r.runaway-dt)
    const goal=(r.wheels===3?14:8)*min(1,r.runaway/1.5)
    c.v=clamp(c.v+clamp(goal-c.v,-dt*12,dt*3),0,25)
    c.yaw=angle(c.yaw+clamp(-c.yaw,-dt*2,dt*2))
    const steer=clamp(-c.t*.65+1.3*sin(r.runaway*2.6+c.id),-3,3)
    c.u+=(steer-c.u)*min(1,dt*5)
    c.s+=dt*c.v*cos(c.yaw)/max(.55,1-at(c.s).k*c.t)
    c.t+=dt*c.u
    const side=c.t<0?-1:1,limit=barrier(c.s,side)-stockSpan(c,side)
    if(abs(c.t)>limit)wallContact(c,side,limit)
    if(!r.runaway||broken(c)){
      r.runaway=0;c.v=c.u=0
      // If an unattended team crossed the stripe, the driver must reach
      // the next physical gate. Remounting cannot complete the lost lap.
      if(c.s>=(c.completed+1)*L)c.s-=L
    }
  }
  function animate(c,dt){
    const r=c.rig
    if(r.loose?.length)r.loose=r.loose.filter(h=>{
      h.age+=dt
      const sign=h.index<2?-1:1
      // Peel toward the clear side. A released horse leaves the racing lane
      // at a canter and eases to a walk before the marshal recovers it.
      const offset=sign*max(1,Foot.wall(h.s,sign)-1.2-abs(1.5-h.index))
      h.v+=clamp((h.age<3.5?18:4)-h.v,-6*dt,6*dt)
      const lateral=clamp(offset-h.t,-4,4)
      h.yaw=Math.atan2(lateral,h.v)
      h.s+=dt*h.v/max(.55,1-h.t*at(h.s).k)
      h.t=clamp(h.t+dt*lateral,-Foot.wall(h.s,-1)+.65,Foot.wall(h.s,1)-.65)
      return h.age<7
    })
    if(r.debris.length)r.debris=r.debris.filter(b=>{
      b.age+=dt
      b.rise-=11*dt;b.z+=b.rise*dt
      if(b.z<0){b.z=0;b.rise=b.rise< -1.3?-b.rise*.43:0}
      const drag=max(0,1-dt*(b.z?.26:b.type==='wheel'?1.2:2.8))
      b.v*=drag;b.u*=drag;b.s+=b.v*dt;b.t+=b.u*dt
      const side=b.t<0?-1:1,edge=Foot.wall(b.s,side)-.53
      if(abs(b.t)>edge){b.t=side*edge;b.u*=-.34}
      b.yaw=angle(b.yaw+b.side*dt*5*drag)
      return b.age<6
    })
  }
  function after(cars,dt){
    for(const c of cars)if(c.rig){
      if(c.rig.throw)eject(c,cars)
      animate(c,dt)
    }
  }
  function snapshot(c){
    const r=c.rig
    if(!r)return null
    const position=b=>({s:q(b.s),t:q(b.t),yaw:q(b.yaw),age:q(b.age)})
    return {...(c.kind==='chariot'?{horses:r.horses,wheels:r.wheels,runaway:q(r.runaway),
      loose:r.loose.map(h=>({...position(h),index:h.index,v:q(h.v)}))}:
      {engines:r.engines,integrity:r.integrity.map(q)}),
      debris:r.debris.map(b=>({...position(b),type:b.type,side:b.side,z:q(b.z)}))}
  }
  return {init,impact,runaway,after,snapshot}
})()
