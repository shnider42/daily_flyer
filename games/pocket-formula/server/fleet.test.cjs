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

test('four players can fly independently and all clients agree on altitude, banking and exit',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[0,1,3,4])
  const [a,b,c,d]=peers
  const parked=peers.map(p=>p.app.me.s)
  for(const p of peers)p.app.Online.action('helicopter')
  await tick()
  for(const p of peers){
    assert.equal(p.app.me.kart?.fleet,'helicopter')
    assert.equal(p.app.me.kart.z,0)
  }
  a.app.Online.action('fleetUse')
  b.controls.boost=true
  await tick(20,[{z:1000,pitch:99,bank:60,landing:true},{},{z:16}])
  assert.equal(a.app.me.kart.z,8)
  assert.equal(b.app.me.kart.z,16)
  assert.equal(c.app.me.kart.z,0)
  assert.equal(d.app.me.kart.z,0)
  b.controls.boost=false
  Object.assign(b.controls,{turn:.18,throttle:1})
  await tick(4)
  const craft=b.app.me.kart
  assert.ok(craft.s>parked[1]&&craft.bank>0&&craft.pitch<0)
  for(const p of peers)assert.deepEqual(p.app.cars[b.app.me.id].kart,craft)
  a.app.Online.action('kart')
  Object.assign(b.controls,{turn:0,throttle:0})
  await tick(15)
  assert.ok(!a.app.me.walk.kart&&!a.app.me.kart.occupied&&!a.app.me.kart.z)
  assert.equal(c.app.cars[b.app.me.id].kart.z,16)
  assert.deepEqual(peers.map(p=>p.app.me.s),parked)
  for(const p of peers)assert.equal(p.app.me.completed,0)
})

test('a guest can board a tow truck while 5v5 is running and both seats see a rejected hook',async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  host.app.Online.action('five')
  await tick()
  assert.equal(host.app.cars[0].football.match.players.length,10)
  guest.app.Online.action('towTruck')
  await tick()
  const driver=guest.app.me
  assert.equal(driver.kart?.fleet,'towTruck')
  guest.app.Online.action('fleetUse')
  await tick()
  assert.match(driver.walk.notice,/wreck within 10 m/)
  assert.equal(host.app.cars[driver.id].walk.notice,driver.walk.notice)
  assert.equal(host.app.cars[driver.id].kart.link,null)
  assert.equal(host.app.cars[0].football.match.players.length,10)
  assert.equal(host.app.cars.length,2)
})

test('a quick exit after Hook waits for the tow response and leaves the same truck once',async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  host.app.Online.action('five')
  await tick()
  guest.app.Online.action('towTruck')
  await tick()
  const driver=guest.app.me
  const serial=driver.kart.serial,seq=driver.actionSeq
  guest.app.Online.action('fleetUse')
  guest.app.Online.action('kart')
  guest.app.Online.action('kart')
  await tick()
  assert.match(driver.walk.notice,/wreck within 10 m/)
  await tick(3)
  for(const p of [host,guest]){
    const remote=p.app.cars[driver.id]
    assert.equal(remote.kart.serial,serial)
    assert.ok(!remote.walk.kart&&!remote.kart.occupied)
    assert.equal(remote.actionSeq,seq+2)
    assert.equal(p.app.cars[0].football.match.players.length,10)
  }
})
