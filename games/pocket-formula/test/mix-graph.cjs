'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=readFileSync(join(__dirname,'../public/audio.js'),'utf8')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`)

// Track the real Web Audio connections, including any group and master gains
// between a voice envelope and the speakers. Exercise the mono fallback.
function graph(stock=false,initial){
  const calls=[],nodes=[]
  let clock,cancels=0
  const param=()=>({
    value:0,events:[],
    cancelScheduledValues(t){this.events=this.events.filter(event=>event.t<t)},
    setTargetAtTime(value,t,tau){
      assert.ok(Number.isFinite(value)&&Number.isFinite(t)&&tau>0)
      this.events.push({value,t,tau});this.value=value
    }
  })
  function node(data){
    const n={...data,connect(next){this.output=next},disconnect(){this.output=null}}
    nodes.push(n)
    return n
  }
  class Context {
    constructor(){
      this.sampleRate=44100;this.state='running';this.currentTime=0
      this.destination={};clock=this
    }
    createGain(){return node({gain:param()})}
    createOscillator(){return node({frequency:param(),start(){},stop(){},setPeriodicWave(){this.custom=true}})}
    createBufferSource(){return node({playbackRate:param(),start(){},stop(){}})}
    createBuffer(n,length){const data=new Float32Array(length);return {length,getChannelData:()=>data}}
    createPeriodicWave(){}
    createBiquadFilter(){return node({frequency:param(),Q:param()})}
    async resume(){this.state='running'}
    async suspend(){this.state='suspended'}
  }
  const window={AudioContext:Context,SpeechSynthesisUtterance:class {constructor(text){this.text=text}},
    speechSynthesis:{speak(line){calls.push(line)},cancel(){cancels++}}}
  const me={stock,id:32,s:0,t:0,v:60,pedal:1,d:{engine:0,drive:0}}
  const audio=new Function('window','me','setTimeout','clearTimeout',source+'\nreturn RaceAudio')(window,me,fn=>fn(),()=>{})
  audio.setMix(initial)
  audio.unlock()
  function tick(grid=[],pedal=1,impact=0){
    clock.currentTime+=.016
    audio.update(me,.016,pedal,impact,true,grid)
  }
  function gain(n){
    let scale=1
    while(n!==clock.destination){
      assert.ok(n,'disconnected signal')
      if(n.gain)scale*=n.gain.value
      n=n.output
    }
    return scale
  }
  const filters=q=>nodes.filter(n=>n.Q?.value===q)
  const hz=f=>nodes.find(n=>n.Q&&n.frequency.value===f)
  const traffic=()=>filters(-1.5).reduce((sum,n)=>sum+gain(n),0)
  const pack=()=>filters(3.6).reduce((sum,n)=>sum+gain(n),0)
  return {audio,me,tick,nodes,filters,hz,gain,traffic,pack,calls,get cancels(){return cancels}}
}

test('engine, gearbox, wind, tires, contact, and trackside signals reach independent faders and master',()=>{
  const {audio,me,tick,nodes,filters,hz,gain}=graph(false,{engine:50,gearbox:40,wind:30,tires:20,impact:10,trackside:80,master:70})
  const count=nodes.length
  tick()
  const [gear,thump]=nodes.filter(n=>n.start&&n.frequency&&!n.custom)
  // Start immediately after each envelope to include short scheduled sounds
  // even when this particular frame is quiet.
  const check=(percent,...sources)=>{
    for(const src of sources)near(gain(src.output.output),.68*.7*percent/100)
  }
  check(50,filters(-2)[0],filters(-1)[0],hz(515),hz(1490),hz(620))
  check(40,gear)
  check(30,hz(780))
  check(20,hz(930),hz(1420),filters(18)[0])
  check(10,hz(1750),hz(325),hz(3640),filters(10)[0],thump)
  check(80,filters(6)[0],hz(435),hz(1270))
  assert.ok(gain(hz(2500))>0)
  audio.setMix({engine:0,gearbox:NaN,impact:Infinity,master:'',wind:null})
  tick()
  check(0,filters(-2)[0],hz(620))
  check(40,gear);check(10,thump);check(30,hz(780))
  near(gain(hz(2500)),0)
  tick([],-1)
  assert.ok(gain(hz(2500))>0,'brakes share a filter but remain audible')
  audio.setMix({tires:-8,wind:140})
  tick([],-1)
  check(100,hz(780))
  near(gain(hz(2500)),0)
  audio.setMix({master:0})
  tick()
  near(gain(gear)+gain(hz(780)),0)
  assert.ok(me.rpm>0&&me.gear>1)
  assert.equal(nodes.length,count)
})

for(const stock of [true,false])test((stock?'Stock':'Formula')+' traffic crossfades by distance and preserves the faders in a dense pack',()=>{
  const {audio,me,tick,traffic,pack}=graph(stock)
  const rival=s=>({...me,s,id:0})
  for(const [s,ratio] of [[22,1],[112.5,.5],[360,0]]){
    audio.setMix({near:100,far:100})
    tick([rival(s)])
    const full=traffic()
    assert.ok(full>0)
    audio.setMix({near:100,far:0});tick([rival(s)])
    near(traffic(),full*ratio)
    audio.setMix({near:0,far:100});tick([rival(s)])
    near(traffic(),full*(1-ratio))
  }
  const grid=Array.from({length:25},(_,id)=>({...me,id,s:6+id}))
  audio.setMix({near:100});tick(grid)
  const full=traffic(),roar=pack()
  if(stock)assert.ok(roar>0)
  audio.setMix({near:25});tick(grid)
  near(traffic(),full*.25)
  near(pack(),roar*.25)
  audio.setMix({near:0});tick(grid)
  near(traffic()+pack(),0)
  tick([...grid,{...me,id:30,s:420}])
  assert.ok(traffic()>0,'muting the foreground should free a voice for distant traffic')
  audio.setMix({far:0});tick([...grid,{...me,id:30,s:420}])
  near(traffic()+pack(),0)
})

test('master and spotter scale speech, cancel at zero, and restore normal engine volume',()=>{
  const g=graph(true,{master:60,spotter:25})
  const {audio,me,calls,tick,gain,filters}=g
  const engine=()=>gain(filters(-2)[0].output.output)
  me.spotter='Caution';tick()
  near(calls[0].volume,.76*.6*.25)
  near(engine(),(.68-.21*.25)*.6)
  audio.setMix({spotter:0})
  assert.equal(g.cancels,1)
  me.spotter='Green flag';tick()
  assert.equal(calls.length,1)
  near(engine(),.68*.6)
  audio.setMix({spotter:100});tick()
  near(calls[1].volume,.76*.6)
  audio.setMix({master:0})
  assert.equal(g.cancels,2)
  tick();near(engine(),0)
  assert.equal(calls.length,2)
  audio.setSpotter(false)
  audio.setMix({master:100});tick()
  assert.equal(calls.length,2)
  near(engine(),.68)
})

test('stopping a preview drops delayed parts and exhaust, then resumes with saved levels in either series',()=>{
  const {audio,me,tick,hz,nodes,gain,filters}=graph(false,{engine:35,impact:80})
  for(let i=0;i<10;i++)tick()
  me.d.broken=31
  tick([],0,.7)
  const pops=hz(620).output.gain,clatter=filters(10)[0].output.gain
  for(const p of [pops,clatter])assert.ok(p.events.some(e=>e.value>0&&e.t>.2))
  audio.silence()
  for(const p of [pops,clatter])assert.ok(!p.events.some(e=>e.value>0&&e.t>.2))
  const count=nodes.length
  audio.unlock();tick()
  assert.equal(nodes.length,count)
  near(gain(filters(-2)[0].output.output),.68*.35)
  me.stock=true
  tick()
  near(gain(filters(-2)[1].output.output),.68*.35)
  near(gain(filters(10)[1].output.output),.68*.8)
})

test('kart, beach ball, ducklings and wreck effects obey their individual mix channels',()=>{
  const {audio,me,tick,nodes,hz,gain}=graph(false,{engine:60,impact:30,trackside:20})
  me.v=0;me.engineOff=true
  me.walk={s:0,t:0,speed:0,yaw:0,kart:true}
  me.kart={isKart:true,id:33,s:0,t:0,v:15,pedal:1,occupied:true,d:me.d,horn:.5}
  me.midway={ball:{s:1,t:0,pop:1,hits:0},ducks:[{s:1,t:0}],ttl:12}
  tick()
  const motor=nodes.find(n=>n.buffer?.length===53*256)
  const reaches=(src,level)=>near(gain(src.output.output),.68*level)
  reaches(motor.output,.6)
  for(const f of [170,405,1180])reaches(hz(f),.3)
  for(const f of [1790,900,1290])reaches(hz(f),.2)
  const count=nodes.length
  audio.silence()
  audio.unlock()
  audio.setMix({engine:0,impact:0,trackside:0})
  tick()
  reaches(motor.output,0)
  for(const f of [170,405,1180,1790,900,1290])reaches(hz(f),0)
  assert.equal(nodes.length,count)
})
