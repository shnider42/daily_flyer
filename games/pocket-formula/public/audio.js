'use strict'

// A fixed graph for the player and a small pool for the nearest rivals.
// Pitch, level and short exhaust transients run on the audio clock.
const RaceAudio=(()=>{
  const {min,max,exp,sin,cos,PI}=Math
  const clip=x=>max(0,min(1,x))
  // Unity preserves the original balance. Keep the faders independent of
  // ignition, mute and the short mix reduction under a radio transmission.
  const mix={master:1,engine:1,gearbox:1,near:1,far:1,wind:1,tires:1,impact:1,trackside:1,music:1,spotter:1}
  function setMix(levels){
    for(const name of Object.keys(mix)){
      const level=levels?.[name]
      if(!Number.isFinite(level))continue
      const value=clip(level/100)
      if(value===mix[name])continue
      mix[name]=value
      for(const gain of sound?.faders[name]||[])gain.setTargetAtTime(value,sound.ctx.currentTime,.012)
    }
    if(!mix.master||!mix.music)stopMC()
    if(!mix.master||!mix.spotter)stopVoices()
  }
  const redline=19000,upshift=18600
  const shiftAt=[27,37,47,57,66,74,82,89.5] // m/s at the shift point
  const stockRedline=9000,stockShifts=[31,46,60,75,90]
  // Use the same ratios as the manual box. Fallbacks let the mixer
  // run on its own, outside a simulation.
  const ratios=(kind,fallback)=>typeof Gearbox==='undefined'?fallback:Gearbox.ratios(kind)
  const motors={
    prototype:{limit:10500,idle:2100,shifts:ratios('prototype',[27,41,54,66,77,88,97]),pulses:[1,.65,.94,.73,.97,.67]},
    rally:{limit:8200,idle:1350,shifts:ratios('rally',[15,25,35,44.5,54.5,64]),pulses:[1,.63,.82,.94]},
    atv:{limit:9500,idle:1500,shifts:ratios('atv',[10.5,17,24,31,37]),pulses:[1]}
  }
  // Keep the existing mixer and engine voices in sync with the actual
  // gearbox and rev counter, including a vehicle taken over in Chaos.
  const tunerProfiles=new Map()
  function profileFor(kind,model){
    if(kind!=='tuner')return Object.hasOwn(motors,kind)?motors[kind]:null
    const roster=typeof Roster==='undefined'?require('./roster.js'):Roster
    const car=roster.tuner(model)
    if(!tunerProfiles.has(car.id)){
      const pulses=car.motor==='V10'?undefined:car.motor==='I6'||car.motor==='V6'?motors.prototype.pulses:motors.rally.pulses
      tunerProfiles.set(car.id,{limit:car.redline,idle:900,shifts:car.gears,turbo:!!car.spool,pulses})
    }
    return tunerProfiles.get(car.id)
  }
  const limitFor=(kind,stock,model)=>profileFor(kind,model)?.limit??(stock?stockRedline:redline)
  function transmission(m={},stock=false,kind,model){
    m.stock=stock;m.profile=profileFor(kind,model)
    m.gear=1;m.rpm=m.profile?.idle??(stock?1450:3600);m.shift=m.load=m.lift=m.pop=m.t=0
    return m
  }
  function trackGap(c,other){
    const lap=typeof L==='number'&&L>0?L:7004
    const gap=other.s-c.s
    return gap-Math.round(gap/lap)*lap
  }
  function pitInput(c,throttle){
    if(!c.pit)return c.reverse?-throttle:throttle
    if(c.pit.phase==='service'||c.v<.5)return 0
    if(c.pit.phase==='entry')return c.v>23?-.32:.24
    if(c.pit.phase==='exit')return .54
    return c.v<20?.38:.22
  }
  function revs(m,speed,dt,throttle,d,pit,fresh=false,engineOff=false,signal){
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
    const before=m.gear,stock=m.stock,spec=m.profile
    const shifts=spec?.shifts??(stock?stockShifts:shiftAt)
    const limit=spec?.limit??(stock?stockRedline:redline),change=spec?limit*.98:stock?8800:upshift
    const box=signal?.trans
    const manual=box&&box.mode!=='auto'&&Number.isFinite(box.rev)&&Number.isInteger(box.gear)
    if(manual)m.gear=box.gear
    else{
      m.gear=max(1,min(m.gear,shifts.length))
      while(m.gear<shifts.length&&speed>=shifts[m.gear-1])m.gear++
      while(m.gear>1&&speed<shifts[m.gear-2]*.88)m.gear--
    }
    // When a moving car enters earshot, start in gear without a false shift.
    if(fresh)m.shift=0
    else if(m.gear!==before){
      m.shift=m.gear>before?.105:-.145
      if(running)m.pop=max(m.pop,m.shift>0?.72*load:.45)
    }

    // Clutch slip at launch, brief ignition cut on upshifts and a small
    // throttle blip to match revs on downshifts. Coasting stays in gear.
    const clutch=max(0,1-speed/(spec?shifts[0]*.74:19))
    const idle=spec?spec.idle+68*sin(m.t*17)+49*sin(m.t*9):
      stock?1450+60*sin(m.t*15)+34*sin(m.t*8):3600+95*sin(m.t*19)+60*sin(m.t*10)
    const free=idle+load*(spec?limit*.35:stock?3500:4700)
    const coupled=manual?clip(box.rev)*limit:change*speed/shifts[m.gear-1]
    const blip=clip(-m.shift/.145)
    const floor=spec?limit*.45:stock?4900:10300
    // A disengaged clutch or a wheel in the air can rev with no matching
    // change in road speed. Manual revs come from the authoritative car.
    const target=manual?coupled:signal?.jumpZ>0?idle+load*(limit-idle)*.97:
      min(limit,max(idle,coupled,free*clutch+floor*(1-clutch))+(spec?limit*.08:stock?650:1300)*blip)
    const time=m.shift?.027:clutch>.2?.095:.045
    if(manual&&!engineOff&&!d.out)m.rpm=target
    else m.rpm+=((d.out||engineOff?0:target)-m.rpm)*(fresh?1:1-exp(-dt/time))
    // A fast soft cut in top gear, a slower one under the pit limiter.
    const limiter=pit?.phase==='lane'?clip((speed-20)/2)*(.5+.5*sin(52*m.t)):
      load*(manual?clip((box.rev-.98)*50):clip((coupled-change-50)/(stock?150:250)))*(.5+.5*sin(79*m.t))
    return running?(1-.85*clip(m.shift/.105))*(1-.5*d.engine)*(1-.38*limiter):0
  }

  // One waveform spans two crank revolutions. Ten firings give the V10
  // its 1,550 Hz wail at the shift point. The alternating banks have slightly
  // different pulse strengths and exhaust path lengths, leaving a 5th order
  // component at half that frequency and softer sidebands between orders.
  // Eight evenly spaced firings per two revolutions, but the cross-plane
  // crank feeds each exhaust collector at uneven intervals. The opposite
  // bank has a slightly longer, quieter route to the driver's ear.
  const stockBank=[1,.44,.91,1.01,.54,.94,.42,.51]
  function exhaust(ctx,stock,spec){
    const real=new Float32Array(71),imag=new Float32Array(71)
    const bank=spec?.pulses??(stock?stockBank:[1,.56,.92,.68,.95,.51,.89,.66,.98,.61])
    for(let h=1;h<real.length;h++){
      const rolloff=stock?exp(-h/32)/(1+h*.036):exp(-h/23)/(1+h*.026)
      bank.forEach((strength,i)=>{
        const phase=stock?h*(i*PI/4+(strength<.6?.078:0)+.012*sin(i*5)):h*(i*2*PI/bank.length+.015*sin(i*5))
        real[h]+=strength*rolloff*cos(phase)
        imag[h]+=strength*rolloff*sin(phase)
      })
    }
    return ctx.createPeriodicWave(real,imag)
  }

  // Pocket ATV's single cylinder. Each of the 36 cycles has a slightly
  // different exhaust thump, reflected pulse and valve chatter.
  function quadSample(ctx){
    const period=800,buf=ctx.createBuffer(1,36*period,32000)
    const pcm=buf.getChannelData(0)
    let seed=422
    const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    for(let j=0;j<36;j++){
      const strength=.65+.25*random()+.1*sin(j*PI/3),offset=.038*random()
      for(let i=0;i<period;i++){
        const t=(i/period+offset)%1,a=2*PI*t
        const v=.29*sin(a)+.25*sin(2*a)+1.4*sin(4*a)*exp(-9*t)+.77*sin(13*a)*exp(-18*t)+
          .32*sin(29*a)*exp(-20*t)+.11*sin(7*a)+.065*sin(10*a)+(random()-.5)*.45*exp(-13*t)
        pcm[j*period+i]=Math.tanh(v*1.65)*strength
      }
    }
    return buf
  }

  // A long pressure train rather than one identical pulse on repeat.
  // One unit of phase is two revolutions. Bake small changes in burn
  // energy, timing, exhaust ringing and turbulent edges for each firing.
  // 256 samples per cycle leaves room for Doppler at 19,000 rpm.
  function* combustion(ctx,stock,period){
    const cycles=stock?127:173,n=period*cycles
    const buffer=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0)
    let seed=42759
    function variation(){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      return seed/2147483648-1
    }
    const pipes=stock?stockBank:[.99,.69,.86,.72,1,.61,.79,.76,.91,.58]
    let drift=0
    for(let i=0;i<cycles*pipes.length;i++){
      drift=.82*drift+.32*variation()
      const pipeGain=pipes[i%pipes.length],energy=pipeGain*(1+.19*variation()+.14*drift)
      const delay=stock?(pipeGain<.6?.10:0):(i%2)*.065
      const when=(i+.04*variation()+.045*drift+delay)*period/pipes.length
      const tune=1+.08*variation()+.045*sin(i*1.9)
      let hiss=0
      for(let j=Math.ceil(when);j<when+(stock?172:115);j++){
        const x=(j-when)*tune
        hiss=.64*hiss+.36*variation()
        // Longer pressure decay, reflected pulses and a ragged edge on
        // throttle give the stock car its deeper side-exit exhaust bark.
        const blow=(1-exp(-x*1.3))*exp(-x*(stock?.081:.153))
        const pipe=stock?exp(-x*.026)*(.54*sin(x*.202)+.26*sin(x*.39)+.17*sin(x*.76)):
          exp(-x*.047)*(.47*sin(x*.49)+.21*sin(x*.97)+.17*sin(x*1.39))
        const edge=exp(-x*(stock?.042:.062))*(.31*variation()+.61*hiss)
        data[(j+n)%n]+=energy*(blow+pipe+edge)
      }
      if(i%24===23)yield
    }
    let mean=0,peak=0
    for(const x of data)mean+=x/n
    for(const x of data)peak=max(peak,Math.abs(x-mean))
    for(let i=0;i<n;i++)data[i]=(data[i]-mean)/peak
    return buffer
  }

  // A car swap can change engine family mid-race. Prepare the other
  // pressure sample in short slices during the countdown. Reuse only
  // the two immutable buffers, never a second running audio graph.
  const cycles=new WeakMap()
  function pressureSample(ctx,stock,chaos){
    if(!cycles.has(ctx))cycles.set(ctx,{})
    const bank=cycles.get(ctx)
    function advance(v8){
      const slot=bank[v8]??={work:combustion(ctx,v8,v8?512:256)}
      return slot.buffer??=slot.work.next().value
    }
    if(chaos&&!bank[!stock]&&typeof window!=='undefined'&&window.setTimeout){
      const schedule=fn=>window.requestIdleCallback?window.requestIdleCallback(fn,{timeout:110}):window.setTimeout(fn,16)
      function warm(){
        if(ctx.state==='closed')return
        const start=performance.now()
        do{if(advance(!stock))return}while(performance.now()-start<2)
        schedule(warm)
      }
      schedule(warm)
    }
    let sample
    do{sample=advance(stock)}while(!sample)
    return sample
  }
  // One two-stroke firing per revolution. The returning exhaust pulse
  // gives the kart its sharp buzz. Vary timing and pressure slightly from
  // one turn to the next, sharing the same short loop across both karts.
  const kartPeriod=256
  function kartSample(ctx){
    const data=ctx.createBuffer(1,53*kartPeriod,ctx.sampleRate)
    const pcm=data.getChannelData(0)
    for(let i=0;i<pcm.length;i++){
      const j=Math.floor(i/kartPeriod),x=i%kartPeriod
      const phase=x*(1+.045*sin(j*1.76)+.032*sin(j*3.11))
      const body=sin(phase*.055)+.42*sin(phase*.145)
      const bark=.54*sin(phase*.34)+.44*sin(phase*.58)
      const gain=(.56+.08*cos(j*3.78))*(1-exp(-x*.35))*Math.min(1,(kartPeriod-x)/18)
      pcm[i]=gain*(body*exp(-x*.021)+bark*exp(-x*.06)-.45*sin(phase*.194)*exp(-((x-86)**2)/660))
    }
    const mean=pcm.reduce((sum,x)=>sum+x,0)/pcm.length
    for(let i=0;i<pcm.length;i++)pcm[i]=(pcm[i]-mean)*1.46
    return data
  }
  // Three slightly different blade passes per revolution. A short pressure
  // pulse, a longer wash and the continuous turbine share one mono loop.
  const bladePeriod=1024
  function rotorSample(ctx){
    const loop=ctx.createBuffer(1,27*bladePeriod,ctx.sampleRate),pcm=loop.getChannelData(0)
    const blades=[1,.77,.88]
    let seed=907,air=0
    for(let i=0;i<pcm.length;i++){
      const j=Math.floor(i/bladePeriod),u=i%bladePeriod/bladePeriod
      const phase=2*PI*i/pcm.length
      const beat=blades[j%3]*(1+.09*sin(2.5*j))
      const t=u*(1+.022*sin(5*j))
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      air=.79*air+.21*(seed/2147483648-1)
      const slap=.79*sin(31*t)+.36*sin(57*t)+.18*sin(114*t)
      const envelope=(1-exp(-64*u))*min(1,(1-u)*19)
      pcm[i]=beat*envelope*(slap*exp(-5*t)+1.07*air*exp(-2.8*t))+
        .046*sin(916*phase+.81*sin(phase))+.019*sin(1607*phase+.51*cos(phase*3))
    }
    const mean=pcm.reduce((sum,x)=>sum+x,0)/pcm.length
    for(let i=0;i<pcm.length;i++)pcm[i]-=mean
    return loop
  }

  // Early reflections from barriers and grandstands. No feedback loop:
  // the last return dies away even if the game is muted between frames.
  function reflections(ctx,bus,room){
    if(!ctx.createDelay||!ctx.createChannelMerger)return bus
    const dry=ctx.createGain(),wall=ctx.createBiquadFilter()
    dry.connect(bus);dry.connect(wall)
    wall.type='lowpass';wall.frequency.value=2850
    const stereo=ctx.createChannelMerger(2)
    if(room){
      const level=ctx.createGain()
      stereo.connect(level);level.connect(bus)
      room.early=level.gain
    }else stereo.connect(bus)
    for(const [seconds,gain,ear] of [[.024,.164,0],[.036,.148,1],[.093,.082,1],[.149,.064,0]]){
      const tap=ctx.createDelay(.16),level=ctx.createGain()
      tap.delayTime.value=seconds;level.gain.value=gain
      wall.connect(tap);tap.connect(level);level.connect(stereo,0,ear)
    }
    return dry
  }

  // Build this small, stereo impulse only for Monaco. Different wall and
  // ceiling paths reach each ear first, followed by increasingly diffuse,
  // darker returns. The exhaust, passing cars and breakup sounds enter
  // after their individual faders, before the master and radio ducking.
  function tunnel(ctx,field,bus){
    if(!ctx.createConvolver)return
    const wet=ctx.createConvolver(),out=ctx.createGain()
    const rate=ctx.sampleRate,ir=ctx.createBuffer(2,Math.round(.36*rate),rate)
    let seed=71349
    for(let ear=0;ear<2;ear++){
      const data=ir.getChannelData(ear)
      const times=ear?[.016,.028,.044,.079,.126]:[.013,.021,.051,.065,.109]
      times.forEach((t,j)=>data[Math.round(t*rate)]=.38/(1+j*.44))
      let tail=0
      for(let i=Math.round(.033*rate);i<data.length;i++){
        seed=(Math.imul(1664525,seed)+1013904223)>>>0
        tail=.65*tail+.35*(seed/2147483648-1)
        data[i]+=tail*.047*Math.sqrt(44100/rate)*exp(-14*(i/rate-.033))
      }
    }
    wet.normalize=false;wet.buffer=ir
    out.gain.value=0
    field.connect(wet);wet.connect(out);out.connect(bus)
    return out.gain
  }
  function venue(){
    if(typeof circuit==='undefined'||typeof at!=='function'||typeof wrap!=='function')return null
    return Object.hasOwn(stands,circuit)?circuit:null
  }
  // Rotor speeds, blade harmonics and the pressure rise under boost.
  // Both the pilot and trackside pass-bys use these same voicings.
  const turbines={
    vector:{idle:74,rise:180,boost:91,lag:.093,beat:1,air:.27,
      partials:[0,.69,.3,.06,.12,.035,.025,.26,.08,0,0,.06,0,0,.09]},
    dart:{idle:108,rise:237,boost:107,lag:.052,beat:1.29,air:.18,
      partials:[0,.85,.11,.02,.05,.17,0,.033,.07,.055,.012,.06]},
    hammer:{idle:55,rise:127,boost:64,lag:.137,beat:.62,air:.34,
      partials:[0,.81,.65,.44,.09,.23,.28,.1,.04,.018,.05,.042,.025,0,.055,.04]},
    tempest:{idle:91,rise:201,boost:144,lag:.075,beat:1.68,air:.29,
      partials:[0,.64,.05,.24,.33,.025,.09,.05,.22,.038,.012,.08,.054]}
  }
  const rotorFor=c=>Object.hasOwn(turbines,c.podModel)?turbines[c.podModel]:turbines.vector
  const turbineHz=(voice,speed,load,boost)=>voice.idle+voice.rise*clip(speed/90)+28*clip(load)+(boost?voice.boost:0)
  function build(ctx,stock,place,chaos){
    const bus=ctx.createGain()
    const faders={},levels=[]
    function fader(name,output=bus){
      const node=ctx.createGain()
      node.gain.value=mix[name]
      node.connect(output)
      const group=faders[name]??=[]
      group.push(node.gain)
      return node
    }
    bus.gain.value=0
    const main=fader('master',ctx.destination)
    bus.connect(main)
    // Route the spotter outside the engine ducking bus. Both voice and
    // speaker faders remain live for the duration of a transmission.
    let receiver=stock&&ctx.decodeAudioData?fader('spotter',main):null
    if(receiver)loadRadio(ctx)
    const room=place?{place}:null
    const field=reflections(ctx,bus,room)
    if(place==='monaco')room.tail=tunnel(ctx,field,bus)
    // Route scheduled effects through the same controls as continuous
    // sounds. Dry and reflected paths keep their original sound placement.
    const exhaustBus=fader('engine',field),tires=fader('tires')
    const impact=fader('impact'),debris=fader('impact',field)
    const trackside=fader('trackside')
    const period=stock?512:256
    const cycle=pressureSample(ctx,stock,chaos)
    // Reuse the AudioContext across series. Never leave an inaudible
    // second engine graph running in the background on mobile.
    const sources=[]
    function sourceNode(node){sources.push(node);return node}
    function dispose(){
      bus.disconnect?.()
      for(const node of sources){
        node.stop?.()
        node.disconnect?.()
      }
    }
    function firing(offset){
      const source=sourceNode(ctx.createBufferSource())
      source.buffer=cycle;source.loop=true
      source.playbackRate.value=(stock?12:30)*period/ctx.sampleRate
      source.start(0,offset*cycle.length/ctx.sampleRate)
      return source
    }
    function voice(source,filter,freq,q=0,output=bus){
      const level=ctx.createGain()
      levels.push(level.gain)
      level.gain.value=0
      if(filter){
        const tone=ctx.createBiquadFilter()
        tone.type=filter;tone.frequency.value=freq;tone.Q.value=q
        source.connect(tone);tone.connect(level)
      }else source.connect(level)
      level.connect(output)
      return level.gain
    }
    const motor=sourceNode(ctx.createOscillator())
    const wave=exhaust(ctx,stock)
    motor.setPeriodicWave(wave)
    const intake=ctx.createBiquadFilter()
    intake.type='lowpass';intake.Q.value=-2
    motor.connect(intake)
    const body=voice(intake,null,0,0,exhaustBus)
    const pulses=firing(0)
    const collector=ctx.createBiquadFilter()
    collector.type='lowpass';collector.frequency.value=4800;collector.Q.value=-1
    pulses.connect(collector)
    const bark=voice(collector,null,0,0,exhaustBus)
    const chest=voice(pulses,'bandpass',stock?275:515,.86,exhaustBus)
    // Broader intake resonance opens under load and breaks up on lift.
    const trumpets=voice(pulses,'bandpass',stock?1060:1490,1.25,exhaustBus)
    const box=sourceNode(ctx.createOscillator())
    const gears=voice(box,null,0,0,fader('gearbox'))
    const rumble=sourceNode(ctx.createOscillator())
    // Blend crank rotation and the note of an individual bank. This layer
    // stays prominent at idle and under engine braking, below the high howl.
    rumble.setPeriodicWave(stock?ctx.createPeriodicWave(
      new Float32Array([0,.1,.6,.37,-.48,.32,.23,-.14,.22]),
      new Float32Array([0,.18,.21,.37,.12,.15,-.13,.06,.07])
    ):ctx.createPeriodicWave(
      new Float32Array([0,.12,.82,.18,-.09,.61,.12,-.06]),
      new Float32Array([0,.18,.1,-.1,.06,.27,-.07,.05])
    ))
    const bass=voice(rumble,null,0,0,exhaustBus)

    // One loop supplies all filtered noise. Keep audio independent of the
    // simulation's random stream so switching sound never changes a race.
    const data=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const pcm=data.getChannelData(0)
    let seed=823
    for(let i=0;i<pcm.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      pcm[i]=seed/2147483648-1
    }
    const noise=sourceNode(ctx.createBufferSource())
    noise.buffer=data;noise.loop=true
    const wind=voice(noise,'lowpass',780,-3,fader('wind'))
    const air=voice(noise,'bandpass',2500,.7)
    const crackle=voice(noise,'bandpass',stock?445:620,.6,exhaustBus)
    // Small, a-rate crank speed fluctuations keep long full-throttle
    // stretches alive even when the visual frame rate drops on a phone.
    if(motor.detune&&pulses.detune){
      const drift=ctx.createBiquadFilter(),depth=ctx.createGain()
      drift.type='lowpass';drift.frequency.value=38
      depth.gain.value=202
      noise.connect(drift);drift.connect(depth)
      for(const src of [motor,pulses,rumble,box])depth.connect(src.detune)
    }
    const tread=ctx.createBiquadFilter()
    tread.type='bandpass';tread.frequency.value=930;tread.Q.value=.8
    noise.connect(tread)
    const dirt=voice(tread,null,0,0,tires)
    const scrape=voice(noise,'bandpass',1750,.45,impact)
    // A single set of voices for a pileup, using the same noise loop.
    const crush=voice(noise,'bandpass',325,.85,debris)
    const snap=voice(noise,'bandpass',3640,.72,debris)
    const blast=voice(noise,'lowpass',170,-.75,debris)
    const flame=voice(noise,'bandpass',405,.54,debris)
    const grind=voice(noise,'bandpass',1180,.96,debris)
    const ring=ctx.createBiquadFilter()
    ring.type='bandpass';ring.Q.value=10
    noise.connect(ring)
    const clatter=voice(ring,null,0,0,debris)
    const socket=ctx.createBiquadFilter()
    socket.type='bandpass';socket.Q.value=6
    noise.connect(socket)
    const wrench=voice(socket,null,0,0,trackside)
    // A broad scrub underneath a narrow, pitch-varying tire resonance.
    const tire=voice(noise,'bandpass',1420,2,tires)
    const squeal=ctx.createBiquadFilter()
    squeal.type='bandpass';squeal.Q.value=18
    noise.connect(squeal)
    const rubber=voice(squeal,null,0,0,tires)
    // A fixed pool shares the pressure sample and noise with the player.
    // Different headers and phase offsets keep a pack from phasing in unison.
    const traffic=Array.from({length:5},(_,i)=>{
      const engine=sourceNode(ctx.createOscillator()),level=ctx.createGain()
      levels.push(level.gain)
      const pan=ctx.createStereoPanner?.()
      level.gain.value=0
      engine.setPeriodicWave(wave)
      const burst=firing(.13+i*.177),throat=ctx.createGain(),tone=ctx.createGain()
      const pass=ctx.createBiquadFilter(),air=ctx.createBiquadFilter(),wash=ctx.createGain()
      tone.gain.value=stock?1.04:.86;throat.gain.value=stock?2:2.25;wash.gain.value=0
      pass.type='lowpass';pass.frequency.value=4300;pass.Q.value=-1.5
      air.type='bandpass';air.frequency.value=970+i*61;air.Q.value=.6
      engine.connect(tone);tone.connect(pass)
      burst.connect(throat);throat.connect(pass)
      noise.connect(air);air.connect(wash);wash.connect(pass)
      pass.connect(level)
      if(pan){level.connect(pan);pan.connect(field)}
      else level.connect(field)
      engine.start()
      return {engine,pass,index:i,tone:tone.gain,throat:throat.gain,kind:stock?'stock':'formula',
        level:level.gain,freq:engine.frequency,rate:burst.playbackRate,filter:pass.frequency,
        wash:wash.gain,pan:pan?.pan,key:null,revs:transmission({},stock)}
    })
    // A mixed field still gets five passing voices. The road engines and
    // turbines reuse each slot's oscillator, filter, panner and air rush.
    const other=chaos?exhaust(ctx,!stock):null
    // Vehicle theft changes the note of an existing voice. Keep the
    // engine spectra shared across all five passing slots and the player.
    const spectra=new Map()
    function roadWave(spec){
      if(!spectra.has(spec))spectra.set(spec,exhaust(ctx,false,spec))
      return spectra.get(spec)
    }
    let active=null
    function selectMotor(spec){
      if(spec===active)return
      motor.setPeriodicWave(spec?roadWave(spec):wave)
      active=spec
    }
    function quadVoice(){
      const src=sourceNode(ctx.createBufferSource())
      src.buffer=quadSample(ctx);src.loop=true
      const tone=ctx.createBiquadFilter()
      tone.type='lowpass';tone.frequency.value=1800
      src.connect(tone)
      const level=voice(tone,null,0,0,exhaustBus)
      src.start()
      return {rate:src.playbackRate,filter:tone.frequency,level}
    }
    const auxiliary=()=>toyTone('sine',3850,exhaustBus)
    // A pod-to-pod swap changes the waveform on existing oscillators.
    // Cache each spectrum once per graph, even in a 22-pod field.
    const blades=new Map()
    function turbine(profile){
      if(!blades.has(profile)){
        const amplitudes=new Float32Array(profile.partials)
        blades.set(profile,ctx.createPeriodicWave(new Float32Array(amplitudes.length),amplitudes))
      }
      return blades.get(profile)
    }
    // A close pair of pulses gives the bike a raspy, uneven twin note.
    const twin=chaos?ctx.createPeriodicWave(new Float32Array(18),
      new Float32Array([0,.52,.73,-.14,.36,.12,-.08,.21,.11,-.17,.05,.09,.13,0,-.05,.08,0,.04])):null
    function bikeVoice(){
      const src=sourceNode(ctx.createOscillator())
      src.setPeriodicWave(twin)
      const level=voice(src,'lowpass',3240,-1,exhaustBus)
      src.start()
      return {pitch:src.frequency,level}
    }
    const loops=chaos?globalThis.CircusAudio?.teamLoops?.(ctx):null
    function team(output=exhaustBus,index=5){
      if(!loops)return
      function track(buffer,offset){
        const src=sourceNode(ctx.createBufferSource())
        src.buffer=buffer;src.loop=true
        const gain=voice(src,null,0,0,output)
        src.start(0,offset)
        return {gain,rate:src.playbackRate}
      }
      return {hoof:track(loops.hoof,index*.785),wheel:track(loops.wheel,index*.413)}
    }
    // Loose horses can outlive the chariot. Give the closest runner a
    // single independent loop, panned with the rest of trackside audio.
    function strayVoice(){
      if(!loops)return
      const src=sourceNode(ctx.createBufferSource()),pan=ctx.createStereoPanner?.()
      src.buffer=loops.hoof;src.loop=true
      pan?.connect(trackside)
      const level=voice(src,null,0,0,pan||trackside)
      src.start(0,.321)
      return {level,rate:src.playbackRate,pan:pan?.pan}
    }
    function nacelles(profile){
      return [-1,1].map(side=>{
        const rotor=sourceNode(ctx.createOscillator()),pan=ctx.createStereoPanner?.()
        if(pan){pan.pan.value=side*.46;pan.connect(exhaustBus)}
        rotor.setPeriodicWave(turbine(profile))
        const gain=voice(rotor,null,0,0,pan||exhaustBus)
        rotor.start()
        return {gain,pitch:rotor.frequency,side,profile,rotor}
      })
    }
    function swap(v,b,set){
      const kind=b.kind,profile=kind==='pod'?rotorFor(b):kind==='tuner'?profileFor(kind,b.tunerModel):null
      if(v.kind===kind&&(!profile||v.profile===profile))return
      const pod=kind==='pod',horses=kind==='chariot',v8=kind==='stock',bike=kind==='bike'
      const spec=profileFor(kind,b.tunerModel)
      if(horses)v.team??=team(v.pass,v.index)
      else v.engine.setPeriodicWave(pod?turbine(profile):bike?twin:spec?roadWave(spec):v8===stock?wave:other)
      set(v.tone,horses?0:pod?.85:bike?1.26:spec?1.32:v8?1.04:.86,.01)
      set(v.throat,horses||pod||bike?0:spec?1.55:v8?2:2.25,.01)
      if(!horses&&v.team){
        set(v.team.hoof.gain,0,.01)
        set(v.team.wheel.gain,0,.01)
      }
      v.kind=kind;v.profile=profile
    }
    // The rest of a superspeedway pack blends into two bands of distant
    // roar. Reuse the noise loop and keep the five individual pass-bys.
    const pack=stock?[.5,1].map(order=>{
      const band=ctx.createBiquadFilter()
      band.type='bandpass';band.Q.value=3.6;band.frequency.value=490*order
      noise.connect(band)
      return {pitch:band.frequency,level:voice(band,null,0,0,field),order}
    }):null
    const nearest=traffic.map(()=>({}))
    const soles=voice(noise,'lowpass',435,1,trackside)
    const shell=voice(noise,'bandpass',1270,2.6,fader('trackside',field))
    const thud=sourceNode(ctx.createOscillator())
    const knock=voice(thud,null,0,0,impact)
    // Keep the little motor, individual horns and the shutter on the same
    // trackside bus as the footsteps, even when the car has retired.
    function toyTone(type,cutoff,output=trackside){
      const osc=sourceNode(ctx.createOscillator())
      osc.type=type
      const level=voice(osc,'lowpass',cutoff,-2.6,output)
      osc.start()
      return {pitch:osc.frequency,level,last:0}
    }
    // Create these voices only when the relevant side game starts.
    // Respawning, honking and bouncing never allocate another source.
    let sample,rotorLoop
    function kartVoice(index,helicopter=false){
      const local=index===0
      const src=sourceNode(ctx.createBufferSource())
      src.buffer=helicopter?(rotorLoop??=rotorSample(ctx)):(sample??=kartSample(ctx))
      src.loop=true
      const pan=local?null:ctx.createStereoPanner?.()
      pan?.connect(field)
      const valve=ctx.createBiquadFilter()
      valve.type='lowpass';valve.Q.value=-.7
      src.connect(valve)
      const level=voice(valve,null,0,0,local?exhaustBus:pan||field)
      src.start(0,index*.08)
      return {level,filter:valve.frequency,rate:src.playbackRate,pan:pan?.pan}
    }
    function midwayVoices(){
      return {ball:toyTone('sine',900),duck:toyTone('sawtooth',1290)}
    }
    // One siren, one low rotor pulse train, one diesel with a loose
    // tread rattle. Pan the nearest of each through the trackside mix.
    function patrolVoice(index){
      const pan=ctx.createStereoPanner?.(),osc=sourceNode(ctx.createOscillator())
      pan?.connect(trackside)
      if(!index)osc.type='triangle'
      else{
        const harmonics=index===1?[0,.13,.26,.63,.71,.52,.36,.24,.12,.14,.07,.09,.05,.02]:
          [0,.48,.73,-.31,.19,.02,-.06,.17,.04,.13,.05,.15,-.09,.04,0,.08]
        osc.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics)))
      }
      const level=voice(osc,'lowpass',index?1120:2150,-2,pan||trackside)
      osc.start()
      return {pitch:osc.frequency,level,pan:pan?.pan}
    }
    // Each effects strip can combine tuned springs, low thuds, hiss and
    // a scattering of bright fragments. Allocate only on the first event.
    function impactVoice(){
      const air=ctx.createBiquadFilter(),pan=ctx.createStereoPanner?.(),gain=ctx.createGain()
      air.type='lowpass';air.Q.value=-3
      gain.gain.value=0;levels.push(gain.gain)
      gain.connect(air);air.connect(pan||impact);pan?.connect(impact)
      const rush=ctx.createBiquadFilter()
      rush.type='bandpass';rush.Q.value=1.65;noise.connect(rush)
      const wind=voice(rush,null,0,0,gain)
      const fire=voice(noise,'bandpass',608,.94,gain)
      const rumble=voice(noise,'lowpass',256,-.8,gain)
      const crack=voice(noise,'highpass',3140,-1,gain)
      const spring=toyTone('triangle',2100,gain),boom=toyTone('sine',435,gain)
      const gates=[wind,fire,rumble,crack,spring.level,boom.level]
      function clear(time){
        for(const level of gates){
          level.cancelScheduledValues(time)
          level.setTargetAtTime(0,time,.004)
        }
        for(const p of [rush.frequency,spring.pitch,boom.pitch])p.cancelScheduledValues(time)
      }
      return {gain:gain.gain,air:air.frequency,pan:pan?.pan,wind,sweep:rush.frequency,
        fire,rumble,crack,spring,boom,clear}
    }
    // Each musician gets a reusable set of strings or drum heads, with
    // independent dynamics and stereo placement. No new nodes per note.
    let pickup,lead,cymbal,brass
    function musician(){
      const output=ctx.createGain(),pan=ctx.createStereoPanner?.()
      output.gain.value=0;levels.push(output.gain)
      // One air filter for the entire instrument, including pick attack
      // and cymbals. The mono path keeps the same distance and faders.
      const air=ctx.createBiquadFilter()
      air.type='lowpass';air.Q.value=-3;air.frequency.value=14500
      output.connect(fader('music',air))
      air.connect(pan||bus);pan?.connect(bus)
      if(!pickup){
        // Pluck and pickup positions notch different partials. Roll off
        // high harmonics as a small, slightly overdriven cabinet would.
        const wave=new Float32Array(23)
        for(let i=1;i<wave.length;i++)wave[i]=sin(i*.59)*sin(i*.83)*exp(-i*.147)/i**.6
        pickup=ctx.createPeriodicWave(new Float32Array(wave.length),wave)
        // The lead string has a stronger fundamental and clipped odd
        // harmonics. A cymbal uses the same oscillator for densely spaced
        // metallic modes under the filtered wash of stick noise.
        const string=new Float32Array([0,1,.22,.54,-.13,.26,.08,.11,-.07,.09,.02,.035])
        lead=ctx.createPeriodicWave(new Float32Array(string.length),string)
        const metal=new Float32Array(59)
        for(let i=9;i<metal.length;i++)metal[i]=sin(i*i*.417)*(.3+.7*sin(i*1.8)**2)
        cymbal=ctx.createPeriodicWave(new Float32Array(metal.length),metal)
      }
      const notes=Array.from({length:4},(_,i)=>{
        const osc=sourceNode(ctx.createOscillator())
        const level=voice(osc,'lowpass',i===3?5600:3850,-1,output)
        osc.start()
        return {osc,pitch:osc.frequency,level}
      })
      const pick=voice(noise,'highpass',6320,-1,output)
      const snare=voice(noise,'bandpass',2430,.84,output)
      const gates=[pick,snare,...notes.map(n=>n.level)]
      function reset(time,instrument){
        for(const level of gates){
          level.cancelScheduledValues(time)
          level.setTargetAtTime(0,time,.004)
        }
        for(const n of notes){
          n.pitch.cancelScheduledValues(time)
          if(instrument==='guitar')n.osc.setPeriodicWave(n===notes[3]?lead:pickup)
          else if(instrument==='ritmo'){
            if(n===notes[0])n.osc.type='sine'
            else if(n===notes[1])n.osc.type='triangle'
            else{
              brass??=ctx.createPeriodicWave(new Float32Array(10),new Float32Array([0,1,.79,.58,.41,.24,.28,.14,.11,.06]))
              n.osc.setPeriodicWave(brass)
            }
          }else if(instrument==='drums'){
            if(n===notes[3])n.osc.setPeriodicWave(cymbal)
            else n.osc.type='sine'
          }
        }
        this.instrument=instrument
        this.beat=-1
        this.strike=0
      }
      return {level:output.gain,pan:pan?.pan,air:air.frequency,notes,pick,snare,reset}
    }
    // Share the strongest local burst, much like the other impact audio.
    function effects(){
      return {spray:voice(noise,'highpass',3110,-1,trackside),
        drag:voice(noise,'bandpass',670,.8,trackside),
        jet:voice(noise,'lowpass',1130,-2,exhaustBus),
        spool:toyTone('triangle',1820,exhaustBus)}
    }
    const wheels=toyTone(stock?'sawtooth':'triangle',stock?520:1330)
    const hornVoice=()=>toyTone('square',stock?870:1790)
    const lockVoice=()=>({...toyTone('triangle',2360),click:voice(noise,'bandpass',2580,1.8,trackside)})
    const sides=[{horn:hornVoice()},{horn:hornVoice()},{},{}]
    // Reserve all four player voices. Only the nearest AI kart and
    // nearest active runner need additional continuous sounds.
    if(chaos)sides.push({ai:true},{ai:true})
    const shutter=voice(noise,'highpass',3010,-1.2,trackside)
    if(room){
      // The crowd and the scenery share the race's noise source. Keep
      // the two sound fields apart, including on a mono-only device.
      const group=ctx.createStereoPanner?.(),land=ctx.createStereoPanner?.()
      group?.connect(trackside);land?.connect(trackside)
      room.crowdPan=group?.pan;room.landPan=land?.pan
      room.crowd=voice(noise,'bandpass',515,2.85,group||trackside)
      room.cheer=voice(noise,'bandpass',1040,4.2,group||trackside)
      const foundry=place==='foundry',canyon=place==='canyon'||place==='mesa'
      const harbor=place==='endurance'||place==='monaco'
      room.wash=voice(noise,'lowpass',place==='monaco'?480:foundry?350:canyon?680:860,-2.4,land||trackside)
      room.rustle=voice(noise,'bandpass',place==='monaco'?1530:foundry?4200:canyon?1900:2950,.95,land||trackside)
      // One quiet local accent. A boat's two low notes, a pair of fan
      // horns, or a resonant drum, grouped with the appropriate scenery.
      const horn=sourceNode(ctx.createOscillator())
      const harmonics=foundry?[0,.5,.69,.07,.11,.5,.02,.1,0,0,0,.15]:
        canyon?[0,1,0,.14,0,.01]:harbor?[0,0,0,1,.76,.07,.46,.03,.28,.17]:
        place==='imola'?[0,0,0,0,1,.6,0,0,.47,.05,.33,.05,.18]:[0,1,.45,.12,.19,.04]
      horn.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics)))
      room.accent=voice(horn,null,0,0,(harbor||canyon||foundry||place==='forest'?land:group)||trackside)
      room.note=horn.frequency;horn.start()
      if(room.tail)levels.push(room.tail)
    }
    for(const v of [motor,box,rumble,noise,thud])v.start()
    return {get paceBus(){return receiver??=fader('spotter',main)},
      ctx,stock,chaos,swap,team,strayVoice,nacelles,turbine,receiver,dispose,faders,levels,room,pack,traffic,nearest,soles,shell,history:new Map(),elapsed:0,cycleRate:period/ctx.sampleRate,
      selectMotor,quadVoice,auxiliary,tread:tread.frequency,
      kartVoice,bikeVoice,midwayVoices,patrolVoice,impactVoice,chime:()=>toyTone('sine',2460),sides,aiEvents:[],hornVoice,lockVoice,musician,effects,blast,flame,grind,
      broken:new Map(),crush,snap,clatter,ring:ring.frequency,wheels,shutter,
      burn:pulses.playbackRate,bark,chest,colour:collector.frequency,tire,rubber,resonance:squeal.frequency,master:bus.gain,motor:motor.frequency,gate:intake.frequency,
      gearbox:box.frequency,low:rumble.frequency,bump:thud.frequency,
      body,trumpets,gears,bass,wind,air,crackle,dirt,scrape,knock,wrench,spin:socket.frequency}
  }

  // Signed side and extent of the spectator banks, in lap metres. Fade
  // across the lap seam so a runner can turn back past the finish line.
  const stands={
    endurance:[[-230,220,-1],[4100,4370,1]],
    mesa:[[-140,110,1]],
    forest:[[-155,160,-1]],
    isleman:[[-410,300,-1],[4510,4810,1],[8180,8620,-1],[12190,12400,1],[21900,22400,-1],
      [27080,27430,1],[30860,31150,-1],[37650,38250,1],[57100,57310,-1]],
    mugello:[[-174,174,1],[700,940,-1],[3160,3430,1]],
    lemans:[[-300,170,-1],[526,700,1],[6980,7220,-1],[9450,9600,1],[13010,13270,1]],
    canyon:[[-242,230,-1]],
    foundry:[[-185,242,1]],
    sonoma:[[-245,170,-1],[384,501,-1],[1310,1490,-1],[2705,2885,-1]],
    suzuka:[[-252,184,-1],[450,1090,-1],[1240,1450,-1],[2680,2980,-1],[5120,5555,-1]],
    imola:[[-252,184,1],[636,902,1],[1670,1900,-1],[2820,3130,-1],[3950,4450,1]],
    monaco:[[-210,160,-1],[2330,2930,1]]
  }
  function cover(s){
    if(!Number.isFinite(s))return 0
    const p=at(s)
    return p.tunnel||p.underpass?1:0
  }
  function ambience(room,c,t,set){
    const car=(c.walk?.kart&&c.kart)||c.walk||c,monaco=room.place==='monaco',italy=room.place==='imola'
    // The sound preview is deliberately neutral for A/B comparisons.
    if(c.id===-1||car.park||!Number.isFinite(car.s)){
      for(const param of [room.crowd,room.cheer,room.wash,room.rustle,room.accent,room.tail])if(param)set(param,0)
      if(room.early)set(room.early,1)
      return 0
    }
    const position=wrap(car.s),roof=cover(position)
    function zone(a,b,fade){
      const x=position-(a+b)/2
      const d=Math.abs(x-L*Math.round(x/L))
      return clip(1+((b-a)/2-d)/fade)
    }
    let crowd=0,side=0
    for(const [a,b,direction] of stands[room.place]){
      const amount=zone(a,b,140)
      if(amount>crowd){crowd=amount;side=direction}
    }
    const water=monaco?zone(1910,2985,150):italy?zone(255,1435,125):
      room.place==='endurance'?max(zone(510,2370,130),zone(2700,4080,140)):
      room.place==='forest'?zone(2800,3390,150):0
    const face=car===c.walk?1:cos(car.yaw||0)
    const cheer=(.38+.62*room.activity)*(.86+.12*sin(t*4.2)+.13*sin(t*2.35))
    const proximity=clip(.5+(car.t||0)*side/30)
    const fans=crowd*cheer*(1-roof)*(.65+.70*proximity)
    if(room.crowdPan)set(room.crowdPan,face*side*.58*crowd,.16)
    if(room.landPan)set(room.landPan,face*(water?(italy?.55:-.62)*water:.34*sin(position*.017)),.23)
    set(room.crowd,fans*.17,.18)
    set(room.cheer,fans*(.088+.029*sin(t*11.2)),.13)
    // Exposure and reflection follow the course even on foot. The same
    // two noise beds and one accent keep the audio graph fixed in size.
    const air=(1-roof)*(.70+.18*sin(t*1.34)+.12*cos(t*3.1))
    let echo=monaco?1.52:.67,wash=.015+water*.054
    let leaves=monaco?.027*water:italy?.015:.009+.007*max(zone(1180,1670,150),zone(2800,4460,180))
    if(room.place==='endurance'){
      const call=(t+5)%31.2
      echo=.84-.38*water
      leaves=.012+.025*water
      set(room.note,51+.22*sin(t*4))
      set(room.accent,.014*water*clip(call*6)*clip((2.1-call)*3),.13)
    }else if(room.place==='forest'){
      // Pines damp the exhaust and reveal the river as the route dives.
      const chirp=(t+2.1)%10.4
      echo=.27+.21*crowd
      leaves=.033+.041*water
      set(room.note,1330+380*sin(chirp*17)+110*sin(chirp*33),.02)
      set(room.accent,.004*air*(1-crowd)*(chirp<.52?sin(chirp*12)**4:0),.022)
    }else if(room.place==='mesa'){
      const gust=air*air*(1-crowd)
      echo=.34+.42*zone(800,1410,150)
      wash=.041+.031*gust
      leaves=.011+.035*gust
      set(room.note,208+57*sin(t*.71)+19*sin(t*3),.18)
      set(room.accent,.007*gust,.14)
    }else if(room.place==='canyon'){
      // Narrow cuts reflect the field. Up on the plateau a slow,
      // pitching whistle follows the gusts, panned across the valley.
      const walls=max(zone(800,2000,210),zone(5200,6200,210))
      const plateau=zone(3100,4200,420)
      echo=.51+1.2*walls
      wash=.03+.025*plateau
      leaves=.016+.026*plateau
      set(room.note,298+64*sin(t*.86)+16*sin(t*3.5),.13)
      set(room.accent,.007*air*air*(.19+plateau),.22)
    }else if(room.place==='foundry'){
      // Follow each pump stroke through the steam pipes, then the slower
      // furnace rumble and the rising blade passage on the descent.
      const pipes=zone(650,1750,130),furnaces=zone(2600,3600,210),fans=zone(3600,4800,160)
      const stroke=exp(-4*(t%1.37)),fan=.5+.5*sin(19*t)
      echo=1.26+.41*pipes
      wash=.065+.056*furnaces
      leaves=.009+.066*pipes*stroke+.022*fans*fan
      set(room.note,63+4*stroke+fans*(54+21*fan),.05)
      set(room.accent,.012+.017*furnaces+.013*fans*fan,.06)
    }else if(room.place==='isleman'){
      const mountain=zone(39500,55500,1300),bell=(t+3.4)%9.3
      echo=.42+.48*crowd
      wash=.018+.057*mountain
      leaves=.011+.023*mountain
      set(room.note,746+120*(bell%.31),.036)
      set(room.accent,.012*fans*(bell<.83?exp(-13*(bell%.31)):0),.035)
    }else if(room.place==='lemans'){
      const chicane=zone(12900,13400,180),call=(t+1.2)%13
      echo=.66+chicane*.54
      leaves=.008+.01*zone(1620,12230,840)
      set(room.note,call<.37?187:232,.025)
      set(room.accent,.012*fans*(call<.31||call>.42&&call<1.16?1:0),.05)
    }else if(room.place==='mugello'){
      const drum=(t+1.8)%12,pulse=exp(-13*(drum%.36))
      set(room.note,87+52*pulse,.023)
      set(room.accent,.023*fans*(drum<2.53?pulse:0),.029)
    }else if(monaco){
      const call=(t+6.3)%25.7
      set(room.note,43+.18*sin(t*5))
      set(room.accent,.013*water*(1-roof)*clip(call*5)*clip((1.65-call)*3),.09)
    }else if(room.place==='sonoma'){
      // A whistle rises from the banks around Turn 7 and the last hairpin.
      const call=(t+7.1)%14.7
      set(room.note,730+107*sin(call*5.5))
      set(room.accent,.008*fans*clip(call*6)*clip((.64-call)*7),.05)
    }else if(italy){
      const call=(t+14.1)%19.8
      set(room.note,92+.6*sin(t*22)+.28*sin(t*4.6))
      set(room.accent,.010*fans*(call<.27||call>.50&&call<1.06?1:0),.044)
    }else{
      const beat=(t+2.1)%11.7,pulse=exp(-12*(beat%.44))
      set(room.note,109+43*pulse,.025)
      set(room.accent,.019*fans*(beat<2.6?pulse:0),.025)
    }
    set(room.wash,air*wash,.2)
    set(room.rustle,air*leaves,.15)
    // Round the change over a few metres at the portal, letting the tail
    // spill out behind the car as it emerges into the harbour.
    const enclosed=(cover(car.s-6)+2*roof+cover(car.s+6))/4
    if(room.early)set(room.early,echo+crowd*.58+enclosed*1.45,.038)
    if(room.tail)set(room.tail,.93*enclosed,roof?.033:.092)
    return enclosed
  }

  // Sound travels across the infield. Project each velocity onto the
  // listener-to-source ray, even on an opposite straight or another lap.
  function pose(car,s=car.s){
    if(car.park){
      const v=(car.reverse?-1:1)*car.v,u=car.u||0,c=cos(car.yaw||0),r=sin(car.yaw||0)
      return {x:s,y:car.t,a:0,height:car.z||0,roof:0,speed:car.v,
        vx:v*c-u*r,vy:v*r+u*c,vz:car.vz||0,pedal:car.pedal||0}
    }
    const p=typeof point==='function'?point(s,car.t):{x:s,y:car.t,a:0,height:0}
    p.roof=sound?.room?cover(s):0
    const forward=car.slide?.along??car.skating?.along??(car.reverse?-1:1)*car.v*cos(car.yaw||0),lateral=car.u||0
    const ca=cos(p.a),sa=sin(p.a)
    p.vx=forward*ca-lateral*sa;p.vy=forward*sa+lateral*ca
    p.speed=car.v;p.pedal=pitInput(car,car.pedal??(car.v>1?.8:0))
    // Keep a value copy for propagation delay. The drivetrain mutates
    // the same object on subsequent ticks, including while coasting.
    if(car.trans)p.trans={mode:car.trans.mode,gear:car.trans.gear,rev:car.trans.rev}
    if(car.jumpZ>0){p.jumpZ=car.jumpZ;p.height+=car.jumpZ}
    return p
  }
  const range2=(a,b)=>(b.x-a.x)**2+(b.y-a.y)**2+(b.height-a.height)**2
  // Keep ten seconds of source positions and throttle at 20 Hz per car.
  // A gear change across the lake should arrive seconds after it happened.
  // Use the emission time for position too so pan and pitch agree.
  function heard(s,key,listener,current){
    const now=s.elapsed
    let h=s.history.get(key)
    if(!h){
      h={samples:[],first:0,size:0,out:{}}
      s.history.set(key,h)
    }
    const ring=h.samples
    if(!h.size||now-h.last>=.05){
      if(h.size===208){h.first=(h.first+1)%208;h.size--}
      const index=(h.first+h.size++)%208
      current.time=now
      ring[index]=current;h.last=now
    }
    if(h.size<2)return current
    // Binary search for the last sample whose sound has reached the ear.
    // A race car moves much slower than sound so arrivals stay ordered.
    let left=0,right=h.size
    while(left+1<right){
      const mid=(left+right)>>1,p=ring[(h.first+mid)%208]
      if(range2(listener,p)<=((now-p.time)*343)**2)left=mid
      else right=mid
    }
    const a=ring[(h.first+left)%208],b=right===h.size?current:ring[(h.first+right)%208]
    const early=now-a.time-Math.sqrt(range2(listener,a))/343
    const late=(b===current?now:b.time)-now+Math.sqrt(range2(listener,b))/343
    if(early<=0)return a
    const f=clip(early/max(1e-6,early+late)),out=h.out
    for(const field of dimensions)out[field]=a[field]+(b[field]-a[field])*f
    out.trans=a.trans;out.jumpZ=a.jumpZ
    return out
  }
  const dimensions=['x','y','height','vx','vy','speed','pedal','roof']
  // Damage survives network snapshots, silence and retirement. Establish
  // a baseline on first sight, then play only newly torn sections.
  // Bits 0–4 hold structural losses. These two extra bits latch the
  // pressure wave and the first landing without changing the race state.
  const blastBit=32,landBit=64
  function separated(s,c,roll){
    const key=c.vehicleId??c.id??c,mask=(c.d.broken|0)|(c.d.blast?blastBit:0)|(roll&&c.retired>=roll.land?landBit:0)
    const before=s.broken.get(key)
    if(before===mask)return 0
    s.broken.set(key,mask)
    return before==null?0:mask&~before
  }
  function breakup(s,mask,volume,delay){
    const t=s.ctx.currentTime+delay
    for(const level of [s.crush,s.snap,s.clatter,s.ring])level.cancelScheduledValues(t)
    s.clatter.setTargetAtTime(0,t,.005)
    function pulse(level,after,gain,length){
      level.setTargetAtTime(gain*volume,t+after,.001)
      level.setTargetAtTime(0,t+after+.006,length)
    }
    // The frame buckles first. Stagger the sharp cracks as each piece
    // separates, then let lighter fragments skip and ring on the road.
    const heavy=!!(mask&8)
    pulse(s.crush,0,heavy?.56:.36,.07)
    if(mask&16)pulse(s.crush,.105,.32,.055)
    let offset=.004
    for(let bit=1;bit<=16;bit*=2)if(mask&bit){
      pulse(s.snap,offset,bit===8?.24:.17,.014)
      offset+=.014+.0019*bit
    }
    const scale=heavy?.78:1
    for(const [time,hz,gain] of [[.09,1050,.52],[.162,2370,.39],[.288,880,.33],
          [.343,1920,.31],[.46,1470,.24],[.624,2440,.16],[.78,1820,.105]]){
      s.ring.setTargetAtTime(scale*hz,t+time,.001)
      pulse(s.clatter,time,gain,.021)
    }
  }
  // A quick squeeze, a breath, then a second note as the bulb springs
  // back. The cooler gets a low descending honk, the stool a high squeak.
  // A snapshot can repeat a press for many frames. Schedule only its edge.
  function honk(voice,remaining,t,stock,gain,kart=false){
    const start=remaining>voice.last
    voice.last=remaining
    if(!start||!gain)return
    const {pitch,level}=voice
    pitch.cancelScheduledValues(t)
    level.cancelScheduledValues(t)
    if(kart==='bicycle'){
      for(const delay of [0,.085]){
        pitch.setTargetAtTime(1540,t+delay,.002)
        level.setTargetAtTime(.085*gain,t+delay,.002)
        level.setTargetAtTime(0,t+delay+.012,.076)
      }
      return
    }
    if(kart===true){
      // A tiny clown car. Two short chirps followed by a long droop.
      for(const [after,hz,tail,length] of [[0,500,669,.073],[.121,618,785,.081],[.235,571,164,.248]]){
        pitch.setTargetAtTime(hz,t+after,.003)
        pitch.setTargetAtTime(tail,t+after+.027,length*.42)
        level.setTargetAtTime(.112*gain,t+after,.006)
        level.setTargetAtTime(0,t+after+length,.018)
      }
      return
    }
    pitch.setTargetAtTime(stock?328:455,t,.003)
    pitch.setTargetAtTime(stock?257:634,t+.024,.029)
    level.setTargetAtTime(.113*gain,t,.008)
    level.setTargetAtTime(0,t+.121,.015)
    pitch.setTargetAtTime(stock?229:740,t+.18,.006)
    pitch.setTargetAtTime(stock?154:502,t+.25,.068)
    level.setTargetAtTime(.103*gain,t+.182,.009)
    level.setTargetAtTime(0,t+.358,.036)
  }
  function toys(s,w,t,set){
    const motor=s.wheels
    if(w?.scoot&&!w.hit&&w.ride==null){
      const u=clip(w.speed/19),boost=w.dash>0
      const rpm=(s.stock?49+105*u:158+287*u)*(boost?1.26:1)
      const wobble=sin(4*(w.stride||0))
      const spin=w.spin>0
      set(motor.pitch,spin?310+205*sin(35*w.spin):rpm*(1+.044*wobble),.022)
      set(motor.level,spin?.074:(.012+.038*u+(boost?.014:0))*(1+.22*wobble),.01)
      motor.active=true
    }else if(motor.active){
      set(motor.level,0,.03)
      motor.active=false
    }
    const flash=w?.camera?w.flash||0:0
    if(flash>(s.flash||0)){
      s.shutter.cancelScheduledValues(t)
      s.shutter.setTargetAtTime(.25,t,.001)
      s.shutter.setTargetAtTime(0,t+.005,.008)
      s.shutter.setTargetAtTime(.17,t+.061,.001)
      s.shutter.setTargetAtTime(0,t+.068,.016)
    }
    s.flash=flash
  }
  const distanceTo=(ear,p)=>Math.hypot(trackGap(ear,p),ear.t-p.t)
  const roots=[0,3,10,5,0,7,3,10] // E5 · G5 · D5 · A5, then a different ending
  const riff=[0,0,7,12,0,7,0,10]
  function hit(level,at,gain,decay){
    level.setTargetAtTime(gain,at,.002)
    level.setTargetAtTime(0,at+.012,decay)
  }
  function note(n,at,hz,gain,decay,end=hz){
    n.pitch.setTargetAtTime(hz,at,.0007)
    if(end!==hz)n.pitch.setTargetAtTime(end,at+.008,decay*.36)
    hit(n.level,at,gain,decay)
  }
  function play(b,i,t,part){
    const step=i%8,bar=Math.floor(i/8)%8
    const [low,mid,high]=b.notes
    if(b.instrument==='guitar'){
      const root=82.407*2**(roots[bar]/12)
      // A second guitarist plays a response up the neck. A third takes
      // the bass part and a fourth adds clipped, off-beat chords.
      const strong=step===0||step===4||step===3&&bar%2
      const f=root*2**(riff[step]/12)
      if(part===1)note(mid,t,2*f,.078,step%2?.104:.053)
      else if(part===2)note(low,t,strong?root*.5:root*.75,.119,.107)
      else if(!part||step%2){
        const hz=part?root*2:strong?root:f
        note(low,t,hz,strong?.122:.084,strong?.118:.047)
        note(mid,t+.006,hz*1.499,strong?.079:.062,.086)
        if(strong||part)note(high,t+.012,hz*2.003,.053,.086)
      }else return
      hit(b.pick,t,.029,.01)
    }else if(part===0){
      hit(b.pick,t,step%2?.058:.078,step===7?.092:.025)
      if(!step||step===4||step===5&&bar%2)note(low,t,157,.26,.085,48)
      if(step===2||step===6){
        note(mid,t,249,.118,.053,158)
        hit(b.snare,t,.29,.086)
      }
    }else if(part===1){
      if(step%3===1||step===6)note(high,t,step===6?127:183,.119,.097,91)
    }else if(part===2)hit(b.pick,t+.125,step%2?.078:.046,.021)
    else if(step%2)hit(b.snare,t,.107,.026)
  }
  // Each row is one take, in semitones above E4. The lead stays in E
  // minor while the palm-muted low strings follow the band's power chords.
  const bends=[
    [7,3,5,7,12,10,7],[10,7,5,3,7,5,0],
    [12,10,7,5,10,12,15],[5,3,0,3,7,10,12]
  ]
  const slides=[
    [0,3,7,5,10,7,3,0],[7,10,15,12,7,5,7,12],
    [3,7,10,12,15,10,7,5],[12,7,5,3,0,5,10,7]
  ]
  const runs=[
    [0,3,5,7,10,7,5,7,10,12,15,12,10,7,5,7,10,7,12],
    [12,10,7,5,3,0,3,5,7,5,3,5,7,10,7,10,12,15,12],
    [3,5,6,7,10,7,10,12,15,12,10,7,10,7,5,3,5,3,0],
    [7,3,5,0,3,5,7,10,12,10,7,10,12,15,12,10,7,10,7]
  ]
  const twins=[
    [0,3,5,7,10,12,10,7,5,7],[7,5,3,0,3,5,7,10,12,10],
    [3,7,5,3,0,7,10,12,10,7],[12,10,7,10,5,7,5,3,5,0]
  ]
  const bendTicks=[0,3,4,7,8,10,12],slideTicks=[0,2,4,7,8,10,12,14]
  const twinTicks=[0,2,3,5,6,8,10,11,12,14]
  function pluck(b,t,pitch,len,level,from=0,bend=false){
    const n=b.notes[3],hz=329.628*2**(pitch/12),duration=.125*len
    n.pitch.setTargetAtTime(hz*2**(from/12),t,.001)
    if(from)n.pitch.setTargetAtTime(hz,t+(bend?.045:.01),min(.05,duration*.15))
    // Ease into wide vibrato on sustained notes only, after the slide.
    for(let u=.16,i=0;u<duration-.033;u+=.075,i++)
      n.pitch.setTargetAtTime(hz*(i%2?.983:1.018),t+u,.029)
    hit(b.pick,t,.031*level,.009)
    n.level.setTargetAtTime(.17*level,t,.002)
    n.level.setTargetAtTime(.064*level,t+.015,duration*.39)
    n.level.setTargetAtTime(0,t+duration*.87,.013)
  }
  function guitarStep(b,step,t,w,take){
    const [low,mid,high]=b.notes
    const bar=Math.floor(((w.soloAt||0)+step*.125)/2)%8
    const base=82.407*2**(roots[bar]/12)
    if(step%4===0||step===6||step===11){
      const strong=step%8===0
      note(low,t,base,strong?.104:.072,strong?.115:.052)
      if(strong)note(mid,t+.006,base*1.498,.059,.076)
    }
    if(w.phrase===3){
      const row=runs[take]
      if(step>=8&&step<12){
        // Hammer-ons and pull-offs at twice the picking speed.
        const i=8+(step-8)*2
        pluck(b,t,row[i],.5,.83)
        pluck(b,t+.0625,row[i+1],.5,.64,row[i]-row[i+1])
      }else if(step<15){
        const pitch=row[step<8?step:step+4]
        pluck(b,t,pitch,step===14?2:1,step%2?.74:1)
      }
      return
    }
    const ticks=w.phrase===4?twinTicks:w.phrase===2?slideTicks:bendTicks
    const i=ticks.indexOf(step)
    if(i<0)return
    const len=(ticks[i+1]??16)-step
    if(w.phrase===4){
      const pitch=twins[take][i]
      // Parallel thirds in E natural minor. Stagger the two strings by
      // the time it takes the pick to cross the fretboard.
      const third=pitch%12===3||pitch%12===10?4:3
      pluck(b,t,pitch,len,.84)
      note(high,t+.007,329.628*2**((pitch+third)/12),.092,len*.062)
    }else if(w.phrase===2){
      const row=slides[take],from=i?row[i-1]-row[i]:take%2?5:-7
      pluck(b,t,row[i],len,i%2?.76:1,from)
    }else{
      const pitch=bends[take][i],from=step===0||step===8?-2:step===12?2:0
      pluck(b,t,pitch,len,from?1:.78,from,true)
      if(from)note(high,t+.009,329.628*2**(pitch/12),.054,.114)
    }
  }

  // Rack to floor, number of snare strokes and kick doubles per sixteenth.
  // Reserve the last eighth for a unified hit and cymbal decay.
  const toms=[
    '00112012232233','30321231021023','10102021302313','20203131210123'
  ]
  const rolls=[
    '11112121222232','12121122123222','21122211122223','11212122212322'
  ]
  const kicks=[
    '11121112121221','21112111211122','11211211221211','12121121121112'
  ]
  // A different answer to the same cymbal accents in each take.
  // x = crash, h = closed hats, t = tom, s = snare, . = rest
  const crashes=[
    'xhtxshxhx.txss','xttxshx.xshxts','xshxhtxhx.hx.s','xhhxshxtx.tx.s'
  ]
  function drumStep(b,step,t,phrase,take){
    const [foot,skin,shell,metal]=b.notes
    const down=step%4===0
    function kick(at,gain=1){
      note(foot,at,172,.274*gain,.069,47)
    }
    function snare(at,gain=1){
      note(skin,at,254,.124*gain,.049,156)
      hit(b.snare,at,.303*gain,.056)
    }
    function tom(at,index,gain){
      const hz=[196,147,110,82][index]
      note(shell,at,hz*1.54,.202*gain,.074,hz)
      hit(b.snare,at,.084*gain,.013)
    }
    function crash(at,gain,choke=false){
      hit(b.pick,at,.182*gain,choke?.029:.208)
      note(metal,at,153+take*7,.145*gain,choke?.027:.165,135+take*7)
    }
    if(step===15)return
    if(step===14){
      kick(t)
      snare(t+.004)
      crash(t+.008,1)
    }else if(phrase===2){
      const count=+rolls[take][step]
      if(step%8===0)kick(t,.88)
      for(let i=0;i<count;i++){
        const accent=i===0&&down
        snare(t+i*.125/count,(.38+step*.035)*(accent?1.23:i?.68:1))
      }
      if(step===13)snare(t+.105,.56)
    }else if(phrase===3){
      kick(t,down?1:.86)
      if(kicks[take][step]==='2')kick(t+.0625,.71)
      if(step%8===4)snare(t+.004)
      else if(step===7||step===10)tom(t+.004,(take+step)%4,.83)
      if(step%8===0)crash(t+.007,.76)
      else if(step%2===0)hit(b.pick,t,.076,.028)
    }else if(phrase===4){
      const stroke=crashes[take][step]
      if(stroke==='x'){
        kick(t)
        crash(t+.005,down?1:.82,step===6)
      }else if(stroke==='s')snare(t,down||step===13?1:.72)
      else if(stroke==='t')tom(t,(step+take)%4,.91)
      else if(stroke==='h')hit(b.pick,t,.06,.02)
    }else{
      if(down)kick(t,.84)
      tom(t,+toms[take][step],down?1:step%2?.72:.89)
      if(step===7||step===11)tom(t+.0625,(+toms[take][step]+1)%4,.6)
      if(step%4===2)hit(b.pick,t,.064,.024)
    }
  }
  function soloStep(b,step,t,w){
    const take=w.take||0
    if(w.instrument==='guitar')guitarStep(b,step,t,w,take)
    else drumStep(b,step,t,w.phrase,take)
  }
  function musicSpace(s,side,w,ear,listener,ca,sa,set,instrument){
    const t=s.ctx.currentTime
    // Hear the performer across bends, across the lap seam and from a
    // passing car. Use the same listener heading as the engine mix.
    let dx=0,dy=0,dz=0,wall=0
    if(instrument&&w!==ear){
      const p=typeof point==='function'?point(w.s,w.t):null
      dx=p?p.x-listener.x:trackGap(ear,w)
      dy=p?p.y-listener.y:w.t-ear.t
      const height=p?p.height-listener.height:0
      dz=height+(w.z||0)-(ear.z||0)
      // Two players at a tunnel mouth can still hear one another. A
      // bridge deck between them blocks even a very short direct path.
      if(s.room&&cover(w.s)!==listener.roof){
        wall=max(clip((Math.abs(height)-4)/6),clip((Math.hypot(dx,dy)-6)/34))
      }
    }
    const d=instrument?Math.hypot(dx,dy,dz):60
    if(d>=60){
      if(side.band?.instrument){
        set(side.band.level,0,.006)
        side.band.reset(t,null)
      }
      return
    }
    const b=side.band??=s.musician()
    // Keep bandmates clear up close. High frequencies travel less far
    // than the kick and bass, with a smooth fade to silence at 60 m.
    const edge=1-(d/60)**2,behind=clip(-(dx*ca+dy*sa)/max(d,5))
    b.gain=edge*edge*(1-.82*wall)/Math.sqrt(1+(d/12)**2)
    if(instrument!=='drums')set(b.level,b.gain*(instrument==='ritmo'?1.32:1),.019)
    set(b.air,14500*(1-.32*behind)/((1+(d/17)**2)*(1+9*wall)),.034)
    if(b.pan)set(b.pan,.84*(dy*ca-dx*sa)/max(d,4)*(1-.6*wall),.027)
    return b
  }
  function perform(s,side,w,ear,listener,ca,sa,set){
    const b=musicSpace(s,side,w,ear,listener,ca,sa,set,w?.instrument)
    if(!b)return
    const t=s.ctx.currentTime
    const cue=w.phrase&&w.strike!==b.strike
    if(b.instrument!==w.instrument||w.beat<b.beat||cue){
      // Clear any scheduled backing notes before a new attack. Re-enter
      // halfway through a bar at its current step, never from the top.
      b.reset(t,w.instrument)
      b.strike=w.strike
      b.next=w.phrase?Math.round(w.soloAt*8):0
    }
    if(b.beat===w.beat)return
    const origin=t-w.beat
    if(s.downbeat==null||Math.abs(s.downbeat-origin)>.12)s.downbeat=origin
    b.beat=w.beat
    b.next=max(b.next,Math.ceil((w.beat-.09)*8))
    const start=w.phrase?Math.round(w.soloAt*8):-16
    // Keep a short lookahead so a slow visual frame doesn't change tempo.
    // Wait for the next bar's authoritative choice before resuming the riff.
    while(b.next/8<=w.beat+.12){
      const step=b.next-start
      if(w.phrase&&step>=16)break
      const at=max(t,s.downbeat+b.next/8)
      if(w.phrase&&step>=0)soloStep(b,step,at,w)
      else if(!(b.next%2))play(b,b.next/2,at,w.part)
      b.next++
    }
  }
  // Don Ritmo gets one band for the whole field. The bars are offset by
  // one second to land the brass stabs on the four visible pulses.
  const mambo=[
    [79,0,76,77,0,79,0,0,84,0,0,83,81,0,79,0],
    [81,0,77,0,0,76,77,0,81,0,84,0,0,81,0,77],
    [83,0,79,81,0,83,0,0,86,0,0,83,81,0,77,0],
    [84,0,79,0,76,0,72,0]
  ]
  const pitchAt=midi=>440*2**((midi-69)/12)
  function mamboStep(b,i,t){
    const [kick,bass,high,low]=b.notes
    const step=(i+8)%16,bar=Math.floor((i-8)/16)
    const accent=step===0
    // Alternating güira scrapes, open drum hits and a pickup roll.
    hit(b.pick,t,step%2?.051:.10,step%2?.013:.039)
    if(step%4===2||step%8===7||bar<0&&step>=12)hit(b.snare,t+.005,step%2?.10:.17,.042)
    if(step%4===0||step%8===7)note(kick,t,accent?184:130,accent?.32:.20,step%2?.038:.084,52)
    const root=[36,41,43,36][bar]??43
    if([0,3,6].includes(step%8))note(bass,t,pitchAt(root+(step%8===3?7:0)),.22,.115)
    if(bar<0)return
    const key=mambo[bar][step]
    if(!key)return
    const hz=pitchAt(key),length=accent?.112:.057
    note(high,t,hz*.966,accent?.20:.16,length,hz)
    const third=[0,2,5,7].includes(key%12)?3:4
    note(low,t+.006,pitchAt(key-third)*1.003,accent?.14:.10,length)
  }
  // The spoken pickup is optional. Never queue it behind a spotter, play
  // it on a late join, or cancel the browser's speech when we don't own it.
  let mc
  function stopMC(){
    if(!mc)return
    mc=null
    try{window.speechSynthesis.cancel()}catch{}
  }
  function cheer(gain){
    if(mc||utterance||!mix.master||!mix.music||gain<.16||
      (typeof document!=='undefined'&&document.hidden))return
    try{
      const synth=window.speechSynthesis
      if(!synth||!window.SpeechSynthesisUtterance||synth.speaking||synth.pending)return
      const line=new window.SpeechSynthesisUtterance('¡Más ritmo, menos freno!')
      const spanish=synth.getVoices?.().find(v=>/^es([_-]|$)/i.test(v.lang))
      if(spanish)line.voice=spanish
      line.lang=spanish?.lang||'es-MX'
      line.rate=1.22;line.pitch=1.07;line.volume=.86*gain*mix.master*mix.music
      line.onend=line.onerror=()=>{if(mc===line)mc=null}
      mc=line
      synth.speak(line)
    }catch{mc=null}
  }
  function dance(s,show,ear,listener,ca,sa,set){
    if(!show&&!s.dance)return
    const side=s.dance??={}
    const b=musicSpace(s,side,show,ear,listener,ca,sa,set,show&&'ritmo')
    const fresh=!!show&&(side.start!==show.start||side.owner!==show.owner)
    side.start=show?.start;side.owner=show?.owner
    if(fresh||!b||b.gain<.08||show.age>2.3)stopMC()
    if(!b)return
    const t=s.ctx.currentTime,age=show.age
    if(fresh&&age<.36)cheer(b.gain)
    // A listener entering range mid-phrase hears the next sixteenth.
    // Repeated network snapshots advance neither the notes nor the cue.
    if(fresh||!b.instrument||age<b.beat-.15){
      b.reset(t,'ritmo')
      b.next=0
      b.origin=t-age
    }
    if(age<=b.beat)return
    b.beat=age
    if(Math.abs(b.origin-(t-age))>.15)b.origin=t-age
    b.next=max(b.next,Math.ceil((age-.09)*8))
    while(b.next<64&&b.next/8<=age+.13){
      mamboStep(b,b.next,max(t,b.origin+b.next/8))
      b.next++
    }
  }
  // One voice on the existing trackside fader. Trigger on transitions so
  // repeated snapshots and distant listeners never replay an old whistle.
  function footballSounds(s,f,ear){
    const ball=f?.ball,m=f?.match,t=s.ctx.currentTime
    const snap=m?.phase==='live'&&s.playPhase==='set'
    const ended=m&&m.phase!=='live'&&s.playPhase==='live'
    const caught=ball?.owner!=null&&s.passInAir
    s.passInAir=!!ball?.flight
    s.playPhase=m?.phase
    if(ear.park||!snap&&!ended&&!caught)return
    const gain=clip(1-distanceTo(ear,ended?m:ball||m)/(ended?54:snap?40:28))
    if(!gain)return
    const cue=s.footballCue??=s.chime()
    cue.level.cancelScheduledValues(t);cue.pitch.cancelScheduledValues(t)
    if(snap)note(cue,t,490,.17*gain,.042,96)
    else if(caught&&!ended)note(cue,t,195,.19*gain,.038,66)
    else{
      note(cue,t,1830,.053*gain,.06,2050)
      if(m.phase==='final'||m.note.includes('touchdown')){
        note(cue,t+.135,1960,.056*gain,.085,1850)
        note(cue,t+.32,1960,.051*gain,.12,2040)
      }
    }
  }
  function midway(s,side,b,ear){
    const fun=b?.midway,ball=fun?.ball,park=!!ear.park
    const pop=ball?.pop||0,ttl=park?0:fun?.ttl||0,t=s.ctx.currentTime
    // The ball remains with its original owner even on a friend's volley.
    // A snapshot can repeat the same bounce several times.
    if(pop&&pop!==side.pop&&park===!!ball.park){
      const d=park?Math.hypot(ear.s-ball.s,ear.t-ball.t,(ear.z||0)-(ball.z||0)):distanceTo(ear,ball)
      const gain=clip(1-d/32)
      if(gain){
        const {pitch,level}=(s.midway??=s.midwayVoices()).ball
        const hz=280+31*min(10,ball.hits||0)
        pitch.cancelScheduledValues(t);level.cancelScheduledValues(t)
        pitch.setTargetAtTime(hz,t,.002)
        pitch.setTargetAtTime(hz*.42,t+.008,.028)
        level.setTargetAtTime(.14*gain,t,.002)
        level.setTargetAtTime(0,t+.015,.047)
      }
    }
    if(ttl>(side.ttl||0)){
      const gain=clip(1-distanceTo(ear,fun.ducks?.[0]||b.walk||b)/43)
      if(gain){
        const {pitch,level}=(s.midway??=s.midwayVoices()).duck
        pitch.cancelScheduledValues(t);level.cancelScheduledValues(t)
        for(const [dt,hz] of [[0,310],[.23,292],[.66,490],[.81,552]]){
          pitch.setTargetAtTime(hz*1.4,t+dt,.004)
          pitch.setTargetAtTime(hz*.83,t+dt+.023,.036)
          level.setTargetAtTime(gain*(dt>.5?.047:.082),t+dt,.006)
          level.setTargetAtTime(0,t+dt+(dt>.5?.047:.095),.025)
        }
      }
    }
    side.pop=pop;side.ttl=ttl
  }
  // All detached pieces from one driver share a single short impact
  // strip. Schedule on the sound clock, independent of visual frame rate.
  function scatter(v,gear,t){
    const has=name=>gear.some(p=>p.type===name)
    const {spring,boom,wind,sweep,crack,rumble}=v
    if(has('guitar')){
      // Two adjacent strings go sharp, then sag as the neck lands.
      note(spring,t,302,.094,.19,238)
      note(boom,t+.014,281,.084,.23,226)
      spring.pitch.setTargetAtTime(169,t+.143,.106)
      boom.pitch.setTargetAtTime(157,t+.16,.132)
      hit(crack,t,.067,.018)
      hit(rumble,t+.12,.4,.044)
      return
    }
    if(has('kick')||has('tom')||has('cymbal')||has('stick')){
      if(has('kick')){
        note(boom,t,161,.16,.104,57)
        hit(rumble,t,.52,.069)
      }
      if(has('tom')){
        note(spring,t+.086,236,.104,.081,133)
        note(spring,t+.228,184,.064,.066,114)
      }
      if(has('cymbal')){
        sweep.setTargetAtTime(5180,t+.041,.002)
        sweep.setTargetAtTime(2340,t+.117,.165)
        hit(wind,t+.041,.16,.22)
        hit(crack,t+.041,.098,.13)
      }
      if(has('stick')){
        hit(crack,t+.248,.067,.011)
        hit(crack,t+.36,.039,.01)
      }
      return
    }
    const heavy=has('cooler')||has('stool')||has('kit')
    hit(rumble,t,heavy?.58:.19,.055)
    hit(crack,t,.054,.018)
    if(heavy)note(boom,t+.011,132,.074,.09,84)
    if(has('flag')){
      sweep.setTargetAtTime(1130,t,.006)
      hit(wind,t,.17,.095)
    }
    const glass=has('camera')||has('bottle')
    for(const [after,hz,gain] of [[.052,1050,.043],[.163,1620,.029],[.244,870,.023],[.303,1310,.015]]){
      note(spring,t+after,hz*(glass?1:.54),gain,glass?.032:.014)
      hit(crack,t+after,gain,.009)
    }
  }
  function gearDrop(s,side,w,ear,listener,ca,sa,set){
    if(!w?.hit){
      side.dropped=false
      return
    }
    const piece=w.gear?.[0]
    if(!piece)return
    const t=s.ctx.currentTime,first=!side.dropped
    // Even in the park or out of range, consume this one drop. A new
    // snapshot, a re-hit or driving past the wreck cannot replay it.
    side.dropped=true
    if(ear.park||first&&(w.rehits||w.fall>.35)){
      side.dropUntil=0
      return
    }
    if(!first&&!(side.dropUntil>t))return
    const p=typeof point==='function'?point(piece.s,piece.t):null
    const x=p?p.x-listener.x:trackGap(ear,piece)
    const y=p?p.y-listener.y:piece.t-ear.t
    const z=(p?p.height-listener.height:0)+(piece.z||0)-(ear.z||0)
    const d=Math.hypot(x,y,z)
    if(d>=65){
      if(side.drop)set(side.drop.gain,0,.008)
      side.dropUntil=0
      return
    }
    const v=side.drop??=s.impactVoice()
    if(first){
      side.dropUntil=t+1.5
      v.clear(t)
      scatter(v,w.gear,t+d/343)
    }
    const wall=s.room&&cover(piece.s)!==listener.roof?clip((d-5)/24):0
    const attenuation=(1-(d/65)**2)**2/Math.sqrt(1+(d/12)**2)
    set(v.gain,attenuation*(1-.72*wall),first?.003:.018)
    set(v.air,13500/((1+(d/18)**2)*(1+6*wall)),.02)
    if(v.pan)set(v.pan,.87*(y*ca-x*sa)/max(4,d),.015)
  }
  // One short whistle and one pop per star. Consume phase changes even
  // when watching from the stunt park or outside the audible range.
  function rocket(s,side,r,ear,listener,ca,sa,set){
    const phase=r?.pop==null||r.pop>=.65?0:r.pop<0?1:2
    const changed=phase!==side.rocketPhase
    side.rocketPhase=phase
    if(!phase||ear.park)return
    const p=typeof point==='function'?point(r.s,r.t):null
    const x=p?p.x-listener.x:trackGap(ear,r),y=p?p.y-listener.y:r.t-ear.t
    const d=Math.hypot(x,y,p?p.height-listener.height:0)
    if(d>=112){
      if(side.star)set(side.star.gain,0,.016)
      return
    }
    const cue=changed&&(phase===1?r.age:r.pop)<.25
    if(!side.star&&!cue)return
    const v=side.star??=s.impactVoice()
    set(v.gain,(1-d/112)**2/Math.sqrt(1+(d/24)**2),.012)
    set(v.air,14000/(1+(d/27)**2),.017)
    if(v.pan)set(v.pan,.84*(y*ca-x*sa)/max(4,d),.016)
    if(!cue)return
    const t=s.ctx.currentTime,at=t+d/343
    v.clear(t)
    if(phase===1){
      v.sweep.setTargetAtTime(370,at,.002)
      v.sweep.setTargetAtTime(3210,at+.019,.11)
      hit(v.wind,at,.36,.14)
      note(v.spring,at,222,.11,.14,1290)
    }else{
      hit(v.rumble,at,.98,.135)
      hit(v.crack,at,.14,.04)
      note(v.boom,at,174,.23,.128,46)
      note(v.spring,at+.051,963,.088,.069,354)
    }
  }

  // The gust and landing each have one audible edge. Even a frame
  // observed from the park consumes the edge, so changing views or
  // receiving another copy of a snapshot cannot restart the whistle.
  function fenceGust(s,side,w,ear,listener,ca,sa,set){
    const a=w?.gust,phase=!a?0:a.age<a.air?1:2
    const changed=side.gustPhase!==phase
    side.gustPhase=phase
    const t=s.ctx.currentTime
    if(!a||ear.park){
      if(changed)side.gust?.clear(t)
      return
    }
    const p=typeof point==='function'?point(w.s,w.t):null
    const x=p?p.x-listener.x:trackGap(ear,w),y=p?p.y-listener.y:w.t-ear.t
    const z=(p?p.height-listener.height:0)+(w.z||0)-(ear.z||0)
    const d=Math.hypot(x,y,z)
    if(d>=72){
      if(side.gust)set(side.gust.gain,0,.018)
      return
    }
    const cue=changed&&(phase===1?a.age:a.age-a.air)<.3
    if(!side.gust&&!cue)return
    const v=side.gust??=s.impactVoice()
    set(v.gain,(1-d/72)**2/Math.sqrt(1+(d/17)**2),.012)
    set(v.air,12400/(1+(d/22)**2),.022)
    if(v.pan)set(v.pan,.84*(y*ca-x*sa)/max(3,d),.019)
    if(!cue)return
    const at=t+d/343
    v.clear(t)
    if(phase===1){
      v.sweep.setTargetAtTime(245,at,.003)
      v.sweep.setTargetAtTime(2850,at+.018,.079)
      v.sweep.setTargetAtTime(410,at+.18,.15)
      hit(v.wind,at,.48,.16)
      hit(v.rumble,at,.57,.065)
      // A slide whistle follows the ascent and bends down at the apex.
      note(v.spring,at+.045,360,.077,.34,1380)
      v.spring.pitch.setTargetAtTime(1080,at+.37*a.air,.09)
      v.spring.pitch.setTargetAtTime(310,at+.5*a.air,.19)
    }else{
      hit(v.rumble,at,.53,.056)
      note(v.boom,at,161,.134,.064,71)
      hit(v.rumble,at+.13,.26,.042)
      note(v.boom,at+.13,193,.074,.04,98)
    }
  }

  // A two-note arrival cue, then a brighter rising arpeggio for
  // either a human or a medic bringing the listener back.
  function recovery(s,c,t){
    const parked=c.walk?.hit&&c.recovery?.truck?.stage==='park'
    const up=s.wasDown&&c.walk?.shield>0
    if(up||parked&&!s.parkedMedic){
      const cue=s.medicCue??=s.chime()
      cue.level.cancelScheduledValues(t);cue.pitch.cancelScheduledValues(t)
      const notes=up?[523,659,784]:[523,392]
      notes.forEach((hz,i)=>note(cue,t+i*.109,hz,.074,i===notes.length-1?.123:.044))
    }
    s.parkedMedic=!!parked;s.wasDown=!!c.walk?.hit
  }

  // One trackside channel follows the closest attempt, with priority
  // for your own hands. Quantize progress so repeated snapshots never
  // retrigger a note and a missed frame never queues a backlog of ticks.
  function lockSounds(s,actor,gain,won){
    const a=actor?.walk?.theft,t=s.ctx.currentTime
    if(!a&&!won){s.lockPhase=null;return}
    const pull=a?.phase==='pull',wire=a?.phase==='wire'
    const bin=a?Math.floor(clip(a.age/a.duration)*(pull?5:wire?14:1)):0
    if(!won&&s.lockPhase===a.phase&&s.lockActor===actor.id&&s.lockTarget===a.target&&bin===s.lockBin)return
    s.lockPhase=won?null:a.phase;s.lockActor=actor?.id;s.lockTarget=a?.target;s.lockBin=bin
    const cue=s.lock??=s.lockVoice()
    cue.level.cancelScheduledValues(t);cue.pitch.cancelScheduledValues(t);cue.click.cancelScheduledValues(t)
    hit(cue.click,t,won?.23:.14*gain,.016)
    if(won){
      note(cue,t,660,.088,.035)
      note(cue,t+.087,988,.08,.089)
    }else if(pull){
      note(cue,t,784,.083*gain,.05,554)
      note(cue,t+.13,784,.071*gain,.049,554)
    }else if(wire){
      const f=294*2**(bin/12)
      note(cue,t,f,.045*gain,.038,f*1.5)
      hit(cue.click,t+.052,.067*gain,.008)
    }else note(cue,t,322,.072*gain,.035,125)
  }

  function dispatch(s,law,park){
    const stars=law?.stars||0,wait=law?.wait||0
    const call=wait>29&&wait>(s.callWait||0)+.1
    const alert=stars>(s.stars||0)
    s.stars=stars;s.callWait=wait
    if(park||!call&&!alert)return
    const cue=s.dispatch??=s.lockVoice(),t=s.ctx.currentTime
    for(const p of [cue.level,cue.pitch,cue.click])p.cancelScheduledValues(t)
    // A radio squelch and falling response to the call. The warning
    // instead climbs in pitch with each new wanted level.
    hit(cue.click,t,.078,.063)
    const pitch=alert?470+65*stars:1110
    note(cue,t+.014,pitch,.062,.041)
    note(cue,t+.123,pitch*(alert?1.5:.65),.072,.075)
    if(alert)note(cue,t+.23,pitch*1.5,.063,.047)
  }
  function patrol(s,side,units,ear){
    for(const u of units){
      const shot=u.shot
      if(shot&&shot.age<.15){
        const seen=side.patrolShots??=[]
        if(!seen.some(p=>p.id===u.id&&p.serial===shot.serial&&s.elapsed-p.time<1)){
          if(seen.length===16)seen.shift()
          seen.push({id:u.id,serial:shot.serial,time:s.elapsed})
          if(!ear.park)roundSound(s,shot,ear)
        }
      }
      if(ear.park||u.wreck>=0||u.hp<=0||u.officer&&u.v<.5)continue
      const index=u.role==='heli'?1:u.role==='tank'?2:0
      const d=distanceTo(ear,u)
      if(d>=(index===1?255:index===2?130:180))continue
      const group=s.patrol??=[{},{},{}],pick=group[index]
      if(!pick.unit||d<pick.distance){pick.unit=u;pick.distance=d}
    }
  }
  function mixPatrol(s,ear,listener,ca,sa,set){
    for(let i=0;i<3;i++){
      const pick=s.patrol[i],u=pick.unit
      if(!u){
        if(pick.live)set(pick.voice.level,0,.056)
        pick.live=false
        continue
      }
      pick.unit=null;pick.live=true
      const v=pick.voice??=s.patrolVoice(i)
      const p=typeof point==='function'?point(u.s,u.t):null
      const x=p?p.x-listener.x:trackGap(ear,u),y=p?p.y-listener.y:u.t-ear.t
      const d=Math.hypot(x,y,i===1?12:0),speed=u.v||0,a=(p?.a||0)+(u.yaw||0)
      const closing=((listener.vx-speed*cos(a))*x+(listener.vy-speed*sin(a))*y)/max(6,d)
      const shift=1+max(-.22,min(.22,closing/343))
      const time=u.age??s.elapsed,fast=u.role==='interceptor'
      const hz=i===1?18+1.4*sin(time*1.8)+speed*.034:i===2?33+speed*1.64:
        (fast?920:767)+(fast?224:191)*sin(time*(fast?16.5:4.6))
      const gain=i===1?.198:i===2?.135+.108*clip(speed/24):u.role==='block'?.036:.066
      set(v.pitch,hz*shift,.032)
      set(v.level,gain*clip(1-d/(i===1?255:i===2?130:180))/(1+d/(i===1?62:29)),.045)
      if(v.pan)set(v.pan,.88*(y*ca-x*sa)/max(6,d),.041)
    }
  }

  function roundSound(s,shot,ear){
    const d=distanceTo(ear,shot)
    if(d<110&&(!s.round||d<s.roundRange)){s.round=shot;s.roundRange=d}
  }

  // Keep a single gun channel and a separate road channel. Each takes
  // the nearest new event, even if four players fire on the same tick.
  // Latch by serial and trap position, never by snapshot object identity.
  function combatSounds(s,side,b,ear){
    const shot=b?.combat?.shot
    if(shot&&shot.serial!==side.lastShot&&shot.age<.15&&!ear.park)roundSound(s,shot,ear)
    side.lastShot=shot?.serial
    const traps=b?.combat?.traps
    if(traps)for(const trap of traps){
      // Oil persists for multiple passes. Its first splash is at
      // placement, while spent mines and spikes sound at contact.
      const age=trap.type==='oil'?trap.age:trap.pop
      if(age<0||age>.18)continue
      const recent=side.recent??=[]
      if(recent.some(p=>p.s===trap.s&&p.t===trap.t&&p.type===trap.type&&p.serial===trap.serial&&s.elapsed-p.time<2))continue
      if(recent.length===12)recent.shift()
      recent.push({s:trap.s,t:trap.t,type:trap.type,serial:trap.serial,time:s.elapsed})
      if(ear.park)continue
      const d=distanceTo(ear,trap)
      if(d<(trap.type==='mine'?125:48)&&(!s.trigger||d<s.triggerRange)){s.trigger=trap;s.triggerRange=d}
    }
  }
  function aiSounds(s,b,ear){
    // A driver's trap or patrol can be close even after they leave.
    // Retain only event counters per seat, sharing the nearest gun,
    // road and patrol voices with the players.
    const events=s.aiEvents[b.id]??={}
    if(b.combat?.shot||b.combat?.traps?.length||events.lastShot!=null)combatSounds(s,events,b,ear)
    if(b.law?.units?.length)patrol(s,events,b.law.units,ear)
    if(b.midway||events.pop||events.ttl)midway(s,events,b,ear)
    if(ear.park)return
    const k=b.kart,w=b.walk
    const kart=k&&!k.park&&(k.occupied||k.burst||k.pilot)
    const rocket=b.rockets?.pop<.65
    if(!kart&&!rocket&&!w?.instrument&&!w?.horn&&!w?.gust&&!b.rescue?.spray&&b.rescue?.drag==null)return
    const source=kart?k:rocket?b.rockets:w
    if(!source)return
    const side=s.sides[kart?4:5],d=distanceTo(ear,source)
    if(d<(kart?240:rocket?112:60)&&(!side.driver||d<side.range)){
      side.driver=b;side.range=d
    }
  }
  function playCombat(s,v,e,d,ear,listener,ca,sa,set){
    const pos=typeof point==='function'?point(e.s,e.t):null
    const x=pos?pos.x-listener.x:trackGap(ear,e),y=pos?pos.y-listener.y:e.t-ear.t
    const t=s.ctx.currentTime,at=t+d/343
    // A distant burst can have several rounds in flight before the
    // first reaches the ear. Preserve earlier arrivals on the channel.
    v.clear(at)
    set(v.gain,clip(1-d/128)/(1+d/20),.003)
    set(v.air,14300/(1+(d/31)**2),.01)
    if(v.pan)set(v.pan,.84*(y*ca-x*sa)/max(4,d),.006)
    if(e.type==='mine'||e.type==='shell'){
      hit(v.crack,at,.24,.055)
      hit(v.rumble,at,1.19,.3)
      note(v.boom,at,147,.31,.21,32)
      hit(v.fire,at+.035,.45,.16)
    }else if(e.type==='oil'){
      v.sweep.setTargetAtTime(3050,at,.003)
      v.sweep.setTargetAtTime(555,at+.034,.096)
      hit(v.wind,at,.36,.144)
      note(v.spring,at+.042,426,.065,.13,969)
    }else if(e.type==='spikes'){
      for(let i=0;i<3;i++){
        hit(v.crack,at+i*.068,.15,.037)
        note(v.spring,at+i*.068,1420-i*202,.069,.039,611)
      }
    }else{
      const fast=e.type==='machine'
      hit(v.crack,at,fast?.16:.22,fast?.014:.034)
      hit(v.fire,at,fast?.27:.46,fast?.024:.063)
      note(v.boom,at,fast?237:159,fast?.125:.19,fast?.027:.081,fast?104:56)
      if(e.hit)note(v.spring,at+.041,1420,.064,.036,690)
    }
  }

  function stunts(s,side,k,local,p,d,listener,ca,sa,set){
    const t=s.ctx.currentTime
    if(!k?.comet||side.serial!==k.serial){
      side.stunt?.clear(t)
      side.serial=k?.comet?k.serial:null
      side.flipping=side.burst=side.eject=false
      side.rings=k?.rings||0
      if(side.horn?.last){
        side.horn.pitch.cancelScheduledValues(t)
        side.horn.level.cancelScheduledValues(t)
        set(side.horn.level,0,.005)
        side.horn.last=0
      }
      if(!k?.comet)return
    }
    if(local&&k.park&&k.rings>side.rings){
      const {level,pitch}=s.ringCue??=s.chime()
      level.cancelScheduledValues(t);pitch.cancelScheduledValues(t)
      const root=523.25*2**([0,3,5,7][(k.rings-1)%4]/12)
      pitch.setTargetAtTime(root,t,.002)
      hit(level,t,.08,.05)
      pitch.setTargetAtTime(root*1.5,t+.08,.002)
      hit(level,t+.08,.065,.12)
    }
    side.rings=k.rings||0
    // A snapshot may be displayed for several frames. Latch the first
    // visible edge even out of earshot, so re-entry never replays it.
    const flip=k.flip>0&&!side.flipping
    const eject=!!k.pilot&&!side.eject
    const burst=k.burst>0&&!side.burst
    side.flipping=k.flip>0;side.eject=!!k.pilot;side.burst=k.burst>0
    if(d>=160){
      if(side.stunt)set(side.stunt.gain,0,.012)
      return
    }
    if(!side.stunt&&!flip&&!eject&&!burst&&!k.blaze)return
    const v=side.stunt??=s.impactVoice()
    const dx=p.x-listener.x,dy=p.y-listener.y
    const behind=clip(-(dx*ca+dy*sa)/max(d,5))
    const wall=!k.park&&p.roof!==listener.roof?clip((d-5)/24):0
    const gain=local?1:.6*(1-(d/160)**2)/Math.sqrt(1+(d/18)**2)
    set(v.gain,gain*(1-.72*wall),.012)
    set(v.air,14000*(1-.3*behind)/((1+(d/42)**2)*(1+6*wall)),.022)
    if(v.pan)set(v.pan,local?.41*(k.flipX||0)*sin(PI*(k.flip||0)):.88*(dy*ca-dx*sa)/max(3,d),.018)
    const at=t+d/343
    if(flip){
      // The initial rush narrows into a whistle and drops away as the
      // chassis completes its turn. Side dodges sweep past the driver's ear.
      v.wind.cancelScheduledValues(at);v.sweep.cancelScheduledValues(at)
      v.sweep.setTargetAtTime(360,at,.004)
      v.sweep.setTargetAtTime(k.flipY<0?1650:2910,at+.018,.073)
      v.sweep.setTargetAtTime(225,at+.152,.087)
      v.wind.setTargetAtTime(.35,at,.027)
      v.wind.setTargetAtTime(0,at+.152,.07)
    }
    if(eject){
      const {pitch,level}=v.spring
      pitch.cancelScheduledValues(at);level.cancelScheduledValues(at)
      pitch.setTargetAtTime(177,at,.002)
      pitch.setTargetAtTime(1060,at+.009,.065)
      pitch.setTargetAtTime(238,at+.19,.14)
      hit(level,at,.105,.17)
      hit(v.crack,at,.085,.023)
    }
    const flicker=.23+.068*sin(57*s.elapsed)+.049*sin(83*s.elapsed)
    set(v.fire,k.blaze>0?flicker*(1+.65*clip(1-k.blaze)):0,.017)
    if(burst){
      // Separate fast tearing sounds from a lower, falling pressure
      // pulse. Stagger the last three ticks as pieces bounce away.
      const {pitch,level}=v.boom
      pitch.setTargetAtTime(142,at,.001)
      pitch.setTargetAtTime(36,at+.008,.051)
      hit(level,at,.31,.195)
      hit(v.rumble,at,1.16,.22)
      hit(v.crack,at,.16,.033)
      for(const [after,amount] of [[.09,.10],[.23,.067],[.47,.04]])hit(v.crack,at+after,amount,.018)
    }
  }
  const motorChannels=['motor','blades']
  function kartMotor(s,side,k,index,p,d,listener,ca,sa,set){
    const flying=k?.fleet==='helicopter',channel=flying?'blades':'motor'
    const running=k?.occupied&&k.fleet!=='bicycle'&&!k.d.out&&!k.d.cut&&!k.engineOff&&d<240
    for(const name of motorChannels){
      const previous=side[name]
      if(previous?.live&&(!running||name!==channel)){
        set(previous.level,0,.026)
        previous.live=false
      }
    }
    if(!running)return
    const v=side[channel]??=s.kartVoice(index,flying)
    const speed=Math.abs(k.v),u=clip(speed/(k.comet?56:35)),load=clip((k.reverse?-1:1)*(k.pedal||0))
    const damage=clip(k.d.engine||0)
    const time=s.elapsed+index*.19
    let shift=1,gain=1
    if(index){
      const dx=p.x-listener.x,dy=p.y-listener.y,dz=p.height-listener.height
      const ray=q=>max(-92,min(92,(dx*q.vx+dy*q.vy+dz*(q.vz||0))/max(1,d)))
      shift=(343+ray(listener))/(343+ray(p))
      if(v.pan)set(v.pan,max(-.9,min(.9,(dy*ca-dx*sa)/max(3,d))),.032)
      const blend=clip((d-45)/135)
      gain=.62*(mix.near+(mix.far-mix.near)*blend)*(1-d/240)/(1+d/16)
    }
    if(flying){
      // The governor holds rotor speed in flight. Climbing loads the blades,
      // with the more pronounced pitch change reserved for lift-off.
      const lift=clip((k.z||0)*2),climb=clip((k.vz||0)/5)
      const hz=13.6+3.1*lift+.55*climb+.36*u+.13*sin(2*time)
      set(v.rate,hz*shift*bladePeriod/s.ctx.sampleRate,v.live?.124:.014)
      set(v.filter,(1450+840*lift+1270*climb)/(1+d/62),.044)
      set(v.level,(.24+.13*lift+.14*climb+.065*u)*gain*(1-.48*damage),.045)
      v.live=true
      return
    }
    // The clutch flares before it grabs, then a single fixed ratio to
    // the rear axle. A hot engine breaks up as it reaches the rev limit.
    const rpm=max(2480+load*3620,11780*u)*(1+.021*sin(37*time)+damage*.046*sin(77*time))
    const hz=rpm/(k.fleet?116:k.comet?89:60)*shift
    const limiter=1-load*clip((u-.96)*25)*(.21+.2*sin(91*time))
    set(v.rate,hz*kartPeriod/s.ctx.sampleRate,v.live?.044:.008)
    set(v.filter,(900+1460*u+3100*load)/(1+d/77),.025)
    set(v.level,(.147+.116*u+.146*load)*gain*limiter*(1-.52*damage),.019)
    v.live=true
  }
  function thump(s,v,delay,blast){
    const t=s.ctx.currentTime+delay
    for(const param of [s.scrape,s.knock,s.bump])param.cancelScheduledValues(t)
    s.scrape.setTargetAtTime(.36*v,t,.002)
    s.knock.setTargetAtTime(.31*v,t,.002)
    s.bump.setTargetAtTime(137,t,.002)
    s.scrape.setTargetAtTime(0,t+.014,.045)
    s.knock.setTargetAtTime(0,t+.014,blast?.22:.062)
    s.bump.setTargetAtTime(blast?31:53,t+.01,.037)
  }
  const special=c=>c.kind==='pod'||c.kind==='chariot'
  function ground(c){
    if(c.kind==='pod'||c.jumpZ>0||c.z>0)return null
    if(c.gravel)return 'trap'
    if(c.surface||c.id===-1)return c.surface||'asphalt'
    return typeof trackSurface==='function'&&Number.isFinite(c.s)?trackSurface(c.s):'asphalt'
  }
  const riding=c=>c.kind==='bike'&&!c.walk&&!c.pit&&!c.finished&&c.moto
  function wheelSlip(c){
    const tire=max(clip(c.tireSlip||0),c.trans?.wheelspin?.57:0)
    const ride=riding(c)
    if(!ride)return tire
    if(ride.crash)return 0
    // A tire can scrub while it is still following the road, well before
    // there is enough lateral movement to draw a long skid mark.
    return max(tire,clip(c.v/13)*max(clip(ride.front||0),.88*clip(Math.abs(ride.slip||0))))
  }
  const gritHz=surface=>surface==='sand'?480:surface==='gravel'?1190:740
  const thrust=(rig,i)=>((rig?.engines??3)&(1<<i))?clip(rig?.integrity?.[i]??1):0
  const pairCount=bits=>(bits&1)+((bits>>1)&1)
  function gallop(team,speed,b,gain,doppler,set){
    if(!team)return
    const run=clip(speed/42),pressure=gain*clip(speed/9)*(.53+.47*run)
    const mask=b.rig?.horses??15,horses=pairCount(mask)+pairCount(mask>>2)
    const wheels=pairCount(b.rig?.wheels??3)
    set(team.hoof.rate,(.50+.61*run+(b.boosting?.13:0))*doppler*(.76+.06*horses),.056)
    set(team.wheel.rate,(.49+.67*run)*doppler,.06)
    set(team.hoof.gain,pressure*(b.boosting?.75:.6)*Math.sqrt(horses/4),.032)
    set(team.wheel.gain,pressure*(.25+.21*Math.abs(b.bash||0))*wheels/2,.022)
  }
  function twinHz(rpm,c,pedal){
    // The automatic bike flares as the driven tire breaks loose. Keep
    // manual ratios and clutch-controlled revs from the shared gearbox.
    const ride=riding(c)
    if(ride&&!ride.crash&&!c.boosting&&(!c.trans||c.trans.mode==='auto')){
      const spin=clip(Math.abs(ride.slip||0))*clip(pedal)*clip(c.v/14)
      rpm=min(redline,rpm*(1+.12*spin))
    }
    return rpm/93*(c.boosting?1.18:1)
  }
  function mixedDrive(s,c,pedal,set,bikePower){
    const live=!c.walk&&!c.d.out&&!c.d.cut&&!c.engineOff&&!c.finished
    const team=c.kind==='chariot'&&(live||c.rig?.runaway>0),pod=c.kind==='pod'&&live
    if(c.kind==='bike'||s.twin){
      const bike=s.twin??=s.bikeVoice()
      set(bike.pitch,twinHz(c.rpm,c,pedal)*(1+.008*sin(47*s.elapsed)),.012)
      set(bike.level,bikePower*(.118+.126*clip(pedal)+(c.boosting?.107:0)),.014)
      const kick=live&&c.kind==='bike'&&!c.moto?.crash&&c.bash
      if(kick&&!s.kicking){
        const v=s.boot??=s.impactVoice(),t=s.ctx.currentTime
        v.clear(t)
        set(v.air,7900);set(v.gain,.83,.003)
        if(v.pan)set(v.pan,Math.sign(kick)*.62)
        v.sweep.setTargetAtTime(1530,t,.005)
        v.sweep.setTargetAtTime(352,t+.04,.045)
        hit(v.wind,t,.42,.065)
        note(v.boom,t+.08,168,.19,.058,65)
      }
      s.kicking=!!kick
    }
    if(team||s.axle){
      const ear=c.walk?.kart&&c.kart||c.walk
      const gain=!team||ear?.park?0:ear?clip(1-distanceTo(ear,c)/86):1
      gallop(s.axle??=s.team(),c.v,c,gain,1,set)
    }
    let jet=0
    if(pod||s.pair){
      const profile=rotorFor(c),hz=turbineHz(profile,c.v,pedal,c.boosting)
      // Let the two turbines spool up at slightly different rates, then
      // beat against one another as thrust builds.
      for(const v of s.pair??=s.nacelles(profile)){
        if(pod&&v.profile!==profile){
          v.rotor.setPeriodicWave(s.turbine(profile))
          v.profile=profile
        }
        const inside=clip(v.side*(c.drift||0)),health=pod?thrust(c.rig,v.side<0?0:1):0
        const flutter=(1-health)*(.08*sin(s.elapsed*41)-.14)
        jet+=health*.5
        const beat=profile.beat*(1.8+3.4*clip(pedal)+.73*sin(s.elapsed*4))
        set(v.pitch,health?hz*(1-inside*.14+flutter)+v.side*beat:31,profile.lag+v.side*.016)
        set(v.gain,health*(.051+.036*clip(pedal)+(c.boosting?.047:0))*(1-inside*.29),.034)
      }
      return jet*(.045+.069*clip(pedal)+(c.boosting?profile.air:0))
    }
    return 0
  }
  // Keep the strongest five sources in a fixed pool. Stopped cars can't
  // drown out a distant group, and a silent engine can still skid.
  function mixTraffic(s,c,grid,dt,set,impact,won){
    const {traffic,nearest}=s
    s.elapsed+=min(.25,dt)
    const w=c.walk,seat=w?.kart&&c.kart,ear=seat||w||c,park=!!seat?.park
    if(s.chaos)footballSounds(s,grid[0]?.football,ear)
    const listener=w&&!seat?pose({s:w.s,t:w.t,v:w.speed,yaw:w.yaw,u:w.speed*sin(w.yaw)}):pose(ear)
    const facing=w&&!seat&&w.ride==null?0:ear.yaw||0
    const heading=listener.a+facing,ca=cos(heading),sa=sin(heading)
    if(s.chaos&&typeof Ritmo!=='undefined')dance(s,!park&&grid.length?Ritmo.show(grid):null,ear,listener,ca,sa,set)
    const watching=!seat&&(c.engineOff||c.d.out||c.d.cut)
    const geo=typeof point==='function'
    const source=b=>pose(b,geo?b.s:ear.s+trackGap(ear,b))
    let broken=0,breakDistance=0,volume=0,flame=0,grind=0
    let blast=0,blastDelay=0,knock=w?.hit?clip(impact):0,delay=0
    let n=0,weakest=0,slip=0,packGain=0,packLevel=0,packPitch=0
    s.nearGrit=0
    let activityNear=clip((listener.speed||0)/55)
    let thief=s.chaos&&w?.theft?c:null,lockGain=thief?1:0
    let stray=null,hoofGain=0
    // Share a handful of voices even when a pack piles up. Sharp sounds
    // follow the strongest new event, continuous sounds follow the ear.
    function crash(b,now,pulse=0){
      const rig=b.kind==='chariot'&&b.rig
      if(rig?.loose)for(const h of rig.loose){
        const gain=clip(h.v/8)*clip(1-distanceTo(ear,h)/78)
        if(gain>hoofGain){stray=h;hoofGain=gain}
      }
      const dragging=rig&&rig.wheels<3&&b.v>0
      const roll=b.breaks?.[0]?.roll&&typeof Damage!=='undefined'&&Damage.roll(b)
      const events=separated(s,b,roll)
      const fallen=riding(b)?.crash&&b.v>0&&ground(b)
      if(!events&&!b.d.fire&&!roll&&!pulse&&!dragging&&!fallen)return
      const d=b===seat||now===listener?0:Math.sqrt(range2(listener,now))
      const gain=(b===c||b===seat?1:.78)*clip(1-d/125)/(1+d/15)
      if((events&31)&&gain>volume){broken=events&31;volume=gain;breakDistance=d}
      if((events&blastBit)&&gain>blast){blast=gain;blastDelay=d/343}
      if(b.d.fire)flame=max(flame,gain*clip((16-(b.retired||0))/11))
      if(roll&&roll.lift<.16)grind=max(grind,gain*clip((b.v||0)/19))
      if(dragging&&!(roll?.lift>.16))grind=max(grind,gain*clip(b.v/16)*(rig.wheels?.64:1))
      if(fallen){
        // Bodywork scraping is on the impact channel even with the
        // engine cut. Loose ground muffles it and kicks up grit instead.
        const drag=gain*clip(b.moto.down||0)*clip(b.v/22)
        grind=max(grind,drag*(fallen==='asphalt'?.95:.27))
        if(fallen!=='asphalt'&&.19*drag>s.nearGrit){
          s.nearGrit=.19*drag
          s.nearGritHz=gritHz(fallen)+490*drag
        }
      }
      const hit=clip(max(pulse,(events&landBit)?.76:0))*gain*(b.d.broken?.63:1)
      if(hit>knock){knock=hit;delay=d/343}
    }
    if(!park)crash(c,w?source(c):listener,w?0:impact)
    for(const b of grid){
      if(!b||b===c||(c.id!=null&&b.id===c.id))continue
      // Reserve voice zero for the listener. Keep each remote seat on
      // the same voice even when a different driver parks or disconnects.
      if(s.chaos&&b.slot<0)aiSounds(s,b,ear)
      else if((b.slot??0)>=0&&(b.kart||b.midway||b.rockets||b.combat||b.law?.units?.length||b.walk?.gust||b.walk?.horn||b.walk?.instrument||
        b.walk?.hit||b.rescue?.spray||b.rescue?.drag!=null)){
        const index=b.slot<c.slot?b.slot+1:b.slot??1
        s.sides[index].driver=b
      }
      // Drivers can visit the park independently. Their parked race
      // cars remain on the circuit while their Comets are elsewhere.
      if(park)continue
      if(s.chaos&&b.walk?.theft&&thief!==c){
        const level=.82*clip(1-distanceTo(ear,b.walk)/27)
        if(level>lockGain){thief=b;lockGain=level}
      }
      // Keep gear, Doppler history and damage attached to the vehicle
      // when two drivers swap machines on the same frame.
      const key=b.vehicleId??b.id??b
      const now=source(b)
      crash(b,now)
      const ride=riding(b)
      if(!b.finished&&!b.pit&&(b.tireSlip||b.trans?.wheelspin||ride?.slip||ride?.front)&&!special(b)){
        const d=Math.sqrt(range2(listener,now))
        if(d<36){
          const road=ground(b),scrub=wheelSlip(b)*(1-d/36)
          if(road==='asphalt')slip=max(slip,.42*scrub)
          else if(road&&.14*scrub>s.nearGrit){
            // One shared tread filter for the loudest nearby shower
            // of stones, even with the whole grid sliding at once.
            s.nearGrit=.14*scrub
            s.nearGritHz=gritHz(road)+1080*scrub
          }
        }
      }
      const runaway=b.kind==='chariot'&&b.rig?.runaway>0
      if(b.finished||!runaway&&(b.d.out||b.d.cut||b.engineOff||ride?.crash)){
        s.history.delete(key)
        continue
      }
      const p=geo?heard(s,key,listener,now):now
      const distance=Math.sqrt(range2(listener,p))
      if(!(distance<3200))continue
      let wall=0
      if(s.room&&c.id!==-1){
        // Same-level cars near a portal still have a direct path. The
        // deck above Suzuka's underpass blocks even a close crossing.
        const deck=clip((Math.abs(listener.height-p.height)-4)/6)
        wall=Math.abs(listener.roof-p.roof)*max(deck,clip((distance-6)/34))
        activityNear=max(activityNear,clip(p.speed/55)*clip(1-distance/120)*(1-wall))
      }
      const moving=clip((p.speed-.5)/3)
      const carrier=w?.ride!=null&&w.ride===b.id
      const idle=c.engineOff&&!carrier&&!(s.chaos&&w)?0:clip(1-distance/75)
      const activity=idle+(1-idle)*moving
      const focus=watching?1.42+.74*clip(distance/260):.84-.47*clip(distance/300)
      const air=clip((3200-distance)/900)
      const attenuation=air*air*(3-2*air)/(1+distance/16)**.62
      const range=b.kind==='chariot'?moving*clip(1-distance/135):b.kind==='pod'?
        clip(1-distance/820)*.5*(thrust(b.rig,0)+thrust(b.rig,1)):1
      const gain=(b.pit?.phase==='service'?.018:.061+.031*clip(p.pedal))*activity*attenuation*focus*range
      if(gain<=0)continue
      // Blend over a broad distance range. Rank by audible level so that
      // muting a nearby pack frees voices for cars across the infield.
      const u=clip((distance-45)/135)
      const level=gain*(mix.near+(mix.far-mix.near)*u*u*(3-2*u))*(1-wall*.70)
      if(s.pack&&!special(b)){
        packGain+=gain
        packLevel+=level
        packPitch+=level*p.speed
      }
      // Hysteresis prevents constant switching at the edges of a bunch.
      const score=level*(traffic.some(v=>v.key===key)?1.08:1)
      if(n===nearest.length&&score<=nearest[weakest].score)continue
      const pick=nearest[n<nearest.length?n++:weakest]
      pick.car=b;pick.key=key;pick.p=p;pick.distance=distance
      pick.gain=gain;pick.level=level;pick.score=score;pick.wall=wall
      if(n===nearest.length){
        weakest=0
        for(let i=1;i<n;i++)if(nearest[i].score<nearest[weakest].score)weakest=i
      }
    }
    if(stray){
      const voice=s.stray??=s.strayVoice()
      if(voice){
        const p=geo?point(stray.s,stray.t):null
        const x=p?p.x-listener.x:trackGap(ear,stray),y=p?p.y-listener.y:stray.t-ear.t
        set(voice.rate,.48+.52*clip(stray.v/34),.05)
        set(voice.level,.23*hoofGain**2,.032)
        if(voice.pan)set(voice.pan,.86*(y*ca-x*sa)/max(3,Math.hypot(x,y)),.028)
      }
    }else if(s.stray)set(s.stray.level,0,.047)
    if(s.chaos&&!park)lockSounds(s,thief,lockGain,won)
    let spray=0,drag=0,jet=0,drumPower=0
    for(let i=0;i<s.sides.length;i++){
      const side=s.sides[i],b=i?side.driver:c
      const k=!!b?.kart?.park===park?b?.kart:null
      const walker=!park&&!b?.kart?.park?b?.walk:null
      side.driver=null
      const pos=k&&source(k)
      const d=k?Math.hypot(pos.x-listener.x,pos.y-listener.y,
        pos.height-listener.height+(park?0:(k.z||0)-(ear.z||0))):0
      kartMotor(s,side,k,i,pos,d,listener,ca,sa,set)
      if(k?.beacon&&(k.fleet==='cruiser'||k.fleet==='ambulance'))patrol(s,side,[k],ear)
      if(k?.beacon&&k.fleet==='fireEngine')spray=max(spray,clip(1-d/38)*clip(k.beacon*6))
      if(k?.comet||side.serial!=null)stunts(s,side,k,k===seat,pos,d,listener,ca,sa,set)
      if(k){
        if(k.comet&&k.boosting)jet=max(jet,clip(1-d/95)/(1+d/18))
        const pulse=k.impact>(side.impact||0)?k.impact:0
        if(!k.burst)crash(k,pos,pulse)
        if((k.park?k.grounded:!k.z)&&k.v>.4&&!k.d.out&&!k.gravel&&d<36)slip=max(slip,(i?.42:1)*clip(k.tireSlip||0)*(1-d/36))
      }
      side.impact=k?.impact||0
      const horn=k?.horn||walker?.horn||0
      if(horn||side.horn?.last){
        const range=!i||!horn?0:k?.horn?d:distanceTo(ear,b.walk)
        const gain=clip(1-range/48)/(1+range*.045)
        honk(side.horn??=s.hornVoice(),horn,s.ctx.currentTime,s.stock,gain,k?.fleet||!!k?.horn)
      }
      if(b?.walk?.gust||side.gustPhase)fenceGust(s,side,b?.walk,ear,listener,ca,sa,set)
      if(b?.rockets||side.rocketPhase)rocket(s,side,b?.rockets,ear,listener,ca,sa,set)
      if(!side.ai){
        if(s.chaos&&(b?.combat||side.lastShot!=null))combatSounds(s,side,b,ear)
        if(s.chaos&&b?.law?.units?.length)patrol(s,side,b.law.units,ear)
        if(b?.midway||side.pop||side.ttl)midway(s,side,b,ear)
      }
      if(b?.walk?.gear||side.dropped)gearDrop(s,side,b?.walk,ear,listener,ca,sa,set)
      if(walker?.instrument||side.band?.instrument){
        perform(s,side,walker,ear,listener,ca,sa,set)
        if(side.band?.instrument==='drums')drumPower+=side.band.gain**2
      }
      const r=b?.rescue
      if(walker&&(r?.spray||r?.drag!=null)){
        const gain=clip(1-distanceTo(ear,b.walk)/38)
        if(r.spray)spray=max(spray,gain*clip(r.spray*6))
        if(r.drag!=null)drag=max(drag,gain*clip(b.walk.speed/3))
      }
    }
    if(s.chaos)dispatch(s,c.law,park)
    if(s.patrol)mixPatrol(s,ear,listener,ca,sa,set)
    if(s.round){
      playCombat(s,s.gun??=s.impactVoice(),s.round,s.roundRange,ear,listener,ca,sa,set)
      s.round=null
    }
    const slick=s.chaos&&!park&&(!w||seat)&&ear.slick>0
    if(slick&&!s.slipping&&!s.trigger){
      s.trigger={type:'oil',s:ear.s,t:ear.t}
      s.triggerRange=0
    }
    s.slipping=!!slick
    if(s.trigger){
      playCombat(s,s.road??=s.impactVoice(),s.trigger,s.triggerRange,ear,listener,ca,sa,set)
      s.trigger=null
    }
    if(drumPower){
      // Synchronized snare hits can add up in one ear. Reserve headroom
      // equally across kits, weighted by what reaches this listener.
      const trim=1/Math.sqrt(1+.7*max(0,drumPower-1))
      for(const {band} of s.sides)if(band?.instrument==='drums')set(band.level,band.gain*trim,.019)
    }
    if(spray||drag||jet||s.fx){
      const fx=s.fx??=s.effects()
      set(fx.spray,spray*(.126+.018*sin(71*s.elapsed)),.018)
      set(fx.drag,drag*(.125+.064*sin(24*s.elapsed)),.034)
      set(fx.jet,jet*(.6+.16*cos(66*s.elapsed)),.047)
      set(fx.spool.pitch,230+420*jet,.17)
      set(fx.spool.level,.076*jet,.08)
    }
    if(blast){
      const t=s.ctx.currentTime+blastDelay
      s.blast.cancelScheduledValues(t)
      s.blast.setTargetAtTime(1.7*blast,t,.003)
      s.blast.setTargetAtTime(0,t+.055,.19)
    }
    if(blast&&blast>=knock)thump(s,blast,blastDelay,true)
    else if(knock>.06)thump(s,knock,delay,false)
    set(s.flame,flame*(.28+.066*sin(s.elapsed*31)+.053*cos(s.elapsed*17)),.035)
    set(s.grind,grind*(.20+.064*sin(s.elapsed*65)),.014)
    if(volume)breakup(s,broken,volume,breakDistance/343)
    // Reserve returning drivers first. Overtakes, snapshot replacement and
    // grid reordering should never swap a driver's pitch or gear history.
    for(const v of traffic)v.active=false
    // Reserve headroom using the unadjusted levels, then apply the user's
    // mix. Normalizing the adjusted levels would undo a slider reduction.
    let total=0
    for(let i=0;i<n;i++){
      const p=nearest[i]
      p.voice=null
      for(const v of traffic)if(v.key===p.key){v.active=true;p.voice=v;break}
      total+=p.gain
      if(s.pack&&!special(p.car)){
        packGain-=p.gain
        packLevel-=p.level
        packPitch-=p.level*p.p.speed
      }
    }
    if(s.pack){
      const far=max(0,packGain)
      const speed=packLevel>1e-8?clip(packPitch/(packLevel*90)):0
      const roar=far>.0001?min(.17,far*.54)*speed*clip(packLevel/far):0
      for(const band of s.pack){
        set(band.pitch,(155+420*speed)*band.order,.16)
        set(band.level,roar*(band.order===1?1:1.3),.14)
      }
    }
    const trim=.12/max(.12,total)
    for(let i=0;i<n;i++){
      const pick=nearest[i],b=pick.car,p=pick.p,d=pick.distance
      let v=pick.voice
      if(!v){
        for(const slot of traffic)if(!slot.active){v=slot;break}
        v.key=pick.key;v.active=true
        transmission(v.revs,b.kind?b.stock===true:s.stock,b.kind,b.tunerModel)
        const id=Number.isFinite(b.id)?b.id:i
        v.revs.t=id*.37
        v.tune=.993+(id*.00371)%.015
      }
      if(s.chaos)s.swap(v,b,set)
      const power=special(b)?1:revs(v.revs,p.speed,dt,p.pedal,b.d,b.pit,!pick.voice,false,p)
      const dx=p.x-listener.x,dy=p.y-listener.y
      const along=(dx*listener.vx+dy*listener.vy)/max(1,d)
      const away=(dx*p.vx+dy*p.vy)/max(1,d)
      const doppler=(343+max(-92,min(92,along)))/(343+max(-92,min(92,away)))
      const shift=doppler*v.tune
      if(b.kind==='chariot')gallop(v.team,p.speed,b,3.9,shift,set)
      else if(b.kind==='pod')set(v.freq,turbineHz(v.profile||rotorFor(b),p.speed,p.pedal,b.boosting)*shift,.062)
      else if(b.kind==='bike')set(v.freq,twinHz(v.revs.rpm,b,p.pedal)*shift,.021)
      else{
        const hz=v.revs.rpm/120*shift
        // Match the pulse frequency to the passing engine even when
        // the listener's graph uses the other series' pressure sample.
        const ratio=(v.revs.profile?.pulses?.length??(v.revs.stock?8:10))/(s.stock?8:10)
        set(v.freq,hz,pick.voice?.026:.005)
        set(v.rate,hz*s.cycleRate*ratio,pick.voice?.026:.005)
      }
      set(v.filter,(v.revs.stock?375:610)+(5940+2010*clip(p.pedal))*(1-pick.wall*.88)/(1+d/104),.055)
      const rush=.49*clip(Math.hypot(listener.vx-p.vx,listener.vy-p.vy)/70)*clip(1-d/32)
      set(v.wash,rush+(b.kind==='pod'&&b.boosting?1.5:0),.03)
      set(v.level,power*pick.level*trim,.039+.066*clip(d/200))
      if(v.pan){
        const right=dy*ca-dx*sa
        set(v.pan,max(-.92,min(.92,right/max(d*.8,4)))/ (1+.00032*d),.033)
      }
    }
    for(const v of traffic)if(!v.active){
      v.key=null
      set(v.level,0,.05)
    }
    if(s.room)s.room.activity=activityNear
    return slip
  }

  // A single local audio sprite. Offsets are mono 16 kHz source frames,
  // converted to seconds so the device can resample to its native rate.
  const clips={
    Ready:[0,26784],
    Ready2:[28384,16996],
    Green:[46980,18383],
    Inside:[66963,14308],
    Outside:[82871,14707],
    Inside2:[99178,16576],
    Outside2:[117354,16147],
    Left:[135101,13700],
    Right:[150401,14474],
    Left2:[166475,15445],
    Right2:[183520,15782],
    Wide:[200902,18517],
    Wide2:[221019,23876],
    High:[246495,21672],
    Low:[269767,20972],
    Stay:[292339,13694],
    Stay2:[307633,17578],
    Clear:[326811,15482],
    Clear2:[343893,14806],
    Clear3:[360299,18744],
    Caution:[380643,19294],
    Two:[401537,17794],
    White:[420931,23115],
  }
  const lines={
    'Get ready':['Ready','Ready2'],'Green flag':['Green'],Caution:['Caution'],
    Inside:['Inside','Inside2'],Outside:['Outside','Outside2'],
    'Car left':['Left','Left2'],'Car right':['Right','Right2'],
    'Three wide':['Wide','Wide2'],'Three wide high':['High'],'Three wide low':['Low'],
    Clear:['Clear','Clear2','Clear3'],Stay:['Stay','Stay2'],
    'Two to go':['Two'],'Final lap':['White']
  }
  const fallback={'Three wide':"You're three wide!",'Three wide high':'Three wide, stay high!',
    'Three wide low':'Three wide, stay low!',Stay:'Still there.',Clear:"You're all clear.",
    'Green flag':'Green, green, green!','Get ready':'All right, bud. Get ready.',
    'Final lap':'White flag. One to go!',Caution:"Caution! Yellow’s out!"}
  const variants=Object.create(null)
  let recording,loading=false,unavailable=false
  function loadRadio(ctx){
    if(recording||loading||typeof fetch!=='function')return
    loading=true;unavailable=false
    fetch('spotter.mp3?v=17').then(res=>{
      if(!res.ok)throw Error('Radio unavailable')
      return res.arrayBuffer()
    }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
      if(!(buffer?.duration>27))throw Error('Incomplete radio')
      recording=buffer
    }).catch(()=>{unavailable=true}).finally(()=>{loading=false})
  }
  let radio=true,utterance,candidate='',lastCall='',stable=0,cooldown=0,callAge=0,reminder=0
  const overlap=['Inside','Outside','Car left','Car right','Three wide','Three wide high','Three wide low']
  function cutCall(){
    const line=utterance
    if(!line)return
    utterance=null
    try{
      if(line.stop){line.stop();line.disconnect?.()}
      else window.speechSynthesis.cancel()
    }catch{}
  }
  function stopRadio(){
    candidate=lastCall='';stable=cooldown=reminder=0
    cutCall()
  }
  function stopVoices(){
    stopRadio()
    if(typeof CoDriver!=='undefined')CoDriver.stop()
  }
  function setSpotter(on){
    radio=!!on
    if(!radio)stopRadio()
  }
  if(typeof document!=='undefined')document.addEventListener?.('visibilitychange',()=>{
    if(document.hidden){stopMC();stopRadio()}
  })
  function speak(message){
    if(recording&&sound.receiver){
      const options=lines[message],index=variants[message]||0
      const [start,length]=clips[options[index%options.length]]
      variants[message]=index+1
      const line=sound.ctx.createBufferSource()
      line.buffer=recording
      line.playbackRate.value=1.055
      line.connect(sound.receiver)
      line.onended=()=>{line.disconnect?.();if(utterance===line)utterance=null}
      line.start(0,start/16000,length/16000)
      return line
    }
    // Do not enqueue a stale call when a slow download completes.
    if(loading&&!unavailable&&stable<.72)return
    const synth=window.speechSynthesis
    if(!synth||!window.SpeechSynthesisUtterance||synth.pending||synth.speaking)return
    const line=new window.SpeechSynthesisUtterance(fallback[message]||message)
    line.lang='en-US';line.rate=1.14;line.pitch=.91;line.volume=.76*mix.master*mix.spotter
    const regional=synth.getVoices?.().find(v=>/^en[-_]US/i.test(v.lang)&&/southern|texas|carolina/i.test(v.name))
    if(regional)line.voice=regional
    line.onend=line.onerror=()=>{if(utterance===line)utterance=null}
    synth.speak(line)
    return line
  }
  function announce(c,dt){
    if(!radio||!mix.master||!mix.spotter||!c.stock||c.walk||c.pit||c.engineOff||c.finished||c.d.out||
       (typeof document!=='undefined'&&document.hidden)){
      if(candidate||lastCall||utterance)stopRadio()
      return
    }
    if(utterance&&(callAge+=dt)>1.85)cutCall()
    const message=Object.hasOwn(lines,c.spotter)?c.spotter:''
    if(candidate!==message){candidate=message;stable=0;reminder=0}
    stable+=dt;cooldown=max(0,cooldown-dt)
    if(!message){
      if(stable>.5)lastCall=''
      return
    }
    // Cautions and a new three-wide overlap can break in immediately.
    // Repeat a held overlap sparingly, never a stale instruction to move.
    const flag=message==='Caution'||message==='Green flag'
    const urgent=flag||message.startsWith('Three wide')
    const repeat=message===lastCall&&overlap.includes(message)&&stable>3.4+reminder*5.5
    if(!repeat&&message===lastCall||!flag&&stable<.11||!urgent&&cooldown>0)return
    if(message==='Clear'&&!overlap.includes(lastCall))return
    if(utterance){
      if(urgent||overlap.includes(message)&&lastCall==='Clear'||message==='Clear'&&callAge>.48)cutCall()
      else return
    }
    try{
      stopMC()
      utterance=speak(repeat?'Stay':message)
      if(!utterance)return
      if(repeat)reminder++
      callAge=0;lastCall=message;cooldown=.48
    }catch{utterance=null;lastCall=message}
  }

  let sound,owner,m,nap,enabled=false
  function selectSeries(ctx,stock,chaos,place=venue()){
    if(sound?.ctx===ctx&&sound.stock===stock&&sound.chaos===chaos&&(sound.room?.place||null)===place)return
    if(sound){stopMC();stopVoices()}
    sound?.dispose()
    sound=build(ctx,stock,place,chaos)
  }
  function unlock(){
    if(typeof window==='undefined')return
    const Context=window.AudioContext||window.webkitAudioContext
    if(!Context)return
    clearTimeout(nap)
    enabled=true
    try{
      const ctx=!sound||sound.ctx.state==='closed'?new Context():sound.ctx
      const local=typeof me!=='undefined'?me:owner
      selectSeries(ctx,local?.stock===true,!!local?.kind)
      sound.ctx.resume().catch(()=>{})
    }catch{} // Sound is optional when a browser blocks audio.
  }
  // Cancel pending collisions, music and horns when crossing the park
  // entrance as well as when muting. Reuse the graph and the user mix.
  function clearField(){
    stopMC()
    sound.history.clear()
    sound.broken.clear()
    const {ctx}=sound
    // Discard queued impacts, overrun and any lingering preview sounds.
    // Keep gains on the user faders intact when waking the same graph.
    for(const level of sound.levels){
      level.cancelScheduledValues(ctx.currentTime)
      level.setTargetAtTime(0,ctx.currentTime,.004)
    }
    sound.ring.cancelScheduledValues(ctx.currentTime)
    sound.bump.cancelScheduledValues(ctx.currentTime)
    for(const side of sound.sides){
      side.horn?.pitch.cancelScheduledValues(ctx.currentTime)
      side.band?.reset(ctx.currentTime,null)
      side.stunt?.clear(ctx.currentTime)
      side.gust?.clear(ctx.currentTime)
      side.star?.clear(ctx.currentTime)
      side.drop?.clear(ctx.currentTime)
      side.dropUntil=0
    }
    sound.dance?.band?.reset(ctx.currentTime,null)
    sound.footballCue?.pitch.cancelScheduledValues(ctx.currentTime)
    sound.passInAir=false;sound.playPhase=null
    sound.medicCue?.pitch.cancelScheduledValues(ctx.currentTime)
    sound.lock?.pitch.cancelScheduledValues(ctx.currentTime)
    sound.dispatch?.pitch.cancelScheduledValues(ctx.currentTime)
    sound.lockPhase=null
    sound.boot?.clear(ctx.currentTime)
    sound.road?.clear(ctx.currentTime)
    sound.gun?.clear(ctx.currentTime)
    sound.ringCue?.pitch.cancelScheduledValues(ctx.currentTime)
    sound.downbeat=null
    if(sound.midway)for(const v of Object.values(sound.midway))v.pitch.cancelScheduledValues(ctx.currentTime)
    sound.airborne=false;sound.lastZ=sound.foot=0
  }
  function silence(){
    stopVoices()
    if(!enabled||!sound)return
    enabled=false
    clearField()
    const {ctx,master}=sound
    master.setTargetAtTime(0,ctx.currentTime,.006)
    clearTimeout(nap)
    nap=setTimeout(()=>ctx.suspend().catch(()=>{}),65)
  }
  function roadMotor(s,spec,rev,load,speed,brake,power,set){
    s.selectMotor(spec)
    const quad=spec===motors.atv,hybrid=spec===motors.prototype,turbo=spec===motors.rally||!!spec?.turbo
    if(quad||s.quad){
      const v=s.quad??=s.quadVoice()
      const flutter=1+.009*sin(m.t*27)+.005*sin(m.t*38)
      set(v.rate,m.rpm*flutter/4800,.025)
      set(v.filter,590+rev*1020+load*2070,.035)
      set(v.level,quad?power*(.16+load*.15+rev*.064):0,.014)
    }
    // The prototype's electric whine follows wheel speed across shifts
    // and swells under regeneration. The rally turbo trails the throttle.
    if(hybrid||turbo||s.aux){
      const v=s.aux??=s.auxiliary()
      const spin=clip(speed/97)
      set(v.pitch,hybrid?350+2460*spin:620+1850*rev*load,hybrid?.044:.18)
      set(v.level,power*(hybrid?spin*(.009*load+.018*brake):turbo?.011*load*rev:0),.085)
    }
  }
  function update(c,dt,throttle,impact,sfx,grid=[]){
    // A network snapshot can replace the local object without changing seats.
    const stock=c.stock===true
    const won=c.kind&&c.steals>m?.steals&&owner?.id===c.id
    const fresh=m?.stock!==stock||m?.profile!==profileFor(c.kind,c.tunerModel)||m?.vehicleId!==c.vehicleId||owner?.kind!==c.kind||c!==owner&&(!owner||c.id==null||c.id!==owner.id||
       (c.s<0&&!c.v&&!c.d.out&&(owner.v||owner.d.out)))
    if(fresh){
      stopRadio()
      m=transmission({},stock,c.kind,c.tunerModel)
      if(sound){sound.history.clear();sound.broken.clear();for(const v of sound.traffic)v.key=null}
    }
    owner=c
    m.vehicleId=c.vehicleId;m.steals=c.steals||0
    const d=c.d
    const seat=c.walk?.kart&&c.kart,park=!!seat?.park
    throttle=pitInput(c,throttle)
    const parked=c.kind&&c.walk&&!park
    const fallen=riding(c)?.crash
    if(parked||fallen)throttle=0
    const motorPower=revs(m,c.v,dt,throttle,d,c.pit,fresh&&(stock||!!m.profile),c.engineOff||park||fallen||special(c),c)*
      (parked?.54*clip(1-distanceTo(seat||c.walk,c)/65):1)
    const power=c.kind==='bike'?0:motorPower
    c.gear=m.gear
    c.rpm=m.rpm
    if(!sfx){silence();return}
    if(!enabled||!sound||sound.ctx.state!=='running')return
    selectSeries(sound.ctx,stock,!!c.kind)
    announce(c,min(.25,max(0,dt)))
    const s=sound,t=s.ctx.currentTime
    const set=(param,value,tau=.024)=>param.setTargetAtTime(value,t,tau)
    if(!!s.inPark!==park){
      clearField()
      s.inPark=park
    }
    const vehicle=seat||c,speed=Math.abs(vehicle.v)
    const pedal=seat?(seat.reverse?-1:1)*(seat.pedal||0):throttle
    const spec=m.profile,quad=spec===motors.atv,rally=spec===motors.rally||!!spec?.turbo
    const drive=clip(speed/(seat?55:spec?.shifts.at(-1)??90)),brake=clip(-pedal)*clip(speed/18)
    const load=max(m.load,clip(-m.shift/.145)*.65)
    const rev=m.rpm/limitFor(c.kind,stock,c.tunerModel)
    roadMotor(s,spec,rev,load,speed,brake,power,set)
    const overrun=(1-load)*clip((c.v-9)/22)
    const shake=(stock?.0035:.002)*sin(m.t*23)+d.engine*.017*sin(m.t*49)
    const hz=m.rpm/120*(1+shake)
    const duck=utterance?.21:typeof CoDriver!=='undefined'&&CoDriver.speaking?.32:0
    set(s.master,.68-duck*mix.spotter,stock?.018:.008)
    set(s.motor,hz,.012)
    set(s.burn,hz*s.cycleRate*(spec?.pulses?spec.pulses.length/10:1),.012)
    set(s.colour,stock?940+rev*1430+load*3410:1420+rev*1710+load*3840,.019)
    set(s.bark,power*(.155+.216*load+.091*rev+.056*overrun)*(quad?0:stock?1.08:1),.009)
    set(s.chest,power*(.125+.104*load+.111*overrun)*(quad?0:stock?1.34:1),.018)
    set(s.low,hz,.012)
    set(s.gearbox,hz*(13.85+d.drive*.18*sin(m.t*30)),.015)
    set(s.gate,940+rev*1750+load*3060,.028)
    set(s.body,power*(.042+load*.057+rev*.020)*(quad?.4:spec?1.64:stock?1.26:1),.009)
    set(s.trumpets,power*load*rev*rev*(quad?0:stock?.129:.215),.011)
    set(s.bass,power*(.064+load*.019+overrun*.034)*(stock?1.53-.28*rev:1-.28*rev),.014)
    set(s.gears,power*drive*(.0018+.002*load+.0035*overrun+d.drive*.014)*(c.trans?.clutch?0:stock?.5:1))
    // The same hiss filter carries intake noise and the short brake hiss.
    const jet=s.chaos?mixedDrive(s,c,throttle,set,motorPower-power):0
    const release=rally?.24*m.lift*(.75+.25*sin(89*m.t)):0
    set(s.air,mix.engine*(jet+power*(.049*load*rev+.13*m.lift+release))+mix.tires*.055*brake,.025)
    // A short exhaust bark on ignition cut or rev matching, with a second
    // softer pulse when the pedal snaps shut. Schedule on the audio clock
    // to keep the transients short even on a slow frame.
    if(m.pop||d.out||d.cut||c.engineOff||fallen){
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
    const surface=ground(vehicle)
    const ride=surface&&riding(vehicle)
    const rolling=ride&&!ride.crash
    // Low fork chatter pulses with the actual bar movement. A washing
    // front chirps higher than a rear stepping out under power.
    const chatter=rolling?clip(speed/20)*max(
      clip(((ride.risk||0)-.6)*2.5)*(.48+.17*sin(m.t*96)),
      .45*clip(ride.wobble||0)+.55*clip(Math.abs(ride.shake||0))):0
    const wash=rolling?clip(ride.front||0):0
    const rear=rolling?clip(Math.abs(ride.slip||0)):0
    const skid=max(wheelSlip(vehicle),.65*brake,chatter)
    const lock=vehicle.handbrake&&surface?skid:0
    const own=park||surface!=='asphalt'||c.pit||special(c)?0:wheelSlip(c)
    const slip=max(own,mixTraffic(s,c,grid,dt,set,impact,won))
    const grit=surface==='gravel'?.13:surface==='dirt'?.064:surface==='sand'?.094:0
    const noise=surface==='trap'?clip(speed/22)*(.26+.08*sin(m.t*53)+.095*chatter):
      grit?clip(speed/9+(vehicle.trans?.wheelspin?.74:0))*(grit+.21*skid+.062*lock)*(.9+.10*sin(m.t*39)):.15*chatter
    const pitch=grit?gritHz(surface)+1280*skid-390*lock:chatter?390+230*chatter+150*wash:930
    set(s.tread,s.nearGrit>noise?s.nearGritHz:pitch,.03)
    set(s.dirt,max(noise,s.nearGrit)+.33*min(noise,s.nearGrit),.012)
    const enclosed=s.room?ambience(s.room,c,s.elapsed,set):0
    set(s.wind,.19*drive*drive*(1-.38*enclosed),.09)
    // The listener goes with the driver. Short, noise-based footfalls
    // alternate with the gait, plus a harder landing and helmet clatter.
    const w=c.walk,h=park?null:c.helmet
    toys(s,w,t,set)
    recovery(s,c,t)
    const foot=w&&w.ride==null&&!w.kart&&!w.scoot&&w.speed>1&&!w.hit&&!w.jump&&!w.gust?sin(w.stride)>0?1:2:0
    function tap(volume,level,decay){
      volume.cancelScheduledValues(t)
      set(volume,level,.002)
      volume.setTargetAtTime(0,t+.012,decay)
    }
    if(foot&&foot!==s.foot)tap(s.soles,.27*clip(w.speed/6),.033)
    if(w&&!w.jump&&s.airborne)tap(s.soles,.46,.065)
    if(h&&s.lastZ>.002&&h.z===0)tap(s.shell,.21*clip(1-Math.abs(trackGap(w||c,h))/34),.034)
    if(w?.kit&&!s.hadKit)tap(s.shell,.24,.058)
    if(w&&(c.crew?.hits||0)>s.bells)tap(s.shell,.62,.17)
    s.bells=c.crew?.hits||0;s.hadKit=!!w?.kit
    s.foot=foot;s.airborne=!!w?.jump;s.lastZ=h?.z||0
    // The locked rear axle adds broad scrub below the pitched squeal.
    const locked=surface==='asphalt'?lock:0
    set(s.tire,.20*slip+.065*locked,.023)
    set(s.rubber,.62*slip,.025)
    set(s.resonance,840+360*slip-205*locked+185*drive+60*sin(m.t*26)+30*sin(m.t*44)+300*wash-230*rear,.014)
    // Two short pneumatic bursts. Only the final tire change has tool noise,
    // even for longer wing repairs or a car waiting for a gap after service.
    const left=!park&&c.pit?.phase==='service'&&!d.out?(c.pit.remaining||0):0
    const elapsed=(left>1.5?2.42:1.13)-left
    const burst=w?.work?clip(sin(6*Math.PI*w.work)*2):clip(elapsed/.055)*clip((.46-elapsed)/.12)
    set(s.wrench,.24*burst*(.72+.28*sin(m.t*67)),.009)
    set(s.spin,950+1200*burst+90*sin(m.t*44),.015)
  }
  return {unlock,update,silence,setMix,setSpotter,transmission,revs,redline,stockRedline,limitFor,
    get noteBus(){return enabled&&sound?.ctx.decodeAudioData?sound.paceBus:null},
    get noteVolume(){return mix.master*mix.spotter},
    get needsGesture(){return enabled&&sound?.ctx.state==='suspended'}}
})()
if(typeof module!=='undefined')module.exports=RaceAudio
