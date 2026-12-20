'use strict'

// Walk in local road coordinates, independently of the car's lap counter.
// All interaction distances are in metres. The server and solo race call
// the same fixed step; the client sends direction and one-shot actions only.
const Foot=(()=>{
  const {abs,sin,cos,max,min,hypot,atan2,PI}=Math
  const radius=.3,run=7.4,reach=3.3,flight=.62
  const still=c=>hypot(c.v,c.u||0)<.5
  const sideOf=t=>t<0?-1:1
  function wall(s,side){
    const i=Math.floor(s),u=s-i
    return (1-u)*barrier(i,side)+u*barrier(i+1,side)
  }
  // The wall has gaps at pit entry and exit. Between the gaps a narrow
  // protected ledge stops short of the live pit lane, also on the left at Indy.
  function refuge(s,side){
    if(side!==Pit.side)return 3.2
    const x=wrap(s+L/2)-L/2
    if(x<Pit.open-1||x>Pit.exit+1)return 3.2
    if(x>Pit.limit+1&&x<Pit.release-1)return 1.2
    return 0
  }
  function canExit(c){
    // A secondary contact may arrest horizontal motion before touchdown.
    if(c.moto?.crash||c.breaks?.[0]?.roll&&c.retired<1.65)return false
    return !c.walk&&!c.finished&&!c.pit&&still(c)&&!!(c.kind&&mixedSeries||c.engineOff||c.d.out)
  }
  function canEnter(c){
    const w=c.walk
    if(!w||c.rig?.runaway||w.safe||w.hit||w.jump||w.kart||c.finished||c.pit||!still(c))return false
    const a=point(c.s,c.t),b=point(w.s,w.t)
    return hypot(a.x-b.x,a.y-b.y)<4.4
  }
  function canJump(c){
    const w=c.walk
    if(!w||w.hit||w.gust||w.jump||w.kart)return false
    const side=sideOf(w.t)
    return refuge(w.s,side)>0&&abs(abs(w.t)-wall(w.s,side))<=reach
  }
  // Use the same world axes as car-to-car contact. This also handles a
  // backwards car, a sideways wreck and cars on a different lap.
  const field=cars=>typeof Combat!=='undefined'&&mixedSeries?Combat.field(cars):typeof Kart==='undefined'?cars:Kart.field(cars)
  function contact(s,t,cars){
    const p=point(s,t)
    let blocked=false
    for(const b of field(cars)){
      if(b.finished||b.z>1.85||b.breaks?.[0]?.roll&&Damage.roll(b)?.lift>1.6)continue
      const q=point(b.s,b.t),dx=p.x-q.x,dy=p.y-q.y
      if(dx*dx+dy*dy>16||abs(p.height-q.height)>3)continue
      const heading=q.a+b.yaw,x=cos(heading),y=sin(heading)
      const h=contactHull(b)
      if(abs(x*dx+y*dy-h.offset)>h.length+radius||abs(x*dy-y*dx)>h.width+radius)continue
      if(!still(b))return {c:b,p:q}
      blocked=true
    }
    return blocked?'blocked':null
  }
  const smooth=t=>{const u=clamp(t,0,1);return u*u*(3-2*u)}
  // Retirement happens once. Each new contact supplies a bounded impulse,
  // retaining the pose and some momentum if the driver is still tumbling.
  function strike(w,body,nx=0,ny=0){
    const p=point(w.s,w.t),q=body.p,old=w.motion
    const vx=contactSpeed(body,1,0),vy=contactSpeed(body,0,1)
    const speed=hypot(vx,vy)
    const offset=((p.y-q.y)*vx-(p.x-q.x)*vy)/max(.1,speed)
    const glance=clamp(offset/1.65,-1,1)
    const again=w.hit
    // Preserve severity through a secondary tumble and the wait for a call.
    // Full knockdowns (including ejected riders) carry a 33 m/s impulse.
    if(mixedSeries&&(speed>=22||again))w.trauma=true
    const along=old?old.pace*cos(old.heading):0,across=old?old.pace*sin(old.heading):0
    const closing=max(0,(vx-along)*nx+(vy-across)*ny)
    const impulse=again?min(82,.28*speed+.8*closing):speed
    const strength=again?.08+.92*min(1,impulse/72):.15+.85*min(1,speed/72)
    let heading=atan2(vy,vx)+.52*glance
    let pace=.55+7*strength,rise=.12+3.55*strength
    if(again){
      w.rehits=(w.rehits||0)+1
      const x=.38*along+.76*pace*cos(heading)+2.3*strength*nx
      const y=.38*across+.76*pace*sin(heading)+2.3*strength*ny
      heading=atan2(y,x);pace=min(9,hypot(x,y))
      rise=min(3.2,max(0,old?.rise||0)*.4+2.85*strength)
    }else{
      w.hit=true
      w.tip=w.twist=w.rehits=0
      w.tipDuration=w.tipTime=.36+.21*strength
      w.touching=new Map()
    }
    w.touching.set(body.c,null)
    w.speed=w.jump=w.fall=0
    w.roll=sideOf(offset)*strength
    const spin=w.roll*(1.3+2.6*abs(glance))
    w.motion={heading,pace,rise,from:w.twist||0,
      align:angle(heading-p.a-w.yaw)*(again?.38:1),
      spin:again?spin*1.8+(old?.spin||0)*.3:spin}
    if(typeof Ragdoll!=='undefined')Ragdoll.strike(w)
    // A small bump is felt from the cockpit without invoking car damage.
    body.c.impact=max(body.c.impact||0,.065+.045*strength)
  }
  function fall(c,body,cars,dt=0){
    const w=c.walk
    if(typeof ScatterGear!=='undefined')ScatterGear.drop(c,body)
    TrackCrew.cancel(w)
    w.instrument=null
    w.kit=w.camera=w.scoot=w.hail=false;w.dash=w.flag=w.horn=w.spin=w.flash=0
    delete w.outer
    delete w.theft
    strike(w,body)
    onGround(w,dt,cars)
    return 'hit'
  }
  // Feed the arcade impulse through the same tumble and loose-gear
  // simulation as an impact. The virtual body never enters the grid.
  function knock(c,cars,source){
    const w=c.walk
    if(!w||w.hit||w.shield||w.jump||w.safe||w.kart||w.ride!=null||c.finished||c.rescue?.absent)return
    const dir=atan2(w.t-source.t,roadGap(w,source))
    const impulse={id:-1,v:33*cos(dir),u:33*sin(dir)}
    fall(c,{c:impulse,p:point(w.s,w.t)},cars)
    w.touching.delete(impulse)
    if(!c.d.out){c.d.out='Driver hit';c.finishTime=clock}
    if(c===me)impactPulse=.45
  }
  // The same pose drives the footprint and renderer. A second strike can
  // roll the driver over but never replays the upright part of the fall.
  function pose(w,m,dt){
    const time=w.fall,power=abs(w.roll),side=sideOf(w.roll)
    if(w.tipTime>0){
      w.tipTime=max(0,w.tipTime-dt)
      w.tip=smooth(1-w.tipTime/w.tipDuration)
    }
    const loose=smooth(time/.17)*(1-smooth(time/1.4))*power
    const twist=w.rehits?side*power*(power>.55?3.7:1.25):side*(power>.61?PI-.12:.23)
    w.twist=angle(m.from+twist*smooth((time-.06)/.8)+side*.68*loose*sin(10*time))
  }
  // Only the simulation needs these velocities. Both renderers use the
  // position, fall time and signed strength, even with a stopped race clock.
  function tumble(w,dt){
    const m=w.motion
    if(!m)return
    w.fall=min(1.4,w.fall+dt)
    pose(w,m,dt)
    const a=point(w.s).a,dir=m.heading-a
    w.s+=cos(dir)*m.pace*dt/max(.55,1-at(w.s).k*w.t)
    w.t+=sin(dir)*m.pace*dt
    const b=point(w.s).a,side=sideOf(w.t),limit=wall(w.s,side)-.95
    if(abs(w.t)>limit){
      w.t=side*limit
      // Stay on the live side of the rail and lose most of the normal
      // impulse. A scrape along a taper should not reverse the slide.
      if(side*sin(m.heading-b)>0){
        const tangent=cos(m.heading-b),normal=-.26*sin(m.heading-b)
        m.heading=b+atan2(normal,tangent)
        m.pace*=.83*hypot(tangent,normal)
        m.spin*=-.38
      }
    }
    const turn=m.align*min(1,dt*11)
    m.align-=turn
    w.yaw=angle(w.yaw+a-b+turn+m.spin*dt)
    if(w.z>0||m.rise>0){
      m.rise-=12*dt
      w.z+=m.rise*dt
      if(w.z<=0){
        w.z=0
        m.rise=m.rise< -2?-.27*m.rise:0
        m.pace*=.62;m.spin*=.5
      }
    }
    const grounded=!w.z&&!m.rise
    m.pace=max(0,m.pace-dt*(grounded?7:.65*m.pace))
    m.spin*=max(0,1-dt*(grounded?8:1.8))
    if(w.fall===1.4){
      w.z=0
      delete w.motion
    }
  }
  // A prone driver has a long axis from boots to helmet. Test it against
  // actual vehicle hulls, including detached ends, using world coordinates
  // so a car on another lap is still solid. Keep the contact latched until
  // the pair have parted. A different car can strike on the very next tick.
  function onGround(w,dt,cars){
    w.touching??=new Map()
    w.tip??=1
    const shape={length:.32+.63*w.tip,width:.37,offset:0}
    const person=footprint(w,shape),near=[]
    for(const c of field(cars)){
      if(!c.finished&&!(c.z>.45)&&abs(roadGap(c,w))<24){
        const b=footprint(c)
        if(hypot(person.p.x-b.p.x,person.p.y-b.p.y)<9){
          near.push(b)
          continue
        }
      }
      w.touching.delete(c)
    }
    let event
    for(let pass=0;pass<6;pass++){
      let moved=false
      for(const b of near){
        const dx=person.p.x-b.p.x-b.h.offset*b.x,dy=person.p.y-b.p.y-b.h.offset*b.y
        const {depth,nx,ny}=overlap(b,person,dx,dy)
        if(!pass&&depth<-.85)w.touching.delete(b.c)
        if(depth<=0)continue
        const speed=contactSpeed(b,nx,ny)
        if(!w.touching.has(b.c)&&!still(b.c)&&speed>=-.1){
          strike(w,b,nx,ny)
          event='rehit'
        }

        // Choose a side once per approach. A guardrail can leave too
        // little room beyond that side of the car, so slide toward the
        // other end of the wing instead of getting dragged down the wall.
        const car=b.c,fwd=dx*b.x+dy*b.y,lateral=dy*b.x-dx*b.y
        const margin=shape.length*abs(sin(w.yaw))+shape.width*abs(cos(w.yaw))
        const side=sideOf(lateral)
        const out=side*sideOf(cos(car.yaw))
        const blocked=wall(w.s,out)-out*car.t<b.h.width+2*margin+.25
        let escape=w.touching.get(car)??side
        if(blocked)escape=-side
        else if(!w.touching.get(car)&&near.some(other=>{
          if(other===b)return false
          const x=other.p.x-b.p.x,y=other.p.y-b.p.y
          const gap=(y*b.x-x*b.y)*side
          return gap>1&&gap<4.9&&abs(x*b.x+y*b.y-fwd)<6
        }))escape=-side
        w.touching.set(car,escape)
        const slide=pass||still(car)?0:escape*min(.7*(depth+.02),dt*(1.5+.46*min(car.v,72)))
        let x=nx*(depth+.009),y=ny*(depth+.009)
        if(escape!==side&&abs(fwd)>b.h.length-.85){
          // The nearest separating axis can point straight through
          // the rail. Separate on the nose or tail instead.
          const extent=shape.length*abs(person.x*b.x+person.y*b.y)+
            shape.width*abs(person.x*b.y-person.y*b.x)
          const push=sideOf(fwd)*(b.h.length+extent-abs(fwd)+.012)
          x=b.x*push;y=b.y*push
        }
        moveFootprint(person,x-b.y*slide,y+b.x*slide,margin)
        moved=true
        const m=w.motion
        if(m&&still(b.c)){
          // Deflect off a parked car or a wreck, without adding energy.
          const x=cos(m.heading),y=sin(m.heading),toward=x*nx+y*ny
          if(toward<0){
            m.heading=atan2(y-1.26*toward*ny,x-1.26*toward*nx)
            m.pace*=.66
          }
        }
      }
      if(!moved)break
    }
    return event
  }
  function exit(c,cars,avoid=null){
    // Step out beside the cockpit on the nearer side. If it is pinned to a
    // wall or another car, try the opposite side, then the ends of the car.
    const side=sideOf(c.t)*sideOf(cos(c.yaw))
    const scale=max(.5,1-c.t*at(c.s).k)
    const x=cos(c.yaw),y=sin(c.yaw)
    // At a tight hairpin even the ends can be pinned. A last sidestep
    // straight away from the rail clears a diagonally parked chassis.
    const stepOut=c.kind==='chariot'?2.55:2.2
    for(const [ds,dt] of [[-side*stepOut*y,side*stepOut*x],
        ...(avoid?[[1.1*x-side*stepOut*y,1.1*y+side*stepOut*x],[-1.1*x-side*stepOut*y,-1.1*y+side*stepOut*x]]:[]),
        [side*stepOut*y,-side*stepOut*x],
        [-3.8*x,-3.8*y],[3.8*x,3.8*y],[0,-sideOf(c.t)*3.9]]){
      const s=c.s+ds/scale,t=c.t+dt
      if(abs(t)>wall(s,sideOf(t))-.9||contact(s,t,cars)||avoid&&TrackCrew.distance({s,t},avoid)<1)continue
      c.walk={s,t,yaw:atan2(dt,ds),speed:0,stride:0,z:0,safe:false,hit:false,jump:0,
        thrown:!!(c.helmetThrown||c.helmet)}
      c.v=c.u=c.steer=c.pedal=c.tireSlip=0
      TrackCrew.start(c,cars)
      return 'exit'
    }
  }
  function jump(c,dt){
    const w=c.walk,side=sideOf(w.t)
    const u=min(1,w.jump+dt/flight),f=u*u*(3-2*u)
    const land=c.landing
    const offset=c.takeoff+(land-c.takeoff)*f
    w.t=side*(wall(w.s,side)+offset)
    w.yaw=side*(land>0?1:-1)*PI/2
    w.safe=offset>=0
    w.z=4*1.48*u*(1-u)
    w.speed=0
    w.jump=u<1?u:0
  }
  // Only a deliberate outward vault opens the run beyond the spectator
  // strip. Keep the distance relative to the rail: following a widening
  // gravel trap, waiting for a ride or turning back cannot trigger this.
  const limit=13
  function openGround(s,side){
    return refuge(s,side)===3.2&&outsideWall(s)===side
  }
  function blowBack(w,cars){
    const side=w.outer
    TrackCrew.cancel(w)
    w.camera=w.scoot=w.hail=false
    w.instrument=null
    w.speed=w.spin=w.flash=w.horn=w.dash=w.flag=w.ttl=0
    delete w.outer
    // Cross the rail high, touching down just inside the racing line.
    // Road coordinates keep even a hairpin return on the correct deck.
    const endS=w.s+4
    const endT=[-3,-1,1,3].map(d=>side*d).find(t=>!contact(endS,t,cars))??0
    w.gust={age:0,air:2.1,side,startS:w.s,startT:w.t,endS,endT}
    w.yaw=side*PI/2
    w.tip=w.twist=w.fall=0
    w.roll=side
    if(typeof Ragdoll!=='undefined'){
      Ragdoll.strike(w,{pace:2,rise:2,heading:point(w.s).a-w.yaw,spin:side*4})
    }
    return 'gust'
  }
  function flyBack(c,dt,cars){
    const w=c.walk,a=w.gust
    TrackCrew.tick(c,dt,cars)
    a.age+=dt
    const u=min(1,a.age/a.air),after=max(0,a.age-a.air)
    const bounce=clamp(after/.44,0,1),skip=clamp((after-.44)/.21,0,1)
    const stand=smooth((after-.65)/.35)
    w.s=a.startS+(a.endS-a.startS)*u+.45*bounce
    w.t=a.startT+(a.endT-a.startT)*u-a.side*(1.3*bounce+.35*skip)
    w.z=4*(12*u*(1-u)+1.2*bounce*(1-bounce)+.26*skip*(1-skip))
    w.fall=a.age
    // Two backwards somersaults, a shoulder roll on the first bounce,
    // then plant the boots. Keep the rig alive until the driver stands.
    w.tip=-9*u-.42*sin(PI*u)-.5*sin(PI*bounce)+stand
    w.twist=a.side*(PI*2*u+PI*(bounce+skip))
    w.yaw=a.side*(PI/2+.44*sin(PI*2*u)+PI*smooth(after/.65))
    if(w.rig)Ragdoll.step(w,dt)
    if(after<1)return
    // If traffic has moved into the landing spot, stand beside the car.
    for(const offset of [0,1.8,-1.8,3.6,-3.6,5.4,-5.4]){
      const t=w.t+offset*a.side
      if(abs(t)<wall(w.s,sideOf(t))-.9&&!contact(w.s,t,cars)){w.t=t;break}
    }
    w.safe=false
    w.shield=2
    for(const key of ['gust','tip','twist','fall','roll','rig','bones'])delete w[key]
    TrackCrew.tell(w,'Back on track!',1)
    return 'land'
  }
  function pace(w){
    return w.scoot?(w.dash>0?19:12):w.dash>0?11:run
  }
  function move(w,dt,input){
    const x=input.walkX||0,y=input.walkY||0
    const step=pace(w)*dt/max(1,hypot(x,y))
    const ds=y*step/max(.55,1-at(w.s).k*w.t)
    const side=sideOf(w.t)
    if(w.safe){
      // Track a distance from the wall as gravel traps widen and taper.
      const gap=side*w.t-wall(w.s,side)
      const width=refuge(w.s+ds,side)
      const clear=w.outer===side&&openGround(w.s+ds,side)
      if(width&&(clear||gap<=3.2)){
        w.s+=ds
        if(!clear)delete w.outer
      }
      const range=w.outer===side?limit:refuge(w.s,side)
      const next=clamp(gap+side*x*step,.95,range)
      w.t=side*(wall(w.s,side)+next)
      if(next>=limit&&side*x>0)return true
    }else{
      w.s+=ds
      w.t=clamp(w.t+x*step,.9-wall(w.s,-1),wall(w.s,1)-.9)
    }
    if(x||y)w.yaw=atan2(x,y)
  }
  function step(c,dt,input={},cars){
    let action
    if(input.action&&Number.isSafeInteger(input.actionSeq)&&input.actionSeq>(c.actionSeq??-1)){
      c.actionSeq=input.actionSeq
      action=input.action
    }
    if(c.finished)return
    if(c.walk?.theft&&(action||!input.steal||!Theft.eligible(c)))Theft.cancel(c)
    if(c.walk?.gust)return flyBack(c,dt,cars)
    if(typeof Rescue!=='undefined'&&Rescue.busy(c)){
      input=Rescue.motion(c,input,action,cars)
      action=input.action
    }
    // Consume the same one-shot input as every other foot action. The
    // launch may create a walker or detach the pilot from a Comet.
    if(typeof Stunts!=='undefined'&&Stunts.actions.includes(action)){
      Stunts.act(c,action,cars)
      action=undefined
    }
    if(action==='exit'&&canExit(c))return exit(c,cars)
    const w=c.walk
    if(!w){
      if(action==='ride')TrackCrew.accept(c,cars)
      return
    }
    if(w.ride!=null){
      if(action==='ride')TrackCrew.drop(w)
      return
    }
    if(w.hit){
      if(!c.human&&!c.outing&&typeof Recovery!=='undefined'&&Recovery.canCall(c,cars,dt))action='medic'
      if(action==='medic'&&typeof Recovery!=='undefined')Recovery.dispatch(c,cars)
      if(c.recovery?.truck?.stage==='carry'){
        if(w.gear)ScatterGear.step(c,cars,dt)
        return
      }
      tumble(w,dt)
      const response=onGround(w,dt,cars)
      if(w.rig)Ragdoll.step(w,dt)
      if(w.gear)ScatterGear.step(c,cars,dt)
      return response
    }
    if(w.shield)w.shield=max(0,w.shield-dt)
    if(w.chute){
      TrackCrew.tick(c,dt,cars)
      return Stunts.fly(c,dt,input,cars)
    }
    if(w.kart){
      TrackCrew.tick(c,dt,cars)
      return Kart.action(c,action,cars,input)
    }
    if(w.instrument&&action&&!['use','guitar','drums'].includes(action)&&!Jam.isPad(action))w.instrument=null
    if(action==='enter'&&canEnter(c)){
      return TrackCrew.leave(c)
    }
    TrackCrew.tick(c,dt,cars)
    if(c.human&&mixedSeries&&typeof Football!=='undefined'&&Football.state(cars)?.match){
      const spot=Football.lineup(c,cars,dt)
      if(spot){
        input={...input,walkX:spot.walkX||0,walkY:spot.walkY||0}
        if(action==='dash')action=undefined
      }
    }
    const launch=action==='jump'&&canJump(c)
    if(launch){
      TrackCrew.cancel(w)
      w.camera=w.scoot=w.hail=false
      w.spin=w.flash=0
      const side=sideOf(w.t),edge=wall(w.s,side)
      if(c.human&&!w.safe&&openGround(w.s,side))w.outer=side
      else delete w.outer
      c.takeoff=abs(w.t)-edge
      c.landing=w.safe?-1.6:min(1.65,refuge(w.s,side))
      // A parked car can obstruct the normal landing. Aim a little
      // further in, clearing the chassis without dodging moving traffic.
      while(w.safe&&c.landing> -5&&contact(w.s,side*(edge+c.landing),cars)==='blocked'){
        c.landing-=.6
      }
    }
    const flying=launch||w.jump
    const s=w.s,t=w.t
    if(flying)jump(c,dt)
    else if((!w.work&&!w.returning)||hypot(input.walkX||0,input.walkY||0)>.1){
      if(move(w,dt,w.scoot?TrackCrew.glide(w,dt,input):input))return blowBack(w,cars)
    }
    if(!w.safe&&w.z<1.08){
      const result=contact(w.s,w.t,cars)
      if(result&&result!=='blocked'&&!w.shield)return fall(c,result,cars,dt)
      if(result==='blocked'&&!w.jump){
        // A return vault onto a parked car should leave the driver
        // beside it, never underneath its sprite.
        if(flying){
          w.t=sideOf(t)*(wall(s,sideOf(t))+c.takeoff)
          w.safe=c.takeoff>0
          w.jump=w.z=0
        }else{w.s=s;w.t=t}
      }
    }
    if(launch)return 'jump'
    if(flying)return w.jump?undefined:'land'
    const distance=hypot((w.s-s)*(1-at(s).k*t),w.t-t)
    w.speed=dt>0?min(pace(w),distance/dt):0
    w.stride=(w.stride+2*PI*distance/3.1)%(2*PI)
    if(w.scoot)TrackCrew.toyStep(c,cars,dt)
    if(c.kind&&mixedSeries&&(w.theft||input.steal)){
      Theft.step(c,cars,dt,input,action)
      if(!c.walk||w.theft||w.kart)return
    }
    if(TrackCrew.act(c,action,dt,input,cars)==='enter')return 'enter'
    if(action==='pickup'&&w.thrown&&typeof Helmet!=='undefined')return Helmet.pickup(c)
    if(action==='throw'&&!w.thrown&&typeof Helmet!=='undefined')return Helmet.launch(c,TrackCrew.aim(w,cars))
  }
  return {canExit,canEnter,canJump,step,knock,wall,refuge,contact,fall,startOnFoot:exit}
})()
if(typeof module!=='undefined')module.exports=Foot

// The posts belong to the parked cars. Runners can collect supplies and
// score at any post. No client-provided position or target is used.
const TrackCrew=(()=>{
  const {abs,hypot,min,max,atan2}=Math
  const points=c=>c.crew?.points||0
  const distance=(a,b)=>hypot(roadGap(a,b),a.t-b.t)
  function station(c,cars){
    const side=c.t<0?-1:1
    // Try the forward shoulder first. Don't put the marker in a grid slot
    // or underneath another post when several drivers park together.
    let spot
    for(const offset of [13,18,23,-13,-18,-23]){
      const s=c.s+offset,t=side*(Foot.wall(s,side)-1.8)
      spot={s,t,bell:0}
      if(cars.every(b=>b.finished||((b.v>.5||distance(b,spot)>4)&&
        (!b.walk?.post||distance(b.walk.post,spot)>4))))break
    }
    return spot
  }
  function scorecard(c){
    return c.crew??={runs:0,assists:0,hits:0,points:0,flags:0,best:0,photos:0,sprint:0}
  }
  function start(c,cars){
    scorecard(c)
    c.album??=new Set()
    Object.assign(c.walk,{post:station(c,cars),kit:false,work:0,dash:0,flag:0,
      ride:null,hail:false,hailTime:0,camera:false,album:c.album,flash:0,shutter:0,
      scoot:false,horn:0,hornWait:0,spin:0,bumpWait:0,
      dashWait:c.crew.dashWait||0,flagWait:c.crew.flagWait||0,notice:'',ttl:0,returning:0})
  }
  function tell(w,text,ttl=2.4){
    w.notice=text
    w.ttl=ttl
  }
  function award(c,n,text){
    c.crew.points+=n
    tell(c.walk,text+'  +'+n)
  }
  function nearestPost(w,cars){
    let best=null,d=Infinity
    for(const b of cars){
      const p=b.walk?.post
      if(!p||b.walk.hit||b.walk.ride!=null)continue
      const gap=distance(w,p)
      if(gap<d){d=gap;best=p}
    }
    return best
  }
  function available(b){
    return !b.finished&&!b.pit&&(b.isKart?!b.occupied:b.walk||b.d.fire)&&hypot(b.v,b.u||0)<.5
  }
  function target(w,cars){
    let best=null,d=Infinity
    for(const b of (typeof Kart==='undefined'?cars:Kart.field(cars))){
      if(!available(b))continue
      const gap=distance(w,b)
      if(gap<d){d=gap;best=b}
    }
    return best
  }
  function near(w,b){
    return !w.safe&&b&&distance(w,b)<=4.4
  }
  // One patch or one wheel per trip. Preserve structural and mechanical
  // failures, pit strategy, compounds, race progress and retirement.
  function service(b,apply=false){
    const d=b.d
    if(d.fire){
      if(apply)d.fire=false
      return 'Put out fire'
    }
    if(d.out)return 'Inspect wreck'
    let tire=-1,need=.001
    for(let i=0;i<4;i++){
      if(d.tires[i]>=1)continue
      const score=max(d.tires[i],b.wear[i])
      if(score>need){tire=i;need=score}
    }
    const panel=['front','rear','body'].find(k=>d[k]>.001&&d[k]<1)
    if(tire>=0&&(b.stock||!panel||d.tires[tire]>=.75)){
      if(apply)d.tires[tire]=b.wear[tire]=0
      return 'Change '+['FL','FR','RL','RR'][tire]+' tire'
    }
    if(panel){
      if(apply)d[panel]=max(0,d[panel]-.48)
      return b.isKart?'Patch kart':panel==='body'?'Patch body':(b.stock?'Fix ':'Patch ')+panel+(b.stock?'':' wing')
    }
    return 'Check car'
  }
  function tick(c,dt,cars){
    const w=c.walk
    if(!w.post)return
    w.post.bell=max(0,w.post.bell-dt)
    for(const key of ['dash','dashWait','flag','flagWait','ttl','flash','shutter','horn','hornWait','spin','bumpWait'])w[key]=max(0,w[key]-dt)
    if(w.kit)w.elapsed+=dt
    if(w.hail)w.hailTime+=dt
    if(w.flag&&!w.reported){
      for(const b of cars){
        if(b===c||b.finished||b.pit||b.v<5)continue
        const gap=roadGap(b,w)
        if(gap>=0&&gap<=max(1,b.v*dt)){
          w.reported=true
          c.crew.flags++
          award(c,1,'Traffic warned')
          break
        }
      }
    }
  }
  function cancel(w){
    w.returning=w.work=0
    delete w.job
  }
  function leave(c){
    c.crew.dashWait=c.walk.dashWait
    c.crew.flagWait=c.walk.flagWait
    c.walk=null
    return 'enter'
  }
  // A driver can call for a ride anywhere, including the spectator side
  // of the rail. A human must explicitly pull over and accept. In solo,
  // prefer a passing car, but catch up to the field if it has gone by.
  // Otherwise a foot start in a one-lap race could wait forever.
  function vacant(driver,cars){
    return !driver.walk&&!driver.pit&&!driver.finished&&!driver.d.out&&
      !cars.some(b=>b.walk?.ride===driver.id)
  }
  function hail(driver,cars){
    if(!vacant(driver,cars))return
    let rider,nearest=Infinity
    for(const b of cars){
      if(!b.walk?.hail||b.walk.hit)continue
      const gap=distance(driver,b.walk)
      if(gap<nearest){nearest=gap;rider=b}
    }
    return rider
  }
  function canCollect(driver,w){
    return hypot(driver.v,driver.u||0)<=6&&distance(driver,w)<=12
  }
  function board(w,b){
    cancel(w)
    delete w.outer
    w.ride=b.id
    w.safe=true
    w.hail=w.scoot=w.camera=false
    w.spin=w.horn=w.flash=w.flag=w.dash=w.ttl=0
    w.s=b.s;w.t=b.t;w.yaw=b.yaw;w.speed=b.v
  }
  function accept(b,cars){
    const rider=hail(b,cars)
    if(rider&&canCollect(b,rider.walk))board(rider.walk,b)
  }
  function drop(w){
    let side=w.t<0?-1:1
    if(!Foot.refuge(w.s,side))side=-side
    w.t=side*(Foot.wall(w.s,side)+min(1.5,Foot.refuge(w.s,side)))
    w.ride=null;w.speed=0;w.safe=true;w.yaw=0
    tell(w,'Dropped at the rail')
  }
  // Resolve after all drivers have moved, regardless of their slot.
  function travel(c,cars){
    const w=c.walk
    if(!w||w.hit||!w.post)return
    if(w.ride!=null){
      const b=cars[w.ride]
      if(!b||b.finished||b.d.out||b.pit||b.walk)return drop(w)
      w.s=b.s;w.t=b.t;w.yaw=b.yaw;w.speed=b.v
    }else if(c.human&&w.hail&&!cars.some(b=>b!==c&&b.human&&!b.finished&&!b.d.out)){
      let active=false,nearest=null,distance=Infinity
      for(const b of cars){
        if(b.human||b.finished||b.d.out)continue
        active=true
        if(b.v<=5||!vacant(b,cars))continue
        const gap=abs(roadGap(b,w))
        if(gap<distance){nearest=b;distance=gap}
      }
      if(!active){
        w.hail=false
        tell(w,'No cars left on track')
      }else if(nearest&&(distance<6||w.hailTime>=2.5))board(w,nearest)
    }
  }
  function photoTargets(w,cars){
    return cars.filter(b=>!b.walk&&!b.pit&&!b.finished&&!b.d.out&&b.v>5&&abs(roadGap(b,w))<=10)
      .sort((a,b)=>abs(roadGap(a,w))-abs(roadGap(b,w))).slice(0,3)
  }
  function snap(c,cars){
    const w=c.walk
    if(w.shutter)return
    w.flash=.28;w.shutter=1
    const pack=photoTargets(w,cars)
    if(!pack.length)return tell(w,'Just asphalt. Try again!',1)
    if(pack.every(b=>w.album.has(b.id)))return tell(w,'Already on film',1)
    for(const b of pack)w.album.add(b.id)
    c.crew.photos++
    const friend=pack.find(b=>b.human)
    const hero=friend||pack[0]
    award(c,pack.length+Number(!!friend)+Number(abs(roadGap(hero,w))<2),
      friend?'Cover star #'+friend.number:pack.length>1?'Pack shot ×'+pack.length:'Got #'+hero.number)
  }
  function honk(w){
    if(w.hornWait)return
    w.horn=.5;w.hornWait=1.2
  }
  // The toy race is measured from a personal standing start. Its clock
  // and distance are independent of the parked car's position and laps.
  function rideToy(w){
    w.camera=w.hail=false
    w.scoot=!w.scoot
    w.spin=w.dash=w.glideX=w.glideY=0
    w.toyTime=w.toyDistance=0
    w.line=w.s;w.startT=w.t;w.coast=0
    w.ttl=0
    if(w.scoot)honk(w)
  }
  function glide(w,dt,input){
    if(w.spin){
      w.yaw+=dt*14
      return {walkX:0,walkY:0}
    }
    const x=input.walkX||0,y=input.walkY||0
    const f=min(1,dt*(x||y?6:10))
    w.glideX+=(x-w.glideX)*f
    w.glideY+=(y-w.glideY)*f
    if(hypot(w.glideX,w.glideY)<.02)w.glideX=w.glideY=0
    return {walkX:w.glideX,walkY:w.glideY}
  }
  function toyStep(c,cars,dt){
    const w=c.walk
    if(w.toyDistance>=60)w.coast=min(6,w.coast+dt)
    if(w.toyDistance<60&&(w.speed>.1||w.toyTime)){
      w.toyTime+=dt
      w.toyDistance=clamp(w.s-w.line,0,60)
      if(w.toyDistance>=60){
        const stats=c.crew,ms=Math.round(1000*w.toyTime)
        if(!stats.sprint||ms<stats.sprint)stats.sprint=ms
        const solo=!cars.some(b=>b!==c&&b.human)
        award(c,solo&&ms<5000?5:3,(c.stock?'Cooler Cup':'Stool GP')+' · '+(ms/1000).toFixed(2)+'s')
      }
    }
    if(w.spin||w.bumpWait)return
    const side=w.t<0?-1:1
    const wallHit=abs(w.t)>Foot.wall(w.s,side)-.91&&side*w.glideX>.72
    const other=cars.find(b=>b!==c&&b.walk?.scoot&&!b.walk.bumpWait&&
      distance(w,b.walk)<1.12&&hypot(w.glideX-b.walk.glideX,w.glideY-b.walk.glideY)>.45)
    if(!wallHit&&!other)return
    for(const seat of other?[w,other.walk]:[w]){
      seat.spin=.44;seat.bumpWait=1.35;seat.horn=.5
      seat.glideX=seat.glideY=seat.dash=0
      tell(seat,other?'Insurance says no.':c.stock?'Save the snacks!':'Lost a caster!',1.1)
    }
  }
  function act(c,action,dt,input,cars){
    const w=c.walk
    if(!w.post)return
    const moving=hypot(input.walkX||0,input.walkY||0)>.1
    if((w.work||w.returning)&&(moving||action)){
      cancel(w)
      tell(w,'Cancelled',1)
      if(action==='use'||action==='return')return
    }
    if(action==='medic'&&mixedSeries&&typeof Recovery!=='undefined'){
      const patient=Recovery.witness(c,cars)
      if(patient){
        Recovery.dispatch(patient,cars)
        tell(w,'Medics called · #'+patient.number)
      }
      return
    }
    if(action&&typeof Football!=='undefined'&&Football.actions.includes(action))return Football.act(c,action,cars)
    if(action==='rocket'&&typeof Rockets!=='undefined')return Rockets.act(c,cars)
    if(action==='drill'&&typeof Rescue!=='undefined')return Rescue.drill(c,cars)
    if((action==='spray'||action==='rescue')&&typeof Rescue!=='undefined')return Rescue.act(c,action,cars)
    if(typeof Jam!=='undefined'&&(action==='guitar'||action==='drums'||w.instrument&&(action==='use'||Jam.isPad(action))))
      return Jam.act(c,action,cars)
    if((action==='kart'||action==='comet')&&typeof Kart!=='undefined')return Kart.board(c,cars,action==='comet')
    if(action==='fun'&&typeof Midway!=='undefined')return Midway.toss(c,cars)
    if(action==='ride'){
      w.camera=w.scoot=false
      w.hail=!w.hail
      w.hailTime=0
      w.ttl=0
      return
    }
    if(action==='scoot'){
      if(w.safe)return tell(w,'Vault back to the track')
      if(w.kit)return tell(w,'Finish your delivery first')
      return rideToy(w)
    }
    if(w.scoot&&action==='use')return honk(w)
    if(action==='photo'){
      if(!w.safe)return tell(w,'Vault over a wall to shoot')
      if(w.kit)return tell(w,'Finish your delivery first')
      if(!w.camera){w.camera=true;w.hail=false;w.ttl=0;return}
      return snap(c,cars)
    }
    if(w.camera&&action==='use'){w.camera=false;w.ttl=0;return}
    if(w.camera&&action==='throw')w.camera=false
    if(action==='dash'&&!w.dashWait&&!w.spin){
      w.dash=1.25
      w.dashWait=4
    }
    if(action==='flag'&&!w.flagWait){
      w.flag=5
      w.flagWait=12
      w.reported=false
      tell(w,'Yellow out · Traffic slowing')
    }
    if(c.rig?.runaway&&(action==='return'||w.returning)){
      w.returning=0
      return tell(w,'Wait for the team to stop')
    }
    if(action==='return'){
      if(moving)return tell(w,'Stand still to return')
      w.hail=w.scoot=w.camera=false
      w.returning=2.25
      w.dash=0
    }
    if(w.returning){
      w.returning=max(0,w.returning-dt)
      if(!w.returning)return leave(c)
      return
    }
    if(action==='use'){
      if(typeof Temper!=='undefined'&&Temper.reply(c,cars))return
      if(w.safe)return tell(w,'Vault back to the track')
      if(!w.kit){
        const p=nearestPost(w,cars)
        if(!p||distance(w,p)>2.4)return tell(w,'Get closer to the supply post')
        w.kit=true
        w.elapsed=0
        tell(w,'Take it to a parked car')
        return
      }
      const b=target(w,cars)
      if(!near(w,b))return tell(w,'Move beside a parked car')
      if(moving)return tell(w,'Stop moving to start work')
      w.job=b.id
      w.dash=0
      w.ttl=0
    }
    if(w.job==null)return
    const b=(typeof Kart==='undefined'?cars:Kart.field(cars)).find(b=>b.id===w.job)
    if(!b||!available(b)||!near(w,b)){
      cancel(w)
      return tell(w,'Car left · Kit kept')
    }
    w.yaw=atan2(b.t-w.t,roadGap(b,w))
    w.work+=dt/1.8
    if(w.work<1-1e-8)return
    const task=service(b,true),assist=b!==c&&b!==c.kart
    const stats=c.crew
    stats.runs++
    if(assist)stats.assists++
    const ms=Math.round(1000*w.elapsed)
    if(!stats.best||ms<stats.best)stats.best=ms
    if(assist&&b.walk&&!b.walk.hit)tell(b.walk,'#'+c.number+' helped · '+task)
    award(c,assist?3:2,task+' · '+(ms/1000).toFixed(2)+'s')
    w.kit=false
    cancel(w)
  }
  // A modest aim assist makes the eight keyboard directions usable.
  // The helmet still has to intersect a target on the live trajectory.
  function aim(w,cars){
    if(!w?.post||w.hit||w.safe||w.jump||w.thrown||w.scoot||w.kart)return
    let best,least=.44
    for(const b of cars){
      const p=b.walk?.post
      if(!p||b.walk.hit||b.walk.ride!=null)continue
      const d=distance(p,w)
      if(d<4||d>11)continue
      const yaw=atan2(p.t-w.t,roadGap(p,w))
      const error=abs(angle(yaw-w.yaw))
      if(error<=least){least=error;best={yaw,d,post:p}}
    }
    return best
  }
  function strike(c,cars){
    const h=c.helmet
    if(!h||!c.walk?.post||c.walk.hit||!h.shot||h.age>1||h.safe||
      h.lock>0||abs(h.z-1.65)>.65)return
    const p=nearestPost(h,cars)
    if(!p||distance(p,h)>.74)return
    const far=h.shot>=8
    h.shot=0
    p.bell=1.3
    c.crew.hits++
    award(c,far?5:3,far?'Long shot!':'Bullseye!')
    h.v*=-.27;h.u*=-.27;h.rise=1.65;h.spin=-15
  }
  return {start,scorecard,tick,act,cancel,leave,tell,award,points,distance,nearestPost,target,near,service,aim,strike,
    vacant,hail,canCollect,accept,travel,drop,photoTargets,glide,toyStep}
})()
