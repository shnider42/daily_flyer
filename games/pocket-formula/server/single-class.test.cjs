'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient}=require('./room-fixture.cjs')

for(const series of ['bike','pod'])for(const noAI of [true,false]){
  test(series+' · '+(noAI?'players only':'full field')+' supports four clients and rejects Chaos actions',{timeout:15000},async t=>{
    const {connect,advance}=await setup(t,true)
    const options={series,track:'indy',gridSize:22,laps:1,level:'medium',drivers:[0],compounds:['medium'],noAI}
    const host=gameClient(await connect(),options),clients=[host]
    const receive=type=>Promise.all(clients.map(c=>c.receive(type)))
    host.open()
    await host.receive('room')
    const code=host.$('invite').textContent
    const old=await connect()
    old.send({type:'join',code,maxPlayers:4,series:'formula',foot:true,karts:true,extras:true,stunts:true})
    assert.match((await old.read('error')).message,/Reload/)
    const guest=await connect()
    for(let i=1;i<4;i++){
      const next=gameClient(i===1?guest:await connect(),{...options,series:'stock',drivers:[29],[series+'Driver']:i})
      clients.push(next)
      next.open(code)
      await receive('room')
    }
    assert.ok(host.$('roomSettings').textContent.includes(series==='bike'?'Bikes':'Pods'))
    assert.doesNotMatch(host.$('seats').textContent,/medium/)
    host.$('launch').onclick()
    await receive('state')
    for(const [slot,c] of clients.entries()){
      assert.equal(c.snapshot.cars.length,noAI?4:22)
      assert.ok(c.app.cars.every(v=>v.kind===series&&!v.law&&!v.combat))
      assert.equal(c.app.me.number,c.app.Roster.entrants(series)[slot].number)
      assert.equal(c.$('chaosLobby').hidden,true)
    }
    for(const action of [{steal:true},{fire:true},{weapon:'mine'},{police:true}]){
      guest.send({type:'input',turn:0,throttle:0,...action})
      assert.match((await guest.read('error')).message,/Invalid driver input/)
    }
    host.controls.throttle=1
    host.controls.boost=true
    // Check the launch before the moving driver reaches a parked guest.
    for(let i=0;i<40&&host.snapshot.clock<.7;i++){
      await Promise.all(clients.map(c=>c.input()))
      advance(200)
      await receive('state')
    }
    for(const c of clients){
      assert.equal(c.snapshot.rows.length,noAI?4:22)
      const driver=c.app.cars.at(-1)
      assert.ok(driver.v>6&&driver.energy<1&&driver.boosting)
      assert.ok(c.app.cars.at(-2).energy===1)
      if(series==='pod')assert.equal(driver.rig.engines,3)
      assert.deepEqual(c.snapshot,host.snapshot)
      c.app.Online.stop()
    }
  })
}
