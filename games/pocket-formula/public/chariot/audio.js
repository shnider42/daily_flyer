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
  function* samples(){
    function sample(seconds,fill){
      const data=new Float32Array(round(seconds*rate))
      fill(data)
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
    function gallop(){
      return sample(5,data=>{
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
          }
        }
      })
    }
    const wheel=sample(2.8,data=>{
      const roll=ring(84,90),rattle=ring(460,270)
      for(let i=0;i<data.length;i++){
        const x=noise()
        data[i]=.28*roll(x)+.083*rattle(x)+.07*x
      }
      for(let i=0;i<18;i++){
        const t=i*2.8/18
        strike(data,t,.36+.18*noise(),280,.019,.55)
        for(let j=0;j<4;j++)strike(data,t+random()*.14,.14,600+230*noise(),.008,1.12)
      }
    })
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
    const left=gallop()
    yield
    const right=gallop()
    yield
    const breath=sample(.63,data=>{
      const throat=ring(220,160),air=ring(1180,620)
      for(let i=0;i<data.length;i++){
        const t=i/rate,x=noise()
        const pulse=1+.46*sin(127*t-64*t*t)
        const env=unit(t*24)*exp(-4.2*t)*unit((.63-t)*10)
        data[i]=env*pulse*(throat(x)+.48*air(x)+.14*x)
      }
    })
    return {left,right,wheel,crowd,horn,shout:cry(false),neigh:cry(true),breath,hit,splinters}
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
    return {bank,bus,left,right,wheel,inside,outside,gallery,stands}
  }

  // A lapped rival can be right alongside the listener.
  function distance(racer,player){
    const lap=globalThis.CircusRace.LENGTH
    const ds=racer.s-player.s
    return Math.hypot(ds-lap*round(ds/lap),racer.x-player.x)
  }
  const cadence=v=>.52+.57*unit(v/21)
  return class CircusAudio{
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
      const mine=e.id===me.id||e.other===me.id
      const d=mine?0:distance(e,me),near=1/(1+d*d/250)
      const pan=e.type==='wall'?Math.sign(e.x)*.8:max(-.93,min(.93,(e.x-me.x)/7))
      const power=unit(e.power??.5)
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
      const speed=me.out||state.done?0:me.speed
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
      let l=0,r=0,lv=0,rv=0
      if(!state.done)for(const racer of state.racers){
        if(racer.id===me.id||racer.out||racer.finished)continue
        const d=distance(racer,me)
        const weight=unit(racer.speed/8)/(1+d*d/177)
        if(racer.x<me.x){l+=weight;lv+=weight*racer.speed}
        else{r+=weight;rv+=weight*racer.speed}
      }
      sound.inside(.38*unit(l),cadence(lv/(l||1)))
      sound.outside(.38*unit(r),cadence(rv/(r||1)))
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
