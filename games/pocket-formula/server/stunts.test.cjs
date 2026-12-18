'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chaosRoom}=require('./room-fixture.cjs')

test('players-only room shares an invasion and an independently steered parachute', {timeout:15000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  const a=host.app.me,b=guest.app.me
  const parked=[a.s,b.s]
  host.app.Online.action('invade')
  guest.app.Online.action('chute')
  guest.controls.walkY=1
  await tick()
  assert.ok(a.walk.invasion&&!a.walk.chute&&b.walk.chute&&!b.walk.invasion)
  const start=b.walk.s
  const guard=a.walk.invasion.guard.s
  await tick(5)
  assert.ok(b.walk.s>start&&b.walk.z>6)
  assert.notEqual(a.walk.invasion.guard.s,guard)
  assert.deepEqual(guest.app.cars[a.id].walk.invasion,a.walk.invasion)
  assert.deepEqual(host.app.cars[b.id].walk.chute,b.walk.chute)
  await tick(5)
  assert.ok(b.walk.chute.open)
  guest.controls.walkY=0
  guest.app.Online.action('chute')
  await tick()
  assert.ok(b.walk.chute.flared)
  await tick(21)
  assert.ok(!a.walk.invasion&&!a.crew.points)
  assert.ok(!b.walk.chute&&!b.walk.jump&&!b.walk.hit)
  assert.deepEqual([a.s,b.s],parked)
  assert.equal(a.completed+b.completed,0)
})

test('a quick ejection and parachute survive a single room acknowledgement', {timeout:15000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  const a=host.app.me
  host.app.Online.action('comet')
  await tick()
  assert.ok(a.walk.kart&&a.kart.occupied)
  host.app.Online.action('eject')
  host.app.Online.action('chute')
  await tick(2)
  assert.ok(a.walk.chute&&!a.walk.kart&&!a.kart.pilot&&!a.kart.occupied)
  assert.deepEqual(guest.app.cars[a.id].walk.chute,a.walk.chute)
  await tick(14)
  assert.ok(!a.walk.chute&&!a.walk.kart&&!a.walk.hit)
})
