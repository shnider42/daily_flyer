import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,startRound,plan} from './round.js'
import {makeHole} from './courses.js'
import {simulate} from './physics.js'
import {powerSweep,contactSweep,contactWindow,migrateSettings,strikeReport} from './swing.js'

const turf={height:()=>0,lie:()=> 'fairway',pin:{x:0,d:500}}
const drive=plan(startRound(defaults,'round'),makeHole(0,0),{...defaults,wind:0})
drive.aim=0
test('timing depends on tap timestamps, independent of frames, mark and forecast',()=>{
  assert.equal(drive.pro.tempo,1)
  const result=(fps,mark,guide)=>{
    const s={...drive,power:mark,guide}
    for(let t=0;t<1200;t+=1000/fps)powerSweep(s,t)
    s.power=powerSweep(s,1200).power
    for(let t=0;t<806;t+=1000/fps)contactSweep(s,t)
    s.miss=contactSweep(s,806).miss
    return {power:s.power,miss:s.miss,end:simulate(turf,s).end}
  }
  const ref=result(60,1,1)
  assert.equal(ref.power,.68)
  assert.ok(ref.miss>0)
  for(const fps of [15,30,60,120,144])for(const guide of [0,1,2])
    assert.deepEqual(result(fps,.5,guide),ref)
})
test('charge climbs once, has a risk zone, and expires without a reverse pass',()=>{
  let last=0
  for(let t=0;t<=1930;t+=5){
    const step=powerSweep(drive,t)
    assert.ok(!step.expired&&step.progress>=last&&step.progress<=1)
    last=step.progress
  }
  assert.equal(powerSweep(drive,1780).power,1)
  assert.equal(powerSweep(drive,1930).power,1.06)
  assert.equal(powerSweep(drive,1940).expired,true)
  assert.equal(powerSweep({...drive,club:13},1825).power,1)
  assert.ok(contactWindow({...drive,power:1.06}).pure<contactWindow(drive).pure)
})
test('slight misses ease off the center line and mirror across hands and timing',()=>{
  const {center,pure}=contactWindow(drive)
  assert.ok(pure<25&&pure>12)
  assert.equal(contactSweep(drive,center).progress,.5)
  assert.equal(contactSweep(drive,center+pure-.01).miss,0)
  assert.ok(contactSweep(drive,center*2+10).expired)
  let prev=0
  for(const offset of [25,50,90,145,220]){
    const early=contactSweep(drive,center-offset),late=contactSweep(drive,center+offset)
    assert.equal(late.miss,-early.miss)
    assert.equal(contactSweep({...drive,left:true},center-offset).miss,late.miss)
    assert.ok(strikeReport(late).includes('late'))
    const a=simulate(turf,{...drive,miss:early.miss}),b=simulate(turf,{...drive,miss:late.miss})
    assert.ok(b.end.x>prev)
    assert.equal(a.end.x,-b.end.x)
    assert.equal(a.carry,b.carry)
    prev=b.end.x
  }
})
test('new defaults replace old automatic guide and ambient level once',()=>{
  const base={...defaults,airVolume:0}
  const old=migrateSettings(base,{swing:0,assist:true,airVolume:25,follow:2,sound:false})
  assert.deepEqual([old.swing,old.guide,old.airVolume,old.follow,old.sound],[1,1,0,2,false])
  const custom=migrateSettings(base,{swing:2,assist:false,airVolume:5})
  assert.deepEqual([custom.swing,custom.guide,custom.airVolume],[2,0,5])
  const chosen={...old,swing:0,guide:2,airVolume:25}
  assert.deepEqual(migrateSettings(base,chosen),chosen)
})
