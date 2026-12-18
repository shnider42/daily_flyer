'use strict'
// Casual records follow the driver, even after a chassis swap. Only completed
// attempts enter a snapshot. No leaderboard state feeds back into the race.
const Feats=(()=>{
  const limits={escape:18000000,flight:1000000,wrecks:2000,rescues:64,pursuit:18000000,steals:2000}
  const better=(key,score,best)=>!best||(key==='escape'?score<best:score>best)
  const valid=(key,score)=>Object.hasOwn(limits,key)&&Number.isSafeInteger(score)&&score>0&&score<=limits[key]
  let grid,drivers,destroyed,escape
  function reset(options,cars){
    grid=options.series==='chaos'?cars:null
    drivers=new Map()
    destroyed=new WeakSet()
    escape=options.event==='escape'
    for(const c of cars){
      if(!grid||!c.human){delete c.feats;continue}
      c.feats={}
      drivers.set(c,{chase:0,helped:new Set(),air:null,distance:0})
    }
  }
  function rescue(c,patient){
    const run=drivers?.get(c)
    if(!run||c===patient||!grid.includes(patient)||c.finished||patient.rescue?.absent)return
    // Reviving and extracting the same driver is still one driver saved.
    run.helped.add(patient.id)
    c.feats.rescues=run.helped.size
  }
  function impact(source,target,before){
    if(before&&before!=='Driver hit'&&before!=='Rescue')return
    if(!grid||!source||!target?.d||destroyed.has(target.d))return
    if(!target.burst&&(!target.d.out||['Driver hit','Disconnected','Rescue'].includes(target.d.out)))return
    destroyed.add(target.d)
    const c=source.isKart&&source.occupied?grid[source.ownerId]:source
    if(!drivers.has(c)||c.finished||c===target||target.ownerId===c.id)return
    c.feats.wrecks=(c.feats.wrecks||0)+1
  }
  function airborne(c,run,dt){
    const w=c.walk,k=w?.kart?c.kart:null
    // Park ramps can be high above the origin while the car is grounded.
    const a=k?.comet&&k.occupied&&!k.burst?k:w&&!w.hit&&!w.kart?w:null
    const flying=a&&(k?!k.grounded:w.chute||w.z>0)
    // A successful bailout continues the same flight under the parachute.
    const same=a&&(run.actor===a||run.air?.comet&&w?.chute)
    if(!same)run.distance=0
    else if(flying||run.air){
      // Undo the centerline projection in a turn, using the same scale
      // as the driver. A teleport or park change cannot extend a flight.
      const scale=a.park||typeof at==='undefined'?1:Math.max(.55,1-at(run.s).k*run.t)
      const metres=Math.hypot((a.s-run.s)*scale,a.t-run.t)
      if(!!a.park!==run.park)run.distance=0
      else if(metres<=dt*200+.5)run.distance+=metres
      if(!flying){
        const cm=Math.round(run.distance*100)
        if(valid('flight',cm)&&better('flight',cm,c.feats.flight))c.feats.flight=cm
        run.distance=0
      }
    }
    run.actor=a
    run.air=flying?a:null
    if(a){run.s=a.s;run.t=a.t;run.park=!!a.park}
  }
  function step(cars,dt){
    if(grid!==cars)return
    for(const [c,run] of drivers){
      if(run.done||c.rescue?.absent||c.d.out==='Disconnected')continue
      airborne(c,run,dt)
      // Escape maintains a wanted floor. Parking indefinitely must not
      // beat an active chase, but a pit stop need not break the streak.
      if(c.law?.stars&&!c.walk?.hit){
        const a=c.walk?.kart?c.kart:c.walk||c
        if(a&&Math.hypot(a.v??a.speed??0,a.u||0)>1)run.chase+=dt
      }
      if(run.chase&&(!c.law?.stars||c.finished)){
        c.feats.pursuit=Math.max(c.feats.pursuit||0,Math.round(run.chase*1000))
        run.chase=0
      }
      if(c.steals)c.feats.steals=c.steals
      if(c.finished){
        run.done=true
        if(escape&&!c.d.out&&!c.walk&&c.completed===1&&c.finishTime>0)
          c.feats.escape=Math.round(c.finishTime*1000)
      }
    }
  }
  const snapshot=c=>c.feats?{feats:{...c.feats}}:{}
  return {reset,step,snapshot,impact,rescue,limits,valid,better}
})()
if(typeof module!=='undefined')module.exports=Feats
