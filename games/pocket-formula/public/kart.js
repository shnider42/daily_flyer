'use strict'

// A kart has a chassis of its own. Its owner stays in the original grid
// slot, with the original car parked at its actual race distance. No kart
// state, including the finishing time, is ever accepted from a client.
const Kart=(()=>{
  const {min,max,hypot,abs,cos,sin,sign}=Math
  const hull={length:1.13,width:.76,offset:0},coupe={length:1.6,width:.85,offset:0}
  const roof=k=>k.comet?1.12:k.isKart?.8:k.stock?1.45:1.04
  function clearAbove(a,b){
    const gap=(a.z||0)-(b.z||0)
    return gap>roof(b)||gap< -roof(a)
  }
  function shape(k){
    const mask=k.d.broken,body=k.comet?coupe:hull
    if(!mask)return body
    const front=mask&1?.55:body.length,rear=mask&8?.58:body.length
    return {length:(front+rear)*.5,offset:(front-rear)*.5,width:(mask&9)===9?.54:body.width}
  }
  const distance=200,replace=9
  const stopped=k=>!k.z&&!k.vz&&k.v<.45&&abs(k.u)<.45&&!(k.breaks?.[0]?.roll&&k.retired<1.65)
  const remaining=k=>k?.d.out?max(0,replace-k.retired):0
  // Human seats are consecutive at the back of the grid. Keep the regular
  // race allocation-free and append active karts in stable slot order.
  function field(cars){
    let bodies=cars
    for(let i=cars.length-1;i>=0&&cars[i].human;i--){
      if(!cars[i].kart)continue
      if(bodies===cars)bodies=cars.slice()
      bodies.push(cars[i].kart)
    }
    return bodies
  }
  function create(c,n,comet){
    const k={isKart:true,ownerId:c.id,id:n+c.slot,slot:c.slot,human:true,stock:!!c.stock,
      color:c.color,accent:c.accent,number:c.number,team:c.team,helmetThrown:!!c.helmetThrown,
      s:0,t:0,v:0,u:0,yaw:0,steer:0,impact:0,wallLock:0,pedal:0,dust:0,gravel:false,
      gravelTime:0,engineOff:false,horn:0,hornWait:0,reverse:false,back:0,retired:0,
      occupied:false,stopping:false,ovalSpeed:0,serial:(c.kartSerial||0)+1}
    if(comet)Object.assign(k,{comet:true,z:0,vz:0,pitch:0,bank:0,boosting:false,boost:1,
      serveWait:0,hits:0,aerials:0})
    Damage.init(k,c.d.level,c.d.random)
    Strategy.fit(k,'medium')
    return k
  }
  function free(k,c,bodies){
    const side=sign(k.t)||1
    if(abs(k.t)>barrier(k.s,side)-stockSpan(k,side)-.09)return false
    const a=footprint(k)
    for(const b of bodies){
      if(b.finished||b===c.kart||clearAbove(k,b))continue
      const w=b.walk
      if(b!==c&&w&&!w.safe&&hypot(roadGap(w,k),w.t-k.t)<1.9)return false
      if(abs(roadGap(b,k))>12)continue
      const other=footprint(b)
      if(abs(a.p.height-other.p.height)>3)continue
      const dx=other.p.x+other.h.offset*other.x-a.p.x,dy=other.p.y+other.h.offset*other.y-a.p.y
      if(overlap(a,other,dx,dy).depth>-.06)return false
    }
    return true
  }
  function seat(c){
    const w=c.walk,k=c.kart
    w.s=k.s;w.t=k.t;w.speed=k.v;w.yaw=k.yaw;w.z=k.z||0
    k.helmetThrown=!!c.helmetThrown
  }
  function board(c,cars,comet=false){
    const w=c.walk,old=c.kart
    if(!w?.post||w.hit||w.kart||w.jump||w.ride!=null||w.scoot||w.camera)return
    if(w.safe)return TrackCrew.tell(w,'Jump back onto the track')
    if(w.kit)return TrackCrew.tell(w,'Deliver your supplies first')
    if(remaining(old))return TrackCrew.tell(w,'Replacement in '+Math.ceil(remaining(old))+'s')
    if(old&&!stopped(old))return TrackCrew.tell(w,'Wait for the vehicle to stop')
    const nearby=old&&!old.d.out&&!!old.comet===comet&&TrackCrew.distance(w,old)<2.8
    if(!nearby){
      // Prefer the exact spot under the driver's feet. A small side step
      // gives the hubs clearance beside a wide Formula car or guardrail.
      const next=create(c,cars.length,comet),side=sign(w.t)||1,bodies=field(cars)
      let found=false
      for(const dt of [0,.2,-.2,.55,-.55,.92,-.92]){
        next.s=w.s;next.t=w.t+dt*side
        if(free(next,c,bodies)){found=true;break}
      }
      if(!found)return TrackCrew.tell(w,'Find clear pavement')
      // Calling a parked kart over does not heal it, reset wear or
      // create extra wrecks. Only a total loss earns a replacement.
      if(old&&!old.d.out){
        next.d=old.d;next.wear=old.wear
        // The two variants share one chassis and one boost reservoir.
        if(old.boost!=null)for(const key of ['boost','serveWait','hits','aerials'])next[key]=old[key]
      }
      c.kart=next;c.kartSerial=next.serial
      for(const b of bodies)contacts.delete(pairKey(next,b))
    }
    const k=c.kart
    k.engineOff=k.stopping=k.reverse=k.held=false;k.back=0;k.occupied=true
    k.start=k.s;k.time=k.result=0;k.clean=true
    k.v=k.u=k.steer=k.pedal=0;k.skating=null
    TrackCrew.cancel(w)
    w.kart=true;w.hail=false
    w.dash=w.flag=w.flash=w.horn=w.spin=w.ttl=0
    seat(c)
  }
  function leave(c,cars){
    const k=c.kart,w=c.walk
    if(!stopped(k))return
    const side=k.t>=0?-1:1,scale=max(.55,1-at(k.s).k*k.t)
    for(const [x,y] of [[0,1.42],[0,-1.42],[-1.85,0],[1.85,0],[0,2.3],[0,-2.3]]){
      const s=k.s+(x*cos(k.yaw)-side*y*sin(k.yaw))/scale
      const t=k.t+x*sin(k.yaw)+side*y*cos(k.yaw)
      if(abs(t)>Foot.wall(s,sign(t)||1)-.9||Foot.contact(s,t,cars))continue
      k.occupied=k.stopping=k.reverse=false;k.engineOff=true
      k.v=k.u=k.steer=k.pedal=k.horn=k.back=0;k.skating=k.slide=null
      w.kart=false;w.s=s;w.t=t;w.speed=w.z=0;w.yaw=k.yaw
      TrackCrew.tell(w,!k.d.out?(k.comet?'Comet parked':'Kart parked'):remaining(k)?'Wrecked · Spare in '+Math.ceil(remaining(k))+'s':'Spare ready')
      return
    }
    // If pinned, walk out behind the rail instead of trapping the player.
    if(Foot.refuge(k.s,side)||Foot.refuge(k.s,-side)){
      k.occupied=k.stopping=false;k.engineOff=true;k.v=k.u=k.pedal=k.horn=0;k.skating=k.slide=null
      w.kart=false
      TrackCrew.drop(w)
    }
  }
  function action(c,name,cars){
    const k=c.kart
    if(name==='kart'||name==='enter'||name==='comet'&&k.comet){
      if(stopped(k))return leave(c,cars)
      k.stopping=!k.stopping
    }
    if(name==='use'&&!k.d.out&&!k.hornWait){k.horn=.55;k.hornWait=.85}
    if(!k.comet||k.d.out||k.stopping)return
    if(name==='jump')launch(k)
    if(name==='fun')Midway.serve(c)
  }
  // A tap is a ballistic hop. Held thrust bends the arc towards a hover,
  // then gravity takes over until the wheels touch down. Never auto-launch
  // on the next landing just because a trigger is still held.
  function launch(k){
    if(k.z||k.vz||k.reverse||k.skating||k.boost<.12)return
    k.vz=7.2
    k.boost-=.12
  }
  function flight(k,dt,held,turn){
    if(held&&!k.held)launch(k)
    k.held=held
    k.boosting=held&&k.boost>0&&!!(k.z||k.vz)
    if(k.z||k.vz){
      const target=min(6.5,1.6*(5.5-k.z))
      const thrust=k.boosting?clamp(9.81+5.5*(target-k.vz),0,22):0
      if(k.boosting)k.boost=max(0,k.boost-dt*.5)
      k.z+=dt*(k.vz+.5*(thrust-9.81)*dt)
      k.vz+=dt*(thrust-9.81)
      if(k.z>5.5){k.z=5.5;k.vz=min(k.vz,0)}
      if(k.z<=0){
        k.impact=max(k.impact,min(.28,abs(k.vz)*.023))
        k.z=k.vz=0;k.boosting=false
      }
    }
    const response=1-Math.exp(-dt*10)
    k.pitch+=(clamp(k.vz*.052,-.4,.4)-k.pitch)*response
    k.bank+=((k.z?turn*.46:0)-k.bank)*response
  }
  // Negative keys keep the ordinary car-to-car latch stable when a kart
  // is added or removed. Never change the indices used by the lap table.
  const pairKey=(k,b)=>-1-min(k.id,b.id)*64-max(k.id,b.id)
  function step(c,dt,input){
    const k=c.kart
    k.impact=max(0,k.impact-2*dt)
    k.horn=max(0,k.horn-dt);k.hornWait=max(0,k.hornWait-dt)
    if(k.boost!=null){
      k.serveWait=max(0,k.serveWait-dt)
      const pilot=k.occupied&&!k.d.out&&!k.stopping
      if(k.comet)flight(k,dt,pilot&&input.boost===true,pilot?input.turn||0:0)
      if(!k.z)k.boost=min(1,k.boost+dt*.25)
    }
    if(k.d.out){
      k.engineOff=true;k.pedal=0;k.horn=0
      drive(k,dt,0,0)
      return
    }
    k.wallLock=max(0,k.wallLock-dt)
    if(!k.occupied&&!k.v&&!k.u&&!k.skating)return
    const braking=!k.occupied||k.stopping
    const throttle=braking?-1:clamp(input.throttle||0,-1,1)
    const turn=braking?0:clamp(input.turn||0,-1,1)
    const prev=k.v,wasBack=k.reverse
    k.pedal=throttle
    const health=Damage.step(k,dt,throttle),rubber=Strategy.step(k,k.z?0:dt,throttle)
    if(k.d.out)return
    k.gravel=!k.z&&gravel(k.s,k.t)
    const hill=hillForces(k),loose=k.gravel?.65:0
    const grip=k.z?1.55+min(1,k.v/36):health.grip*rubber.grip*hill.load*(1-loose)
    // A brake tap always stops. Continue holding from rest for reverse.
    k.back=throttle<-.5&&!braking&&!k.z&&k.v<.2&&!k.skating?k.back+dt:0
    if(k.back>.55)k.reverse=true
    if(k.reverse&&(!k.v&&throttle>=0||k.skating))k.reverse=false
    const dir=k.reverse?-1:1
    const demand=braking?-1:throttle*dir
    // Boost alone can catch a serve. Brake in flight to cut the
    // forward push without also giving up lift.
    let driveForce
    if(k.z){
      // Extra launch thrust lets the pilot transfer a thumb from Serve to
      // Boost. Fade it out by 20 m/s and cut it entirely under full brake.
      const launchThrust=12*clamp(1-k.v/20,0,1)*min(1,1+demand)
      driveForce=k.boosting?16+launchThrust+demand*(demand>0?2:20):demand*(demand>0?8:5)
    }
    else if(demand>0)driveForce=demand*(k.reverse?4.8:k.comet?12.5:9.6)*health.power*rubber.traction*(1-loose)
    else driveForce=demand*(k.comet?18:14)*health.braking*rubber.braking*(1-loose)
    const drag=(k.z?.25:1.38)+(k.comet?.0031:.0065)*k.v*k.v+health.drag+(k.gravel?min(18,k.v*.86):0)
    const top=k.reverse?5:k.comet?58:36
    if(k.v||driveForce>0)k.v=clamp(k.v+dt*(driveForce+(k.z?0:dir*hill.gravity)-drag),0,max(top,k.v-dt*12))
    if(k.skating)advanceSlide(k,dt,turn,throttle,grip,prev,point(k.s))
    else{
      k.v*=dir
      advancePlayer(k,dt,turn,grip,loose,health.pull,wasBack?-prev:prev)
      k.v=abs(k.v)
    }
    const side=sign(k.t)||1,limit=barrier(k.s,side)-stockSpan(k,side)
    if(abs(k.t)>=limit)wallContact(k,side,limit)
    if(k.v<.05&&!k.skating&&!demand)k.u=k.v=0
    if(k.z)k.tireSlip=0
    else Skid.step(k,dt,throttle,clock+retireTime)
  }
  function finishStep(c,cars,dt){
    const k=c.kart
    k.ovalSpeed=(k.reverse?-1:1)*k.v*cos(k.yaw)
    if(!k.occupied)return
    seat(c)
    if(k.impact>.05)k.clean=false
    if(k.impact&&c===me)impactPulse=max(impactPulse,k.impact)
    if(k.stopping&&stopped(k))return leave(c,cars)
    if(k.comet||k.d.out||k.result||!k.time&&k.v<.1)return
    k.time+=dt
    if(k.s-k.start>=distance){
      k.result=Math.round(1000*k.time)
      const stats=c.crew
      if(!stats.kartBest||k.result<stats.kartBest)stats.kartBest=k.result
      TrackCrew.award(c,k.clean?5:3,(k.clean?'Clean run':'Kart dash')+' · '+(k.result/1000).toFixed(2)+'s')
    }
  }
  function snapshot(k,q,damage){
    if(!k)return null
    return {isKart:true,ownerId:k.ownerId,id:k.id,serial:k.serial,stock:k.stock,number:k.number,color:k.color,accent:k.accent,
      ...(k.comet?{comet:true,z:q(k.z),vz:q(k.vz),pitch:q(k.pitch),bank:q(k.bank),boost:q(k.boost),
        boosting:k.boosting,serveWait:q(k.serveWait),hits:k.hits,aerials:k.aerials}:{}),
      helmetThrown:k.helmetThrown,occupied:k.occupied,stopping:k.stopping,engineOff:k.engineOff,
      s:q(k.s),t:q(k.t),yaw:q(k.yaw),steer:q(k.steer),v:q(k.v),u:q(k.u),pedal:q(k.pedal),
      horn:q(k.horn),hornWait:q(k.hornWait),impact:q(k.impact),gravel:k.gravel,sliding:!!k.skating,
      reverse:k.reverse,tireSlip:q(k.tireSlip),retired:q(k.retired),wear:k.wear.map(q),d:damage(k.d),
      breaks:k.breaks,clean:k.clean,start:q(k.start),time:q(k.time),result:k.result,hazard:k.hazard||0}
  }
  return {board,action,step,finishStep,snapshot,field,stopped,remaining,shape,distance,pairKey,clearAbove,roof}
})()
