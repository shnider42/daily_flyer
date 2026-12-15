'use strict'

// A fixed set of voices for the player's car. All changes in pitch and level
// are smoothed on the audio clock, including mute and electrical dropouts.
const RaceAudio=(()=>{
  const {min,max,exp,sin,PI}=Math
  const clip=x=>max(0,min(1,x))
  const shiftAt=[27,37,47,57,66,74,82,94] // m/s at 12,800 rpm
  const transmission=()=>({gear:1,rpm:3600,shift:0,load:0,lift:0,t:0})
  function trackGap(c,other){
    const lap=typeof L==='number'&&L>0?L:7004
    const gap=other.s-c.s
    return gap-Math.round(gap/lap)*lap
  }
  function pitInput(c,throttle){
    if(!c.pit)return throttle
    if(c.pit.phase==='service'||c.v<.5)return 0
    if(c.pit.phase==='entry')return c.v>23?-.32:.24
    if(c.pit.phase==='exit')return .54
    return c.v<20?.38:.22
  }
  function revs(m,speed,dt,throttle,d,pit){
    dt=min(.25,max(0,dt))
    m.t+=dt
    const running=!d.out&&!d.cut
    const load=running?clip(throttle):0
    m.lift=max(0,m.lift-dt*3.8)
    if(m.load>.5&&load<.1)m.lift=clip(speed/45)
    m.load=load
    m.shift-=Math.sign(m.shift)*min(dt,Math.abs(m.shift))
    const before=m.gear
    while(m.gear<8&&speed>=shiftAt[m.gear-1])m.gear++
    while(m.gear>1&&speed<shiftAt[m.gear-2]*.88)m.gear--
    if(m.gear!==before)m.shift=m.gear>before?.105:-.145

    // Clutch slip at launch, brief ignition cut on upshifts and a small
    // throttle blip to match revs on downshifts. Coasting stays in gear.
    const clutch=max(0,1-speed/19)
    const idle=3600+95*sin(m.t*19)+60*sin(m.t*10)
    const free=idle+load*4700
    const coupled=12800*speed/shiftAt[m.gear-1]
    const blip=clip(-m.shift/.145)
    const target=min(13400,max(idle,coupled,free*clutch+7900*(1-clutch))+950*blip)
    const time=m.shift?.027:clutch>.2?.095:.045
    m.rpm+=((d.out?0:target)-m.rpm)*(1-exp(-dt/time))
    // Pulse the exhaust at the pit-lane cap while road speed stays steady.
    const limiter=pit?.phase==='lane'?clip((speed-20)/2)*(.5+.5*sin(52*m.t)):0
    return running?(1-.73*clip(m.shift/.105))*(1-.5*d.engine)*(1-.34*limiter):0
  }

  // One waveform spans a four-stroke cycle. Six uneven exhaust pulses give
  // the main firing tone, its harmonics and the lower individual bank notes.
  function exhaust(ctx){
    const real=new Float32Array(49),imag=new Float32Array(49)
    const bank=[1,.6,.91,.69,.95,.57]
    for(let h=1;h<real.length;h++){
      const rolloff=exp(-h/15)/(1+h*.075)
      bank.forEach((strength,i)=>{
        const phase=h*(i*PI/3+.022*sin(i*5))
        real[h]+=strength*rolloff*Math.cos(phase)
        imag[h]+=strength*rolloff*sin(phase)
      })
    }
    return ctx.createPeriodicWave(real,imag)
  }

  function build(ctx){
    const bus=ctx.createGain()
    bus.gain.value=0
    bus.connect(ctx.destination)
    function voice(source,filter,freq,q=0){
      const level=ctx.createGain()
      level.gain.value=0
      if(filter){
        const tone=ctx.createBiquadFilter()
        tone.type=filter;tone.frequency.value=freq;tone.Q.value=q
        source.connect(tone);tone.connect(level)
      }else source.connect(level)
      level.connect(bus)
      return level.gain
    }
    const motor=ctx.createOscillator()
    const wave=exhaust(ctx)
    motor.setPeriodicWave(wave)
    const intake=ctx.createBiquadFilter()
    intake.type='lowpass';intake.Q.value=-2
    motor.connect(intake)
    const body=voice(intake)
    const box=ctx.createOscillator()
    const gears=voice(box)
    const rumble=ctx.createOscillator()
    rumble.type='triangle'
    const bass=voice(rumble)

    // One loop supplies all filtered noise. Keep audio independent of the
    // simulation's random stream so switching sound never changes a race.
    const data=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const pcm=data.getChannelData(0)
    let seed=823
    for(let i=0;i<pcm.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      pcm[i]=seed/2147483648-1
    }
    const noise=ctx.createBufferSource()
    noise.buffer=data;noise.loop=true
    const wind=voice(noise,'lowpass',780,-3)
    const air=voice(noise,'bandpass',2500,.7)
    const dirt=voice(noise,'bandpass',930,.8)
    const scrape=voice(noise,'bandpass',1750,.45)
    const socket=ctx.createBiquadFilter()
    socket.type='bandpass';socket.Q.value=6
    noise.connect(socket)
    const wrench=voice(socket)
    // A broad scrub underneath a narrow, pitch-varying tire resonance.
    const tire=voice(noise,'bandpass',1420,2)
    const squeal=ctx.createBiquadFilter()
    squeal.type='bandpass';squeal.Q.value=18
    noise.connect(squeal)
    const rubber=voice(squeal)
    // The five grid slots reuse the same filtered exhaust wave. Their
    // levels stay below the player's engine, even in a tight pack.
    const traffic=Array.from({length:5},()=>{
      const engine=ctx.createOscillator(),level=ctx.createGain()
      const pan=ctx.createStereoPanner?.()
      level.gain.value=0
      engine.setPeriodicWave(wave)
      engine.connect(level)
      if(pan){level.connect(pan);pan.connect(bus)}
      else level.connect(bus)
      engine.start()
      return {level:level.gain,freq:engine.frequency,pan:pan?.pan,revs:transmission()}
    })
    const thud=ctx.createOscillator()
    const knock=voice(thud)
    for(const v of [motor,box,rumble,noise,thud])v.start()
    return {ctx,traffic,tire,rubber,resonance:squeal.frequency,master:bus.gain,motor:motor.frequency,gate:intake.frequency,
      gearbox:box.frequency,low:rumble.frequency,bump:thud.frequency,
      body,gears,bass,wind,air,dirt,scrape,knock,wrench,spin:socket.frequency}
  }

  let sound,owner,m,nap,enabled=false
  function unlock(){
    if(typeof window==='undefined')return
    const Context=window.AudioContext||window.webkitAudioContext
    if(!Context)return
    clearTimeout(nap)
    enabled=true
    try{
      if(!sound||sound.ctx.state==='closed')sound=build(new Context())
      sound.ctx.resume().catch(()=>{})
    }catch{} // Sound is optional when a browser blocks audio.
  }
  function silence(){
    if(!enabled||!sound)return
    enabled=false
    const {ctx,master}=sound
    master.setTargetAtTime(0,ctx.currentTime,.006)
    clearTimeout(nap)
    nap=setTimeout(()=>ctx.suspend().catch(()=>{}),65)
  }
  function update(c,dt,throttle,impact,sfx,grid=[]){
    // A network snapshot can replace the local object without changing seats.
    if(c!==owner&&(!owner||c.id==null||c.id!==owner.id||
       (c.s<0&&!c.v&&(owner.v||owner.d.out))))m=transmission()
    owner=c
    const d=c.d
    throttle=pitInput(c,throttle)
    const power=revs(m,c.v,dt,throttle,d,c.pit)
    c.gear=m.gear
    c.rpm=m.rpm
    if(!sfx){silence();return}
    if(!enabled||!sound||sound.ctx.state!=='running')return
    const s=sound,t=s.ctx.currentTime
    const set=(param,value,tau=.024)=>param.setTargetAtTime(value,t,tau)
    const drive=clip(c.v/90),brake=clip(-throttle)*clip(c.v/18)
    const load=max(m.load,clip(-m.shift/.145)*.65)
    const rev=m.rpm/13000
    const shake=.002*sin(m.t*23)+d.engine*.017*sin(m.t*49)
    const hz=m.rpm/120*(1+shake)
    set(s.master,.68,.008)
    set(s.motor,hz,.012)
    set(s.low,hz*2.01,.013)
    set(s.gearbox,hz*(13.85+d.drive*.18*sin(m.t*30)),.015)
    set(s.gate,1000+rev*1450+load*2300,.032)
    set(s.body,power*(.081+load*.103+rev*.034),.011)
    set(s.bass,power*(.042+load*.046),.016)
    set(s.gears,power*drive*(.011+.014*load+d.drive*.018))
    set(s.wind,.19*drive*drive,.09)
    set(s.air,.018*power*load+.055*brake+.094*m.lift,.025)
    set(s.dirt,c.gravel?clip(c.v/22)*(.26+.08*sin(m.t*53)):0,.012)
    // Spin, lockup and puncture share the tire-mark signal. Nearby cars
    // feed the same fixed pair of voices at lower, distance-limited gain.
    let slip=c.gravel||c.pit?0:clip(c.tireSlip||0)
    const rivals=grid.filter(b=>b&&b!==c&&(c.id==null||b.id!==c.id))
    for(let i=0;i<s.traffic.length;i++){
      const other=rivals[i],voice=s.traffic[i]
      if(!other||other.finished){
        set(voice.level,0,.06)
        continue
      }
      const forward=trackGap(c,other),side=other.t-c.t,distance=Math.hypot(forward,side)
      if(!other.gravel&&!other.pit&&other.tireSlip){
        slip=max(slip,.42*clip(other.tireSlip)*clip(1-distance/36))
      }
      if(other.d.out||other.d.cut||distance>=65){
        set(voice.level,0,.06)
        continue
      }
      const power=revs(voice.revs,other.v,dt,pitInput(other,other.v>1?.8:0),other.d,other.pit)
      const closing=(c.v*Math.cos(c.yaw||0)-other.v*Math.cos(other.yaw||0))*forward/Math.max(1,distance)
      const doppler=343/(343-Math.max(-70,Math.min(70,closing)))
      set(voice.freq,voice.revs.rpm/120*doppler*(1+i*.004),.04)
      set(voice.level,power*(other.pit?.phase==='service'?.018:.042)*clip(1-distance/65)/(1+distance*.066),.055)
      if(voice.pan){
        const right=side*Math.cos(c.yaw||0)-forward*Math.sin(c.yaw||0)
        set(voice.pan,Math.max(-.9,Math.min(.9,right/Math.max(distance*.55,5))),.04)
      }
    }
    set(s.tire,.20*slip,.023)
    set(s.rubber,.62*slip,.025)
    set(s.resonance,840+360*slip+185*drive+60*sin(m.t*26)+30*sin(m.t*44),.014)
    // Two short pneumatic bursts. Only the final tire change has tool noise,
    // even for longer wing repairs or a car waiting for a gap after service.
    const left=c.pit?.phase==='service'&&!d.out?(c.pit.remaining||0):0
    const elapsed=(left>1.5?2.42:1.13)-left
    const burst=clip(elapsed/.055)*clip((.46-elapsed)/.12)
    set(s.wrench,.24*burst*(.72+.28*sin(m.t*67)),.009)
    set(s.spin,950+1200*burst+90*sin(m.t*44),.015)
    if(impact>.06){
      const v=clip(impact)
      for(const param of [s.scrape,s.knock,s.bump])param.cancelScheduledValues(t)
      set(s.scrape,.36*v,.002)
      set(s.knock,.31*v,.002)
      set(s.bump,137,.002)
      s.scrape.setTargetAtTime(0,t+.014,.045)
      s.knock.setTargetAtTime(0,t+.014,d.blast?.22:.062)
      s.bump.setTargetAtTime(d.blast?31:53,t+.01,.037)
    }
  }
  return {unlock,update,silence,transmission,revs}
})()
if(typeof module!=='undefined')module.exports=RaceAudio
