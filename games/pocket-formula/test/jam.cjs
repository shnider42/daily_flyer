'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','midway','kart','rescue','music','race']
  .map(read).join('\n;\n')

for(const series of ['formula','stock'])test(series+' lets four friends join the same song and swap instruments',()=>{
  const onlineRace=new Function('module',source+'\n;return onlineRace')()
  const race=onlineRace({series,track:'indy',players:4,level:'medium',footStart:true,noAI:true})
  function tick(n,seq,...actions){
    const inputs=Array.from({length:4},(_,i)=>({turn:0,throttle:0,action:actions[i],actionSeq:seq}))
    for(let i=0;i<n;i++)race.step(1/90,inputs)
    return race.snapshot().cars.reverse().map(c=>c.walk)
  }
  let band=tick(90,1,'guitar')
  assert.equal(band[0].beat,1)
  assert.equal(band[1].instrument,null)
  band=tick(45,2,null,'drums','drums','guitar')
  assert.deepEqual(band.map(w=>w.instrument),['guitar','drums','drums','guitar'])
  assert.deepEqual(band.map(w=>w.part),[0,0,1,1])
  assert.ok(band.every(w=>w.beat===1.5))
  band=tick(9,3,'use','use','use','use')
  assert.ok(band.every(w=>w.accent===.3&&w.strike===1))
  band=tick(36,4,'use')
  assert.ok(band.every(w=>w.accent===0&&w.strike===1))
  band=tick(1,5,'use','guitar','drums')
  assert.equal(band[0].strike,2)
  assert.equal(band[1].instrument,'guitar')
  assert.deepEqual(band.map(w=>w.part),[0,1,0,2])
  assert.equal(band[2].instrument,null)
  band=tick(1,6,'kart','guitar')
  assert.ok(band[0].kart)
  assert.equal(band[0].instrument,null)
  assert.equal(band[0].strike,0)
  assert.equal(band[3].part,0)
  assert.ok(band[3].beat>2)
})

// Inspect automation on the actual graph, with the mono Web Audio fallback.
test('nearby players share a downbeat, play distinct fills and stop cleanly',()=>{
  let ctx
  const osc=[]
  const param=()=>({events:[],cancelScheduledValues(t){this.events=this.events.filter(e=>e.t<t)},
    setTargetAtTime(n,t,tau){
      assert.ok(Number.isFinite(n)&&Number.isFinite(t)&&tau>0)
      this.value=n
      this.events.push({n,t})
    }})
  const node=attrs=>({...attrs,connect(next){this.to=next},start(){},stop(){}})
  class Context {
    constructor(){ctx=this;Object.assign(this,{state:'running',currentTime:0,sampleRate:44100,destination:{}})}
    createGain(){return node({gain:param()})}
    createBiquadFilter(){return node({frequency:param(),Q:param()})}
    createBuffer(_,length){return {length,getChannelData:()=>new Float32Array(length)}}
    createBufferSource(){return node({playbackRate:param()})}
    createPeriodicWave(){return {}}
    createOscillator(){const n=node({frequency:param(),setPeriodicWave(){}});osc.push(n);return n}
    async resume(){}
    async suspend(){}
  }
  const audio=new Function('window','setTimeout','clearTimeout',read('audio')+'\n;return RaceAudio')(
    {AudioContext:Context},fn=>fn(),()=>{})
  audio.unlock()
  const count=osc.length
  const grid=['guitar','drums'].map((instrument,slot)=>({id:slot,slot,s:3,t:0,v:0,yaw:0,engineOff:true,d:{engine:0,drive:0},
    walk:{s:4+slot,t:0,yaw:0,speed:0,beat:.011,part:0,strike:0,accent:0,instrument}}))
  function tick(){
    ctx.currentTime+=.02
    audio.update(grid[0],.02,0,0,true,grid)
  }
  tick()
  const notes=osc.slice(count)
  assert.equal(notes.length,8)
  const [root,,,bend,kick,,,roll]=notes.map(n=>n.frequency)
  assert.equal(root.value,82.407)
  assert.equal(kick.value,48)
  assert.equal(root.events[0].t,kick.events[0].t)
  for(const c of grid)Object.assign(c.walk,{beat:.031,accent:.39,strike:1,phrase:c.slot?4:1,soloAt:.125})
  tick()
  const events=[bend.events.length,roll.events.length]
  assert.ok(events[0]>=3&&events[1]>=2,'scheduled a bent string and a crash')
  tick()
  assert.deepEqual([bend.events.length,roll.events.length],events,'same state cannot repeat a phrase')
  for(let i=0;i<19;i++){
    for(const c of grid)c.walk.beat+=.02
    tick()
  }
  assert.ok(bend.events.length>events[0]&&roll.events.length>events[1],'the performance continues')
  audio.setMix({trackside:0,music:25})
  assert.ok(notes.every(n=>n.to.to.to.to.gain.value===.25))
  grid[1].walk.s+=80
  tick()
  assert.ok(roll.events.every(e=>e.t<ctx.currentTime))
  grid[0].walk.instrument='drums'
  tick()
  assert.equal(osc.length,count+8)
  audio.silence()
  assert.ok(notes.every(n=>n.to.to.gain.value===0))
})

test('the band keeps time through retaps, held variations, part reassignment and release',()=>{
  const onlineRace=new Function('module',source+'\n;return onlineRace')()
  const race=onlineRace({series:'formula',track:'indy',players:2,level:'medium',footStart:true,noAI:true})
  const inputs=[0,1].map(()=>({turn:0,throttle:0,actionSeq:0}))
  function tap(i,action,hold=false){
    const input=inputs[i]
    input.actionSeq++
    Object.assign(input,{action,jamHold:hold})
  }
  function tick(n){
    for(let i=0;i<n;i++)race.step(1/90,inputs)
    return race.snapshot().cars.reverse().map(c=>c.walk)
  }
  tap(0,'guitar');tap(1,'guitar')
  tick(6)
  tap(0,'use',true);tap(1,'lead4',true)
  let [a,b]=tick(3)
  assert.equal(a.soloAt,.125)
  assert.equal(b.soloAt,a.soloAt)
  assert.deepEqual([a.phrase,a.take,b.phrase,b.take],[1,0,4,1])
  tap(1,'lead4',true)
  ;[a,b]=tick(1)
  assert.equal(b.strike,1,'a repeated tap within the debounce window does not stutter')
  tap(1,'lead3',true)
  ;[a,b]=tick(2)
  assert.deepEqual([b.phrase,b.strike,b.take],[3,2,2])
  for(let i=1;i<=4;i++){
    ;[a,b]=tick(180)
    assert.deepEqual([a.phrase,b.phrase,a.strike,b.strike],[1+i%4,3,1+i,2+i])
    assert.equal(a.soloAt,.125+2*i)
    assert.ok(a.chaining&&b.chaining)
  }
  const {take,strike}=b
  tap(0,'guitar')
  inputs[1].jamHold=false
  ;[a,b]=tick(30)
  assert.equal(a.instrument,null)
  assert.deepEqual([b.part,b.phrase,b.chaining,b.take],[0,3,false,take])
  ;[,b]=tick(151)
  assert.deepEqual([b.phrase,b.strike],[0,strike])
  inputs[1].jamHold=true
  ;[,b]=tick(181)
  assert.deepEqual([b.phrase,b.strike],[0,strike],'holding alone cannot start a new phrase')
  tap(1,'lead2',true)
  tick(15)
  tap(1,'drums')
  ;[,b]=tick(2)
  assert.deepEqual([b.instrument,b.strike,b.phrase,b.chaining],['drums',0,0,false])
})
