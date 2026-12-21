import {test} from 'node:test'
import assert from 'node:assert/strict'
import {AudioEngine} from '../public/audio.js'
import {wilhelm} from '../public/wilhelm.js'

test('embedded Wilhelm sample decodes into finite mono PCM without a browser codec',()=>{
  const context={createBuffer(channels,length,rate){
    assert.equal(channels,1)
    assert.equal(rate,22050)
    const data=new Float32Array(length)
    return {getChannelData:()=>data}
  }}
  const voice=wilhelm(context).getChannelData(0)
  assert.ok(voice.length>22050 && voice.length<44100)
  assert.ok(voice.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
  const rms=chunk=>Math.sqrt(chunk.reduce((a,x)=>a+x*x,0)/chunk.length)
  assert.ok(rms(voice.slice(2000,12000))>.15)
  assert.ok(rms(voice.slice(-2000))<.01)
})

test('damage reduces loaded revs and a downed rider, parked bike or wreck cuts power',()=>{
  const audio=new AudioEngine()
  const run=state=>{
    const s={speed:18,surface:'dirt',hp:100,...state}
    for(let i=0;i<90;i++)audio.drive(s,{gas:1},1/60)
    return audio.rpm
  }
  const healthy=run({})
  assert.ok(run({hp:15})<healthy*.9)
  for(const state of [{down:true},{hp:0},{foot:{x:3,z:1}}]){
    run({})
    run(state)
    assert.equal(audio.load,0)
    assert.equal(audio.onPower,false)
  }
})

test('explosion and fire sounds use runner position and each remote countdown plays once',()=>{
  const audio=new AudioEngine(),events=[]
  const param=()=>({setTargetAtTime(value){this.value=value}})
  audio.fire={level:param(),pan:param()}
  audio.event=(...args)=>events.push(args)
  const s={x:0,z:0,foot:{x:270,z:0,yaw:0}}
  const far={uid:'a',x:8,z:0,boom:1.8,fire:1.4}
  const near={uid:'b',x:265,z:0,boom:1.8,fire:1.4}
  for(let tick=0;tick<18;tick++){
    audio.wrecks(s,[far,near],s.foot,tick*.05)
    near.boom-=.05
  }
  const explosions=events.filter(([type])=>type==='explode')
  assert.equal(explosions.length,1)
  assert.equal(explosions[0][1],near)
  assert.ok(explosions[0][3]>.7&&explosions[0][4]<0)
  assert.ok(audio.fire.pan.value<0&&audio.fire.level.value>.15)
  audio.wrecks(s,[far],s.foot,3.5)
  assert.equal(audio.fire.level.value,0)
  assert.equal(audio.blasts.has('b'),false)
})
