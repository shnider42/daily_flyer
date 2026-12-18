'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chaosRoom}=require('./room-fixture.cjs')

test('a players-only room shares the real safety car, independent pedalling and cooldowns', {timeout:15000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  const a=host.app.me,b=guest.app.me
  const parked=[a.s,b.s]
  host.app.Online.action('safetyCar')
  guest.app.Online.action('bicycle')
  await tick()
  assert.equal(a.kart.fleet,'safetyCar')
  assert.equal(b.kart.fleet,'bicycle')
  host.app.Online.action('fleetUse')
  guest.app.Online.action('fleetUse')
  guest.controls.throttle=1
  await tick(4,[{beacon:999,gearWait:0,link:b.id,fleet:'towTruck'}])
  assert.ok(a.kart.beacon>10&&a.kart.beacon<=12)
  assert.ok(b.kart.beacon>1&&b.kart.beacon<3)
  assert.equal(a.kart.fleet,'safetyCar')
  assert.equal(a.kart.link,null)
  assert.equal(a.kart.v,0)
  assert.ok(b.kart.v>2&&b.kart.crank>0)
  assert.equal(guest.app.cars[a.id].kart.beacon,a.kart.beacon)
  assert.equal(host.app.cars[b.id].kart.crank,b.kart.crank)
  host.app.Online.action('fleetUse')
  await tick()
  assert.equal(guest.app.cars[a.id].kart.beacon,0)
  assert.ok(host.app.me.kart.gearWait>45)
  assert.deepEqual([a.s,b.s],parked)
  assert.equal(a.completed+b.completed,0)
})
