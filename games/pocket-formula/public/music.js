'use strict'

// One band per race. The simulation shares instrument choices and the
// position in the song. Each listener performs the music locally.
const Jam=(()=>{
  const busy=c=>{
    const w=c.walk,r=c.rescue
    return !w?.post||c.finished||w.ride!=null||w.jump||w.hit||w.kart||w.scoot||
      w.camera||w.kit||w.work||w.returning||r?.drag!=null||r?.by!=null||r?.spray>0
  }
  const pads=['lead1','lead2','lead3','lead4']
  const styles={guitar:['Bends','Slide','Shred','Harmony'],drums:['Toms','Snare roll','Double kick','Crash']}
  const isPad=action=>pads.includes(action)
  // Time is in seconds. At 120 BPM the 16 subdivisions of one bar
  // are exactly 125 ms apart, even when the room clock wraps a lap.
  function perform(w,choice,at){
    w.phrase=choice||w.strike%4+1
    w.autoSolo=!choice
    w.soloAt=at
    // Freeze the take for this bar. Another musician can leave and
    // reassign the backing parts while the solo is still playing.
    w.take=(w.strike+Math.floor(w.strike/4)+(w.part||0))%4
    w.strike++
    w.accent=.4
  }
  function stop(w){
    w.instrument=null
    w.part=w.beat=w.accent=w.strike=w.take=w.phrase=w.soloAt=0
    w.autoSolo=w.chaining=false
  }
  function act(c,action,cars){
    const w=c.walk
    if(!w)return false
    if(action==='use'||isPad(action)){
      if(!w.instrument)return false
      // Quantize on the shared band clock, with a little grace for a
      // press just after the beat. A new pad can cut into a running solo.
      const choice=pads.indexOf(action)+1
      if(!busy(c)&&(w.accent<=.28||choice&&choice!==w.phrase)){
        const start=Math.max(0,Math.ceil((w.beat-.025)*8)/8)
        perform(w,choice,start)
      }
      return true
    }
    if(action!=='guitar'&&action!=='drums')return false
    if(w.instrument===action){
      stop(w)
      w.ttl=0
    }else if(busy(c)){
      TrackCrew.tell(w,w.kit?'Deliver supplies first':'Free your hands first')
    }else{
      w.hail=false
      w.flag=w.ttl=w.accent=w.strike=w.take=w.phrase=w.soloAt=0
      w.chaining=w.autoSolo=false
      if(!w.instrument)w.beat=0
      w.instrument=action
    }
    return true
  }
  function step(cars,dt,inputs,local){
    let time=0,drums=0,guitars=0
    // Start on the first downbeat, even in the middle of a race. A late
    // arrival joins the phrase already in progress. A retired player's
    // frozen lap timer must never freeze the band's clock.
    for(const c of cars)if(c.walk?.instrument){
      if(busy(c))stop(c.walk)
      else time=Math.max(time,c.walk.beat||0)
    }
    // Host first. If a musician leaves, keep the rhythm part covered.
    for(let i=cars.length-1;i>=0;i--){
      const w=cars[i].walk
      if(!w?.instrument)continue
      w.part=w.instrument==='drums'?drums++:guitars++
      w.beat=time+dt
      w.accent=Math.max(0,w.accent-dt)
      // A held button extends an existing performance only. Releasing it
      // finishes the current bar. The server clears stale holds on timeout.
      if(!w.phrase)continue
      w.chaining=(cars[i].human===false?cars[i].outing?.drive:inputs?inputs[cars[i].slot]:local)?.jamHold===true
      if(w.beat+1e-8>=w.soloAt+2){
        if(w.chaining)perform(w,w.autoSolo?0:w.phrase,w.soloAt+2)
        else w.phrase=w.soloAt=0
      }
    }
  }
  const q=x=>Math.round(x*1000)/1000
  function snapshot(w){
    return w.instrument?{instrument:w.instrument,part:w.part,beat:q(w.beat),accent:q(w.accent),strike:w.strike,
      phrase:w.phrase,take:w.take,soloAt:w.soloAt,chaining:w.chaining,autoSolo:w.autoSolo}:
      {instrument:null,part:0,beat:0,accent:0,strike:0}
  }
  return {act,step,snapshot,isPad,styles}
})()
