'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const audio=require('../public/audio.js')
const damage={engine:0,drive:0,out:'',cut:false}
function hold(m,v,throttle=1,seconds=.5,d=damage){
  let power
  for(let i=0;i<60*seconds;i++)power=audio.revs(m,v,1/60,throttle,d)
  return power
}

test('idle, launch and load change engine speed even before the start',()=>{
  const m=audio.transmission()
  hold(m,0,0)
  assert.ok(m.rpm>3300&&m.rpm<3900)
  hold(m,0)
  assert.ok(m.rpm>8000&&m.rpm<8700)
  hold(m,24)
  assert.ok(m.rpm>11000)
  hold(m,24,0)
  assert.ok(m.rpm>11000 && m.load===0)
})

test('eight gears, upshift dip, shift hysteresis and rev matching on downshifts',()=>{
  const m=audio.transmission()
  hold(m,26.9)
  const high=m.rpm
  assert.ok(high>18400&&high<18600)
  const power=audio.revs(m,27.1,.02,1,damage)
  assert.ok(m.rpm<high && power<.5 && m.gear===2)
  hold(m,26.8)
  assert.equal(m.gear,2)
  const previous=m.rpm
  audio.revs(m,23,.025,-1,damage)
  assert.ok(m.shift<0 && m.rpm>previous && m.gear===1)
  const gears=new Set()
  for(let v=0;v<=91;v+=.5){
    hold(m,v)
    gears.add(m.gear)
    assert.ok(m.rpm<=audio.redline)
  }
  assert.equal(gears.size,8)
  assert.equal(audio.redline,19000)
  assert.ok(m.rpm>18800)
  hold(m,0,0)
  assert.equal(m.gear,1)
})

test('power drops under damage, cuts out and winds down on retirement',()=>{
  const m=audio.transmission()
  assert.equal(hold(m,55),1)
  assert.ok(hold(m,55,1,.5,{...damage,engine:.7})<.75)
  assert.equal(hold(m,55,1,.5,{...damage,cut:true}),0)
  assert.equal(hold(m,55),1)
  assert.equal(hold(m,35,0,.5,{...damage,out:'Engine fire'}),0)
  assert.ok(m.rpm<2)
})

test('no audio device is required for simulation',()=>{
  audio.unlock()
  const c={v:88,d:damage}
  audio.update(c,.1,1,.5,false)
  assert.equal(c.gear,8)
  assert.ok(c.rpm>11000)
  const grid={v:0,d:damage}
  audio.update(grid,.01,0,0,true)
  assert.equal(grid.gear,1)
  assert.ok(grid.rpm<3900)
  audio.silence()
})

function audioGraph(stereo=true){
  const {runInNewContext}=require('node:vm')
  const js=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/audio.js'),'utf8')
  let voices=0,contexts=0,suspends=0,master,ctx
  const pans=[],filters=[],waves=[],oscillators=[]
  const param=()=>({
    cancelScheduledValues(t){if(this.events)this.events=this.events.filter(e=>e.t<t)},
    setTargetAtTime(v,t,tau){
      assert.ok(Number.isFinite(v)&&Number.isFinite(t)&&tau>0)
      this.events?.push({v,t,tau})
      this.value=v
    }
  })
  class FakeAudioContext {
    constructor(){
      ctx=this;contexts++;this.currentTime=0;this.sampleRate=44100;this.state='running'
    }
    createPeriodicWave(real,imag){
      assert.equal(real.length,imag.length)
      const wave={real,imag}
      waves.push(wave)
      return wave
    }
    createBuffer(_,n){const data=new Float32Array(n);return {length:n,getChannelData:()=>data}}
    createOscillator(){
      voices++
      const o={start(){},connect(node){this.level=node.gain},frequency:param(),setPeriodicWave(w){this.wave=w}}
      oscillators.push(o)
      return o
    }
    createBufferSource(){return Object.assign(this.createOscillator(),{playbackRate:param()})}
    createStereoPanner(){const pan=param();pans.push(pan);return {pan,connect(){}}}
    createGain(){const gain=param();if(!master)master=gain;return {gain,connect(node){if(node?.pan)node.pan.level=gain}}}
    createBiquadFilter(){
      const f={frequency:param(),Q:param(),connect(node){this.level=node.gain}}
      filters.push(f)
      return f
    }
    async resume(){this.state='running'}
    async suspend(){suspends++;this.state='suspended'}
  }
  if(!stereo)delete FakeAudioContext.prototype.createStereoPanner
  const context={
    window:{webkitAudioContext:FakeAudioContext},
    setTimeout(fn){fn()},clearTimeout(){}
  }
  const a=runInNewContext(js+'\nRaceAudio',context)
  a.unlock()
  return {a,context,filters,master,pans,oscillators,waves,get ctx(){return ctx},get voices(){return voices},get contexts(){return contexts},get suspends(){return suspends}}
}

test('fixed Web Audio graph and finite mix parameters survive mute, crash and restart',()=>{
  const graph=audioGraph()
  const {a,filters,master,pans}=graph
  const started=graph.voices
  const c={v:50,d:damage,gravel:true,s:6,t:1,yaw:0,steer:1}
  const pack=[{s:8,t:-3,v:60,d:damage},{s:4,t:4,v:42,d:damage}]
  for(let i=0;i<500;i++)a.update(c,.016,i%3-1,i%10?0:1,true,pack)
  assert.ok(pans[0].value<0 && pans[1].value>0)
  assert.ok(master.value>0)
  const squeal=filters.find(f=>f.Q.value===18)
  c.tireSlip=1
  a.update(c,.016,1,0,true)
  assert.equal(squeal.level.value,0) // gravel
  c.gravel=false
  a.update(c,.016,1,0,true)
  const own=squeal.level.value
  assert.ok(own>0)
  c.tireSlip=0
  a.update(c,.016,1,0,true)
  assert.equal(squeal.level.value,0)
  pack[0].tireSlip=1
  a.update(c,.016,1,0,true,pack)
  assert.ok(squeal.level.value>0 && squeal.level.value<own)
  pack[0].s=90
  a.update(c,.016,1,0,true,pack)
  assert.equal(squeal.level.value,0)
  a.update(c,.016,0,0,false)
  assert.equal(master.value,0)
  assert.equal(graph.suspends,1)
  a.update(c,.016,0,0,false)
  assert.ok(c.gear>1&&c.rpm>8000)
  a.silence()
  assert.equal(graph.suspends,1)
  a.unlock()
  a.update({...c,v:0},.016,0,0,true)
  assert.equal(graph.contexts,1)
  assert.equal(graph.voices,started)
  assert.ok(master.value>0)
})

test('host and guest each hear the other five cars across timing lines and lap differences',()=>{
  const {a,context,pans,filters}=audioGraph()
  const squeal=filters.find(f=>f.Q.value===18)
  for(const lap of [7004,3602,7004]){
    if(lap!==7004||context.L)context.L=lap
    for(const local of [4,5]){
      const grid=Array.from({length:6},(_,id)=>({id,v:48,t:0,s:lap-3,d:damage,yaw:0}))
      const rival=grid[local===4?5:4]
      rival.s=3*lap+2
      rival.t=4
      rival.tireSlip=1
      const c={...grid[local]} // cloned network snapshot
      grid[local].tireSlip=1
      a.update(c,.016,1,0,true,grid)
      assert.ok(pans.every(p=>p.level.value>0))
      assert.ok(pans[4].value>0)
      assert.ok(squeal.level.value>0)
      const nearby=pans[4].level.value
      rival.s+=100
      a.update(c,.016,1,0,true,grid)
      assert.ok(pans[4].level.value>0&&pans[4].level.value<nearby)
      assert.equal(squeal.level.value,0)
      rival.s=c.s-lap-2
      rival.t=-4
      a.update(c,.016,1,0,true,grid)
      assert.ok(pans[4].level.value>0&&pans[4].value<0)
      rival.finished=true
      a.update(c,.016,1,0,true,grid)
      assert.equal(pans[4].level.value,0)
      assert.equal(squeal.level.value,0)
    }
  }
})

test('snapshot replacement keeps engine state and a fresh grid resets it',()=>{
  const {a,oscillators,waves}=audioGraph()
  const rival=oscillators.filter(o=>o.wave===waves[0])[1]
  let c={id:4,d:damage,s:30,t:0,v:87}
  for(let i=0;i<60;i++){
    c={...c}
    a.update(c,.016,1,0,true,[{...c,id:1,s:38}])
  }
  assert.ok(c.rpm>11600&&c.gear===8)
  assert.ok(rival.frequency.value>140)
  const reset={...c,s:-35,v:0}
  a.update(reset,.016,0,0,true,[{...reset,id:1,s:-27}])
  assert.ok(reset.rpm<3800&&reset.gear===1)
  assert.ok(rival.frequency.value<32)
})

test('pit limiter pulses only near the speed cap and service idles despite held throttle',()=>{
  const {a,filters}=audioGraph()
  const c={id:5,v:22.2,d:damage,pit:{phase:'lane'}}
  const motor=filters.find(f=>f.Q.value===-1) // pulsed collector carries most of the power
  function levels(){
    const volume=[]
    for(let i=0;i<80;i++){
      a.update(c,1/60,1,0,true)
      if(i>40)volume.push(motor.level.value)
    }
    return Math.max(...volume)-Math.min(...volume)
  }
  assert.ok(levels()>.03)
  c.v=16
  assert.ok(levels()<.001)
  c.v=0
  c.pit={phase:'service',remaining:2.5}
  levels()
  assert.ok(c.rpm>3300&&c.rpm<3900)
  c.pit=null
  levels()
  assert.ok(c.rpm>8000)
})

test('service produces two short spinning socket bursts, with no noise while held in the stall',()=>{
  const graph=audioGraph()
  const {a,filters,voices}=graph
  const socket=filters.find(f=>f.Q.value===6)
  const c={id:4,v:0,d:damage,pit:{phase:'service'}}
  let bursts=0,active=false,lo=Infinity,hi=0
  for(let i=600;i>=0;i--){
    c.pit.remaining=i/60
    a.update(c,1/60,1,0,true)
    const on=socket.level.value>0
    if(on&&!active)bursts++
    active=on
    if(on){
      assert.ok(c.pit.remaining<2.5&&c.pit.remaining>.5)
      lo=Math.min(lo,socket.frequency.value)
      hi=Math.max(hi,socket.frequency.value)
    }
  }
  assert.equal(bursts,2)
  assert.ok(hi-lo>800)
  assert.equal(socket.level.value,0)
  c.pit={phase:'exit',remaining:2.2}
  a.update(c,.016,1,0,true)
  assert.equal(socket.level.value,0)
  assert.equal(graph.voices,voices)
})

test('a shared ten-pulse waveform carries the firing note, bank note and upper harmonics',()=>{
  const {a,oscillators,waves}=audioGraph()
  const {real,imag}=waves[0]
  const amps=Array.from(real,(r,i)=>Math.hypot(r,imag[i]))
  assert.equal(amps[0],0)
  assert.equal(Math.max(...amps),amps[10])
  assert.ok(amps[5]>.25*amps[10]&&amps[20]>.4*amps[10]&&amps[30]>.15*amps[10])
  const engines=oscillators.filter(o=>o.wave===waves[0])
  assert.equal(engines.length,6)
  const c={id:21,v:26.99,d:damage,t:0,s:200}
  for(let i=0;i<60;i++)a.update(c,1/60,1,0,true)
  const firingHz=engines[0].frequency.value*10
  assert.ok(firingHz>1540&&firingHz<1560)
})

test('load opens the intake, shifts cut power and lift-off fires two timed exhaust pulses',()=>{
  const {a,filters,oscillators,waves}=audioGraph()
  const motor=filters.find(f=>f.Q.value===-2)
  const intake=filters.find(f=>f.frequency.value===1490)
  const pops=filters.find(f=>f.frequency.value===620).level
  const bass=oscillators.find(o=>o.wave===waves[1]).level
  const c={id:21,v:0,t:0,s:0,d:damage}
  function run(v,load,frames=1){
    c.v=v
    for(let i=0;i<frames;i++)a.update(c,1/60,load,0,true)
  }
  run(0,0,30)
  assert.ok(bass.value>0&&motor.level.value>0)
  assert.equal(intake.level.value,0)
  run(46.9,1,60)
  const full=motor.level.value,open=motor.frequency.value
  assert.ok(intake.level.value>.12)
  pops.events=[]
  run(47.1,1)
  assert.ok(motor.level.value<full*.25)
  assert.ok(pops.events[0].v>0&&pops.events[1].v===0&&pops.events[1].t<.02)
  run(50,1,30)
  assert.ok(motor.level.value>full*.9)
  run(50,0)
  assert.ok(motor.frequency.value<open*.5&&motor.level.value<full*.6)
  assert.ok(bass.value>0&&intake.level.value===0)
  assert.deepEqual(pops.events.map(e=>e.v>0),[true,false,true,false])
  assert.ok(pops.events[2].t>.06&&pops.events[3].t<.1)
  run(50,0,30)
  assert.equal(pops.events.length,4)
  run(40,-1)
  assert.ok(intake.level.value>0) // downshift blip
  c.d={...damage,cut:true}
  run(40,1)
  assert.equal(pops.events.length,1)
  assert.equal(pops.events[0].v+motor.level.value+bass.value+intake.level.value,0)
})

test('top-gear soft cut modulates full throttle only near the redline',()=>{
  const m=audio.transmission()
  for(const [speed,gas,limited] of [[89,1,false],[91,1,true],[91,0,false]]){
    hold(m,speed,gas)
    const power=Array.from({length:60},()=>audio.revs(m,speed,1/60,gas,damage))
    assert.equal(Math.max(...power)-Math.min(...power)>.25,limited)
    assert.ok(m.rpm<=audio.redline)
  }
})

test('a 22-car field uses five strongest engines across the line, stable through reordering',()=>{
  const graph=audioGraph()
  const {a,context,pans,voices,oscillators,waves,filters}=graph
  context.L=3602
  const grid=Array.from({length:22},(_,id)=>({id,s:20+id,t:-3,v:54,pedal:1,d:damage}))
  const me=grid[21]
  Object.assign(me,{s:3599,t:0})
  for(let i=16;i<=20;i++)Object.assign(grid[i],{s:3602*2+i-16,t:i-15,v:46+i})
  const engines=oscillators.filter(o=>o.wave===waves[0]).slice(1)
  const pitches=()=>engines.map(o=>o.frequency.value)
  const update=(g=grid)=>a.update({...me},1/60,1,0,true,g)
  update()
  assert.equal(pans.length,5)
  assert.ok(pans.every(p=>p.level.value>0&&p.value>0))
  assert.ok(pans.reduce((sum,p)=>sum+p.level.value,0)<=.120001)
  const first=pitches()
  update(grid.slice().reverse().map(b=>({...b})))
  assert.deepEqual(pitches(),first)
  // An excluded driver's skid is still audible. Pulling alongside should
  // replace the farthest engine, without resetting the other four.
  const squeal=filters.find(f=>f.Q.value===18)
  grid[0].tireSlip=1
  update()
  assert.ok(squeal.level.value>0)
  grid[0].s=me.s
  update()
  assert.equal(pans.filter(p=>p.value<0).length,1)
  assert.equal(pitches().filter((x,i)=>x===first[i]).length,4)
  grid[0].d={...damage,cut:true}
  update()
  assert.ok(pans.every(p=>p.value>0))
  grid[0].d=damage
  for(let i=0;i<600;i++){
    for(const b of grid)if(b!==me)b.s=me.s+40*Math.sin(i*.1+b.id)
    update()
    assert.ok(pans.reduce((sum,p)=>sum+p.level.value,0)<=.120001)
  }
  assert.equal(graph.voices,voices)
  assert.equal(graph.waves.length,2)
})

test('mono fallback still mixes closing and receding opponents with Doppler shift',()=>{
  const {a,oscillators,waves,pans,filters}=audioGraph(false)
  const me={id:21,v:75,s:0,t:0,d:damage}
  const b={id:19,v:45,s:8,t:0,pedal:1,d:damage}
  const rival=oscillators.filter(o=>o.wave===waves[0])[1]
  a.update(me,.016,1,0,true,[me,b])
  const level=filters.find(f=>f.Q.value===-1.5).level
  const closing=rival.frequency.value,gas=level.value
  b.s=-8;b.pedal=-1
  a.update(me,.016,1,0,true,[me,b])
  assert.equal(pans.length,0)
  assert.ok(closing>rival.frequency.value*1.1)
  assert.ok(gas>level.value&&level.value>0)
})

test('engine switch winds down the V10 and cancels exhaust pops while keeping brakes, tires and pass-bys',()=>{
  const {a,filters,pans,waves,oscillators,master}=audioGraph()
  const c={id:5,d:damage,v:56,s:10,t:0,yaw:0}
  const parked={...c,id:0,s:16,v:0},passing={...c,id:1,s:2,t:-4}
  const grid=[parked,passing,c]
  const tick=throttle=>a.update(c,1/60,throttle,0,true,grid)
  const motor=filters.find(f=>f.Q.value===-2).level
  const bass=oscillators.find(o=>o.wave===waves[1]).level
  const voice=frequency=>filters.find(f=>f.frequency.value===frequency).level
  const pops=voice(620)
  pops.events=[]
  for(let i=0;i<45;i++)tick(1)
  assert.ok(motor.value>0&&bass.value>0&&voice(1490).value>0)
  tick(0)
  assert.ok(pops.events.some(e=>e.v>0&&e.t>.08))
  c.engineOff=true
  c.tireSlip=.45
  for(let i=0;i<45;i++)tick(1)
  assert.ok(c.rpm<1)
  assert.ok([motor,bass,voice(1490),voice(2500),pops,voice(515),filters.find(f=>f.Q.value===-1).level].every(p=>p.value===0))
  assert.ok(!pops.events.some(e=>e.v>0))
  assert.ok(master.value>0&&filters.find(f=>f.Q.value===18).level.value>0)
  assert.equal(pans[0].level.value,0)
  assert.ok(pans[1].level.value>0)
  tick(-1)
  assert.ok(voice(2500).value>0)
  c.engineOff=false
  for(let i=0;i<45;i++)tick(1)
  assert.ok(motor.value>0&&c.rpm>13000)
  c.d={...damage,out:'Powertrain failure'}
  c.v=0
  tick(0)
  assert.equal(motor.value,0)
  assert.ok(pans[0].level.value>0)
  c.engineOff=true
  tick(0)
  assert.equal(pans[0].level.value,0)
  assert.ok(pans[1].level.value>0)
  passing.engineOff=true
  tick(0)
  assert.ok(pans.every(p=>p.level.value===0))
  c.engineOff=false
  tick(1)
  assert.equal(motor.value,0)
})

test('pressure sample is a shared multi-cycle firing train with zero DC, variable burns and rpm tracking',()=>{
  const {a,oscillators}=audioGraph()
  const sources=oscillators.filter(o=>o.buffer?.length===173*256)
  assert.equal(sources.length,6)
  assert.ok(sources.every(o=>o.buffer===sources[0].buffer&&o.loop))
  const input=sources[0].buffer.getChannelData(0)
  const dc=input.reduce((a,b)=>a+b)/input.length
  let variance=0,delta=0
  for(let i=256;i<input.length;i++){
    variance+=input[i]**2;delta+=(input[i]-input[i-256])**2
  }
  assert.ok(Math.abs(dc)<1e-6&&variance>200&&delta/variance>.15)
  const c={id:0,d:damage,s:0,t:0,v:85}
  for(let i=0;i<55;i++)a.update(c,1/60,1,0,true)
  assert.ok(Math.abs(sources[0].playbackRate.value*44100/256-c.rpm/120)<1)
})

test('watching brings out distant motors, with continuous attenuation, treble loss and finite range',()=>{
  const {a,pans,filters,context}=audioGraph()
  context.L=21000
  const c={id:0,d:damage,s:0,t:0,v:0},rival={...c,id:1,v:73,pedal:1}
  const rolloff=filters.find(f=>f.Q.value===-1.5).frequency
  const listen=s=>{
    rival.s=s
    a.update(c,.016,0,0,true,[c,rival])
    return [pans[0].level.value,rolloff.value]
  }
  const idle=listen(1600)
  c.engineOff=true
  const samples=[12,64,66,300,800,1600,2300,3050].map(listen)
  assert.ok(samples[5][0]>3*idle[0]&&samples[5][0]>.003)
  assert.ok(samples[1][0]/samples[2][0]<1.03)
  for(let i=1;i<samples.length;i++){
    assert.ok(samples[i][0]>0&&samples[i][0]<samples[i-1][0])
    assert.ok(samples[i][1]<samples[i-1][1])
  }
  assert.equal(listen(4000)[0],0)
  c.engineOff=false;c.d={...damage,out:'Crash'}
  assert.equal(listen(1600)[0],samples[5][0])
  rival.v=0
  assert.equal(listen(1600)[0],0)
})

test('Indy backstretch is audible across the infield with delayed acceleration and stereo orientation',()=>{
  const {a,context,pans,filters,oscillators,waves}=audioGraph()
  const track=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/track.js'),'utf8')
  require('node:vm').runInNewContext(track+"\nsetTrack('indy')",context)
  const c={id:0,d:damage,s:0,t:0,v:0,engineOff:true,yaw:0},rival={...c,id:1,s:4023/2,v:20,pedal:1,engineOff:false}
  const tick=()=>a.update(c,.05,0,0,true,[c,rival])
  const voice=oscillators.filter(o=>o.wave===waves[0])[1]
  tick()
  assert.ok(pans[0].level.value>.008&&pans[0].value<-.6)
  const cutoff=filters.find(f=>f.Q.value===-1.5).frequency.value
  assert.ok(cutoff>1500&&cutoff<1800,'filter uses 714m across the infield')
  const low=voice.frequency.value
  rival.v=85;c.yaw=Math.PI
  for(let i=0;i<36;i++)tick()
  assert.ok(pans[0].value>.6)
  assert.ok(Math.abs(voice.frequency.value-low)<.001)
  for(let i=0;i<16;i++)tick()
  assert.ok(voice.frequency.value>1.24*low)
  for(let i=0;i<300;i++)tick()
  assert.ok(Number.isFinite(pans[0].level.value)&&pans[0].level.value>0)
})

test('traffic sound follows the runner and returns to the cockpit on re-entry',()=>{
  const {a,pans,context}=audioGraph()
  context.L=21000
  const c={id:0,d:damage,s:0,t:0,v:0,engineOff:true}
  const rival={id:1,d:damage,s:280,t:0,v:76,pedal:1}
  const tick=()=>{
    a.update(c,.016,0,0,true,[c,rival])
    return pans[0].level.value
  }
  const fromCar=tick()
  c.walk={s:280,t:10,speed:6,yaw:Math.PI/2,stride:1,safe:true}
  const fromWall=tick()
  assert.ok(fromWall>fromCar*2)
  assert.ok(pans[0].value<-.5)
  c.walk=null
  assert.equal(tick(),fromCar)
})

test('structural cracks follow each new section once, including a second strike after retirement',()=>{
  const graph=audioGraph()
  const {a,filters,voices}=graph
  const snap=filters.find(f=>f.frequency.value===3640).level
  const ring=filters.find(f=>f.Q.value===10)
  const crush=filters.find(f=>f.frequency.value===325).level
  const levels=[snap,ring.level,crush]
  const reset=()=>{for(const p of levels)p.events=[]}
  const tick=(broken,impact=0)=>a.update({id:0,s:-20,t:0,v:0,d:{...damage,broken,out:broken?'Crash':''}},
    1/60,0,impact,true)
  const hits=p=>p.events.filter(e=>e.v>0)
  reset()
  tick(0)
  tick(31,1)
  assert.equal(hits(snap).length,5)
  assert.equal(hits(crush).length,2)
  assert.ok(hits(ring.level).length>=5)
  assert.ok(hits(ring.level).at(-1).t>.7)
  for(const p of levels){
    assert.equal(p.events.at(-1).v,0)
    assert.ok(p.events.every(e=>e.v<=.56))
  }
  reset()
  tick(31,1)
  assert.ok(levels.every(p=>!p.events.length))
  a.silence()
  a.unlock()
  reset()
  tick(1)
  assert.equal(snap.events.length,0)
  tick(9)
  assert.equal(hits(snap).length,1)
  assert.equal(graph.voices,voices)
  a.silence()
  assert.ok(levels.every(p=>p.events.every(e=>!e.v)))
})

test('a nearby pileup shares one delayed breakup sound and distant wrecks stay quiet',()=>{
  const {a,filters}=audioGraph()
  const snap=filters.find(f=>f.frequency.value===3640).level
  const c={id:3,s:240,t:0,v:0,d:damage,walk:{s:0,t:0,yaw:0,speed:0}}
  const tick=masks=>a.update(c,1/60,0,0,true,masks.map((broken,id)=>({
    id,s:[162,62,12][id],t:0,v:0,d:{...damage,broken,out:broken?'Crash':''}
  })))
  snap.events=[]
  tick([0,0,0])
  tick([31,0,0])
  assert.equal(snap.events.length,0)
  tick([31,31,1])
  assert.equal(snap.events.length,2)
  assert.ok(snap.events[0].v>0&&snap.events[0].v<.17)
  assert.ok(Math.abs(snap.events[0].t-.004-12/343)<1e-8)
})

for(const stock of [false,true])test((stock?'Cooler':'Stool')+' motor, squeeze horn and shutter use fixed voices with no phantom steps',()=>{
  const graph=audioGraph(),{a,filters,oscillators}=graph
  const c={id:1,stock,v:0,d:damage,s:5,t:3,engineOff:true}
  const tick=()=>a.update(c,1/60,0,0,true,[c])
  tick()
  const count=graph.voices,cutoff=stock?870:1790
  const [horn]=filters.filter(f=>f.frequency.value===cutoff)
  const motor=filters.findLast(f=>f.frequency.value===(stock?520:1330))
  const soles=filters.findLast(f=>f.frequency.value===435)
  const shutter=filters.findLast(f=>f.frequency.value===3010)
  const [drive,toot]=oscillators.slice(-3)
  for(const p of [soles.level,horn.level,toot.frequency,shutter.level])p.events=[]
  c.walk={s:5,t:5,speed:11,yaw:0,stride:1,scoot:true,horn:.5}
  tick()
  assert.ok(motor.level.value>0)
  const pitch=drive.frequency.value
  const notes=toot.frequency.events
  assert.equal(notes.length,4)
  assert.equal(notes[2].v,stock?229:740)
  assert.equal(horn.level.events.length,4)
  assert.equal(horn.level.events.at(-1).v,0)
  c.walk={...c.walk,dash:1,horn:.45}
  tick()
  assert.ok(drive.frequency.value>pitch)
  c.walk.spin=.4
  tick()
  assert.equal(drive.frequency.value,310+205*Math.sin(14))
  assert.equal(horn.level.events.length,4,'a repeated snapshot does not double the honk')
  c.walk={s:5,t:5,speed:0,yaw:0,camera:true,flash:.28}
  tick()
  assert.equal(motor.level.value,0)
  assert.equal(shutter.level.events.length,4)
  c.walk.flash=.23
  tick()
  assert.equal(shutter.level.events.length,4)
  assert.equal(soles.level.events.length,0)
  assert.equal(graph.voices,count)
  a.silence()
  for(const p of [horn.level,shutter.level,toot.frequency])assert.ok(p.events.every(e=>!e.v))
})

test('a remote horn follows the sender and the listener through a lap seam, and a passenger hears their ride at idle',()=>{
  const {a,filters,pans,context}=audioGraph()
  context.L=4023
  const c={id:1,s:4020,t:3,v:0,d:damage}
  const other={id:0,s:85,t:2,v:0,d:damage,engineOff:true,walk:{s:1,t:3,yaw:0,speed:0,horn:.5,scoot:true}}
  const reply=filters.filter(f=>f.frequency.value===1790)[1].level
  const soles=filters.find(f=>f.frequency.value===435).level
  const tick=()=>a.update(c,1/60,0,0,true,[other,c])
  reply.events=[]
  tick()
  const near=reply.events[0].v
  assert.ok(near>0&&near<.113)
  const hearAt=s=>{
    c.walk={s,t:3,speed:0,yaw:0}
    other.walk.horn=0
    tick()
    reply.events=[]
    other.walk.horn=.5
    tick()
    return reply.events[0]?.v||0
  }
  const far=hearAt(28)
  assert.ok(far>0&&far<near)
  assert.equal(hearAt(83),0)
  c.engineOff=true
  other.walk=null;other.engineOff=false
  tick()
  assert.equal(pans[0].level.value,0,'other idling engines are muted')
  soles.events=[]
  c.walk.ride=0
  tick()
  assert.ok(pans[0].level.value>0,'ride id zero is a valid carrier')
  c.walk.speed=other.v=45
  tick()
  assert.equal(soles.events.length,0)
})

for(const stock of [false,true])test((stock?'Stock':'Formula')+' kart revs, brakes, honks once and cuts out without runner footsteps',()=>{
  const graph=audioGraph(),{a,filters,oscillators}=graph
  const k={id:6,isKart:true,occupied:true,s:0,t:0,v:0,pedal:0,yaw:0,d:damage}
  const c={id:5,stock,v:0,d:damage,s:-50,t:2,engineOff:true,kart:k,walk:{kart:true,s:0,t:0,speed:12,stride:1}}
  const tick=()=>a.update(c,1/60,0,0,true,[c])
  tick()
  const count=graph.voices,motor=oscillators.find(o=>o.buffer?.length===53*256)
  const power=filters.findLast(f=>f.Q.value===-.7).level
  const soles=filters.findLast(f=>f.frequency.value===435).level
  const tire=filters.findLast(f=>f.Q.value===18).level
  const horn=filters.filter(f=>f.frequency.value===(stock?870:1790))[0].level
  const wind=filters.findLast(f=>f.frequency.value===780).level
  const idle=motor.playbackRate.value
  const pcm=motor.buffer.getChannelData(0)
  assert.ok(Math.abs(pcm.reduce((sum,x)=>sum+x,0)/pcm.length)<1e-7)
  assert.ok(power.value>0&&idle>0)
  assert.equal(filters.findLast(f=>f.Q.value===-2).level.value,0)
  horn.events=[];soles.events=[]
  k.pedal=1;k.horn=.55;tick()
  assert.ok(motor.playbackRate.value>idle*2)
  assert.equal(horn.events.filter(e=>e.v>0).length,3)
  Object.assign(k,{v:32,pedal:-1,tireSlip:.85})
  c.walk.stride=4
  for(let i=0;i<20;i++)tick()
  assert.ok(motor.playbackRate.value>idle*4)
  assert.ok(tire.value>0&&wind.value>0)
  assert.equal(horn.events.length,6)
  assert.equal(soles.events.length,0)
  Object.assign(k,{reverse:true,v:4,pedal:-1});tick()
  assert.ok(motor.playbackRate.value>idle*2)
  k.d={...damage,out:'Powertrain failure'}
  tick()
  assert.equal(power.value,0)
  c.kart=null;c.walk=null;tick()
  c.kart={...k,d:damage,occupied:false}
  tick()
  assert.equal(power.value,0)
  assert.equal(graph.voices,count)
  a.silence()
  assert.ok(horn.events.every(e=>!e.v))
})

test('the other kart crosses the lap seam in stereo and remains separate from its stationary car',()=>{
  const graph=audioGraph(),{a,pans,filters,context,oscillators}=graph
  context.L=4023
  const c={id:1,v:0,d:damage,s:11,t:0,engineOff:true,walk:{s:4020,t:0,yaw:0,speed:0}}
  const k={id:2,isKart:true,v:30,pedal:1,s:1,t:-3,yaw:Math.PI,occupied:true,d:damage,horn:.55}
  const rival={id:0,v:0,d:damage,s:121,t:1,engineOff:true,kart:k}
  const reply=filters.filter(f=>f.frequency.value===1790)[1].level
  reply.events=[]
  const tick=()=>a.update(c,.016,0,0,true,[rival,c])
  tick()
  const pan=pans.at(-1),motor=oscillators.at(-1)
  const near=pan.level.value,approach=motor.playbackRate.value,count=graph.voices
  assert.ok(near>0&&pan.value<0)
  assert.equal(reply.events.filter(e=>e.v>0).length,3)
  k.t=3;k.yaw=0;tick()
  assert.ok(motor.playbackRate.value<approach*.96&&pan.value>0)
  k.s=60;tick()
  assert.ok(pan.level.value>0&&pan.level.value<near)
  a.setMix({near:0,far:0});tick()
  assert.equal(pan.level.value,0)
  a.setMix({near:100,far:100});tick()
  rival.kart=null;tick()
  assert.equal(pan.level.value,0)
  assert.equal(graph.voices,count)
})

test('blast and rollover impacts fire once, hot wrecks hiss until put out, and distant fires stay silent',()=>{
  const {a,context,filters,oscillators}=audioGraph()
  context.Damage=require('../public/damage.js')
  const c={id:0,v:0,s:1,t:0,d:damage,engineOff:true}
  const k={id:2,isKart:true,occupied:true,v:27,pedal:1,s:5,t:3,yaw:0,d:damage,retired:0}
  const rival={...c,id:1,kart:k}
  const blast=filters.find(f=>f.frequency.value===170).level
  const flame=filters.find(f=>f.frequency.value===405).level
  const scrape=filters.find(f=>f.frequency.value===1180).level
  const thump=oscillators.filter(o=>!o.wave&&!o.type&&!o.buffer)[1]
  const tick=()=>a.update(c,.016,0,0,true,[c,rival])
  tick()
  blast.events=[];thump.frequency.events=[]
  k.d={...damage,out:'Engine explosion',fire:true,blast:true,broken:8}
  k.breaks=[{roll:.5,speed:29}]
  k.retired=.45
  for(let i=0;i<6;i++)tick()
  assert.equal(blast.events.length,2)
  assert.ok(Math.abs(blast.events[0].t-5/343)<1e-8)
  assert.ok(flame.value>0&&scrape.value===0)
  const knock=thump.frequency.events.find(e=>e.v===31)
  assert.ok(knock)
  thump.frequency.events=[]
  k.retired=1.5
  for(let i=0;i<6;i++)tick()
  assert.equal(thump.frequency.events.filter(e=>e.v===53).length,1)
  assert.equal(blast.events.length,2)
  assert.ok(scrape.value>0)
  k.s=250;tick()
  assert.equal(flame.value+scrape.value,0)
  k.s=5;k.v=0;k.d.fire=false;tick()
  assert.equal(flame.value+scrape.value,0)
  a.silence();a.unlock();tick()
  assert.ok(blast.events.every(e=>!e.v))
})

test('beach ball volleys rise in pitch, ducklings answer, and repeating snapshots keep quiet',()=>{
  const graph=audioGraph(),{a,filters,oscillators}=graph
  const c={id:0,v:0,s:0,t:0,d:damage,engineOff:true,walk:{s:0,t:0,speed:0,yaw:0}}
  const b={id:1,v:0,s:3,t:0,d:damage,midway:{ball:{s:4,t:0,pop:1,hits:0}}}
  const tick=()=>a.update(c,.016,0,0,true,[b,c])
  tick()
  const [ball,duck]=oscillators.slice(-2),volume=filters.find(f=>f.frequency.value===1290).level
  const count=graph.voices,low=ball.frequency.value
  duck.frequency.events=[];ball.frequency.events=[];volume.events=[]
  c.midway={ttl:12,ducks:[{s:1,t:1}]}
  b.midway.ball={...b.midway.ball,hits:5,pop:2}
  for(let i=0;i<20;i++)tick()
  assert.ok(ball.frequency.value>low)
  assert.equal(ball.frequency.events.length,2)
  assert.equal(volume.events.filter(e=>e.v>0).length,4)
  c.midway.ttl=0;tick()
  c.midway={ttl:12,ducks:[{s:150,t:2}]}
  tick()
  assert.equal(volume.events.filter(e=>e.v>0).length,4)
  assert.equal(graph.voices,count)
  a.silence()
  assert.ok(duck.frequency.events.every(e=>!e.v))
})

test('manual HUD and engine pitch follow the chosen gear even with the clutch in and sound muted',()=>{
  for(const kind of ['formula','stock','bike','prototype','rally','atv']){
    const c={id:17,kind,stock:kind==='stock',v:27,d:damage}
    const limit=audio.limitFor(kind,c.stock)
    for(const [mode,gear,rev] of [['sequential',2,.93],['clutch',3,.48],['clutch',3,.8]]){
      c.trans=Object.freeze({mode,gear,rev,clutch:mode==='clutch'})
      audio.update(c,.016,.5,0,false)
      assert.equal(c.gear,gear)
      assert.equal(c.rpm,limit*rev)
    }
  }
})

test('a mixed pack shares engine spectra, with independent manual revs and no new voices on swaps',()=>{
  const graph=audioGraph(),{a,oscillators}=graph
  const me={id:5,kind:'atv',v:25,d:damage,t:0,s:0}
  const grid=['prototype','atv','rally','bike','formula'].map((kind,id)=>({
    ...me,id,kind,s:id+3,trans:{mode:'sequential',gear:3,rev:.73}
  }))
  const tick=()=>a.update(me,.016,.8,0,true,grid)
  tick()
  const large=()=>oscillators.filter(o=>o.wave?.real.length===71&&o.frequency.value>0)
  const local=large()[0]
  assert.ok(local)
  const peaks=()=>large().map(o=>{
    const {real,imag}=o.wave,amps=Array.from(real,(r,i)=>Math.hypot(r,imag[i]))
    return amps.indexOf(Math.max(...amps))
  })
  assert.deepEqual(peaks(),[1,6,1,4,10])
  const v6=large()[1],before=v6.frequency.value
  grid[0].trans.rev=.42
  tick()
  assert.ok(Math.abs(v6.frequency.value/before-.42/.73)<1e-6)
  const swap=()=>{
    for(const kind of ['prototype','rally','atv']){
      me.kind=kind;me.vehicleId=kind;tick()
      assert.equal(local.wave,large()[grid.findIndex(b=>b.kind===kind)+1].wave)
    }
  }
  swap()
  const allocated=graph.voices
  for(let i=0;i<10;i++)swap()
  assert.equal(graph.voices,allocated)
  assert.equal(oscillators.filter(o=>o.buffer?.length===800*36).length,1)
})

test('off-road surfaces trade tire squeal for grit and fall silent in the air and for pods',()=>{
  const {a,filters}=audioGraph()
  const c={id:17,kind:'rally',v:25,d:damage,t:0,s:0,tireSlip:.8}
  const tick=()=>a.update(c,.016,.75,0,true)
  tick()
  const grit=filters.findLast(f=>f.Q.value===.8&&f.frequency.value===930)
  const rubber=filters.findLast(f=>f.Q.value===18).level
  assert.equal(grit.level.value,0)
  assert.ok(rubber.value>0)
  const tones=new Set()
  for(const surface of ['sand','gravel','dirt']){
    c.surface=surface;tick()
    tones.add(grit.frequency.value)
    assert.ok(grit.level.value>0)
    assert.equal(rubber.value,0)
  }
  assert.equal(tones.size,3)
  c.v=0;c.tireSlip=0;c.trans={mode:'clutch',gear:1,rev:.37,wheelspin:true};tick()
  assert.ok(grit.level.value>0)
  c.surface='asphalt';tick()
  assert.ok(rubber.value>0)
  c.surface='sand';tick()
  c.jumpZ=.45;tick()
  assert.equal(grit.level.value,0)
  c.kind='pod';c.jumpZ=0;c.gravel=true;tick()
  assert.equal(grit.level.value+rubber.value,0)
})

test('rear lock lowers scrub pitch, and nearby sliding cars throw audible grit until they lift off',()=>{
  const graph=audioGraph(),{a,filters}=graph
  const c={id:2,kind:'rally',v:28,d:damage,t:0,s:0,tireSlip:.82}
  const tick=(grid=[])=>a.update(c,.016,.7,0,true,grid)
  tick()
  const dirt=filters.findLast(f=>f.Q.value===.8&&f.frequency.value===930)
  const rubber=filters.findLast(f=>f.Q.value===18)
  const free=rubber.frequency.value
  c.handbrake=true;tick()
  assert.ok(rubber.frequency.value<free-80)
  c.surface='gravel';tick()
  const skid=dirt.level.value
  c.handbrake=false;c.tireSlip=0;tick()
  assert.ok(dirt.level.value>0&&dirt.level.value<skid)
  c.surface='asphalt'
  const rival={...c,id:3,s:8,tireSlip:.8,surface:'dirt'}
  tick([rival])
  const near=dirt.level.value,voices=graph.voices
  assert.ok(near>0&&near<skid)
  assert.equal(rubber.level.value,0)
  const grid=Array.from({length:32},(_,i)=>({...rival,id:i+3,s:i+8}))
  tick(grid)
  assert.equal(graph.voices,voices)
  assert.equal(dirt.level.value,near)
  for(const frame of [{jumpZ:1},{jumpZ:0,pit:{phase:'lane'}},{pit:null,s:65}]){
    Object.assign(rival,frame)
    tick([rival])
    assert.equal(dirt.level.value,0)
  }
})

test('motorcycle chatter tracks headshake, separates front wash from rear slip, and lifts with the tire',()=>{
  const graph=audioGraph(),{a,filters}=graph
  const c={id:1,kind:'bike',v:48,d:damage,t:0,s:0,moto:{lean:.7}}
  const tick=()=>a.update(c,.016,.45,0,true)
  tick()
  const tread=filters.findLast(f=>f.Q.value===.8&&f.frequency.value===930)
  const rubber=filters.findLast(f=>f.Q.value===18)
  const started=graph.voices
  assert.equal(tread.level.value+rubber.level.value,0)
  c.moto.risk=.91;tick()
  assert.ok(tread.level.value>0&&tread.frequency.value<720)
  c.moto={wobble:.9,shake:0};tick()
  const low=tread.level.value
  c.moto.shake=-.9;tick()
  assert.ok(tread.level.value>low&&low>0)
  c.moto={front:.8};tick()
  const wash=rubber.frequency.value
  assert.ok(rubber.level.value>0)
  c.moto={slip:-.8};tick()
  assert.ok(rubber.level.value>0&&rubber.frequency.value<wash-250)
  c.surface='gravel';tick()
  assert.ok(tread.level.value>.18)
  assert.equal(rubber.level.value,0)
  c.moto.shake=.8;c.jumpZ=.4;tick()
  assert.equal(tread.level.value+rubber.level.value,0)
  c.jumpZ=0;c.surface='asphalt';c.v=0;tick()
  assert.equal(tread.level.value+rubber.level.value,0)
  assert.equal(graph.voices,started)
  c.kind='rally';c.v=48;tick()
  assert.equal(tread.level.value+rubber.level.value,0)
})

test('slipping bike revs flare under power, manual revs stay synchronized and a fall cuts the motor',()=>{
  const graph=audioGraph(),{a,filters,oscillators}=graph
  const c={id:2,kind:'bike',v:44,d:damage,t:0,s:0,moto:{}}
  const tick=(pedal=1)=>a.update(c,.016,pedal,0,true)
  tick()
  const twin=oscillators.findLast(o=>o.wave?.real.length===18)
  const exhaust=filters.findLast(f=>f.frequency.value===3240).level
  const ratio=()=>twin.frequency.value*93/c.rpm
  assert.ok(Math.abs(ratio()-1)<.01)
  c.moto.slip=1;tick()
  assert.ok(ratio()>1.04&&exhaust.value>0)
  tick(0)
  assert.ok(Math.abs(ratio()-1)<.01)
  c.trans={mode:'sequential',gear:3,rev:.64};tick()
  assert.ok(Math.abs(ratio()-1)<.01)
  c.moto={crash:'high',down:1,slip:1};tick()
  assert.equal(exhaust.value,0)
  c.moto={};tick()
  assert.ok(exhaust.value>0)
})

test('a downed bike scrapes under its own momentum, with one attenuated debris voice for a pack',()=>{
  const graph=audioGraph(),{a,filters}=graph
  const c={id:1,kind:'bike',v:38,d:damage,t:0,s:0,moto:{down:1,crash:'low',rider:{z:1}},tireSlip:.8}
  const tick=(pack=[])=>a.update(c,.016,0,0,true,pack)
  tick()
  const grind=filters.findLast(f=>f.frequency.value===1180).level
  const rubber=filters.findLast(f=>f.Q.value===18).level
  const loud=grind.value
  assert.ok(loud>.12&&rubber.value===0)
  c.gravel=true;tick()
  assert.ok(grind.value>0&&grind.value<loud*.6)
  c.gravel=false;c.v=0;tick()
  assert.equal(grind.value,0)
  c.kind='formula';delete c.moto;c.tireSlip=0
  const b={...c,id:2,s:7,v:34,kind:'bike',moto:{front:.8}}
  tick([b])
  assert.ok(rubber.value>0)
  b.moto={crash:'low',down:1};tick([b])
  assert.ok(grind.value>0&&grind.value<loud&&rubber.value===0)
  const started=graph.voices
  tick(Array.from({length:22},(_,i)=>({...b,id:i+2,s:i+7})))
  assert.ok(grind.value<loud&&graph.voices===started)
  b.s=155;tick([b])
  assert.equal(grind.value,0)
  b.s=5;tick([b])
  a.silence()
  assert.equal(grind.value,0)
})

test('Don Ritmo follows the shared downbeats across the seam and never replays an old pickup',()=>{
  const graph=audioGraph(),{a,context,oscillators,pans}=graph
  const me={id:1,kind:'formula',v:12,d:damage,t:0,s:7003}
  let show=null,canceled=0
  const spoken=[]
  context.Ritmo={show:()=>show}
  context.window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  context.window.speechSynthesis={speak:line=>spoken.push(line),cancel:()=>canceled++}
  const tick=()=>{
    graph.ctx.currentTime+=.025
    a.update(me,.025,.7,0,true,[me])
  }
  tick()
  const idle=graph.voices
  show={owner:0,start:1,age:0,s:90,t:2}
  tick()
  assert.equal(graph.voices,idle)
  show.s=1
  show.age=.65
  tick()
  assert.equal(spoken.length,0)
  assert.equal(graph.voices,idle+4)
  const kick=oscillators[idle].frequency,pan=pans.at(-1)
  kick.events=[]
  assert.ok(pan.value>0)
  for(let i=27;i<320;i++){show.age=i/40;tick()}
  assert.equal(kick.events.filter(e=>e.v===184).length,4)
  const count=kick.events.length
  tick();tick()
  assert.equal(kick.events.length,count)
  show=null;tick()
  assert.equal(graph.voices,idle+4)
  show={owner:1,start:30,age:0,s:7003,t:0}
  tick();tick()
  assert.equal(spoken.length,1)
  assert.ok(spoken[0].lang.startsWith('es'))
  a.setMix({music:0})
  assert.equal(canceled,1)
  show.start=60;tick()
  assert.equal(spoken.length,1)
  a.setMix({music:100})
  tick()
  assert.equal(spoken.length,1)
  context.window.speechSynthesis.speaking=true
  show.start=90;tick()
  assert.equal(canceled,1)
  assert.equal(spoken.length,1)
  context.window.speechSynthesis.speaking=false
  show.start=120;tick()
  assert.equal(spoken.length,2)
  assert.equal(graph.voices,idle+4)
  a.silence()
  assert.equal(canceled,2)
  assert.ok(kick.events.every(e=>e.t<graph.ctx.currentTime))
})
