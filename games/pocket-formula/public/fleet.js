'use strict'

// Each driver can bring one parked machine onto the road. The racer under
// it keeps the original car, timing, damage and race number. The chassis,
// service timers and every connection to another driver live in the sim.
const Fleet=(()=>{
  const {abs,min,max,sin,cos,sign,ceil}=Math
  const hull=(length,width)=>({length,width,offset:0})
  const models={
    towTruck:{name:'Tow truck',action:'Hook',tip:'Stop within 10 m of a wreck, then pull it to the shoulder',
      hull:hull(2.86,1.15),height:2.1,top:32,accel:6.5,brake:12,grip:.78,drag:1,air:.005},
    safetyCar:{name:'Safety car',action:'Yellow',tip:'Pace the field for 12 s · Tap again to go green',
      hull:hull(2.31,1),height:1.32,top:48,accel:10,brake:16,grip:1,drag:1.18,air:.0037},
    ambulance:{name:'Ambulance',action:'Revive',tip:'Stop within 6 m of a downed driver to revive them',
      hull:hull(2.75,1.12),height:2.32,top:40,accel:8,brake:14,grip:.85,drag:1.28,air:.004},
    fireEngine:{name:'Fire engine',action:'Spray',tip:'Douse a fire within 15 m with the roof cannon',
      hull:hull(3.1,1.24),height:2.51,top:31,accel:6.3,brake:12,grip:.74,drag:1.34,air:.005},
    cruiser:{name:'Police cruiser',action:'Radio',tip:'Report a wanted driver within 65 m to dispatch',
      hull:hull(2.38,1.04),height:1.49,top:58,accel:12,brake:17,grip:1,drag:1.25,air:.003},
    helicopter:{name:'Helicopter',action:'Take off',tip:'Lift off, fly above the circuit and land on clear pavement',
      hull:hull(2.85,1.13),height:2.6,top:62,accel:13,brake:22},
    bicycle:{name:'Bicycle',action:'Sprint',tip:'Pedal for a three-second sprint',
      hull:hull(.99,.39),height:1.64,top:11,accel:3.1,brake:6.2,grip:.91,drag:.29,air:.022}
  }
  const actions=[...Object.keys(models),'fleetUse']
  const allowed=type=>mixedSeries||type!=='cruiser'&&type!=='helicopter'
  const name=k=>models[k?.fleet]?.name||(k?.comet?'Comet':'Kart')
  const open=()=>!timed&&count<=0&&raceActivities&&raceRules!=='competitive'
  const ready=k=>!!(k?.fleet&&k.occupied&&!k.d.out&&!k.stopping)
  const distance=(a,b)=>TrackCrew.distance(a,b)
  const radii={towTruck:10,fireEngine:15,ambulance:6,cruiser:65}
  const address=c=>c.walk?.kart?c.kart:c.walk||c
  // An evacuated AI stays visible behind the rail. Its empty chassis can
  // be cleared once the rescue is complete, never during the drag.
  function towBlock(b){
    if(!b||!b.d.out||b.finished||b.pit||b.d.out==='Disconnected'||b.d.out==='Driver hit')return 'No retired wreck'
    if(b.d.fire)return 'Put out the fire first'
    if(b.rescue?.by!=null||b.rescue?.body&&!b.rescue.safe)return 'Finish the rescue first'
    if(b.human&&!b.walk)return 'Driver must get out'
    if(b.rig?.runaway||!Kart.stopped(b))return 'Wait for wreck to stop'
    return ''
  }
  const stretched=b=>b.d.hookStart!=null&&abs(b.s-b.d.hookStart)>=45
  const claimed=(b,grid)=>grid.some(c=>c.kart?.fleet==='towTruck'&&c.kart.link===b.id)
  const shoulder=b=>abs(b.t)>=min(9.2,barrier(b.s,sign(b.t)||1)-stockSpan(b,sign(b.t)||1)-1.55)
  // Cooldown belongs to the room even if someone parks, disconnects,
  // switches vehicles or steals another safety car in the meantime.
  let grid,pace,lock=0
  const yellow=()=>!!pace&&grid===cars&&ready(pace)&&pace.beacon>0
  function pacer(field){
    if(field===grid)return yellow()?pace:null
    return field.find(b=>b.kart?.fleet==='safetyCar'&&ready(b.kart)&&b.kart.beacon>0)?.kart
  }
  function limit(c,throttle){
    if(!yellow()||c.skating||c.reverse)return throttle
    // Keep a floor so parking across the course cannot freeze the race.
    return min(throttle,clamp(.24+.32*(clamp(pace.v,18,28)-c.v),-.61,1))
  }
  function park(k){
    if(k===pace)pace=null
    k.load=k.link=k.end=k.spray=null;k.beacon=0
  }
  function tick(k,dt){
    k.gearWait=max(0,k.gearWait-dt)
    if(k.fleet==='bicycle'&&k.pedal>0&&k.occupied)
      k.crank=(k.crank+dt*min(13,k.v*.92+1))%(2*Math.PI)
    if(k.beacon){
      k.beacon=max(0,k.beacon-dt)
      if(!k.beacon)park(k)
    }
  }
  function speed(k){
    if(k.reverse)return k.fleet==='bicycle'?1.6:4
    if(k.fleet==='bicycle'&&k.beacon)return 15.5
    if(k.fleet==='safetyCar'&&k.beacon)return 28
    if(k.fleet==='towTruck'&&k.link!=null)return 8
    return models[k.fleet].top
  }
  function force(k){
    if(k.reverse)return k.fleet==='bicycle'?1.55:4.2
    if(k.fleet==='bicycle')return (k.beacon?6:3.1)*(1+.09*sin(2*k.crank))
    if(k.fleet==='towTruck'&&k.link!=null)return 3.6
    return models[k.fleet].accel
  }
  function pedalDamage(k){
    const d=k.d
    if(d.fire||/engine|electrical|powertrain|kart destroyed/i.test(d.out))d.out='Frame bent'
    d.fire=d.blast=false
    d.remaining=Infinity
    d.engine=d.leak=d.heat=d.electric=0
  }
  function target(c,type,cars,range=radii[type]){
    const k=c.walk.kart?c.kart:c.walk
    if(type==='ambulance'){
      const b=Recovery.nearest(c,cars,true)
      if(b&&distance(k,b.walk)<=range)return b
      return
    }
    let chosen
    for(const b of type==='fireEngine'?Kart.field(cars):cars){
      if(k===b||b.finished||b.park||b.z>1.5)continue
      if(type==='towTruck'&&(towBlock(b)||shoulder(b)||b.d.cleared||stretched(b)||claimed(b,cars)))continue
      if(type==='fireEngine'&&!b.d.fire)continue
      if(type==='cruiser'&&(b===c||!b.law?.stars||b.walk?.hit||b.kart?.park&&b.walk?.kart||b.rescue?.absent))continue
      const gap=distance(k,type==='cruiser'?address(b):b)
      if(gap<=range){chosen=b;range=gap}
    }
    return chosen
  }
  // Stream and cable endpoints in the local chassis frame. Sending the
  // short vector keeps rendering independent of network car ordering.
  function aim(k,b){
    const p=point(k.s,k.t),q=point(b.s,b.t),a=p.a+k.yaw
    const dx=q.x-p.x,dy=q.y-p.y
    k.end={x:dy*cos(a)-dx*sin(a),y:-dx*cos(a)-dy*sin(a)}
  }
  function blocked(c){
    const w=c.walk
    if(c.stagger)return 'Wait until steady'
    if(w?.returning)return 'Cancel return first'
    if(Rescue.busy(c))return 'Finish or cancel rescue first'
    if(w?.theft)return 'Finish the takeover first'
    if(w?.instrument)return 'Put the instrument away'
    if(w?.invasion)return 'End invasion first'
    if(w?.chute||w?.jump)return 'Land first'
    if(w?.safe)return 'Jump back onto the track'
    if(w?.kit)return 'Deliver your supplies first'
    if(w?.scoot||w?.camera||w?.ride!=null)return 'Step off or put gear away'
    if(!w?.kart&&c.kart){
      if(c.kart.burst||c.kart.blaze)return 'Stay clear of the Comet'
      if(!Kart.stopped(c.kart))return 'Wait for the vehicle to stop'
    }
    return ''
  }
  // The prompt and the actual command must choose the same reachable job.
  function service(c,cars){
    const k=c.kart,type=k.fleet
    if(!Kart.stopped(k))return {reason:'Stop first'}
    const b=target(c,type,cars)
    if(b)return {b}
    if(type==='ambulance'){
      const waiting=Recovery.nearest(c,cars)
      if(Recovery.tumbling(waiting)&&distance(k,waiting.walk)<=radii[type])return {reason:'Wait for landing'}
      return {reason:'No patient within 6 m'}
    }
    let near,range=radii.towTruck
    for(const wreck of cars){
      if(!wreck.d.out||wreck.d.out==='Driver hit'||wreck.d.out==='Disconnected'||wreck.finished||wreck.pit)continue
      const gap=distance(k,wreck)
      if(gap<=range){near=wreck;range=gap}
    }
    if(!near)return {reason:'No wreck within 10 m'}
    return {reason:towBlock(near)||(near.d.cleared||shoulder(near)?'Already clear':
      stretched(near)?'Tow limit reached':'Already hooked')}
  }
  function act(c,action,cars){
    const w=c.walk,k=c.kart
    if(!open()||c.finished||!w?.post||w.hit||w.gust||c.rescue?.absent)return
    const tell=t=>TrackCrew.tell(w,t)
    const reason=blocked(c)
    if(reason)return tell(reason)
    if(action!=='fleetUse'){
      if(!Object.hasOwn(models,action)||w.kart||!allowed(action))return
      Kart.board(c,cars,false,action)
      if(w.kart)tell(action==='helicopter'?'Take off to hover at 8 m':models[action].tip)
      return
    }
    if(!w.kart||!ready(k))return
    const type=k.fleet
    if(type==='helicopter')return Helicopter.use(k)
    if(type==='safetyCar'&&k.beacon){park(k);return tell('Green flag')}
    if(type==='towTruck'&&k.link!=null){park(k);return tell('Hook released')}
    const wait=max(k.gearWait,type==='safetyCar'&&grid===cars?lock:0)
    if(wait>0)return tell('Ready in '+ceil(wait)+'s')
    if(type==='safetyCar'){
      grid=cars;pace=k;lock=50
      k.gearWait=lock;k.beacon=12
      tell('Full-course yellow · Pace at '+(c.stock?'63 mph':'101 km/h'))
    }else if(type==='bicycle'){
      k.beacon=3;k.gearWait=11
      tell('Sprint · 3 s')
    }else{
      const job=type==='towTruck'||type==='ambulance'?service(c,cars):{b:target(c,type,cars)}
      const b=job.b
      if(!b)return tell(job.reason||models[type].tip)
      if(type==='towTruck'){
        k.link=b.id;k.load=b.d;k.rope=min(6.5,distance(k,b))
        b.d.hookStart??=b.s
        aim(k,b)
        tell('Hooked #'+b.number+' · Pull to the shoulder')
      }else if(type==='ambulance'){
        if(!Recovery.ambulance(c,b,cars))return
        k.beacon=2.4;k.gearWait=12
      }else if(type==='fireEngine'){
        aim(k,b)
        k.spray={s:b.s,t:b.t}
        k.beacon=1.1;k.gearWait=4
        b.d.fire=false
        TrackCrew.award(c,3,'Fire out · #'+b.number)
      }else if(type==='cruiser'){
        // A sighting recalls existing units. It never files a new offence,
        // assigns extra stars or creates a duplicate patrol.
        const l=b.law
        l.quiet=l.spawn=0;l.fade=Police.fadeSeconds;l.notice='Cruiser spotted you';l.ttl=2.6
        k.beacon=5;k.gearWait=12
        tell('Dispatch · #'+b.number+' sighted')
      }
    }
    if(type!=='ambulance'&&type!=='cruiser')k.horn=.55
  }
  // Move a few centimetres at a time under cable tension. A slack cable
  // never pushes. Keep the wreck solid even after reaching the shoulder.
  function pull(c,k,field,dt){
    const b=field[k.link]
    if(towBlock(b)||b.d!==k.load||distance(k,b)>12||stretched(b)){
      park(k);return TrackCrew.tell(c.walk,'Cable released')
    }
    const gap=distance(k,b)
    if(gap>k.rope){
      const step=min(9*dt,gap-k.rope)/gap
      const s=b.s,t=b.t
      b.s+=roadGap(k,b)*step
      b.t+=(k.t-b.t)*step
      const a=footprint(b)
      const blocked=abs(b.t)>barrier(b.s,sign(b.t)||1)-stockSpan(b,sign(b.t)||1)-.08||
        trafficField().some(o=>{
          if(o.finished)return false
          const w=o.walk
          if(w&&!w.kart&&!w.safe&&distance(w,b)<a.h.length+.45)return true
          if(o.footballPlayer||o===b||abs(roadGap(b,o))>10||Kart.clearAbove(o,b))return false
          const other=footprint(o)
          if(abs(a.p.height-other.p.height)>3)return false
          return overlap(a,other,other.p.x+other.h.offset*other.x-a.p.x-a.h.offset*a.x,
            other.p.y+other.h.offset*other.y-a.p.y-a.h.offset*a.y).depth>.001
        })
      if(blocked){b.s=s;b.t=t}
      else if(shoulder(b)){
        park(k)
        if(!b.d.cleared){
          b.d.cleared=true
          TrackCrew.award(c,4,'Lane clear · #'+b.number)
        }
        return
      }
    }
    aim(k,b)
  }
  function step(cars,dt){
    if(grid===cars){
      lock=max(0,lock-dt)
      if(pace&&cars[pace.ownerId]?.kart!==pace)pace=null
    }
    for(const c of cars){
      const k=c.kart
      if(!k?.fleet)continue
      if(!ready(k)||!c.walk?.kart||c.finished){park(k);continue}
      if(k.fleet==='safetyCar'&&grid===cars)k.gearWait=lock
      if(k.fleet==='towTruck'&&k.link!=null)pull(c,k,cars,dt)
      if(k.spray){
        if(distance(k,k.spray)>16)park(k)
        else aim(k,k.spray)
      }
    }
  }
  function snapshot(k,q){
    return {fleet:k.fleet,...(k.fleet==='helicopter'?Helicopter.snapshot(k,q):{}),beacon:q(k.beacon),gearWait:q(k.gearWait),link:k.link,
      end:k.end?{x:q(k.end.x),y:q(k.end.y)}:null,...(k.fleet==='bicycle'?{crank:q(k.crank)}:{})}
  }
  function dispatch(c,cars){
    const k=c.kart,type=k?.fleet
    if(!c.walk?.kart||!ready(k)||!radii[type]||k.link!=null)return
    const b=target(c,type,cars,Infinity)
    if(!b)return
    const label=type==='fireEngine'?'Fire':type==='cruiser'?'Wanted':type==='towTruck'?'Wreck':'Help'
    return {label:label+' #'+b.number,where:type==='ambulance'?b.walk:type==='cruiser'?address(b):b}
  }
  function hud(c,cars){
    const k=c?.kart
    if(!k?.fleet||!c.walk?.kart)return null
    if(k.fleet==='helicopter')return Helicopter.hud(k)
    const model=models[k.fleet]
    const action=k.link!=null?'Unhook':k.fleet==='safetyCar'&&k.beacon?'Green':model.action
    const job=ready(k)&&k.link==null&&!k.gearWait&&['towTruck','ambulance'].includes(k.fleet)?service(c,cars):null
    const status=k.d.out?'Wrecked':k.stopping?'Stopping':k.link!=null?'Towing #'+cars[k.link].number:
      k.beacon?(k.fleet==='safetyCar'?'Yellow · ':'')+ceil(k.beacon)+'s':k.gearWait?ceil(k.gearWait)+'s':
      job?.reason||(job?.b?'Ready · #'+job.b.number:'Ready')
    const tip=k.link!=null?'Pull to the shoulder at up to '+(c.stock?'18 mph':'29 km/h'):model.tip
    return {name:model.name,action,status,tip,job}
  }
  // Stranded Chaos drivers volunteer once. On-foot rescue, a possible
  // return to racing and existing responders all take priority.
  function volunteer(c,a,cars){
    if(!open()||!mixedSeries||c.human||c.role||!c.d.out||a.roll<.48||a.roll>=.61||
      a.age>4||c.kart||a.toy||a.foe!=null||c.walk.safe||!c.walk.post||
      cars.some(b=>b.kart?.fleet&&b.kart.occupied||b.outing?.fleet&&!b.kart)||
      cars.filter(b=>b.kart&&!b.human).length>=2)return
    if(target(c,'ambulance',cars))return 'ambulance'
    if(target(c,'fireEngine',cars))return 'fireEngine'
    if(target(c,'cruiser',cars))return 'cruiser'
    if(cars.some(b=>b!==c&&b.d.out&&!b.finished&&distance(c.walk,b)<120)&&
      !(grid===cars&&lock)&&!pacer(cars))return 'safetyCar'
    if(a.roll<.56&&target(c,'towTruck',cars))return 'towTruck'
    if(a.roll>=.59&&clock+retireTime>7&&!c.law?.stars)return 'helicopter'
    return 'bicycle'
  }
  function pilot(c,a,cars){
    const k=c.kart,type=k.fleet
    if(a.worked)return
    if(type==='bicycle'){
      if(k.v<4||abs(k.yaw)>.19||abs(at(k.s+16).k)>.012||cars.some(b=>b!==c&&!b.finished&&
        abs(roadGap(b,k))<28&&abs(b.t-k.t)<3.5))return
    }else if(type!=='safetyCar'&&!target(c,type,cars)){
      a.worked=true
      return 'kart'
    }
    a.worked=true
    return 'fleetUse'
  }
  return {models,allowed,blocked,actions,act,step,speed,force,name,limit,pacer,yellow,tick,park,snapshot,hud,dispatch,pedalDamage,volunteer,pilot}
})()

// The pilot controls speed and lateral movement in the circuit frame.
// Releasing the controls arrests drift and holds height above the road.
// Only inputs cross into the host. A hover or touchdown earns no race miles.
const Helicopter=(()=>{
  const {abs,sign,max,min}=Math
  const ceiling=16,cruise=8,approach=3.6
  const toward=(v,to,by)=>v+clamp(to-v,-by,by)
  function init(k){
    Object.assign(k,{z:0,vz:0,pitch:0,bank:0,altitude:0,landing:false,blocked:false})
  }
  function use(k){
    k.blocked=false
    if(k.landing){
      k.altitude=max(approach,k.z)
      k.landing=false
    }else if(!k.z&&!k.altitude)k.altitude=cruise
    else k.landing=true
  }
  function exit(k){
    k.blocked=false
    k.landing=k.stopping
    if(!k.stopping)k.altitude=max(k.z,approach)
  }
  function step(c,dt,input,free){
    const k=c.kart,model=Fleet.models.helicopter
    const pilot=k.occupied&&!k.stopping&&!k.d.out
    const climb=pilot&&input.boost===true
    if(climb){
      // First press also launches. A held button raises the hover set point.
      if(k.landing){k.landing=false;k.altitude=max(approach,k.z)}
      k.blocked=false
      if(!k.altitude)k.altitude=cruise
      else if(k.altitude-k.z<1.3)k.altitude=min(ceiling,k.altitude+dt*5)
    }
    if(!k.occupied&&(k.z||k.altitude))k.landing=true
    const flying=k.z>0||k.altitude>0
    const steer=pilot&&!k.landing&&k.z>2.7
    const throttle=steer?clamp(input.throttle||0,-1,1):0
    const side=steer?clamp(input.turn||0,-1,1):0
    if(k.blocked&&(side||throttle))k.blocked=false
    const health=Damage.step(k,dt,throttle)
    k.wallLock=max(0,k.wallLock-dt)
    k.pedal=throttle;k.steer=side
    k.tireSlip=0;k.gravel=false
    if(k.d.out){
      k.engineOff=true;k.blocked=false
      k.landing=!!k.z
      if(!k.z){
        k.altitude=k.vz=k.bank=k.pitch=0
        if(!k.slide&&(k.v||k.u))k.slide={along:k.reverse?-k.v:k.v,spin:0}
        return drive(k,dt,0,0)
      }
    }
    if(!flying&&!k.v&&!k.u&&!k.skating){
      k.landing=false
      return
    }
    // Retain a ground collision's impulse, including while parked.
    const prev=k.skating?.along??(k.reverse?-k.v:k.v)
    k.skating=null
    const goal=throttle*(throttle<0?13:model.top)*health.power
    const accel=prev*goal<0||abs(prev)>abs(goal)?model.brake:model.accel
    const along=toward(prev,goal,accel*dt)
    k.v=abs(along);k.reverse=along<0
    k.u=toward(k.u,side*13,dt*(side?22:32))
    k.s+=along*dt/clamp(1-at(k.s).k*k.t,.65,1.35)
    k.t+=k.u*dt
    const tilt=clamp(k.z/3,0,1)
    k.yaw=toward(k.yaw,clamp(k.u*.035,-.46,.46)*tilt,dt*1.8)
    k.bank=toward(k.bank,clamp((side*13-k.u)*.025+k.u*.009+at(k.s).k*along*.25,-.39,.39)*tilt,dt*1.65)
    k.pitch=toward(k.pitch,clamp((prev-along)/dt*.012-along*.002,-.27,.24)*tilt,dt*1.2)
    // At altitude the pilot can cross the barriers. Keep the bend radius
    // positive on street circuits even at the inside of a hairpin.
    const edge=sign(k.t)||1
    const limit=k.z>2.7?Kart.airLimit(k.s,edge):barrier(k.s,edge)-stockSpan(k,edge)
    if(abs(k.t)>limit){k.t=edge*limit;k.u=0}
    if(k.d.out){
      k.vz=max(-14,k.vz-9.81*dt)
      k.z=max(0,k.z+k.vz*dt)
      if(!k.z){k.vz=0;k.impact=1;k.slide={along,spin:k.bank*4}}
      return
    }
    if(k.landing){
      // Arrest horizontal travel first. Test the footprint at ground level
      // against cars, other pilots, people, service units and the barriers.
      k.altitude=along||k.u?min(k.z,approach):0
      if(!k.altitude&&k.z<=approach+.1&&k.z>0&&!free({...k,z:0},c,trafficField())){
        k.altitude=approach;k.blocked=true;k.landing=k.stopping=false
        k.vz=max(0,k.vz)
        if(c.walk)TrackCrew.tell(c.walk,'Landing blocked · Move to clear pavement',2.6)
      }
    }
    const gap=k.altitude-k.z
    const speed=gap<0?-min(4.8,Math.sqrt(16*abs(gap))):min(6,Math.sqrt(20*gap))
    k.vz=toward(k.vz,speed,dt*12)
    if(abs(gap)<.002||gap*k.vz>0&&abs(gap)<=abs(k.vz*dt)){
      k.z=k.altitude;k.vz=0
    }else k.z=clamp(k.z+k.vz*dt,0,ceiling)
    if(!k.z&&!k.altitude){
      k.landing=false;k.bank=k.pitch=k.vz=0
    }
  }
  function snapshot(k,q){
    return {z:q(k.z),vz:q(k.vz),pitch:q(k.pitch),bank:q(k.bank),landing:k.landing,blocked:k.blocked}
  }
  function hud(k){
    const up=k.z>0||k.vz>0||k.altitude>0
    const action=k.landing?'Hover':up?'Land':'Take off'
    const status=k.d.out?'Disabled':k.blocked?'Blocked':k.landing?'Landing':!up?'Ready':
      (k.vz>.1?'↑ ':k.vz<-.1?'↓ ':'')+k.z.toFixed(1)+' m'
    const tip=k.d.out?'Wait for touchdown to exit':k.blocked?'Move over clear pavement':
      k.landing?'Braking for touchdown':up?'Release controls to hover':'Lift off to hover at '+cruise+' m'
    return {name:'Helicopter',action,status,tip}
  }
  return {init,use,exit,step,snapshot,hud,ceiling}
})()
