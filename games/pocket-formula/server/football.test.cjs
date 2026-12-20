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
  assert.equal(m.phase,'set')
  const qb=peers.find(p=>p.app.me.id===m.qb)
  assert.ok(qb)
  assert.equal(state().ball.owner,m.qb)
  const offense=m.players.slice(0,5)
  assert.ok(offense.includes(m.receiver)&&m.receiver!==m.qb)
  const teammate=peers.find(p=>p!==qb&&offense.includes(p.app.me.id))
  const opponent=peers.find(p=>!offense.includes(p.app.me.id))
  // Hold forward while several players try actions that cannot start the play.
  qb.controls.walkY=teammate.controls.walkY=1
  teammate.app.Online.action('snap')
  opponent.app.Online.action('receiver')
  qb.app.Online.action('football')
  await tick(1,[{football:{phase:'live',score:[1,1],receiver:opponent.app.me.id}}])
  await tick(15)
  qb.controls.walkY=teammate.controls.walkY=0
  assert.equal(state().match.phase,'set')
  for(const p of [...peers.map(p=>p.app.me),...state().bots]){
    if(offense.includes(p.id))assert.ok(p.walk.s<=m.line+.5)
  }
  assert.equal(state().match.receiver,m.receiver)
  assert.equal(state().ball.owner,m.qb)
  assert.deepEqual(state().match.score,[0,0])
  qb.app.Online.action('receiver')
  await tick()
  const selected=state().match.receiver
  assert.ok(selected!==m.receiver&&selected!==m.qb&&offense.includes(selected))
  qb.app.Online.action('snap')
  await tick()
  assert.equal(state().match.phase,'live')
  assert.equal(state().ball.owner,m.qb)
  assert.equal(state().match.receiver,selected)
  // A snap retry and another player's request never throw the QB's pass.
  qb.app.Online.action('snap')
  teammate.app.Online.action('football')
  await tick()
  assert.equal(state().ball.owner,m.qb)
  assert.ok(!state().match.passed&&!state().ball.flight)
  qb.app.Online.action('football')
  await tick()
  assert.ok(state().match.passed)
  assert.equal(state().ball.flight.from,m.qb)
  assert.equal(state().ball.flight.to,selected)
  for(const p of peers)assert.deepEqual(p.app.cars[0].football,state())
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

test('a quick receiver change and throw use the acknowledged target exactly once',async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  const state=()=>host.app.cars[0].football
  host.app.Online.action('five')
  await tick(5)
  host.app.Online.action('receiver')
  host.app.Online.action('snap')
  await tick()
  assert.equal(state().match.phase,'set')
  const original=state().match.receiver
  await tick()
  assert.equal(state().match.phase,'live')
  assert.equal(state().match.receiver,original)
  const seq=host.app.me.actionSeq
  host.app.Online.action('receiver')
  host.app.Online.action('football')
  await tick()
  const selected=state().match.receiver
  assert.notEqual(selected,original)
  assert.equal(state().ball.owner,host.app.me.id)
  assert.equal(state().ball.flight,null)
  await tick(1,[{target:original,receiver:original}])
  assert.equal(host.app.me.actionSeq,seq+2)
  assert.ok(state().match.passed)
  // A short pass can already be caught by the next snapshot.
  assert.equal(state().ball.flight?.to??state().ball.owner,selected)
  assert.deepEqual(state(),guest.app.cars[0].football)
})

test('a touchdown pauses play, keeps the score and hands the next snap to the other side',async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,1])
  const state=()=>host.app.cars[0].football
  host.app.Online.action('five')
  await tick()
  guest.app.Online.action('five')
  await tick(9)
  host.app.Online.action('snap')
  await tick()
  host.controls.walkY=1
  host.app.Online.action('dash')
  for(let i=0;i<26&&state().match.phase==='live';i++)await tick()
  host.controls.walkY=0
  assert.equal(state().match.phase,'break')
  assert.deepEqual(state().match.score,[1,0])
  assert.equal(state().match.possession,1)
  assert.equal(state().ball,null)
  assert.deepEqual(state(),guest.app.cars[0].football)
  for(let i=0;i<26&&state().match.phase==='break';i++)await tick()
  assert.equal(state().match.phase,'set')
  assert.equal(state().match.qb,guest.app.me.id)
  assert.equal(state().ball.owner,guest.app.me.id)
  host.app.Online.action('snap')
  await tick()
  assert.equal(state().match.phase,'set')
  guest.app.Online.action('snap')
  await tick()
  assert.equal(state().match.phase,'live')
  assert.deepEqual(state().match.score,[1,0])
  assert.deepEqual(state(),guest.app.cars[0].football)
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
