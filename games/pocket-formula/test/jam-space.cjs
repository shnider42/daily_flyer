'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')
const load=new Function('window','me','setTimeout','clearTimeout',
  read('track')+'\n;'+read('audio')+'\n;return {setTrack,RaceAudio,get length(){return L}}')

// Keep the same beat across position changes. Even between snapshots
// moving the listener must update the mix, without retriggering notes.
function listen(track,{mono=false,stock=false}={}){
  let ctx
  const filters=[]
  const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(value,t,tau){
    assert.ok(Number.isFinite(value)&&Number.isFinite(t)&&tau>0)
    this.value=value
  }})
  const node=attrs=>({...attrs,connect(next){this.to=next;next.from=this},start(){},stop(){}})
  class Context {
    constructor(){
      ctx=this
      Object.assign(this,{state:'running',currentTime:0,sampleRate:44100,destination:{}})
      if(!mono)this.createStereoPanner=()=>node({pan:param()})
    }
    createGain(){return node({gain:param()})}
    createBiquadFilter(){
      const f=node({Q:param(),frequency:param()})
      filters.push(f)
      return f
    }
    createBuffer(_,length){return {length,getChannelData:()=>new Float32Array(length)}}
    createBufferSource(){return node({playbackRate:param()})}
    createPeriodicWave(){return {}}
    createOscillator(){return node({frequency:param(),setPeriodicWave(){}})}
    async resume(){}
    async suspend(){}
  }
  const me={id:3,slot:0,stock,s:0,t:0,v:0,yaw:0,engineOff:true,d:{engine:0,drive:0}}
  const peer={...me,id:2,slot:1,s:300,walk:{s:5,t:0,yaw:0,speed:0,instrument:'guitar',
    beat:.01,part:0,strike:1,accent:.39,phrase:1,soloAt:0}}
  const race=load({AudioContext:Context},me,fn=>fn(),()=>{})
  race.setTrack(track)
  const audio=race.RaceAudio
  audio.unlock()
  const count=filters.length
  function tick(grid=[me,peer]){
    ctx.currentTime+=.02
    audio.update(me,.02,0,0,true,grid)
    // All layers share one per-performer output gain and music fader
    // before the air filter and optional stereo panner.
    return filters.slice(count).filter(f=>f.type==='lowpass'&&f.from?.gain&&f.from.from?.gain)
      .map(f=>({level:f.from.from.gain.value,fader:f.from.gain.value,hz:f.frequency.value,pan:f.to.pan?.value}))
  }
  return {tick,audio,me,peer,race}
}

test('the band follows the runner across the lap seam and fades smoothly out at 60 m',()=>{
  const {me,peer,race,tick}=listen('indy')
  me.s=400
  me.walk={s:race.length-2,t:0,speed:0,yaw:0}
  peer.walk.s=72
  assert.deepEqual(tick(),[],'inaudible musicians need no voices')
  const samples=[2,15,35,59,61].map(d=>{
    peer.walk.s=d-2
    return tick()[0]
  })
  assert.ok(samples[0].level>.95&&samples[0].hz>11000)
  assert.ok(samples[3].level<.001)
  assert.equal(samples[4].level,0)
  for(let i=1;i<samples.length;i++){
    assert.ok(samples[i].level<samples[i-1].level)
    if(samples[i].level)assert.ok(samples[i].hz<samples[i-1].hz)
  }
  peer.walk.s=0
  assert.deepEqual(tick(),[samples[0]],'returning in range reuses the same channel')
  me.walk=null
  assert.equal(tick()[0].level,0,'entering the distant car moves the listener')
})

test('stereo follows the car heading, elevation and physical position across the Fairmont hairpin',()=>{
  const {me,peer,tick}=listen('monaco')
  me.s=1210
  peer.walk.s=1314
  const [across]=tick()
  assert.ok(across.pan<-.75&&across.level>0,'the musician is 45 m left, 104 m along the road')
  me.yaw=Math.PI
  assert.ok(tick()[0].pan>.75)
  me.walk={s:1210,t:0,speed:0,yaw:Math.PI,z:0}
  peer.walk.s=1210
  const [near]=tick()
  assert.equal(near.level,1)
  assert.equal(Math.abs(near.pan),0)
  me.walk.z=1.5
  assert.ok(tick()[0].level<near.level)
})

test('a bridge deck or tunnel wall muffles music without muting the entrance',()=>{
  const suzuka=listen('suzuka')
  suzuka.me.s=2580
  suzuka.peer.walk.s=4790
  const [deck]=suzuka.tick()
  suzuka.peer.walk.s=2591
  const [same]=suzuka.tick()
  assert.ok(deck.level>0&&deck.level<same.level*.25&&deck.hz<same.hz*.15)
  const monaco=listen('monaco')
  monaco.me.s=1519
  monaco.peer.walk.s=1521
  assert.ok(monaco.tick()[0].level>.95)
  monaco.peer.walk.s=1559
  const [wall]=monaco.tick()
  monaco.me.s=1540
  monaco.peer.walk.s=1580
  const [inside]=monaco.tick()
  assert.ok(wall.level<inside.level*.3&&wall.hz<inside.hz*.2)
})

test('mono drums keep distance filtering and the music fader works independently of trackside',()=>{
  const {me,peer,audio,tick}=listen('indy',{mono:true,stock:true})
  Object.assign(peer.walk,{instrument:'drums',phrase:4})
  const [near]=tick()
  assert.equal(near.pan,undefined)
  me.yaw=Math.PI
  const [behind]=tick()
  assert.equal(behind.level,near.level)
  assert.ok(behind.hz<near.hz,'sound behind the listener loses high frequencies')
  me.yaw=0
  audio.setMix({trackside:0,music:25})
  peer.walk.s=38
  const [far]=tick()
  assert.equal(far.fader,.25)
  assert.ok(far.level<near.level*.2&&far.hz<near.hz*.3)
  audio.setMix({trackside:100,music:0})
  assert.equal(tick()[0].fader,0)
  assert.equal(tick([me])[0].level,0,'leaving the room silences the channel')
})

test('four musicians keep independent stereo positions through reordering and a departure',()=>{
  const {me,peer,tick}=listen('indy')
  me.slot=2
  me.walk={...peer.walk,s:0,t:0}
  const others=[0,1,3].map((slot,i)=>({...peer,id:i,slot,walk:{
    ...peer.walk,instrument:i===1?'guitar':'drums',s:i===2?36:0,t:[-6,6,0][i]
  }}))
  const mix=tick([...others,me])
  assert.equal(mix.length,4)
  assert.equal(mix[0].level,1)
  assert.ok(mix[1].pan<-.8&&mix[2].pan>.8)
  assert.ok(mix[3].level<mix[2].level*.2)
  assert.deepEqual(tick([me,...others.reverse()]),mix)
  others.pop()
  assert.deepEqual(tick([me,...others]),mix.map((v,i)=>i===1?{...v,level:0}:v))
})

test('synchronized kits share headroom by audible power, independent of seats and parts',()=>{
  const {me,peer,tick}=listen('indy')
  me.walk={...peer.walk,instrument:'drums',s:0}
  const others=[1,2,3].map(slot=>({...peer,id:3-slot,slot,walk:{...me.walk,part:slot}}))
  const grid=[me,...others]
  assert.equal(tick([me])[0].level,1)
  const four=tick(grid)
  assert.equal(four.length,4)
  assert.ok(four[0].level>.5&&four[0].level<.65)
  assert.ok(four.every(x=>x.level===four[0].level))
  for(const c of others)c.walk.t=4
  const right=tick(grid)
  assert.ok(right[0].level>four[0].level&&right[0].level<.65)
  assert.ok(right.slice(1).every(v=>v.level<right[0].level&&v.pan>.8))
  for(const c of others)c.walk.t=25
  const distant=tick(grid)
  assert.ok(distant[0].level>right[0].level&&distant[0].level<1)
  for(const c of others)c.walk.t=65
  assert.deepEqual(tick(grid).map(v=>v.level),[1,0,0,0])
  for(const c of others)Object.assign(c.walk,{t:0,instrument:'guitar'})
  assert.deepEqual(tick(grid).map(v=>v.level),[1,1,1,1])
})
