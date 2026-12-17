'use strict'

// All samples are made once, locally. In particular, sixteen moving hooves
// don't need sixteen oscillators or timing callbacks on the render thread.
globalThis.CircusAudio=(()=>{
  const {PI,sin,cos,exp,min,max,abs,round,random}=Math
  const tau=2*PI,rate=22050
  const unit=x=>max(0,min(1,x))
  const noise=()=>2*random()-1

  // A damped resonator. The same short excitation can describe a hollow
  // wooden rim, a hoof on packed dirt or one of the formants of a shout.
  function ring(hz,width){
    const r=exp(-PI*width/rate),a=2*r*cos(tau*hz/rate),b=r*r
    const drive=Math.sqrt(1-b)*sin(tau*hz/rate)
    let y=0,z=0
    return x=>{
      const v=drive*x+a*y-b*z
      z=y;y=v
      return v
    }
  }
  function* samples(motionOnly=false,rand=random){
    const noise=()=>2*rand()-1
    function sample(seconds,fill){
      const data=new Float32Array(round(seconds*rate))
      fill(data)
      return normalize(data)
    }
    function normalize(data){
      let peak=.001
      for(let i=0;i<data.length;i++)peak=max(peak,abs(data[i]))
      for(let i=0;i<data.length;i++)data[i]/=peak
      return data
    }
    function strike(data,time,amplitude,hz,decay,grit){
      const start=round(time*rate),len=round(6*decay*rate)
      const body=ring(hz,60),edge=ring(4.3*hz,190)
      const loss=exp(-1/(decay*rate))
      for(let i=0,fall=1;i<len;i++,fall*=loss){
        const attack=min(1,(i+1)/15)
        const x=noise(),thud=body(x)+.45*sin(tau*hz*i/rate*(.65+.32*fall))
        data[(start+i)%data.length]+=amplitude*attack*fall*(thud+grit*fall*(edge(x)+.45*x))
      }
    }
    // Two unsynchronised horses to each side. A gathered group of four
    // beats, then the suspension phase. Drift the second pair in and out
    // of step over the length of the loop.
    function* gallop(){
      const data=new Float32Array(5*rate)
      for(let h=0;h<2;h++){
        const strides=11+h
        for(let n=0;n<strides;n++){
          const stride=5/strides,beat=(n+.13+h*.39)*stride
          const weight=(h?.61:1)*(1+.15*noise())
          ;[0,.19,.35,.58].forEach((offset,j)=>{
            const t=beat+(offset+.018*noise())*stride
            const pitch=138+32*noise()+j*12
            strike(data,t,weight*[1,.58,.65,.92][j],pitch,.026,.82)
            strike(data,t+.014,.31*weight,pitch*2.1,.011,1.25)
          })
          if(motionOnly)yield
        }
      }
      return normalize(data)
    }
    const wheel=new Float32Array(round(2.8*rate))
    const rumble=ring(84,90),rattle=ring(460,270)
    for(let i=0;i<wheel.length;i++){
      const x=noise()
      wheel[i]=.28*rumble(x)+.083*rattle(x)+.07*x
      if(motionOnly&&i%8192===8191)yield
    }
    for(let i=0;i<18;i++){
      const t=i*2.8/18
      strike(wheel,t,.36+.18*noise(),280,.019,.55)
      for(let j=0;j<4;j++)strike(wheel,t+rand()*.14,.14,600+230*noise(),.008,1.12)
      if(motionOnly&&i%2)yield
    }
    normalize(wheel)
    if(motionOnly)return {wheel,hoof:yield* gallop()}
    yield
    const crowd=sample(4.8,data=>{
      const low=ring(330,320),high=ring(760,410),air=ring(1740,720)
      for(let i=0;i<data.length;i++){
        const x=noise()
        data[i]=low(x)+.85*high(x)+.31*air(x)+.07*x
      }
      // Individual voices climbing out of the crowd bed.
      for(let n=0;n<22;n++){
        const start=round(random()*data.length),len=round((.36+random()*.77)*rate)
        const pitch=190+random()*330,drift=noise()*.15
        let phase=0
        for(let i=0;i<len;i++){
          const u=i/len
          phase+=tau*pitch/rate*(1+drift*u+.15*sin(PI*u)+.019*sin(6*PI*u))
          data[(start+i)%data.length]+=.28*sin(PI*u)*(sin(phase)+.72*sin(phase*2))
        }
      }
    })
    yield
    const horn=sample(.88,data=>{
      let phase=0
      for(let i=0;i<data.length;i++){
        const t=i/rate,env=unit(t*31)*unit((.88-t)*4.2)
        phase+=tau*293.66/rate*(1-.063*exp(-t*48)+.005*sin(31*t))
        const reed=sin(phase+.63*sin(phase-.48))
        data[i]=env*(.39*reed+.42*sin(2*phase)+.23*sin(3*phase)+.09*sin(5*phase)+
          env*(.12*sin(4*phase)+.055*sin(7*phase))+.028*noise())
      }
    })
    function cry(horse){
      const duration=horse?1.36:.64
      return sample(duration,data=>{
        const first=ring(horse?990:690,140),second=ring(horse?2240:1180,210)
        const hiss=ring(4340,1300)
        let phase=0
        for(let i=0;i<data.length;i++){
          const u=i/data.length,t=i/rate,x=noise(),flutter=sin(52*t+4*t*t)
          const freq=horse?285+485*unit(t*4)*(1-u)+165*sin(PI*u)+55*flutter*u:
            135+104*sin(PI*unit(u*1.25))+11*flutter
          phase+=tau/rate*freq*(1+x*(horse?.06:.17))
          const voice=sin(phase+1.32*sin(phase))+.17*x
          const env=unit(t*16)*unit((duration-t)*3.7)*(1+.35*u*flutter)
          data[i]=env*(first(voice)+.7*second(voice)+.29*hiss(x)+.38*sin(phase))
        }
      })
    }
    yield
    const hit=sample(.4,data=>{
      strike(data,0,1.4,94,.054,.56)
      strike(data,.009,1,238,.036,1.6)
      strike(data,.032,.67,624,.025,1)
    })
    const splinters=sample(1.24,data=>{
      for(let i=0;i<52;i++){
        const t=random()**2*.98
        strike(data,t,1-t,180+random()*950,.016,.91)
      }
      for(let i=0;i<4;i++)strike(data,.087+i*.202,1-.17*i,134,.046,.5)
    })
    yield
    const left=yield* gallop()
    yield
    const right=yield* gallop()
    yield
    // A flat sandal on sand has a muted heel and a second, granular
    // toe scrape. A roll sustains the scrape between shoulder and hip.
    function sand(roll,heel){
      return sample(roll?.51:.21,data=>{
        const grains=ring(2850,1800),cloth=ring(640,390)
        strike(data,.002,.7,heel,.036,.19)
        strike(data,roll?.231:.047,.41,heel*1.64,.028,.26)
        for(let i=0;i<data.length;i++){
          const u=i/data.length,x=noise()
          const brush=roll?.83+.17*sin(u*25):unit(u*7)*exp(-3*u)
          data[i]+=.25*brush*sin(PI*u)*(.88*grains(x)+cloth(x)+.56*x)
        }
        for(let i=0;i<(roll?43:14);i++){
          strike(data,random()*(roll?.39:.14),.032,890+random()*1300,.005,.42)
        }
      })
    }
    const stepL=sand(false,106),stepR=sand(false,120),roll=sand(true,86)
    const pass=sample(.65,data=>{
      // Rush of air from the team followed by a loose axle clattering past.
      const air=ring(230,260),dust=ring(1180,980)
      for(let i=0;i<data.length;i++){
        const u=i/data.length,x=noise(),env=sin(PI*u)**2
        data[i]=.47*env*(air(x)+.61*(1-u)*dust(x))
      }
      for(let i=0;i<5;i++)strike(data,.185+i*.04,.34,220-i*15,.026,.87)
    })
    yield
    const call=sample(.67,data=>{
      let phase=0
      for(let i=0;i<data.length;i++){
        const t=i/rate,first=t<.235,u=first?t/.235:(t-.235)/.435
        const hz=first?1310+285*u:1650-440*u*u
        phase+=tau/rate*hz*(1+.011*sin(t*54)+.008*noise())
        const env=unit(u*9)*unit((.94-u)*6)
        data[i]=env*(sin(phase)+.14*sin(phase*2)+.095*noise())
      }
    })
    const breath=sample(.63,data=>{
      const throat=ring(220,160),air=ring(1180,620)
      for(let i=0;i<data.length;i++){
        const t=i/rate,x=noise()
        const pulse=1+.46*sin(127*t-64*t*t)
        const env=unit(t*24)*exp(-4.2*t)*unit((.63-t)*10)
        data[i]=env*pulse*(throat(x)+.48*air(x)+.14*x)
      }
    })
    // Short bronze chimes share the horn bus and stone wall reflections.
    const chime=sample(.54,data=>{
      for(let i=0;i<data.length;i++){
        const t=i/rate,p=t*tau*587.33
        data[i]=unit(t*380)*exp(-t*8)*(sin(p)+.36*sin(2.71*p)+.18*sin(4.3*p)*exp(-t*22))
      }
    })
    return {left,right,wheel,crowd,horn,chime,shout:cry(false),neigh:cry(true),breath,hit,splinters,stepL,stepR,roll,pass,call}
  }

  function panNode(ctx,position){
    if(!ctx.createStereoPanner)return ctx.createGain()
    const p=ctx.createStereoPanner()
    p.pan.value=position
    return p
  }
  function gain(ctx,destination,value){
    const g=ctx.createGain()
    g.gain.value=value
    g.connect(destination)
    return g
  }
  function loop(ctx,buf,bus,position,offset=0){
    const source=ctx.createBufferSource(),pan=panNode(ctx,position)
    const level=gain(ctx,pan,0)
    pan.connect(bus)
    source.buffer=buf;source.loop=true
    source.connect(level);source.start(0,offset)
    return (volume,speed)=>{
      const now=ctx.currentTime
      level.gain.setTargetAtTime(volume,now,.062)
      source.playbackRate.setTargetAtTime(speed,now,.082)
    }
  }
  // Warm one sample group per idle turn on the menu. Creating or resuming
  // an actual AudioContext is reserved for a gesture (including on iOS).
  const pending=samples()
  let prepared
  function warm(){
    if(prepared)return
    prepared=pending.next().value
    if(prepared)return
    if(globalThis.requestIdleCallback)requestIdleCallback(warm,{timeout:180})
    else setTimeout(warm,40)
  }
  function graph(ctx,mix){
    while(!prepared)prepared=pending.next().value
    const bank={}
    for(const [name,data] of Object.entries(prepared)){
      const buf=ctx.createBuffer(1,data.length,rate)
      buf.getChannelData(0).set(data)
      bank[name]=buf
    }
    const master=gain(ctx,ctx.destination,mix.master)
    const compressor=ctx.createDynamicsCompressor()
    compressor.threshold.value=-13
    compressor.knee.value=9
    compressor.ratio.value=6
    compressor.attack.value=.003
    compressor.release.value=.19
    // A pile-up can place several near-identical transients on the same
    // sample. Leave the main mix linear and round off just the loud peaks.
    const limiter=ctx.createWaveShaper()
    const curve=new Float32Array(2049)
    for(let i=0;i<curve.length;i++){
      const x=i/1024-1
      curve[i]=abs(x)<.65?x:Math.sign(x)*(.65+.32*Math.tanh((abs(x)-.65)/.32))
    }
    limiter.curve=curve
    compressor.connect(limiter);limiter.connect(master)
    const bus={master}
    for(const name of ['team','rivals','crowd','horns','impact']){
      bus[name]=gain(ctx,compressor,mix[name])
    }
    // Stone terraces reflect the loud transients from opposite sides.
    const wall=ctx.createBiquadFilter()
    wall.type='lowpass';wall.frequency.value=3100
    for(const name of ['horns','impact','crowd'])bus[name].connect(wall)
    for(const [delay,position,amount] of [[.072,-.7,.2],[.138,.68,.14],[.232,-.18,.092]]){
      const tap=ctx.createDelay(.25),pan=panNode(ctx,position)
      tap.delayTime.value=delay
      wall.connect(tap);tap.connect(pan);pan.connect(gain(ctx,compressor,amount))
    }
    const pack=ctx.createBiquadFilter()
    pack.type='lowpass';pack.frequency.value=1850;pack.connect(bus.rivals)
    const left=loop(ctx,bank.left,bus.team,-.34)
    const right=loop(ctx,bank.right,bus.team,.34)
    const wheel=loop(ctx,bank.wheel,bus.team,0)
    const inside=loop(ctx,bank.right,pack,-.79,1.47)
    const outside=loop(ctx,bank.left,pack,.79,2.13)
    const gallery=loop(ctx,bank.crowd,bus.crowd,-.85)
    const stands=loop(ctx,bank.crowd,bus.crowd,.85,1.59)
    return {bank,bus,left,right,wheel,inside,outside,gallery,stands,pack}
  }

  // A lapped rival can be right alongside the listener.
  const distance=(a,b)=>Math.hypot(globalThis.CircusRace.walkDistance(a,b),a.x-b.x)
  const stereo=x=>max(-.93,min(.93,x))
  const cadence=v=>.52+.57*unit(v/21)
  // Road races borrow just the moving loops, with a private random
  // stream. Prepare them in small batches while the garage is open.
  let seed=239,motion,warming=false
  const moving=samples(true,()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  function prepareTeam(){
    if(motion)return
    const start=performance.now()
    do{motion=moving.next().value}while(!motion&&performance.now()-start<3)
    if(!motion)scheduleTeam()
  }
  function scheduleTeam(){
    if(globalThis.requestIdleCallback)requestIdleCallback(prepareTeam,{timeout:140})
    else setTimeout(prepareTeam,16)
  }
  return class CircusAudio{
    static warmTeam(){
      if(motion||warming||!(globalThis.AudioContext||globalThis.webkitAudioContext))return
      warming=true
      scheduleTeam()
    }
    static teamLoops(ctx){
      while(!motion)motion=moving.next().value
      const bank={}
      for(const [name,data] of Object.entries(motion)){
        const buf=ctx.createBuffer(1,data.length,rate)
        buf.getChannelData(0).set(data)
        bank[name]=buf
      }
      return bank
    }
    constructor(){
      this.mix={master:.8,team:1,crowd:1,impact:1,horns:1,rivals:1}
      this.paused=false
      this.shots=new Set()
      this.reset()
      if(!prepared&&(globalThis.AudioContext||globalThis.webkitAudioContext))setTimeout(warm,0)
    }
    reset(player){
      this.player=player
      this.nextCall=this.nextHit=this.nextShout=this.nextBreath=this.swell=0
      this.stepPhase=new Int8Array(8).fill(-1)
      this.approach=new Float32Array(8).fill(NaN)
      this.nextPass=this.nextStep=0
      this.tick=0
    }
    unlock(){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Context)return
      if(!this.ctx){
        try{
          this.ctx=new Context()
          this.sound=graph(this.ctx,this.mix)
        }catch{
          this.ctx?.close().catch(()=>{})
          this.ctx=null
          return
        }
      }
      if(!this.paused&&this.ctx.state!=='running')this.ctx.resume().catch(()=>{})
    }
    setMix(values){
      for(const name in this.mix){
        if(!Number.isFinite(values[name]))continue
        const v=this.mix[name]=unit(values[name])
        this.sound?.bus[name].gain.setTargetAtTime(v,this.ctx.currentTime,.013)
      }
    }
    pause(on){
      if(this.paused===on)return
      this.paused=on
      if(!this.ctx)return
      if(on){
        for(const source of this.shots)source.stop()
        this.shots.clear()
        this.ctx.suspend().catch(()=>{})
      }else{
        this.ctx.resume().catch(()=>{})
      }
    }
    play(name,channel,volume,speed=1,pan=0,delay=0,duration=0){
      if(this.shots.size>=20||!this.mix.master||!this.mix[channel]||volume<.003)return
      const {ctx,sound}=this
      const source=ctx.createBufferSource(),p=panNode(ctx,pan)
      const level=gain(ctx,p,volume)
      source.buffer=sound.bank[name];source.playbackRate.value=speed
      source.connect(level);p.connect(sound.bus[channel])
      this.shots.add(source)
      source.onended=()=>{
        this.shots.delete(source)
        source.disconnect();level.disconnect();p.disconnect()
      }
      const when=ctx.currentTime+delay
      source.start(when)
      if(duration){
        level.gain.setValueAtTime(volume,when+duration*.58)
        level.gain.linearRampToValueAtTime(0,when+duration)
        source.stop(when+duration)
      }
    }
    event(e,state){
      if(!this.ctx||this.paused||!this.mix.master)return
      const me=state.player,now=this.ctx.currentTime
      const horn=(pitch,delay=0,duration=0,volume=.24)=>{
        this.play('horn','horns',volume,pitch,-.25,delay,duration)
        this.play('horn','horns',volume*.54,pitch*.992,.35,delay+.019,duration)
      }
      if(e.type==='countdown'){
        if(e.count===3){
          this.reset(me)
          this.play('neigh','team',.17,.91,-.37,.24)
        }
        if(e.count)horn([0,1.125,1,.75][e.count],0,.29)
        else{
          horn(1.5);horn(.75,0,0,.16)
          this.swell=1
          this.nextCall=now+8
        }
        return
      }
      if(e.type==='lap'||e.type==='finish'){
        if(e.id!==me.id)return
        this.swell=1
        if(e.type==='lap')horn(1.5,0,.24,.16)
        else{
          horn(1,0,.23);horn(1.25,.24,.23);horn(1.5,.48);horn(.75,.48,0,.16)
        }
        return
      }
      // Move the listener off the axle when a driver gets down. Someone
      // hitting your abandoned wreck may be half a circuit away.
      const own=e.id===me.id,listener=me.walk||me
      const mine=own||(e.type!=='debris'&&e.other===me.id)
      const d=mine?0:distance(e,listener),near=1/(1+d*d/250)
      const pan=e.type==='wall'?Math.sign(e.x)*.8:stereo((e.x-listener.x)/7)
      const power=unit(e.power??.5)
      const bus=own?'team':'rivals',level=own?1:.58/(1+d*d/49)
      switch(e.type){
        case 'grab':
        case 'bank':
        case 'steal':
        case 'drop': {
          if(!mine&&d>12)return
          const lost=e.type==='drop'||(e.type==='steal'&&!own)
          const notes=lost?[1,.67]:e.type==='bank'?[1,1.25,1.5,2]:[1,1.5]
          notes.forEach((pitch,i)=>this.play('chime','horns',.31*level,pitch,pan,.08*i))
          if(e.type==='bank')this.swell=max(this.swell,.8*near)
          return
        }
        case 'roll':
          this.play('roll',bus,.64*level,1.04+.06*noise(),pan)
          return
        case 'exit':
          this.play('stepL',bus,.53*level,.94,pan)
          this.play('stepR',bus,.44*level,.91,pan,.122)
          this.stepPhase[e.id]=-1
          return
        case 'recall':
          this.play('call',bus,.15*level,1+.04*noise(),pan)
          return
        case 'reserve':
        case 'enter':
          this.play('hit',bus,.34*level,1.39,pan,0,.2)
          if(e.type==='reserve')this.play('neigh',bus,.32*level,1.11,pan,.08)
          return
        case 'harness':
          this.play('neigh',bus,.47*level,1.08,pan,.065)
          return
        case 'wheel':
          this.play('splinters','impact',.46*near,1.32,pan,.08)
          this.play('hit','impact',.26*near,1.48,pan,.39)
          return
        case 'eject':
          this.play('shout',bus,.53*level,.92,pan)
          this.play('roll',bus,.64*level,.9,pan,.33)
          return
        case 'trample':
          this.swell=max(this.swell,.72*near)
          this.play('hit','impact',.61*near,.73,pan)
          this.play('roll','impact',.72*near,.79,pan,.077)
          this.play('shout','impact',.42*near,.84+.08*noise(),pan,.025)
          return
      }
      if(e.type==='bash'){
        if(mine||d<8)this.play('shout','impact',.23*near,.88+.22*random(),pan,0,.37)
        return
      }
      const wreck=e.type==='wreck',debris=e.type==='debris'
      if(!wreck&&!debris&&e.type!=='wall'&&e.type!=='hit')return
      this.swell=max(this.swell,wreck?.86:(.17+.42*power)*near)
      if(near<.03||(!mine&&!wreck&&now<this.nextHit))return
      this.nextHit=now+.085
      const force=near*(wreck?1:.35+.65*power)
      this.play('hit','impact',.94*force,.96+.12*noise()-.28*power,pan)
      if(wreck||debris||power>.5||e.type==='wall'){
        this.play('splinters','impact',.61*force,.93+.16*noise(),pan,.016,wreck?0:.42)
      }
      if(wreck||power>.45&&now>this.nextShout){
        this.play('shout','impact',.42*force,.93+.15*noise(),pan,.075)
        this.nextShout=now+1.3
      }
      if(wreck&&near>.16&&now>this.nextCall-5){
        this.play('neigh','team',.27*near,1+.12*noise(),pan,.27)
        this.nextCall=now+9
      }
    }
    footsteps(racer,listener,own,now){
      const w=racer.walk
      // The animation's stride already accounts for running, sprinting
      // and network interpolation. Emit only the newest landing after a gap.
      const leg=cos(w.stride)>0?0:1,prior=this.stepPhase[racer.id]
      this.stepPhase[racer.id]=leg
      if(w.roll||w.stun||w.recall||leg===prior||prior<0)return
      const speed=Math.hypot(w.vx,w.vy)
      if(speed<.7)return
      const d=own?0:distance(w,listener)
      if(!own&&(d>10||now<this.nextStep||this.shots.size>9))return
      if(!own)this.nextStep=now+.072
      const level=own?.33+.16*unit(speed/8):.22/(1+d*d/16)
      this.play(leg?'stepR':'stepL',own?'team':'rivals',level,1+.067*noise(),
        own?(leg?.18:-.18)*cos(w.yaw||0):stereo((w.x-listener.x)/5))
    }
    update(state,dt){
      if(!this.ctx||this.paused)return
      const me=state.player
      if(me!==this.player)this.reset(me)
      // Smooth the loops at audio rate, refreshing targets at most 30 Hz.
      this.tick-=dt
      this.swell*=exp(-dt*1.03)
      if(this.tick>0)return
      this.tick=1/30
      const {sound,ctx}=this
      const foot=me.walk,listener=foot||me
      const speed=me.out||state.done||foot?0:me.speed
      const run=unit(speed/19),pressure=unit(speed/5)*(.55+.45*run)
      const wear=unit(1-me.hp/100)
      // Breathing gives a tired team a distinct sound even when the speed
      // recovers on the exit of a bend.
      if(pressure>.5&&ctx.currentTime>this.nextBreath&&(me.push||me.stamina<35)){
        const tired=me.winded||me.stamina<25
        this.play('breath','team',tired?.31:.17,.92+.15*noise(),.38*noise())
        this.nextBreath=ctx.currentTime+(tired?.62:1.16)+.24*random()
      }
      sound.left(.49*pressure,cadence(speed))
      sound.right(.46*pressure,cadence(speed)*.982)
      sound.wheel((.24+.13*wear)*pressure,.45+.71*run)
      let l=0,r=0,lv=0,rv=0,closest=0
      if(!state.done)for(const racer of state.racers){
        if(racer.walk||racer.out||racer.finished)this.approach[racer.id]=NaN
        if(racer.walk){
          this.footsteps(racer,listener,racer.id===me.id,ctx.currentTime)
          if(!racer.runaway)continue
        }
        this.stepPhase[racer.id]=-1
        if(racer.id===me.id&&!racer.runaway||racer.out||racer.finished)continue
        const dx=racer.x-listener.x,ds=globalThis.CircusRace.walkDistance(listener,racer)
        const weight=unit(racer.speed/8)/(1+(dx*dx+ds*ds)/177)
        const right=unit(.5+dx*.36)
        let pitch=racer.speed
        if(foot){
          // Begin the rush before the horses reach the runner. The sound
          // peaks as they pass. Reject teleports and crowd out repeats.
          const closing=racer.speed-foot.vy,gate=ds+2.5+closing*.27
          const prior=this.approach[racer.id]
          this.approach[racer.id]=gate
          if(prior<0&&gate>=0&&gate-prior<6&&closing>7&&abs(dx)<7&&ctx.currentTime>=this.nextPass){
            this.play('pass','rivals',.72*unit(closing/18)/(1+dx*dx/20),.85+.22*unit(closing/20),stereo(dx/4))
            this.nextPass=ctx.currentTime+.17
          }
          closest=max(closest,weight)
          pitch-=closing*stereo(ds/6)*.13
        }else this.approach[racer.id]=NaN
        l+=weight*(1-right);lv+=weight*(1-right)*pitch
        r+=weight*right;rv+=weight*right*pitch
      }
      sound.pack.frequency.setTargetAtTime(1850+2600*closest,ctx.currentTime,.084)
      const level=foot?.57:.38
      sound.inside(level*unit(l),cadence(lv/(l||1)))
      sound.outside(level*unit(r),cadence(rv/(r||1)))
      const cheer=.086+.027*run+.015*sin(ctx.currentTime*1.62)+.22*this.swell
      sound.gallery(cheer,.925+.083*this.swell)
      sound.stands(cheer*1.15,1.027+.068*this.swell)
      if(run>.65&&ctx.currentTime>this.nextCall){
        const tired=me.stamina<25
        this.play('neigh','team',tired?.17:.105,.95+.15*noise(),.56*noise())
        this.nextCall=ctx.currentTime+(tired?6:10)+random()*8
      }
    }
  }
})()
