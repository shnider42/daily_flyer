'use strict'
// Positions are signed metres from the timing line. The same geometry is
// used for the painted lane and the route taken after a pit request.
const Pit=(()=>{
  const entry=-230,open=-180,limit=-80,release=72,exit=150
  const lane=16,stall=21,cap=80/3.6
  const box=id=>-50+id*18
  const {min,max,abs,sqrt}=Math
  const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  const ramp=s=>ease((s-open)/(limit-open))-ease((s-release)/(exit-release))
  const outer=s=>12.6+(24-12.6)*ramp(s)
  const path=s=>s<release?7+(lane-7)*ramp(s):6+(lane-6)*ramp(s)
  const relative=(c,b)=>wrap(b.s-c.s+L/2)-L/2

  function route(p,s){
    if(s<limit){
      // Join the guide line from the driver's actual position, even when
      // requested late or approaching on the other side of the straight.
      const blend=ease((s-p.start)/(limit-p.start))
      return p.offset+(path(s)-p.offset)*blend
    }
    if(s>release)return lane+(p.target-lane)*ease((s-release)/(exit-release))
    return lane+(stall-lane)*ease(1-abs(s-p.stop)/14)
  }

  function enter(c,laps){
    const lap=Math.ceil(c.s/L),line=lap*L,s=c.s-line
    if(!c.order||lap<1||lap>=laps||s<entry||s>open||Math.cos(c.yaw)<=0)return false
    c.pit={phase:'entry',remaining:0,line,start:s,offset:c.t,stop:box(c.id),
      box:c.order.box,repair:c.order.repair,target:6,served:false}
    c.order=null
    c.gravel=false
    c.gravelTime=c.steer=c.wallLock=c.tireSlip=0
    return true
  }

  function canMerge(c,cars,s){
    // Look ahead to where the access road joins the racing surface.
    // Stay behind the divider while a fast car on the right passes.
    const p=c.pit
    const eta=(release-s)/cap+2
    p.target=6
    for(const b of cars){
      if(b===c||b.finished||b.pit||b.t<2)continue
      const gap=relative(c,b)
      if(b.v<2){
        if(gap>32&&gap<90&&abs(p.target-b.t)<4)p.target=b.t<=6?10.5:1
        continue
      }
      const ahead=gap+eta*b.v*Math.cos(b.yaw)-(130-s)
      if(ahead>-20&&ahead<12)return false
    }
    return true
  }

  function step(c,dt,cars,laps){
    if(!c.pit&&!enter(c,laps))return false
    const p=c.pit,s=c.s-p.line
    if(p.phase==='service'){
      p.remaining=max(0,p.remaining-dt)
      if(p.remaining>1e-8)return true
      if(!p.served){
        Strategy.service(c,p.box,p.repair)
        c.stops++
        p.served=true
      }
      // Cars in a box are clear of the fast lane. Yield on release,
      // including to cars on another lap passing the same physical stall.
      for(const b of cars)if(b!==c&&b.pit&&b.pit.phase!=='service'){
        const gap=relative(c,b)
        if(gap>-27&&gap<8)return true
      }
      p.phase='lane'
    }
    // Cap speed against distance still available to brake, then follow
    // the car ahead. Seven metres covers rotated cars and the timing seam.
    let end=p.served?exit:p.stop
    let speed=s<limit?min(91,sqrt(cap*cap+82*(limit-s))):s<release?cap:39
    if(!p.served)speed=min(speed,sqrt(34*(p.stop-s)))
    if(p.served&&s<=release&&!canMerge(c,cars,s)){
      end=release
      speed=min(speed,sqrt(34*(release-s)))
    }
    for(const b of cars){
      if(b===c||!b.pit||b.pit.phase==='service')continue
      const gap=relative(c,b)
      if(gap<0||gap===0&&b.id>c.id)continue
      const room=max(0,gap-7.2)
      end=min(end,s+room)
      speed=min(speed,sqrt(b.v*b.v+38*room))
    }
    let v=min(c.v+10*dt,speed)
    if(s<limit&&s+v*dt>=limit)v=min(v,cap)
    const next=min(end,s+dt*v)
    c.v=max(0,min(v,(next-s)/dt))
    c.s=p.line+next
    const slope=(route(p,next+.01)-route(p,next-.01))/.02
    c.yaw=Math.atan(slope)
    c.t=route(p,next)
    c.u=c.v*Math.sin(c.yaw)
    if(!p.served&&next>=p.stop){
      c.v=c.u=c.yaw=0
      p.phase='service'
      p.remaining=Strategy.serviceTime(c,p.repair)
    }else if(next>=exit){
      c.pit=null
      c.u=c.yaw=0
    }else if(next>release)p.phase='exit'
    else if(next>=limit)p.phase='lane'
    return true
  }
  return {entry,open,limit,release,exit,lane,stall,cap,path,box,outer,step}
})()
