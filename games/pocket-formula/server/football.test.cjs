'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chaosRoom}=require('./room-fixture.cjs')

test('a throw and return share one authoritative ball, including over a compact connection',async t=>{
  const {peers:[a,b],tick}=await chaosRoom(t,[0,1])
  a.app.Online.action('football')
  await tick(1,[{football:{score:[10,0],owner:0},target:42}])
  const state=()=>a.app.cars[0].football
  assert.equal(state().ball.flight.from,a.app.me.id)
  assert.equal(state().ball.flight.to,b.app.me.id)
  assert.ok(!state().match)
  await tick(3)
  assert.equal(state().ball.owner,b.app.me.id)
  assert.deepEqual(state(),b.app.cars[0].football)
  b.app.Online.action('football')
  await tick(4)
  assert.equal(state().ball.owner,a.app.me.id)
  assert.deepEqual(state(),b.app.cars[0].football)
  assert.equal(state().bots.length,0)
})

test('four players in a players-only race join and leave 5v5 without adding cars',async t=>{
  const {peers,tick}=await chaosRoom(t,[0,1,3,4])
  const [a,b,c,d]=peers
  const state=()=>a.app.cars[0].football
  for(const p of peers)p.app.Online.action('five')
  await tick()
  const m=state().match
  assert.ok(m)
  assert.equal(m.players.length,10)
  assert.equal(new Set(m.players).size,10)
  assert.equal(state().bots.length,6)
  assert.deepEqual(m.score,[0,0])
  for(const p of peers){
    assert.equal(p.app.cars.length,4)
    assert.equal(m.players.filter(id=>id===p.app.me.id).length,1)
    assert.deepEqual(p.app.cars[0].football,state())
  }
  assert.equal(m.players.slice(0,5).filter(id=>id<4).length,2)
  const qb=peers.find(p=>p.app.me.id===state().ball.owner)
  qb.app.Online.action('football')
  await tick()
  assert.ok(state().match.passed)
  assert.ok(state().ball.flight||state().ball.owner!==qb.app.me.id)
  await tick(18)
  for(const p of peers)assert.deepEqual(p.app.cars[0].football,state())
  b.app.Online.action('five')
  await tick()
  assert.ok(!state().match.players.includes(b.app.me.id))
  assert.equal(state().bots.length,7)
  for(const p of [a,c,d])p.app.Online.action('five')
  await tick()
  for(const p of peers)assert.equal(p.app.cars[0].football,null)
})

test('a witness calls the stretcher crew and both clients see transport and recovery',{timeout:20000},async t=>{
  const {peers:[a,b],tick}=await chaosRoom(t,[0,1])
  const hurt=()=>b.app.me
  const truck=()=>hurt().recovery?.truck
  // The host is facing away from their car. Walk clear of the grid, face
  // the other player and use a brief burst to knock them down.
  a.controls.walkY=b.controls.walkY=1
  await tick(6)
  a.controls.walkY=b.controls.walkY=0
  a.controls.walkX=-.05
  a.controls.fire=true
  await tick()
  a.controls.fire=false;a.controls.walkX=0
  assert.ok(hurt().walk.hit&&hurt().walk.trauma)
  assert.ok(!truck())
  a.app.Online.action('medic')
  await tick()
  assert.equal(truck().stretcher,true)
  let carried=false
  for(let i=0;i<105&&hurt().walk.hit;i++){
    await tick()
    if(truck()?.stage==='carry'){
      assert.ok(truck().medic&&truck().partner)
      assert.deepEqual(a.app.cars[hurt().id].recovery,hurt().recovery)
      carried=true
    }
  }
  assert.ok(carried&&hurt().walk.shield&&!hurt().walk.hit)
})
