'use strict'
let colors=[],raceLaps=1,startGrid,caution=null,stockSeries=false
const ovalCourse=()=>circuit==='indy'||circuit==='talladega'
const stockOval=()=>stockSeries&&ovalCourse()
// A mixed race is still a single grid, with one clock and one solver.
// Only the propulsion and footprint of visiting machines are special.
let mixedSeries=false,stageRace=false
const guestRig=c=>c.kind==='chariot'||c.kind==='pod'||c.kind==='bike'
let cars,me,clock,count,startDuration,particles,contacts,retireTime,impactPulse
let timed=null,raceEvent='standard',raceRules='casual',raceActivities=true
function reset(level,random=Math.random,options={}){
  mixedSeries=options.series==='chaos'
  if(typeof isStage==='function'&&isStage(options.track??'spa')&&options.series!=='rally')options={...options,track:'spa'}
  stageRace=options.series==='rally'&&typeof isStage==='function'&&isStage(options.track??'spa')
  if(stageRace)options={...options,noAI:true,laps:1,event:'standard',rules:'competitive',activities:false,footStart:false}
  const mode=mixedSeries||stageRace?'race':options.mode
  timed=!options.online&&['hotlap','trial','sprint'].includes(mode)?
    {mode,started:false,start:0,lapStart:0,splits:[],dirty:'',lapDirty:'',last:null,result:null}:null
  if(timed)random=()=>.5
  if(typeof Meeting!=='undefined')options={...options,...Meeting.rules({...options,level})}
  raceRules=timed?'competitive':mixedSeries?'chaos':options.rules==='competitive'?'competitive':'casual'
  raceActivities=!timed&&(mixedSeries||raceRules==='casual'&&options.activities!==false)
  raceEvent=timed?'standard':options.event||'standard'
  if(raceRules==='competitive')level='medium'
  raceLaps=[1,3,5,10].includes(options.laps)?options.laps:1
  setTrack(options.track)
  const stock=Roster.series(circuit,options.series)==='stock'
  stockSeries=stock
  const oval=ovalCourse()
  caution=null
  if(stock)count=startDuration=4
  const gridSize=stock?33:options.gridSize===33?22:options.gridSize
  const players=options.online?clamp(options.players??2,2,Roster.maxPlayers):1
  startGrid=Roster.grid(options.drivers,gridSize,circuit,options.series,options.online&&options.noAI?players:0,options.pods,options.tuners,options.legends)
  if(stageRace)startGrid=startGrid.slice(-players)
  if(timed){
    startGrid=startGrid.slice(-1)
    raceLaps=mode==='hotlap'?Infinity:mode==='trial'?3:1
    level='medium'
  }
  colors=startGrid.map(car=>car.color)
  cars=colors.map((color,id)=>{
    const slot=id>=colors.length-players?colors.length-1-id:-1
    const rank=id/max(1,colors.length-1),side=id%2?1:-1
    const c={...startGrid[id],slot,human:slot>=0,engineOff:false,reverse:false,back:0,order:null,pit:null,stops:0,
      completed:0,lapStart:0,lastLap:0,bestLap:0,finishTime:0,place:0,impact:0,
      color,id,s:-7-id*8,t:side*3,v:0,u:0,wallLock:0,
      slipAngle:0,handbrake:false,lane:side,pace:oval?.98-.07*rank:.92-.105*rank,
      accel:oval?.995-.058*rank:.943-.107*rank,
      gravel:false,gravelTime:0,dust:0,finished:false,retired:0,yaw:0,steer:0}
    if(c.human){c.walk=c.helmet=null;c.actionSeq=0}
    if(!c.human){
      c.style??=(c.stock?Roster.stockStyles:Roster.styles)[c.sourceNumber??c.number]
      c.commitUntil=0
      // Once the pack spreads out, the grid order matters less.
      c.pace+=(rank-.5)*.043
    }
    if(stock)Speedway.grid(c)
    if(mixedSeries){
      // Two wide with room for a full team of horses. No vehicle class
      // gets its own start. Stock cars still draft off the entire pack.
      if(typeof Combat!=='undefined')Combat.init(c)
      c.vehicleId=id;c.steals=0
      c.s=-7-(id>>1)*10-(id%2)*.5
      c.t=side*3.15
      if(c.stock)Object.assign(c,{wake:0,suction:0,tow:0,pushed:false})
    }
    if(guestRig(c))ChaosDrive.init(c,mixedSeries||c.kind==='chariot'&&raceRules!=='competitive')
    Damage.init(c,level,random)
    if(guestRig(c)&&typeof Rig!=='undefined')Rig.init(c)
    else if(c.kind==='chariot')c.d.remaining=Infinity
    // Timed runs use identical equipment for every attempt and replay.
    const standard=c.kind==='rally'?'rally':'medium'
    const tire=timed||guestRig(c)?standard:slot>=0?options.compounds?.[slot]||standard:
      Strategy.terrainTire(c)||['soft','medium','hard'][id%3]
    Strategy.fit(c,tire)
    if(stageRace){c.s=c.t=0;c.stageSplits=[]}
    return c
  })
  me=cars.at(-1);clock=retireTime=impactPulse=0;particles=[];contacts=new Set()
  // Half a second to settle on the grid. Five pairs come on one second
  // apart, then hold for 0.5–2.5 seconds before going out together.
  if(timed){
    const flying=mode==='hotlap'
    count=startDuration=3
    me.s=flying?-150:0
    me.v=flying?(me.kind==='chariot'?18:min(RoadContact.vehicle(me).top*.82,oval?70:50)):0
    me.t=0
  }else if(!stock)count=startDuration=stageRace?5:5+random()*2
  if(raceActivities&&options.footStart===true){
    // Offset the front pair towards the centre. Each runner has room
    // to spawn a kart and drive straight past the other parked cars.
    if(stock)Speedway.parade(startDuration)
    count=-.5
    const s=me.s-14
    for(const c of cars)if(c.human){
      const row=c.slot>>1,side=c.slot%2?-1:1
      Object.assign(c,{s:s+8*row,t:side*(row?(c.kind?2.55:1.55):3.2),v:0,engineOff:true})
      Foot.startOnFoot(c,cars)
    }
    if(mixedSeries&&typeof ChaosAI!=='undefined')ChaosAI.start(cars)
  }
  if(mixedSeries&&typeof Police!=='undefined')Police.reset(cars)
  if(mixedSeries&&typeof ChaosTactics!=='undefined')ChaosTactics.reset(cars,startDuration)
  if(typeof RaceEvents!=='undefined')RaceEvents.reset(options,cars)
  if(typeof Feats!=='undefined')Feats.reset(options,cars)
  Skid.reset()
}
function litPairs(){
  const elapsed=(startDuration-count)*(timed?2:1)
  return count<=0?0:clamp(Math.floor(elapsed+.5000001),0,5)
}
function position(driver=me){
  return driver.place||1+cars.filter(c=>c!==driver&&!c.d.out&&(c.finished||c.s>driver.s)).length
}
function lapOf(c){return min(raceLaps,c.completed+1)}
function roadGap(a,b){
  const d=a.s-b.s
  return d-L*Math.round(d/L)
}
function canDriveIn(c){
  return !stageRace&&!timed&&!c.moto?.crash&&!c.walk&&!c.pit&&!c.d.out&&!c.finished&&c.s<raceLaps*L
}
function canBox(c){
  // A request is independent of the tire strategy. Even a one-lap race
  // has an entry, but there is no next opportunity beyond the last one.
  return !stageRace&&!timed&&!c.moto?.crash&&(!guestRig(c)||raceEvent==='endurance'||raceEvent==='junkyard')&&
    !c.walk&&!c.pit&&!c.d.out&&!c.finished&&c.s<=raceLaps*L+Pit.open
}
function wingPart(c,type,zone){
  return c.stock&&type==='wing'?(zone==='front'?'bumper':'lip'):type
}
function scatter(c,type,side,index=0,zone='side'){
  const wheel=type==='wheel',spark=type==='spark',sand=type==='sand'
  const n=spark?9:type==='shard'?4:1
  const size=c.isKart?.45:c.kind==='atv'?.5:c.kind==='bike'?.6:c.kind==='tuner'?Roster.tuner(c.tunerModel).width*.5:c.kind==='rally'?.87:1
  const p=sand?point(c.s,c.t):point(c.s+size*(zone==='front'?2:zone==='rear'?-2:index<2?1.5:-1.5),c.t+size*side)
  const spray=sand?c.tireSlip||0:0
  if(sand){
    // Start each trail under the actual rear wheel as the chassis rotates.
    const track=c.kind==='bike'?0:side*size
    p.a+=c.yaw
    p.x-=1.5*size*cos(p.a)+track*sin(p.a)
    p.y+=track*cos(p.a)-1.5*size*sin(p.a)
  }
  for(let j=0;j<n && particles.length<180;j++){
    const v=c.v*(sand?.08:wheel?.8:.48)+Math.random()*4-spray*4
    const u=(Math.random()-.5)*(spark?14:7)+side*(wheel?6:2+spray*2)-
      (sand?clamp(sin(c.slipAngle||0)*c.v,-12,12)*.72:0)
    const kind=wingPart(c,type,zone)
    particles.push({type:kind,isKart:!!c.isKart,color:c.color,s:c.s,x:p.x,y:p.y,age:0,angle:Math.random()*6,
      life:sand?.65+.2*spray:wheel?4:spark?.15+Math.random()*.32:2.6,
      spray,surface:sand?(c.gravel?'sand':c.surface):null,
      vx:cos(p.a)*v-sin(p.a)*u,vy:sin(p.a)*v+cos(p.a)*u})
  }
}
function vehicles(){
  return typeof Kart==='undefined'?cars:Kart.field(cars)
}
function particlesStep(dt){
  for(const c of vehicles()){
    for(const e of c.d.events) scatter(c,e.type,e.side,e.index,e.zone)
    c.d.events.length=0
    if((c.gravel||c.surface&&c.surface!=='asphalt')&&c.kind!=='pod'&&!c.jumpZ&&!c.z&&!c.pit&&!c.finished&&c.v>3&&
      (c.dust-=dt)<=0&&particles.length<(c===me?125:98)){
      // Leave space for the local driver in a full pack on loose roads.
      if(c.d.tires[3]<1)scatter(c,'sand',1,3)
      if(c.d.tires[2]<1)scatter(c,'sand',-1,2)
      c.dust=c.gravel?.045:(c===me?.095:.35+(c.id%4)*.015)*(1-.55*(c.tireSlip||0))
    }
  }
  for(let p of particles){
    p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt
    const decay=1-dt*(p.type==='wheel'?.56:2.3)
    p.vx*=decay;p.vy*=decay;p.angle+=dt*(p.type==='wheel'?7:12)
  }
  if(particles.length)particles=particles.filter(p=>p.age<p.life)
}
// Six attachments in addition to the structural sections. Only eject what
// was on the chassis immediately before contact, even in a pile-up.
function fittings(d){
  let bits=(d.front<1?16:0)|(d.rear<1?32:0)
  for(let i=0;i<4;i++)if(d.tires[i]<1)bits|=1<<i
  return bits
}
function hit(c,zone,side,severity,speed,wall=0,frontal=0,axle=0){
  if(c.rig)return Rig.impact(c,zone,side,severity,speed,!!timed)
  if(!timed&&(c.kind==='bike'||c.kind==='atv'))Bike.impact(c,speed)
  if(c.comet){
    c.impact=max(c.impact,severity)
    return Kart.crash(c,speed)
  }
  const d=c.d,before=d.broken,retired=!!d.out
  const attached=(c.isKart||c.stock||speed>=26)?fittings(d):0
  const first=d.events.length
  // A downed runner may still return to this parked car. Let a new
  // mechanical failure supersede the temporary driver retirement.
  const down=c.human&&c.walk?.hit&&d.out==='Driver hit'
  if(down)d.out=''
  const turns=Damage.impact(c,zone,side,severity,speed,frontal,axle,wall,!!timed)
  // A broken harness or axle can strand a team. There is no fuel or
  // electrical system to burn, leak or intermittently cut the gallop.
  if(c.kind==='chariot'){
    if(d.fire||/engine|electrical|powertrain/i.test(d.out))d.out='Harness failure'
    d.fire=d.blast=false
    d.electric=d.engine=d.leak=0
  }
  if(c.fleet==='bicycle')Fleet.pedalDamage(c)
  if(down&&!d.out)d.out='Driver hit'
  const mask=d.broken&~before
  if(mask){
    // Keep a compact, immutable launch pose per fracture. At most five
    // per car. Late multiplayer frames can reconstruct the same scatter.
    const event={mask,parts:attached&~fittings(d),side,wall,zone,s:c.s,t:c.t,yaw:c.yaw,
      speed,along:c.slide?.along??c.skating?.along??(c.reverse?-c.v*cos(c.yaw):c.human&&!retired?c.v*cos(Drift.heading(c)):c.v),across:c.u,
      time:Math.round(1000*(clock+retireTime))/1000}
    if(turns)event.roll=turns
    c.breaks=[...(c.breaks||[]),event]
    // The breakup emits its own wings, wheels and shards.
    d.events.length=first
    if(!retired&&!wall)c.slide={along:event.along,spin:side*min(6,speed*.058)}
  }
  if(c.d.out&&(c.skating||(c.stock||c.kind==='tuner'||c.isKart||d.fire)&&!retired&&!c.walk)){
    // Keep the incoming heading when even a single lost wheel ends a run.
    c.slide??={along:c.skating?.along??(c.reverse?-c.v*cos(c.yaw):c.human?c.v*cos(Drift.heading(c)):c.v),
      spin:c.skating?.rate??side*min(4,speed*.073)}
    c.skating=null
  }
  if(retired&&!mask)return
  c.impact=max(c.impact,severity)
  if(c===me)impactPulse=max(impactPulse,severity)
}
// Turn input produces a yaw rate in world space. Tire grip limits how
// quickly the car can rotate at speed. The road never supplies steering.
function steeringRate(v,grip=1,car){
  if(car?.kind==='tuner'){
    // Road tires have no Formula-style aero term. Banking assists the
    // loaded outside tires on the ovals, but adds nothing on a flat road.
    const bank=ovalCourse()?9.81*abs(sin(at(car.s).bank||0)):0
    const t=Roster.tuner(car.tunerModel)
    return Math.sign(v)*min(abs(v)*.46/t.wheelbase,1.8,(9.81*t.grip+bank)/max(1,abs(v)))*grip
  }
  const speed=abs(v)
  return Math.sign(v)*min(speed*.155,1.92,(25+.0022*speed*speed)/max(1,speed))*grip
}
// The height profile varies along the road. Gravity changes sign in
// reverse, but a crest unloads the tires in either direction. Interpolate
// between survey points to keep forces continuous at low and high speed.
function hillForces(c){
  if(c.kind==='pod'||c.jumpZ>0)return {gravity:0,load:1}
  const n=Math.floor(c.s),p=at(n),q=at(n+1),u=c.s-n
  const forward=cos(Drift.heading(c))
  const bank=(p.bank||0)*(1-u)+(q.bank||0)*u
  const slope=((1-u)*p.grade+u*q.grade)*forward+(bank?Math.tan(bank)*sin(Drift.heading(c)):0)
  const vertical=((1-u)*p.vertical+u*q.vertical)*forward*forward
  const scale=1/sqrt(1+slope*slope),v2=c.v*c.v
  const gravity=-9.81*slope*scale
  // Vertical curvature contributes v²/r. Aero load and suspension soften
  // its effect on usable grip, with bounded response at sharp transitions.
  // The bank adds tire load at speed without adding any steering input.
  const bankLoad=bank?v2*abs(p.k)*sin(bank)*forward*forward:0
  const normal=v2*vertical*scale*scale*scale+bankLoad
  const load=1+.16*Math.tanh(normal/(.42*(9.81+.0022*v2)))
  return {gravity,load}
}
function cometThrust(k,dt,input,pilot){
  const air=!k.grounded,axis=pilot?input.pitchAxis||0:0,jet=pilot&&input.jet===true
  // Holding Jump keeps the original assisted arc. The separate jet
  // always takes priority and points along the nose, even on the ground.
  if(!jet)k.empty=false
  else if(!k.boost)k.empty=true
  k.jet=jet&&!k.empty&&k.boost>0&&!k.skating
  k.boosting=k.jet||!jet&&air&&pilot&&input.boost===true&&!k.second&&k.boost>0
  if(k.boosting){
    const rate=k.jet?.33:k.park?.32:.6
    k.boost=max(0,k.boost-dt*rate)
  }else if(!air)k.boost=min(1,k.boost+dt*(k.park?(k.v<1?.64:.34):.25))
  if(jet&&!k.boost)k.empty=true
  if(air){
    const pitch=k.flip?0:(axis||k.jet)?clamp(axis,-1,1)*1.19:clamp(k.vz*.052,-.4,.4)
    k.pitch+=(pitch-k.pitch)*(1-Math.exp(-dt*8))
  }
}

// slipAngle is the heading of the chassis minus the velocity heading.
// It lives in the car's frame so turning roads can't create a slide.
// Collision spins still use the two-axle solver below.
const Drift=(()=>{
  const supports=c=>!!c&&!c.isKart&&!c.isPolice&&!c.comet&&
    (!c.kind||c.kind==='formula'||c.kind==='stock'||c.kind==='prototype'||c.kind==='rally'||c.kind==='tuner')
  const heading=c=>c.yaw-(c.slipAngle||0)
  const loose=c=>c.surface==='dirt'||c.surface==='gravel'||c.surface==='sand'
  function clear(c){
    c.slipAngle=0
    c.handbrake=false
    c.brakeUntil=0
    c.driftMotion=null
  }
  // Keep the angular speed of the tail separate from the curvature of
  // the path. Neither a pedal release nor opposite lock can instantly
  // reverse either motion. All rates are in radians per second.
  function steer(c,dt,wheel,rate,effort=c.pedal||0){
    const old=c.slipAngle||0
    if(c.jumpZ>0)return 0
    // Grounded bonus cars also slide. Their original jump, horn and
    // flight buttons stay available while the driver is out of the grid.
    if(c.reverse||c.skating||c.z>0||!c.isKart&&!supports(c))return wheel*rate
    const dirt=loose(c),lock=c.handbrake
    const car=c.kind==='tuner'?Roster.tuner(c.tunerModel):null
    // The driven axle spends some of its cornering grip on acceleration.
    // Front drive pushes wide, all-wheel drive shares the load. Rear
    // torque beyond the tire budget rotates the body around its velocity.
    const gas=car?clamp(effort,0,1):0
    const loadFactor=car?gas*clamp((c.v-3)/10,0,1)*clamp(1.38-c.v/65,.22,1):0
    const steerLoad=loadFactor*abs(wheel)
    if(car&&car.drive!=='RWD')rate*=1-steerLoad*(car.drive==='FWD'?.36:car.id==='sti'?.17:.09)
    const torqueLoad=car?.spool?.71+.29*(c.boostPressure||0):1
    const stress=car?.drive==='RWD'?car.torque*3400/car.lb/320*loadFactor*torqueLoad:0
    const spin=max(0,stress-.91+.68*abs(wheel)+(dirt?.22:0))
    if(!dirt&&!lock&&!old&&!c.driftMotion&&(!spin||!wheel))return wheel*rate
    const tread=c.kind==='rally'&&c.compound==='rally'
    const speed=clamp((c.v-4)/15,0,1)
    const power=max(0,effort),brake=max(0,-effort)
    if(!speed){
      c.driftMotion=null
      c.slipAngle=0
      return wheel*rate
    }
    const m=c.driftMotion??={swing:0,bend:0,pedal:effort}
    // Braking or a quick lift loads the nose before the chassis settles.
    // Power can hold the rear out after turn-in, but it also consumes
    // traction. A disconnected engine can't sustain a power slide.
    m.pedal+=(effort-m.pedal)*(1-Math.exp(-dt*5))
    const lift=max(0,m.pedal-effort)
    const transfer=clamp(.44*brake+.54*lift,0,.8)
    const demand=clamp((abs(wheel)-.05)*2,0,1)
    const sand=c.surface==='sand',gravel=c.surface==='gravel'
    const load=dirt?speed*demand*(.72+.33*power+transfer):0
    const sideways=clamp(abs(old)*3.2,0,1)
    const catchRate=!dirt?9:tread?6.1:c.kind==='rally'?2.95:c.stock?2.35:1.9
    const counter=wheel*old<0?min(1,abs(wheel)*2):0
    const bite=catchRate*(car?.drive==='AWD'?1.16:1)/(1+spin*3.1)*(1.07-.43*power*sideways-.22*transfer)
    const recovery=(lock?.65:bite)+(1-speed)*11+counter*(tread?8:5)
    const torque=wheel*spin*2.9+wheel*rate*load*(sand?1.55:gravel?1.22:1.16)*(tread?.79:1)
    const pivot=lock?wheel*speed*(dirt?1.94:1.65):0
    // Longer, heavier cars and fast slides take more time to arrest.
    const weight=car?car.lb/3300*car.wheelbase/2.55:c.stock?1.15:c.kind==='rally'?.9:1
    const lag=weight*(.05+.035*speed+.055*sideways)*(1-counter*.56)
    const target=torque+pivot-old*recovery
    m.swing+=(target-m.swing)*(1-Math.exp(-dt/lag))
    const next=old+dt*m.swing
    c.slipAngle=clamp(next,-1.35,1.35)
    // Front tire force redirects travel. Bound the turn by grip and
    // let sideways motion run wide before the tires hook up again.
    const follow=old*(lock?.15:!dirt?3.1:tread?2.3:1.2)
    const turn=clamp(wheel*rate*(1-.25*load-.26*spin-(lock?.48:0))+follow,-rate,rate)
    m.bend+=(turn-m.bend)*(1-Math.exp(-dt/(.045+.08*sideways)))
    const path=turn+(m.bend-turn)*max(lock?.83:0,sideways)
    if(abs(c.slipAngle)<.0004&&abs(m.swing)<.005){
      c.slipAngle=0
      if(!dirt&&!lock)c.driftMotion=null
    }
    return path
  }
  // Once the pack stretches out, bolder drivers give a short tug on
  // tight, loose turns. Cooldown and turn-in vary with driver and lap.
  function plan(c,p,now,clear){
    if(!supports(c)||!loose(c)||!clear||c.gravel||c.order||c.jumpZ>0||c.engineOff||
       c.slick>0||c.reverse||c.wallLock||c.v<13||c.v>34||abs(c.t)>5.7||
       abs(c.slipAngle||0)>.36||max(...c.d.tires)>=.55){
      c.brakeUntil=0
      return false
    }
    if(now<c.brakeUntil)return true
    const attack=c.style.attack
    if(now<c.brakeAgain||attack<.5||c.s<100||now<4)return false
    const bend=at(c.s+c.v*(.14+.21*c.style.brake))
    const angle=abs(bend.k)
    if(angle<.026-.005*attack||angle*c.v*c.v<6.6||p.k*bend.k<0)return false
    if((c.id*7+c.completed*3+Math.floor(c.s/120))%11>3+6*attack)return false
    c.brakeUntil=now+.085+.075*attack+.015*(c.id%4)
    c.brakeAgain=now+3.3+(c.id%7)*.35
    return true
  }
  const scrub=c=>(c.slipAngle||0)**2*min(18,c.v*.48)
  return {supports,heading,loose,clear,steer,plan,scrub}
})()

function advancePlayer(c,dt,turn,grip,loose,pull,prevSpeed,effort){
  const origin=point(c.s,c.t)
  // Higher precision near center on the stick. Release centers the front
  // tires without turning the body back toward the circuit.
  const demand=turn*(.55+.45*abs(turn))
  if(!demand)c.steer=0
  else{
    const response=demand*c.steer<0?42:c.kind==='tuner'?26*2.5/Roster.tuner(c.tunerModel).wheelbase:26
    c.steer+=(demand-c.steer)*(1-Math.exp(-dt*response))
  }
  if(abs(c.steer)<.0001)c.steer=0
  // The short wheelbase turns tighter at pit speed. Grip limits the
  // lateral acceleration and reverse changes the direction of rotation.
  const rate=c.comet&&c.z?2.35/(1+abs(c.v)*.012):
    c.isKart?Math.sign(c.v)*min(abs(c.v)*.32,2.5,15/max(1,abs(c.v)))*grip:steeringRate(c.v,grip,c)
  const travel=Drift.heading(c)
  const bend=Drift.steer(c,dt,c.steer,rate,effort)+pull*.033
  const delta=dt*bend
  const heading=origin.a+travel
  const direction=heading+.5*delta
  const slip=(c.u-prevSpeed*sin(travel))*Math.exp(-dt*(9-6*loose))
  const drift=slip+(c.gravel||!Drift.supports(c)?loose*1.4*sin(16*clock):0)
  const x=origin.x+dt*(cos(direction)*c.v-sin(origin.a)*drift)
  const y=origin.y+dt*(sin(direction)*c.v+cos(origin.a)*drift)
  // Convert the new world position back to race distance and offset.
  // Use the local tangent scale (inside and outside lines differ in length).
  for(let i=0;i<3;i++){
    const p=point(c.s,c.t)
    const dx=x-p.x,dy=y-p.y
    if(abs(dx)+abs(dy)<1e-7)break
    const q=point(c.s+.05,c.t)
    const ca=cos(p.a),sa=sin(p.a)
    const scale=((q.x-p.x)*ca+(q.y-p.y)*sa)/.05
    c.s+=clamp((dx*ca+dy*sa)/max(.1,scale),-4,4)
    c.t+=dy*ca-dx*sa
  }
  c.yaw=angle(heading+delta+(c.slipAngle||0)-point(c.s).a)
  c.u=c.v*sin(Drift.heading(c))+slip
  // Holding the lock past about 63 degrees can put the car into a spin.
  // Hand both the velocity and the actual rotation to the axle solver.
  if((c.handbrake||c.kind==='tuner')&&c.v>12&&abs(c.slipAngle)>1.1){
    c.skating={along:c.v*cos(Drift.heading(c)),rate:clamp(bend+c.driftMotion.swing,-5.8,5.8),age:0}
    Drift.clear(c)
  }
}
function wallContact(c,side,limit){
  if(timed)invalidateLap('Wall contact')
  // Positive normal speed means driving into the barrier. Measure the
  // slope where the gravel runoff rejoins the track.
  const slope=(barrier(c.s+2,side)-barrier(c.s-2,side))/4
  const along=c.slide?.along??c.skating?.along??((c.reverse?-1:1)*c.v*cos(Drift.heading(c)))
  Drift.clear(c)
  const normal=max(0,(side*c.u-along*slope)/hypot(1,slope))
  const severity=clamp((normal+.035*c.v)/23,0,1)
  if((c.wallLock<=0||c.stock&&c.wallSide!==side)&&severity>.05){
    const wallAngle=side*Math.atan(slope),incidence=angle(c.yaw-wallAngle)
    const facing=side*sin(incidence)
    const zone=normal>14&&abs(facing)>.26?(facing>0?'front':'rear'):'side'
    const corner=cos(incidence)<0?-side:side
    // Keep the full normal speed. A modest shear term accounts for an
    // oblique snag, but a fast brush parallel to the wall stays a brush.
    const tangent=(along+side*c.u*slope)/hypot(1,slope)
    const speed=hypot(normal,.21*tangent*min(1,normal/22))
    c.t=side*limit
    hit(c,zone,corner,severity,speed,side,c.stock?abs(facing):0,facing<0?-1:1)
    if(c.burst)return
    c.wallLock=c.stock?.32:.85
    c.wallSide=side
    if(c.d.broken){
      // The tub slides independently of the direction it now points.
      // Avoid swinging it instantly parallel to the wall on a square hit.
      const slide=(c.stock?.64:.44)*tangent,bounce=normal*(c.stock?.21:.105)
      const vx=(slide+bounce*slope)/hypot(1,slope)
      c.u=side*(slide*slope-bounce)/hypot(1,slope)
      c.slide={along:vx,spin:-corner*(1.2+min(5,abs(tangent)*.12))}
      c.v=hypot(vx,c.u)
      c.t=side*(limit-.07)
      return
    }
    c.v*=1-.58*severity
  }
  c.t=side*(limit-.07)
  if(c.skating||c.slide){
    const motion=c.skating||c.slide
    const k=c.v/max(.01,hypot(along,c.u))
    motion.along=k*along
    c.u=k*c.u-side*1.28*k*normal
    c.v=hypot(motion.along,c.u)
    if(c.skating)c.skating.rate*=.54
    return
  }
  if(c.reverse&&normal>0){c.v=c.u=0;return}
  if(c.human&&normal>0){
    const wallAngle=side*Math.atan(slope)
    const incidence=angle(c.yaw-wallAngle)
    // Oblique impacts glance off. A near-head-on hit sheds most of
    // its speed, leaving the driver to steer back onto the circuit.
    if(side*sin(incidence)>0){
      c.v*=max(.22,abs(cos(incidence)))
      const rebound=clamp(abs(sin(incidence))*.44,.045,.44)
      c.yaw=angle(wallAngle+(cos(incidence)<0?PI+side*rebound:-side*rebound))
    }
    c.u=c.v*sin(c.yaw)-side*min(4,.17*normal)
  }else c.u=-side*min(12,normal*.42)
}
// Project the crossing during the time from the front wing reaching the
// runner until the rear wing clears. Keep the prediction short: a runner
// can change direction far more quickly than a car can change lanes.
function crossing(c,w,scale,now){
  const gap=roadGap(w,c)*scale
  if(w.kart||w.safe||w.chute&&w.z>3.5||w.ride!=null||gap< -4||gap>max(46,30+2*c.v)){
    c.sight?.delete(w)
    return
  }
  // A flag can slow the field before a driver spots the person. Each
  // driver reacts independently, even with several people on foot.
  c.sight??=new WeakMap()
  if(!c.sight.has(w))c.sight.set(w,now+.17+.09*(1-c.style.brake))
  if(now<c.sight.get(w))return
  // A fallen driver's yaw is their pose, not a direction of travel.
  // Leave more space for a sideways body. Re-evaluate on every tick so
  // the field reacts if another car displaces them again.
  if(w.hit){
    if(gap>max(40,14+1.55*c.v))return
    const room=2.7+.52*abs(sin(w.yaw))
    return {s:w.s,gap,across:0,left:w.t-room,right:w.t+room}
  }
  const speed=w.speed||0,across=speed*sin(w.yaw),closing=max(5,c.v-speed*cos(w.yaw))
  // Allow traffic to settle around the parked car before turning again
  // for a stationary person farther ahead. A crossing needs more notice.
  if(abs(across)<1&&gap>max(30,12+1.25*c.v))return
  const front=w.t+across*clamp((gap-3.4)/closing,0,1)
  const rear=w.t+across*clamp((gap+3.4)/closing,0,1.3)
  return {s:w.s,gap,across,left:min(front,rear)-2.95,right:max(front,rear)+2.95}
}
// Service cars have a path of their own and never take a place in the
// race. Include them in traffic decisions without entering them in scoring.
function trafficField(){
  if(mixedSeries&&typeof Combat!=='undefined'){
    const bodies=Combat.field(cars)
    const players=typeof Football!=='undefined'&&Football.patients(cars)
    return players?.length?bodies.concat(players):bodies
  }
  const field=vehicles()
  if(typeof Recovery==='undefined')return field
  const service=Recovery.vehicles(cars)
  return service.length?field.concat(service):field
}

// A stationary AI car is just as solid as a player's wreck. Allow time
// for normal launches and momentary stops before routing around a queue.
function stationary(b,now){
  return b.d.out||b.parked||b.reverse||
    b.v<2&&(b.human||b.walk||b.engineOff||b.isKart||b.isPolice||b.isMedic)||
    b.v<3&&b.hazard===2&&now-b.slowSince>.85
}

// Project the remaining chassis onto the road, including the shifted
// centre of a car missing one end. A spinning wreck sweeps a wider path.
function obstruction(c,b,gap){
  const h=b.d.crush?contactHull(b):stockHull,si=sin(b.yaw)
  const span=h.width*abs(cos(b.yaw))+h.length*abs(si)
  const lateral=b.human||b.reverse||b.slide?b.u:b.u*min(1,b.v/10)
  const drift=clamp(lateral*clamp(gap/max(10,c.v),0,.48),-3,3)
  const t=b.t+h.offset*si+drift*.5
  const body=contactHull(c)
  const radius=body.width+span+abs(drift)*.5+.45
  const reach=body.length+body.offset+h.length*abs(cos(b.yaw))+h.width*abs(si)-h.offset*cos(b.yaw)
  return {s:b.s,gap,left:t-radius,right:t+radius,reach}
}

// Include a trap only if the driver has had time to spot it and it
// will be armed when the front wheels arrive. A late drop can still hit.
function trapPath(c,h,scale){
  if(c.kind==='pod'&&h.type!=='mine'||h.pop>=0||h.age<.23+.17*c.style.attack)return
  const gap=roadGap(h,c)*scale
  if(gap< -5||gap>40+24*c.style.care)return
  const body=contactHull(c)
  if(h.age+max(0,gap-body.length-2)/max(6,c.v)<.8)return
  const room=body.width+(h.type==='mine'?1.15:2)+.55
  return {s:h.s,gap,left:h.t-room,right:h.t+room,trap:true}
}

// Give approaching traffic a little warning as the pilot comes in to land.
function aboveTraffic(b){
  return b.jumpZ>1.5||b.z>1.5&&!(b.fleet==='helicopter'&&b.landing&&b.z<4.5)
}

// Check the swept area every step. A medic or a runner can approach
// from a different stretch of the track than the car they left behind.
function clearBehind(c,desired){
  const scale=clamp(1-c.t*at(c.s).k,.55,1.45)
  const body=contactHull(c),braking=c.reverse?c.v*c.v/15:0
  const reach=body.length-body.offset+braking+(c.reverse?1.2:2)
  const low=min(c.t,desired)-body.width-.35,high=max(c.t,desired)+body.width+.35
  for(const b of trafficField()){
    if(mixedSeries&&b.combat?.traps?.length)for(const h of b.combat.traps){
      const gap=roadGap(h,c)*scale
      if(h.pop<0&&gap> -reach-3&&gap<0&&h.t>low-2&&h.t<high+2)return false
    }
    if(b===c||b.finished||aboveTraffic(b))continue
    const w=b.walk||b.medic||b.officer||(b.rescue?.safe?null:b.rescue?.body)
    if(w&&!w.kart&&!w.safe&&w.ride==null){
      const gap=roadGap(w,c)*scale
      if(gap> -reach-4&&gap<2&&w.t>low-2.5&&w.t<high+2.5)return false
    }
    if(b.footballPlayer)continue
    const gap=roadGap(b,c)*scale
    if(gap>0||gap< -reach-6-.9*b.v)continue
    const h=b.d.crush?contactHull(b):stockHull
    const width=h.width+abs(sin(b.yaw))*h.length+.35*abs(b.u)
    if(b.t<low-width||b.t>high+width)continue
    if(gap> -reach-h.length-abs(h.offset)-.9*b.v)return false
  }
  return true
}

// When nose-to-tail there may be too little road left to turn into a
// good opening. Back up a few metres to make room, then reassess.
function recoveryControls(c,controls,back){
  const now=clock+retireTime
  if(back!=null&&!c.pit&&!c.order&&!c.engineOff&&now>2.5&&!(now<c.retryAfter)){
    if(clearBehind(c,back)){
      const start=c.backout??={s:c.s,t:back,until:now+2.8}
      if(now<start.until&&c.s>start.s-4)
        return {turn:c.reverse?controls.turn:0,throttle:-1,reverse:true}
    }
  }
  if(c.backout){
    if(c.reverse||now>=c.backout.until)c.retryAfter=now+2.7
    c.backout=null
  }
  if(c.reverse)return {turn:0,throttle:1,reverse:false}
  if(back!=null){
    // A bumper-to-bumper queue leaves no room to back out. Edge
    // sideways at walking speed while the cars behind peel away.
    controls.throttle=min(controls.throttle,(1.25-c.v)*.5)
  }
  return controls
}

// Treat a pile-up as a set of blocked intervals. A second incident farther
// down the road may need the opposite line. Keep the first opening until
// our rear wheels are clear, slowing down if another switch is coming.
function diversion(c,blocks,lo,hi,ideal,target){
  let nearest=Infinity
  for(const b of blocks)nearest=min(nearest,b.gap)
  const row=blocks.filter(b=>b.gap<=nearest+19).sort((a,b)=>a.left-b.left)
  const edge=stockOval()?9.35:8.4
  // Deep on the inside of a hairpin the space between the nose and
  // rear of each car closes faster than a straight-line gap suggests.
  let left=max(-edge,1.9-barrier(c.s,-1)),right=min(stockOval()?5.85:edge,barrier(c.s,1)-1.9)
  for(const b of row){
    const k=at(b.s).k
    left=max(left,1.9-barrier(b.s,-1),k<0?.32/k:-edge)
    right=min(right,barrier(b.s,1)-1.9,k>0?.32/k:edge)
  }
  // Prefer the current side. Penalize a narrow slot near the barrier
  // over a wider opening just across the centre line.
  const aim=c.backout?.t??c.t+.15*c.u*min(1,c.v/10)
  let best=Infinity,desired
  function opening(a,b){
    if(a>b)return
    const margin=min(.32,(b-a)/2)
    const t=clamp(ideal,a+margin,b-margin)
    // A car already at our shoulder can occupy the ideal escape lane.
    // Prefer a reachable opening on the other side before queueing up.
    const boxed=c.v<4&&nearest<25&&(b<lo||a>hi)
    const cost=abs(aim-t)+.3*abs(ideal-t)+max(0,5-b+a)+.55*abs(t)+(boxed?18:0)
    if(cost<best){best=cost;desired=t}
  }
  let cursor=left
  for(const b of row){
    opening(cursor,min(b.left,right))
    cursor=max(cursor,b.right)
  }
  opening(cursor,right)
  if(desired===undefined){
    // Never turn a few oil slicks into an impassable roadblock.
    if(row.some(b=>b.trap)){
      const solid=blocks.filter(b=>!b.trap)
      const slow=min(target,sqrt(12*12+24*max(0,nearest-14)))
      return solid.length?diversion(c,solid,lo,hi,ideal,slow):{desired:c.t,target:slow}
    }
    // Never force a crawl through solid cars. Recheck each step so that
    // the queue can pull away immediately when a path opens.
    return {desired:c.t,target:min(target,sqrt(24*max(0,nearest-11)))}
  }
  // A pair can arrive together at a single-file opening. The trailing
  // car yields. Use the grid order only when they're neck and neck.
  let yieldTo=Infinity
  for(const other of cars){
    if(other===c||other.finished||other.d.out||other.walk||other.pit)continue
    const gap=roadGap(other,c),dy=other.t-c.t
    if(gap< -7||gap>9||abs(dy)<1.6)continue
    const room=c.stock?3.05:3.55,side=Math.sign(dy)
    if(side*(other.t-desired)>=room||dy*(desired-c.t)<=0)continue
    if(gap>.6||gap>=-.6&&other.id<c.id)
      yieldTo=min(yieldTo,max(0,other.v-6))
    if(side>0)hi=min(hi,other.t-room)
    else lo=max(lo,other.t+room)
  }
  const t=lo<=hi?clamp(desired,lo,hi):c.t
  const shift=abs(t-c.t)
  const waiting=row.some(b=>t>b.left&&t<b.right)
  // If side by side, let the leader roll far enough to clear the
  // second car's nose. Never roll the queue into a stopped chassis.
  if(waiting)target=min(target,yieldTo)
  const next=blocks.some(b=>b.gap>nearest+19&&b.gap<nearest+58&&t>b.left&&t<b.right)
  const speed=waiting?(nearest>9&&yieldTo===Infinity?4:0):next?11:shift>2?9:23
  target=min(target,sqrt(speed*speed+24*max(0,nearest-(waiting?14:18))))
  const back=!waiting&&shift>.7&&(c.v<1.8||c.reverse)&&row.some(b=>
    b.reach&&b.gap>0&&b.gap<b.reach+shift*1.15+.5&&c.t>b.left+.35&&c.t<b.right-.35)
  return {desired:t,target,back:back?t:null}
}

// Stock car race control. Make decisions from a common frame before
// moving any car, so the front row has no advantage in measuring gaps.
const Speedway=(()=>{
  const band=3.8,limit=44.704
  const line=t=>clamp(Math.round(t/band),-1,1)
  const neutral=()=>caution&&caution.phase!=='green'
  function grid(c){
    const row=c.id>>1
    // A road grid lines up two abreast with breathing room to brake
    // into turn one. Keep the back row clear of the last corner.
    const oval=ovalCourse()
    c.v=oval?48:18
    c.s=-startDuration*c.v-row*(oval?8.9:10.5)-4-(c.id&1)*.45
    c.tow=0;c.pushed=false
    c.commitUntil=2+(c.id%6)*.22
    c.wake=0;c.suction=0
    if(oval){
      c.lane=(c.id&1)-1
      c.t=c.lane*band
      c.pace=.962+.008*sin(Number(c.number)*2.17)
      c.ovalPlan={checkAt:0,pressure:0,buffer:8.45,readyAt:0,runUntil:0,
        liftUntil:0,sendUntil:0,tune:undefined,leader:-1,joined:0,boxLap:-1,entering:false,leaving:false}
      c.accel=.985+.012*cos(c.id*1.65)
    }
  }
  function parade(dt){
    for(const c of cars)c.s+=dt*c.v
  }
  function raceControl(dt){
    if(caution){
      caution.remaining-=dt
      if(caution.remaining<=0){
        if(caution.phase==='green')caution=null
        else if(caution.phase==='restart')caution={phase:'green',remaining:1.8}
        else caution={phase:'restart',remaining:3}
      }
    }
    // One full-course intervention per incident. Stationary wrecks still
    // receive local flags after the restart without locking an endless yellow.
    let incident=false
    for(const b of cars){
      // A slow line of cars at a hairpin can merit a local warning.
      // Don't neutralize the whole circuit for a rolling queue.
      const queue=b.hazard===2&&b.v>=1.5&&b.v<4&&!b.human&&!b.skating&&
        abs(b.yaw)<.3&&b.impact<.05&&cars.some(car=>{
          if(car===b||car.finished||car.d.out||car.pit||abs(car.t-b.t)>4)return false
          const gap=roadGap(car,b)
          return gap>0&&gap<20&&car.v>1
        })
      const danger=!b.pit&&!b.finished&&(b.d.out||b.walk?.hit||
        b.skating&&abs(b.yaw)>.92||b.hazard===2&&b.v<4&&!queue)
      if(danger&&!b.flagged)incident=true
      b.flagged=!!danger
    }
    if(incident&&(!neutral()||caution.phase==='restart'))caution={phase:'yellow',remaining:9}
  }
  function air(c){
    let tow=0,push=0,side=0
    if(!neutral()&&!c.finished&&!c.d.out&&!c.pit&&!c.walk&&c.v>23&&abs(c.yaw)<.36){
      for(const b of cars){
        if(c===b||b.pit||b.finished||b.d.out||b.v<24||abs(b.yaw)>.38)continue
        const gap=roadGap(b,c)
        if(gap< -12||gap>46)continue
        // The wake follows the other car's heading. Two cars on the
        // opposite legs of a hairpin cannot tow one another.
        if(!ovalCourse()&&abs(angle(at(b.s).a+b.yaw-at(c.s).a-c.yaw))>.31)continue
        const across=abs(b.t-c.t)
        // The wake widens and weakens with distance. Moving up the side
        // costs the car ahead a little top speed until the pass is clear.
        if(gap>4.3){
          const aligned=max(0,1-across/(2.6+.016*gap))
          tow=max(tow,aligned*clamp((46-gap)/40,0,1))
        }else if(gap< -4.3&&across<1.4){
          push=max(push,(1-across/1.4)*clamp((12+gap)/6,0,1))
        }else if(gap<1&&gap> -4.3&&across>2.2&&across<4.2){
          side=max(side,(4.2-across)*.5*max(0,1-abs(gap+1.9)/3))
        }
      }
    }
    const factor=clamp((c.v-23)/36,0,1)
    c.wake=tow*factor
    c.tow=5*Math.round(c.wake*20)
    c.pushed=push>.55&&factor>.6
    if(c.ovalPlan)c.ovalPlan.pressure=push*factor
    c.suction=(.235*tow+.09*push-.082*side)*factor
  }
  // Signal early so the cars behind can react before a group peels off.
  // Move one groove at a time toward pit road. Cars leaving Talladega
  // stay on the apron until they have speed and an opening to merge.
  function strategy(c){
    const plan=c.ovalPlan
    if(c.pit){
      if(c.pit.phase==='exit'){
        c.lane=-1
        plan.leaving=circuit==='talladega'
      }
      return
    }
    const toEntry=L+Pit.entry-wrap(c.s)
    if(c.s>0&&toEntry<860&&toEntry>0&&plan.boxLap!==c.completed&&canBox(c)){
      plan.boxLap=c.completed
      c.order??=Strategy.plan(c,raceLaps)
    }
    plan.entering=!!c.order&&toEntry<880&&toEntry> -90
  }
  function prepare(dt){
    raceControl(dt)
    if(!ovalCourse()){
      for(const c of cars)air(c)
      return
    }
    for(const c of cars){
      air(c)
      if(!c.human&&!c.finished&&!c.d.out&&!c.skating)strategy(c)
      c.nextLane=c.lane
      c.ovalSpeed=c.skating?.along??(c.reverse?-c.v*cos(c.yaw):c.human?c.v*cos(Drift.heading(c)):c.v)
    }
    for(const c of cars)if(!c.human&&!c.pit&&!c.finished&&!c.d.out&&!c.skating)plan(c,dt)
    for(const c of cars)c.lane=c.nextLane
  }
  // The same drag model feeds the AI's maintenance throttle. Without
  // that term even matched cars back out of the draft on the straights.
  const resistance=c=>1.1+.00132*c.v*c.v*(1-c.suction)

  // Mechanical sympathy buys corner speed on a long run. The narrower
  // banking at Indianapolis makes following another car into the turn
  // costly, whereas a pair at Talladega can stay together at full speed.
  function pace(c,p,indy,bend,wear,late,now){
    const style=c.style
    // Sample each driver's form once at the green, using the race RNG.
    c.ovalPlan.tune??=((c.d.random?.()??.5)-.5)*1.85
    const saving=style.care*(1-late)
    const confidence=style.brake-.5
    const carried=now<c.ovalPlan.sendUntil
    const grip=clamp((c.compound==='soft'?.55:c.compound==='hard'?-.5:0)
      -max(0,wear-.34)**2*11,-5,.55)
    const outside=(c.t/band+1)*.56
    const corner=indy?grip+1.4*confidence-.9*saving-1.8*c.wake+.6*outside:
      .54*grip+.55*confidence-.45*saving+.87*outside
    // A driver who pulls out to pass stays on the gas briefly rather
    // than lifting the instant the nose comes out of the slipstream.
    // The real wake and drag are still computed at the current position.
    return min(90.8,p.safe*c.pace+c.ovalPlan.tune+bend*corner+.78*late+
      (carried?4.2:3.85*c.wake)+2.45*c.ovalPlan.pressure)
  }

  // Vary the gap with traffic and intent. Build a run by easing off,
  // then closing again. Don't check up in front of a pusher.
  function headway(c,indy,bend,wear,late,now,dt){
    const style=c.style
    const comfort=1-.55*style.attack-.45*style.brake
    const launch=clamp((now-5)/6,0,1)
    const opening=now<c.ovalPlan.liftUntil
    const attacking=now<c.ovalPlan.runUntil&&!opening
    const mean=indy?10+comfort*7+3*bend+3*wear:6.45+comfort*4.8+style.care*wear
    const space=c.ovalPlan.entering?14:opening?mean+8:attacking?6.3:mean-(mean-6.7)*late*.72
    const desired=8.45+launch*(space-8.45)
    c.ovalPlan.buffer+=clamp(desired-c.ovalPlan.buffer,-5*dt,2.5*dt)
    return c.ovalPlan.buffer
  }

  // On a green track, check mirrors at individual intervals. The safety
  // envelope and the response to an incident still run at every tick.
  function chooseLane(c,lanes,forced,risk,late,now,indy,bend){
    const style=c.style,here=lanes[c.lane+1]
    const inRun=now<c.ovalPlan.runUntil,charging=inRun&&now>=c.ovalPlan.liftUntil
    // A car deeper into the braking zone isn't necessarily slower.
    const braking=indy&&here.ahead<40?max(0,at(c.s).safe-at(c.s+here.ahead).safe):0
    const closing=clamp(c.v-here.speed-braking,-4,6)
    const inLine=here.ahead<38
    const tandem=here.teammate||c.ovalPlan.pressure>.45
    const pushing=inLine&&here.ahead<12&&tandem
    // Count time tucked up behind the head of this line. A pusher can
    // become the challenger once the pair is clear of the next train.
    // Leave a teammate in front longer, but race them for the flag.
    const pair=c.ovalPlan
    const leader=here.ahead<19&&!here.block?here.leader:-1
    if(pair.leader!==leader){pair.joined=now;pair.leader=leader}
    const patient=9+(1-style.attack)*19+(here.teammate?16:0)
    const challenge=leader!==-1&&c.v>68&&now-pair.joined>patient*(1-late)+2&&
      closing>-.35&&(!indy||bend<.3&&at(c.s+130).safe>86)
    if(!forced){
      if(now<c.ovalPlan.checkAt||c.ovalPlan.entering||c.ovalPlan.leaving)return
      c.ovalPlan.checkAt=now+.19+.15*(1-style.attack)+.04*(c.id%4)
      if(inRun&&!charging)return
    }
    let best=forced?-100:1.62-risk*.94+(pushing?1.15*(1-late):0)
    let exit=false
    for(let other=c.lane-1;other<=c.lane+1;other+=2){
      const option=lanes[other+1]
      if(!option?.open||option.block&&option.ahead<72)continue
      if(option.ahead>22&&(!inLine||option.speed>=here.speed-1))exit=true
      // Stay with a strong line unless the closing rate justifies pulling
      // out, or a faster train or a teammate is within reach.
      const run=inLine?closing+(charging&&closing>.42?1.65:0):0
      const capture=option.ahead<39&&option.speed>=c.v-.8&&(!inLine||here.ahead>option.ahead)
      const speed=option.ahead<42?clamp(option.speed-c.v,-4,2):0
      const support=option.help+Number(option.teammate)
      const groove=(.5-style.apex)*(other-c.lane)
      const open=option.ahead>36
      const penalty=open&&inLine&&!indy&&!charging&&!challenge?1.25*(1-late):0
      const score=(challenge&&open?2.5+late:0)+run+speed*.7+support*(1.4-late)+groove*.85+(capture?1.3:0)
        +(inLine&&here.ahead<13?.8*late:0)-penalty-(indy?bend*1.1+.28:0)
      if(score>best){best=score;c.nextLane=other}
    }
    if(c.nextLane!==c.lane){
      c.commitUntil=now+4.8-1.4*risk+1.2*style.defend
      if(!forced&&inLine&&(closing>0||charging||challenge)){
        c.ovalPlan.sendUntil=now+(challenge?4.2:2.1)+.9*style.attack
      }
      c.ovalPlan.runUntil=0
    }else if(exit&&inLine&&!inRun&&!pushing&&!forced&&now>8&&
      c.ovalPlan.readyAt<=now&&here.ahead<17&&c.ovalPlan.pressure<.22&&
      abs(closing)<1.2&&c.v>70&&(!indy||bend<.4)&&risk>.42){
      c.ovalPlan.liftUntil=now+2.6-.85*late
      c.ovalPlan.runUntil=c.ovalPlan.liftUntil+5
      c.ovalPlan.readyAt=now+19+10*(1-style.attack)
    }
  }

  function plan(c,dt){
    const p=at(c.s),scale=1-c.t*p.k,now=clock+retireTime
    const style=c.style,indy=circuit==='indy'
    const late=clamp(1-(raceLaps*L-c.s)/(.82*L),0,1)
    const yellow=neutral()||c.yellowGap<Infinity||c.doubleGap<Infinity||typeof Fleet!=='undefined'&&Fleet.yellow()
    const wear=1-Strategy.life(c)
    const risk=style.attack+.51*late-.28*wear*style.care*(1-late)
    const bend=clamp(-p.k*290,0,1)
    const lanes=c.lines??=Array.from({length:3},()=>({}))
    for(const row of lanes){
      row.open=true;row.ahead=200;row.speed=90;row.block=false;row.help=0;row.teammate=false
    }
    const intent=c.ovalPlan
    if(yellow||intent.entering||intent.leaving){
      intent.runUntil=intent.liftUntil=intent.sendUntil=0
      intent.leader=-1
    }
    const buffer=headway(c,indy,bend,wear,late,now,dt)
    let target=pace(c,p,indy,bend,wear,late,now)
    if(neutral())target=limit
    target=Flags.pace(c,target)
    let lo=-9.35,hi=5.85,obstacle=false,blocked=false,detours=null
    const feed=resistance(c)/12
    // Consider the occupied lane and the lane being entered. Leave a
    // pass open only if both front and rear gaps will survive the move.
    function consider(gap,t,v,width,aim,urgent,rival){
      const teammate=rival?.team===c.team
      const closing=c.v-v
      const shift=clamp(gap-.95*closing,-250,250)
      for(let i=0;i<3;i++){
        const pos=band*(i-1),row=lanes[i]
        if((t-pos)*(aim-pos)>0&&min(abs(t-pos),abs(aim-pos))>width)continue
        if(min(gap,shift)<9&&max(gap,shift)>-8.2)row.open=false
        if(gap>0&&gap<row.ahead){
          row.ahead=gap;row.speed=v;row.block=urgent;row.teammate=teammate&&gap<38;row.t=t
          row.leader=rival&&rival.wake<.2&&!rival.order&&!rival.pit?rival.id:-1
        }
        if(!urgent&&gap<0&&gap> -30&&closing<3)row.help=max(row.help,(teammate?1.5:1)*(1+gap/30))
      }
      const dy=t-c.t
      if(gap> -6.1&&gap<6.1&&abs(dy)>1.45){
        if(dy<0)lo=max(lo,t+width)
        else hi=min(hi,t-width)
      }
      if(gap<=0||abs(dy)>width&&abs(aim-c.t)>width&&(t-c.t)*(aim-c.t)>0)return
      if(urgent&&gap<130)obstacle=true
      const spacing=urgent?9.8:yellow?8.4+.04*c.v:buffer
      const room=gap-spacing
      const safe=sqrt(v*v+2*(urgent?14:now<c.ovalPlan.runUntil?20:12)*max(0,room))
      const pace=v+room*(urgent?1.15:.73)
      const maintenance=!urgent&&room>=-1&&v>22?feed/.5:0
      // At green the pack accelerates as a group. Waiting to see the
      // next car open a gap sends a braking wave to the back row.
      const launch=!yellow&&!urgent?clamp(6-now,0,1)*clamp(1+room-closing,0,1)*max(0,2-2*feed):0
      target=min(target,max(0,min(safe,pace)+maintenance+launch))
      if(gap<7.6&&abs(dy)<width)blocked=true
    }
    for(const b of trafficField()){
      if(b===c||b.finished||aboveTraffic(b))continue
      const gap=roadGap(b,c)*scale
      if(b.order){
        target=min(target,Pit.yieldSpeed(c,b,gap))
        // A fast through car leaves extra room for the car peeling off,
        // including the inside lanes its nose is about to cross.
        if(b.ovalPlan.entering&&gap>0&&gap<36&&c.t<b.t+2.7){
          target=min(target,b.v+feed*2+clamp((gap-13)*.53,-4,5))
        }
      }
      const w=b.walk||b.medic||b.officer||(b.rescue?.safe?null:b.rescue?.body)
      if(w&&!w.safe){
        const path=crossing(c,w,scale,now)
        if(path){
          if(w.hit||(w.speed||0)<.4)(detours??=[]).push(path)
          else consider(path.gap,w.t,0,2.42,(path.left+path.right)/2,true)
        }
      }
      if(b.footballPlayer)continue
      if(gap< -45||gap>245||abs(b.t)>12)continue
      const urgent=b.d.out||b.v<18||b.hazard===2||b.skating||c.v-b.v>15
      const width=2.72+min(1.72,abs(sin(b.yaw))*2.2)
      if(gap> -7&&gap<142&&(stationary(b,now)||(b.human||b.walk)&&b.v<3||b.pit&&b.v<4)){
        ;(detours??=[]).push(obstruction(c,b,gap))
        obstacle=true
        continue
      }
      const aim=b.human||b.pit||urgent||b.lane==null?b.t+clamp(b.u*.5,-3,3):b.lane*band
      consider(gap,b.t,max(0,b.ovalSpeed??b.v),width,aim,urgent,b)
    }
    const here=lanes[c.lane+1]
    const forced=obstacle||here.block&&here.ahead<130

    if(!detours&&abs(c.t-band*c.lane)<1.25){
      if(intent.entering&&c.lane> -1&&lanes[c.lane].open&&!forced)c.nextLane--
      else if(forced||!yellow&&now>c.commitUntil)chooseLane(c,lanes,forced,risk,late,now,indy,bend)
    }
    // Follow the car in front through a curve to keep the draft. In
    // clear air use the natural entry and exit of the driver's groove.
    const next=lanes[c.nextLane+1]
    const centre=c.nextLane*band
    const arc=(indy?.72:.34)*(.55-bend)
    const lineBias=(.5-style.apex)*.63+arc
    const draft=next.ahead<36&&!next.block?clamp((36-next.ahead)/22,0,.75):0
    const follow=draft?clamp(next.t-centre,-.56,.56):0
    const offset=forced||yellow||now<5?0:lineBias*(1-draft)+follow*draft
    let desired=clamp(centre+offset,lo,hi)
    if(intent.leaving&&!forced){
      if(c.v>68&&lanes[0].open)intent.leaving=false
      else desired=clamp(-8.95,lo,hi)
    }
    if(intent.entering&&c.nextLane===-1&&!forced)desired=clamp(-7.04,lo,hi)
    c.stockBack=null
    if(detours){
      const route=diversion(c,detours,lo,hi,c.lane*band,target)
      desired=route.desired;target=route.target
      c.stockBack=route.back
      c.nextLane=line(desired)
    }else if(target<4&&abs(desired-c.t)>.25&&!blocked)target=4
    c.stockTurn=clamp((desired-c.t)*.26,-.64,.64)
    c.stockPedal=clamp((target-c.v)*.5,-1,c.accel)
    if(!detours&&c.v<3&&abs(desired-c.t)>.18&&!blocked)c.stockPedal=max(.28,c.stockPedal)
  }
  return {grid,parade,prepare,air,resistance,neutral,limit}
})()

// Road-course tactics run at a driver's decision cadence. The collision,
// pedestrian, flag and pit constraints in traffic() still run at 90 Hz.
// Distances are relative to the next corner, never to the player's rank.
const Racecraft=(()=>{
  const unit=n=>clamp(n,0,1)
  function profile(c){
    // One draw at the start, independent phases for successive corners.
    const seed=Math.floor(c.d.random()*4294967295)^Math.imul(Number(c.number)+1,2654435761)
    const mind={seed:seed||1,next:0,focus:-1,shadow:0,pressure:0,move:'line',until:0,
      cooldown:0,guard:0,miss:0,errorAt:0,wide:0,side:0,load:0,busy:false,rival:-1}
    const form=random(mind)-.5
    mind.form=.041*form+.031*(c.id/max(1,cars.length-1)-.5)
    mind.launch=.08+.15*random(mind)
    mind.bias=(random(mind)-.5)*.85
    mind.tempo=.11+.08*random(mind)
    return mind
  }
  function random(m){
    m.seed=(Math.imul(1664525,m.seed)+1013904223)>>>0
    return m.seed/4294967296
  }
  function choose(c,m,now,pace,risk,wear){
    const style=c.style,margin=max(32,c.v*1.15)
    const elapsed=clamp(now-m.next+m.tempo,0,.25)
    m.next=now+m.tempo
    let front=null,back=null,gap=margin,rear=margin,clearL=true,clearR=true
    const horizon=.78+.22*(1-risk)
    for(const b of cars){
      if(b===c||b.finished||b.d.out||b.pit||b.walk)continue
      const d=roadGap(b,c)
      if(d>margin+15||d< -margin-35)continue
      if(d>0&&d<gap){front=b;gap=d}
      if(d<=0&&-d<rear){back=b;rear=-d}
      // Both a fast car coming from behind and a car moving across us
      // can occupy the escape route before the lane change is complete.
      const projected=d+(b.v-c.v)*horizon
      if(max(d,projected)>-10&&min(d,projected)<12){
        const sweep=b.t+clamp(.45*b.u,-3,3)
        if(min(b.t,sweep)<-.35)clearL=false
        if(max(b.t,sweep)>.35)clearR=false
      }
    }
    const id=front?.id??-1
    m.shadow=id===m.focus&&front?min(6,m.shadow+elapsed):0
    m.focus=id
    const chased=back&&rear<max(17,c.v*.65)&&back.v>c.v-3
    m.pressure=clamp(m.pressure+elapsed*(chased?.5:-.32),0,1)
    m.busy=rear<10||gap<10
    const ahead=max(24,c.v*.82),bend=at(c.s+ahead).k
    const next=at(c.s+ahead*2).k
    const corner=abs(bend)>.0035?bend:next
    const inside=Math.sign(corner)
    const straight=abs(at(c.s).k)<.0055&&abs(bend)<.009
    const final=c.s>(raceLaps-.55)*L
    m.load=front&&abs(front.t-c.t)<2.8?unit(1-gap/32):0
    // A worn tire, a sustained chase and late braking can cost a driver
    // the apex. One decision per braking zone, not a random dart per tick.
    if(abs(bend)>.008&&abs(at(c.s).k)<.006&&now>=m.errorAt){
      m.errorAt=now+5
      const chance=.009+.047*m.pressure+.08*unit((wear-.45)*2)+.015*style.brake
      if(random(m)<chance&&!m.busy){
        m.miss=now+1.5+.6*random(m)
        m.wide=-Math.sign(bend)*(1.2+1.2*random(m))
      }
    }
    if(c.order){m.move='pit';m.side=Pit.side;return}
    if(m.move==='pass'&&m.rival>=0){
      const rival=cars[m.rival]
      const distance=roadGap(rival,c)
      // Carry momentum past the door before blending back in. Abandon
      // a stalled run instead of feinting every few metres.
      if(!rival.finished&&!rival.d.out&&!rival.pit&&now<m.deadline&&distance> -9&&
        distance<m.initial+4&&(straight||distance<11||m.busy)){
        m.until=now+.45
        return
      }
      m.cooldown=now+1.2
    }
    if(now<m.until&&m.move!=='pit'){
      // Don't insist on a failed lunge as the door closes. Keep the
      // committed side if we have already established overlap.
      if(m.move!=='pass'||m.busy||straight||gap<13)return
      m.cooldown=now+1.4
    }
    m.move='line'
    if(!m.busy&&back&&back.s-c.s>L*.8&&rear<max(24,c.v*.8)&&straight&&back.v>=c.v-1){
      m.move='yield'
      m.side=abs(c.t)>1?Math.sign(c.t):back.t>0?-1:1
      m.until=now+1.55
      return
    }
    if(m.busy)return
    if(front&&front.v>6&&gap<margin&&now>=m.cooldown&&straight){
      const gain=pace-front.v,closing=c.v-front.v
      const lapping=c.s-front.s>L*.8
      const threshold=(circuit==='monaco'?3.4:2.25)+1.65*(1-risk)
        -.38*min(4,m.shadow)-(final?.72:0)-(lapping?3:0)
      // Build the pass in the tow. Require a run or a sustained pace
      // advantage, and extra road if trying the long way around.
      if(gain>threshold&&closing>-.9&&
          (closing>2.1||m.shadow>.65-.35*risk||lapping)&&gap<max(23,c.v*(.58+.28*risk))){
        const free=side=>side>0?clearR:clearL
        const preferred=abs(front.t)>1.2?-Math.sign(front.t):inside||-c.lane
        const side=free(preferred)?preferred:-preferred
        const entry=at(c.s+max(26,c.v*1.15))
        const room=side*entry.k>=-.005||gap<17&&closing>3.5
        if(free(side)&&room&&abs(side*4.35-front.t)>3.65){
          m.move='pass';m.side=side;m.until=now+1.25+.75*risk
          m.rival=id;m.initial=gap;m.deadline=now+4.8+2*risk
          m.cooldown=m.until+1.4-.55*risk
          return
        }
      }
    }
    // Cover once per approach, never weave in response to the same
    // attacker or defend against a car putting us a lap down.
    if(straight&&chased&&rear>12&&back.s<c.s&&m.pressure>.35&&now>=m.guard&&
       abs(corner)>.003&&style.defend+(final?.15:0)>.35&&(inside>0?clearR:clearL)){
      m.move='cover';m.side=inside;m.until=now+1.25;m.guard=now+5
    }else if(front&&gap<margin&&abs(front.t-c.t)<4.2)m.move='follow'
  }
  function plan(c,now,pace,risk,wear,yellow){
    const m=c.mind??=profile(c)
    // Leave the first densely packed rows room to negotiate the launch
    // before asking them to merge onto a shared racing line.
    const firstCorner=c.s<(c.stock?420:300)&&now<(c.stock?26:16)
    if(yellow||c.v<5||c.s<0||now<(c.stock?10:5)||firstCorner){
      m.move='line';m.until=m.next=m.miss=m.pressure=m.shadow=0
      return null
    }
    if(now>=m.next)choose(c,m,now,pace,risk,wear)
    return m
  }
  function aim(c,m,now){
    const preview=max(8,c.v*.38),s=c.s+preview
    const width=circuit==='monaco'?2.15:ovalCourse()?3.1:3.65
    // Look through the apex. An approaching bend draws us outside, the
    // inner arc pulls us in, and the receding bend opens the exit.
    const inner=clamp((at(s-9).k+2*at(s).k+at(s+9).k)*32,-1,1)
    const radius=clamp(c.v*1.18,43,97)
    const enter=clamp(at(s+radius).k*105,-1,1)
    const exit=clamp(at(s-radius*.84).k*95,-1,1)
    const offset=clamp(inner*(.95+.48*c.style.apex)
      -(1-abs(inner))*(.88*enter+.55*exit),-1,1)
    let line=width*offset+m.bias
    if(m.move==='follow'){
      const leader=cars[m.focus]
      if(leader&&!leader.finished&&!leader.pit){
        const align=unit(1-abs(inner)*1.3)*(c.stock?.85:.62)
        line+=align*(leader.t-line)
      }
    }else if(m.move==='pass')line=4.9*m.side+.19*line
    else if(m.move==='cover')line=m.side*(1.5+1.45*c.style.defend)
    else if(m.move==='yield'||m.move==='pit')line=m.side*4.45
    if(now<m.miss)line+=m.wide*unit((m.miss-now)*1.7)
    return line
  }
  // Consider a stop while there is still time to position the car for
  // entry. A critical repair always overrides a tactical tire choice.
  function pitCall(c){
    if(!canBox(c)||c.s<=0||c.order||c.pit)return
    const distance=L+Pit.entry-wrap(c.s)
    if(distance>285||distance<0)return
    const m=c.mind??=profile(c)
    if(m.pitLap===c.completed)return
    m.pitLap=c.completed
    const scheduled=Strategy.plan(c,raceLaps)
    if(scheduled){c.order=scheduled;return}
    // An undercut only makes sense when boxed in on worn tires with a
    // stop due soon, a clear bay, and space after the predicted rejoin.
    const life=Strategy.life(c)
    if(life>.56||c.style.attack<.5||raceLaps-c.completed<3)return
    const distanceLeft=raceLaps*L-c.s
    const stint=max(7004,L*.56)
    const rate=Strategy.compounds[c.compound].rate/stint
    if(life>rate*(2*L-Pit.entry+distance)+.07||life>rate*distanceLeft)return
    const loss=Strategy.serviceTime(c,false)+(Pit.release-Pit.limit)*(1/Pit.cap-1/max(35,c.v))+3
    let held=false
    for(const other of cars){
      if(c===other||other.finished||other.d.out)continue
      if(other.team===c.team&&(other.order||other.pit))return
      if(other.order||other.pit)continue
      const gap=roadGap(other,c)
      if(gap>0&&gap<max(24,c.v*.65)&&other.v<=c.v+1)held=true
      if(gap<0&&abs(gap+loss*max(30,other.v))<45)return
    }
    if(!held)return
    const box=Strategy.terrainTire(c)||(distanceLeft<2.08*stint?'soft':distanceLeft<3.9*stint?'medium':'hard')
    c.order={box,repair:c.d.front>.18||c.d.rear>.18||c.d.body>.44}
  }
  return {plan,aim,pitCall}
})()

// Choose a passing opportunity and a line, then constrain the move by
// actual gaps. Driver preferences never override the collision envelope.
function traffic(c,p,grip,hill){
  if(stockOval())return recoveryControls(c,{turn:c.stockTurn??0,throttle:c.stockPedal??0},c.stockBack)
  const style=c.style,now=clock+retireTime
  const controlled=c.stock&&Speedway.neutral()
  const yellow=controlled||c.yellowGap<Infinity||c.doubleGap<Infinity||typeof Fleet!=='undefined'&&Fleet.yellow()
  const finalRun=c.s>(raceLaps-.35)*L
  const wear=1-Strategy.life(c)
  const save=finalRun?0:style.care*clamp((wear-.22)*1.8,0,1)
  const risk=clamp(style.attack+(finalRun?.18:0)-save*.35-c.d.front*.3,0,1)
  // Offset the normal braking point by up to 8 m on the approach only.
  const approach=p.safe<p.limit-.5
  const marker=approach&&!yellow?at(c.s+Math.round(8-16*style.brake+5*save)).safe:p.safe
  const motor=c.chaos?.motor
  let pace=min(p.limit,clamp(marker,p.safe-3,p.safe+3))*c.pace*
    sqrt(max(.62,grip*(motor?.grip??1)*min(1,hill.load)))*(1-.038*save)
  // Look beyond the braking marker. Cars on slicks must shed speed
  // before the next loose bend, while quads can still attack the exit.
  const spec=RoadContact.vehicle(c)
  const surface=RoadContact.sample(c,p.surface)
  if(c.kind!=='pod'&&(circuit==='mesa'||circuit==='forest')){
    const ahead=at(c.s+max(18,c.v*(1.32-.35*style.brake)))
    const next=RoadContact.sample(c,ahead.surface)
    pace=min(pace*sqrt(surface.grip),sqrt((ahead.safe*c.pace)**2*next.grip+2*spec.brake*surface.brake*max(12,c.v*.82)))
  }
  if(spec.hull)pace=min(spec.top*(.91+.08*style.attack),pace*(c.kind==='prototype'&&p.safe>=86?1.12:1))
  if(c.kind==='tuner'){
    // Road brakes need an earlier lift than the Formula braking marker.
    const bend=at(c.s+max(10,c.v*(1.24-.25*style.brake)))
    const lateral=9.81*(spec.grip*surface.grip*grip+abs(sin(p.bank||0)))
    const apex=sqrt(lateral/max(.0001,abs(p.k)))*min(1,c.pace+.06)
    const limit=bend.safe*c.pace*.77*sqrt(spec.grip*surface.grip)
    pace=min(pace,apex,sqrt(limit**2+2*spec.brake*surface.brake*c.v*.88))
  }
  const mind=Racecraft.plan(c,now,pace,risk,wear,yellow)
  const brakingRate=min(15.5,(c.kind==='tuner'?spec.brake:18)*hill.load-hill.gravity)*surface.brake
  const horizon=25+c.v*2,scale=clamp(1-c.t*p.k,.55,1.45)
  const straight=motor&&!yellow&&!c.gravel&&pace>65&&abs(p.k)<.001&&ChaosDrive.runway(c)
  let target=Flags.pace(c,controlled?min(Speedway.limit,pace):straight?min(motor.top-2,pace*motor.top/78):pace),lo=-8.4,hi=8.4,oppositeFree=true,pass=false,headway=8.8
  if(mind){
    const turnLoad=clamp(abs(p.k)*160,0,1)
    const push=mind.move==='pass'?.029:.003*mind.pressure
    const wake=c.stock?.03*c.wake:(.022-.056*turnLoad)*mind.load
    const mistake=now<mind.miss?.086:0
    target*=1+mind.form+push+wake-mistake
    if(mind.move==='yield')target*=.908
    if(mind.move==='cover')target*=1-.042*turnLoad
    if(mind.move==='pass'||mind.move==='pit')c.lane=mind.side
    else if(abs(c.t)>1.2)c.lane=Math.sign(c.t)
    headway+=.45*(1-risk)+.7*save
  }
  // The back rows of both series need a clean launch. Once a Formula
  // driver crosses the timing line they can begin fighting for position.
  // The 17 tightly packed stock rows need more time to stretch out
  // under braking. Opening the gaps too quickly stalls the last rows.
  const launch=yellow?0:c.stock?clamp((10-now)/6,0,1):c.s<0?clamp((6-now)/2,0,1):0
  if(c.doubleGap<125&&cars.some(b=>b.d.out||b.walk?.hit)){
    // Diving inside around an incident compresses the gap to the
    // car ahead on a tight bend. Start leaving extra room before the apex.
    headway+=clamp((at(c.s+15).k*c.t-.08)*30,0,7)
  }
  const ideal=mind?Racecraft.aim(c,mind,now):c.lane*3.25
  const line=c.lane*3.25,merge=1.25-.22*risk
  let avoid=false,pressure=0,detour=null,walkers=false,canRoll=true,clearBend=!yellow&&now>4
  let blocks=null,runners=null,back=null
  for(const b of trafficField()){
    if(mixedSeries&&b.combat?.traps?.length)for(const h of b.combat.traps){
      const path=trapPath(c,h,scale)
      if(path)(blocks??=[]).push(path)
    }
    if(b===c||b.finished||aboveTraffic(b))continue
    // The driver can be on another stretch of road from their wreck.
    const w=b.walk||b.medic||b.officer||(b.rescue?.safe?null:b.rescue?.body)
    if(w&&!w.kart){
      walkers=true
      const path=crossing(c,w,scale,now)
      if(path){
        if(w.hit||(w.speed||0)<.4)(blocks??=[]).push(path)
        else (runners??=[]).push(path)
      }
    }
    if(b.footballPlayer)continue
    const joining=b.pit?.phase==='exit'
    if(abs(b.t)>12&&!joining)continue
    const gap=roadGap(b,c)*scale
    if(gap< -125||gap>horizon&&!(b.hazard===2&&gap<120))continue
    const lateral=b.t-c.t
    const ahead=b.d.out||b.reverse?0:b.human?max(0,b.v*cos(Drift.heading(b))):b.v
    const closing=c.v-ahead
    const swinging=abs(b.slipAngle||0)>.09||b.handbrake
    if(gap> -16&&gap<(swinging?36:22))clearBend=false
    // A car emerging from the garages is still following its guide
    // line. Leave room at the merge before its nose crosses the paint.
    if(joining&&abs(gap)<50){
      const remaining=Pit.exit-(b.s-b.pit.line)
      const intercept=gap-(c.v-b.v)*remaining/max(1,b.v)
      if(abs(intercept)<12||abs(gap)<10){
        if(Pit.side>0)hi=min(hi,b.pit.target-3.9)
        else lo=max(lo,3.9-b.pit.target)
      }
    }
    // Check both ends of a lane change. A fast car can be well outside
    // the side-by-side window now but alongside by the time we move over.
    if(gap< -24&&gap< -10+closing*merge)continue
    const drift=clamp(b.u*.45,-4,4)
    if(gap<max(23,c.v*.7,10+closing*merge)&&gap>min(-12,-10+closing*merge)&&
      min(abs(b.t+line),abs(b.t+drift+line))<3.5)oppositeFree=false
    if(gap> -7&&gap<120&&stationary(b,now)){
      ;(blocks??=[]).push(obstruction(c,b,gap))
      continue
    }
    // Leave a swinging tail extra lateral room and expect a locked
    // rear axle to slow abruptly, including when that driver is human.
    const width=3.55+(swinging?min(1.6,.55+abs(b.slipAngle||0)*2):0)
    const rearRoom=ahead<3?6.8:9+max(0,ahead-c.v)*.7
    // Dense fields and narrow streets leave little room to open
    // the steering after an apex. Protect the adjacent lane early.
    const alongside=(c.stock||circuit==='monaco')&&abs(b.t-line)>2.5?.75:1.5
    if(gap<7&&gap> -rearRoom&&(gap>=-6||abs(lateral)>alongside)){
      if(lateral>0)hi=min(hi,b.t-width)
      else lo=max(lo,b.t+width)
    }
    // Reserve space for an overlapping car until both axles have
    // cleared, including the short approach to side-by-side running.
    if(mind&&gap<10+max(0,closing)*.4&&gap> -rearRoom-1&&abs(lateral)>2.45){
      if(lateral>0)hi=min(hi,b.t-width)
      else lo=max(lo,b.t+width)
    }
    // Track a rapidly closing car in the mirrors before its front
    // wheels overlap. Hold an escape lane instead of cutting across
    // a rival who is already committed to the gap.
    if(mind&&gap<1&&gap> -max(13,8-closing*1.1)&&b.human&&ahead>c.v+1.4&&abs(lateral)<6){
      const side=abs(lateral)>.35?Math.sign(lateral):-c.lane
      if(side>0)hi=min(hi,b.t-width-.28)
      else lo=max(lo,b.t+width+.28)
    }
    if(gap<=0){
      // Cover the next corner before a rival pulls alongside. Once the
      // trailing car overlaps, the separation rules take precedence.
      if(gap< -8&&ahead>c.v+.25)pressure=max(pressure,1+gap/24)
      continue
    }
    if(abs(b.t-line)<width-.1){
      const blocked=b.hazard||b.d.out||ahead<4||c.v-ahead>17
      if(blocked&&gap<max(b.hazard===2?60:24,c.v*.95))avoid=true
      if(!launch&&!yellow&&now>=c.commitUntil&&gap<max(24,c.v*(.68+.48*risk))&&
          ahead<pace-(4.8-3.9*risk)&&ahead<c.v+.5+risk)pass=true
    }
    // In a diversion the car in front may already be offset a full car
    // width. Keep following it as it turns, even before our own turn-in.
    const following=yellow&&!b.human&&!b.d.out&&!b.pit&&b.lane===c.lane&&
      (ahead>=4||abs(lateral)<width)
    const converging=mind&&gap<max(13,c.v*.45)&&abs(ideal-b.t-drift)<width&&
      !(mind.move==='pass'&&abs(ideal-b.t)>width)
    if(!following&&!converging&&abs(lateral)>width-.1&&(!b.human||abs(lateral+drift)>width-.1))continue
    if(gap<9)canRoll=false
    const spacing=ahead<3?14:headway+(swinging?2.4:0)
    const room=gap-spacing-.14*c.v+(ahead>=3?launch*(spacing+.14*c.v-7.4):0)
    const braking=sqrt(ahead*ahead+2*brakingRate*max(0,room))
    // Roll into the throttle together. Waiting for the next car to
    // pull away first sends a braking wave down the starting rows.
    const surge=launch&&ahead>12?2.15*launch*clamp(room-closing,0,1):0
    target=min(target,min(braking,max(0,ahead+room*1.25))+surge)
  }
  // Never slow the whole field for a patch of oil on a distant shoulder.
  // Include every trap when a real obstruction forces a change of line.
  if(blocks&&mixedSeries&&blocks.every(b=>b.trap&&
    (b.left>max(c.t,ideal)+.75||b.right<min(c.t,ideal)-.75)))blocks=null
  if(blocks){
    c.mergeAt=c.s+25
    const route=diversion(c,blocks,lo,hi,line,target)
    detour=route.desired;target=route.target;back=route.back
  }else{
    lo=max(lo,-6.7);hi=min(hi,6.7)
  }
  if(pass&&!avoid){
    // Don't start a lunge at turn-in. A committed attacker will take
    // an inside opening later than an outside one on the same approach.
    const entry=at(c.s+max(12,c.v*.8))
    const inside=entry.k*c.lane<0
    if(abs(p.k)>.014||abs(entry.k)>.009+risk*(inside?.009:.004))pass=false
  }
  if(detour===null&&oppositeFree&&((!mind&&pass)||avoid)){
    c.lane*=-1
    c.commitUntil=now+1.55-.64*risk
  }
  const bend=clamp(at(c.s+14).k*130,-1.35,1.35)
  const cover=yellow?0:style.defend*pressure*clamp(at(c.s+40).k*250,-1,1)
  const apex=bend*(.55+.85*style.apex)+cover
  const merging=c.s<c.mergeAt
  const unblocked=merging?line:mind&&!avoid&&!walkers?ideal:c.lane*3.25+apex
  let desired=detour??(lo>hi?clamp(c.t,-6.7,6.7):clamp(unblocked,lo,hi))
  // Keep steering authority when working around slow-moving traffic.
  if(!blocks&&canRoll&&target<3&&abs(desired-c.t)>.2)target=3
  // Prefer passing behind a crossing runner. If boxed in, brake and
  // wait rather than squeezing past or swerving into a rival.
  if(runners)for(const path of runners){
    const {left,right,across,gap}=path
    const projected=c.t+.18*c.u*min(1,c.v/10)
    if(min(desired,projected)<right&&max(desired,projected)>left){
      const roomLeft=left>=lo&&(oppositeFree||c.lane<0||left>=0)
      const roomRight=right<=hi&&(oppositeFree||c.lane>0||right<=0)
      // A narrowing gap must not provoke a last-second change of side.
      const committed=gap<max(8,.45*c.v)
      const goLeft=!committed&&abs(across)>1?across>0:projected-left<right-projected-.3*c.lane
      if(goLeft?roomLeft:roomRight)desired=goLeft?min(left,desired):max(right,desired)
      else if(!committed&&(roomLeft||roomRight))desired=roomLeft?left:right
      else if(lo<=hi){
        const edge=goLeft?left:right
        desired=clamp(oppositeFree||detour!==null||c.lane*edge>0?edge:0,lo,hi)
      }
    }
    if(blocks?.some(b=>b.gap<gap+9&&desired>b.left&&desired<b.right))desired=detour
    const blocked=desired>left+.4&&desired<right-.4
    if(blocked||projected>left+.4&&projected<right-.4){
      const crawl=blocked?0:3
      target=min(target,max(crawl,sqrt(2*brakingRate*max(0,gap-7))))
    }
  }
  // Keep the leading tires clear of the Armco even at the narrowest
  // point of a street circuit and on the outside of the tri-oval.
  if(circuit==='monaco'||circuit==='talladega'){
    const look=c.s+max(12,c.v*.5)
    desired=clamp(desired,1.95-min(barrier(c.s,-1),barrier(look,-1)),
      min(barrier(c.s,1),barrier(look,1))-1.95)
  }
  const turn=clamp((desired-c.t)*(merging&&!blocks?.18:mind&&!walkers&&!avoid&&detour===null?.24:.35),-1,1)
  const accel=c.accel*(1-.085*save)
  const release=!c.stock&&now<c.mind.launch?.78:1
  const throttle=clamp((target-c.v)*.48,-1,(accel+launch*(1-accel))*release)
  const controls=recoveryControls(c,{turn,throttle},runners?null:back)
  // Let a rider with a loaded front tire relax the brake progressively.
  // Hold the avoidance line in traffic even if a fall is the alternative.
  if(c.kind==='bike'&&c.moto&&!controls.reverse&&!avoid&&!walkers&&!blocks&&!runners){
    const m=c.moto
    if(m.risk>.44+.25*style.attack||m.wobble>.2){
      controls.turn*=.78
      controls.throttle=clamp(controls.throttle,-.32,.48)
    }
  }
  if(c.kind==='tuner'&&spec.drive==='RWD'&&controls.throttle>0){
    const demand=abs(controls.turn)+min(1,abs(p.k)*c.v*c.v/16)
    // Smooth drivers roll onto power. Aggressive ones wait for more
    // yaw before lifting. Braking and obstacle avoidance still win.
    if(abs(c.slipAngle)>.14+.12*style.attack)controls.throttle*=.32
    else if(demand>.42)controls.throttle*=1-min(.56,(demand-.42)*spec.torque/620)*(1-.42*style.attack)
  }
  if(Drift.loose(c)){
    const safe=clearBend&&!avoid&&!walkers&&!blocks&&!runners&&!controls.reverse&&
      !c.backout&&!c.pit&&!c.walk&&!c.d.out&&abs(controls.turn)<.72
    if(Drift.plan(c,p,now,safe))controls.handbrake=true
  }
  return controls
}
// During a slide, velocity travels independently of the chassis. Project
// each axle's velocity onto its own tire direction, then limit the force
// each axle can generate by its vertical load and remaining traction.
const frontArm=1.78,rearArm=1.44,inertia=2.12 // distances in m, yaw inertia / mass in m²
function advanceSlide(c,dt,turn,throttle,grip,prevSpeed,p){
  const m=c.skating
  m.age+=dt
  const ratio=c.v/max(.01,prevSpeed)
  let vx=m.along*ratio,vy=c.u*ratio
  const co=cos(c.yaw),si=sin(c.yaw)
  const forward=vx*co+vy*si,across=vy*co-vx*si
  const speed=max(8,abs(forward))
  const slip=atan2(across,speed)
  // AI needs time to react, then steers into the slide. It cannot reset
  // its heading to its racing line while the rear wheels have broken loose.
  if(!c.human)turn=m.age<.22?0:clamp(slip*4.2-m.rate*.37,-1,1)
  c.steer+=(turn-c.steer)*(1-Math.exp(-dt*17))
  const steer=c.steer*clamp(10/speed,.14,.43)
  const suspension=c.d.suspension,tires=c.d.tires
  const frontGrip=1-.38*max(tires[0],tires[1])-.2*max(suspension[0],suspension[1])
  const rearGrip=1-.45*max(tires[2],tires[3])-.24*max(suspension[2],suspension[3])
  // Braking moves load onto the front axle. A powered rear axle also
  // spends part of its grip accelerating instead of arresting yaw.
  const frontLoad=rearArm/(frontArm+rearArm)+.11*max(0,-throttle)-.05*max(0,throttle)
  const capacity=grip*(13+.0032*forward*forward)*min(1,c.v/6)
  const fa=atan2(across+frontArm*m.rate,speed)-steer*Math.sign(forward)
  const ra=atan2(across-rearArm*m.rate,speed)
  const rearSlip=clamp((abs(ra)-.065)/.17,0,1)
  const front=-capacity*frontLoad*frontGrip*Math.tanh(11*fa)
  const rear=-capacity*(1-frontLoad)*rearGrip*Math.tanh(11*ra)*
    (1-.43*rearSlip-.12*abs(throttle))
  const restoring=(frontArm*front-rearArm*rear)/inertia
  m.rate=clamp(m.rate+dt*(restoring-m.rate*(.87+6*max(0,1-c.v/20))),-5.8,5.8)
  const dv=dt*(front+rear)
  vx-=si*dv;vy+=co*dv
  // Scrubbing sideways cannot create speed. Use the same track-space
  // projection as the driver, rotating the velocity frame on bends.
  const pace=hypot(vx,vy),cap=min(1,c.v/max(.01,pace))
  vx*=cap;vy*=cap
  c.s+=vx*dt/max(.45,1-c.t*at(c.s).k)
  c.t+=vy*dt
  const delta=angle(p.a-point(c.s).a)
  c.yaw=angle(c.yaw+dt*m.rate+delta)
  m.along=vx*cos(delta)-vy*sin(delta)
  c.u=vx*sin(delta)+vy*cos(delta)
  c.v=hypot(m.along,c.u)
  if(c.v<2||m.age>.16&&abs(m.rate)<.15&&abs(slip)<.047&&forward>0){
    c.skating=null
    if(c.human)c.u=c.v*sin(c.yaw)
  }
}
// Speeds in m/s. The short-wheelbase quad uses the Pocket ATV approach:
// lateral grip, rolling losses and drive torque are independent. A quick
// launch in a low gear cannot restore the cornering grip of a slick tire.
const RoadContact=(()=>{
  const prototype={length:2.5,width:1.075,offset:0}
  const rally={length:2.1,width:1,offset:0}
  const atv={length:1.11,width:.75,offset:0}
  const spec={
    prototype:{push:11.65,brake:21.2,base:1.04,air:.001105,top:97,mass:1.16,hull:prototype},
    rally:{push:11.2,brake:18.8,base:1.18,air:.00239,top:64,mass:1.39,hull:rally},
    atv:{push:9,brake:14.4,base:1.02,air:.00571,top:37,mass:.36,hull:atv}
  }
  const standard={push:12,brake:20,base:1.1,air:.00132,top:91,mass:1}
  const vehicle=c=>c.kind==='tuner'?Roster.tuner(c.tunerModel):spec[c.kind]||standard
  // Tire-limited launches give way to wheel power / speed. Model turbo
  // response on the car itself so lifting to change gear costs boost.
  function tunerDrive(c,t,dt,gas){
    if(t.spool){
      const load=clamp(gas,0,1)
      const prev=c.boostPressure||0
      c.boostPressure=prev+(load-prev)*(1-Math.exp(-dt/(load>prev?t.spool:.14)))
    }
    let band=1
    if(t.id==='s2000'||t.id==='integra'||t.id==='supra'){
      // The automatic uses the same gear speeds as the tachometer.
      // Let the clutch slip on takeoff. A good manual launch starts
      // in the power band immediately.
      let gear=c.trans?.gear||1
      if(!c.trans)while(gear<t.gears.length&&c.v>=t.gears[gear-1])gear++
      const rev=c.trans?.launch?1:c.trans?.rev??max(.49,c.v/t.gears[gear-1])
      band=t.id==='supra'?.92+.08*clamp((rev-.53)/.1,0,1):.72+.28*clamp((rev-.54)/.15,0,1)
    }
    const boost=t.spool?.71+.29*c.boostPressure:1
    return min(t.push,t.watts/max(1,c.v))*boost*band
  }
  const patch=(grip,power,brake,drag,slip)=>({grip,power,brake,drag,slip})
  const clean=patch(1,1,1,0,0)
  const rallyRoad={asphalt:patch(1.025,1,1,0,0),dirt:patch(.83,.83,.8,.032,.38),
    gravel:patch(.77,.78,.73,.047,.46),sand:patch(.58,.63,.59,.082,.58)}
  // Each column covers the entire racing width. Traps beyond the edge
  // still have much deeper, unpacked material than a graded gravel road.
  const surfaces={
    tuner:{asphalt:clean,dirt:patch(.68,.69,.68,.06,.44),gravel:patch(.6,.61,.59,.079,.55),sand:patch(.42,.47,.46,.13,.74)},
    formula:{asphalt:clean,dirt:patch(.55,.57,.58,.083,.62),gravel:patch(.5,.52,.51,.09,.72),sand:patch(.34,.39,.4,.157,.84)},
    stock:{asphalt:clean,dirt:patch(.74,.74,.71,.061,.45),gravel:patch(.69,.68,.65,.071,.51),sand:patch(.49,.52,.54,.117,.69)},
    prototype:{asphalt:patch(.96,1,1,0,0),dirt:patch(.5,.54,.53,.09,.66),gravel:patch(.46,.49,.48,.104,.78),sand:patch(.31,.35,.37,.164,.88)},
    rally:{asphalt:patch(1.025,1,1,0,0),dirt:patch(1.04,.99,.95,.009,.15),gravel:patch(.98,.96,.91,.014,.23),sand:patch(.78,.8,.76,.042,.4)},
    atv:{asphalt:patch(1.1,.94,1,.008,0),dirt:patch(1.18,1,1,0,.08),gravel:patch(1.08,.99,.94,.009,.16),sand:patch(.92,.96,.83,.035,.24)},
    bike:{asphalt:clean,dirt:patch(.63,.6,.58,.085,.56),gravel:patch(.56,.54,.51,.095,.68),sand:patch(.39,.4,.41,.148,.8)},
    chariot:{asphalt:clean,dirt:patch(1.08,1,1,0,.08),gravel:patch(.92,.96,.9,.014,.15),sand:patch(.78,.85,.8,.046,.26)}
  }
  function sample(c,name='asphalt'){
    if(c.kind==='pod'||c.z>0||c.jumpZ>0)return clean
    if(c.kind==='tuner'&&name!=='asphalt'&&Roster.tuner(c.tunerModel).drive==='AWD')return rallyRoad[name]||clean
    const set=c.kind==='rally'&&c.compound!=='rally'?rallyRoad:
      surfaces[c.kind]||(c.stock?surfaces.stock:surfaces.formula)
    return set[name]||clean
  }
  function jump(c,dt,p){
    if((circuit!=='mesa'&&!stageRace)||c.kind==='pod'||c.kind==='chariot')return
    const lip=trackJump(c.s)
    if(!lip)c.onLip=false
    if(!c.jumpZ){
      if(!lip||c.onLip||c.skating||c.reverse||c.v<12||cos(c.yaw)<.6||abs(c.t)>8.6)return
      c.onLip=true
      c.jumpV=min(10,c.v*cos(Drift.heading(c))*lip)
      c.jumpHeight=p.height
    }
    // Integrate altitude relative to the changing terrain below. Lower
    // sprung mass lets the quad carry a fast landing with less bottoming.
    c.jumpHeight+=dt*(c.jumpV-dt*9.25)
    c.jumpV-=18.5*dt
    c.jumpPitch=clamp(c.jumpV/max(12,c.v),-.35,.27)
    c.jumpZ=max(0,c.jumpHeight-p.height)
    if(!c.jumpZ){
      const rough=max(0,p.grade*c.v-c.jumpV-(c.kind==='atv'?9:c.kind==='rally'?7:4))
      c.jumpPitch=0
      c.impact=max(c.impact,min(.5,rough*.045))
      c.v*=1-min(.23,rough*.014)
      if(c===me)impactPulse=max(impactPulse,c.impact)
    }
  }
  return {sample,vehicle,jump,clean,tunerDrive}
})()

function drive(c,dt,turn,throttle,ability=false,command=null){
  if(c.moto&&(c.finished||c.walk||c.d.out||c.reverse||c.pit))Moto.clear(c)
  if(c.finished||c.walk||c.d.out||c.skating)Drift.clear(c)
  if(c.finished)return
  if(c.walk||c.d.out){
    if(c.trans)delete c.trans
    if(c.jumpZ)c.jumpZ=c.jumpPitch=0
  }
  if(c.walk){
    if(c.d.out)c.retired+=dt
    c.reverse=false;c.back=0
    if(c.rig?.runaway){
      Rig.runaway(c,dt)
      return Skid.step(c,dt,0,clock+retireTime)
    }
    c.pedal=c.v=c.u=c.steer=c.tireSlip=0
    return
  }
  const p=at(c.s),ai=!c.human
  if(c.d.out){
    if(c.reverse){
      c.slide??={along:-c.v*cos(c.yaw),spin:0}
      c.reverse=false;c.back=0
    }
    if(!c.retired){c.finishTime=clock;c.order=null;c.pit=null}
    c.retired+=dt
    if(c.slide){
      const slide=c.slide
      // A wreck scrubs speed against the road until it can be exited.
      const roll=c.breaks?.[0]?.roll&&Damage.roll(c)
      const landed=roll&&c.retired>=roll.land&&c.retired-dt<roll.land
      const roof=roll?.inverted&&c.retired>=roll.land
      const dragRate=roll&&roll.lift>.1?.13:roof?1.12+10.8/max(.001,c.v):.85+7.2/max(.001,c.v)
      const drag=landed?(roof?.54:.74):max(0,1-dt*dragRate)
      if(landed){
        c.d.floor=max(.65,c.d.floor)
        c.impact=max(.45,c.impact)
        if(c===me)impactPulse=max(.45,impactPulse)
      }
      slide.along*=drag;c.u*=drag;slide.spin*=drag
      c.s+=slide.along*dt
      c.yaw=angle(c.yaw+dt*slide.spin)
      c.t+=c.u*dt
      const side=c.t>0?1:-1,limit=barrier(c.s,side)-(c.stock||c.isKart||guestRig(c)||RoadContact.vehicle(c).hull?stockSpan(c,side):1.35)
      c.v=hypot(slide.along,c.u)
      if(c.stock||c.isKart)c.wallLock=max(0,c.wallLock-dt)
      if(abs(c.t)>limit){
        // A first crash can send a still-moving stock or kart wreck into
        // another wall. That hit can shear off its remaining structure.
        if(c.stock||c.isKart)wallContact(c,side,limit)
        else{c.t=side*limit;c.u=-side*abs(c.u)*.23;c.v=hypot(slide.along,c.u)}
      }
      return
    }
    c.v=max(0,c.v-dt*(15+c.v*.92))
    c.u*=1-dt*3
    c.s+=dt*c.v
    c.t=clamp(c.t+dt*c.u,1.5-barrier(c.s,-1),barrier(c.s,1)-1.5)
    c.yaw+=Math.sign(c.t||1)*dt*min(1.4,c.v*.042)
    Skid.step(c,dt,0,clock+retireTime)
    return
  }
  if(c.moto?.crash){
    // Consume shift edges while dismounted without applying a queued
    // shift on pickup. Anti-stall can return a stopped bike to first.
    if(!ai&&typeof Gearbox!=='undefined')Gearbox.step(c,dt,command,0,true)
    Damage.step(c,dt,0)
    Moto.slide(c,dt)
    Skid.step(c,dt,0,clock+retireTime)
    return
  }
  if(!c.skating&&ai&&!c.pit&&!c.order&&raceLaps>1){
    if(!stockOval())Racecraft.pitCall(c)
    // Recheck late for damage sustained on the approach.
    if(!c.order&&c.s>0&&canBox(c)&&wrap(c.s)>L+Pit.entry-20)c.order=Strategy.plan(c,raceLaps)
  }
  if(!ai&&canDriveIn(c))Pit.driveIn(c,cars)
  if(!ai&&command?.service===true)Pit.confirm(c,command)
  if(!c.skating&&(c.pit||c.order&&!c.engineOff&&!c.reverse)&&Pit.step(c,dt,cars,raceLaps,throttle,turn)){
    c.reverse=false;c.back=0
    Drift.clear(c)
    c.tireSlip=0;c.pedal=0
    c.surface='asphalt'
    if(c.trans)delete c.trans
    if(c.moto)Moto.clear(c)
    return
  }
  RoadContact.jump(c,dt,p)
  const airborne=c.jumpZ>0,hover=c.kind==='pod'
  c.surface=trackSurface(c.s)
  const spec=RoadContact.vehicle(c),surface=RoadContact.sample(c,c.surface)
  const hill=hillForces(c)
  let backUp=false,handbrake=!ai&&command?.handbrake===true
  if(ai&&c.skating){
    turn=0;throttle=0
  }else if(ai){
    const controls=traffic(c,p,Strategy.step(c,0,0).grip,hill)
    turn=controls.turn
    throttle=controls.throttle
    backUp=!!controls.reverse
    handbrake=!!controls.handbrake
  }
  // The ignition disconnects the engine, leaving brakes, steering, gravity
  // and collisions active. It never changes a mechanical fault or retirement.
  if(c.stock&&Speedway.neutral()&&!c.skating){
    // Keep steering and braking in the driver's hands. The yellow limiter
    // rolls out of the throttle before slowing to 100 mph across the field.
    const margin=Speedway.limit-c.v
    throttle=min(throttle,clamp(Speedway.resistance(c)/12+.5*margin,-.43,1))
  }
  if(raceActivities&&typeof Fleet!=='undefined')throttle=Fleet.limit(c,throttle)
  if(c.engineOff)throttle=min(0,throttle)
  c.handbrake=handbrake&&Drift.supports(c)&&!c.skating&&!airborne&&!c.reverse&&
    (!mixedSeries||command?.vehicleId==null||command.vehicleId===c.vehicleId)
  c.pedal=throttle
  const box=!ai&&typeof Gearbox!=='undefined'?Gearbox.step(c,dt,command,throttle):null
  const rubber=Strategy.step(c,airborne||hover||guestRig(c)&&!c.event?0:dt,throttle)
  const health=Damage.step(c,dt,throttle)
  if(c.event)health.power*=RaceEvents.power(c,dt,throttle)
  if(c.d.out){
    if(c.skating){c.slide={along:c.skating.along,spin:c.skating.rate};c.skating=null}
    return
  }
  c.wallLock=max(0,c.wallLock-dt)
  const off=circuit==='talladega'?c.t< -10.9:circuit==='indy'?c.t<-(p.halfWidth+1):abs(c.t)>(p.halfWidth??8.6)
  const grounded=!airborne&&!hover
  c.gravel=grounded&&gravel(c.s,c.t)
  c.gravelTime=c.gravel?c.gravelTime+dt:0
  const float=c.kind==='atv'?.32:c.kind==='rally'?.57:1
  const trap=c.gravel?clamp(c.v/32,.18,1)*float:0
  const loose=max(trap,surface.slip*min(1,c.v/24))
  const aero=c.kind==='prototype'&&c.surface==='asphalt'?.11*min(1,c.v/75):0
  let grip=health.grip*(hover?1:rubber.grip)*hill.load*(1-.8*trap)*(surface.grip+aero)
  if(c.slick>0&&grounded)grip*=.23
  if(airborne)grip=0
  const drag=grounded?surface.drag*c.v+(c.gravel?min(41,c.v*1.05)*float:
    off?c.v*.76*float:circuit==='talladega'&&c.t< -7.4?3.4:0):0
  const beat=mixedSeries&&typeof Ritmo!=='undefined'?Ritmo.gain(c,cars):1
  const power=airborne?0:health.power*surface.power*(box?.power??1)*beat
  const push=c.kind==='tuner'?RoadContact.tunerDrive(c,spec,dt,airborne||!power?0:throttle):spec.push
  const force=airborne?0:throttle>0?push*power*(1+(rubber.traction-1)*max(.12,1-c.v/50))*(1-.65*trap):
    spec.brake*health.braking*rubber.braking*hill.load*surface.brake*(1-.6*trap)
  const prevSpeed=c.v
  // Brake to zero, then hold as on the kart. Normal AI braking (e.g.
  // waiting for pit traffic) never requests backing. Keep v a magnitude
  // outside the steering integrator so damage, audio and the HUD agree.
  const backing=!c.handbrake&&!c.engineOff&&!c.skating&&health.power>0&&(ai?backUp:throttle<-.5)
  c.back=backing&&c.v<.2?(c.back||0)+dt:0
  if(c.skating)c.reverse=false
  if(!c.reverse&&c.back>.55){
    c.reverse=true
    c.u=c.v=c.steer=0
    c.boosting=false
    if(c.chaos)c.chaos.left=c.chaos.right=0
  }
  const reversing=c.reverse
  if(reversing){
    const team=c.kind==='chariot',bike=c.kind==='bike'
    const top=team?1.8:bike?2.6:5
    const push=backing?max(.1,-throttle)*(team?2.5:bike?3.4:6)*health.power*rubber.traction*(1-.7*loose):0
    const decel=backing?.65+min(1,health.drag):4+max(0,throttle)*12
    c.v=clamp(c.v+dt*(push-decel-hill.gravity),0,top)
    if(ai){
      // The path planner gives a desired direction across the track.
      // While reversing, the nose points away from that direction.
      const yaw=-turn*.52
      c.yaw+=clamp(yaw-c.yaw,-dt*c.v*.3,dt*c.v*.3)
      c.steer=turn;c.u=-c.v*sin(c.yaw)
      c.t+=c.u*dt
      c.s-=c.v*cos(c.yaw)*dt*clamp(1+c.t*p.k,.85,1.15)
    }else{
      c.v=-c.v
      advancePlayer(c,dt,turn,grip,loose,0,-prevSpeed)
      c.v=abs(c.v)
    }
    if(!c.v&&!backing){c.reverse=false;c.u=c.steer=0}
  }else if(guestRig(c)){
    const driveInput=airborne?0:throttle<0?throttle*surface.brake:throttle
    const control=ChaosDrive.step(c,dt,turn,driveInput,power,grip,ability)
    if(c.kind==='bike'){
      const gas=power>0?max(0,c.boosting?1:throttle)*min(1,box?.power??1):0
      Moto.balance(c,dt,turn,gas,max(0,-throttle),grip,control)
      if(c.moto?.crash){
        Moto.slide(c,dt)
        Skid.step(c,dt,0,clock+retireTime)
        return
      }
    }
    turn=control.turn
    grip=control.grip
    if(c.v>0)c.v=max(0,c.v+dt*(hill.gravity-health.drag-drag-(box?.drag||0)))
  }else if(c.v>0||throttle>0){
    // Once the car is sliding backwards the driven wheels scrub off
    // speed. Throttle cannot accelerate it in reverse or across its tires.
    const alignment=c.skating?(c.skating.along*cos(c.yaw)+c.u*sin(c.yaw))/max(.1,c.v):cos(c.slipAngle||0)
    const driveForce=force*throttle*(throttle>0?max(0,alignment):1)
    const resistance=c.stock?Speedway.resistance(c):spec.base+spec.air*c.v*c.v
    const compression=airborne?0:box?.drag||0
    // A locked rear axle scrubs speed even against full throttle. It
    // cannot double the normal braking force or engage reverse at rest.
    const locked=c.handbrake?min(driveForce,-spec.brake*.55*surface.brake):driveForce
    const scrub=airborne?0:Drift.scrub(c)
    const acceleration=locked-scrub+hill.gravity-resistance-health.drag-drag-compression+11*min(0,alignment)
    const cap=Number.isFinite(box?.limit)?max(c.v,box.limit):box?.power===0?max(c.v,spec.top):spec.top
    // The Viper's tall cruising sixth and other overdrive ratios do
    // not remove the road car's maximum speed or factory governor.
    c.v=clamp(c.v+dt*acceleration,0,c.kind==='tuner'?min(cap,spec.top):cap)
  }
  if(!reversing&&c.skating)advanceSlide(c,dt,turn,throttle,grip,prevSpeed,point(c.s))
  else if(!reversing&&ai){
    // AI steering describes a lane offset, so include the turn needed
    // to stay on the circuit itself when calculating rear slip.
    if(Drift.supports(c)&&(c.kind==='tuner'||Drift.loose(c)||c.driftMotion||c.handbrake)){
      const rate=steeringRate(c.v,grip,c)
      const wheel=clamp(p.k*c.v/max(.15,rate)+turn*.52,-1,1)
      Drift.steer(c,dt,wheel,rate)
    }
    const slide=c.slipAngle||0
    const lateral=turn*11*grip+health.pull-(off?c.t*.49:0)-
      c.v*sin(slide)*.22+(c.gravel||!Drift.supports(c)?loose*2*sin(clock*16):0)
    c.u+=(lateral-c.u)*min(1,dt*(1+5*grip))
    c.steer=turn
    c.yaw=clamp(c.u/(c.v+15),-.34,.34)+slide+loose*.13*sin(c.gravelTime*9)
    c.t+=c.u*dt*min(1,c.v/10)
    c.s+=c.v*dt*clamp(1+c.t*p.k,.85,1.15)
  }else if(!reversing){
    const effort=throttle>0?throttle*min(1,health.power*(box?.power??1)):throttle
    advancePlayer(c,dt,turn,grip,loose,airborne?0:health.pull,prevSpeed,effort)
  }
  // Present the leading edge to the wall. With the nose pointed at
  // the barrier, the wing reaches it well before the side of the tub.
  const side=c.t>0?1:-1
  const span=c.stock||guestRig(c)||spec.hull?stockSpan(c,side):max(1.35,2.78*abs(sin(c.yaw))+1.11*abs(cos(c.yaw)))
  // At Monaco and on the oval aprons the front wheel can meet the
  // normal wall limit before the centre reaches the painted entrance.
  const mouth=c.human&&side===Pit.side&&canDriveIn(c)&&
    wrap(c.s)>=L+Pit.open&&wrap(c.s)<L+Pit.limit
  const limit=mouth?max(Pit.apronEdge(c.s)+.95,barrier(c.s,side)-span):barrier(c.s,side)-span
  if(abs(c.t)>=limit)wallContact(c,side,limit)
  Skid.step(c,dt,throttle,clock+retireTime)
}
// CarArt spans 5.6 m wing to wing and up to 2.78 m at full steering lock.
// Use the same world pose as the renderer, including on the inside of bends.
const carHalfLength=2.88,carHalfWidth=1.43
const completeHull={length:carHalfLength,width:carHalfWidth,offset:0}
const stockHull={length:2.6,width:1.17,offset:0}
const teamHull={length:3.3,width:1.95,offset:0},podHull={length:3.05,width:1.68,offset:0}
function stockSpan(c,side){
  const h=contactHull(c),y=sin(c.yaw)
  return h.length*abs(y)+h.width*abs(cos(c.yaw))+h.offset*side*y
}
function contactHull(c){
  if(c.isPolice&&c.hull)return c.hull
  if(c.kind==='bike')return Bike.hull
  const hull=RoadContact.vehicle(c).hull
  if(hull)return hull
  if(c.isKart)return Kart.shape(c)
  if(c.kind==='chariot')return teamHull
  if(c.kind==='pod')return podHull
  const d=c.d,mask=d.broken
  if(c.stock){
    if(!mask&&!d.crush[0]&&!d.crush[1]&&!d.crush[4]&&!d.crush[5])return stockHull
    const f=mask&1?1.10:2.6-.90*max(d.crush[0],d.crush[1])
    const r=mask&8?1.06:2.6-.92*max(d.crush[4],d.crush[5])
    return {length:(f+r)*.5,width:(mask&9)===9?.91:1.17,offset:(f-r)*.5}
  }
  if(!mask&&d.front!==1&&d.rear!==1)return completeHull
  // A folded end no longer occupies the original wing's full reach.
  // Keep the surviving tires solid even when the structure folds shorter.
  const front=mask&1?1.16:d.front===1?2.65-.65*max(d.crush[0],d.crush[1]):carHalfLength
  const rear=mask&8?1.12:d.rear===1?2.77-.69*max(d.crush[4],d.crush[5]):carHalfLength
  const width=(mask&9)===9?((mask&22)===22?.79:1.11):carHalfWidth
  return {length:(front+rear)/2,width,offset:(front-rear)/2}
}
function footprint(c,h=contactHull(c)){
  const p=point(c.s,c.t),heading=p.a+c.yaw
  return {c,p,heading,x:cos(heading),y:sin(heading),h}
}
function moveFootprint(body,dx,dy,margin=1.35){
  const {c,p,heading}=body
  const slip=c.human?c.u-(c.reverse?-1:1)*c.v*sin(Drift.heading(c)):0
  if(c.isKart||guestRig(c)||RoadContact.vehicle(c).hull)margin=stockSpan(c,c.t>=0?1:-1)
  const motion=c.skating||c.slide
  // Race distance isn't world distance. Invert the road projection locally,
  // keeping unwrapped lap progress and the car's original world heading.
  for(let i=0;i<5;i++){
    const r=body.p,x=p.x+dx-r.x,y=p.y+dy-r.y
    if(abs(x)+abs(y)<1e-6)break
    const q=point(c.s+.05,c.t),ca=cos(r.a),sa=sin(r.a)
    const scale=((q.x-r.x)*ca+(q.y-r.y)*sa)/.05
    c.s+=clamp((x*ca+y*sa)/max(.1,scale),-5,5)
    c.t+=y*ca-x*sa
    body.p=point(c.s,c.t)
  }
  const t=clamp(c.t,margin-barrier(c.s,-1),barrier(c.s,1)-margin)
  if(t!==c.t){c.t=t;body.p=point(c.s,c.t)}
  c.yaw=angle(heading-body.p.a)
  if(motion){
    const delta=p.a-body.p.a,u=c.u
    c.u=u*cos(delta)+motion.along*sin(delta)
    motion.along=motion.along*cos(delta)-u*sin(delta)
  }else if(c.human&&!c.d.out)c.u=(c.reverse?-1:1)*c.v*sin(Drift.heading(c))+slip
}
function contactSpeed({c,p},nx,ny){
  const along=c.slide?.along??c.skating?.along??(c.reverse?-c.v*cos(c.yaw):c.human&&!c.d.out?c.v*cos(Drift.heading(c)):c.v)
  return (nx*cos(p.a)+ny*sin(p.a))*along+(ny*cos(p.a)-nx*sin(p.a))*c.u
}
// A pair of oncoming cars can close by two metres during one 90 Hz step.
// After penetration the shallowest axis may be sideways, even though the
// wings met first. Rewind their relative motion to the front plane and
// measure how much of the noses actually met. Keep side rubs on normal SAT.
function noseContact(a,b,dx,dy){
  if(a.x*b.x+a.y*b.y>-.76)return
  const length=hypot(a.x-b.x,a.y-b.y)
  const nx=(a.x-b.x)/length,ny=(a.y-b.y)/length
  const closing=contactSpeed(a,nx,ny)-contactSpeed(b,nx,ny)
  if(closing<=0)return
  const reach=(a.h.length+b.h.length)*(a.x*nx+a.y*ny)+
    (a.h.width+b.h.width)*abs(a.x*ny-a.y*nx)
  const distance=dx*nx+dy*ny
  if(distance<reach-closing/90-.52||distance<reach*.48)return
  const across=contactSpeed(a,-ny,nx)-contactSpeed(b,-ny,nx)
  const offset=abs(dy*nx-dx*ny+across*clamp((reach-distance)/closing,0,1/90))
  const fraction=clamp(1-offset/(a.h.width+b.h.width),0,1)
  if(fraction<=0)return
  // An offset corner still catches the suspension. A square impact loads
  // both rails. Preserve some forward motion on a slight wheel clip.
  const engagement=.32+.68*min(1,fraction/.65)
  return {nx,ny,speed:closing*engagement,frontal:fraction}
}
// A stock car can travel a metre in a single step. At a rear quarter or
// across a spun car, the shallowest axis after impact can have zero closing
// speed. Trace the overlapping hulls back to the first face they crossed.
function stockContact(a,b,dx,dy){
  const vx=contactSpeed(a,1,0)-contactSpeed(b,1,0)
  const vy=contactSpeed(a,0,1)-contactSpeed(b,0,1)
  if(vx*vx+vy*vy<14**2)return
  let time=1/90+.002,hit
  const reach=(o,x,y)=>o.h.length*abs(o.x*x+o.y*y)+o.h.width*abs(o.x*y-o.y*x)
  function inspect(x,y){
    const sign=x*dx+y*dy<0?-1:1,nx=sign*x,ny=sign*y
    const speed=vx*nx+vy*ny
    if(speed<=0)return
    const back=(reach(a,nx,ny)+reach(b,nx,ny)-nx*dx-ny*dy)/speed
    if(back>time)return
    time=back
    const offset=abs(nx*(dy+back*vy)-ny*(dx+back*vx))
    const width=reach(a,-ny,nx)+reach(b,-ny,nx)
    const overlap=clamp((width-offset)/width,0,1)
    // A glancing corner can tear away a wheel without absorbing the
    // same load as two squarely aligned bumpers.
    hit={nx,ny,speed:speed*(.34+.66*min(1,overlap/.5)),frontal:0}
  }
  inspect(a.x,a.y);inspect(-a.y,a.x)
  inspect(b.x,b.y);inspect(-b.y,b.x)
  return hit
}
function bump(body,nx,ny,dx,dy,speed,fresh,fixed,frontal=0,squeeze=false){
  const {c,p,x,y}=body
  const forward=x*nx+y*ny
  if(fresh){
    const zone=abs(forward)<.71?'side':forward>0?'front':'rear'
    const side=x*dy-y*dx>0?1:-1,severity=min(1,speed/(zone==='side'?21:34))
    // The two structures share the closing load. Opposing noses drive
    // deformation farther down the chassis than a same-direction bump.
    const load=speed*(.58+.24*min(1,frontal/.55))
    hit(c,zone,side,severity,load,0,frontal,x*dx+y*dy<0?-1:1)
    body.h=contactHull(c)
  }
  if(fixed||c.burst)return
  // A light kart can be pushed even when parked, including sideways
  // with the brakes on. Keep the impulse in the track frame as it spins.
  if(c.isKart&&fresh&&speed>1){
    const along=contactSpeed(body,cos(p.a),sin(p.a))
    if(c.d.out)c.slide??={along,spin:0}
    else c.skating??={along,rate:0,age:0}
    c.reverse=false
  }
  // Estimate the common contact patch halfway along the overlap.
  // Its signed distance perpendicular to the impulse is the moment arm.
  // A centered shove transfers momentum without adding angular velocity.
  const arm=clamp((dx*ny-dy*nx)*.5,-2.45,2.45)
  const response=c.d.level==='hardcore'?1:c.d.level==='medium'?.46:0
  // A side rub can develop into a hard squeeze after the first touch.
  // Only the initial contact rolls damage, and only one angular impulse
  // per pair is permitted during the separation passes of each step.
  const engaged=(fresh||squeeze)&&!frontal&&!c.d.out&&response&&c.v>14&&speed>1&&abs(arm)>(abs(forward)>.7?.62:.22)
  if(engaged||c.skating){
    const along=contactSpeed(body,cos(p.a),sin(p.a))
    const impulse=.56*speed/(1+.15*arm*arm)
    const next=along-impulse*(nx*cos(p.a)+ny*sin(p.a))
    c.u-=impulse*(ny*cos(p.a)-nx*sin(p.a))
    const rate=c.skating?.rate||0
    // The leading car's rear axle loses lateral support, while tires
    // behind a front contact can still stabilize the pursuing car.
    const rear=clamp(.5-(dx*x+dy*y)/5,0,1)
    const kick=engaged?arm*impulse/inertia*response*(.46+.54*rear)*clamp((c.v-12)/34,0,1):0
    Drift.clear(c)
    c.skating={along:next,rate:clamp(rate-kick,-5.8,5.8),age:c.skating?.age||0}
    c.v=hypot(next,c.u)
    return
  }
  const impulse=.56*speed
  c.u-=impulse*(ny*cos(p.a)-nx*sin(p.a))
  if(c.slide){
    c.slide.along-=impulse*(nx*cos(p.a)+ny*sin(p.a))
    c.v=hypot(c.slide.along,c.u)
  }else c.v=clamp(c.v-(c.reverse?-1:1)*impulse*forward,0,c.chaos?.motor?.top??(c.kind==='chariot'?27:max(c.v,RoadContact.vehicle(c).top)))
}
// Shared by vehicle pairs and drivers on the ground. The normal points
// from a toward b. Negative depth gives a separation on at least one axis.
function overlap(a,b,dx,dy){
  const dot=abs(a.x*b.x+a.y*b.y),cross=abs(a.x*b.y-a.y*b.x)
  let depth=Infinity,nx,ny
  for(const body of [a,b]){
    const {x,y,h}=body,other=body===a?b.h:a.h
    const length=h.length+other.length*dot+other.width*cross
    const width=h.width+other.width*dot+other.length*cross
    const f=x*dx+y*dy,r=x*dy-y*dx
    if(length-abs(f)<depth){
      depth=length-abs(f);nx=f<0?-x:x;ny=f<0?-y:y
    }
    if(width-abs(r)<depth){
      depth=width-abs(r);nx=r<0?y:-y;ny=r<0?-x:x
    }
  }
  return {depth,nx,ny}
}
function collide(){
  // Retired cars are still visible, so they remain solid. Revisit pairs
  // after a correction in case another car or a barrier blocked the push.
  // A high arc can clear another car. Break the contact latch during
  // that interval so landing back on the same car counts as a new hit.
  const field=mixedSeries&&typeof Combat!=='undefined'?Combat.field(cars):vehicles()
  const boxes=field.map(c=>c.finished||c.breaks?.[0]?.roll&&Damage.roll(c)?.lift>(c.isKart?.9:1.35)?null:footprint(c))
  for(let pass=0;pass<48;pass++){
    let changed=false
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j],service=j>=cars.length&&(field[j].isMedic||field[j].isPolice)
      const kart=j>=cars.length&&(!service||field[i].isKart)
      const key=service?field[j].id*1048576+field[i].id:kart?Kart.pairKey(field[i],field[j]):i*cars.length+j
      if(!a||!b){
        if(!pass&&contacts.size)contacts.delete(key)
        continue
      }
      if(a.c.pit&&b.c.pit||a.c.burst||b.c.burst)continue
      const dx=b.p.x-a.p.x+b.h.offset*b.x-a.h.offset*a.x
      const dy=b.p.y-a.p.y+b.h.offset*b.y-a.h.offset*a.y
      // At Suzuka a car on the bridge can be directly above a car
      // leaving Degner. Its two-dimensional footprint is on another deck.
      if(dx*dx+dy*dy>64||abs(a.p.height-b.p.height)>3||abs((a.c.jumpZ||0)-(b.c.jumpZ||0))>1.45||kart&&Kart.clearAbove(a.c,b.c)){
        if(!pass&&contacts.size)contacts.delete(key)
        continue
      }
      const {depth,nx,ny}=overlap(a,b,dx,dy)
      if(!pass&&depth<-.45)contacts.delete(key)
      if(depth<=0)continue
      const closing=max(0,contactSpeed(a,nx,ny)-contactSpeed(b,nx,ny))
      const fresh=!contacts.has(key)
      const fixedA=a.c.parked||a.c.walk&&!a.c.rig?.runaway||a.c.pit||!a.c.isKart&&a.c.d.out&&a.c.v===0
      const fixedB=b.c.parked||b.c.walk&&!b.c.rig?.runaway||b.c.pit||!b.c.isKart&&b.c.d.out&&b.c.v===0
      // A straight, low closing speed bump can push a drafting partner.
      // A quarter-panel hit, stopped car or oblique push uses full contact.
      const tandem=!kart&&a.c.stock&&b.c.stock&&closing<5.5&&a.c.v>30&&b.c.v>30&&!fixedA&&!fixedB&&
        !a.c.skating&&!b.c.skating&&!a.c.d.out&&!b.c.d.out&&a.x*b.x+a.y*b.y>.997&&
        abs(a.x*nx+a.y*ny)>.98&&abs(a.x*dy-a.y*dx)<.68
      const strike=fresh&&(noseContact(a,b,dx,dy)||(a.c.stock||b.c.stock||kart||a.c.kind||b.c.kind)&&stockContact(a,b,dx,dy))
      const axis=strike||{nx,ny,speed:closing,frontal:0}
      const squeeze=!pass&&!fresh&&!a.c.skating&&!b.c.skating&&closing>2.5&&abs(a.x*nx+a.y*ny)<.4&&abs(b.x*nx+b.y*ny)<.4
      // In a mixed pair the kart has about 29% of the effective mass.
      // Apportion impulse, structural load and displacement consistently.
      const mixed=kart&&!a.c.isKart&&(!b.c.fleet||b.c.fleet==='bicycle')
      const lightFirst=kart&&service&&(!a.c.fleet||a.c.fleet==='bicycle')
      if(fresh&&b.c.isPolice&&axis.speed>4)Police.contact(b.c,a.c,axis.speed,nx,ny,cars)
      if(!service&&fresh&&!tandem&&typeof Temper!=='undefined')Temper.contact(a.c,b.c,axis.speed)
      // A pilot can bounce off their own parked car without damaging
      // or retiring it. Other drivers still have normal race contacts.
      // A horse team absorbs most of a mixed hit. Keep a moving cart
      // light even after the driver has fallen off.
      const teamA=a.c.kind==='chariot',teamB=b.c.kind==='chariot'
      const uneven=teamA!==teamB&&!kart
      // Allocate the impulse by relative mass. Keep established cart and
      // kart pairings, which already account for their lighter structures.
      const massA=a.c.chaos?.motor?.mass??RoadContact.vehicle(a.c).mass,massB=b.c.chaos?.motor?.mass??RoadContact.vehicle(b.c).mass
      const loadA=uneven?(teamA?1.58:.42):mixed?.45:lightFirst?1.55:2*massB/(massA+massB)
      const loadB=2-loadA
      // Credit only a moving driver's first hit. A parked or previously
      // wrecked chassis cannot earn a point for being struck from behind.
      const credit=mixedSeries&&fresh&&!tandem&&typeof Feats!=='undefined'
      const outA=a.c.d.out,outB=b.c.d.out
      const ramA=credit&&!fixedA&&!outA&&contactSpeed(a,nx,ny)>5
      const ramB=credit&&!fixedB&&!outB&&contactSpeed(b,nx,ny)<-5
      if(!a.c.pit&&!a.c.hull&&!(b.c.comet&&a.c.id===b.c.ownerId))bump(a,axis.nx,axis.ny,dx,dy,axis.speed*loadA,fresh&&!tandem,fixedA,axis.frontal,squeeze)
      if(!b.c.pit&&!b.c.hull)bump(b,-axis.nx,-axis.ny,-dx,-dy,axis.speed*loadB,fresh&&!tandem,fixedB,axis.frontal,squeeze)
      if(ramA&&!b.c.isPolice)Feats.impact(a.c,b.c,outB)
      if(ramB&&!a.c.isPolice)Feats.impact(b.c,a.c,outA)
      if(fresh&&(teamA||teamB))ChaosDrive.contact(a.c,b.c,nx,ny)
      contacts.add(key)
      if(fixedA&&fixedB)continue
      // A following car yields the lost distance in a rear-end hit.
      // Otherwise share the correction, including head-on collisions.
      const fa=a.x*nx+a.y*ny,fb=b.x*nx+b.y*ny
      let share=loadA/2
      if(!pass&&fa>.71&&fb>.71)share=1
      if(!pass&&fa<-.71&&fb<-.71)share=0
      if(uneven||mixed||lightFirst)share=loadA/2
      if(fixedA&&!fixedB)share=0
      if(fixedB&&!fixedA)share=1
      // Over-relax on repeat passes to free a queue against a wall.
      const push=depth*(pass?1.45:1)+.012
      if(share)moveFootprint(a,-nx*push*share,-ny*push*share)
      if(share<1)moveFootprint(b,nx*push*(1-share),ny*push*(1-share))
      changed=true
    }
    if(!changed)break
  }
}

function score(c){
  // Through traffic can defer a stop to the following lap. Let a driver's
  // request carry over, but don't send AI in for a stale tire strategy.
  if(c.order&&c.s>(raceLaps-(c.human?0:1))*L+Pit.open)c.order=null
  if(c.finished||c.walk||c.d.out||c.moto?.crash||c.s<(c.completed+1)*L)return
  // Some pit boxes are beyond the timing stripe. On the final pass the
  // committed stop must count in full, whichever side the bay is on.
  if(c.completed+1===raceLaps&&c.pit&&!c.pit.served)return
  const now=clock+retireTime
  c.lastLap=now-c.lapStart
  c.bestLap=c.bestLap?min(c.lastLap,c.bestLap):c.lastLap
  c.lapStart=now
  if(++c.completed===raceLaps){
    Drift.clear(c)
    c.place=1+cars.filter(b=>b.finished&&!b.d.out).length
    c.finishTime=now;c.finished=true;c.pit=null;c.order=null
  }
}

function invalidateLap(reason){
  if(!timed.started)return
  timed.lapDirty||=reason
  timed.dirty||=reason
}
function startFlyingLap(now){
  timed.started=true
  timed.start=timed.lapStart=me.lapStart=now
  timed.splits=[]
  timed.dirty=timed.lapDirty=''
  Damage.init(me,'medium',me.d.random)
  // Restore the same hardware and energy for each flying lap without
  // changing the speed, bank or turbine spool carried across the stripe.
  if(guestRig(me)){
    if(me.rig)Rig.init(me)
    if(me.kind==='chariot')ChaosDrive.init(me,false)
    else {me.energy=1;me.winded=false;me.cooldown=0}
  }
  me.wallLock=0
  Strategy.fit(me,me.kind==='rally'?'rally':'medium')
}
function scoreTimed(previous,dt){
  if(me.finished||me.d.out)return
  // Match the HUD's apron and track limit warnings, including Monaco's
  // changing street width. A crossing outside the limits spoils both laps.
  const width=at(me.s).halfWidth??8.6
  const off=circuit==='talladega'?me.t< -7.4:circuit==='indy'?me.t<-(width+1):abs(me.t)>width
  if(off)invalidateLap('Track limits')
  if(me.moto?.crash)invalidateLap('Rider down')

  // Keep the target in unwrapped race distance so reversing over a split
  // cannot count it twice. Interpolate within the 90 Hz simulation tick.
  const flying=timed.mode==='hotlap',sector=timed.splits.length+1
  const line=timed.started?(flying?me.completed*L:0)+sector*L/3:0
  if(previous>=line||me.s<line)return
  const now=clock-dt*(me.s-line)/(me.s-previous)
  if(!timed.started){
    startFlyingLap(now)
    if(off)invalidateLap('Track limits')
    if(me.moto?.crash)invalidateLap('Rider down')
    return
  }
  const ms=Math.round((now-timed.start)*1000)
  timed.splits.push(ms)
  if(sector%3)return

  me.lastLap=now-timed.lapStart
  timed.last={ms:Math.round(me.lastLap*1000),valid:!timed.lapDirty,reason:timed.lapDirty}
  if(timed.last.valid)me.bestLap=me.bestLap?min(me.lastLap,me.bestLap):me.lastLap
  me.completed++
  timed.lapStart=me.lapStart=now
  if(flying||me.completed===raceLaps){
    timed.result={ms,valid:!timed.dirty,reason:timed.dirty,splits:timed.splits}
    if(flying){
      startFlyingLap(now)
      if(off)invalidateLap('Track limits')
      if(me.moto?.crash)invalidateLap('Rider down')
    }else{
      me.finishTime=now
      me.finished=true
      Drift.clear(me)
    }
  }else{
    // Trials have no pit stops, even on three laps of the Nordschleife.
    // Refresh the rubber, retaining damage and any earlier invalidation.
    Strategy.fit(me,me.kind==='rally'?'rally':'medium')
    timed.lapDirty=off?'Track limits':''
  }
}
// Special stages share the normal car, terrain and damage solver. Each
// crew has its own road, so there is no drafting, contact or pit entry.
function stageTick(dt,turn,throttle,inputs,local){
  clock+=dt
  impactPulse=max(0,impactPulse-dt*2)
  let finished=false
  for(const c of cars){
    if(c.finished)continue
    c.impact=max(0,c.impact-dt*2)
    const input=inputs?inputs[c.slot]:local,before=c.s
    if(input?.disconnected)c.d.out='Disconnected'
    if(!c.d.out)drive(c,dt,input?.turn??turn,input?.throttle??throttle,false,input)
    if(c.d.out){
      c.finished=true;c.finishTime=clock;c.retired=dt
      c.v=c.u=0;Drift.clear(c)
      continue
    }
    if(c.s< -5){
      Object.assign(c,{s:0,t:0,v:0,u:0,yaw:0,steer:0,reverse:false,back:0,skating:null})
      Drift.clear(c)
    }
    // Interpolate crossings within the physics tick. Backing over a
    // split never overwrites it, even when both crews finish together.
    while(c.stageSplits.length<3&&c.s>before){
      const line=L*(c.stageSplits.length+1)/3
      if(c.s<line)break
      const elapsed=clock-dt*clamp((c.s-line)/(c.s-before),0,1)
      c.stageSplits.push(max(1,Math.round(elapsed*1000)))
      if(c.stageSplits.length===3){
        c.s=L;c.completed=1;c.finishTime=c.stageSplits[2]/1000
        c.finished=finished=true;c.v=c.u=0;Drift.clear(c)
      }
    }
  }
  if(finished){
    const results=cars.filter(c=>c.finished&&!c.d.out)
    for(const c of results)c.place=1+results.filter(other=>other.finishTime<c.finishTime).length
  }
  particlesStep(dt)
  if(!inputs&&me.finished)return me.d.out?'retired':'done'
}
function simulate(dt,turn,throttle,inputs=null,local=null){
  // An input sent before a handoff must never stop the new engine or
  // operate the other driver's car. A disconnected seat is always retired.
  if(mixedSeries){
    let inputsCopy
    if(inputs)for(const c of cars)if(c.human){
      const cmd=inputs[c.slot]
      if(cmd&&!cmd.disconnected&&cmd.vehicleId!=null&&cmd.vehicleId!==c.vehicleId){
        if(!inputsCopy){inputsCopy=inputs.slice();inputs=inputsCopy}
        inputs[c.slot]={turn:0,throttle:0,engineOff:c.engineOff}
      }
    }
    for(const c of cars)if(c.human)c.resisting=!!(inputs?inputs[c.slot]:local)?.steal
  }
  // The ignition works even while the grid is waiting for lights out.
  if(inputs)for(const c of cars)if(c.human&&!c.d.out){
    if(mixedSeries&&c.walk)continue
    c.engineOff=!!c.walk||!c.pit&&inputs[c.slot]?.engineOff===true
  }
  count-=dt
  if(count>0){
    if(stockSeries&&!timed)Speedway.parade(dt)
    if(typeof Gearbox!=='undefined')for(const c of cars)if(c.human){
      const cmd=inputs?inputs[c.slot]:local
      Gearbox.step(c,dt,cmd,cmd?.throttle??throttle,true)
    }
    return
  }
  if(stageRace)return stageTick(dt,turn,throttle,inputs,local)
  const previous=me.s
  if(timed&&timed.mode!=='hotlap')timed.started=true
  if(!me.d.out||inputs)clock+=dt
  if(stockSeries&&!timed)Speedway.prepare(dt)
  if(typeof RaceEvents!=='undefined')RaceEvents.step(cars,dt)
  if(mixedSeries)for(const c of cars)if(c.stock)Speedway.air(c)
  impactPulse=max(0,impactPulse-dt*2)
  for(const c of cars){
    c.impact=max(0,c.impact-dt*2)
    const input=c.human&&inputs?.[c.slot]
    if(input){
      if(input.disconnected){c.role=null;c.kart=null;c.midway=null;if(!c.walk?.hit)c.walk=null}
      if(input.disconnected&&!c.finished&&!c.d.out){
        c.d.out='Disconnected';c.pit=c.order=null;c.finished=true
        continue
      }
      const request=!input.service&&Strategy.available(c,input.box)
      if(!request)c.orderLock=false
      if(c.pit)c.orderLock=true
      c.order=request&&!c.orderLock&&canBox(c)?{box:input.box,repair:input.repair}:null
      drive(c,dt,input.turn,input.throttle,input.boost,input)
    }else drive(c,dt,turn,throttle,c===me&&local?.boost,c===me?local:null)
  }
  if(!timed){
    for(const c of cars)if(c.stowedKart||c.stowedComet||c.stowedFleet)Kart.reserves(c,dt)
    for(const c of cars)if(c.kart)Kart.step(c,dt,!c.human?c.outing?.drive||{}:inputs?inputs[c.slot]||{}:{turn,throttle,boost:!!local?.boost,jet:local?.jet,pitchAxis:local?.pitchAxis})
    collide()
    if(typeof Freeride!=='undefined')Freeride.collide(cars)
    for(const c of cars)if(c.kart)Kart.finishStep(c,cars,dt)
  }
  // The parked car keeps its own lap position, collision body and damage.
  // A driver on foot never scores laps, even by crossing the timing line.
  for(const c of cars)if(c.human&&!timed){
    const command=inputs?inputs[c.slot]:local
    const action=command?.action
    if(!c.finished&&action&&Number.isSafeInteger(command.actionSeq)&&command.actionSeq>(c.actionSeq??-1)){
      if(action==='ritmo'&&mixedSeries&&typeof Ritmo!=='undefined'){
        c.actionSeq=command.actionSeq
        Ritmo.call(c,cars)
      }else if(typeof Roles!=='undefined'&&Roles.actions.includes(action)){
        c.actionSeq=command.actionSeq
        if(raceActivities||!['pitCrew','marshal'].includes(action))Roles.act(c,action,cars)
      }else if(raceActivities&&typeof Fleet!=='undefined'&&Fleet.actions.includes(action)){
        c.actionSeq=command.actionSeq
        if(Fleet.allowed(action)){
          if(!c.walk&&c.d.out&&action!=='fleetUse'&&Foot.canExit(c))Foot.startOnFoot(c,cars)
          Fleet.act(c,action,cars)
          if(c.walk?.kart&&c.kart?.fleet)c.role=null
        }
      }
    }
    if(!raceActivities){
      // A physical ejection still has to settle, even with actions disabled.
      if(c.walk?.hit)Foot.step(c,dt,{},cars)
      continue
    }
    if(!c.finished&&(c.walk||command?.action)){
      const wasHit=c.walk?.hit
      const event=Foot.step(c,dt,command||{},cars)
      if(!wasHit&&c.walk?.hit){
        if(!c.d.out){c.d.out='Driver hit';c.finishTime=clock}
        if(c===me)impactPulse=.45
      }else if(event==='rehit'&&c===me)impactPulse=max(impactPulse,.12+.28*abs(c.walk.roll))
    }
    if(!c.walk&&c.crew){
      for(const key of ['dashWait','flagWait'])c.crew[key]=max(0,(c.crew[key]||0)-dt)
    }
    if(c.helmet)Helmet.step(c,dt,cars)
  }
  if(!timed)for(const c of cars)if(c.walk?.hail||c.walk?.ride!=null)TrackCrew.travel(c,cars)
  if(!timed&&typeof Rockets!=='undefined')Rockets.step(cars,dt)
  if(mixedSeries&&typeof Combat!=='undefined')Combat.step(cars,dt,inputs,local)
  if(mixedSeries&&typeof Ritmo!=='undefined')Ritmo.step(cars)
  if(!timed&&(mixedSeries||me.kind==='bike'||me.kind==='atv')&&typeof Bike!=='undefined')Bike.after(cars,dt)
  if((mixedSeries||me.rig)&&typeof Rig!=='undefined')Rig.after(cars,dt)
  if(mixedSeries&&typeof Police!=='undefined')Police.step(cars,dt,inputs,local)
  if(!timed&&typeof Rescue!=='undefined')Rescue.step(cars,dt,inputs)
  if(mixedSeries&&typeof Football!=='undefined')Football.step(cars,dt)
  if(!timed&&typeof Recovery!=='undefined')Recovery.step(cars,dt)
  if(raceActivities&&typeof Fleet!=='undefined')Fleet.step(cars,dt)
  if(raceActivities&&typeof Stunts!=='undefined')Stunts.step(cars,dt)
  if(!timed&&typeof Roles!=='undefined')Roles.step(cars,dt)
  if(raceActivities&&typeof Temper!=='undefined')Temper.step(cars,dt)
  if(!timed&&typeof Jam!=='undefined')Jam.step(cars,dt,inputs,local)
  if(!timed&&typeof Midway!=='undefined')Midway.step(cars,dt)
  particlesStep(dt)
  if(timed)scoreTimed(previous,dt)
  else for(const c of cars)score(c)
  if(mixedSeries&&typeof Feats!=='undefined')Feats.step(cars,dt)
  Flags.step(vehicles(),clock+retireTime,L)
  if(inputs)return
  if(me.d.out){retireTime+=dt;return}
  if(me.finished)return 'done'
}

// Each room runs its own instance of these same physics and strategy rules.
// Only input and pit requests cross the network from each player.
function onlineRace(options){
  reset(options.level,Math.random,{...options,online:true})
  const drivers=cars.filter(c=>c.human)
  function done(c){
    if(c.finished)return true
    if(!c.d.out)return false
    // With no AI left running, give a wrecked driver time to climb out.
    // Keep the session alive while anyone is playing or helping on foot.
    if(raceActivities&&c.human&&c.walk&&!c.rescue?.absent)return false
    if(options.noAI&&!c.rescue?.absent)return c.retired>=30
    return c.retired>=3.2
  }
  const quant=n=>Math.round(n*1000)/1000
  const damage=d=>({broken:d.broken,front:d.front,rear:d.rear,body:d.body,frontSide:d.frontSide,rearSide:d.rearSide,bodySide:d.bodySide,
             tires:d.tires.slice(),suspension:d.suspension.slice(),crush:d.crush.map(quant),floor:d.floor,leak:d.leak,heat:quant(d.heat),engine:quant(d.engine),drive:quant(d.drive),electric:quant(d.electric),
             fire:d.fire,blast:d.blast,out:d.out,cut:d.cut,
             ...(d.hookStart!=null?{hookStart:d.hookStart}:{}),...(d.cleared?{cleared:true}:{})})
  return {
    step(dt,inputs){simulate(dt,0,0,inputs)},
    ended(){
      // A retired driver can remain with the wreck until the field finishes.
      return drivers.every(c=>c.finished)||cars.every(done)
    },
    snapshot(){
      const grid=cars.map(c=>{
        const {id,s,t,v,u,yaw,steer,compound,gravel,completed,lastLap,bestLap,stops,finished,retired,finishTime,order,d,pit}=c
        const w=c.walk,h=c.helmet
        const driver=c.human||w||mixedSeries?{
          ...(c.human||mixedSeries?{
            recovery:typeof Recovery!=='undefined'?Recovery.snapshot(c):null,
            rockets:typeof Rockets!=='undefined'?Rockets.snapshot(c):null
          }:{}),
          ...(typeof Roles!=='undefined'&&c.human?{role:Roles.snapshot(c)}:{}),
          actionSeq:c.actionSeq??0,helmetThrown:!!c.helmetThrown,
          kart:c.kart?Kart.snapshot(c.kart,quant,damage):null,
          midway:c.midway?Midway.snapshot(c):null,
          crew:c.crew?{points:c.crew.points,runs:c.crew.runs,assists:c.crew.assists,
            hits:c.crew.hits,flags:c.crew.flags,best:c.crew.best,photos:c.crew.photos,sprint:c.crew.sprint,...(c.crew.kartBest?{kartBest:c.crew.kartBest}:{})}:null,
          walk:w?{...(typeof Stunts!=='undefined'?Stunts.snapshot(w,quant):{}),s:quant(w.s),t:quant(w.t),yaw:quant(w.yaw),z:quant(w.z),speed:quant(w.speed),
            stride:quant(w.stride),jump:quant(w.jump||0),safe:!!w.safe,hit:!!w.hit,
            ...(c.outing?{outing:true}:{}),
            ...(w.theft?{theft:{...w.theft,age:quant(w.theft.age),resist:quant(w.theft.resist)}}:{}),
            ...(w.reply?{reply:quant(w.reply)}:{}),
            ...(w.shield?{shield:quant(w.shield)}:{}),
            ...(w.trauma?{trauma:true}:{}),...(w.hit&&w.motion?{tumbling:true}:{}),
            ...(w.hit||w.gust?{fall:quant(w.fall),roll:quant(w.roll),
              ...(w.gust?{gust:{...w.gust,age:quant(w.gust.age)}}:{rehits:w.rehits}),
              tip:quant(w.tip),twist:quant(w.twist),
              ...(w.bones?{bones:w.bones}:{}),
              ...(w.gear?.length?{gear:ScatterGear.snapshot(w,quant)}:{})}:{}),
            ...(w.post&&!w.hit?{
              ...(typeof Jam!=='undefined'?Jam.snapshot(w):{}),
              post:{s:quant(w.post.s),t:quant(w.post.t),bell:quant(w.post.bell)},
              dash:quant(w.dash),dashWait:quant(w.dashWait),flag:quant(w.flag),flagWait:quant(w.flagWait),
              returning:quant(w.returning),kit:w.kit,work:quant(w.work),elapsed:quant(w.elapsed||0),
              ...(c.stowedKart?{spareWait:quant(Kart.remaining(c.stowedKart))}:{}),
              notice:w.notice,ttl:quant(w.ttl),ride:w.ride,hail:w.hail,camera:w.camera,kart:!!w.kart,
              flash:quant(w.flash),shutter:quant(w.shutter),scoot:w.scoot,
              ...(w.scoot?{spin:quant(w.spin),horn:quant(w.horn),hornWait:quant(w.hornWait),
                line:quant(w.line),startT:quant(w.startT),toyTime:quant(w.toyTime),toyDistance:quant(w.toyDistance)}:{})}:{}),
            thrown:!!w.thrown,throwTime:quant(w.throwTime??.5)}:null,
          helmet:h?{safe:h.safe,ready:Helmet.ready(h),s:quant(h.s),t:quant(h.t),z:quant(h.z),angle:quant(h.angle),age:quant(h.age),spin:quant(h.spin)}:null
        }:{}
        return {id,...driver,
          ...(stageRace?{stageSplits:c.stageSplits.slice()}:{}),
          ...(c.kind==='bike'?{moto:Moto.snapshot(c)}:{}),
          ...(c.trans?Gearbox.snapshot(c):{}),
          ...(c.handbrake?{handbrake:true}:{}),
          ...(abs(c.slipAngle||0)>.001?{slipAngle:quant(c.slipAngle)}:{}),
          ...(c.jumpZ?{jumpZ:quant(c.jumpZ),jumpPitch:quant(c.jumpPitch)}:{}),
          ...(mixedSeries&&id===0&&typeof Football!=='undefined'?{football:Football.snapshot(cars)}:{}),
          ...(mixedSeries&&id===0?{ritmo:c.ritmo?{...c.ritmo}:null}:{}),
          ...(c.event?{event:RaceEvents.snapshot(c)}:{}),
          ...(mixedSeries&&typeof Feats!=='undefined'?Feats.snapshot(c):{}),
          ...((mixedSeries||c.rig)&&typeof Rig!=='undefined'?{rig:Rig.snapshot(c)}:{}),
          ...(mixedSeries&&c.law?{law:Police.snapshot(c)}:{}),
          ...(mixedSeries&&c.combat?{combat:Combat.snapshot(c)}:{}),
          ...(mixedSeries||c.kind==='pod'?{podModel:c.podModel??null}:{}),
          ...(mixedSeries||c.kind==='tuner'?{tunerModel:c.tunerModel??null}:{}),
          ...(c.kind?{kind:c.kind,...(mixedSeries&&typeof Theft!=='undefined'?Theft.snapshot(c):{}),
            ...(guestRig(c)?ChaosDrive.snapshot(c):{})}:{}),
          ...(c.human?{}:{temper:typeof Temper!=='undefined'?Temper.snapshot(c):null,walk:driver.walk??null}),
          rescue:typeof Rescue!=='undefined'?Rescue.snapshot(c):null,...(c.stock?{stock:true,tow:c.tow,pushed:c.pushed}:{}),sliding:!!c.skating,breaks:c.breaks,hazard:c.hazard||0,engineOff:c.engineOff,s:quant(s),t:quant(t),v:quant(v),u:quant(u),yaw:quant(yaw),steer:quant(steer),
          reverse:!!c.reverse,pedal:quant(c.pedal||0),compound,gravel,completed,lastLap,bestLap,stops,finished,retired:quant(retired),
          finishTime,order,place:position(c),impact:quant(c.impact),wear:c.wear.map(quant),
          pit:pit?{line:pit.line,stop:pit.stop,manual:!!pit.manual,confirmed:!!pit.confirmed,...(pit.served?{served:true}:{}),...(pit.assisted?{assisted:true}:{}),phase:pit.phase,box:pit.box,repair:pit.repair,remaining:quant(pit.remaining||0)}:null,
          d:damage(d)}
      })
      return {clock:quant(clock),count:quant(count),startDuration,cars:grid,
        caution:caution?{phase:caution.phase,remaining:quant(caution.remaining)}:null}
    }
  }
}
