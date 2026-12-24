'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient}=require('./room-fixture.cjs')
const Roster=require('../public/roster.js')

const config={series:'tuner',track:'suzuka',gridSize:22,laps:3,level:'medium',drivers:[null],compounds:['medium']}
const session=i=>String(i).repeat(64)

test('a fully configured invitation fits the race server handshake limit',()=>{
  let packet
  const peer={ws:{send:s=>{packet=JSON.parse(s)}}}
  const options={...config,track:'endurance',series:'prototype',level:'hardcore',laps:10,
    event:'championship',pods:['tempest'],tuners:['integra']}
  for(const series of Roster.seriesIds){
    options[series+'Driver']=series==='chaos'?8:17
    options[series+'Tire']='medium'
  }
  gameClient(peer,options).open('ABC234')
  assert.equal(packet.garages.tuner.driver,17)
  assert.equal(packet.garages.chaos.driver,8)
  assert.equal(packet.tuner,'integra')
  assert.equal(packet.meeting,true)
  const size=Buffer.byteLength(JSON.stringify({...packet,session:session(1),wait:true}))
  assert.ok(size<=1024,'full request is '+size+' bytes')
})

for(const series of ['tuner','chaos']){
  test(series+' lobby switches models per seat and shares the right cars on compact clients',{timeout:20000},async t=>{
    const {connect,advance}=await setup(t,true)
    const peers=[],all=type=>Promise.all(peers.map(p=>p.receive(type)))
    const chaos=series==='chaos'
    const models=['supra','viper','sti','evo']
    for(const [i,model] of models.entries()){
      // The guest opens an invite with another series and tires active.
      const options={...config,series,noAI:chaos,drivers:[chaos?8:i],tuners:[model]}
      if(i===1)Object.assign(options,{series:'stock',gridSize:33,drivers:[30],
        chaosDriver:3,chaosTire:'hard',tunerDriver:15,tunerTire:'hard'})
      const p=gameClient(await connect(),options)
      p.open(peers[0]?.$('invite').textContent)
      peers.push(p)
      await all('room')
    }
    const [host,guest]=peers
    if(chaos){
      assert.equal(guest.$('tunerLobby').hidden,true)
      const select=guest.$('chaosPick')
      select.value='8';select.onchange()
      await all('room')
    }
    for(const [i,p] of peers.entries()){
      assert.equal(p.$('tunerLobby').hidden,false)
      assert.equal(p.$('roomTuner').value,models[i])
      assert.ok(p.$('seats').textContent.includes(Roster.tuner('viper').name))
    }
    const pick=host.$('roomTuner')
    pick.value='rx7';pick.onchange()
    pick.value='s2000';pick.onchange()
    await all('room')
    assert.equal(pick.value,'s2000','do not overwrite a pending pick with the previous ack')
    await all('room')
    models[0]='s2000'
    host.$('launch').onclick()
    await all('state')
    for(const p of peers)Object.assign(p.controls,{throttle:1,transmission:'sequential'})
    for(let i=0;i<38;i++){
      await Promise.all(peers.map(p=>p.input()))
      advance(200)
      await all('state')
      for(const p of peers.slice(1))assert.deepEqual(p.snapshot,host.snapshot)
    }
    for(const [i,p] of peers.entries()){
      assert.equal(p.app.me.tunerModel,models[i])
      assert.equal(p.app.me.trans.gears,Roster.tuner(models[i]).gears.length)
      assert.equal(p.app.me.compound,i===1?'hard':'medium')
      assert.ok(p.app.me.v>0)
      assert.deepEqual(p.app.cars.slice(-4).reverse().map(c=>c.tunerModel),models)
      assert.equal(p.app.cars.length,chaos?4:22)
      if(!chaos)assert.equal(new Set(p.app.cars.map(c=>c.tunerModel)).size,8)
    }
  })
}

test('the server denies unknown models and compacts both model lists after a Chaos seat leaves',async t=>{
  const {connect}=await setup(t,true)
  const opts={maxPlayers:4,series:'chaos',chaos:true,foot:true,karts:true,extras:true,stunts:true,
    theft:true,combat:true,police:true,helicopter:true,football:true,motors:true,drift:true,driver:8}
  const host=await connect(),guest=await connect(),third=await connect()
  host.send({...opts,type:'create',session:session(1),tuner:'dart'})
  assert.match((await host.read('error')).message,/Unknown tuner/)
  host.send({...opts,type:'create',session:session(1),tuner:'supra'})
  const {code}=await host.read('room')
  guest.send({...opts,type:'join',code,session:session(2),tuner:['sti']})
  assert.match((await guest.read('error')).message,/Unknown tuner/)
  guest.send({...opts,type:'join',code,session:session(2),tuner:'sti',pod:'dart'})
  await Promise.all([host.read('room'),guest.read('room')])
  third.send({...opts,type:'join',code,session:session(3),tuner:'z32',pod:'hammer'})
  await Promise.all([host.read('room'),guest.read('room'),third.read('room')])
  guest.send({type:'leave'})
  const lobby=await host.read('room')
  assert.equal((await third.read('room')).slot,1)
  assert.deepEqual(lobby.tuners,['supra','z32'])
  assert.deepEqual(lobby.pods,['vector','hammer'])
  third.send({type:'tuner',tuner:'nope'})
  assert.match((await third.read('error')).message,/Unknown tuner/)
})
