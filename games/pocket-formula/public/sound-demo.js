'use strict'

// A short score for the regular race mixer. Only these throwaway cars
// receive gear/rpm updates. Neither the race clock nor driver inputs move.
const SoundDemo=(()=>{
  // Leave room between passes so each Doppler sweep cuts through. A
  // tightly bunched group engages the pack limiter for the whole clip.
  const arrival=[13.1,14.66]
  const profiles={
    tuner:{cue:'Street car upshifts',group:'tuners',pass:62},
    prototype:{cue:'Hybrid V6 upshifts',group:'prototypes',pass:92},
    rally:{cue:'Turbo four upshifts',group:'rally cars',pass:59,surface:'gravel'},
    atv:{cue:'Single-cylinder upshifts',group:'ATVs',pass:35,surface:'dirt'}
  }
  const service={phase:'service',remaining:0}
  let listener,traffic,time,cue=''

  function car(id,stock,t){
    return {id,stock,s:0,t,v:0,yaw:0,pedal:0,d:{engine:0,drive:0,out:''}}
  }
  function start(stock,kind,podModel,tunerModel){
    RaceAudio.silence()
    RaceAudio.unlock()
    listener=car(-1,!!stock,-6.5)
    listener.slot=0
    if(kind)listener.kind=kind
    if(kind==='tuner')listener.tunerModel=tunerModel
    if(kind==='pod')listener.podModel=podModel
    const road=profiles[kind]
    if(road?.surface)listener.surface=road.surface
    traffic=arrival.map((_,i)=>{
      const rival=car(i,!!stock,i%2?1.8:-2)
      rival.v=(road?.pass??(kind==='chariot'?23:76))-i*1.2
      rival.slot=i+1
      if(kind)rival.kind=kind
      if(kind==='tuner')rival.tunerModel=Roster.tuners[i+1].id
      rival.pedal=.9
      return rival
    })
    time=0
    step(0)
  }
  function step(dt){
    if(!listener)return
    const c=listener,prev=time
    dt=Number.isFinite(dt)?Math.max(0,Math.min(.25,dt)):0
    time=(time+dt)%24
    // A brief launch, lift and braking zone. Cross the contact point
    // once per lap even if the display skips a frame.
    c.v=Math.max(0,Math.min((time-.4)*14,(7.6-time)*26))
    const road=profiles[c.kind]
    if(road)c.v*=road.pass/65.5
    if(c.kind==='chariot')c.v*=.34
    c.pedal=time<.4?.23:time<5?1:time<7.6?-.77:0
    c.spotter=!c.stock?'':time<1.1?'Green flag':time>=2.3&&time<4?'Three wide':time>=4&&time<5?'Clear':''
    c.tireSlip=Math.max(0,Math.min(.57,(time-5.35)*2.3,(6.75-time)*1.3))
    const impact=prev<6.55&&time>=6.55?.36:0
    c.pit=time>=7.6&&time<10.2?service:null
    if(c.pit)service.remaining=10.2-time
    c.engineOff=time>=10.2

    // Feed real approach positions during service, well before the
    // pass. This warms up propagation delay and the Doppler history.
    for(let i=0;i<traffic.length;i++){
      const rival=traffic[i]
      rival.engineOff=time<7.6||time>=16
      if(time>=16){
        // Place one instrument on either side. Hear each take the lead
        // before the duet recedes through the normal distance filter.
        const beat=time-16,bar=Math.floor(beat/2)
        const phrase=i?[0,2,3,4][bar]:[1,0,3,4][bar]
        rival.walk={
          s:2+Math.max(0,beat-6)*30,t:c.t+(i?2:-2),beat,part:0,
          instrument:i?'drums':'guitar',phrase,take:bar,strike:bar+1,soloAt:bar*2
        }
      }else rival.walk=null
      rival.s=(time-arrival[i])*rival.v
    }
    const team=c.kind==='chariot',hover=c.kind==='pod'
    const grid=road?.group??(team?'teams':c.kind==='bike'?'bikes':c.kind==='pod'?'pods':'cars')
    cue=time<5.35?(road?.cue??(team?'Galloping team':c.kind==='bike'?'Twin upshifts':c.kind==='pod'?'Turbine spool':c.stock?'V8 upshifts':'V10 upshifts')):
      time<6.55?(team?'Slowing team':hover?'Spooling down':road?.surface?'Sliding on '+road.surface:'Tire squeal'):time<7.6?'Light contact':
      time<10.2?'Pit crew':time<12?'Distant '+grid:time<16?grid[0].toUpperCase()+grid.slice(1)+' passing':
      time<18?'Guitar solo':time<20?'Drum fill':time<22?'Duet':'Duet fading'
    RaceAudio.update(c,dt,c.pedal,impact,true,traffic)
  }
  function stop(){
    if(!listener)return
    listener=traffic=null;cue=''
    RaceAudio.silence()
  }
  function auditionMusic(){
    if(!listener||time>=16)return
    time=16
    step(0)
  }
  return {start,step,stop,auditionMusic,get playing(){return !!listener},get cue(){return cue}}
})()
