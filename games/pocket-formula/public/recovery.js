'use strict'

// A call works even in an empty field. The medical car is a track service,
// independent of the starting grid, finishing order and pit strategy.
const Recovery=(()=>{
  const distance=(a,b)=>TrackCrew.distance(a,b)
  const bearing=(a,b)=>atan2(b.t-a.t,roadGap(b,a))
  const reach=2.35
  const state=c=>c.recovery??={truck:null,by:null,progress:0}
  const participant=c=>c?.human||c?.kind&&(c.outing||c.walk?.outing||mixedSeries&&c.walk?.hit)||
    mixedSeries&&c?.footballPlayer
  const down=c=>participant(c)&&c.walk?.hit&&!c.finished&&!c.rescue?.absent
  const tumbling=c=>!!(c?.walk?.motion||c?.walk?.tumbling)
  const carried=c=>c.recovery?.truck?.stage==='carry'
  const extras=cars=>mixedSeries&&typeof Football!=='undefined'?Football.patients(cars):[]
  // Race IDs index the grid. Pickup runners have independent, sparse IDs.
  function patients(cars){
    const bench=extras(cars)
    return bench.length?cars.concat(bench):cars
  }
  const find=(cars,id)=>cars[id]||extras(cars).find(b=>b.id===id)
  // A fallen driver or pickup player gets one staggered call per fall.
  // Use the same action as a human. Leave manual calls uncapped and avoid
  // sending a convoy into the next pile-up while two NPC crews are busy.
  function canCall(c,cars,dt){
    if(!mixedSeries||!raceActivities||c.human||!down(c)||c.walk.motion||c.temper?.fallen&&!c.walk.trauma||
      c.recovery?.truck||c.recovery?.by!=null||c.recovery?.queued)return false
    const w=c.walk
    w.callWait??=.18+.08*(c.id%7)
    if((w.callWait-=dt)>0)return false
    w.callWait=.45+.04*(c.id%5)
    let busy=0
    for(const b of cars)if(!b.human&&b.recovery?.truck)busy++
    for(const b of extras(cars))if(b.recovery?.truck)busy++
    return busy<2
  }
  const able=c=>participant(c)&&c.walk?.post&&!c.walk.hit&&!c.walk.kart&&!c.walk.safe&&!c.walk.jump&&
    !c.walk.scoot&&!c.walk.kit&&c.walk.ride==null&&!c.finished&&!c.rescue?.absent
  // The caller supplies no patient ID. Pick the nearest serious incident
  // still waiting for help, including pickup players outside the grid.
  function witness(c,cars){
    if(!mixedSeries||!able(c)||Rescue.busy(c)||c.walk.instrument||c.walk.camera||
      c.walk.gust||c.walk.chute||c.walk.theft)return
    let best,range=30
    for(const b of patients(cars)){
      if(!b.walk?.trauma||!down(b)||b.recovery?.truck||b.recovery?.queued||b.recovery?.by!=null)continue
      const d=distance(c.walk,b.walk)
      if(d<range){range=d;best=b}
    }
    return best
  }
  function nearest(c,cars,ambulance=false){
    let best,range=Infinity
    if(!c.walk)return
    const from=ambulance&&c.walk.kart?c.kart:c.walk
    for(const b of patients(cars)){
      if(b===c||!down(b)||carried(b)||b.recovery?.by!=null&&b.recovery.by!==c.id)continue
      if(ambulance&&(tumbling(b)||b.recovery?.by!=null))continue
      const d=distance(from,b.walk)
      if(d<range){range=d;best=b}
    }
    return best
  }
  function inReach(c,cars){
    if(!able(c)||Rescue.busy(c)||c.walk.instrument)return false
    const b=nearest(c,cars)
    return !!b&&distance(c.walk,b.walk)<=reach
  }
  function assist(c,b){
    if(!able(c)||!down(b)||carried(b)||distance(c.walk,b.walk)>reach)return false
    const r=state(b)
    if(r.by!=null)return false
    c.rescue.reviving=b.id
    r.by=c.id
    r.progress=0
    c.walk.ttl=c.walk.speed=0
    c.walk.yaw=bearing(c.walk,b.walk)
    return true
  }
  function release(b,cars){
    const r=b.recovery,c=cars[r.by]
    if(c?.rescue?.reviving===b.id)c.rescue.reviving=null
    r.by=null;r.progress=0
  }
  function interrupt(c,cars){
    const b=find(cars,c.rescue?.reviving)
    if(b?.recovery?.by===c.id)release(b,cars)
    c.rescue.reviving=null
  }

  // Cache the service vehicles once per tick for the traffic planner.
  let field=null,active=[]
  function vehicles(cars){return cars===field?active:[]}
  function dispatch(c,cars){
    if(!down(c))return
    const r=state(c)
    if(r.truck){
      if(r.truck.stage==='wreck'){r.queued=true;return}
      if(r.truck.stage==='return'){
        r.truck.goal=null
        stage(r.truck,'walk')
      }else if(r.truck.stage==='leave')r.queued=true
      return
    }
    const w=c.walk,side=w.t<0?-1:1
    let best,cost=Infinity
    // Park a few metres short and off the racing line. Pick the other
    // shoulder or brake earlier if the nearest one is full of wrecks.
    const obstacles=Kart.field(cars).concat(vehicles(cars).map(v=>
      v.stage==='drive'?{s:v.stop,t:v.t,v:0}:v))
    for(const dir of [side,-side])for(const offset of [5,9,14,20]){
      const stop=w.s-offset
      let lane=11
      for(let x=stop-34;x<=stop+3;x++)lane=min(lane,Foot.wall(x,dir)-1.65)
      const t=dir*lane
      let score=hypot(offset,w.t-t)+(r.avoid===dir?12:0)
      for(const b of obstacles){
        if(b.finished||b.park||b.z>1.6||abs(b.t-t)>3.4)continue
        const ds=roadGap(b,{s:stop})
        if(ds>6||ds< -38)continue
        score+=abs(ds)<5.7?90:b.v<2?22:2
      }
      if(score<cost){cost=score;best={stop,t,dir}}
    }
    const {stop,t,dir}=best
    r.truck={s:stop-34,t,dir,stop,v:15,u:0,yaw:0,stock:true,d:{out:null},
      stage:'drive',medic:null,time:0}
    if(mixedSeries){
      const v=r.truck
      Object.assign(v,{id:100+c.id,isMedic:true,stretcher:!!w.trauma,number:'+',color:'#007c78',accent:'#dfff52',
        lane:t,steer:0,impact:0,retired:0,wallLock:0,damage:0,slick:0,parked:false})
      Damage.init(v,c.d.level,c.d.random)
    }
    if(field!==cars){field=cars;active=[]}
    active.push(r.truck)
  }
  function stage(v,next){
    v.stage=next;v.time=0
    // A parked ambulance has its handbrake on but can still take damage.
    if(v.isMedic)v.parked=next!=='drive'&&next!=='leave'
    else v.d.out=next==='drive'||next==='leave'?null:'Rescue'
  }
  function door(v){
    return {s:v.s,t:v.t-v.dir*1.58}
  }
  // Plan a short shoulder-to-patient path at dismount and on return.
  // A second impact can move the patient far enough to need a new path.
  function route(from,to,cars,span=0){
    const ds=roadGap(to,from),dt=to.t-from.t
    const parked=Kart.field(cars).filter(b=>!b.finished&&b.v<2&&abs(roadGap(b,from))<abs(ds)+9)
    if(!parked.length)return []
    const clear=(s,t)=>{
      if(abs(t)>Foot.wall(s,t<0?-1:1)-.45)return false
      for(const b of parked){
        const x=(s-from.s)-roadGap(b,from),y=t-b.t
        if(abs(x)>4+span||abs(y)>4)continue
        const h=contactHull(b),a=cos(b.yaw),u=sin(b.yaw)
        if(abs(x*a+y*u-h.offset)<h.length+.27+span*abs(a)&&
          abs(y*a-x*u)<h.width+.27+span*abs(u))return false
      }
      return true
    }
    // Use a direct walk when there is room. Only search for a detour
    // when parked vehicles obstruct the line to the patient.
    function visible(x,y,tx,ty){
      const count=Math.ceil(3*hypot(tx-x,ty-y))
      for(let i=1;i<=count;i++){
        if(!clear(from.s+x+(tx-x)*i/count,from.t+y+(ty-y)*i/count))return false
      }
      return true
    }
    if(visible(0,0,ds,dt))return []
    // Bounded local grid search, never in the racing AI loop.
    const q=[{x:0,y:0}],seen=new Set([0])
    let best=q[0],gap=hypot(ds,dt)
    for(let i=0;i<q.length&&i<1800&&gap>1.1;i++){
      const p=q[i]
      for(const [x,y] of [[p.x+1,p.y],[p.x-1,p.y],[p.x,p.y+1],[p.x,p.y-1]]){
        const key=x*256+y
        if(seen.has(key)||x<min(0,ds)-5||x>max(0,ds)+5||y<min(0,dt)-5||y>max(0,dt)+5)continue
        seen.add(key)
        if(!clear(from.s+x,from.t+y))continue
        const n={x,y,prev:p},d=hypot(ds-x,dt-y)
        q.push(n)
        if(d<gap){gap=d;best=n}
      }
    }
    const path=[]
    // Skip visible corners so clear diagonals don't turn into zigzags.
    for(let n=best;n.prev;){
      path.push({s:from.s+n.x,t:from.t+n.y})
      let p=n.prev
      while(p.prev&&visible(p.prev.x,p.prev.y,n.x,n.y))p=p.prev
      n=p
    }
    return path
  }
  const half=1.29
  function approach(v,to,cars,dt,radius){
    const m=v.bed||v.medic
    if(!v.goal||distance(v.goal,to)>1.3){
      v.goal={s:to.s,t:to.t}
      v.path=route(m,to,cars,v.bed?half:0)
    }
    if(distance(m,to)<=radius){m.speed=0;m.yaw=bearing(m,to);return true}
    while(v.path.length&&distance(m,v.path.at(-1))<.18)v.path.pop()
    const target=v.path.at(-1)||to
    const pace=v.stage==='carry'?4.3:5.7
    const a=bearing(m,target),step=min(distance(m,target),dt*pace)
    m.s+=step*cos(a);m.t+=step*sin(a)
    m.yaw=a;m.stride=(m.stride+step*2.2)%(2*PI);m.speed=pace
    return false
  }
  // Turn the rigid litter across the road on the crossing. Square it up
  // alongside the truck and guardrail to avoid clipping the far bearer.
  function pair(v){
    v.bed={...v.medic}
    v.partner={z:0}
    v.goal=null
    positionCrew(v)
  }
  function positionCrew(v){
    const b=v.bed
    const room=Foot.wall(b.s,b.t<0?-1:1)-abs(b.t)
    const axis=b.axis=Math.sign(b.t-v.t)*clamp((abs(b.t-v.t)-1.8)*.34,0,1.18)*clamp((room-.6)/1.45,0,1)
    const x=half*cos(axis),y=half*sin(axis)
    Object.assign(v.medic,{s:b.s-x,t:b.t-y,yaw:axis,speed:b.speed,stride:b.stride})
    Object.assign(v.partner,{s:b.s+x,t:b.t+y,yaw:axis+PI,speed:b.speed,stride:-b.stride})
  }
  function landing(v,w,cars){
    // A free shoulder in front of the truck keeps the patient close to
    // their car. Avoid both the original casualty spot and nearby wrecks.
    for(const offset of [8.3,5.2,-8,11,-5]){
      const s=v.s+offset,side=v.dir
      const t=side*min(abs(v.t)+.55,Foot.wall(s,side)-1.3)
      if(distance(w,{s,t})>2&&[-half,0,half].every(ds=>
        abs(t)<Foot.wall(s+ds,side)-.55&&!Foot.contact(s+ds,t,cars)))return {s,t}
    }
    return door(v)
  }
  function lift(c,v,cars){
    const w=c.walk
    // Release the dynamic rig. The patient is now strapped to the bed,
    // and a later interruption can start a new fall at its actual position.
    delete w.rig
    delete w.bones
    w.touching?.clear()
    w.yaw=v.bed.axis;w.twist=PI
    v.drop=landing(v,w,cars)
    v.trip=max(.01,distance(v.bed,v.drop))
    v.unload=0
    v.goal=null
    stage(v,'carry')
  }
  function carry(c,v,cars,dt){
    const b=v.bed,w=c.walk,r=c.recovery
    if(v.time>.38&&approach(v,v.drop,cars,dt,.09))v.unload+=dt
    w.s=b.s;w.t=b.t
    w.z=.7*min(1,v.time/.38,max(0,1-v.unload/.32))
    r.progress=v.unload?min(1,.92+v.unload*.25):
      max(r.progress,.5+.42*(1-distance(b,v.drop)/v.trip))
  }
  // The truck has the same stock-car hull, tires, suspension and engine
  // as the racers. Direct arcade hits also wear through a finite reserve
  // so even a Basic room can lose its rescue crew.
  function hurt(v,power,owner){
    if(!v?.isMedic||power<=0||v.d.blast)return
    const before=v.d.out
    const source=owner?.walk||owner||v
    const side=source.t>v.t?1:-1,zone=roadGap(source,v)<0?'rear':'front'
    hit(v,zone,side,min(1,power*1.7),power*61)
    v.damage=min(1,v.damage+power)
    if(v.damage>=1){
      v.d.fire=v.d.blast=true
      v.d.out='Engine explosion'
      v.d.engine=v.d.body=1
      v.retired=0
    }
    if(typeof Feats!=='undefined')Feats.impact(owner,v,before)
  }
  // Keep the crew member out of grid scoring. Their collision response,
  // joint simulation and ground contact still use the runner's code.
  const runner=(v,m)=>({id:v.id,walk:m,d:{out:'Medic down'}})
  function hurtMedic(v,power,owner,m=v?.medic){
    if(!v?.isMedic||!m||m.hit||power<=0)return
    m.injury=min(1,(m.injury||0)+power*3)
    m.flashHit=.25
    if(m.injury>=1)Foot.knock(runner(v,m),field,owner?.walk||owner||v)
  }
  function service(c,v,cars,dt){
    const r=c.recovery,m=v.medic,d=v.d
    v.impact=max(0,v.impact-2*dt)
    for(const e of d.events)scatter(v,e.type,e.side,e.index,e.zone)
    d.events.length=0
    for(const m of [v.medic,v.partner])if(m){
      if(!m.hit){
        if(m.flashHit)m.flashHit=max(0,m.flashHit-dt)
        const body=Foot.contact(m.s,m.t,cars)
        if(body&&body!=='blocked')Foot.fall(runner(v,m),body,cars,dt)
        else if(d.blast&&distance(m,v)<4.5)hurtMedic(v,1,v,m)
      }
      if(m.hit)Foot.step(runner(v,m),dt,{},cars)
    }
    if(v.stage==='carry'){
      const body=Foot.contact(c.walk.s,c.walk.t,cars)
      if(body&&body!=='blocked')hurtMedic(v,1,body.c)
    }
    if(d.out||m?.hit||v.partner?.hit){
      if(v.stage!=='wreck'){
        if(v.stage==='carry')c.walk.z=0
        v.bed=null
        stage(v,'wreck')
        if(r.by==null)r.progress=0
        r.queued=!!down(c)
        r.avoid=v.dir
        v.goal=null
      }
      if(d.out)drive(v,dt,0,0)
      if(v.partner){
        // A surviving partner stays with their injured colleague.
        m.speed=v.partner.speed=0
      }else if(m&&!m.hit&&approach(v,door(v),cars,dt,.32))v.medic=null
      if(v.time>=5){
        // A replacement uses the same service ID. Do not inherit any
        // contacts latched by the previous crew on its final tick.
        for(const key of contacts)if(Math.floor(key/1048576)===v.id||key%1048576===v.id)contacts.delete(key)
        r.truck=null
      }
      return true
    }
    if(v.parked)return false
    const grip=Damage.step(v,dt,.75)
    v.cap=max(4,17*grip.power*grip.grip)
    if(v.skating){
      const speed=v.v
      v.v=max(0,speed-7*dt)
      advanceSlide(v,dt,0,-.6,grip.grip,speed,at(v.s))
      if(v.v<2)v.skating=null
    }else{
      const drift=v.slick?Math.sign(v.u||-v.dir)*2.8:clamp((v.lane-v.t)*1.5,-2.4,2.4)
      v.u+=(drift-v.u)*min(1,dt*6)
      v.t+=v.u*dt
      v.yaw=angle(v.yaw*(1-min(1,dt*6))+.35*v.u*dt)
    }
    const side=v.t>0?1:-1,edge=Foot.wall(v.s,side)-stockSpan(v,side)
    if(abs(v.t)>edge){v.t=side*edge;v.u=0}
    return !!v.skating
  }
  // Recheck the approach after dispatch. A new wreck can settle in the
  // designated parking bay while the crew is still driving toward it.
  function brakeForWreck(v,cars){
    for(const b of Kart.field(cars)){
      if(b.finished||b.park||b.z>1.6||b.v>2||abs(b.t-v.t)>5)continue
      const gap=roadGap(b,v)
      if(gap<=0||gap>v.stop-v.s+6)continue
      const h=contactHull(b),si=abs(sin(b.yaw)),co=abs(cos(b.yaw))
      if(abs(b.t-v.t)>1.6+h.width*co+h.length*si)continue
      v.stop=max(v.s,min(v.stop,v.s+gap-3.3-h.length*co-h.width*si))
    }
  }
  function withdraw(v){
    if(v.stage==='wreck')return
    v.goal=null
    stage(v,v.medic?'return':'leave')
  }
  function respond(c,cars,dt){
    const r=c.recovery,v=r.truck,w=c.walk
    v.time+=dt
    if(v.isMedic&&service(c,v,cars,dt))return
    if(!down(c)&&v.stage!=='leave'&&v.stage!=='return'){
      if(w&&v.stage==='carry')w.z=0
      withdraw(v)
    }
    // Escalate the same request if a second hit worsens the injury.
    if(v.isMedic&&w?.trauma&&!v.stretcher){
      v.stretcher=true
      if(v.medic)pair(v)
    }
    switch(v.stage){
      case 'drive': {
        brakeForWreck(v,cars)
        const remaining=max(0,v.stop-v.s)
        v.v=min(15,v.cap??15,sqrt(12*remaining))
        v.s+=v.v*dt
        if(remaining<.03){v.s=max(v.s,v.stop);v.v=v.u=v.yaw=0;stage(v,'park')}
        break
      }
      case 'park':
        if(v.time>.55){
          v.medic={...door(v),yaw:0,speed:0,stride:0,z:0}
          if(v.stretcher)pair(v)
          stage(v,'walk')
        }
        break
      case 'walk':
        if(approach(v,w,cars,dt,v.bed?.12:1.12))stage(v,'aid')
        break
      case 'aid':
        if(distance(v.bed||v.medic,w)>(v.bed?.29:1.55)){
          v.goal=null;stage(v,'walk')
          if(r.by==null)r.progress=0
        }else if(r.by==null){
          r.progress=w.motion?0:min(1,r.progress+dt/2.25)
          if(v.bed&&r.progress>=.5)lift(c,v,cars)
        }
        break
      case 'carry':
        carry(c,v,cars,dt)
        break
      case 'return':
        if(approach(v,door(v),cars,dt,.32)){
          v.medic=v.partner=v.bed=null
          stage(v,'leave')
        }
        break
      case 'leave':
        v.v=min(v.cap??17,v.v+dt*6)
        v.s+=dt*v.v
        v.t=v.dir*min(abs(v.t),Foot.wall(v.s,v.dir)-1.4)
        if(v.time>4.5)r.truck=null
    }
    if(v.bed){
      positionCrew(v)
      if(v.stage==='carry')w.yaw=v.bed.axis
    }
  }
  function revive(c,cars){
    const r=c.recovery,w=c.walk,helper=cars[r.by]
    if(helper){
      TrackCrew.award(helper,6,'Revived #'+c.number)
      if(typeof Feats!=='undefined')Feats.rescue(helper,c)
    }
    release(c,cars)
    r.queued=false
    // Merge inboard before passing the drop-off. The three-second
    // protection can expire while the crew walks back to the truck.
    if(carried(c))r.truck.lane=r.truck.t-r.truck.dir*2.3
    if(r.truck)withdraw(r.truck)
    // Drop the old rig, contact latches and loose props together. Keep
    // the post, crew score, loose helmet and the car's actual condition.
    c.walk={s:w.s,t:w.t,yaw:w.yaw,speed:0,stride:0,z:0,safe:false,hit:false,
      jump:0,thrown:w.thrown,shield:3}
    if(c.footballPlayer){
      c.d.out=''
      return
    }
    TrackCrew.start(c,cars)
    c.walk.post=w.post||(c.temper?.phase&&!c.human?null:c.walk.post)
    if(c.d.out==='Driver hit'){
      c.d.out='';c.retired=c.finishTime=0
      c.engineOff=true
      if(c===me&&retireTime){clock+=retireTime;retireTime=0}
    }
    const who=helper?'#'+helper.number:r.truck?.stretcher?'Paramedics':'Medic'
    TrackCrew.tell(c.walk,who+' got you up · 3 s '+(mixedSeries?'shield or until you fire':'protection'),3)
  }
  // An occupied ambulance can complete the same recovery at close
  // range. Leave active hands-on care to the original helper.
  function ambulance(c,b,cars){
    if(!c.walk?.kart||c.kart?.fleet!=='ambulance'||!Kart.stopped(c.kart)||!down(b)||
      carried(b)||b.walk.motion||b.recovery?.by!=null||distance(c.kart,b.walk)>6)return false
    state(b).by=c.id
    revive(b,cars)
    return true
  }
  function step(cars,dt){
    field=cars
    const bench=extras(cars)
    // A dismounted rider normally remounts after a timeout. With a serious
    // injury they wait for help. Pickup players have no driving tick.
    for(const c of bench)if(c.walk?.hit)Foot.step(c,dt,{},cars)
    active.length=0
    for(const c of bench.length?cars.concat(bench):cars){
      if(c.temper?.fallen&&c.walk?.trauma&&mixedSeries)c.temper.fallen=0
      const r=c.recovery
      if(!r)continue
      if(r.by!=null){
        const helper=cars[r.by]
        if(!down(c)||!able(helper)||helper.rescue?.reviving!==c.id||distance(c.walk,helper.walk)>reach)
          release(c,cars)
        else{
          helper.walk.yaw=bearing(helper.walk,c.walk)
          r.progress=c.walk.motion?0:min(1,r.progress+dt/1.5)
        }
      }
      if(r.truck)respond(c,cars,dt)
      if(r.progress===1&&down(c))revive(c,cars)
      if(!r.truck&&r.queued&&down(c)){
        r.queued=false
        dispatch(c,cars)
      }else if(r.truck)active.push(r.truck)
      else if(r.by==null)c.recovery=null
    }
  }
  function snapshot(c){
    const r=c.recovery
    if(!r)return null
    const q=n=>Math.round(n*1000)/1000
    const v=r.truck
    const person=m=>m?{s:q(m.s),t:q(m.t),yaw:q(m.yaw),speed:m.speed,stride:q(m.stride),z:q(m.z),
      ...(m.flashHit?{flashHit:q(m.flashHit)}:{}),
      ...(m.hit?{hit:true,roll:q(m.roll),fall:q(m.fall),tip:q(m.tip),twist:q(m.twist),bones:m.bones}:{}),
      ...(m.injury?{injury:q(m.injury)}:{})}:null
    return {by:r.by,queued:!!r.queued,progress:q(r.progress),truck:v?{s:q(v.s),t:q(v.t),v:q(v.v),yaw:v.yaw,
      ...(v.isMedic?{isMedic:true,id:v.id,stock:true,color:v.color,accent:v.accent,number:v.number,
        impact:q(v.impact),retired:q(v.retired),damage:q(v.damage),slick:q(v.slick),breaks:v.breaks,
        d:{out:v.d.out,engine:q(v.d.engine),body:q(v.d.body),fire:v.d.fire,blast:v.d.blast,
          tires:v.d.tires.slice(),suspension:v.d.suspension.slice(),broken:v.d.broken,crush:v.d.crush.map(q),
          floor:v.d.floor,leak:v.d.leak,drive:v.d.drive}}:{}),
      stage:v.stage,time:q(v.time),dir:v.dir,medic:person(v.medic),
      ...(v.stretcher?{stretcher:true,partner:person(v.partner)}:{})}:null}
  }
  return {route,witness,patients,find,down,tumbling,nearest,inReach,reach,assist,ambulance,interrupt,dispatch,canCall,step,snapshot,vehicles,hurt,hurtMedic,extras}
})()
