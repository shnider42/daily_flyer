'use strict'

// The room owns unit lifetimes, escalation and damage. The same steering
// step runs in solo. All gaps wrap around the lap seam, including on foot.
const Pursuit=(()=>{
  const {abs,min,max,hypot,sin,cos,atan2,sqrt,sign,PI}=Math
  const gap=(a,b)=>hypot(roadGap(a,b),a.t-b.t)
  const approach=(x,y,d)=>x+clamp(y-x,-d,d)
  const lane=(s,t,margin)=>clamp(t,margin-Foot.wall(s,-1),Foot.wall(s,1)-margin)
  function target(c,cars){
    const w=c.walk
    if(w?.kart&&c.kart)return c.kart
    if(w?.ride!=null&&cars[w.ride])return cars[w.ride]
    return w||c
  }

  // Keep a moving orbit even when the driver stops. Fly over barricades
  // and keep the searchlight facing the target when the aircraft overshoots.
  function fly(v,to,along,dt){
    const phase=v.age*.74+v.id
    const lead=clamp(along*.17,-11,11)
    v.z=9+.7*sin(phase*.65)
    const ahead=roadGap(to,v)+lead+8*cos(phase)
    const across=to.t-v.t+7*sin(phase)
    v.v=approach(v.v,clamp(along+ahead*1.55,-95,102),dt*39)
    v.u=approach(v.u,clamp(across*2,-24,24),dt*28)
    v.s+=v.v*dt;v.t+=v.u*dt
    const facing=atan2(to.t-v.t,roadGap(to,v))
    v.yaw=angle(v.yaw+clamp(angle(facing-v.yaw),-4*dt,4*dt))
  }

  // Sample a few legal lanes at reaction intervals. Treat sideways
  // wrecks as wider and reserve room for the lane change itself. If
  // both sides are blocked the unit queues behind the obstruction.
  function plan(v,p,cars,to,wanted,ram,dir){
    const span=contactHull(v).width+.45,look=clamp(abs(v.v)*1.3,18,95)
    const ahead=v.s+dir*min(look,26)
    const left=span-min(8.7,Foot.wall(v.s,-1),Foot.wall(ahead,-1))
    const right=min(8.7,Foot.wall(v.s,1),Foot.wall(ahead,1))-span
    const goal=clamp(wanted,left,right)
    const lanes=[goal,clamp(v.t,left,right),left,left*.5,0,right*.5,right]
    const limits=lanes.map(()=>Infinity)
    const danger=lanes.map(()=>0)
    function avoid(body,half,reach,speed){
      const ds=roadGap(body,v)*dir
      if(ds< -reach||ds>look+reach)return
      const clear=half+span
      const start=abs(body.t-v.t)
      const room=max(0,ds-reach)
      const available=room/max(7,abs(v.v)-speed)
      for(let i=0;i<lanes.length;i++){
        const end=abs(body.t-lanes[i])
        const cross=(body.t-v.t)*(body.t-lanes[i])<=0
        if(end<clear||cross&&start>=clear){
          danger[i]+=max(0,look-ds)*(speed<2?.88:.52)
          limits[i]=min(limits[i],max(0,speed)+sqrt(34*room))
        }else if(start<clear&&available*7<clear-start){
          limits[i]=min(limits[i],max(0,speed)+sqrt(30*room))
        }
      }
    }
    for(const b of Combat.field(cars)){
      if(b===v||b.finished||b.park||b.z>1.6||b.burst)continue
      if(b.walk&&b.walk!==to&&!b.walk.kart&&!b.walk.safe&&b.walk.ride==null)avoid(b.walk,.8,5,0)
      if(b.officer)avoid(b.officer,.8,5,0)
      if(b.medic)avoid(b.medic,.8,5,0)
      if((ram&&b===to)||abs(roadGap(b,v))>look+8)continue
      const h=contactHull(b),x=abs(cos(b.yaw)),y=abs(sin(b.yaw))
      avoid(b,x*h.width+y*h.length,3.3+x*h.length+y*h.width,
        dir*(b.v||0)*cos(b.yaw))
    }
    let best=Infinity
    for(let i=0;i<lanes.length;i++){
      const cost=abs(lanes[i]-goal)+.45*abs(lanes[i]-(p.lane??v.t))+danger[i]
      if(cost<best){best=cost;p.lane=lanes[i];p.limit=limits[i]}
    }
  }

  // Pick a real open door or one end of a pinned cruiser. The medic
  // and officer share the same path around stopped vehicles.
  function deploy(v,p,to,cars){
    const side=sign(to.t-v.t)||1
    for(const [x,y] of [[0,side*2],[0,-side*2],[3.6,0],[-3.6,0]]){
      const s=v.s+x*cos(v.yaw)-y*sin(v.yaw),t=v.t+x*sin(v.yaw)+y*cos(v.yaw)
      if(abs(t)>Foot.wall(s,sign(t)||1)-.6||Foot.contact(s,t,cars))continue
      p.door={s,t}
      v.officer={s,t,yaw:atan2(to.t-t,roadGap(to,{s})),z:0,speed:0,stride:0,hit:false}
      p.route=null
      return
    }
  }
  function walk(v,p,to,cars,returning,wanted,dt){
    const m=v.officer
    if(m.hit)return
    const goal=returning?p.door:{s:to.s,t:lane(to.s,to.t,.68)}
    const reach=returning?.36:wanted?2.15:1.4
    // A caller may still be sitting in the car. Stop beside it instead
    // of repeatedly asking the pathfinder for a route into the cockpit.
    const distance=gap(m,goal)
    const parkedCaller=!wanted&&distance<3.3&&Foot.contact(goal.s,goal.t,cars)==='blocked'
    if(distance<=reach||parkedCaller||returning&&gap(m,v)<3.4){
      m.speed=0
      m.yaw=atan2(to.t-m.t,roadGap(to,m))
      if(returning){
        v.officer=null;v.parked=false
        p.wait=p.think=0
      }
      return
    }
    // Avoid re-planning on every footstep. Keep the route private to
    // the simulation; the network only needs the current walking pose.
    if(!p.route||returning!==p.returning||(p.repath-=dt)<=0&&gap(goal,p.endpoint)>1.2){
      const field=Combat.field(cars)
      p.route=Recovery.route(m,goal,field.includes(v)?field:field.concat(v))
      p.endpoint={s:goal.s,t:goal.t}
      p.returning=returning
      p.repath=.32
    }
    while(p.route.length&&gap(m,p.route.at(-1))<.16)p.route.pop()
    const point=p.route.at(-1)||goal
    const yaw=atan2(point.t-m.t,roadGap(point,m))
    const step=min(gap(m,point),dt*(wanted?7.25:4.8))
    const s=m.s+step*cos(yaw),t=m.t+step*sin(yaw)
    m.yaw=yaw
    // Wait for moving traffic to clear. A car crossing the current
    // position can still hit the officer in the normal collision step.
    if(abs(t)>Foot.wall(s,sign(t)||1)-.42||Foot.contact(s,t,cars)){
      m.speed=0
      if(p.repath<=0)p.route=null
      return
    }
    m.s=s;m.t=t
    m.speed=step/dt
    m.stride=(m.stride+step*2.2)%(2*PI)
  }

  function step(v,c,cars,dt){
    if(v.role==='block'){v.v=v.u=0;v.parked=true;return}
    const stars=c.law?.stars||0,call=!stars&&v.goal
    const to=call||target(c,cars)
    const foot=!!call||to===c.walk
    const along=call?0:((foot?to.speed:to.v)||0)*cos(to.yaw||0)
    if(v.role==='heli')return fly(v,to,along,dt)
    const p=v.pursuit??={think:0,wait:0}
    const ds=roadGap(to,v),range=hypot(ds,to.t-v.t)
    const heavy=v.role==='tank',fast=v.role==='interceptor'
    if(v.officer){
      v.v=v.u=0
      return walk(v,p,to,cars,!foot||range>23,stars,dt)
    }
    if(foot&&!heavy&&(v.watch?abs(ds)<6:range<14)&&abs(v.v)<1.1){
      v.v=v.u=0;v.parked=true
      if(v.watch)return
      p.wait+=dt
      if(p.wait>(stars?.28:.62)){deploy(v,p,to,cars);p.wait=0}
      return
    }
    p.wait=0;v.parked=false
    const dir=ds<0?-1:1
    // In Escape the pursuit cannot time out. A car pinned to the wall
    // needs a clear route to rejoin before another ram is attempted.
    // Stagger short attacks so two escorts cannot sustain a squeeze.
    const attack=!c.law?.escape||along>13&&(v.age+v.id*3.7)%10<1.5
    const ram=!foot&&stars>=3&&!heavy&&attack
    const spacing=foot?5.1:heavy?11:ram?-1:8
    const distance=abs(ds)-spacing
    const close=clamp(distance*(ram?1.4:.94),-9,stars?18+3*stars:15)
    const top=min(v.cap??100,heavy?43:fast?98:stars?64+4*stars:15)
    // A unit which started ahead slows for the target to catch it.
    // For a reversing suspect, back up without snapping the heading.
    let speed=clamp(along+dir*close,-13,top)
    if(foot)speed=dir*min(top,max(0,close),sqrt(32*max(0,distance)))
    const lead=clamp(abs(ds)*.012,0,.62)
    const offset=v.watch?0:foot?(to.t>0?-3.6:3.6):ram?0:(v.id%2?1:-1)*1.1
    if((p.think-=dt)<=0||p.foot!==foot||p.ram!==ram){
      p.think=.105
      p.foot=foot;p.ram=ram
      plan(v,p,cars,to,to.t+offset+clamp((to.u||0)*lead,-3.5,3.5),ram,sign(speed)||dir)
    }
    speed=clamp(speed,-p.limit,p.limit)
    const accel=heavy?8:fast?22:15
    v.v=approach(v.v,speed,dt*(abs(speed)<abs(v.v)?23:accel))
    const side=clamp((p.lane-v.t)*2.5,-8,8)
    v.steer=side/8
    v.u=approach(v.u,side,dt*(v.slick?2:heavy?12:26))
    v.s+=v.v*dt
    v.t+=v.u*dt*min(1,abs(v.v)/5)
    const facing=clamp(atan2(v.u,abs(v.v)+9),-.48,.48)
    v.yaw+=angle(facing-v.yaw)*min(1,dt*(v.slick?1:8))
    const edge=lane(v.s,v.t,stockSpan(v,v.t<0?-1:1))
    if(edge!==v.t){v.t=edge;v.u=0}
  }
  return {step}
})()
