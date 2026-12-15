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
      if(dx*dx+dy*dy>16)continue
      const heading=q.a+b.yaw,x=cos(heading),y=sin(heading)
      const h=contactHull(b)
      if(abs(x*dx+y*dy-h.offset)>h.length+radius||abs(x*dy-y*dx)>h.width+radius)continue
      if(!still(b))return 'hit'
      blocked=true
    }
    return blocked?'blocked':null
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
    if(!w||w.hit)return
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
      if(result==='hit'){
        w.hit=true;w.speed=w.jump=w.z=0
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
    if(action==='throw'&&!w.thrown&&typeof Helmet!=='undefined')return Helmet.launch(c)
  }
  return {canExit,canEnter,canJump,step}
})()
if(typeof module!=='undefined')module.exports=Foot
