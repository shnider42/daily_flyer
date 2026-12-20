'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient}=require('./room-fixture.cjs')
const {simulationSource}=require('./server.cjs')
const CircusRace=require('../public/chariot/race.js')

const options={series:'bike',track:'mugello',level:'medium',laps:1,gridSize:12,noAI:true}
const limit={timeout:10000}
// Skip the start lights. The guest arrives on the straight at speed.
// All lean, traction loss and recovery come from ordinary network inputs.
const fixture=new Function('module','CircusRace','options',simulationSource()+`
  const race=onlineRace(options)
  count=-1
  Object.assign(cars[0],{s:100,t:0,v:50})
  Object.assign(cars[1],{s:260,t:0,v:18})
  return race
`)
const room=t=>setup(t,opts=>fixture(undefined,CircusRace,opts))

test('compact bike clients see the same front wash, rider slide and automatic remount',limit,async t=>{
  const {connect,advance}=await room(t)
  const peer=async driver=>gameClient(await connect(),{...options,drivers:[driver],compounds:['medium']})
  const host=await peer(0),guest=await peer(1)
  const receive=type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await receive('room')
  host.$('launch').onclick()
  await receive('state')
  assert.equal(host.snapshot.cars.length,2)
  assert.equal(host.app.me.id,1)
  assert.equal(guest.app.me.id,0)
  async function frame(){
    await Promise.all([host.input(),guest.input()])
    advance(100)
    await receive('state')
    assert.equal(host.snapshot.rows.length,2)
    assert.deepEqual(host.snapshot,guest.snapshot)
    assert.deepEqual(host.app.cars[0].moto,guest.app.me.moto)
    assert.deepEqual(guest.app.cars[1].moto,host.app.me.moto)
    assert.ok(!host.app.me.moto?.risk&&!host.app.me.moto?.crash)
    return guest.app.me
  }
  Object.assign(guest.controls,{turn:1,throttle:-1})
  await frame()
  const warning=(await frame()).moto
  assert.ok(warning.front>.2&&warning.risk>.5&&!warning.crash)
  for(let i=0;i<6&&!guest.app.me.moto?.crash;i++)await frame()
  assert.equal(guest.app.me.moto.crash,'low')
  Object.assign(guest.controls,{turn:0,throttle:1})
  const first=guest.app.me.s
  for(let i=0;i<4;i++)await frame()
  const bike=guest.app.me
  assert.ok(bike.s>first&&bike.sliding&&bike.hazard)
  assert.ok(bike.moto.down>.9&&bike.moto.rider)
  const rider=bike.moto.rider
  assert.ok(Math.hypot(bike.s-rider.s,bike.t-rider.t)>.2)
  assert.ok(!bike.walk&&!bike.d.out)
  for(let i=0;i<60&&bike.moto?.crash;i++)await frame()
  assert.ok(!bike.sliding&&!bike.moto?.crash&&!bike.moto?.rider)
  assert.ok(!host.app.cars[0].moto?.rider)
  const stopped=bike.s
  for(let i=0;i<6;i++)await frame()
  assert.ok(bike.v>5&&bike.s>stopped)
  assert.equal(host.app.cars[0].v,bike.v)
  for(const client of [host,guest])client.app.Online.stop()
})

test('a mid-slide reconnect restores the same rider and bike instead of restarting the fall',limit,async t=>{
  const {connect,advance}=await room(t)
  const caps={...options,worlds:true,stunts:true,foot:true,karts:true,extras:true,
    singleClass:true,maxPlayers:4,compact:true}
  const host=await connect(),guest=await connect(),session='b'.repeat(64)
  host.send({...caps,type:'create',session:'a'.repeat(64)})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',session,code})
  await Promise.all([host.read('room'),guest.read('room')])
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
  let pose
  for(let i=0;i<4;i++){
    guest.send({type:'input',throttle:-1,turn:-1})
    guest.send({type:'ping'})
    await guest.read('pong')
    advance(200)
    const packet=await host.read('state')
    assert.deepEqual(await guest.read('state'),packet)
    pose=packet.state.rows[0][9].moto
  }
  assert.equal(pose.crash,'low')
  assert.ok(pose.rider&&pose.side===-1)
  guest.ws.close()
  assert.deepEqual((await host.read('presence')).away,[1])
  const back=await connect()
  back.send({type:'resume',session,code})
  assert.deepEqual((await host.read('presence')).away,[])
  assert.equal((await back.read('room')).slot,1)
  const baseline=(await back.read('state')).state.cars[0]
  assert.deepEqual(baseline.moto,pose)
  advance(100)
  const progress=(await host.read('state')).state.rows[0][9].moto
  assert.deepEqual((await back.read('state')).state.cars[0].moto,progress)
  assert.ok(progress.age>pose.age&&progress.rider.s>pose.rider.s)
})
