'use strict'

// One ruleset for solo and the room. Fuel and repairs follow the chassis.
// Pursuit belongs to the driver, even after a hotwire or a rescue.
const RaceEvents=(()=>{
  const {min,max,round,floor}=Math
  const unit=x=>min(1,max(0,x))
  const q=x=>round(1000*x)/1000
  const range=()=>raceLaps===3?2.25:raceLaps===5?3.2:3.75
  const fade=(x,a,b)=>{const n=unit((x-a)/(b-a));return n*n*(3-2*n)}
  // Race progress sets the clock for the whole field. A long circuit or
  // a slow class gets a full day, dusk, night and dawn in the same race.
  const rain=p=>fade(p,.17,.33)-fade(p,.49,.66)
  const dark=p=>fade(p,.36,.59)-fade(p,.77,.97)
  function grip(c){
    const wet=rain(c.event.progress)
    return 1-wet*(c.compound==='soft'?.11:c.compound==='hard'?.19:.15)
  }

  // All draws have the same total panel and running-gear damage. The
  // allocation changes turn-in, braking and steering pull. Only use
  // replaceable parts, even in Hardcore, and respect Basic damage caps.
  function salvage(c){
    const d=c.d,r=d.random
    const front=r()<.5,wheel=floor(r()*4)%4
    const bent=.24+.09*r()
    d.front=front?bent:.42-bent
    d.rear=front?.42-bent:bent
    d.body=.33
    d.frontSide=r()<.5?-1:1
    d.rearSide=-d.frontSide
    d.bodySide=wheel%2?1:-1
    d.tires[wheel]=.16
    d.suspension[wheel]=.12
    c.event={patch:raceLaps===1?0:-1}
  }
  function reset(options,cars){
    for(const c of cars){
      if(raceEvent==='endurance')c.event={fuel:1,stress:0,progress:0}
      else if(raceEvent==='junkyard')salvage(c)
      else if(raceEvent==='escape'&&c.law)c.law.escape=1
    }
  }
  function step(cars,dt){
    if(raceEvent==='endurance'){
      // Keep the high-water mark if a leader reverses, retires or swaps.
      let progress=cars[0].event.progress
      for(const c of cars)if(!c.walk&&!c.d.out)progress=max(progress,unit(c.s/(L*raceLaps)))
      for(const c of cars)c.event.progress=progress
    }else if(raceEvent==='junkyard'&&raceLaps===1){
      // In a one-lap race the service gate still gives a free patch. The crew
      // straightens the worst end once. Crossing backwards never rearms it.
      for(const c of cars){
        const e=c.event
        if(e.patch>0)e.patch=e.patch>dt?e.patch-dt:-1
        if(e.patch!==0||c.s<L/3||c.finished||c.walk||c.d.out||c.d.fire||c.reverse)continue
        c.d[c.d.front>=c.d.rear?'front':'rear']=0
        e.patch=3
      }
    }else if(raceEvent==='escape'){
      for(const c of cars)if(c.law&&!c.walk&&!c.finished&&!c.d.out)
        c.law.escape=max(c.law.escape,min(6,1+floor(6*c.s/L)))
    }
  }

  // Integrate distance, never frame count. Lifting saves fuel and spares
  // the drivetrain. Beyond the safe load, derate gradually until service.
  // Emergency reserve lets a driver who missed pit entry get home.
  function power(c,dt,throttle){
    const e=c.event
    if(e.fuel==null||c.finished||c.d.out||c.pit||c.walk)return 1
    const distance=max(0,c.v*dt)/(L*range())
    const demand=unit(throttle)
    e.fuel=max(0,e.fuel-distance*(.78+.22*demand+(c.boosting?.1:0)))
    e.stress=unit(e.stress+distance*(.55+.49*demand*demand+.2*c.d.body+(c.boosting?.2:0)))
    if(!e.fuel)return .24+.35*unit(1-c.v/18)
    return 1-.26*fade(e.stress,.8,1)
  }
  function stopTime(c){
    const e=c.event
    return e.fuel==null?0:4.5*(1-e.fuel)+2*e.stress
  }
  function service(c){
    if(c.event.fuel!=null){c.event.fuel=1;c.event.stress=0}
  }
  // Distance to the NEXT pit entrance or flag, including this approach.
  // A conservative driver leaves room for traffic, running wide and boost.
  function needsStop(c){
    const e=c.event
    if(e.fuel==null)return false
    const lap=floor(c.s/L)
    const target=lap+2>=raceLaps?raceLaps*L:(lap+2)*L+Pit.entry
    const reserve=.04+.15*(c.style?.care??.6)+(c.chaos?.07:0)
    return e.stress>.83||e.fuel*range()<(target-c.s)/L+reserve
  }
  function snapshot(c){
    const e=c.event
    if(!e)return null
    if(e.fuel==null)return {patch:q(e.patch)}
    return {fuel:q(e.fuel),stress:q(e.stress),progress:q(e.progress)}
  }
  function status(c){
    if(!c||c.d.out||c.finished||c.walk)return ''
    if(raceEvent==='escape')return 'Escape · '+Math.ceil(max(0,L-c.s))+' m'
    const e=c.event
    if(!e)return ''
    if(e.fuel==null){
      if(e.patch===0)return 'Patch in '+Math.ceil(max(0,L/3-c.s))+' m'
      if(e.patch>0)return 'Panel repaired'
      return !c.stops&&!c.order&&canBox(c)?'Junkyard · Pit to repair':''
    }
    const p=e.progress
    const sky=rain(p)>.07?'Rain':dark(p)>.55?'Night':p>.77&&p<.97?'Dawn':'Dry'
    const fuel=c.kind==='chariot'?'Feed':'Fuel'
    const box=!c.order&&!c.pit&&canBox(c)&&needsStop(c)
    const service=!e.fuel?'Reserve':e.stress>.8?'Power loss':''
    const pit=box?(wrap(c.s)>L+Pit.open?'Pit next lap':'Pit this lap'):''
    return [fuel+' '+Math.ceil(100*e.fuel)+'%',service||sky,pit].filter(Boolean).join(' · ')
  }
  return {reset,step,power,grip,service,stopTime,needsStop,snapshot,status,rain,dark}
})()
