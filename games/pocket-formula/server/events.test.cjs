'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chaosRoom}=require('./room-fixture.cjs')

test('Endurance host settings, fuel, weather clock and pit orders survive compact frames',async t=>{
  const {peers,tick}=await chaosRoom(t,[3,4],{event:'endurance',laps:1,footStart:false})
  const [host,guest]=peers
  assert.equal(host.app.me.kind,'pod')
  assert.equal(guest.app.me.kind,'bike')
  for(const p of peers)assert.deepEqual(p.app.me.event,{fuel:1,progress:0,stress:0})
  host.controls.throttle=.7
  host.app.Online.order={box:'hard',repair:true}
  await tick(55)
  const car=host.app.me
  assert.ok(car.v>0&&car.event.fuel<1&&car.event.stress>0)
  assert.ok(car.event.progress>0)
  assert.deepEqual(car.event,guest.app.cars[car.id].event)
  assert.equal(car.event.progress,guest.app.me.event.progress)
  assert.equal(guest.app.me.event.fuel,1)
  assert.deepEqual(car.order,{box:'hard',repair:true})
  assert.equal(guest.app.me.order,null)
})

test('Junkyard drivers see one authoritative damaged grid and individual patch eligibility',async t=>{
  const {peers,tick}=await chaosRoom(t,[0,2,3,4],{event:'junkyard',footStart:false})
  await tick(2)
  for(const p of peers)for(const c of p.app.cars){
    const shared=peers[0].app.cars[c.id]
    assert.equal(c.event.patch,0)
    assert.equal(c.d.front,shared.d.front)
    assert.ok(c.d.front>0&&c.d.rear>0&&!c.d.out)
    assert.deepEqual(c.d.suspension,shared.d.suspension)
  }
})

test('Escape starts both pursuits at green, without requiring an offence or a dispatch request',async t=>{
  const {peers,tick}=await chaosRoom(t,[0,1],{event:'escape',laps:5,footStart:false})
  for(const p of peers)assert.equal(p.app.me.law.stars,0)
  await tick(39)
  const ids=new Set()
  for(const p of peers){
    const law=p.app.me.law
    assert.equal(law.stars,1)
    assert.equal(law.units[0].role,'patrol')
    ids.add(law.units[0].id)
    assert.deepEqual(law,peers[0].app.cars[p.app.me.id].law)
  }
  assert.equal(ids.size,2)
})

test('a one-lap room accepts an unplanned call, a tire change and cancellation for one seat',async t=>{
  const {peers,tick}=await chaosRoom(t,[0,1],{event:'standard',footStart:false,laps:1})
  const [host,guest]=peers
  await tick(40)
  const driver=guest.app.me
  for(const request of [{box:driver.compound,repair:true},{box:'hard',repair:false},null]){
    guest.app.Online.order=request
    await tick(2)
    assert.deepEqual(host.app.cars[driver.id].order,request)
    assert.deepEqual(guest.app.me.order,request)
    assert.equal(host.app.me.order,null)
  }
})
