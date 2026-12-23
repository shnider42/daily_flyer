import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../public/race.js'
import { stages, createRoad } from '../public/stages.js'

const stage=stages.find(s=>s.theme==='alpine')
const road=createRoad(stage)
const drill=()=>new Race(stage,road,{drill:true,autoRemount:false})
function run(race,ticks,input={}) {
  for(let i=0;i<ticks;i++)race.step(1/60,input)
}

test('one wheel slip propagates across multiple rows over time and clears after recovery',()=>{
  const race=drill(),p=race.player
  run(race,149)
  assert.equal(race.incidents.length,0)
  run(race,3)
  assert.deepEqual(race.incidents[0].ids,[16])
  run(race,28)
  assert.ok(p.danger&&!p.crash)
  run(race,43)
  assert.equal(p.crashReason,'Bike strike')
  assert.ok(p.wreck.depth>1 && !p.canRemount)
  const {body,bike}=p.wreck
  run(race,1,{remount:true})
  assert.ok(p.crash)
  run(race,376)
  const pile=race.incidents[0]
  assert.ok(pile.ids.length>=8 && pile.depth>=3 && pile.last-pile.start>1)
  assert.equal(new Set(pile.ids).size,pile.ids.length)
  assert.equal(race.biggest,pile.ids.length)
  assert.ok(body.settled&&bike.settled&&Math.abs(body.s-bike.s)>1)
  assert.ok(p.canRemount&&p.crash)
  assert.deepEqual(race.down.map(r=>r.id),[0])
  run(race,1,{remount:true})
  assert.ok(p.immune>0&&!p.crash&&!p.wreck)
  assert.equal(race.down.length,0)
})

test('braking into the same incident changes the outcome',()=>{
  const race=drill()
  run(race,180)
  assert.ok(race.player.danger)
  run(race,46,{brake:1})
  run(race,374)
  assert.equal(race.player.crashes,0)
  assert.ok(race.biggest>1 && race.player.s>race.riders[16].s)
})

test('a loose bike still catches a wheel after its rider has cleared the lane',()=>{
  const race=new Race(stage,road),r=race.riders[1]
  for(const other of race.riders.slice(2))other.s-=500
  r.s=32
  r.v=19
  const w=race.fall(r,'Lost grip',1)
  run(race,72)
  assert.ok(w.age>1 && Math.abs(w.body.x-w.bike.x)>1)
  Object.assign(race.player,{s:w.bike.s-.85,x:w.bike.x,v:23,vx:0})
  const hits=w.bike.hits
  run(race,1)
  assert.equal(race.player.crashReason,'Bike strike')
  assert.ok(w.bike.hits>hits)
  assert.deepEqual(race.incidents[0].ids,[1,0])
})

test('ordinary racing never forces a drill fall and a distant bail stays local',()=>{
  const race=new Race(stage,road)
  run(race,185)
  assert.ok(!race.drillStarted)
  assert.equal(race.incidents.length,0)
  race.player.s+=300
  run(race,1,{bail:true})
  run(race,115)
  assert.deepEqual(race.incidents[0].ids,[0])
})

test('scoring the finish simulates trailing wrecks without moving the visible pileup',()=>{
  const race=new Race(stage,road)
  for(const r of race.riders)r.s+=stage.length-45
  race.player.finish=race.time=125
  race.player.s=stage.length
  const w=race.fall(race.riders[1],'Lost grip',1)
  const before=JSON.stringify([w,race.incidents])
  assert.equal(race.results().filter(r=>Number.isFinite(r.time)).length,32)
  assert.equal(JSON.stringify([w,race.incidents]),before)
})
