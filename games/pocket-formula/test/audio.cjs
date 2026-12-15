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
    assert.ok(m.rpm<=13400)
  }
  assert.equal(gears.size,8)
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

test('fixed Web Audio graph and finite mix parameters survive mute, crash and restart',()=>{
  const {runInNewContext}=require('node:vm')
  const js=require('node:fs').readFileSync(require('node:path').join(__dirname,'../public/audio.js'),'utf8')
  let voices=0,contexts=0,suspends=0,master
  const pans=[],filters=[]
  const param=()=>({
    cancelScheduledValues(){},
    setTargetAtTime(v,t,tau){
      assert.ok(Number.isFinite(v)&&Number.isFinite(t)&&tau>0)
      this.value=v
    }
  })
  class FakeAudioContext {
    constructor(){
      contexts++;this.currentTime=0;this.sampleRate=44100;this.state='running'
    }
    createPeriodicWave(real,imag){
      assert.equal(real.length,imag.length)
      assert.ok(real[6]>0)
    }
    createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}}
    createOscillator(){
      voices++
      return {start(){},connect(){},frequency:param(),setPeriodicWave(){}}
    }
    createBufferSource(){return this.createOscillator()}
    createStereoPanner(){const pan=param();pans.push(pan);return {pan,connect(){}}}
    createGain(){const gain=param();if(!master)master=gain;return {gain,connect(){}}}
    createBiquadFilter(){
      const f={frequency:param(),Q:param(),connect(node){this.level=node.gain}}
      filters.push(f)
      return f
    }
    async resume(){this.state='running'}
    async suspend(){suspends++;this.state='suspended'}
  }
  const a=runInNewContext(js+'\nRaceAudio',{
    window:{webkitAudioContext:FakeAudioContext},
    setTimeout(fn){fn()},clearTimeout(){}
  })
  a.unlock()
  const started=voices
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
  assert.equal(suspends,1)
  a.update(c,.016,0,0,false)
  assert.ok(c.gear>1&&c.rpm>8000)
  a.silence()
  assert.equal(suspends,1)
  a.unlock()
  a.update({...c,v:0},.016,0,0,true)
  assert.equal(contexts,1)
  assert.equal(voices,started)
  assert.ok(master.value>0)
})
