'use strict'

// A fixed graph for the player and a small pool for the nearest rivals.
// Pitch, level and short exhaust transients run on the audio clock.
const RaceAudio=(()=>{
  const {min,max,exp,sin,cos,PI}=Math
  const clip=x=>max(0,min(1,x))
  const redline=19000,upshift=18600
  const shiftAt=[27,37,47,57,66,74,82,89.5] // m/s at the shift point
  function transmission(m={}){
    m.gear=1;m.rpm=3600;m.shift=m.load=m.lift=m.pop=m.t=0
    return m
  }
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
  function revs(m,speed,dt,throttle,d,pit,fresh=false,engineOff=false){
    dt=min(.25,max(0,dt))
    m.t+=dt
    const running=!engineOff&&!d.out&&!d.cut
    const load=running?clip(throttle):0
    const lift=running&&m.load>.5&&load<.1
    m.pop=0
    m.lift=running?max(0,m.lift-dt*3.8):0
    if(lift){m.lift=clip(speed/45);m.pop=m.lift}
    m.load=load
    m.shift-=Math.sign(m.shift)*min(dt,Math.abs(m.shift))
    const before=m.gear
    while(m.gear<8&&speed>=shiftAt[m.gear-1])m.gear++
    while(m.gear>1&&speed<shiftAt[m.gear-2]*.88)m.gear--
    // When a moving car enters earshot, start in gear without a false shift.
    if(fresh)m.shift=0
    else if(m.gear!==before){
      m.shift=m.gear>before?.105:-.145
      if(running)m.pop=max(m.pop,m.shift>0?.72*load:.45)
    }

    // Clutch slip at launch, brief ignition cut on upshifts and a small
    // throttle blip to match revs on downshifts. Coasting stays in gear.
    const clutch=max(0,1-speed/19)
    const idle=3600+95*sin(m.t*19)+60*sin(m.t*10)
    const free=idle+load*4700
    const coupled=upshift*speed/shiftAt[m.gear-1]
    const blip=clip(-m.shift/.145)
    const target=min(redline,max(idle,coupled,free*clutch+10300*(1-clutch))+1300*blip)
    const time=m.shift?.027:clutch>.2?.095:.045
    m.rpm+=((d.out||engineOff?0:target)-m.rpm)*(fresh?1:1-exp(-dt/time))
    // A fast soft cut in top gear, a slower one under the pit limiter.
    const limiter=pit?.phase==='lane'?clip((speed-20)/2)*(.5+.5*sin(52*m.t)):
      load*clip((coupled-upshift-50)/250)*(.5+.5*sin(79*m.t))
    return running?(1-.85*clip(m.shift/.105))*(1-.5*d.engine)*(1-.38*limiter):0
  }

  // One waveform spans two crank revolutions. Ten firings give the V10
  // its 1,550 Hz wail at the shift point. The alternating banks have slightly
  // different pulse strengths and exhaust path lengths, leaving a 5th order
  // component at half that frequency and softer sidebands between orders.
  function exhaust(ctx){
    const real=new Float32Array(71),imag=new Float32Array(71)
    const bank=[1,.56,.92,.68,.95,.51,.89,.66,.98,.61]
    for(let h=1;h<real.length;h++){
      const rolloff=exp(-h/23)/(1+h*.026)
      bank.forEach((strength,i)=>{
        const phase=h*(i*PI/5+.015*sin(i*5))
        real[h]+=strength*rolloff*cos(phase)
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
    // Bring the firing note forward as it sweeps through the open intake.
    // This is a send from the crank oscillator so both paths stay in phase.
    const trumpets=voice(motor,'bandpass',1490,2.8)
    const box=ctx.createOscillator()
    const gears=voice(box)
    const rumble=ctx.createOscillator()
    // Blend crank rotation and the note of an individual bank. This layer
    // stays prominent at idle and under engine braking, below the high howl.
    rumble.setPeriodicWave(ctx.createPeriodicWave(
      new Float32Array([0,.12,.82,.18,-.09,.61,.12,-.06]),
      new Float32Array([0,.18,.1,-.1,.06,.27,-.07,.05])
    ))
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
    const crackle=voice(noise,'bandpass',620,.6)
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
    // Reuse five engines for any grid size. No per-rival buffers or effects.
    const traffic=Array.from({length:5},()=>{
      const engine=ctx.createOscillator(),level=ctx.createGain()
      const pan=ctx.createStereoPanner?.()
      level.gain.value=0
      engine.setPeriodicWave(wave)
      engine.connect(level)
      if(pan){level.connect(pan);pan.connect(bus)}
      else level.connect(bus)
      engine.start()
      return {level:level.gain,freq:engine.frequency,pan:pan?.pan,key:null,revs:transmission()}
    })
    const nearest=traffic.map(()=>({}))
    const thud=ctx.createOscillator()
    const knock=voice(thud)
    for(const v of [motor,box,rumble,noise,thud])v.start()
    return {ctx,traffic,nearest,tire,rubber,resonance:squeal.frequency,master:bus.gain,motor:motor.frequency,gate:intake.frequency,
      gearbox:box.frequency,low:rumble.frequency,bump:thud.frequency,
      body,trumpets,gears,bass,wind,air,crackle,dirt,scrape,knock,wrench,spin:socket.frequency}
  }

  // Keep the nearest five in a fixed scratch array, independent of grid
  // order. A muted engine can still contribute a nearby skidding tire.
  function mixTraffic(s,c,grid,dt,set){
    const {traffic,nearest}=s
    let n=0,furthest=0,slip=0
    for(const b of grid){
      if(!b||b===c||(c.id!=null&&b.id===c.id)||b.finished)continue
      const forward=trackGap(c,b),side=b.t-c.t
      const d2=forward*forward+side*side
      if(!(d2<65*65))continue
      if(!b.gravel&&!b.pit&&b.tireSlip&&d2<36*36){
        slip=max(slip,.42*clip(b.tireSlip)*(1-Math.sqrt(d2)/36))
      }
      // A pile-up can leave a stationary rival droning beside the listener.
      // Keep those idles out of the five pass-by voices when switched off.
      if(b.d.out||b.d.cut||b.engineOff||c.engineOff&&b.v<=.5)continue
      if(n===nearest.length&&d2>=nearest[furthest].d2)continue
      const pick=nearest[n<nearest.length?n++:furthest]
      pick.car=b;pick.key=b.id??b;pick.forward=forward;pick.side=side;pick.d2=d2
      if(n===nearest.length){
        furthest=0
        for(let i=1;i<n;i++)if(nearest[i].d2>nearest[furthest].d2)furthest=i
      }
    }
    // Reserve returning drivers first. Overtakes, snapshot replacement and
    // grid reordering should never swap a driver's pitch or gear history.
    for(const v of traffic)v.active=false
    let total=0
    for(let i=0;i<n;i++){
      const p=nearest[i],b=p.car
      p.voice=null
      for(const v of traffic)if(v.key===p.key){v.active=true;p.voice=v;break}
      p.distance=Math.sqrt(p.d2)
      const throttle=pitInput(b,b.pedal??(b.v>1?.8:0))
      p.throttle=throttle
      p.gain=(b.pit?.phase==='service'?.018:.039+.016*clip(throttle))*
        (1-p.distance/65)/(1+p.distance*.066)
      if(c.engineOff)p.gain*=clip((b.v-.5)/3)
      total+=p.gain
    }
    // Bound the sum even with a whole pack alongside the player.
    const trim=.12/max(.12,total),ca=cos(c.yaw||0),sa=sin(c.yaw||0)
    for(let i=0;i<n;i++){
      const p=nearest[i],b=p.car
      let v=p.voice
      if(!v){
        for(const slot of traffic)if(!slot.active){v=slot;break}
        v.key=p.key;v.active=true
        transmission(v.revs)
        const id=Number.isFinite(b.id)?b.id:i
        v.revs.t=id*.37
        v.tune=.995+(id*.00237)%.011
      }
      const power=revs(v.revs,b.v,dt,p.throttle,b.d,b.pit,!p.voice)
      const closing=((c.v*ca-b.v*cos(b.yaw||0))*p.forward+((c.u||0)-(b.u||0))*p.side)/max(1,p.distance)
      const doppler=343/(343-max(-70,min(70,closing)))
      set(v.freq,v.revs.rpm/120*doppler*v.tune,p.voice?.032:.004)
      set(v.level,power*p.gain*trim,.044)
      if(v.pan){
        const right=p.side*ca-p.forward*sa
        set(v.pan,max(-.9,min(.9,right/max(p.distance*.55,5))),.033)
      }
    }
    for(const v of traffic)if(!v.active){
      v.key=null
      set(v.level,0,.044)
    }
    return slip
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
       (c.s<0&&!c.v&&(owner.v||owner.d.out)))){
      m=transmission()
      if(sound)for(const v of sound.traffic)v.key=null
    }
    owner=c
    const d=c.d
    throttle=pitInput(c,throttle)
    const power=revs(m,c.v,dt,throttle,d,c.pit,false,c.engineOff)
    c.gear=m.gear
    c.rpm=m.rpm
    if(!sfx){silence();return}
    if(!enabled||!sound||sound.ctx.state!=='running')return
    const s=sound,t=s.ctx.currentTime
    const set=(param,value,tau=.024)=>param.setTargetAtTime(value,t,tau)
    const drive=clip(c.v/90),brake=clip(-throttle)*clip(c.v/18)
    const load=max(m.load,clip(-m.shift/.145)*.65)
    const rev=m.rpm/redline
    const overrun=(1-load)*clip((c.v-9)/22)
    const shake=.002*sin(m.t*23)+d.engine*.017*sin(m.t*49)
    const hz=m.rpm/120*(1+shake)
    set(s.master,.68,.008)
    set(s.motor,hz,.012)
    set(s.low,hz,.012)
    set(s.gearbox,hz*(13.85+d.drive*.18*sin(m.t*30)),.015)
    set(s.gate,940+rev*1750+load*3060,.028)
    set(s.body,power*(.095+load*.121+rev*.042),.009)
    set(s.trumpets,power*load*rev*rev*.14,.011)
    set(s.bass,power*(.089+load*.025+overrun*.026)*(1-.24*rev),.014)
    set(s.gears,power*drive*(.009+.009*load+.01*overrun+d.drive*.018))
    set(s.wind,.19*drive*drive,.09)
    set(s.air,power*(.035*load*rev+.09*m.lift)+.055*brake,.025)
    // A short exhaust bark on ignition cut or rev matching, with a second
    // softer pulse when the pedal snaps shut. Schedule on the audio clock
    // to keep the transients short even on a slow frame.
    if(m.pop||d.out||d.cut||c.engineOff){
      const pop=m.pop*(.085+.15*rev)*(1-.5*d.engine)
      s.crackle.cancelScheduledValues(t)
      set(s.crackle,pop,.002)
      if(pop){
        s.crackle.setTargetAtTime(0,t+.009,.019)
        if(m.lift>.5&&!m.shift){
          s.crackle.setTargetAtTime(pop*.47,t+.087,.002)
          s.crackle.setTargetAtTime(0,t+.094,.025)
        }
      }
    }
    set(s.dirt,c.gravel?clip(c.v/22)*(.26+.08*sin(m.t*53)):0,.012)
    // Spin, lockup and puncture share the tire-mark signal. Nearby cars
    // feed the same fixed pair of voices at lower, distance-limited gain.
    const own=c.gravel||c.pit?0:clip(c.tireSlip||0)
    const slip=max(own,mixTraffic(s,c,grid,dt,set))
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
  return {unlock,update,silence,transmission,revs,redline}
})()
if(typeof module!=='undefined')module.exports=RaceAudio
