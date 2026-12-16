'use strict'

// One band per race. The simulation shares instrument choices and the
// position in the song. Each listener performs the music locally.
const Jam=(()=>{
  const busy=c=>{
    const w=c.walk,r=c.rescue
    return !w?.post||c.finished||w.ride!=null||w.jump||w.hit||w.kart||w.scoot||
      w.camera||w.kit||w.work||w.returning||r?.drag!=null||r?.by!=null||r?.spray>0
  }
  function stop(w){
    w.instrument=null
    w.part=w.beat=w.accent=w.strike=0
  }
  function act(c,action,cars){
    const w=c.walk
    if(!w)return false
    if(action==='use'&&w.instrument){
      // Keep a serial as well as the animation timer. Even a musician
      // hitting the same beat twice only triggers each fill once per ear.
      if(!busy(c)&&w.accent<=.05){
        w.accent=.4
        w.strike++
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
      w.flag=w.ttl=w.accent=w.strike=0
      if(!w.instrument)w.beat=0
      w.instrument=action
    }
    return true
  }
  function step(cars,dt){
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
    }
  }
  const q=x=>Math.round(x*1000)/1000
  function snapshot(w){
    return w.instrument?{instrument:w.instrument,part:w.part,beat:q(w.beat),accent:q(w.accent),strike:w.strike}:
      {instrument:null,part:0,beat:0,accent:0,strike:0}
  }
  return {act,step,snapshot}
})()
