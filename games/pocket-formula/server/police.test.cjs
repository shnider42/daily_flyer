'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chaosRoom } = require('./room-fixture.cjs')

function sameLaw(peers){
  const first=peers[0].app.cars.map(c=>c.law)
  for(const p of peers.slice(1))assert.deepEqual(p.app.cars.map(c=>c.law),first)
}

test('four compact clients see one neutral patrol when a moving rider holds Call Police',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[0,1,3,4],{footStart:false})
  const rider=peers.at(-1)
  const a=rider.app.me
  // The front-row guest accelerates clear of the other three players.
  rider.controls.throttle=.55
  await tick(55)
  assert.ok(a.v>0&&!a.walk)
  rider.controls.police=true
  await tick()
  sameLaw(peers)
  assert.equal(a.law.units.length,1)
  const patrol=a.law.units[0]
  assert.equal(patrol.role,'patrol')
  assert.ok(patrol.s<a.s&&patrol.hp>0&&patrol.wreck<0)
  assert.equal(a.law.stars,0)
  assert.ok(a.law.wait>0)
  // The unit belongs to the original scene, even once the caller
  // passes the ordinary 220 m pursuit culling distance.
  await tick(40)
  sameLaw(peers)
  assert.ok(a.s-a.law.units[0].s>220)
  assert.deepEqual(a.law.units.map(u=>u.id),[patrol.id])
  for(const p of peers.slice(0,-1))assert.equal(p.app.me.law.units.length,0)
})

test('two runners can summon a neutral officer and only the player firing on the patrol becomes wanted',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[1,0])
  const [caller,gunner]=peers
  const a=caller.app.me,b=gunner.app.me
  // Move away from the parked cars so the guest has an unobstructed view.
  caller.controls.walkY=gunner.controls.walkY=1
  await tick(29)
  caller.controls.walkY=gunner.controls.walkY=0
  caller.controls.police=true
  await tick()
  caller.controls.police=false
  sameLaw(peers)
  assert.equal(a.law.units[0].role,'patrol')
  for(let i=0;i<36&&!a.law.units[0]?.officer;i++)await tick()
  sameLaw(peers)
  const patrol=a.law.units[0]
  assert.ok(patrol.officer)
  assert.equal(a.law.stars,0)
  assert.equal(b.law.stars,0)
  // Turn with the normal walking axes. No client supplies a suspect,
  // target, patrol ID, damage value or wanted level.
  const ds=patrol.s-b.walk.s,dt=patrol.t-b.walk.t
  const scale=.18/Math.hypot(ds,dt)
  Object.assign(gunner.controls,{walkX:dt*scale,walkY:ds*scale,weapon:'pistol',fire:true})
  await tick()
  sameLaw(peers)
  assert.ok(!a.walk.hit&&a.law.units[0].hp<patrol.hp)
  assert.equal(b.law.stars,1)
  assert.equal(b.law.units[0].role,'patrol')
  assert.equal(a.law.stars,0)
  assert.ok(caller.$('netInfo').textContent.includes('#'+b.number+' ★'+b.law.stars))
  Object.assign(gunner.controls,{walkX:0,walkY:0,weapon:'machine'})
  await tick(5)
  sameLaw(peers)
  assert.equal(a.law.stars,0)
  assert.equal(b.law.stars,2)
  assert.ok(b.law.units.some(u=>u.role==='interceptor'))
})

test('a downed runner can call both emergency services while weapon and theft inputs stay disabled',{timeout:10000},async t=>{
  const {peers,tick}=await chaosRoom(t,[1,0])
  const [host,guest]=peers
  const b=guest.app.me
  host.controls.walkY=guest.controls.walkY=1
  await tick(18)
  host.controls.walkY=guest.controls.walkY=0
  Object.assign(host.controls,{walkX:-.1,weapon:'pistol',fire:true})
  await tick()
  assert.ok(b.walk.hit)
  host.controls.fire=false
  guest.app.Online.action('medic')
  Object.assign(guest.controls,{police:true,steal:true,weapon:'machine',fire:true})
  await tick()
  sameLaw(peers)
  assert.ok(b.walk.hit&&!b.walk.theft)
  assert.equal(b.combat.weapon,'pistol')
  assert.equal(b.combat.shot,null)
  assert.equal(b.law.units[0].role,'patrol')
  assert.equal(b.law.stars,0)
  assert.equal(b.recovery.truck.stage,'drive')
  assert.deepEqual(host.app.cars[b.id].recovery,b.recovery)
})
