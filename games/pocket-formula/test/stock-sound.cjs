'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const source=readFileSync(join(__dirname,'../public/audio.js'),'utf8')
const car=()=>({id:32,stock:true,v:80,s:30,t:2,yaw:0,pedal:1,d:{engine:0,drive:0,out:''}})

test('rolling V8 starts in gear and maintains a five-speed 9,000 RPM range without an audio device',()=>{
  const a=require('../public/audio.js'),c=car()
  const tick=()=>a.update(c,1/60,1,0,false)
  tick()
  assert.equal(c.gear,5)
  assert.ok(c.rpm>7700&&c.rpm<7900)
  const gears=new Set()
  for(let v=0;v<=91;v++){
    c.v=v
    for(let i=0;i<8;i++)tick()
    gears.add(c.gear)
    assert.ok(c.rpm<=a.stockRedline)
  }
  assert.deepEqual([...gears],[1,2,3,4,5])
  assert.equal(a.stockRedline,9000)
  c.stock=false
  for(let i=0;i<40;i++)tick()
  assert.equal(c.gear,8)
  assert.ok(c.rpm>18000)
})

function fake(audioClip=false){
  const sources=[],waves=[],filters=[],calls=[]
  let contexts=0,cancels=0
  const param=()=>({cancelScheduledValues(){},setTargetAtTime(v,t,tau){
    assert.ok(Number.isFinite(v)&&Number.isFinite(t)&&tau>0)
    this.value=v
  }})
  const node=()=>({connect(other){this.level=other?.gain},disconnect(){}})
  class Context {
    constructor(){
      contexts++
      Object.assign(this,{sampleRate:44100,currentTime:0,state:'running'})
    }
    createOscillator(){
      const o={...node(),frequency:param(),setPeriodicWave(w){this.wave=w},start(...args){this.args=args},stop(){this.stopped=true}}
      sources.push(o)
      return o
    }
    createBufferSource(){return Object.assign(this.createOscillator(),{playbackRate:param()})}
    createPeriodicWave(real,imag){waves.push({real,imag});return waves.at(-1)}
    createGain(){return {...node(),gain:param()}}
    createBuffer(n,length){const samples=new Float32Array(length);return {length,getChannelData:()=>samples}}
    createBiquadFilter(){
      const f={...node(),frequency:param(),Q:param()};filters.push(f);return f
    }
    async resume(){this.state='running'}
    async suspend(){this.state='suspended'}
  }
  if(audioClip)Context.prototype.decodeAudioData=async()=>({duration:28})
  const window={
    AudioContext:Context,
    speechSynthesis:{speak(line){calls.push(line)},cancel(){cancels++}},
    SpeechSynthesisUtterance:class{constructor(text){this.text=text}}
  }
  const me=car()
  const api=runInNewContext(source+'\nRaceAudio',{me,window,fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}),clearTimeout(){},setTimeout(fn){fn()}})
  api.unlock()
  const tick=(grid=[],sfx=true)=>api.update(me,.05,1,0,sfx,grid)
  return {api,window,me,tick,sources,waves,filters,calls,get contexts(){return contexts},get cancels(){return cancels}}
}
test('one V8 sample feeds five pass-bys and the driver, with the distant field on two bounded bands',()=>{
  const g=fake(),{sources,waves,me,filters,tick}=g
  const grid=Array.from({length:32},(_,id)=>({...me,id,s:40+id*10}))
  const started=sources.length,engines=sources.filter(s=>s.wave===waves[0])
  const loops=sources.filter(s=>s.buffer?.length===127*512)
  const {real,imag}=waves[0]
  const amplitude=Array.from(real,(r,i)=>Math.hypot(r,imag[i]))
  assert.equal(engines.length,6)
  assert.equal(Math.max(...amplitude),amplitude[8])
  assert.ok(amplitude[3]>amplitude[8]*.15&&amplitude[16]>amplitude[8]*.36)
  assert.equal(loops.length,6)
  assert.ok(loops.every(s=>s.buffer===loops[0].buffer))
  const data=loops[0].buffer.getChannelData(0)
  assert.ok(Math.abs(data.reduce((a,b)=>a+b)/data.length)<1e-6)
  const pack=filters.filter(f=>f.Q.value===3.6)
  assert.equal(pack.length,2)
  tick(grid.slice(0,5))
  assert.ok(pack.every(f=>f.level.value<1e-8))
  for(let i=0;i<240;i++)tick(grid)
  assert.equal(sources.length,started)
  assert.ok(pack.every(f=>f.level.value>0&&f.level.value<=.23))
  assert.ok(engines[0].frequency.value*8>515&&engines[0].frequency.value*8<530)
  assert.ok(Math.abs(loops[0].playbackRate.value*44100/512-me.rpm/120)<1)
  me.engineOff=true
  tick(grid)
  assert.ok(pack.every(f=>f.level.value>0))
  for(const b of grid)b.engineOff=true
  tick(grid)
  assert.ok(pack.every(f=>!f.level.value))
  me.engineOff=false;me.stock=false
  tick()
  assert.equal(g.contexts,1)
  assert.ok(sources.slice(0,started).every(s=>s.stopped))
  assert.equal(sources.filter(s=>!s.stopped).length,started)
})

test('radio reports stable changes once, allows urgent overrides and shuts off for mute, exit or retirement',()=>{
  const g=fake(),{me,calls,tick,api,window}=g
  function hear(message,n=4){
    me.spotter=message
    for(let i=0;i<n;i++)tick()
  }
  hear('Clear')
  hear('Inside',1)
  assert.equal(calls.length,0)
  hear('Outside',35)
  assert.deepEqual(calls.map(c=>c.text),['Outside'])
  hear('Three wide')
  hear('Caution',1)
  assert.deepEqual(calls.map(c=>c.text),['Outside',"You're three wide!","Caution! Yellow’s out!"])
  api.setSpotter(false)
  hear('Green flag')
  assert.equal(calls.length,3)
  api.setSpotter(true)
  hear('Get ready')
  assert.equal(calls.length,4)
  const stopped=g.cancels
  tick([],false)
  assert.equal(g.cancels,stopped+1)
  hear('Final lap')
  assert.equal(calls.length,4)
  api.unlock()
  me.walk={s:30,t:3,speed:0}
  hear('Inside')
  me.walk=null;me.d.out='Crash'
  hear('Outside')
  assert.equal(calls.length,4)
  me.d.out=''
  delete window.speechSynthesis
  hear('Green flag')
  assert.equal(calls.length,4)
})

test('local radio plays the right clip, interrupts, varies, reminds and silences in progress',async()=>{
  const g=fake(true)
  await new Promise(resolve=>setImmediate(resolve))
  const {me,tick,sources,calls,api}=g
  const hear=(s,n=4)=>{
    me.spotter=s
    for(let i=0;i<n;i++)tick()
    return sources.at(-1)
  }
  const a=hear('Inside')
  assert.ok(a.args[1]>4&&a.args[1]<5)
  const wide=hear('Three wide')
  assert.ok(a.stopped)
  assert.ok(wide.args[1]>12&&wide.args[1]<13)
  const yellow=hear('Caution',1)
  assert.ok(wide.stopped)
  assert.ok(yellow.args[1]>23)
  yellow.onended()
  const b=hear('Inside',16)
  assert.notEqual(a.args[1],b.args[1])
  b.onended()
  const hold=hear('Inside',60)
  assert.ok(hold.args[1]>18&&hold.args[1]<20)
  api.setMix({spotter:34})
  assert.equal(hold.level.value,.34)
  api.setMix({master:0})
  assert.ok(hold.stopped)
  assert.equal(calls.length,0)
  assert.ok(readFileSync(join(__dirname,'../public/spotter.mp3')).length>100000)
})

test('spotter distinguishes multiple lanes from nose-to-tail cars and handles the timing seam',()=>{
  const code=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','view']
    .map(n=>readFileSync(join(__dirname,'../public/'+n+'.js'),'utf8')).join('\n;\n')
  const radio=runInNewContext(code+`
    ;(track,offsets)=>{
      reset('hardcore',()=>.8,{track,series:'stock'})
      count=-1;clock=15;me.t=me.s=0
      for(const [i,c] of cars.entries()){
        if(c===me)continue
        c.s=i%2?3:L-3;c.t=offsets[i];c.finished=i>=offsets.length
      }
      stockSpotter()
      return me.spotter
    }
  `,{document:{getElementById:()=>({getContext:()=>({})})}})
  assert.equal(radio('talladega',[-2.7,2.8]),'Three wide')
  assert.equal(radio('talladega',[-2.7,-5.4]),'Three wide high')
  assert.equal(radio('indy',[2.7,5.4]),'Three wide low')
  assert.equal(radio('indy',[2.7,2.9]),'Outside')
  assert.equal(radio('sonoma',[2.7,2.9]),'Car right')
  assert.equal(radio('sonoma',[-2.7,2.9]),'Three wide')
})
