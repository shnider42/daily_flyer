'use strict'

// A driver keeps their network seat, lap count, tools and injuries. Exchange
// the physical machines in place so the old car stays solid where it was left.
const Theft=(()=>{
  const {hypot,atan2,min,max}=Math
  const chassis=('vehicleId kind podModel tunerModel boostPressure stock number team teamIndex livery sourceNumber color accent engineOff '+
    's t yaw v u d compound wear tireSlip wallLock gravel gravelTime dust impact pedal steer retired surface onLip jumpZ jumpV jumpHeight jumpPitch '+
    'rig event breaks hazard slick pelt slide skating wake suction tow pushed energy drift bash cooldown boosting winded chaos moto').split(' ')
  const now=()=>clock+retireTime
  const threat=(b,field,kart=!!b.walk?.kart)=>field.find(a=>{
    const job=a.walk?.theft
    return job&&job.target===b.id&&!!job.kart===kart
  })
  const available=a=>a.vehicleId!=null&&!a.finished&&a.walk&&!a.walk.hit&&!a.walk.jump&&!a.walk.safe&&
    !a.walk.gust&&!a.walk.kart&&!a.walk.scoot&&!a.walk.kit&&!a.walk.camera&&a.walk.ride==null&&
    !a.stagger&&!a.rescue?.absent&&!Rescue.busy(a)&&!a.walk.returning&&!a.walk.work&&!a.walk.instrument
  function near(a,b,c,field){
    if(!b||!c||a===b||b.finished||b.pit||b.rescue?.absent||b.walk?.hit||b.walk?.gust||
      c.moto?.crash||c.rig?.runaway||c.d.out||c.d.fire||c.d.blast||c.park||c.blaze||c.burst||c.z||c.stopping||c.shield||
      (c.protectedUntil||0)>now()||hypot(c.v,c.u||0)>=.5||TrackCrew.distance(a.walk,c)>3.6)return false
    if(c===b&&field.some(p=>p.walk?.ride===b.id))return false
    const rival=threat(b,field,c!==b)
    return !rival||rival===a
  }
  function target(a,field){
    if(!available(a)||now()<5||(a.blockedUntil||0)>now())return null
    let best=null,d=Infinity
    for(const b of field){
      if(b===a)continue
      for(const c of a.human&&b.kart?[b,b.kart]:[b]){
        if(!near(a,b,c,field))continue
        const gap=TrackCrew.distance(a.walk,c)
        if(gap<d){d=gap;best=c}
      }
    }
    return best
  }
  function cancel(a,reason){
    if(!a?.walk?.theft)return
    delete a.walk.theft
    if(reason)TrackCrew.tell(a.walk,reason,1.4)
  }
  function stop(a,msg){
    cancel(a,msg)
    a.blockedUntil=now()+2.5
  }
  function rebase(c,oldS){
    // Only a subsequent crossing can earn a lap. Unwrap around the driver's
    // old position, never around the donor's (potentially several laps ahead).
    c.s=oldS+roadGap(c,{s:oldS})
    if(c.s>=(c.completed+1)*L)c.s-=L
    c.back=0;c.reverse=false;c.backout=null;c.retryAfter=0
    c.handbrake=false;c.slipAngle=0;c.driftMotion=null;c.brakeUntil=c.brakeAgain=0
    c.order=null;c.orderLock=false;c.retired=c.retired||0
    c.finishTime=c.d.out?clock:0
    c.protectedUntil=now()+3
    colors[c.id]=c.color
    for(const b of cars)contacts.delete(min(b.id,c.id)*cars.length+max(b.id,c.id))
  }
  function transfer(a,b,field){
    const sa=a.s,sb=b.s
    // If the unattended machine is itself under attack, its claim follows
    // neither new slot. Let the other player choose again on the next tick.
    cancel(threat(a,field,false),'Driver changed')
    for(const key of chassis){
      const temp=a[key];a[key]=b[key];b[key]=temp
    }
    rebase(a,sa);rebase(b,sb)
    a.engineOff=false
    a.temper=null
    if(a.crew)TrackCrew.leave(a)
    else a.walk=null
    if(b.walk)TrackCrew.tell(b.walk,'Ride stolen! Return for #'+b.number+' or grab another',3)
    if(!b.human)TheftAI.taken(b,a,field)
    a.steals++
  }
  function toy(a,b,field){
    const k=b.kart
    for(const [driver,ride] of [[b,a.kart],[a,k]]){
      driver.kart=ride||null
      if(!ride)continue
      ride.slot=Kart.slot(driver);ride.id=field.length+ride.slot;ride.ownerId=driver.id
      driver.kartSerial=ride.serial=(driver.kartSerial||0)+1
      ride.protectedUntil=now()+3
      for(const c of Kart.field(field))contacts.delete(Kart.pairKey(ride,c))
    }
    cancel(a)
    k.occupied=true;k.engineOff=k.reverse=k.held=false;k.back=0
    k.start=k.s;k.time=k.result=0;k.clean=true
    Object.assign(a.walk,{kart:true,s:k.s,t:k.t,yaw:k.yaw,z:0,speed:0,ttl:0})
    if(b.walk)TrackCrew.tell(b.walk,'Ride stolen!',2)
    a.steals++
  }
  const wireTime=c=>c.isKart?(c.comet?6:4):c.kind==='pod'?9:c.kind==='chariot'||c.kind==='bike'?6:c.stock?7:8
  function step(a,field,dt,input,action){
    const w=a.walk
    let job=w.theft
    if(!input.steal||action||!available(a)||hypot(input.walkX||0,input.walkY||0)>.1){
      cancel(a,'Let go')
      return
    }
    if(!job){
      const c=target(a,field)
      if(!c)return
      const kart=!!c.isKart,full=kart?c.occupied:!c.walk
      job=w.theft={target:kart?c.ownerId:c.id,kart,phase:full?'pull':c.engineOff?'wire':'take',
        age:0,duration:full?2.5:c.engineOff?wireTime(c):.6,resist:0,serial:kart?c.serial:c.vehicleId}
      w.hail=false;w.dash=w.ttl=0
    }
    const b=field[job.target],c=job.kart?b?.kart:b
    if(!near(a,b,c,field)||job.serial!==(job.kart?c.serial:c.vehicleId))return cancel(a,'Lost the ride')
    const occupied=job.kart?c.occupied:!b.walk
    if(job.phase!=='pull'&&occupied)return stop(a,'Driver got back in')
    w.yaw=atan2(c.t-w.t,roadGap(c,w));w.speed=0
    job.age+=dt
    if(job.phase==='pull'){
      if(occupied){
        job.resist=b.resisting?job.resist+dt:0
        if(job.resist>=.9-1e-7)return stop(a,'Driver fought you off')
        if(job.age<job.duration-1e-7)return
        const off=c.engineOff
        if(job.kart)Kart.leave(b,field)
        else Foot.startOnFoot(b,field,w)
        if(!b.walk||b.walk.kart)return stop(a,'Door blocked')
        c.engineOff=off
        b.walk.shield=2
        TrackCrew.tell(b.walk,'Thrown out! Grab a ride',2)
        if(!b.human)TheftAI.ejected(b,a,field)
      }
      if(c.engineOff||!occupied){
        job.phase=c.engineOff?'wire':'take';job.duration=c.engineOff?wireTime(c):.6
        job.age=job.resist=0
        return
      }
    }
    if(job.age<job.duration-1e-7)return
    if(job.kart)toy(a,b,field)
    else transfer(a,b,field)
  }
  function snapshot(c){
    return {vehicleId:c.vehicleId,slick:Math.round((c.slick||0)*100)/100,steals:c.steals,stock:!!c.stock,team:c.team,number:c.number,
      teamIndex:c.teamIndex??null,color:c.color,accent:c.accent,livery:c.livery??null,
      sourceNumber:c.sourceNumber??null,tow:c.tow||0,pushed:!!c.pushed,
      protectedUntil:c.protectedUntil||0,blockedUntil:c.blockedUntil||0}
  }
  return {target,threat,cancel,step,snapshot,eligible:available}
})()
