'use strict'

// A kart has a chassis of its own. Its owner stays in the original grid
// slot, with the original car parked at its actual race distance. No kart
// state, including the finishing time, is ever accepted from a client.
const Kart=(()=>{
  const {min,max,hypot,abs,cos,sin,sign}=Math
  const hull={length:1.13,width:.76,offset:0},coupe={length:1.6,width:.85,offset:0}
  const roof=k=>k.fleet?Fleet.models[k.fleet].height:k.comet?1.12:k.isKart?.8:k.stock?1.45:1.04
  function clearAbove(a,b){
    const gap=(a.z||0)-(b.z||0)
    return gap>roof(b)||gap< -roof(a)
  }
  function shape(k){
    if(k.fleet)return Fleet.models[k.fleet].hull
    const mask=k.d.broken,body=k.comet?coupe:hull
    if(!mask)return body
    const front=mask&1?.55:body.length,rear=mask&8?.58:body.length
    return {length:(front+rear)*.5,offset:(front-rear)*.5,width:(mask&9)===9?.54:body.width}
  }
  const distance=200,replace=9
  const stopped=k=>!k.z&&!k.vz&&k.v<.45&&abs(k.u)<.45&&!(k.breaks?.[0]?.roll&&k.retired<1.65)
  const remaining=k=>k?.d.out?max(0,replace-k.retired):0
  function waitForKart(c){
    return c.walk?.spareWait??remaining(c.kart&&!c.kart.comet&&!c.kart.fleet?c.kart:c.stowedKart)
  }
  function reserves(c,dt){
    const kart=c.stowedKart,comet=c.stowedComet
    if(remaining(kart))kart.retired+=dt
    if(c.stowedFleet)for(const key in c.stowedFleet){
      const saved=c.stowedFleet[key]
      if(remaining(saved))saved.retired+=dt
      saved.gearWait=max(0,saved.gearWait-dt)
    }
    if(comet){
      comet.boost=min(1,comet.boost+dt*.25)
      comet.serveWait=max(0,comet.serveWait-dt)
    }
  }
  // Leave the four player IDs intact. Chaos can also launch an AI kart,
  // so give each driver a stable collision key independent of its position.
  const slot=c=>c.human?c.slot:Roster.maxPlayers+c.id
  function field(cars,visual=false){
    let bodies=cars
    for(let i=cars.length-1;i>=0&&(cars[i].human||cars[i].kind);i--){
      const k=cars[i].kart
      if(!k||k.park||!visual&&k.burst)continue
      if(bodies===cars)bodies=cars.slice()
      bodies.push(cars[i].kart)
    }
    return bodies
  }
  function create(c,n,comet){
    const k={isKart:true,ownerId:c.id,id:n+slot(c),slot:slot(c),human:true,stock:!!c.stock,
      color:c.color,accent:c.accent,number:c.number,team:c.team,helmetThrown:!!c.helmetThrown,
      s:0,t:0,v:0,u:0,yaw:0,steer:0,impact:0,wallLock:0,pedal:0,dust:0,gravel:false,
      gravelTime:0,engineOff:false,horn:0,hornWait:0,reverse:false,back:0,retired:0,
      occupied:false,stopping:false,ovalSpeed:0,serial:(c.kartSerial||0)+1}
    if(comet)Object.assign(k,{comet:true,z:0,vz:0,pitch:0,bank:0,boosting:false,boost:1,jet:false,empty:false,second:false,dodgeTime:0,
      serveWait:0,hits:0,aerials:0,park:false,grounded:true,flip:0,flipX:0,flipY:0,kick:0,canFlip:true,
      rings:0,nextRing:0,stress:0,blaze:0,burst:0,reboot:0,shield:0,pilot:null})
    Damage.init(k,comet?'basic':c.d.level,c.d.random)
    Strategy.fit(k,'medium')
    return k
  }
  function free(k,c,bodies){
    const side=sign(k.t)||1
    if(abs(k.t)>barrier(k.s,side)-stockSpan(k,side)-.09)return false
    const a=footprint(k)
    for(const b of bodies){
      if(b.finished||b===c.kart||clearAbove(k,b))continue
      if(k.fleet==='helicopter'){
        for(const person of [b.officer,b.medic,b.rescue?.body]){
          if(person&&abs(roadGap(person,k))<3.45&&abs(person.t-k.t)<1.8)return false
        }
      }
      const w=b.walk
      if(b!==c&&w&&!w.kart&&!w.safe){
        if(k.fleet){
          if(abs(roadGap(w,k))<a.h.length+.5&&abs(w.t-k.t)<a.h.width+.5)return false
        }else if(hypot(roadGap(w,k),w.t-k.t)<1.9)return false
      }
      // Football runners were checked above and have no vehicle footprint.
      if(b.footballPlayer||abs(roadGap(b,k))>12)continue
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
  // The Comet uses its own loss and recovery cycle. No race retirement,
  // repairs, driver casualty state or random mechanical fault is involved.
  const floor=(s,t)=>Freeride.floor(s,t)
  const airLimit=(s,side)=>{
    // Keep the local track coordinate valid on the inside of hairpins.
    const edge=barrier(s,side)
    const curve=at(s).k*side
    return edge+clamp(curve>0?.73/curve-edge:15,0,15)
  }
  const airborne=k=>k.park?!k.grounded:!!(k.z||k.vz)
  function burst(k){
    if(k.burst)return
    k.burst=.001;k.blaze=0;k.reboot=1.65
    k.reseat=k.occupied||!!k.pilot
    k.occupied=k.jet=k.boosting=k.stopping=k.reverse=false
    k.engineOff=true;k.skating=null;k.flip=0;k.canFlip=false
    k.v=k.u=k.vz=k.horn=k.pedal=0
    k.impact=1
  }
  function crash(k,speed){
    if(!k.comet||k.burst||speed<14||k.shield>0)return
    // Repeated smaller blows add up. Burning gives the pilot a moment
    // to bail. A square impact at speed breaks the shell immediately.
    k.impact=max(k.impact,min(1,speed/25))
    if(speed>=33||k.blaze&&speed>=17)return burst(k)
    k.stress=min(1,k.stress+.28+(speed-14)*.072)
    if(!k.blaze&&(speed>=24||k.stress>=1||k.d.random()<k.stress))k.blaze=1.35
  }
  function eject(k){
    k.pilot={age:0,x:0,y:0,z:k.z+1.1,vz:max(-3,k.vz)+4.8,side:k.slot%2?-1:1}
    k.occupied=k.jet=k.boosting=k.stopping=false
    k.engineOff=true;k.horn=0
  }
  function abandon(c){
    const k=c.kart
    k.pilot=null;k.occupied=k.jet=k.boosting=k.stopping=k.reseat=false
    k.engineOff=true;k.horn=0;c.walk.kart=false
  }
  function tumble(k,dt){
    const p=k.pilot
    if(p.landed)return
    p.age+=dt
    p.x=p.side*min(4,3.4*p.age)
    p.y=-min(3,p.age*1.35)
    p.z+=dt*(p.vz-7*dt);p.vz-=14*dt
    const ground=k.park?floor(k.s+p.y*cos(k.yaw)-p.x*sin(k.yaw),k.t+p.y*sin(k.yaw)+p.x*cos(k.yaw)):0
    if(p.z<=ground&&p.vz<0){
      p.z=ground;p.landed=true
      // No pilot state ever passes into the on-foot retirement logic.
      burst(k)
    }
  }
  function flip(k,input){
    if(!k.canFlip||k.flip||k.skating||k.blaze)return
    const dodge=airborne(k)
    const x=abs(input.turn||0)>.2?input.turn:0,y=abs(input.throttle||0)>.2?input.throttle:0
    k.canFlip=false;k.second=true;k.dodgeTime=0
    if(dodge&&!x&&!y){
      // A neutral second jump arrests a fall without adding forward speed.
      k.vz=min(12,max(0,k.vz)+7.1)
      return
    }
    const n=hypot(x,y)||1
    k.flipX=x/n;k.flipY=x||y?y/n:1
    k.flip=.001;k.cancelFlip=false;k.grounded=false
    k.vz=dodge?max(2.9,min(6,k.vz+1)):7.6
    const forward=(k.reverse?-k.v:k.v)+k.flipY*13
    k.v=min(58,abs(forward));k.reverse=forward<0
    if(k.park)k.u+=17*k.flipX
    else{
      // Road lateral velocity is in track coordinates. Apply a sideways
      // impulse over the spin independently of ordinary tire slip.
      k.u=forward*sin(k.yaw)
      k.kick=18*k.flipX
    }
  }
  function place(c,k,cars){
    const base=k.anchor||{s:c.s,t:c.t}
    const bodies=field(cars)
    k.yaw=0
    for(const ds of [0,5,-5,10,-10,15,-15,25,-25]){
      k.s=base.s+ds
      for(const t of [base.t,0,-3,3,-5,5]){
        k.t=t
        if(free(k,c,bodies))return true
      }
    }
    return false
  }
  function resetComet(c,cars,park,respawn){
    const old=c.kart,w=c.walk,next=create(c,cars.length,true)
    next.anchor=park&&!old.park&&!airborne(old)?{s:old.s,t:old.t}:old.anchor
    next.park=park
    next.occupied=true
    next.hits=old.hits;next.aerials=old.aerials
    next.rings=old.rings;next.nextRing=old.nextRing
    next.shield=respawn?1.2:.48
    next.held=old.held
    if(!respawn){
      next.serveWait=old.serveWait;next.boost=old.boost;next.stress=old.stress
    }
    if(park){
      Freeride.spawn(next)
      // Each driver's launch lane is distinct. Skip anyone idling there.
      for(let i=0;i<4&&cars.some(b=>b!==c&&b.kart?.park&&hypot(b.kart.s-next.s,b.kart.t-next.t)<3.75);i++)next.s-=6
    }else if(!place(c,next,cars)){
      // A pile-up can briefly cover the entire grid. Stay out of the
      // collision field and try again instead of spawning inside a car.
      if(respawn)old.reboot=.25
      else TrackCrew.tell(w,'Return blocked · Try again')
      return
    }
    next.start=next.s
    if(c.midway?.ball)c.midway.ball=null
    c.kart=next;c.kartSerial=next.serial
    for(const b of field(cars))contacts.delete(pairKey(next,b))
    seat(c)
  }
  function stuntStep(c,k,dt,input){
    k.shield=max(0,k.shield-dt)
    k.stress=max(0,k.stress-dt*.046)
    if(k.pilot)tumble(k,dt)
    if(k.blaze&&(k.blaze-=dt)<=0)burst(k)
    if(k.burst){
      k.burst+=dt
      k.reboot=max(0,k.reboot-dt)
      if(!k.reboot&&(!k.pilot||k.pilot.landed)){
        if(k.reseat)resetComet(c,cars,k.park,true)
        else c.kart=null
      }
      return true
    }
    if(k.flip){
      // Opposite input checks the rotation before the car rolls over.
      // Keep the dodge impulse and spend the jump even on a cancellation.
      const oppose=(input.pitchAxis||0)*k.flipY-(input.turn||0)*k.flipX
      if(k.occupied&&!k.stopping&&k.flip>.10&&k.flip<.39&&oppose>.72)k.cancelFlip=true
      k.flip+=k.cancelFlip?-dt/.36:dt/.54
      if(k.flip>=1||k.flip<=0){k.flip=0;k.kick=0;k.cancelFlip=false}
    }
    if(!airborne(k)){
      k.canFlip=!k.flip;k.second=false;k.dodgeTime=0
    }else if(k.dodgeTime>0){
      k.dodgeTime=max(0,k.dodgeTime-dt)
      if(!k.dodgeTime)k.canFlip=false
    }
    const pilot=k.occupied&&!k.d.out&&!k.stopping&&!k.blaze
    const held=pilot&&input.boost===true
    if(held&&!k.held)launch(k)
    k.held=held
    if(!k.park){
      cometThrust(k,dt,input,pilot)
      return false
    }
    Freeride.step(k,dt,k.occupied?input:{turn:0,throttle:0,boost:false})
    if(k.pilot&&k.grounded)burst(k)
    return true
  }
  function board(c,cars,comet=false,fleet=''){
    const w=c.walk,old=c.kart
    if(!w?.post||w.hit||w.kart||w.jump||w.ride!=null||w.scoot||w.camera)return
    if(w.safe)return TrackCrew.tell(w,'Jump back onto the track')
    if(w.kit)return TrackCrew.tell(w,'Deliver your supplies first')
    if(old?.burst||old?.blaze)return TrackCrew.tell(w,'Stay clear of the Comet')
    const matching=old&&!!old.comet===comet&&(old.fleet||'')===fleet
    const saved=matching?old:fleet?c.stowedFleet?.[fleet]:comet?c.stowedComet:c.stowedKart
    const wait=fleet?remaining(saved):!comet&&waitForKart(c)
    if(wait)return TrackCrew.tell(w,'Replacement in '+Math.ceil(wait)+'s')
    if(old&&!stopped(old))return TrackCrew.tell(w,'Wait for the vehicle to stop')
    const nearby=matching&&!old.d.out&&TrackCrew.distance(w,old)<2.8
    if(!nearby){
      // Prefer the exact spot under the driver's feet. A small side step
      // gives the hubs clearance beside a wide Formula car or guardrail.
      const next=create(c,cars.length,comet),side=sign(w.t)||1
      const bodies=fleet?trafficField():field(cars)
      if(fleet)Object.assign(next,{fleet,beacon:0,gearWait:saved?.gearWait||0,link:null,crank:0})
      if(fleet==='helicopter')Helicopter.init(next)
      let found=false
      search:for(const ds of fleet?[0,1.6,-1.6,3.2,-3.2,4.8,-4.8,6.4,-6.4]:[0]){
        for(const dt of fleet?[0,.4,-.4,.8,-.8,1.2,-1.2,1.8,-1.8]:[0,.2,-.2,.55,-.55,.92,-.92]){
          next.s=w.s+ds;next.t=w.t+dt*side
          if(free(next,c,bodies)){found=true;break search}
        }
      }
      if(!found)return TrackCrew.tell(w,'Find clear pavement')
      // Calling a parked kart over does not heal it, reset wear or
      // create extra wrecks. Only a total loss earns a replacement.
      // Stow the other toy off the field. Keep each chassis, wear and
      // boost independent even when repeatedly swapping vehicles.
      if(saved&&!saved.d.out){
        next.d=saved.d;next.wear=saved.wear
        if(comet)for(const key of ['boost','serveWait','hits','aerials','stress','rings','nextRing'])next[key]=saved[key]
      }
      if(fleet==='bicycle')Fleet.pedalDamage(next)
      if(!matching&&old){
        if(old.fleet)(c.stowedFleet??={})[old.fleet]=old
        else c[old.comet?'stowedComet':'stowedKart']=old
      }
      if(fleet){
        if(c.stowedFleet)delete c.stowedFleet[fleet]
      }else c[comet?'stowedComet':'stowedKart']=null
      if(comet)next.anchor={s:next.s,t:next.t}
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
    if(k.fleet)Fleet.park(k)
    const side=k.t>=0?-1:1,scale=max(.55,1-at(k.s).k*k.t)
    const gap=k.fleet?shape(k).width+.65:1.42,end=k.fleet?shape(k).length+.7:1.85
    for(const [x,y] of [[0,gap],[0,-gap],[-end,0],[end,0],[0,2.3],[0,-2.3]]){
      const s=k.s+(x*cos(k.yaw)-side*y*sin(k.yaw))/scale
      const t=k.t+x*sin(k.yaw)+side*y*cos(k.yaw)
      if(abs(t)>Foot.wall(s,sign(t)||1)-.9||Foot.contact(s,t,cars))continue
      k.occupied=k.stopping=k.reverse=false;k.engineOff=true
      k.v=k.u=k.steer=k.pedal=k.horn=k.back=0;k.skating=k.slide=null
      w.kart=false;w.s=s;w.t=t;w.speed=w.z=0;w.yaw=k.yaw
      TrackCrew.tell(w,!k.d.out?(k.fleet?Fleet.name(k)+' parked':k.comet?'Comet parked':'Kart parked'):remaining(k)?'Wrecked · Spare in '+Math.ceil(remaining(k))+'s':'Spare ready')
      return
    }
    // If pinned, walk out behind the rail instead of trapping the player.
    if(Foot.refuge(k.s,side)||Foot.refuge(k.s,-side)){
      k.occupied=k.stopping=false;k.engineOff=true;k.v=k.u=k.pedal=k.horn=0;k.skating=k.slide=null
      w.kart=false
      TrackCrew.drop(w)
    }
  }
  function action(c,name,cars,input={}){
    const k=c.kart
    if(k.comet){
      if(k.burst||k.pilot)return
      if(name==='eject')return eject(k)
      if(k.blaze)return
      if(name==='park'||k.park&&['kart','enter','comet'].includes(name)){
        if(typeof Freeride!=='undefined')resetComet(c,cars,!k.park,false)
        return
      }
      if(name==='flip'&&!k.stopping)return flip(k,input)
    }
    if(name==='kart'||name==='enter'||name==='comet'&&k.comet){
      if(stopped(k))return leave(c,cars)
      k.stopping=!k.stopping
      if(k.fleet==='helicopter')Helicopter.exit(k)
    }
    if(name==='use'&&!k.d.out&&!k.hornWait){k.horn=.55;k.hornWait=.85}
    if(!k.comet||k.d.out||k.stopping)return
    if(name==='jump')launch(k)
    if(name==='fun')Midway.serve(c)
  }
  // A tap and the follow-up are mechanical jumps. They work on an empty
  // tank. Driving off a ramp saves the dodge until landing.
  function launch(k){
    if(airborne(k)||k.skating||k.flip||k.blaze)return
    k.grounded=false;k.dodgeTime=1.25
    k.vz=k.park?9.5:7.2
  }
  function flight(k,dt,turn){
    if(k.z||k.vz){
      const target=min(6.5,1.6*(5.5-k.z))
      const thrust=k.jet?23*sin(k.pitch):k.boosting?clamp(9.81+5.5*(target-k.vz),0,22):0
      k.z+=dt*(k.vz+.5*(thrust-9.81)*dt)
      k.vz+=dt*(thrust-9.81)
      if(k.z>5.5){k.z=5.5;k.vz=min(k.vz,0)}
      if(k.z<=0){
        k.impact=max(k.impact,min(.28,abs(k.vz)*.023))
        k.z=k.vz=0;k.boosting=false;k.grounded=true
        if(!k.flip)k.canFlip=true
        if(k.pilot)burst(k)
      }
    }
    const response=1-Math.exp(-dt*10)
    if(k.grounded)k.pitch*=1-response
    k.bank+=((k.z?turn*.46:0)-k.bank)*response
  }
  // Negative keys keep the ordinary car-to-car latch stable when a kart
  // is added or removed. Never change the indices used by the lap table.
  const pairKey=(k,b)=>-1-min(k.id,b.id)*64-max(k.id,b.id)
  const cometHealth={grip:1,traction:1,power:1,braking:1,drag:0,pull:0}
  function step(c,dt,input){
    const k=c.kart
    k.impact=max(0,k.impact-2*dt)
    k.horn=max(0,k.horn-dt);k.hornWait=max(0,k.hornWait-dt)
    const model=k.fleet&&Fleet.models[k.fleet]
    if(model)Fleet.tick(k,dt)
    if(k.fleet==='helicopter')return Helicopter.step(c,dt,input,free)
    if(k.comet){
      k.serveWait=max(0,k.serveWait-dt)
      if(stuntStep(c,k,dt,input))return
      flight(k,dt,k.occupied?input.turn||0:0)
      if(k.burst)return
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
    const health=k.comet?cometHealth:Damage.step(k,dt,throttle),rubber=k.comet?cometHealth:Strategy.step(k,dt,throttle)
    if(k.d.out)return
    k.gravel=!k.z&&gravel(k.s,k.t)
    const hill=hillForces(k),loose=k.gravel?.65:0
    k.surface=k.z?'asphalt':at(k.s).surface||'asphalt'
    const patch=RoadContact.sample(k,k.surface)
    const grip=k.z?1.55+min(1,k.v/36):health.grip*rubber.grip*hill.load*patch.grip*(1-loose)*(model?model.grip:1)
    // A brake tap always stops. Continue holding from rest for reverse.
    k.back=throttle<-.5&&!braking&&!k.z&&k.v<.2&&!k.skating?k.back+dt:0
    if(k.back>.55)k.reverse=true
    if(k.reverse&&(!k.v&&(throttle>=0||k.jet)||k.skating))k.reverse=false
    const dir=k.reverse?-1:1
    const demand=braking?-1:throttle*dir
    // Boost alone can catch a serve. Brake in flight to cut the
    // forward push without also giving up lift.
    let driveForce
    if(k.jet){
      // Burn against existing reverse motion before accelerating forward.
      // A jet can reach top speed without the driver also holding gas.
      driveForce=dir*(23*cos(k.pitch)+max(0,throttle)*5)
    }else if(k.z){
      // Extra launch thrust lets the pilot transfer a thumb from Serve to
      // Boost. Fade it out by 20 m/s and cut it entirely under full brake.
      const launchThrust=12*clamp(1-k.v/20,0,1)*min(1,1+demand)
      driveForce=k.boosting?16+launchThrust+demand*(demand>0?2:20):demand*(demand>0?8:5)
    }
    else if(demand>0)driveForce=demand*(model?Fleet.force(k):k.reverse?4.8:k.comet?12.5:9.6)*health.power*rubber.traction*patch.power*(1-loose)
    else driveForce=demand*(model?model.brake:k.comet?18:14)*health.braking*rubber.braking*patch.brake*(1-loose)
    if(!k.z&&!k.jet&&driveForce>0&&typeof Ritmo!=='undefined'&&mixedSeries)driveForce*=Ritmo.gain(k,cars)
    const drag=(model?model.drag+k.v*k.v*model.air:(k.z?.25:1.38)+(k.comet?.0031:.0065)*k.v*k.v)+health.drag+patch.drag*k.v+(k.z?0:Drift.scrub(k))+(k.gravel?min(18,k.v*.86):0)
    const top=model?Fleet.speed(k):k.reverse&&!(k.comet&&k.z)?5:k.comet?58:36
    if(k.v||driveForce>0)k.v=clamp(k.v+dt*(driveForce+(k.z?0:dir*hill.gravity)-drag),0,max(top,k.v-dt*12))
    if(k.skating){Drift.clear(k);advanceSlide(k,dt,turn,throttle,grip,prev,point(k.s))}
    else{
      k.v*=dir
      advancePlayer(k,dt,turn,grip,loose,health.pull,wasBack?-prev:prev)
      k.v=abs(k.v)
    }
    if(k.kick){
      const shove=dt*k.kick
      k.s-=shove*sin(k.yaw);k.t+=shove*cos(k.yaw)
      k.kick*=Math.exp(-dt*2.35)
    }
    const side=sign(k.t)||1,limit=barrier(k.s,side)-stockSpan(k,side)
    if(abs(k.t)>=limit){
      if(k.comet&&k.z>1.55){
        if(abs(k.t)>airLimit(k.s,side))burst(k)
      }else if(k.comet&&abs(k.t)>limit+3)burst(k)
      else wallContact(k,side,limit)
    }
    if(k.comet&&k.burst)return
    if(k.v<.05&&!k.skating&&!demand)k.u=k.v=0
    if(k.z)k.tireSlip=0
    else Skid.step(k,dt,throttle,clock+retireTime)
  }
  function finishStep(c,cars,dt){
    const k=c.kart
    k.ovalSpeed=(k.reverse?-1:1)*k.v*cos(Drift.heading(k))
    if(!k.occupied){
      if(k.pilot||k.reseat)seat(c)
      return
    }
    seat(c)
    if(k.impact>.05)k.clean=false
    if(k.impact&&c===me)impactPulse=max(impactPulse,k.impact)
    if(k.stopping&&stopped(k)&&!k.blaze)return leave(c,cars)
    if(k.fleet||k.comet||k.d.out||k.result||!k.time&&k.v<.1)return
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
    return {...(k.slick?{slick:q(k.slick)}:{}),...(k.protectedUntil?{protectedUntil:k.protectedUntil}:{}),isKart:true,ownerId:k.ownerId,id:k.id,serial:k.serial,stock:k.stock,number:k.number,color:k.color,accent:k.accent,
      ...(k.fleet?Fleet.snapshot(k,q):{}),
      ...(k.comet?{comet:true,z:q(k.z),vz:q(k.vz),pitch:q(k.pitch),bank:q(k.bank),boost:q(k.boost),
        park:k.park,...(k.park?{padMask:k.padMask||0}:{}),grounded:k.grounded,flip:q(k.flip),cancelFlip:!!k.cancelFlip,flipX:q(k.flipX),flipY:q(k.flipY),canFlip:k.canFlip,
        rings:k.rings,nextRing:k.nextRing,blaze:q(k.blaze),burst:q(k.burst),reboot:q(k.reboot),
        pilot:k.pilot?{x:q(k.pilot.x),y:q(k.pilot.y),z:q(k.pilot.z),age:q(k.pilot.age),landed:!!k.pilot.landed}:null,
        boosting:k.boosting,jet:k.jet,empty:k.empty,dodgeTime:q(k.dodgeTime),serveWait:q(k.serveWait),hits:k.hits,aerials:k.aerials}:{}),
      helmetThrown:k.helmetThrown,occupied:k.occupied,stopping:k.stopping,engineOff:k.engineOff,
      slipAngle:q(k.slipAngle||0),s:q(k.s),t:q(k.t),yaw:q(k.yaw),steer:q(k.steer),v:q(k.v),u:q(k.u),pedal:q(k.pedal),
      horn:q(k.horn),hornWait:q(k.hornWait),impact:q(k.impact),gravel:k.gravel,sliding:!!k.skating,
      reverse:k.reverse,tireSlip:q(k.tireSlip),retired:q(k.retired),wear:k.wear.map(q),d:damage(k.d),
      breaks:k.breaks,clean:k.clean,start:q(k.start),time:q(k.time),result:k.result,hazard:k.hazard||0}
  }
  return {slot,crash,waitForKart,reserves,airLimit,get parkS(){return Freeride.parkS},get parkT(){return Freeride.parkT},floor,get ramps(){return Freeride.ramps},get rings(){return Freeride.rings},
    board,leave,abandon,action,step,finishStep,snapshot,field,stopped,remaining,shape,distance,pairKey,clearAbove,roof}
})()
