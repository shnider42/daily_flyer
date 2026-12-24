'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { setup,chaosRoom } = require('./room-fixture.cjs')

async function walkAcross(tick,host){
  // Clear the host's nose, cross the centre and return to the guest's side.
  for(const [walkX,walkY,n] of [[0,.9,3],[-.8,0,5],[0,-.9,3],[0,0,15]]){
    Object.assign(host.controls,{walkX,walkY})
    await tick(n)
  }
  host.controls.steal=true
}

test('four compact clients share a cancelled, restarted and completed hot-wire and ignore delayed controls',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[3,1,2,0])
  const [host,guest]=peers
  const a=host.app.me,b=guest.app.me
  const home=a.vehicleId,away=b.vehicleId
  await walkAcross(tick,host)
  await tick(2)
  assert.equal(a.walk.theft?.phase,'wire')
  assert.equal(a.walk.theft.target,b.id)
  assert.equal(a.walk.theft.duration,7)
  await tick(3,[null])
  for(const p of peers)assert.ok(!p.app.cars[a.id].walk.theft)
  await tick(34)
  assert.equal(a.vehicleId,home)
  assert.ok(a.walk.theft.age>6.5)
  await tick(2)
  for(const p of peers){
    const x=p.app.cars[a.id],y=p.app.cars[b.id]
    assert.equal(x.vehicleId,away)
    assert.equal(y.vehicleId,home)
    assert.equal(x.kind,'stock')
    assert.ok(x.stock&&!x.walk&&!x.engineOff)
    assert.equal(x.boosting,undefined)
    assert.equal(y.kind,'pod')
    assert.ok(!y.stock&&y.walk&&y.engineOff)
    assert.equal(y.energy,1)
    assert.equal(x.steals,1)
  }
  host.controls.steal=false
  await tick(1,[{vehicleId:home,engineOff:true,action:'exit',actionSeq:30}])
  assert.ok(!a.walk&&!a.engineOff&&!guest.app.cars[a.id].engineOff)
  host.controls.throttle=1
  await tick(3)
  assert.ok(a.v>1&&b.v===0)
})

test('a seated driver can resist before a second attempt ejects them and takes the running vehicle',{timeout:20000},async t=>{
  const {peers:[host,guest],tick}=await chaosRoom(t,[0,3])
  const a=host.app.me,b=guest.app.me
  guest.app.Online.action('enter')
  await tick()
  b.engineOff=false
  await walkAcross(tick,host)
  await tick(2)
  assert.equal(a.walk.theft?.phase,'pull')
  guest.controls.steal=true
  await tick(5)
  assert.ok(a.walk&&!a.walk.theft&&!b.walk)
  assert.equal(a.steals,0)
  guest.controls.steal=false
  await tick(21)
  assert.equal(a.walk.theft?.phase,'pull')
  assert.ok(!b.walk)
  await tick(5)
  assert.ok(b.walk?.shield>0&&!a.walk&&!a.engineOff)
  assert.equal(a.kind,'pod')
  assert.equal(a.steals,1)
  assert.equal(b.kind,'formula')
  assert.equal(b.boosting,undefined)
  assert.equal(b.engineOff,true)
  assert.equal(guest.app.cars[a.id].engineOff,false)
})

test('capability, hold type and chassis identity are checked before a theft input reaches the simulation',async t=>{
  const {connect,advance,engine}=await setup(t)
  const host=await connect(),guest=await connect()
  const caps={maxPlayers:4,series:'chaos',chaos:true,karts:true,extras:true,foot:true,stunts:true,theft:true,combat:true,police:true,helicopter:true,football:true,motors:true,drift:true,tuner:'supra'}
  host.send({...caps,type:'create',noAI:true})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',code,theft:false})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({...caps,type:'join',code})
  await host.read('room')
  await guest.read('room')
  host.send({type:'start'})
  await host.read('state')
  const input={type:'input',throttle:0,turn:0,seq:1,steal:true,vehicleId:1}
  host.send({...input,target:0,age:9})
  for(const invalid of [{steal:1},{vehicleId:2},{vehicleId:.3},{vehicleId:null}]){
    host.send({...input,...invalid,seq:2})
    assert.match((await host.read('error')).message,/Invalid/)
  }
  advance(100)
  assert.equal(engine.inputs[0].steal,true)
  assert.equal(engine.inputs[0].vehicleId,1)
  assert.equal(engine.inputs[0].target,undefined)
  assert.equal(engine.inputs[0].age,undefined)
})

test('a hot-wired tuner carries its actual model to the new driver on every compact client',{timeout:20000},async t=>{
  const {peers,tick}=await chaosRoom(t,[3,8],{tuners:['viper']})
  const [host,guest]=peers
  assert.equal(guest.app.me.tunerModel,'viper')
  await walkAcross(tick,host)
  await tick(42)
  for(const p of peers){
    const owner=p.app.cars[host.app.me.id],former=p.app.cars[guest.app.me.id]
    assert.equal(owner.kind,'tuner')
    assert.equal(owner.tunerModel,'viper')
    assert.equal(owner.podModel,null)
    assert.equal(former.kind,'pod')
    assert.equal(former.tunerModel,null)
    assert.equal(former.podModel,'vector')
  }
})
