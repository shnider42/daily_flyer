'use strict'
// Positions are signed metres from the timing line. The same geometry is
// used for the painted lane and the route taken after a pit request.
const Pit=(()=>{
  const entry=-230,open=-180,limit=-96,release=72,exit=150
  const lane=16,stall=21,cap=80/3.6
  // Lane planning uses unsigned distances toward the garages. Mirror at
  // the road interface so service, queues and release all share one route.
  const side=()=>circuit==='indy'?-1:1
  const {min,max,abs,sqrt}=Math
  const clearance=7.2,turnIn=10,hold=12
  // Every team gets one physical crew and bay, even if its two drivers
  // start far apart. Fit the crew apron, jack men and turn-in between bays.
  function layout(grid){
    const teams=new Map(),bays=[],stops=[]
    grid.forEach((car,index)=>{
      const id=car.id??index
      const team=car.team??(grid.length>12?Math.floor(id/2):id)
      if(!teams.has(team)){
        const bay={id,drivers:[]}
        bays.push(bay);teams.set(team,bay)
      }
      teams.get(team).drivers.push(id)
    })
    const spacing=min(18,Math.floor((release-limit-2*hold)/max(1,bays.length-1)))
    const middle=bays.length<=6?-5:(limit+release)/2
    bays.forEach((bay,i)=>{
      bay.stop=middle+(i-(bays.length-1)/2)*spacing
      for(const id of bay.drivers)stops[id]=bay.stop
    })
    return {spacing,bays,stops}
  }
  const box=(id,grid)=>layout(grid).stops[id]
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
    return lane+(stall-lane)*ease(1-abs(s-p.stop)/turnIn)
  }

  function enter(c,cars,laps){
    const lap=Math.ceil(c.s/L),line=lap*L,s=c.s-line
    const queueStart=entry-clearance*(cars.length-1)
    if(!c.order||lap<1||lap>=laps||s<queueStart||s>open||Math.cos(c.yaw)<=0)return false
    // A busy lane may back up past the pit sign. Admit requested cars
    // to the queue before they reach the back of a stopped row, while
    // keeping them in their approach lanes up to the normal entry line.
    if(s<entry&&!cars.some(b=>{
      if(!b.pit)return false
      const gap=relative(c,b)
      return gap>=0&&gap<clearance+max(0,c.v*c.v-b.v*b.v)/82+2
    }))return false
    c.pit={phase:'entry',remaining:0,line,start:max(open,s+10),offset:side()*c.t,stop:box(c.id,cars),
      box:c.order.box,repair:c.order.repair,target:6,served:false}
    c.order=null
    c.gravel=false
    c.gravelTime=c.steer=c.wallLock=c.tireSlip=0
    return true
  }

  function canMerge(c,cars,s){
    // Look ahead to where the access road joins the racing surface.
    // Stay behind the divider while a fast car on the pit side passes.
    const p=c.pit
    const eta=(release-s)/cap+2
    p.target=6
    for(const b of cars){
      const offset=side()*b.t
      if(b===c||b.finished||b.pit||offset<2)continue
      const gap=relative(c,b)
      if(b.v<2){
        if(gap>32&&gap<90&&abs(p.target-offset)<4)p.target=offset<=6?10.5:1
        continue
      }
      const ahead=gap+eta*b.v*Math.cos(b.yaw)-(130-s)
      if(ahead>-20&&ahead<12)return false
    }
    return true
  }

  function step(c,dt,cars,laps){
    if(!c.pit&&!enter(c,cars,laps))return false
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
        // Leave approaching traffic its braking distance. A stopped
        // teammate at the waiting line must never block the release.
        if(gap>-(clearance+b.v*b.v/38)&&gap<clearance)return true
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
      if(b===c||b.finished)continue
      const gap=relative(c,b)
      if(!b.pit){
        // Pit guidance replaces normal AI steering before the divider.
        // Keep following traffic on the racing surface until clear of
        // it, including the lane we are about to cross on turn-in.
        if(s>=limit||gap<0||gap>68||b.v<.5)continue
        const offset=side()*b.t,here=side()*c.t
        const across=route(p,min(limit,s+max(12,c.v*.78)))
        if(offset<min(here,across)-3.65||offset>max(here,across)+3.65)continue
        const ahead=max(0,b.v*Math.cos(b.yaw))
        const room=max(0,gap-clearance-.06*c.v)
        speed=min(speed,ahead+room*.92,sqrt(ahead*ahead+38*room))
        end=min(end,s+max(0,gap-clearance))
        continue
      }
      if(gap<0||gap===0&&b.id>c.id)continue
      // Queue on the through lane before turning in. Reserve the box
      // while the teammate is approaching, working or waiting to pull out.
      if(!p.served&&p.stop===b.pit.stop&&(!b.pit.served||b.pit.phase==='service')){
        const wait=max(0,p.stop-hold-s)
        end=min(end,s+wait)
        speed=min(speed,sqrt(34*wait))
      }
      if(b.pit.phase==='service')continue
      // Use the remaining length of the two-lane approach to fall in
      // behind a car alongside. Both roll forward until the merge.
      if(s<p.start&&gap<clearance+1.5&&abs(c.t-b.t)>3){
        const straight=b.pit.start-(b.s-b.pit.line)
        if(straight>0){
          const fraction=min(1,max(0,1-(clearance+1.5-gap)/straight))
          speed=min(speed,b.v*fraction)
          continue
        }
      }
      const room=max(0,gap-clearance)
      end=min(end,s+room)
      speed=min(speed,sqrt(b.v*b.v+38*room))
    }
    let v=min(c.v+10*dt,speed)
    if(s<limit&&s+v*dt>=limit)v=min(v,cap)
    const next=min(end,s+dt*v)
    // Clip position at the control handoff without braking the car for
    // the unused fraction of this tick. Queues still need the speed cap.
    c.v=next>=exit?v:max(0,min(v,(next-s)/dt))
    c.s=p.line+next
    const slope=(route(p,next+.01)-route(p,next-.01))/.02
    c.yaw=side()*Math.atan(slope)
    c.t=side()*route(p,next)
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
  return {entry,open,limit,release,exit,cap,layout,box,step,
    get side(){return side()},get lane(){return side()*lane},get stall(){return side()*stall},
    path:s=>side()*path(s),outer:s=>side()*outer(s)}
})()
