'use strict'

// One outing per retired driver. Use normal inputs so the race (including the
// room server) still owns reach, cooldowns, collision, injury and lap timing.
const ChaosAI=(()=>{
  const {abs,atan2,cos,sin,min,max,sign,sqrt}=Math
  const distance=(a,b)=>TrackCrew.distance(a,b)
  const bearing=(a,b)=>atan2(b.t-a.t,roadGap(b,a)*max(.55,1-at(a.s).k*a.t))
  const action=name=>({action:name})
  const clear=(p,field,time)=>!field.some(b=>{
    if(b.finished||b.v<3||b.park||aboveTraffic(b))return false
    const x=roadGap(p,b),vx=(b.reverse?-1:1)*b.v*cos(b.yaw)
    const when=clamp(x/(vx||.01),0,time)
    return abs(x-when*vx)<4.8&&abs(b.t+(b.u||0)*when-p.t)<2.6
  })
  function rail(w){
    const side=sign(w.t)||1
    return Foot.refuge(w.s,side)?side:-side
  }
  // In some on-foot starts one trailing driver stays to play. Offset the
  // car behind the players so the launch lane and starting grid stay clear.
  function start(cars){
    if(!mixedSeries||startDuration<6.12||cars.filter(c=>!c.human).length<5)return
    // A single parked racer leaves a lane open. With both lanes occupied,
    // the guest needs room to pass down the middle after the music ends.
    // Use the same chassis clearance as the moving traffic planner.
    const parked=cars.filter(c=>c.human)
    const host=cars.at(-1)
    const c=cars.findLast(c=>!c.human&&c.kind!=='chariot'&&(parked.length===1||parked.every(b=>{
      const path=obstruction(c,b,0)
      return path.left>=0||path.right<=0
    })))
    if(!c||!host.walk)return
    const s=host.s-13,t=min(3,Foot.wall(s,1)-3.9)
    if(t<1)return
    const original={s:c.s,t:c.t}
    Object.assign(c,{s,t})
    if(!Foot.startOnFoot(c,cars)){Object.assign(c,original);return}
    c.engineOff=true
    c.outing={start:true,age:0,turn:1,retry:0,drive:{},roll:startDuration-6}
  }
  function warmup(c,a,cars,dt){
    const w=c.walk
    if(a.age>6||!cars.some(b=>b.human&&b.walk&&!b.walk.kart&&distance(w,b.walk)<28))return
    if(a.age<.7)return {}
    if(a.age>1&&cars.some(b=>b.human&&b.walk?.hit&&distance(b.walk,w)<17)){
      const other=patient(c,cars)
      if(other){a.patient=other.id;return}
    }
    return play(c,a,cars,dt,true)
  }
  function play(c,a,cars,dt,start=false){
    const w=c.walk
    if(w.instrument){
      if(!w.strike&&w.beat>.65)return action('lead'+(1+c.id%4))
      return {}
    }
    if((a.retry-=dt)>0)return {}
    a.retry=.3
    if(w.camera)return !w.shutter&&TrackCrew.photoTargets(w,cars).length?action('photo'):{}
    const other=cars.find(b=>b.human&&b.walk?.instrument&&distance(b.walk,w)<28)
    if(other&&!cars.some(b=>!b.human&&b.walk?.instrument))
      return action(other.walk.instrument==='drums'?'guitar':'drums')
    if(start&&a.roll>.8)return action(c.id%2?'guitar':'drums')
    // Let a pickup game have the passing lane. Avoid throwing a
    // second, unrelated ball through the same receiver.
    if(typeof Football!=='undefined'&&Football.state(cars)?.match)return {}
    if(start||a.roll>.62){
      if(!a.toss){a.toss=true;return action('fun')}
      if(c.midway?.ball&&Midway.prompt(c,cars).ready)return action('fun')
    }else if(a.roll<.28)return action('photo')
    return {}
  }
  // Look ahead for moving traffic, and reuse the walker's local steering for
  // stationary bodies. Never move the actor directly or skip collision checks.
  function go(c,a,cars,dt,target,pace=.9){
    const w=c.walk
    const input=Temper.steer(w,a,bearing(w,target),pace,cars,dt)
    if((a.look=(a.look||0)-dt)<=0){
      a.look=.09
      const p={s:w.s+input.walkY*1.8,t:w.t+input.walkX*1.8}
      const field=Combat.field(cars)
      a.yield=!clear(p,field,.44)&&clear(w,field,.44)
    }
    if(a.yield)return {}
    if(!w.dashWait&&!w.kit&&!w.scoot&&!Rescue.busy(c)&&distance(w,target)>9)input.action='dash'
    return input
  }
  function atRail(c,a,cars,dt){
    const w=c.walk,side=rail(w)
    if(Foot.canJump(c))return action('jump')
    return go(c,a,cars,dt,{s:w.s,t:side*Foot.wall(w.s,side)})
  }
  function aid(c,a,cars,dt){
    const w=c.walk,r=c.rescue,b=Recovery.find(cars,a.patient)
    if(r?.reviving!=null||r?.spray)return {}
    if(r?.drag!=null){
      if(a.age>15)return action('rescue')
      // If the casualty was already by the rail, pull along the rail until
      // the tether has cleared the minimum safe distance from the wreck.
      const side=rail(w),origin=cars[r.drag].rescue.origin
      const along=sign(roadGap(w,origin))||a.turn
      return go(c,a,cars,dt,{s:origin.s+along*6.5,t:side*(Foot.wall(w.s,side)-1.35)},.94)
    }
    if(!b||a.age>12||b.rescue?.absent||b.rescue?.safe)return
    const down=b.walk?.hit&&Recovery.nearest(c,cars)===b
    if(!down&&b.footballPlayer)return
    const target=down?b.walk:b.rescue?.body||(b.walk?.kart?b.kart:b)
    if(!target||distance(w,target)>24)return
    const gap=distance(w,target)
    // A volunteer who cannot reach a serious casualty quickly radios
    // first. Prefer hands-on care at close range, or when help is coming.
    if(down&&gap>8&&b.walk.trauma&&!a.radioed&&a.age>.45&&
      !cars.some(v=>!v.human&&v.recovery?.truck)&&Recovery.witness(c,cars)===b){
      a.radioed=true
      return action('medic')
    }
    if(target.d?.fire&&(r?.charge??1)>.333){
      if(gap>6.3)return go(c,a,cars,dt,target)
      return action('spray')
    }
    if(!down&&!Rescue.eligible(b))return
    if(gap>(down?2.2:b.rescue?.body?1.8:3.5))return go(c,a,cars,dt,target)
    if((a.retry-=dt)>0)return {}
    a.retry=.55
    return action('rescue')
  }
  function patient(c,cars){
    let chosen,score=19
    for(const b of Recovery.patients(cars)){
      if(c===b||b.finished||b.rescue?.absent||b.rescue?.safe||b.rescue?.by!=null||
        b.recovery?.by!=null||b.recovery?.truck||b.walk?.theft||b.stagger)continue
      const down=Recovery.down(b)
      const target=down?b.walk:b.rescue?.body||(b.walk?.kart?b.kart:b)
      if(!target||!down&&!target.d?.fire&&!Rescue.eligible(b))continue
      const d=distance(c,target)
      if(d>18||cars.some(v=>v.outing?.patient===b.id))continue
      const cost=d-(down?7:target.d?.fire?4:0)-(b.human?3:0)
      if(cost<score){score=cost;chosen=b}
    }
    return chosen
  }
  // Protect the start and first-corner pileup. Hash the incident once
  // instead of drawing from the engine-failure RNG every simulation step.
  function consider(c,cars,dt,active){
    if(c.shoulderTime&&(c.v>.45||abs(c.u)>.45||abs(c.t)<6))c.shoulderTime=0
    if(c.walk||c.pit||c.finished||c.walkedOut||c.temper?.phase||c.temper?.stopping||
      c.rescue?.body||c.rescue?.safe||c.rig?.runaway||c.order||c.skating||c.v>.45||abs(c.u)>.45)return
    if(c.d.out){
      if(c.retired<1.8+.8*c.style.care+.12*(c.id%6)||c.retired>10||c.d.fire||
        c.d.blast||c.d.broken===31||Damage.roll(c)?.inverted)return
    }else{
      // Never brake a racer for a side activity. A driver already stranded
      // off the line can fetch a repair kit or help someone nearby.
      if(clock+retireTime<7||abs(c.t)<6||c.reverse||c.impact>.1)return
      if((c.shoulderTime=(c.shoulderTime||0)+dt)<1.5)return
    }
    if(!Foot.canExit(c)||cars.some(b=>b.walk?.ride===c.id))return
    if(active>=3||cars.filter(b=>b.outing&&distance(c,b.walk)<24).length>=2)return
    if((c.footCheck=(c.footCheck||0)-dt)>0)return
    c.footCheck=.35
    const patientCar=patient(c,cars)
    const service=!c.d.out&&max(c.d.body,c.d.front,c.d.rear,...c.d.tires)>.45
    if(!c.d.out&&!service&&!patientCar)return
    const draw=sin(12.73*c.id+startDuration*17.1+Math.floor(c.s)*.37)*14923
    const roll=draw-Math.floor(draw)
    const {care,attack}=c.style
    const help=patientCar&&(patientCar.human||roll<.46+.44*care)
    if(!help&&!service&&(!c.d.out||roll>.78))return
    if(!Foot.startOnFoot(c,cars))return
    c.walkedOut=c.engineOff=true
    c.slide=null
    const a=c.outing={age:0,turn:c.id%2?1:-1,roll,retry:0,drive:{},
      patient:help?patientCar.id:null,service:!help&&service,
      foe:c.lastProvocation?.expires>clock+retireTime?c.lastProvocation.target:null}
    delete c.temper
    if(help||service)return
    // Race again in an abandoned car when possible. No pulling random
    // players from the grid or stealing while the owner is giving aid.
    if(roll<.14+.36*attack&&!c.triedTheft)a.seek=TheftAI.abandoned(c,cars)?.id
    if(roll<.28+.21*attack&&!cars.some(b=>!b.human&&(b.outing?.toy||b.walk?.kart))&&
      cars.filter(b=>b.kart&&!b.human).length<2)
      a.toy=roll<.15?'comet':'kart'
    else if(roll<.6)a.scoot=true
  }
  function service(c,a,cars,dt){
    const w=c.walk
    if(w.work)return {}
    if(a.age>10||c.crew.runs||c.d.out)return
    const target=w.kit?c:TrackCrew.nearestPost(w,cars)
    if(!target)return
    if(distance(w,target)>(w.kit?4.2:2.2))return go(c,a,cars,dt,target)
    if(w.kit&&TrackCrew.target(w,cars)!==c)return
    return action('use')
  }
  function steal(c,a,cars,dt){
    const b=cars[a.seek]
    if(c.walk.theft)return {steal:true}
    if(!b||c.triedTheft||a.age>5||!TheftAI.unattended(b))return
    if(distance(c.walk,b)>3.5)return go(c,a,cars,dt,b)
    if(Theft.target(c,cars)!==b)return
    c.triedTheft=true
    return {steal:true}
  }
  // Take off once and cross the incident at altitude. Brake to a hover
  // over the shoulder before requesting the normal land-and-exit action.
  function overflight(k,a,cars){
    if(!a.lifted){
      if(!clear(k,Combat.field(cars),.85))return action('kart')
      a.lifted=a.age
      a.approach=k.s+125+12*(k.ownerId%4)
      return action('fleetUse')
    }
    if(!k.z&&a.age>a.lifted+1)return action('kart')
    if(k.z<3&&!k.blocked)return {}
    // A driver can enter the landing zone after the pilot commits.
    // Try the next stretch instead of spamming the same blocked spot.
    if(k.blocked&&a.descending){
      a.descending=false
      a.approach=k.s+18
    }
    const side=rail(k),park=k.s>=a.approach
    const line=side*min(park?11:3,Foot.wall(k.s,side)-2.25)
    const turn=clamp((line-k.t-.22*k.u)*.28,-1,1)
    if(!park)return {turn,throttle:clamp((27-k.v)*.24,0,1)}
    if(k.v>.4||abs(k.u)>.4||abs(k.t-line)>.6)return {turn}
    const field=Combat.field(cars)
    if(!clear(k,field,1.8)||field.some(b=>{
      if(b===k||b.finished)return false
      const w=b.walk||b.medic||b.officer
      return w&&!w.safe&&!w.kart&&distance(w,k)<6||
        !aboveTraffic(b)&&abs(roadGap(b,k))<8&&abs(b.t-k.t)<3.5
    })){
      a.approach=k.s+18
      return {}
    }
    a.descending=true
    return action('kart')
  }
  // Check the full run-out before committing to thrust or a flip. Include
  // runners independently of the chassis they left behind.
  function runway(c,k,field,edge,reach){
    for(let d=0;d<=reach;d+=20){
      if(abs(at(k.s+d).k)>=.001||Foot.wall(k.s+d,edge)<=abs(k.t)+2.5)return false
    }
    return !field.some(b=>{
      if(b===k||b===c||b.finished)return false
      const w=b.walk||b.medic||b.officer||b.rescue?.body
      return w&&!w.safe&&!w.kart&&abs(roadGap(w,k))<reach||
        !b.footballPlayer&&abs(roadGap(b,k))<reach
    })
  }
  function pilot(c,a,cars,dt){
    const k=c.kart
    if(k.blaze&&typeof Stunts!=='undefined'&&Stunts.canChute(c))return action('chute')
    if(k.stopping||k.burst||k.pilot)return {}
    if(k.d.out||k.blaze)return action(k.blaze?'eject':'kart')
    if(k.fleet==='helicopter')return overflight(k,a,cars)
    if(a.age>23)return action('kart')
    if(k.fleet){
      const use=Fleet.pilot(c,a,cars)
      if(use)return action(use)
      if(k.fleet==='towTruck'||a.worked&&!k.beacon&&k.fleet!=='bicycle')a.park??=rail(k)
    }
    if(k.result||k.s-k.start>200||a.age>17)a.park??=rail(k)
    const park=a.park,edge=park||rail(k)
    const look=clamp(k.v*.7,6,20),curve=at(k.s+look).k
    let line=edge*min(park?15:4.6,Foot.wall(k.s+look,edge)-1.7)
    let speed=park?7:min(k.comet?29:23,sqrt(9/max(.001,abs(curve))))
    let jump=false,warn=false,yielding=false
    const field=k.comet?trafficField():Combat.field(cars)
    for(const b of field){
      if(k===b||b.finished||b.park||aboveTraffic(b))continue
      if(k.comet){
        const w=b.walk||b.medic||b.officer||b.rescue?.body
        if(w&&!w.safe&&!w.kart&&w.ride==null&&abs(w.t-k.t)<3.6){
          const gap=roadGap(w,k)
          if(gap>0&&gap<look+18){
            yielding=true
            speed=min(speed,max(0,(gap-5)*.8))
          }
        }
        if(b.footballPlayer)continue
      }
      const gap=roadGap(b,k)
      if(gap<.2||gap>look+13||abs(b.t-k.t)>contactHull(b).width+1.3)continue
      if(park)return action('kart')
      if(k.comet&&k.boost>.4&&gap>6&&gap<look+5&&k.v>12)jump=true
      else if(!k.z&&b.v<k.v+1){
        if(k.v>4&&gap>6&&!a.honked)warn=true
        line=b.t+(k.t>b.t?3.7:-3.7)
        speed=min(speed,max(0,(gap-4)*.85))
      }
    }
    if(yielding){jump=false;a.boost=0}
    if(park&&abs(k.t-line)<1.1&&k.v<9&&k.link==null)return action('kart')
    if(k.comet&&!park&&!a.served&&k.v>14&&!jump&&!yielding){
      a.served=true
      return action('fun')
    }
    const desired=clamp((line-k.t)/look+.5*curve*look,-.53,.53)
    const turn=clamp(3.7*(desired-k.yaw)+curve*k.v*k.v/14,-1,1)
    const throttle=clamp((speed-k.v)*.27,-1,1)
    // A short boost clears a wreck. Do not continuously relaunch.
    if(jump&&!k.held&&!k.z)a.boost=.48
    a.boost=max(0,(a.boost||0)-dt)
    const input={turn,throttle,boost:a.boost>0}
    if(warn&&!k.hornWait){a.honked=true;input.action='use'}
    else if(k.comet&&a.served&&!a.flipped&&!park&&!jump&&!yielding&&!input.boost&&
      k.grounded&&!k.skating&&!k.gravel&&!k.reverse&&k.canFlip&&throttle>.5&&k.v<24){
      if(k.v>16&&k.v<23&&abs(turn)<.18&&abs(k.yaw)<.04&&runway(c,k,field,edge,82)){
        a.flipped=true
        return {turn:0,throttle:.7,action:'flip'}
      }
      // One continuous run per outing. Careful drivers wait longer and
      // everyone saves charge for an obstacle jump.
      if((!a.jetted||a.drive?.jet)&&k.boost>.55&&k.v>15+4*c.style.care&&
        abs(turn)<.26&&abs(k.yaw)<.08&&runway(c,k,field,edge,42)){
        a.jetted=true
        input.jet=true
      }
    }
    return input
  }
  function improvise(c,a,cars,dt){
    if(a.attempts>=3||a.age>5||!clear(c.walk,Combat.field(cars),.75))return
    if((a.retry-=dt)<=0){
      a.retry=.38
      a.attempts=(a.attempts||0)+1
      return action(a.toy)
    }
    const w=c.walk,side=rail(w)
    return go(c,a,cars,dt,{s:w.s+2,t:w.t+side},.7)
  }
  // A rare single response to a known opponent. Only fire at an occupied
  // moving machine, through a clear lane, well away from other runners.
  function answer(c,a,cars){
    const b=cars[a.foe],w=c.walk
    if(!b||b.walk||b.pit||b.finished||b.d.out||b.v<4||w.shield||c.style.attack<.65||
       a.roll>.44||cars.some(x=>x!==c&&x.walk&&distance(x.walk,w)<32))return
    const gap=distance(w,b)
    if(gap<10||gap>26)return
    const now=clock+retireTime,field=Combat.field(cars)
    if(now<8||b.relief>now||b.protectedUntil>now||b.reverse||b.skating||b.impact>.25)return
    const yaw=bearing(w,b),x=cos(yaw),y=sin(yaw)
    for(const other of field){
      if(other===b||other.finished)continue
      const ds=roadGap(other,w),t=other.t-w.t,along=x*ds+y*t
      if(along>0&&along<gap+6&&abs(ds*y-t*x)<4.8)return
    }
    w.yaw=yaw
    const weapon=a.roll>.24?'pistol':'machine'
    if(Combat.trace(c,cars,field,weapon).victim!==b)return
    b.relief=now+(b.human?6:3.5)
    if(!b.human&&a.roll<.1&&Rockets.ready(c))return action('rocket')
    return {weapon,fire:true}
  }
  function watch(c,a,cars,dt){
    const w=c.walk
    w.yaw=w.t<0?Math.PI/2:-Math.PI/2
    if(a.end==null)a.end=a.age+5
    // Ask only when a human is already stopped nearby. Leave the seat
    // empty until the driver accepts and never compete with player hails.
    if(w.hail)return a.age-a.asked>=4?action('ride'):{}
    if(a.asked==null&&a.roll>.62&&a.roll<.72&&!w.camera&&!w.instrument&&
      !cars.some(b=>b.walk?.hail)&&cars.some(b=>b.human&&b.v<.5&&!b.rescue?.absent&&
        TrackCrew.vacant(b,cars)&&TrackCrew.canCollect(b,w))){
      a.asked=a.age
      return action('ride')
    }
    if(a.age>a.end){
      if(w.instrument)return action(w.instrument)
      if(w.camera)return action('use')
      // The actor remains visible, but no permanent supply post or extra
      // per-frame processing is needed for a spectator at the rail.
      w.post=null
      delete c.outing
      return {}
    }
    return play(c,a,cars,dt)
  }
  function glide(c,cars){
    const w=c.walk,goal=w.chute.goal
    const input={}
    if(goal){
      const p={s:goal.s,t:goal.t}
      // With traffic approaching, abandon the pad for the shoulder.
      if(w.z<4&&!clear(p,Combat.field(cars),.8)){
        const side=sign(p.t)||1
        p.t=side*(Foot.wall(p.s,side)-1)
      }
      input.walkX=clamp((p.t-w.t)*.45,-1,1)
      input.walkY=clamp(roadGap(p,w)*.45,-1,1)
    }
    if(w.z<.92&&Stunts.canChute(c))input.action='chute'
    return input
  }
  function decide(c,a,cars,dt){
    const w=c.walk
    if(w.hit)return Recovery.canCall(c,cars,dt)?action('medic'):{}
    if(typeof Football!=='undefined'){
      const pass=Football.returnPass(c,cars)
      if(pass)return pass
    }
    if(w.chute)return glide(c,cars)
    if(w.jump||c.stagger||w.returning)return {}
    if(w.invasion)return go(c,a,cars,dt,w.invasion,1)
    if(w.kart){delete a.toy;return pilot(c,a,cars,dt)}
    if(w.ride!=null){
      a.boarded??=a.age
      return a.age-a.boarded>8?action('ride'):{}
    }
    if(w.safe)return watch(c,a,cars,dt)
    if(a.start){
      const input=warmup(c,a,cars,dt)
      if(input)return input
      delete a.start
    }
    if(a.age<.35)return {}
    if(a.patient!=null){
      const input=aid(c,a,cars,dt)
      if(input)return input
      a.patient=null
    }
    if(a.service){
      const input=service(c,a,cars,dt)
      if(input)return input
      a.service=false
    }
    if(!c.d.out){
      if(Foot.canEnter(c))return action('enter')
      return a.age>14?action('return'):go(c,a,cars,dt,c)
    }
    if(a.seek!=null){
      const input=steal(c,a,cars,dt)
      if(input)return input
      delete a.seek
    }
    if(!a.warned){
      a.warned=true
      const retaliation=answer(c,a,cars)
      if(retaliation)return retaliation
      if(c.style.care>=.5&&!cars.some(b=>b.walk?.flag&&distance(w,b.walk)<100))
        return action('flag')
    }
    if(!a.dispatch&&typeof Fleet!=='undefined'){
      a.dispatch=true
      if(clear(w,Combat.field(cars),.85)){
        a.fleet=Fleet.volunteer(c,a,cars)
        if(a.fleet){a.scoot=false;return action(a.fleet)}
      }
    }
    // Only a few retired volunteers try a stunt. Give a live crossing
    // or landing priority, leave the start alone, and never retry.
    if(!a.stunt&&!c.role&&a.roll>.65&&!a.toy&&typeof Stunts!=='undefined'){
      a.stunt=true
      if(clock+retireTime>7&&!cars.some(b=>b.walk?.invasion||b.walk?.chute)&&
        clear(w,Combat.field(cars),.7)){
        if(a.roll>.725&&Stunts.canChute(c))return action('chute')
        if(Stunts.canInvade(c))return action('invade')
      }
    }
    if(a.toy){
      const input=improvise(c,a,cars,dt)
      if(input)return input
      delete a.toy
    }
    if(a.scoot&&!w.scoot&&Foot.wall(w.s,rail(w))-abs(w.t)>9){
      a.scoot=false
      return action('scoot')
    }
    if(!w.scoot&&!a.aimed&&a.roll>.57){
      a.aimed=true
      const post=TrackCrew.nearestPost(w,cars)
      if(post&&distance(w,post)<=11){
        w.yaw=bearing(w,post)
        if(TrackCrew.aim(w,cars))return action('throw')
      }
    }
    if(Helmet.canPickup(c))return action('pickup')
    return atRail(c,a,cars,dt)
  }
  function step(cars,dt){
    let active=0
    for(const c of cars)if(c.outing&&!c.walk?.safe&&!c.walk?.hit)active++
    for(const c of cars){
      if(c.human||!c.kind||c.finished)continue
      if(c.helmet)Helmet.step(c,dt,cars)
      if(!c.outing){
        consider(c,cars,dt,active)
        if(!c.outing)continue
        active++
      }
      const a=c.outing
      if(c.walk){
        a.age+=dt
        a.drive=decide(c,a,cars,dt)
        if(a.drive.action)a.drive.actionSeq=(c.actionSeq||0)+1
        if(a.drive.action&&typeof Fleet!=='undefined'&&Fleet.actions.includes(a.drive.action))
          Fleet.act(c,a.drive.action,cars)
        if(Foot.step(c,dt,a.drive,cars)==='hit'&&!c.d.out){
          c.d.out='Driver hit';c.finishTime=clock
        }
      }
      if(!c.walk){
        delete c.outing
        c.engineOff=!!c.d.out
      }
    }
  }
  return {start,step}
})()
