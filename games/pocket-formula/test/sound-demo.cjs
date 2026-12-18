'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const read=name=>readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8')
const demo=read('sound-demo')

test('the audio preview is opt-in, stops cleanly and can switch series',()=>{
  const events=[]
  const RaceAudio={
    unlock:()=>events.push('unlock'),silence:()=>events.push('silence'),
    update:c=>events.push(c.stock?'V8':'V10')
  }
  const preview=runInNewContext(demo+';SoundDemo',{RaceAudio})
  preview.step(1)
  preview.stop()
  assert.equal(preview.playing,false)
  assert.deepEqual(events,[])
  preview.start(false)
  assert.equal(preview.playing,true)
  assert.equal(preview.cue,'V10 upshifts')
  preview.stop()
  preview.step(.1)
  preview.start(true)
  assert.equal(preview.cue,'V8 upshifts')
  preview.stop()
  preview.stop()
  assert.deepEqual(events,['silence','unlock','V10','silence','silence','unlock','V8','silence'])
  assert.equal(preview.cue,'')
})

for(const stock of [false,true])test((stock?'Stock':'Formula')+' preview auditions each group without driving the real cars',()=>{
  // Use the actual transmission even on a test host without audio hardware.
  const real=require('../public/audio.js')
  const me=Object.freeze({id:32,stock,s:121,t:-1,v:81})
  const gears=new Set(),scenes=new Set()
  let calls=0,contacts=0,slip=0,crew=0,far=0,passed=0,radio=0,field
  const RaceAudio={...real,update(c,dt,throttle,impact,on,grid){
    assert.notEqual(c,me)
    assert.notEqual(c.id,me.id)
    assert.equal(c.stock,stock)
    assert.equal(on,true)
    assert.ok(Number.isFinite(dt)&&dt>=0&&dt<=.25)
    assert.ok(grid.length>=2)
    if(!field)field=grid
    assert.equal(field,grid)
    if(c.spotter==='Green flag')radio++
    if(impact>0)contacts++
    if(c.tireSlip>.3)slip++
    if(c.pit?.phase==='service'&&c.pit.remaining>2.04&&c.pit.remaining<2.42)crew++
    if(c.engineOff&&grid.every(b=>!b.engineOff&&b.s<c.s-180))far++
    if(c.engineOff&&grid.some(b=>!b.engineOff&&Math.abs(b.s-c.s)<15))passed++
    real.update(c,dt,throttle,impact,on,grid)
    assert.ok(Number.isFinite(c.rpm))
    gears.add(c.gear)
    calls++
  }}
  const preview=runInNewContext(demo+';SoundDemo',{RaceAudio,me,cars:Object.freeze([me])})
  preview.start(stock)
  for(let i=0;i<48*30;i++){
    preview.step(1/30)
    scenes.add(preview.cue)
  }
  assert.equal(calls,1441)
  assert.equal(contacts,2)
  assert.ok(slip&&crew&&far&&passed)
  assert.equal(radio>0,stock)
  assert.ok(gears.size>=4)
  assert.equal(scenes.size,10)
  preview.stop()
})


test('the music fader can cue the duo without restarting an ongoing solo',()=>{
  const heard=[]
  const RaceAudio={silence(){},unlock(){},update(c,dt,p,impact,on,grid){
    if(grid[0].walk)heard.push(grid.map(b=>b.walk))
  }}
  const preview=runInNewContext(demo+';SoundDemo',{RaceAudio})
  preview.auditionMusic()
  assert.equal(preview.playing,false)
  preview.start(false)
  preview.auditionMusic()
  assert.deepEqual(Array.from(heard[0],w=>w.instrument),['guitar','drums'])
  assert.equal(preview.cue,'Guitar solo')
  preview.step(.2)
  preview.auditionMusic()
  assert.ok(Math.abs(heard.at(-1)[0].beat-.2)<1e-6)
  for(let i=0;i<31;i++)preview.step(.25)
  assert.ok(heard.some(([a,b])=>!a.phrase&&b.phrase===2))
  assert.ok(heard.every(([a,b])=>a.beat===b.beat&&a.t<b.t))
  assert.ok(heard.at(-1)[0].s>60)
  preview.stop()
})

test('sound preview follows the selected chassis or horse team',()=>{
  const RaceAudio={unlock(){},silence(){},update(c){this.current=c}}
  const preview=runInNewContext(demo+';SoundDemo',{RaceAudio})
  preview.start(false,'pod','tempest')
  assert.equal(RaceAudio.current.podModel,'tempest')
  assert.equal(preview.cue,'Turbine spool')
  preview.start(false,'chariot')
  assert.equal(RaceAudio.current.kind,'chariot')
  assert.equal(preview.cue,'Galloping team')
  for(let i=0;i<20;i++)preview.step(.25)
  assert.ok(RaceAudio.current.v>15&&RaceAudio.current.v<26)
})
