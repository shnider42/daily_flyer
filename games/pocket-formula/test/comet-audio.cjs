'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=file=>readFileSync(require.resolve('../public/'+file+'.js'),'utf8')
const source=read('chariot/audio')+'\n;'+read('track')+'\n;'+read('audio').replace('return {unlock,','return {get graph(){return sound},unlock,')
const start=new Function('window','me','setTimeout','clearTimeout','globalThis',source+'\n;setTrack("monaco");return RaceAudio')

function comet(park,slot){
  return {isKart:true,id:22+slot,serial:1,comet:true,park,occupied:true,s:0,t:0,z:0,
    yaw:0,v:22,flip:0,pedal:1,rings:0,d:{engine:0,drive:0}}
}
function session({stock=false,mono=false,kind}={}){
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
  const grid=[0,1,2,3].map(slot=>({slot,stock,kind,id:3-slot,v:0,s:0,t:0,engineOff:true,d:{engine:0,drive:0}}))
  const me=grid[0],audio=start({AudioContext:Context},me,fn=>fn(),()=>{},{})
  audio.unlock()
  const tick=()=>{
    clock.currentTime+=.02
    audio.update(me,.02,me.pedal||0,0,true,grid)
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

test('Chaos chariots borrow the stadium gait, rattle under bash and silence the road engine',()=>{
  const {me,s,tick,count,audio}=session({kind:'chariot'})
  Object.assign(me,{engineOff:false,v:16,tireSlip:1,pedal:1})
  tick()
  const {hoof,wheel}=s.axle,slow=hoof.rate.value,light=wheel.gain.value,n=count()
  assert.ok(slow>0&&hoof.gain.value>0&&light>0)
  assert.equal(s.body.value+s.bark.value+s.gears.value+s.rubber.value,0)
  me.v=48;me.boosting=true
  tick()
  assert.ok(hoof.rate.value>slow&&wheel.gain.value>light)
  const fast=wheel.gain.value
  me.bash=-.8
  tick()
  assert.ok(wheel.gain.value>fast)
  me.walk={s:0,t:0,yaw:0,speed:0}
  tick()
  assert.equal(hoof.gain.value+wheel.gain.value,0)
  me.walk=null
  tick()
  audio.silence()
  assert.equal(hoof.gain.value+wheel.gain.value,0)
  audio.unlock()
  tick()
  assert.equal(count(),n)
  assert.ok(hoof.gain.value>0)
})

for(const mono of [false,true])test('Chaos twin turbines beat, spool and cut on retirement in '+(mono?'mono':'stereo'),()=>{
  const {me,s,tick,count,audio}=session({kind:'pod',mono})
  Object.assign(me,{engineOff:false,v:42,pedal:1})
  tick()
  const [left,right]=s.pair,air=s.air.value,before=left.pitch.value,n=count()
  assert.ok(left.gain.value>0&&right.gain.value>0&&right.pitch.value>before)
  assert.equal(s.bark.value+s.body.value+s.gears.value,0)
  me.boosting=true
  tick()
  assert.ok(left.pitch.value>before+80&&s.air.value>air)
  me.drift=.9;tick()
  assert.ok(right.pitch.value<left.pitch.value&&right.gain.value<left.gain.value)
  audio.setMix({engine:0});tick()
  assert.ok(s.faders.engine.every(p=>!p.value)&&!s.air.value)
  audio.setMix({engine:100})
  me.d.out='Retired';tick()
  assert.equal(left.gain.value+right.gain.value+s.air.value,0)
  assert.equal(count(),n)
})

test('a runner hears mixed traffic with per-class pitch, park separation and five reusable slots',()=>{
  const {me,s,grid,tick,count,audio}=session({kind:'formula'})
  const [,horse,pod,car]=grid
  me.walk={s:0,t:0,speed:0,yaw:0}
  Object.assign(horse,{kind:'chariot',s:0,t:-5,v:35,engineOff:false})
  Object.assign(pod,{kind:'pod',s:0,t:4,v:74,engineOff:false})
  Object.assign(car,{kind:'stock',s:5,t:0,v:65,stock:true,engineOff:false})
  tick()
  const slot=c=>s.traffic.find(v=>v.key===c.id)
  const team=slot(horse),jet=slot(pod),v8=slot(car),pitch=jet.freq.value,n=count()
  assert.ok(team.team.hoof.gain.value>0&&team.pan.value<0&&team.level.value>0)
  assert.ok(jet.pan.value>0&&jet.level.value>0&&jet.tone.value>0)
  assert.equal(team.tone.value+team.throat.value+jet.throat.value,0)
  assert.ok(v8.revs.stock&&v8.revs.rpm<9001&&v8.throat.value>0)
  assert.equal(s.traffic.length,5)
  pod.boosting=true;tick()
  assert.ok(jet.freq.value>pitch&&jet.wash.value>1)
  audio.setMix({near:0,far:0});tick()
  assert.ok(s.traffic.every(v=>!v.level.value))
  audio.setMix({near:100,far:100})
  me.walk={kart:true};me.kart=comet(true,0)
  tick()
  assert.ok(s.traffic.every(v=>!v.level.value))
  me.walk={s:0,t:0,speed:0,yaw:0};me.kart=null
  tick()
  assert.ok(slot(horse).team.hoof.gain.value>0&&slot(horse).level.value>0)
  const warmed=count()
  assert.ok(warmed>=n)
  horse.engineOff=true
  grid.push({...car,s:-1,id:8,kind:'formula',stock:false})
  tick()
  const replacement=slot(grid.at(-1))
  assert.equal(replacement,team)
  assert.ok(!replacement.team.hoof.gain.value&&replacement.throat.value>0&&!replacement.revs.stock)
  for(let i=0;i<50;i++)tick()
  assert.equal(count(),warmed)
})

test('Chaos pull alarm, hotwire ticks and takeover confirmation survive snapshots without accumulating voices',()=>{
  const {me,s,grid,audio,tick,count,clock}=session({kind:'formula',mono:true})
  me.vehicleId=me.id
  const rival=grid[1]
  rival.walk={s:80,t:1,speed:0,yaw:0,theft:{target:me.id,age:.01,duration:2.5,phase:'pull'}}
  tick()
  assert.ok(!s.lock,'no distant alarms')
  rival.walk.s=1
  tick()
  const cue=s.lock,n=count()
  assert.equal(attacks(cue.level).length,2)
  for(let i=0;i<20;i++){
    rival.walk=structuredClone(rival.walk)
    tick()
  }
  assert.equal(attacks(cue.level).length,2)
  me.walk={s:0,t:0,speed:0,yaw:0,theft:{target:0,phase:'wire',age:.03,duration:8}}
  tick()
  const first=cue.pitch.value
  me.walk.theft.age=5
  tick()
  assert.ok(cue.pitch.value>first)
  assert.equal(attacks(cue.level).length,4,'one tick even when multiple bins were skipped')
  assert.equal(count(),n)
  Object.assign(me,{kind:'stock',vehicleId:0,stock:true,steals:1,walk:null,engineOff:false})
  rival.walk=null
  tick()
  const final=audio.graph.lock
  assert.equal(attacks(final.level).length,2,'a handoff to a new graph still gets the confirmation')
  tick()
  assert.equal(attacks(final.level).length,2)
  audio.silence()
  assert.ok(attacks(final.level).every(e=>e.at<clock.currentTime))
})

test('Chaos parked engines fall off with distance, and V8 pitch and breakup follow the machine across swaps',()=>{
  const {me,s,grid,tick}=session({kind:'formula'})
  const [,a,b]=grid
  Object.assign(me,{engineOff:false,vehicleId:me.id,walk:{s:1,t:0,yaw:0,speed:4}})
  Object.assign(a,{kind:'stock',stock:true,vehicleId:2,engineOff:false,t:3,d:{engine:0,drive:0,broken:2}})
  Object.assign(b,{vehicleId:1,engineOff:false,t:-2})
  tick()
  const v=s.traffic.find(v=>v.key===2)
  assert.ok(s.body.value>0&&v.revs.stock)
  me.walk.s=67
  const before={...a}
  Object.assign(a,b,{id:a.id,slot:a.slot})
  Object.assign(b,before,{id:b.id,slot:b.slot})
  tick()
  assert.equal(s.body.value,0)
  assert.equal(v.key,2)
  assert.ok(v.revs.stock)
  assert.equal(attacks(s.snap).length,0)
})

test('Chaos bikes wind up on wheelies, kick on the correct side and share the five passing voices',()=>{
  const {me,grid,tick,s,count,audio}=session({kind:'bike'})
  Object.assign(me,{v:42,pedal:1,engineOff:false})
  Object.assign(grid[1],{v:31,pedal:.5,engineOff:false,t:-4})
  for(let i=0;i<50;i++)tick()
  const slot=s.traffic.find(v=>v.key===grid[1].id)
  assert.ok(slot.level.value>0&&slot.tone.value>0&&!slot.throat.value)
  assert.ok(s.twin.level.value>0&&!s.body.value)
  const hz=s.twin.pitch.value,passing=slot.freq.value
  me.boosting=grid[1].boosting=true
  tick()
  assert.ok(s.twin.pitch.value>hz*1.1&&slot.freq.value>passing*1.1)
  me.boosting=false;me.bash=-.5
  tick()
  const n=count()
  assert.ok(s.boot.pan.value<0)
  for(let i=0;i<30;i++)tick()
  assert.equal(attacks(s.boot.wind).length,1)
  me.bash=0;tick()
  me.bash=.5;tick()
  assert.ok(s.boot.pan.value>0)
  assert.equal(count(),n)
  me.engineOff=true
  tick()
  assert.equal(s.twin.level.value,0)
  audio.silence()
})

test('Chaos gun and road channels distinguish shots, suppress repeated snapshots and cancel on mute',()=>{
  const {me,grid,tick,s,count,audio,clock}=session({kind:'formula'})
  const c=grid[1].combat={shot:{type:'pistol',s:2,t:3,age:0,serial:1,hit:true},
    traps:[{type:'mine',s:0,t:-4,pop:.01},{type:'oil',s:1,t:-5,age:.02,pop:-1}]}
  tick()
  assert.ok(s.gun.pan.value>0&&s.road.pan.value<0&&attacks(s.gun.spring.level).length)
  const nodes=count()
  for(let i=0;i<9;i++){
    grid[1].combat=structuredClone(c)
    tick()
  }
  assert.equal(attacks(s.gun.crack).length,1)
  assert.equal(attacks(s.road.rumble).length,1)
  const first=attacks(s.gun.boom.pitch)[0].value
  me.combat={shot:{type:'machine',s:0,t:0,age:0,serial:1},traps:[{type:'oil',s:-1,t:1,age:0,pop:-1}]}
  tick()
  assert.ok(attacks(s.gun.boom.pitch).at(-2).value>first)
  assert.equal(attacks(s.road.wind).length,1)
  me.combat.shot.serial++
  me.combat.traps=[{type:'spikes',s:-2,t:1,pop:.02}]
  tick()
  assert.equal(attacks(s.gun.crack).length,3)
  assert.equal(attacks(s.road.spring.level).length,3)
  assert.equal(count(),nodes)
  audio.silence()
  for(const p of [s.gun.crack,s.road.spring.level])assert.ok(attacks(p).every(e=>e.at<clock.currentTime))
})

test('AI shots, traps and patrols share the nearest voices without replaying per-driver events',()=>{
  const {s,grid,tick,count}=session({kind:'formula'})
  const bot=(id,t)=>({...grid[1],id,slot:-1,s:550,
    combat:{shot:{type:'machine',s:0,t,age:0,serial:1},traps:[]}})
  const a=bot(4,-7),b=bot(5,2)
  b.combat.traps.push({type:'mine',s:0,t:-3,pop:.01})
  a.law={units:[{id:220,role:'patrol',t:-7,s:0,v:13,wreck:-1,hp:1,age:1}]}
  grid.push(a,b)
  tick()
  assert.ok(s.gun.pan.value>0&&s.road.pan.value<0&&s.patrol[0].voice.pan.value<0)
  const size=count()
  for(let i=0;i<6;i++){
    grid[4]=structuredClone(a)
    grid[5]=structuredClone(b)
    tick()
  }
  assert.equal(attacks(s.gun.crack).length,1)
  assert.equal(attacks(s.road.rumble).length,1)
  grid[4].combat.shot.serial++
  tick()
  assert.equal(attacks(s.gun.crack).length,2)
  assert.ok(s.gun.pan.value<0)
  grid.splice(4)
  tick()
  assert.equal(s.patrol[0].voice.level.value,0)
  assert.equal(count(),size)
})

test('AI kart and band sounds remain bounded and leave the human voices available',()=>{
  const {s,grid,tick,count}=session({kind:'formula'})
  const bot=id=>({...grid[1],id,slot:-1})
  const racer=bot(4),friend=grid[3],player=bot(5)
  friend.kart=comet(false,3)
  racer.kart={...comet(false,4),t:-4}
  player.walk={s:2,t:2,instrument:'guitar',part:0,beat:.1}
  grid.push(racer,player)
  tick()
  const size=count()
  assert.ok(s.sides[3].motor.level.value>0&&s.sides[4].motor.pan.value<0)
  assert.ok(s.sides[5].band.level.value>0)
  for(let id=6;id<22;id++){
    grid.push({...bot(id),kart:{...comet(false,id),t:12}})
    tick()
  }
  assert.equal(count(),size)
  assert.ok(s.sides[4].motor.pan.value<0)
  grid.splice(4)
  tick()
  assert.equal(s.sides[4].motor.level.value+s.sides[5].band.level.value,0)
  assert.ok(s.sides[3].motor.level.value>0)
})

test('reverse loads both the local engine and nearby traffic while the brake is held',()=>{
  const {me,s,grid,tick}=session({kind:'formula'})
  const bot={...grid[1],id:4,slot:-1,t:2}
  grid.push(bot)
  for(const c of [me,bot])Object.assign(c,{engineOff:false,v:3,pedal:-1,reverse:true})
  for(let i=0;i<20;i++)tick()
  const driving=me.rpm,voice=s.traffic.find(v=>v.key===bot.id)
  assert.ok(driving>7000&&voice.revs.load===1)
  me.pedal=bot.pedal=1
  for(let i=0;i<20;i++)tick()
  assert.ok(me.rpm<driving-2000&&voice.revs.load===0)
})

test('Combat sounds do not cross from the track into the park or into standard races',()=>{
  for(const kind of ['stock',undefined]){
    const {me,grid,tick,s}=session({kind,mono:true})
    grid[1].combat={shot:{type:'machine',s:0,t:0,age:.01,serial:1},traps:[{type:'mine',s:0,t:0,pop:.02}]}
    me.walk={kart:true};me.kart=comet(true,0)
    tick()
    me.walk=me.kart=null
    tick()
    assert.ok(!s.road&&!s.gun)
  }
})

test('a persistent oil slick sounds on placement and on each new skid, including a kart',()=>{
  const {me,grid,s,tick,count}=session({kind:'bike',mono:true})
  grid[1].combat={traps:[{type:'oil',s:1,t:1,pop:-1,age:.05}]}
  tick()
  grid[1].combat.traps[0].age=.8
  tick()
  assert.equal(attacks(s.road.wind).length,1)
  me.slick=1.6
  const n=count()
  tick();tick()
  assert.equal(count(),n)
  assert.equal(attacks(s.road.wind).length,2)
  me.slick=0;tick()
  me.walk={kart:true}
  me.kart={...comet(false,0),slick:1.6}
  tick();tick()
  assert.equal(attacks(s.road.wind).length,3)
})

test('a Chaos dispatch acknowledges the call once and raises a warning at each escalation',()=>{
  const {me,s,tick,count,clock,audio}=session({kind:'formula',mono:true})
  me.law={wait:0,stars:0,units:[]}
  tick()
  assert.ok(!s.dispatch&&!s.patrol)
  me.law.wait=30
  tick()
  const n=count(),cue=s.dispatch
  assert.equal(attacks(cue.level).length,2)
  for(let i=0;i<20;i++){me.law.wait-=.02;tick()}
  assert.equal(attacks(cue.level).length,2)
  me.law.stars=1
  tick()
  const first=cue.pitch.value
  for(let i=0;i<20;i++){me.law=structuredClone(me.law);tick()}
  assert.equal(attacks(cue.level).length,5)
  me.law.stars=4
  tick()
  assert.ok(cue.pitch.value>first)
  assert.equal(count(),n)
  audio.silence()
  assert.ok(attacks(cue.level).every(e=>e.at<clock.currentTime))
})

test('passing sirens, rotor and tank voices follow the nearest live units through snapshots and mute',()=>{
  const {me,s,grid,count,tick,audio}=session({kind:'stock',stock:true})
  const unit=(id,role,t)=>({id,role,t,s:0,yaw:0,v:12,age:2,wreck:-1,hp:1})
  grid[1].law={units:[unit(1,'patrol',-8),unit(2,'heli',8),unit(3,'tank',-7)]}
  grid[2].law={units:[unit(4,'interceptor',3),unit(5,'block',9)]}
  tick()
  const [patrol,heli,tank]=s.patrol.map(p=>p.voice),n=count()
  assert.ok(patrol.pan.value>0&&heli.pan.value>0&&tank.pan.value<0)
  assert.ok(heli.pitch.value<30&&tank.pitch.value>30&&patrol.pitch.value>500)
  const siren=patrol.level.value
  grid[2].law.units[0].wreck=0
  tick()
  assert.ok(patrol.pan.value<0&&patrol.level.value<siren)
  const u=grid[1].law.units[2]
  u.shot={s:0,t:-7,age:.01,serial:15,type:'shell'}
  tick()
  assert.equal(attacks(s.gun.rumble).length,1)
  assert.ok(count()>n)
  const warm=count()
  for(let i=0;i<20;i++){grid[1].law=structuredClone(grid[1].law);tick()}
  assert.equal(attacks(s.gun.rumble).length,1)
  assert.equal(count(),warm)
  me.walk={kart:true}
  me.kart=comet(true,0)
  tick()
  for(const v of [patrol,heli,tank])assert.equal(v.level.value,0)
  me.walk=me.kart=null
  tick()
  assert.ok(patrol.level.value>0)
  audio.silence()
  for(const v of [patrol,heli,tank])assert.equal(v.level.value,0)
})

test('police audio stays out of a standard race and consumes shots heard from the park',()=>{
  for(const kind of [undefined,'formula']){
    const {me,s,grid,tick}=session({kind,mono:true})
    grid[2].law={units:[{id:0,s:0,t:1,hp:1,role:'tank',wreck:-1,v:2,age:1,
      shot:{s:0,t:1,serial:1,type:'machine',age:.02}}]}
    me.walk={kart:true};me.kart=comet(true,0)
    tick()
    me.walk=me.kart=null
    tick()
    assert.ok(!s.gun)
    if(!kind)assert.ok(!s.patrol)
    else assert.ok(s.patrol[2].voice.level.value>0)
  }
})

test('horse and wheel losses thin the gallop, drag a rim, and leave loose horses audible after the wreck',()=>{
  const {me,s,tick,audio,count}=session({kind:'chariot'})
  const rig={wheels:3,horses:15,loose:[],runaway:0}
  Object.assign(me,{v:28,engineOff:false,rig})
  tick()
  const {hoof,wheel}=s.axle
  const full=hoof.gain.value,fast=hoof.rate.value,rolling=wheel.gain.value
  assert.equal(s.grind.value,0)
  rig.wheels=1;rig.horses=5
  rig.loose.push({s:1,t:-4,v:21,index:1})
  tick()
  const n=count()
  assert.ok(hoof.gain.value>0&&hoof.gain.value<full&&hoof.rate.value<fast)
  assert.equal(wheel.gain.value,rolling/2)
  assert.ok(s.grind.value>0&&s.stray.level.value>0&&s.stray.pan.value<0)
  rig.wheels=0;rig.horses=0
  me.d.out='Abandoned'
  rig.loose.push({s:1,t:2,v:21,index:2})
  tick()
  assert.equal(hoof.gain.value+wheel.gain.value,0)
  assert.ok(s.grind.value>0&&s.stray.pan.value>0)
  assert.equal(count(),n)
  me.v=0;rig.loose=[]
  tick()
  assert.equal(s.grind.value+s.stray.level.value,0)
  me.walk={s:0,t:0,yaw:0,speed:0}
  me.v=21;rig.horses=7;rig.runaway=5
  tick()
  assert.ok(hoof.gain.value>0)
  me.walk.s=135
  tick()
  assert.equal(hoof.gain.value,0)
  audio.silence()
})

test('missing turbines go quiet on the correct side and in traffic, and each damaged turbine loses power',()=>{
  const {me,s,grid,tick,count}=session({kind:'pod'})
  const rig={engines:3,integrity:[1,1]}
  Object.assign(me,{v:61,engineOff:false,pedal:1,rig})
  const rival=grid[1]
  Object.assign(rival,{engineOff:false,rig,v:43,pedal:1,s:4})
  tick()
  const [a,b]=s.pair,full=s.air.value,level=a.gain.value,n=count()
  const passing=s.traffic.find(v=>v.key===rival.id),normal=passing.level.value
  rig.integrity[0]=.36
  tick()
  assert.ok(a.gain.value>0&&a.gain.value<level&&b.gain.value===level)
  assert.ok(passing.level.value<normal&&passing.level.value>0)
  rig.engines=2
  tick()
  assert.equal(a.gain.value,0)
  assert.equal(s.air.value,full/2)
  rig.engines=1
  tick()
  assert.ok(a.gain.value>0&&b.gain.value===0)
  rig.engines=0
  tick()
  assert.equal(a.gain.value+b.gain.value+s.air.value+passing.level.value,0)
  assert.equal(count(),n)
})

for(const mono of [false,true])test('helicopter rotor and flyby channels in '+(mono?'mono':'stereo'),()=>{
  const {grid,me,tick,s,count,audio}=session({kind:'formula',mono})
  const k=me.kart={...comet(false,0),comet:false,fleet:'helicopter',v:0,vz:0}
  me.walk={kart:true}
  const guest=grid[1].kart={...k,id:22,t:7,z:4}
  tick()
  assert.ok(!s.sides[0].motor)
  const pilot=s.sides[0].blades,other=s.sides[1].blades,idle=pilot.rate.value,near=other.level.value
  assert.ok(idle>0&&near>0&&pilot.level.value>0)
  assert.ok(mono?!other.pan:other.pan.value>0)
  guest.t=87
  k.z=4;k.vz=3
  tick()
  assert.ok(pilot.rate.value>idle&&other.level.value<near)
  guest.t=247
  tick()
  assert.equal(other.level.value,0)
  k.fleet='bicycle'
  tick()
  assert.equal(pilot.level.value,0)
  k.fleet='cruiser'
  tick()
  assert.ok(s.sides[0].motor.level.value>0)
  const n=count()
  k.fleet='helicopter'
  for(let i=0;i<100;i++)tick()
  assert.equal(s.sides[0].motor.level.value,0)
  assert.ok(pilot.level.value>0)
  assert.equal(count(),n)
  audio.silence()
  assert.equal(pilot.level.value,0)
})

test('5v5 plays one nearby snap per down, followed by a distinct whistle',()=>{
  const {me,s,tick}=session({kind:'formula'})
  const match={phase:'set',s:0,t:0,note:'Set'}
  me.football={match,ball:{owner:me.id,s:0,t:0}}
  tick()
  assert.ok(!s.footballCue)
  match.phase='live'
  tick();tick();tick()
  const cue=s.footballCue
  assert.equal(attacks(cue.level).length,1)
  const snap=cue.pitch.events[0].value
  match.phase='break';match.note='Tagged'
  tick();tick()
  assert.equal(attacks(cue.level).length,2)
  assert.ok(cue.pitch.events[2].value>snap)
  me.football.ball.s=110
  match.phase='set';tick()
  match.phase='live';tick()
  assert.equal(attacks(cue.level).length,2)
})
