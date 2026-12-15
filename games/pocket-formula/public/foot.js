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
    if(c.breaks?.[0]?.roll&&c.retired<1.65)return false
    return !c.walk&&!c.finished&&!c.pit&&still(c)&&!!(c.engineOff||c.d.out)
  }
  function canEnter(c){
    const w=c.walk
    if(!w||w.safe||w.hit||w.jump||c.finished||c.pit||!still(c))return false
    const a=point(c.s,c.t),b=point(w.s,w.t)
    return hypot(a.x-b.x,a.y-b.y)<4.4
  }
  function canJump(c){
    const w=c.walk
    if(!w||w.hit||w.jump)return false
    const side=sideOf(w.t)
    return refuge(w.s,side)>0&&abs(abs(w.t)-wall(w.s,side))<=reach
  }
  // Use the same world axes as car-to-car contact. This also handles a
  // backwards car, a sideways wreck and cars on a different lap.
  function contact(s,t,cars){
    const p=point(s,t)
    let blocked=false
    for(const b of cars){
      if(b.finished)continue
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
    // A small bump is felt from the cockpit without invoking car damage.
    body.c.impact=max(body.c.impact||0,.065+.045*strength)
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
    for(const c of cars){
      if(!c.finished&&abs(roadGap(c,w))<24){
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
  function exit(c,cars){
    // Step out beside the cockpit on the nearer side. If it is pinned to a
    // wall or another car, try the opposite side, then the ends of the car.
    const side=sideOf(c.t)*sideOf(cos(c.yaw))
    const scale=max(.5,1-c.t*at(c.s).k)
    const x=cos(c.yaw),y=sin(c.yaw)
    // At a tight hairpin even the ends can be pinned. A last sidestep
    // straight away from the rail clears a diagonally parked chassis.
    for(const [ds,dt] of [[-side*2.2*y,side*2.2*x],[side*2.2*y,-side*2.2*x],
        [-3.8*x,-3.8*y],[3.8*x,3.8*y],[0,-sideOf(c.t)*3.9]]){
      const s=c.s+ds/scale,t=c.t+dt
      if(abs(t)>wall(s,sideOf(t))-.9||contact(s,t,cars))continue
      c.walk={s,t,yaw:atan2(dt,ds),speed:0,stride:0,z:0,safe:false,hit:false,jump:0,
        thrown:!!(c.helmetThrown||c.helmet)}
      c.v=c.u=c.steer=c.pedal=c.tireSlip=0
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
  function move(w,dt,input){
    const x=input.walkX||0,y=input.walkY||0
    const step=run*dt/max(1,hypot(x,y))
    const ds=y*step/max(.55,1-at(w.s).k*w.t)
    const side=sideOf(w.t)
    if(w.safe){
      // Track a distance from the wall as gravel traps widen and taper.
      const gap=side*w.t-wall(w.s,side)
      const width=refuge(w.s+ds,side)
      if(width)w.s+=ds
      w.t=side*(wall(w.s,side)+clamp(gap+side*x*step,.95,width||refuge(w.s,side)))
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
    if(action==='exit'&&canExit(c))return exit(c,cars)
    const w=c.walk
    if(!w)return
    if(w.hit){
      tumble(w,dt)
      return onGround(w,dt,cars)
    }
    if(action==='enter'&&canEnter(c)){
      c.walk=null
      return 'enter'
    }
    const launch=action==='jump'&&canJump(c)
    if(launch){
      const side=sideOf(w.t),edge=wall(w.s,side)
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
    else move(w,dt,input)
    if(!w.safe&&w.z<1.08){
      const result=contact(w.s,w.t,cars)
      if(result&&result!=='blocked'){
        strike(w,result)
        onGround(w,dt,cars)
        return 'hit'
      }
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
    w.speed=dt>0?min(run,distance/dt):0
    w.stride=(w.stride+2*PI*distance/3.1)%(2*PI)
    if(action==='pickup'&&w.thrown&&typeof Helmet!=='undefined')return Helmet.pickup(c)
    if(action==='throw'&&!w.thrown&&typeof Helmet!=='undefined')return Helmet.launch(c)
  }
  return {canExit,canEnter,canJump,step,wall,refuge,contact}
})()
if(typeof module!=='undefined')module.exports=Foot
