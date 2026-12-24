import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createMix,mixDefaults} from './audio.js'

// Capture browser playback decisions without emitting audio in CI.
async function setup(t){
  const started=[],sources=[],bus=[],prefs={...mixDefaults,sound:true}
  const param=()=>({setTargetAtTime(n){this.value=n},cancelScheduledValues(){}})
  class Context{
    currentTime=0
    state='running'
    createGain(){
      const node={gain:param(),connect(){},disconnect(){}}
      bus.push(node)
      return node
    }
    createBufferSource(){
      return {playbackRate:param(),connect(n){this.node=n},start(){
        started.push(this.buffer);sources.push(this);this.initial=this.node.gain.value
      },stop(){this.stopped=true}}
    }
    decodeAudioData(b){return names[new Uint8Array(b)[0]]}
    async suspend(){this.state='suspended'}
    async resume(){this.state='running'}
  }
  const names='drive putt cup clap iron sand grass whoosh wedge water wood roll gallery brook'.split(' ')
  const bank=Object.fromEntries(names.map((n,i)=>[n,new Uint8Array([i])]))
  const original=globalThis.AudioContext
  globalThis.AudioContext=Context
  t.after(()=>{globalThis.AudioContext=original})
  const audio=createMix(bank,prefs)
  audio.unlock()
  await new Promise(resolve=>setImmediate(resolve))
  return {audio,started,sources,prefs,bus}
}
const hole={ci:0,par:4,lie:()=> 'green'}
const state={shape:0,power:1,club:0,lie:'tee',mode:'Full'}
test('club audio responds to club, lie and swing, and respects mute and visibility',async t=>{
  const {audio:a,started,prefs,bus}=await setup(t)
  prefs.airVolume=20;a.sync()
  a.course('parkland');a.course('parkland')
  for(const [club,lie] of [[0,'tee'],[6,'rough'],[11,'fringe'],[11,'sand'],[13,'green']]){
    const s={...state,club,lie}
    a.begin();a.swing(s,.2);a.strike(s)
  }
  assert.deepEqual(started,['brook','whoosh','drive','whoosh','iron','grass','whoosh','wedge','grass','whoosh','sand','wedge','putt'])
  prefs.clubVolume=15;a.sync()
  assert.equal(bus[1].gain.value,.15)
  prefs.sound=false;a.sync();a.strike(state)
  a.visibility(true);prefs.sound=true;a.sync();a.strike(state)
  assert.equal(started.length,13)
  a.visibility(false);a.strike(state)
  assert.deepEqual(started.slice(-2),['brook','drive'])
})
test('ambient birds stay off by default and the preview matches the quiet live mix',async t=>{
  const {audio:a,started,sources,prefs,bus}=await setup(t)
  assert.equal(prefs.airVolume,0)
  a.course('parkland');a.sync();await a.preview('brook')
  assert.deepEqual(started,[])
  prefs.airVolume=5;a.sync();a.course('parkland')
  assert.deepEqual(started,['brook'])
  const src=sources[0],gain=src.node.gain.value
  assert.ok(src.loop&&gain>0&&bus[3].gain.value>0&&gain*bus[3].gain.value<.002)
  a.menu('mixer')
  assert.equal(src.node.gain.value,0)
  await a.preview('brook')
  assert.equal(sources[1].initial,gain)
  assert.equal(sources[1].playbackRate.value,src.playbackRate.value)
  a.menu(false)
  assert.equal(src.node.gain.value,gain)
  prefs.airVolume=0;a.sync()
  assert.equal(src.stopped,true)
  assert.equal(bus[3].gain.value,0)
  a.visibility(true);a.visibility(false)
  assert.deepEqual(started,['brook','brook'])
})
test('each impact fires once, including replays, and skip discards the backlog',async t=>{
  const {audio:a,started}=await setup(t)
  const shot={impacts:['tree','rough','sand','water'].map((lie,t)=>({lie,t:t+1,speed:7})),duration:4,hazard:'water'}
  const g={s:state,shot}
  for(let i=0;i<2;i++){
    a.begin()
    for(const time of [.1,1,1.2,3.2,4.2,4.3])a.travel({...g,time},null,hole)
    a.finish(g,hole,1)
  }
  assert.deepEqual(started,['wood','grass','sand','water','wood','grass','sand','water'])
  a.begin();a.skip(g);a.travel({...g,time:4},null,hole);a.finish(g,hole,2)
  assert.equal(started.length,9);assert.equal(started.at(-1),'water')
})
test('roll fades into the cup once and gallery reaction follows the score',async t=>{
  const {audio:a,started}=await setup(t)
  const path=[{t:0,x:0,d:0,y:0},{t:1,x:1,d:0,y:0}]
  const shot={rollStart:0,impacts:[],path,duration:1,total:1,cup:true}
  const g={s:state,shot}
  for(const strokes of [3,4,5]){
    a.begin()
    for(const time of [.3,.5,.8,1,1.1])a.travel({...g,time},{x:time,d:0},hole)
    a.finish(g,hole,strokes)
  }
  assert.deepEqual(started,['roll','cup','gallery','roll','cup','clap','roll','cup'])
})
