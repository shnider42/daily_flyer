'use strict'

// A job belongs to the retired driver. No role transfers steering, lap
// credit, vehicle ownership or authority to order another driver's pit stop.
const Roles=(()=>{
  const jobs=['marshal','pitCrew','commentator']
  const actions=[...jobs,'offDuty','rolePrev','roleNext','roleUse']
  const restricted=()=>!raceActivities||raceRules==='competitive'
  const racing=c=>c&&!c.finished&&!c.d.out
  const eligible=c=>!!c.d.out&&!c.finished&&!c.rescue?.absent&&c.d.out!=='Disconnected'&&!timed
  const free=w=>w?.post&&!w.hit&&!w.gust&&!w.jump&&!w.kart&&w.ride==null&&!w.theft&&!w.invasion&&!w.chute

  function first(cars,pit){
    // Prefer a human teammate, then the car furthest up the road.
    let lead=null
    for(const b of cars)if(racing(b)){
      if(!lead||(pit&&!!b.human!==!!lead.human?b.human:b.s>lead.s))lead=b
    }
    return lead?.id??-1
  }
  function cycle(role,cars,delta){
    for(let n=1;n<cars.length;n++){
      const id=(role.target+delta*n+cars.length)%cars.length
      if(racing(cars[id])){
        if(role.prepared)delete role.call
        role.target=id
        role.prepared=false
        return
      }
    }
  }
  function incoming(w,cars){
    let next=null,seconds=Infinity
    for(const b of cars)if(racing(b)&&!b.pit&&!b.walk&&b.v>5){
      const metres=roadGap(w,b)
      if(metres>0&&metres<330&&metres/b.v<seconds){
        next=b
        seconds=metres/b.v
      }
    }
    if(next)return {car:next,seconds}
  }

  // Keep the radio vocabulary on the host. A client can only pick another
  // driver or request a call. Spotter reports go to the selected car alone.
  function report(b,cars,spotter=false){
    const id='#'+b.number
    if(b.pit)return id+(b.pit.phase==='service'?' is in the box':' is on pit road')
    if(b.walk)return id+' has stopped on track'
    if(b.d.fire)return id+' is on fire!'
    if(b.hazard)return 'Yellow at '+id+' · Slow traffic'
    let rival=null,gap=Infinity
    for(const other of cars){
      if(other===b||!racing(other)||other.pit||other.walk)continue
      const d=roadGap(other,b)
      if(Math.abs(d)<Math.abs(gap)){rival=other;gap=d}
    }
    if(rival&&Math.abs(gap)<(spotter?260:60)){
      const metres=Math.round(Math.abs(gap))
      if(metres<4)return id+' and #'+rival.number+' side by side!'
      return '#'+rival.number+' is '+metres+' m '+(gap>0?'ahead of ':'behind ')+id
    }
    const place=position(b)
    return id+(place===1?' leads':' holds P'+place)+' · Lap '+lapOf(b)+' · '+Math.round(b.v*3.6)+' km/h'
  }
  function call(c,text,personal){
    c.role.call={text,to:personal?.id??null}
    c.radioWait=10
  }
  function canPrep(b){
    return b.pit?b.pit.phase!=='exit'&&!b.pit.served&&!b.pit.assisted:canBox(b)
  }
  function use(c,cars){
    const r=c.role
    if(r.kind==='marshal'){
      if(free(c.walk))TrackCrew.act(c,'flag',0,{},cars)
      return
    }
    const b=cars[r.target]
    if(!racing(b)||restricted()||c.radioWait>0)return
    const pit=r.kind==='pitCrew'
    if(pit&&!r.prepared&&canPrep(b)&&!cars.some(a=>a.role?.target===b.id&&a.role.prepared)){
      r.prepared=true
      call(c,'#'+b.number+' · Crew ready for your next stop',b)
    }else{
      // One public call at a time, even if several drivers take the mic.
      if(!pit&&cars.some(a=>a.role?.call?.to===null))return
      call(c,report(b,cars,pit),pit?b:null)
    }
  }
  function act(c,action,cars){
    if(action==='offDuty'){
      c.role=null
      return
    }
    if(!eligible(c))return
    if(jobs.includes(action)){
      if(c.role?.kind===action)return
      if(restricted()&&action!=='commentator')return
      // Watching must never stand an injured rider up, cancel a rescue,
      // or remove the body that the approaching field is avoiding.
      const injured=action==='commentator'&&c.walk?.hit
      if(!injured&&(c.walk&&!free(c.walk)||typeof Rescue!=='undefined'&&Rescue.busy(c)))return
      if(action==='marshal'){
        if(!c.walk&&(!Foot.canExit(c)||!Foot.startOnFoot(c,cars)))return
        c.role={kind:action}
        TrackCrew.tell(c.walk,'Marshal · Wave yellow to slow traffic')
      }else{
        if(c.walk&&!injured)TrackCrew.leave(c)
        c.role={kind:action,target:first(cars,action==='pitCrew')}
      }
      return
    }
    if(!c.role)return
    if(action==='roleUse')use(c,cars)
    else if(c.role.kind!=='marshal'&&(action==='rolePrev'||action==='roleNext')){
      cycle(c.role,cars,action==='roleNext'?1:-1)
    }
  }

  function assist(c,b){
    if(!c.role.prepared)return
    if(!canPrep(b)){
      c.role.prepared=false
      return
    }
    const p=b.pit
    if(p?.phase!=='service'||p.remaining<=.1)return
    // One extra crew member per stop. Pit.step still owns the service,
    // release check, pit limiter, repairs and any queue for this stall.
    const saved=Math.min(p.remaining-.1,b.stock?1.5:.8)
    p.remaining-=saved
    p.assisted=true
    c.role.prepared=false
    c.role.assists=(c.role.assists||0)+1
    const crew=TrackCrew.scorecard(c)
    crew.assists++
    crew.points+=3
    call(c,'#'+b.number+' · Crew saved '+saved.toFixed(1)+'s',b)
  }

  // Only a few volunteers leave a quiet shoulder. Stagger decisions using
  // driver and incident position, independently of the mechanical fault RNG.
  function volunteer(c,cars){
    if(c.walk||c.walkedOut||c.outing||c.temper||c.rescue||c.d.fire||c.d.blast||
       c.skating||c.rig?.runaway||c.retired<1.6+.16*(c.id%5)||c.retired>7||
       !Foot.canExit(c)||c.triedRole)return
    c.triedRole=true
    const draw=Math.abs(Math.floor(c.s)+17*c.id)%9
    if(draw>2)return
    if(draw===2){
      const b=cars.find(b=>racing(b)&&(b.order||b.pit)&&canPrep(b)&&!cars.some(a=>a.role?.target===b.id))
      if(!b)return
      act(c,'pitCrew',cars)
      if(!c.role)return
      c.role.target=b.id
      act(c,'roleUse',cars)
    }else{
      if(Math.abs(c.t)<6||!Foot.refuge(c.s,Math.sign(c.t))||
         cars.some(b=>b!==c&&(b.role?.kind==='marshal'&&Math.abs(roadGap(c,b))<330||
           racing(b)&&Math.abs(roadGap(c,b))<30||b.walk?.ride===c.id)))return
      act(c,'marshal',cars)
      if(!c.role)return
      if(!Foot.canJump(c)){
        TrackCrew.leave(c)
        c.role=null
        return
      }
    }
    c.walkedOut=true
  }
  function marshal(c,cars,dt){
    const w=c.walk
    const input={}
    if(!w.safe&&!w.hit&&!w.jump&&Foot.canJump(c)){
      input.action='jump'
      input.actionSeq=(c.actionSeq||0)+1
    }
    Foot.step(c,dt,input,cars)
    if(w.hit||!c.walk)return
    if(!w.safe||w.jump)return
    if(c.retired>19||!cars.some(racing)){
      TrackCrew.leave(c)
      c.role=null
    }else if(!w.flagWait&&incoming(w,cars)?.seconds<4.5)act(c,'roleUse',cars)
  }
  function step(cars,dt){
    for(const c of cars){
      if(c.radioWait>0){
        c.radioWait=Math.max(0,c.radioWait-dt)
        if(c.radioWait<=6&&c.role?.call)delete c.role.call
      }
      if(!c.role&&!c.human&&c.d.out&&eligible(c)&&!restricted())volunteer(c,cars)
      const r=c.role
      if(!r)continue
      if(!eligible(c)||restricted()&&r.kind!=='commentator'){
        c.role=null
        continue
      }
      if(r.kind==='marshal'){
        if(!c.walk||c.walk.kart||c.walk.ride!=null||c.walk.chute||c.walk.invasion||c.human&&c.walk.hit)c.role=null
        else if(!c.human)marshal(c,cars,dt)
        continue
      }
      if(c.walk&&!(c.walk.hit&&r.kind==='commentator')){c.role=null;continue}
      const b=cars[r.target]
      if(!racing(b)){
        r.target=first(cars,r.kind==='pitCrew')
        r.prepared=false
      }else if(r.kind==='pitCrew')assist(c,b)
      if(!c.human&&(!r.prepared&&!r.call||c.retired>45))c.role=null
    }
  }
  function snapshot(c){
    if(!c.role)return null
    const role={...c.role}
    if(c.radioWait>0)role.wait=Math.ceil(c.radioWait)
    if(role.call)role.call={...role.call}
    return role
  }
  return {actions,act,step,snapshot,report,incoming,canPrep}
})()
