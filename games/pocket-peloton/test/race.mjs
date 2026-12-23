import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Race } from '../public/race.js'
import { stages, createRoad } from '../public/stages.js'

const tick = 1/60
function course({grade=0,curve=0,wind=0,...options}={}) {
  const race = new Race({seed:4,length:2000,wind},{at:()=>({grade,curve})},options)
  // Separate the rest of the field for isolated handling experiments.
  for (const r of race.riders.slice(1)) r.s -= 500
  return race
}
function ride(race,seconds,controls={}) {
  for (let i=0; i<seconds*60; i++) race.step(tick,controls)
  return race.player
}

test('the stage seed reproduces the field, kit overrides and yellow jersey',()=>{
  const a=course({kit:'#008080',leader:6}), b=course({kit:'#008080',leader:6})
  assert.equal(a.player.kit,'#008080')
  assert.equal(a.riders[6].kit,'#ffdd16')
  assert.equal(a.riders.length,32)
  assert.deepEqual(a.riders,b.riders)
  assert.equal(new Set(a.riders.map(r=>r.name)).size,32)
  assert.deepEqual(a.results(),[])
})

test('a crosswind shifts the fastest, most economical line to the lee side',()=>{
  function inWake(offset) {
    const race = course({wind:5})
    Object.assign(race.riders[1],{x:0,s:5})
    Object.assign(race.player,{x:offset,energy:.3})
    return ride(race,.1)
  }
  const sheltered=inWake(1.2), exposed=inWake(-1.2)
  assert.ok(sheltered.draft>.75)
  assert.equal(exposed.draft,0)
  assert.ok(sheltered.v>exposed.v)
  assert.ok(sheltered.energy>exposed.energy)
})

test('burning through a sprint requires recovery, then another attack is available',()=>{
  const race=course()
  const first=ride(race,2,{sprint:true})
  assert.ok(first.sprinting && first.v>11)
  const spent=ride(race,12,{sprint:true})
  assert.ok(spent.exhausted && !spent.sprinting)
  const rested=ride(race,5,{pedal:0,tuck:true})
  assert.ok(rested.energy>.15 && !rested.exhausted)
  assert.ok(ride(race,.1,{sprint:true}).sprinting)
})

test('gravity, tucking and braking affect carrying speed into a corner',()=>{
  const down=course({grade:-.14}), tuck=course({grade:-.14}), flat=course()
  const v1=ride(flat,10,{pedal:0}).v, v2=ride(down,10,{pedal:0}).v
  const v3=ride(tuck,10,{pedal:0,tuck:true}).v
  assert.ok(v3>v2 && v2>v1)
  const fast=course({curve:.024}), slow=course({curve:.024})
  fast.player.v=slow.player.v=22
  assert.equal(ride(fast,1.5).crashReason,'Lost grip')
  assert.equal(ride(slow,1.5,{brake:1}).crashes,0)
})

test('a rider can pedal from a standstill on the uphill shoulder',()=>{
  const race=course({grade:.12})
  Object.assign(race.player,{v:0,x:5.7,onShoulder:true})
  ride(race,3,{steer:-.3})
  assert.ok(race.player.v>0 && !race.player.onShoulder)
})

test('contact and bailing allow automatic or manual recovery without repeated falls',()=>{
  const race=course({autoRemount:false})
  Object.assign(race.riders[1],{s:2,x:race.player.x,v:5})
  race.player.v=18
  ride(race,5)
  assert.equal(race.player.crashReason,'Wheels touched')
  assert.ok(race.player.crash && race.player.canRemount)
  assert.ok(race.riders[1].crashes && !race.riders[1].crash)
  ride(race,.1,{remount:true})
  assert.equal(race.player.crash,0)
  assert.ok(race.player.v>0)
  const bailout=course()
  ride(bailout,4,{bail:true})
  assert.equal(bailout.player.crashReason,'Bail')
  assert.equal(bailout.player.crashes,1)
  assert.equal(bailout.player.crash,0)
})

test('standings are ordered even if the last rider to cross is the player',()=>{
  const race=course()
  for (const r of race.riders.slice(1)) r.finish=r.id
  Object.assign(race.player,{s:1999.94,v:10})
  race.time=35
  race.step(tick)
  const times=race.results()
  assert.equal(times.at(-1).id,0)
  assert.equal(times[0].id,1)
  assert.ok(race.player.finish>35 && race.player.finish<35+tick)
})

for (const stage of stages) {
  test(stage.name+': ride a complete race, time every rider and preserve the finish view',()=>{
    const road=createRoad(stage), race=new Race(stage,road)
    const p=race.player
    let peak=0
    for (let i=0;i<60*300 && p.finish===null;i++) {
      const {curve}=road.at(p.s+12), {grade}=road.at(p.s)
      const safe=Math.sqrt(6.3/Math.abs(curve))
      // React to the same obstruction warning a human sees, as well as corner speed.
      const brake=p.danger?1:Math.max(0,Math.min(1,(p.v-safe)*.8))
      const target=p.rank>1 && p.s>stage.length-200 ? 2.9 : Math.sign(curve)*.55
      const sprint=(p.energy>.61 && p.s<stage.length-450) ||
        (p.energy>.02 && p.sprinting) || p.s>stage.length-175
      const tuck=grade<-.10 && p.v>15
      race.step(tick,{pedal:tuck?0:1,steer:(target-p.x)*.36,brake,tuck,sprint})
      peak=Math.max(peak,p.v)
    }
    assert.ok(p.finish>60 && p.finish<260)
    assert.ok(p.rank<=16,'competitive tactics should reach the front half')
    if (stage.theme==='alpine') assert.ok(peak*3.6>75)
    const snapshot=race.riders.map(r=>[r.s,r.x]), clock=race.time
    const results=race.results()
    assert.equal(results.length,32)
    assert.equal(results[p.rank-1].time,p.finish)
    for (const [i,row] of results.entries()) {
      const r=race.riders[row.id]
      assert.equal(r.rank,i+1)
      assert.equal(r.finish,row.time)
      assert.ok(Number.isFinite(r.finish) && r.sprintTime>0 && r.sprintTime<r.finish)
      if (stage.kom) assert.ok(r.komTime>0 && r.komTime<r.finish)
      else assert.equal(r.komTime,null)
      if (i) assert.ok(row.time>=results[i-1].time)
    }
    assert.equal(race.time,clock)
    assert.deepEqual(snapshot,race.riders.map(r=>[r.s,r.x]))
    assert.equal(race.results(),results)
  })
}
