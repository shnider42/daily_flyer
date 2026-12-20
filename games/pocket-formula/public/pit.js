'use strict'
// Positions are signed metres from the timing line. The same geometry is
// used for the painted lane and the route taken after a pit request.
const Pit=(()=>{
  // The car determines the limiter and crew. The venue determines
  // which side to enter, where the garages fit and where to rejoin.
  const stock=()=>typeof stockSeries==='boolean'?stockSeries:circuit==='talladega'
  const speedLimit=()=>stock()?55*.44704:80/3.6
  const standard={entry:-230,open:-180,limit:-96,release:72,exit:150,target:6}
  const compact={...standard,entry:-262,open:-212,limit:-128}
  const monaco={...compact,target:4.4}
  const indy={entry:-460,open:-390,limit:-246,release:258,exit:388,target:6}
  const talladega={entry:-920,open:-850,limit:-700,release:-180,exit:-50,target:9.3}
  function course(){
    if(circuit==='talladega')return talladega
    if(circuit==='monaco')return monaco
    if(!stock())return standard
    return circuit==='indy'?indy:compact
  }
  const lane=16,stall=21
  // Lane planning uses unsigned distances toward the garages. Mirror at
  // the road interface so service, queues and release all share one route.
  const side=()=>circuit==='indy'||circuit==='talladega'||circuit==='imola'?-1:1
  const {min,max,abs,sqrt}=Math
  const clearance=7.2,turnIn=10,hold=12
  // Both ovals have room for 33 individual stock crews. Shorter pit
  // roads use one bay per team, with teammates queuing for service.
  function layout(grid){
    const venue=course(),{limit,release}=venue
    const separate=stock()&&(venue===talladega||venue===indy)
    const teams=new Map(),bays=[],stops=[]
    grid.forEach((car,index)=>{
      const id=car.id??index
      const team=separate?id:car.team??(grid.length>12?Math.floor(id/2):id)
      if(!teams.has(team)){
        const bay={id,drivers:[]}
        bays.push(bay);teams.set(team,bay)
      }
      teams.get(team).drivers.push(id)
    })
    const spacing=min(18,Math.floor((release-limit-2*hold)/max(1,bays.length-1)))
    const middle=venue===standard&&bays.length<=6?-5:(limit+release)/2
    if(stock())bays.reverse() // Let the lead row run to the far end.
    bays.forEach((bay,i)=>{
      bay.stop=middle+(i-(bays.length-1)/2)*spacing
      for(const id of bay.drivers)stops[id]=bay.stop
    })
    return {spacing,bays,stops}
  }
  const box=(id,grid)=>layout(grid).stops[id]
  const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  function ramp(s){
    const {open,limit,release,exit}=course()
    return ease((s-open)/(limit-open))-ease((s-release)/(exit-release))
  }
  const outer=s=>12.6+(24-12.6)*ramp(s)
  function path(s){
    const venue=course()
    const road=venue!==talladega&&s<venue.release?7:venue.target
    return road+(lane-road)*ramp(s)
  }
  const relative=(c,b)=>wrap(b.s-c.s+L/2)-L/2

  function route(p,s){
    const venue=course(),{limit,release,exit}=venue
    if(s<limit){
      // Join the guide line from the driver's actual position, even when
      // requested late or approaching on the other side of the straight.
      // At Talladega, move onto the apron before braking down to pit speed.
      const blend=ease((s-p.start)/(venue===talladega&&!p.manual?76:max(.01,limit-p.start)))
      return p.offset+(path(s)-p.offset)*blend
    }
    if(s>release)return lane+(p.target-lane)*ease((s-release)/(exit-release))
    return lane+(stall-lane)*ease(1-abs(s-p.stop)/turnIn)
  }

  // On fast ovals an unbroken line of cars on the inside can make
  // every pit call impossible. An early signal gives the inside car
  // time to ease off and leave room before the assisted turn begins.
  function yieldSpeed(c,b,gap){
    if(c.order||b.v<30||gap< -3||gap>17||c.t>=b.t-1.6||b.s<0)return Infinity
    const {entry,open}=course(),s=wrap(b.s)-L
    if(s<entry-330||s>open)return Infinity
    return b.v+max(-4.4,.7*(gap-12))
  }

  function blockedEntry(c,cars){
    // An entire group boxing together can file into the slow lane. With
    // through traffic nearby, leave the driver in control until a gap
    // opens across every lane between the car and the apron.
    const venue=course()
    const through=cars.some(b=>b!==c&&!b.finished&&!b.order&&!b.pit&&abs(relative(c,b))<45)
    return through&&cars.some(b=>{
      if(b===c||b.finished||side()*b.t>12||side()*(b.t-c.t)<-2.6&&!b.pit)return false
      const gap=relative(c,b)
      // Two cars crossing from a fast groove cannot both dive into
      // a bumper-sized opening. Keep the second at racing speed until
      // it has room for a whole queue slot and a forward step. Otherwise
      // the pit guide can nearly stop it in front of through traffic.
      if((venue===talladega||venue===indy)&&(b.pit||b.order)&&gap>0&&
        gap<clearance+1.5+max(0,c.v-b.v)*.55)return true
      // Cars already clear ahead can be followed under the road-course
      // auto brake. Never turn across a car alongside or coming from behind.
      if(venue!==talladega&&gap>7.5)return false
      // A tight line of stock cars can run nose to tail. Keep the
      // wider crossing margin for cars on a different line.
      const margin=(venue===indy||venue===talladega)&&abs(c.t-b.t)<1.6?5.7:7.5
      const projected=gap+(b.v-c.v)*1.15
      return min(gap,projected)<margin&&max(gap,projected)>-margin
    })
  }

  // A request is one way into pit lane. A driver crossing the painted
  // apron is already physically committed, even after the call cutoff.
  const apronEdge=s=>circuit==='talladega'?10.9:circuit==='monaco'?6.25:at(s).halfWidth??8.6
  function apron(c){
    const s=wrap(c.s)-L,venue=course()
    if(s<venue.open||s>=venue.limit||c.reverse||c.skating||c.jumpZ>0||
       c.engineOff||Math.cos(c.yaw)<.48||c.v<.2)return false
    const edge=apronEdge(c.s)
    return side()*c.t>=edge && (side()*c.t>edge+.35||side()*c.u>.1||side()*c.yaw>.015)
  }
  function driveIn(c,cars){
    if(!apron(c))return false
    const line=Math.ceil(c.s/L)*L,s=c.s-line,venue=course()
    c.pit={phase:'entry',manual:true,line,start:s,remaining:0,offset:side()*c.t,
      stop:box(c.id,cars),box:Strategy.available(c,c.order?.box)?c.order.box:c.compound,repair:c.order?.repair??true,
      target:venue.target,served:false,confirmed:false}
    c.order=null
    c.gravel=false
    c.gravelTime=c.wallLock=c.tireSlip=c.steer=0
    return true
  }
  const editable=p=>!!p&&!p.served&&!p.confirmed&&(p.phase==='parked'||p.phase==='service')
  function confirm(c,choice){
    const p=c.pit
    if(!editable(p)||!Strategy.available(c,choice?.box)||typeof choice.repair!=='boolean')return false
    // A revised work order supersedes the old job before any tires are
    // fitted. Keep elapsed service credit only if the scope is unchanged.
    const same=p.phase==='service'&&p.box===choice.box&&p.repair===choice.repair
    p.box=choice.box;p.repair=choice.repair
    if(!same)p.remaining=Strategy.serviceTime(c,p.repair)
    p.phase='service'
    p.confirmed=true
    return true
  }

  function enter(c,cars,laps){
    const venue=course(),{entry,open}=venue
    const lap=Math.ceil(c.s/L),line=lap*L,s=c.s-line
    const queueStart=entry-clearance*(cars.length-1)
    if(!c.order||!Strategy.available(c,c.order.box)||lap<1||lap>laps||s<queueStart||s>open||Math.cos(c.yaw)<=0)return false
    // A busy lane may back up past the pit sign. Admit requested cars
    // to the queue before they reach the back of a stopped row, while
    // keeping them in their approach lanes up to the normal entry line.
    if(s<entry&&!cars.some(b=>{
      if(!b.pit)return false
      const gap=relative(c,b)
      return gap>=0&&gap<clearance+max(0,c.v*c.v-b.v*b.v)/82+2
    }))return false
    if(blockedEntry(c,cars))return false
    c.pit={phase:'entry',remaining:0,line,start:venue===talladega?max(entry+34,s+12):max(open,s+10),
      offset:side()*c.t,stop:box(c.id,cars),box:c.order.box,repair:c.order.repair,target:venue.target,served:false}
    c.order=null
    c.gravel=false
    c.gravelTime=c.steer=c.wallLock=c.tireSlip=0
    return true
  }

  function canMerge(c,cars,s){
    // Look ahead to where the access road joins the racing surface.
    // Stay behind the divider while a fast car on the pit side passes.
    const venue=course(),{release,exit}=venue,speed=speedLimit(),p=c.pit
    // At Talladega stay on the apron, clear of the inside racing line.
    // Predict the arrival at the merge assuming the usual 10 m/s² pullout.
    const merge=exit-20
    const eta=(release-s)/speed+(venue===talladega||venue===indy?(sqrt(speed*speed+20*(merge-release))-speed)/10:2)
    p.target=venue.target
    if(venue===talladega)for(const b of cars){
      if(b===c||b.finished||b.pit||b.v>=2)continue
      const gap=relative(c,b)
      if(gap>=exit-s-50&&gap<=exit-s+25&&abs(p.target-side()*b.t)<3.5)p.target=4
    }
    for(const b of cars){
      const offset=side()*b.t
      if(b===c||b.finished||b.pit||offset<(venue===talladega?p.target-3.5:2))continue
      const gap=relative(c,b)
      if(b.v<2){
        if(venue!==talladega&&abs(gap-(exit-s))<50&&abs(p.target-offset)<4)p.target=venue!==monaco&&offset<=6?10.5:offset-4
        continue
      }
      const ahead=gap+eta*b.v*Math.cos(b.yaw)-(merge-s)
      if(ahead>-20&&ahead<12)return false
    }
    return true
  }

  function step(c,dt,cars,laps,throttle=0,turn=0){
    if(!c.pit&&!enter(c,cars,laps))return false
    const venue=course(),{limit,release,exit}=venue,limiter=speedLimit()
    const p=c.pit,s=c.s-p.line
    if(p.phase==='parked'){
      // Leave the passing lane free and bound the wait for a teammate's
      // shared stall in online rooms. A solo menu pauses its own clock.
      p.remaining=max(0,p.remaining-dt)
      if(p.remaining<=0)confirm(c,p)
      return true
    }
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
      for(const b of cars)if(b!==c&&b.pit&&b.pit.phase!=='service'&&b.pit.phase!=='parked'){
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
    let speed=s<limit?min(91,sqrt(limiter*limiter+82*(limit-s))):s<release?limiter:
      venue===talladega?55:venue===monaco?32:39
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
        // On the oval a new car may draw alongside during the approach.
        // Match its speed without snapping to a halt in the racing pack.
        if(venue!==talladega&&venue!==indy)end=min(end,s+max(0,gap-clearance))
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
      if(b.pit.phase==='service'||b.pit.phase==='parked')continue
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
    // Drive-in stops retain pedal control under the limiter. The lane
    // guide takes care of the final turn, queue spacing and safe release.
    const driving=p.manual&&!p.served
    const accel=driving?5+5*max(0,throttle):10
    let v=min(c.v+accel*dt,speed)
    if(driving&&throttle<0)v=min(v,max(0,c.v+dt*24*throttle))
    if(s<limit&&s+v*dt>=limit)v=min(v,limiter)
    const next=min(end,s+dt*v)
    // Clip position at the control handoff without braking the car for
    // the unused fraction of this tick. Queues still need the speed cap.
    c.v=next>=exit?v:max(0,min(v,(next-s)/dt))
    c.s=p.line+next
    const slope=(route(p,next+.01)-route(p,next-.01))/.02
    c.yaw=side()*Math.atan(slope)
    const offset=driving?Math.min(1,(next-p.start)/14,Math.max(0,p.stop-next)/12):0
    p.trim=driving?((p.trim||0)+(turn-(p.trim||0))*min(1,dt*6)):0
    c.t=side()*route(p,next)+p.trim*offset*.85
    c.u=c.v*Math.sin(c.yaw)
    const close=driving&&abs(next-p.stop)<=3&&abs(side()*c.t-stall)<=2.25&&c.v<2
    if(!p.served&&(next>=p.stop||close)){
      c.v=c.u=c.yaw=0
      p.phase=driving?'parked':'service'
      p.remaining=driving?15:Strategy.serviceTime(c,p.repair)
    }else if(next>=exit){
      c.pit=null
      c.u=c.yaw=0
    }else if(next>release)p.phase='exit'
    else if(next>=limit)p.phase='lane'
    return true
  }
  return {layout,box,step,yieldSpeed,driveIn,editable,confirm,turnIn,apronEdge,
    get entry(){return course().entry},get open(){return course().open},get limit(){return course().limit},
    get release(){return course().release},get exit(){return course().exit},get cap(){return speedLimit()},
    get side(){return side()},get lane(){return side()*lane},get stall(){return side()*stall},
    path:s=>side()*path(s),outer:s=>side()*outer(s)}
})()
