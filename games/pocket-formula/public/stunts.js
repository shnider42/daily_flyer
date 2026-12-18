'use strict'

// Side games stay with the walker. Neither the target nor the pursuer is
// a race vehicle, and only the ordinary Track Crew score can change.
const Stunts=(()=>{
  const {abs,atan2,cos,sin,hypot,min,max,sign,PI}=Math
  const actions=['invade','chute']
  const allowed=c=>raceActivities&&count<=0&&!c.finished&&!c.pit&&!c.rescue?.absent&&!Rescue.busy(c)
  const free=w=>w.post&&!w.hit&&!w.gust&&!w.jump&&!w.safe&&!w.kart&&!w.scoot&&
    !w.kit&&!w.camera&&!w.theft&&w.ride==null&&!w.work&&!w.returning
  function canInvade(c){
    if(!mixedSeries||!allowed(c))return false
    const w=c.walk
    return w?!!(w.invasion||free(w)&&!w.invadeWait&&!w.shield):!!c.d.out&&!c.crew?.invadeWait&&Foot.canExit(c)
  }
  function canChute(c){
    const w=c.walk,k=c.kart
    if(!allowed(c)||!w)return false
    if(w.chute)return !!(w.chute.open&&!w.chute.flared)
    // The practice park has its own floor coordinates and respawn.
    if(w.kart)return !!(k?.comet&&!k.park&&
      (k.pilot?!k.pilot.landed&&k.pilot.z>.55:k.occupied&&(k.z>.55||k.blaze)))
    return !!(free(w)&&!w.chuteWait&&!w.invasion)
  }
  // Find a clear spot on the opposite shoulder, or a landing pad a
  // short glide ahead. Do not aim at a parked car or a pit opening.
  function target(w,cars,cross){
    const side=(sign(w.t)||1)*(cross?-1:1)
    for(const d of (cross?[5,-5,9,-9,0]:[12,8,15,5,-6])){
      const s=w.s+d
      const t=side*min(cross?13:4,Foot.wall(s,side)-2)
      if(!Foot.refuge(s,side)||Foot.contact(s,t,cars))continue
      if(cars.some(b=>b.walk?.post&&TrackCrew.distance(b.walk.post,{s,t})<3.4))continue
      return {s,t}
    }
  }
  function finish(c,text,score=0){
    const w=c.walk
    delete w.invasion
    w.invadeWait=c.crew.invadeWait=4
    if(score)TrackCrew.award(c,score,text)
    else TrackCrew.tell(w,text)
  }
  function invade(c,cars){
    const w=c.walk
    if(w.invasion)return finish(c,'Invasion called off')
    const goal=target(w,cars,true)
    if(!goal)return TrackCrew.tell(w,'Shoulder blocked · Try further along')
    // Security comes from the runner's side, behind the crossing.
    const side=sign(w.t)||1
    for(const ds of [-6,6,-9,9]){
      const s=w.s+ds,t=side*(Foot.wall(s,side)-1.5)
      if(Foot.contact(s,t,cars)||!Foot.refuge(s,side))continue
      const guard={s,t,yaw:atan2(w.t-t,-ds),stride:0,speed:0,turn:side}
      const style=(c.id+(c.crew.invasions||0))%3
      c.crew.invasions=(c.crew.invasions||0)+1
      w.invasion={...goal,guard,style,time:9}
      w.hail=false
      w.instrument=null
      TrackCrew.tell(w,'Reach orange · Evade security!')
      return 'invade'
    }
    TrackCrew.tell(w,'No clear crossing here')
  }
  function chase(c,dt,cars){
    const w=c.walk,a=w.invasion,g=a.guard
    if(!allowed(c)||!free(w)||w.hail||w.instrument)return finish(c,'Invasion over')
    a.time-=dt
    if(a.time<=0)return finish(c,'Out of time!')
    if(TrackCrew.distance(w,a)<1.95)return finish(c,'Made it across!',6)
    if(a.time>8.4)return
    // Route around stopped traffic with the same steering as other
    // runners. Guards yield to live cars and never shove a driver.
    const scale=max(.55,1-at(g.s).k*g.t)
    const yaw=atan2(w.t-g.t,roadGap(w,g)*scale)
    const input=Temper.steer(g,g,yaw,1,cars,dt)
    const stride=dt*min(9.5,6.6+(8.4-a.time)*.6)
    const s=g.s+input.walkY*stride/scale,t=g.t+input.walkX*stride
    g.speed=0
    if(abs(t)<Foot.wall(s,sign(t)||1)-.65&&!Foot.contact(s,t,cars)){
      g.s=s;g.t=t;g.yaw=atan2(input.walkX,input.walkY)
      g.speed=dt?stride/dt:0;g.stride=(g.stride+2*PI*stride/3.1)%(2*PI)
    }
    if(TrackCrew.distance(w,g)<1.05)finish(c,'Caught by security!')
  }

  function launch(c,cars){
    const w=c.walk,k=w.kart&&c.kart,p=k?.pilot
    // Keep the ejected pilot's offset and height. Detach the empty
    // Comet from its respawn loop before switching to walking controls.
    if(k){
      const x=p?.x||0,y=p?.y||0
      w.s=k.s+y*cos(k.yaw)-x*sin(k.yaw)
      w.t=k.t+y*sin(k.yaw)+x*cos(k.yaw)
      w.z=p?p.z:k.z+1.1
      Kart.abandon(c)
    }
    const goal=target(w,cars,false)
    w.chute={goal,age:0,open:0,vz:k?max(4,min(9,p?p.vz:k.vz)):16,
      vx:k?sin(k.yaw)*min(k.v,12):0,vy:k?cos(k.yaw)*min(k.v,12):2.4}
    w.jump=.5
    w.hail=false
    w.instrument=null
    w.dash=w.speed=0
    TrackCrew.tell(w,'Steer · Flare just before landing')
    return 'chute'
  }
  function act(c,action,cars){
    if(action==='invade'&&canInvade(c)){
      if(!c.walk&&!Foot.startOnFoot(c,cars))return
      return invade(c,cars)
    }
    if(action!=='chute'||!canChute(c))return
    const a=c.walk.chute
    if(!a)return launch(c,cars)
    a.flared=true
    a.flare=1.6
    TrackCrew.tell(c.walk,'Brakes on!',.9)
  }
  function fly(c,dt,input,cars){
    const w=c.walk,a=w.chute
    a.age+=dt
    if(!a.open&&a.vz<=0)a.open=.001
    if(a.open){
      a.open=min(1,a.open+dt*3.5)
      if(a.flare)a.flare=max(0,a.flare-dt)
      a.vz+=((a.flare?-1.2:-3.15)-a.vz)*min(1,dt*9)
    }else a.vz-=14*dt
    w.z=max(0,w.z+a.vz*dt)
    const x=input.walkX||0,y=input.walkY||0
    const speed=(a.flare?2:a.open?8:4)/max(1,hypot(x,y))
    const blend=min(1,dt*(a.flare?10:a.open?4:2))
    a.vx+=(x*speed-a.vx)*blend
    a.vy+=(y*speed-a.vy)*blend
    w.s+=dt*a.vy/max(.55,1-at(w.s).k*w.t)
    w.t=clamp(w.t+dt*a.vx,.9-Foot.wall(w.s,-1),Foot.wall(w.s,1)-.9)
    w.speed=hypot(a.vx,a.vy)
    if(w.speed>.1)w.yaw=atan2(a.vx,a.vy)
    if(w.z>1.08||!a.open)return
    const body=Foot.contact(w.s,w.t,cars)
    if(body&&body!=='blocked'&&!w.shield){
      delete w.chute
      return Foot.fall(c,body,cars,dt)
    }
    if(w.z)return
    // Set down beside a parked chassis, never inside it. A completely
    // full lane still has a safe refuge on the non-pit side.
    if(body==='blocked'){
      const t=w.t
      let clear=false
      for(const dt of [1.8,-1.8,3.6,-3.6,5.4,-5.4]){
        const next=t+dt
        if(abs(next)>Foot.wall(w.s,sign(next)||1)-.9||Foot.contact(w.s,next,cars))continue
        w.t=next;clear=true;break
      }
      if(!clear){w.safe=true;w.t=-Pit.side*(Foot.wall(w.s,-Pit.side)+1.4)}
    }
    delete w.chute
    w.jump=w.speed=0
    w.chuteWait=c.crew.chuteWait=5
    const pad=a.goal&&TrackCrew.distance(w,a.goal)<2.15&&!body
    if(pad)TrackCrew.award(c,a.flare?8:4,a.flare?'Perfect landing!':'On target!')
    else if(a.flare&&!body)TrackCrew.award(c,1,'Soft landing')
    else TrackCrew.tell(w,body?'Missed the pad':'Touchdown · Flare below 2 m')
    return 'land'
  }
  function step(cars,dt){
    for(const c of cars){
      const w=c.walk
      // A trip through the cockpit must not reset the cooldown.
      if(c.crew?.invadeWait){
        c.crew.invadeWait=max(0,c.crew.invadeWait-dt)
        if(w)w.invadeWait=c.crew.invadeWait
      }
      if(c.crew?.chuteWait){
        c.crew.chuteWait=max(0,c.crew.chuteWait-dt)
        if(w)w.chuteWait=c.crew.chuteWait
      }
      if(w?.invasion)chase(c,dt,cars)
    }
  }
  // Exiting beside a wreck can put it directly between the walker and
  // the goal. Point around the nearest end until the runner clears it.
  function waypoint(c){
    const w=c.walk,a=w.invasion,ds=roadGap(w,c)
    if(abs(ds)>3.7||abs(w.t-c.t)>3.5||(w.t-c.t)*(a.t-c.t)>=0)return a
    const direction=abs(ds)>1?sign(ds):sign(roadGap(a,c))||1
    return {s:w.s+direction*5,t:w.t}
  }
  function hint(c){
    const w=c.walk,a=w?.invasion,b=w?.chute
    if(a&&waypoint(c)!==a)return 'Run past #'+c.number+' · '+a.time.toFixed(1)+'s'
    if(a)return 'Cross to orange · '+Math.ceil(TrackCrew.distance(w,a))+' m · '+a.time.toFixed(1)+'s'
    if(b)return (b.flare?'Flare!':b.flared?'Glide':w.z<2&&b.open?'Flare now!':'Steer · Flare below 2 m')+' · '+w.z.toFixed(1)+' m up'
    return ''
  }
  function snapshot(w,q){
    const a=w.invasion,b=w.chute,g=a?.guard
    const pos=p=>({s:q(p.s),t:q(p.t)})
    return {
      ...(w.invadeWait?{invadeWait:q(w.invadeWait)}:{}),
      ...(w.chuteWait?{chuteWait:q(w.chuteWait)}:{}),
      ...(a?{invasion:{...pos(a),style:a.style,time:q(a.time),guard:{
        ...pos(g),speed:q(g.speed),stride:q(g.stride),yaw:q(g.yaw)}}}:{}),
      ...(b?{chute:{goal:b.goal&&pos(b.goal),age:q(b.age),open:q(b.open),
        vx:q(b.vx),vy:q(b.vy),flared:!!b.flared,flare:q(b.flare||0)}}:{})
    }
  }
  return {actions,canInvade,canChute,act,fly,step,hint,waypoint,snapshot}
})()
