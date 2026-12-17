'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=file=>readFileSync(require.resolve('../public/'+file+'.js'),'utf8')
const source=read('track')+'\n;'+read('audio').replace('return {unlock,','return {get graph(){return sound},unlock,')
const start=new Function('window','me','setTimeout','clearTimeout',source+'\n;setTrack("monaco");return RaceAudio')

function comet(park,slot){
  return {isKart:true,id:22+slot,serial:1,comet:true,park,occupied:true,s:0,t:0,z:0,
    yaw:0,v:22,flip:0,pedal:1,rings:0,d:{engine:0,drive:0}}
}
function session({stock=false,mono=false}={}){
  let clock,nodes=0
  const param=()=>({events:[],value:0,cancelScheduledValues(at){
    this.events=this.events.filter(e=>e.at<at)
  },setTargetAtTime(value,at,tau){
    assert.ok(Number.isFinite(value)&&Number.isFinite(at)&&tau>0)
    this.value=value;this.events.push({value,at})
  }})
  const node=props=>{nodes++;return {...props,connect(n){this.to=n},start(){},stop(){}}}
  class Context {
    constructor(){
      clock=this
      Object.assign(this,{currentTime:0,state:'running',sampleRate:48000,destination:{}})
      if(!mono)this.createStereoPanner=()=>node({pan:param()})
    }
    createGain(){return node({gain:param()})}
    createBiquadFilter(){return node({frequency:param(),Q:param()})}
    createOscillator(){return node({frequency:param(),setPeriodicWave(){}})}
    createBufferSource(){return node({playbackRate:param()})}
    createPeriodicWave(){return {}}
    createBuffer(n,length){return {length,getChannelData:()=>new Float32Array(length)}}
    async resume(){}
    async suspend(){}
  }
  const grid=[0,1,2,3].map(slot=>({slot,stock,id:3-slot,v:0,s:0,t:0,engineOff:true,d:{engine:0,drive:0}}))
  const me=grid[0],audio=start({AudioContext:Context},me,fn=>fn(),()=>{})
  audio.unlock()
  const tick=()=>{
    clock.currentTime+=.02
    audio.update(me,.02,0,0,true,grid)
    return clock.currentTime
  }
  return {tick,grid,me,audio,s:audio.graph,clock,count:()=>nodes}
}
const attacks=p=>p.events.filter(e=>e.value>0)

for(const stock of [false,true])test((stock?'Stock':'Formula')+' separates track traffic, music, fires and balls from park visitors',()=>{
  const {me,grid,s,tick}=session({stock})
  const [,friend,rival,musician]=grid
  me.walk={kart:true}
  me.kart=comet(false,0)
  friend.kart={...comet(true,1),boosting:true,flip:.2,blaze:.8,horn:.35}
  friend.midway={ball:{s:3,t:1,park:true,pop:1}}
  rival.engineOff=false;rival.v=30;rival.d.fire=true
  musician.walk={s:4,t:0,instrument:'guitar',part:0,beat:.02}
  tick()
  assert.ok(s.traffic.some(v=>v.level.value>0)&&s.flame.value>0)
  assert.ok(s.room.crowd.value>0&&s.sides[3].band.level.value>0)
  assert.ok(!s.sides[1].motor&&!s.sides[1].stunt&&!s.midway&&!s.fx)
  // Crossing the entrance must also cancel previously scheduled sounds.
  me.kart.park=true
  friend.midway.ball.pop++
  tick()
  assert.ok(!s.traffic.some(v=>v.level.value)&&!s.flame.value)
  assert.equal(s.room.crowd.value,0)
  assert.equal(s.sides[3].band.level.value,0)
  assert.ok(s.sides[1].motor.level.value>0&&s.sides[1].stunt.fire.value>0)
  assert.ok(s.fx.jet.value>0&&attacks(s.midway.ball.level).length===1)
  friend.midway.ball.park=false;friend.midway.ball.pop++
  tick()
  assert.equal(attacks(s.midway.ball.level).length,1)
  me.kart.park=false
  const now=tick()
  assert.ok(s.traffic.some(v=>v.level.value>0)&&s.sides[3].band.level.value>0)
  assert.equal(s.sides[1].motor.level.value+s.sides[1].stunt.fire.value+s.fx.jet.value,0)
  assert.ok(!attacks(s.sides[1].horn.level).some(e=>e.at>=now))
})

test('pilot hears each flip, ring, ejection and breakup once, including after a new vehicle',()=>{
  const {tick,me,s,count,audio}=session()
  me.walk={kart:true}
  const k=me.kart=comet(true,0)
  tick()
  k.flip=.35;k.flipX=1
  tick()
  const v=s.sides[0].stunt
  assert.ok(v.pan.value>.25&&attacks(v.wind).length===1)
  k.rings=1;k.blaze=.95;k.flip=.6
  tick()
  assert.ok(v.fire.value>0)
  k.pilot={age:.03};k.occupied=false
  tick()
  k.burst=.01;k.blaze=0
  tick()
  const size=count()
  for(let n=0;n<12;n++)tick()
  assert.equal(attacks(v.spring.level).length,1)
  assert.equal(attacks(v.boom.level).length,1)
  assert.equal(attacks(v.wind).length,1)
  assert.equal(attacks(s.ringCue.level).length,2)
  assert.equal(v.fire.value,0)
  audio.setMix({impact:33,trackside:25})
  assert.ok(s.faders.impact.every(p=>p.value===.33))
  assert.ok(s.faders.trackside.every(p=>p.value===.25))
  me.kart={...comet(true,0),serial:2,flip:.25,flipX:-1}
  const now=tick()
  assert.ok(v.pan.value<0&&attacks(v.wind).length===2)
  assert.ok(!attacks(v.crack).some(e=>e.at>=now),'debris ticks from the previous life are cancelled')
  assert.equal(count(),size)
})

test('free-space stereo and air loss use heading, height and distance in the park',()=>{
  const {me,grid,s,tick}=session()
  me.walk={kart:true}
  me.kart=comet(true,0)
  const k=grid[1].kart={...comet(true,1),blaze:1.1,t:4}
  tick()
  const v=s.sides[1].stunt,near=v.gain.value
  assert.ok(v.pan.value>.8)
  me.kart.yaw=Math.PI
  tick()
  assert.ok(v.pan.value<-.8)
  k.z=24
  tick()
  assert.ok(v.gain.value<near)
  k.t=90;k.z=0;k.burst=.012
  const now=tick()
  assert.ok(v.gain.value<near*.2&&v.air.value<3500)
  assert.ok(Math.abs(attacks(v.boom.level)[0].at-now-90/343)<1e-6)
  k.park=false
  tick()
  assert.equal(attacks(v.boom.level).length,0,'departing remote cuts its delayed blast')
  k.park=true;k.t=175
  tick()
  assert.equal(v.gain.value,0)
})

test('mono stays functional and mute drops the delayed detonation',()=>{
  const {grid,tick,s,audio,clock}=session({mono:true})
  grid[1].kart={...comet(false,1),t:27,burst:.1}
  tick()
  const v=s.sides[1].stunt
  assert.equal(v.pan,undefined)
  assert.ok(attacks(v.boom.level)[0].at>clock.currentTime)
  audio.silence()
  audio.unlock()
  tick()
  assert.equal(attacks(v.boom.level).length,0)
})

test('the owner leaving a burning Comet hears it fade behind them like any other listener',()=>{
  const {me,tick,s}=session()
  me.walk={s:0,t:0,yaw:0,speed:0}
  me.kart={...comet(false,0),occupied:false,blaze:1.2,t:5,v:0}
  tick()
  const v=s.sides[0].stunt
  assert.ok(v.pan.value>.8)
  const close=v.gain.value
  me.walk.s=65
  tick()
  assert.ok(v.gain.value<close*.4)
  me.kart=null
  tick()
  assert.equal(v.fire.value,0)
})

function dropped(types,s=0,t=3){
  return {s,t,yaw:0,speed:0,hit:true,fall:.04,rehits:0,
    gear:types.map(type=>({type,s,t,z:.5,yaw:0,roll:0}))}
}

test('dropped guitar goes out of tune in stereo and only twangs once across re-hits, range and snapshot changes',()=>{
  const {me,grid,tick,s,count,audio}=session()
  grid[1].walk=dropped(['guitar'])
  tick()
  const v=s.sides[1].drop,n=count()
  assert.ok(v.pan.value>.5&&v.gain.value>.9)
  assert.ok(v.spring.pitch.value>v.boom.pitch.value)
  assert.ok(v.spring.pitch.events[0].value>v.spring.pitch.value)
  const gain=v.gain.value,air=v.air.value
  me.yaw=Math.PI
  grid[1].walk={...dropped(['guitar']),rehits:1}
  tick()
  assert.ok(v.pan.value<-.5)
  me.s=30
  tick()
  assert.ok(v.gain.value<gain*.4&&v.air.value<air)
  me.s=130
  tick()
  assert.equal(v.gain.value,0)
  me.s=0
  tick()
  audio.silence()
  audio.unlock()
  tick()
  assert.equal(attacks(v.spring.level).length,1)
  assert.equal(count(),n)
})

test('a dropped drum set scatters heads, a cymbal and sticks through one impact channel',()=>{
  const {me,s,tick,audio}=session({stock:true})
  me.walk=dropped(['kick','tom','cymbal','stick','stick'])
  const now=tick()
  const v=s.sides[0].drop
  const attacksAt=p=>attacks(p).map(e=>e.at-now)
  assert.equal(attacksAt(v.boom.level).length,1)
  assert.equal(attacksAt(v.spring.level).length,2)
  assert.equal(attacksAt(v.wind).length,1)
  assert.equal(attacksAt(v.crack).length,3)
  assert.ok(attacksAt(v.crack).at(-1)>.3)
  audio.setMix({impact:0})
  assert.ok(s.faders.impact.every(p=>p.value===0))
  me.walk={kart:true}
  me.kart=comet(true,0)
  const switched=tick()
  assert.ok(attacks(v.crack).every(e=>e.at<switched))
})

test('equipment first dropped out of range, in the other world or before joining stays silent',()=>{
  const {me,grid,s,tick}=session()
  grid[1].walk=dropped(['camera'],110)
  grid[2].walk={...dropped(['stool']),fall:.91}
  tick()
  grid[1].walk=dropped(['camera'])
  me.walk={kart:true}
  me.kart=comet(true,0)
  grid[3].walk=dropped(['cooler','bottle'])
  tick()
  me.kart.park=false
  tick()
  assert.ok(s.sides.every(side=>!side.drop))
})

test('small pieces tinkle through bounded reusable voices, including mono',()=>{
  const {me,s,tick,count}=session({mono:true})
  let n
  for(const type of ['kit','camera','stool','cooler','bottle','flag']){
    me.walk=dropped([type])
    const now=tick()
    const v=s.sides[0].drop
    assert.equal(v.pan,undefined)
    assert.equal(attacks(v.spring.level).filter(e=>e.at>=now).length,4)
    if(type==='flag')assert.ok(attacks(v.wind).length)
    n??=count()
    assert.equal(count(),n)
    me.walk=null
    tick()
  }
})

test('the travelling star whistles and pops once over snapshots and reuses the same channel',()=>{
  const {s,grid,me,tick,count}=session()
  const b=grid[1]
  b.rockets={s:0,t:7,pop:-1,age:.04}
  tick()
  const v=s.sides[1].star,size=count()
  assert.ok(v.pan.value>.6&&attacks(v.wind).length===1)
  b.rockets={...b.rockets,t:-9,age:.23}
  tick()
  assert.ok(v.pan.value<0&&attacks(v.wind).length===1)
  b.rockets={...b.rockets,pop:0}
  tick()
  for(let i=0;i<10;i++)tick()
  assert.equal(attacks(v.boom.level).length,1)
  b.rockets={wait:2}
  tick()
  b.rockets={s:0,t:1,pop:-1,age:.04}
  tick()
  assert.equal(count(),size)
  assert.equal(attacks(v.wind).length,2)
  me.walk={kart:true}
  me.kart=comet(true,0)
  b.rockets.pop=.01
  tick()
  assert.equal(v.gain.value,0)
  me.kart.park=false
  tick()
  assert.equal(attacks(v.boom.level).length,1)
})

test('medic arrival and revival play distinct cues once, including in mono and human rescues',()=>{
  const {s,me,tick,count,audio,grid}=session({mono:true})
  grid.push({slot:-1,id:42,s:0,t:0,v:0,engineOff:true,d:{engine:0,drive:0},walk:dropped(['kit'])})
  me.walk=dropped([])
  me.recovery={truck:{stage:'drive'}}
  tick()
  assert.ok(!s.medicCue&&!s.sides[0].driver)
  me.recovery.truck.stage='park'
  for(let i=0;i<24;i++)tick()
  const cue=s.medicCue,size=count()
  assert.equal(attacks(cue.level).length,2)
  me.walk={s:0,t:0,speed:0,yaw:0,shield:3}
  for(let i=0;i<24;i++)tick()
  assert.equal(attacks(cue.level).length,5)
  me.recovery=null
  me.walk=dropped([])
  tick()
  me.walk={s:0,t:0,speed:0,yaw:0,shield:3}
  tick()
  assert.equal(attacks(cue.level).length,8)
  assert.equal(count(),size)
  audio.silence()
  assert.equal(cue.level.value,0)
})

function gust(age,t=0){
  return {s:0,t,z:age>2?0:6*age*(2-age),speed:12,yaw:0,stride:1,
    gust:{age,side:1,startS:0,startT:13,endS:0,endT:-5,air:2}}
}

test('a gust whistles once and lands with two lighter taps despite duplicate snapshots',()=>{
  const {grid,s,tick,me,count}=session()
  const guest=grid[1]
  guest.walk=gust(.03,7)
  tick()
  const v=s.sides[1].gust,size=count()
  assert.ok(v.pan.value>.55&&v.sweep.value===410)
  for(let i=0;i<30;i++){guest.walk=gust(.04+i*.04,-4);tick()}
  assert.ok(v.pan.value<0)
  assert.equal(attacks(v.wind).length,1)
  assert.equal(attacks(v.spring.level).length,1)
  assert.equal(attacks(v.boom.level).length,0)
  for(let i=0;i<12;i++){guest.walk=gust(2.02,-7);tick()}
  const taps=attacks(v.boom.level)
  assert.equal(taps.length,2)
  assert.ok(taps[1].value<taps[0].value&&Math.abs(taps[1].at-taps[0].at-.13)<1e-6)
  guest.walk=null
  tick()
  guest.walk=gust(0)
  tick()
  assert.equal(attacks(v.wind).length,2)
  assert.equal(count(),size)
  me.walk=gust(.4)
  tick()
  assert.equal(s.foot,0)
})

test('gust cues skip the park and stale events, work in mono, and cancel on mute',()=>{
  const {s,grid,tick,me,audio,clock}=session({mono:true})
  grid[1].walk=gust(.6)
  grid[2].walk=gust(.03,89)
  me.walk={kart:true}
  me.kart=comet(true,0)
  grid[3].walk=gust(.02)
  tick()
  me.kart.park=false
  grid[2].walk=gust(.06,4)
  tick()
  assert.ok(s.sides.every(v=>!v.gust))
  grid[2].walk=gust(2.01,26)
  tick()
  const v=s.sides[2].gust
  assert.equal(v.pan,undefined)
  assert.equal(attacks(v.boom.level).length,2)
  assert.ok(attacks(v.boom.level)[0].at>clock.currentTime)
  audio.silence()
  audio.unlock()
  tick()
  assert.equal(attacks(v.boom.level).length,0)
})
