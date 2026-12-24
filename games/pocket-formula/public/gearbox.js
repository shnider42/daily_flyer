'use strict'

// Road speed at the rev limit, in m/s. A high gear only buys speed if
// the engine can pull it. Keep the same drag, hills and damage as auto.
const Gearbox=(()=>{
  const {abs,min,max,round}=Math
  const sets={
    formula:[28,38,48,58,67,75,83,91],
    stock:[32,47,62,77,91],
    prototype:[27,41,54,66,77,88,97],
    rally:[15,25,35,44.5,54.5,64],
    atv:[10.5,17,24,31,37],
    bike:[23,36,48,59,71,91]
  }
  const supports=(kind='formula')=>kind==='tuner'||Object.hasOwn(sets,kind)
  function ratios(kind='formula',model){
    if(kind!=='tuner')return supports(kind)?sets[kind]:null
    const roster=typeof Roster==='undefined'?require('./roster.js'):Roster
    return roster.tuner(model).gears
  }
  const mode=(kind,request)=>supports(kind)&&(request==='sequential'||request==='clutch')?request:'auto'
  const automatic={power:1,limit:Infinity,drag:0}
  const disconnected={power:0,limit:Infinity,drag:0}
  const idle=.17
  const green=rev=>rev>=.88&&rev<=.98
  const ready=rev=>rev>=.50&&rev<=.82

  function engage(c,kind,mode,rack){
    // A rolling grid, flying lap, or exit from pit control needs an
    // appropriate starting ratio. Never reselect during normal braking.
    let gear=1
    while(gear<rack.length&&c.v>rack[gear-1]*.93)gear++
    return c.trans={kind,mode,gear,gears:rack.length,seq:c.trans?.seq||0,
      rev:max(idle,min(1,c.v/rack[gear-1])),limit:rack[gear-1],clutch:false,
      cut:0,lock:0,shock:0,launch:0,stopped:0,quality:0,pending:0,wheelspin:false,
      message:'',notice:'',ttl:0}
  }
  function tell(t,notice,ttl=.55){
    t.notice=notice
    t.ttl=ttl
  }
  function shift(t,dir,speed,rack,pressed){
    const next=t.gear+dir
    if(next<1||next>t.gears||t.lock>0)return
    const manual=t.mode==='clutch'
    if(manual&&!pressed){
      // Missing the gate interrupts torque but leaves the old gear in.
      t.cut=t.lock=.28
      return tell(t,'Missed · clutch')
    }
    const target=speed/rack[next-1]
    if(target>1){
      t.lock=.18
      if(manual)t.cut=.18
      return tell(t,'Overrev · brake')
    }
    const clean=dir>0&&green(speed/rack[t.gear-1])
    t.gear=next
    t.lock=manual?.105:.135
    t.quality=clean?1:0
    t.launch=0
    if(manual){
      // Select the ratio now. The clutch still isolates the motor until
      // release, so there's time to blip before engaging a lower gear.
      t.pending=dir
      t.ttl=0
    }else{
      t.cut=clean?.05:dir<0?.08:.125
      t.rev=max(idle,target)
      tell(t,clean?'Clean shift':dir<0?'Auto blip':target<.56?'Early shift':'Shift',.38)
    }
  }
  function release(t,speed,target){
    if(t.pending){
      const error=abs(t.rev-max(idle,target))
      const up=t.pending>0
      t.pending=0
      if(error>.32){
        t.quality=0
        t.cut=.19
        t.shock=.30
        return tell(t,up?'Lift to shift':'Blip throttle')
      }
      if(error<=.15)t.quality=up?t.quality*2:1
      t.cut=error<=.15?.022:.055
      tell(t,!up?(t.quality?'Rev matched':'Downshift'):
        t.quality===2?'Perfect shift':t.quality?'Clean shift':'Off timing',.46)
    }else if(t.gear===1&&speed<1.5){
      if(ready(t.rev)){
        t.launch=1.65
        tell(t,'Clean launch')
      }else{
        t.launch=0
        t.cut=t.rev<.5?.30:.13
        t.shock=.45
        t.wheelspin=t.rev>.82
        tell(t,t.wheelspin?'Wheelspin':'Bogged')
      }
    }
  }
  function step(c,dt,command,throttle,grid=false){
    const kind=c.stock?'stock':c.kind??'formula'
    const selected=mode(kind,command?.transmission??c.trans?.mode)
    // Inputs belong to the driver. A packet sent while driving the old
    // chassis must not change the gear in a newly acquired machine.
    const changed=c.gearVehicle!=null&&c.gearVehicle!==c.vehicleId
    if(c.vehicleId!=null)c.gearVehicle=c.vehicleId
    if(selected==='auto'||c.human===false||c.walk||c.pit||c.finished||c.d?.out){
      if(c.trans)delete c.trans
      return automatic
    }
    const rack=ratios(kind,c.tunerModel)
    let t=c.trans
    if(changed||t?.kind!==kind||t.mode!==selected)t=engage(c,kind,selected,rack)
    const manual=selected==='clutch'
    const held=manual&&command?.clutch===true
    const seq=command?.shiftSeq
    const fresh=Number.isSafeInteger(seq)&&seq>t.seq
    if(fresh)t.seq=seq
    if(c.engineOff||c.reverse){
      t=engage(c,kind,selected,rack)
      if(c.engineOff)t.rev=0
      return c.engineOff?disconnected:automatic
    }
    for(const key of ['ttl','lock','cut','shock','launch'])t[key]=max(0,t[key]-dt)
    if(!t.shock)t.wheelspin=false
    const dir=command?.shift
    if(!grid&&!changed&&fresh&&(dir===1||dir===-1))
      shift(t,dir,c.v,rack,held||command.shiftClutch===true)

    // A stop in the wrong gear costs time but cannot strand a player
    // after a crash. A moving car always needs real downshifts.
    t.stopped=c.v<1&&t.gear>1&&!held?t.stopped+dt:0
    if(t.stopped>.8){
      t=engage(c,kind,selected,rack)
      tell(t,'Anti-stall · 1st')
    }
    const road=c.v/rack[t.gear-1]
    const gas=max(0,throttle||0)
    const released=!held&&(t.clutch||t.pending)
    t.clutch=held
    if(held){
      const free=idle+(1-idle)*gas
      t.rev+=max(-2.15*dt,min(2.35*dt,free-t.rev))
      t.limit=Infinity
      t.message=t.ttl?t.notice:t.pending?
        (abs(t.rev-road)<=.15?'Release':t.rev>road?'Lift':'Blip'):
        c.v<1.5?(ready(t.rev)?'Launch ready':t.rev<.50?'Rev higher':'Ease off'):'Clutch in'
      return disconnected
    }
    if(released&&!grid)release(t,c.v,road)
    const first=t.gear===1,top=t.gear===t.gears
    // Shorter ratios run to their own redline. Only a clean final
    // change earns overdrive, so simply selecting clutch is no shortcut.
    t.limit=rack[t.gear-1]*(top&&t.quality?(manual?1.05:1.018):1)
    const launchRev=first&&!grid?idle+gas*(.24+(t.wheelspin?t.shock:0)):0
    t.rev=min(1,max(idle,launchRev,c.v/t.limit))
    const lug=first?0:max(0,1-road/.55)
    const limiter=c.v>=t.limit-.02
    t.message=t.ttl&&t.shock+t.cut>0?t.notice:
      !top&&road>.98?'Limiter':!top&&green(road)?'Shift now':
      t.ttl?t.notice:lug>.17?'Downshift':top&&t.quality?'Overdrive':''
    let power=manual?(t.quality===2?1.15:t.quality?1.115:1):(t.quality?1.07:first?1.035:1)
    if(manual&&first)power=t.launch?1.23:.78+.22*min(1,road/.64)
    power*=1-.83*lug
    if(t.shock)power*=.62
    // Off-throttle compression braking increases with revs. A downshift
    // at the wrong RPM adds a short, bounded tug, never a velocity snap.
    const drag=(1-min(1,gas*4))*t.rev*t.rev*(manual?3.4:2.5)*min(1,c.v/5)+(t.shock?3.2:0)
    return {power:grid||t.cut||limiter?0:power,limit:t.limit,drag}
  }
  function snapshot(c){
    const t=c.trans
    if(!t)return {}
    const {mode,gear,gears,message,clutch,seq}=t
    return {trans:{mode,gear,gears,message,clutch,seq,rev:round(t.rev*1000)/1000,
      ...(t.wheelspin?{wheelspin:true}:{})}}
  }
  return {supports,mode,ratios,step,snapshot}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Gearbox
