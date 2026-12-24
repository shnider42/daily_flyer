'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup}=require('./room-fixture.cjs')

const flags={maxPlayers:4,foot:true,karts:true,extras:true,stunts:true,compact:true,worlds:true,
  singleClass:true,stock:true,chaos:true,theft:true,combat:true,police:true,helicopter:true,football:true,motors:true,drift:true,tuner:'supra',nord:true,indy:true,sonoma:true}
const session=id=>String(id).repeat(64)

for(const [series,track] of [['chariot','mugello'],['stock','lemans'],['formula','foundry'],['bike','isleman'],
  ['pod','canyon'],['chaos','lemans'],['prototype','endurance'],['atv','mesa'],['rally','forest'],['tuner','suzuka']]){
  test(series+' can host '+track+' and keep seat choices through course changes and reconnects',{timeout:15000},async t=>{
    const {connect}=await setup(t,true)
    const pods=series==='pod'||series==='chaos'
    const tuners=series==='tuner'||series==='chaos'
    const host=await connect(),guest=await connect()
    const opts={...flags,series,track,driver:series==='chaos'?3:null}
    host.send({...opts,type:'create',session:session(1),pod:'dart'})
    const {code}=await host.read('room')
    const legacy=await connect()
    legacy.send({...opts,worlds:false,type:'join',code,session:session(3)})
    assert.match((await legacy.read('error')).message,/Reload/)
    if(tuners){
      legacy.send({...opts,tuner:undefined,type:'join',code,session:session(3)})
      assert.match((await legacy.read('error')).message,/Reload/)
    }
    if(series==='rally'||tuners){
      legacy.send({...opts,drift:false,type:'join',code,session:session(3)})
      assert.match((await legacy.read('error')).message,/Reload/)
    }
    guest.send({...opts,type:'join',code,session:session(2),pod:'hammer',tuner:'viper'})
    async function both(){
      const a=await host.read('room'),b=await guest.read('room')
      assert.equal(a.code,code)
      assert.equal(a.series,series)
      assert.equal(a.worlds,true)
      assert.deepEqual({...a,slot:1},b)
      assert.doesNotMatch(JSON.stringify(a),/[a-f0-9]{64}/i)
      return a
    }
    const initial=await both()
    assert.equal(initial.track,track)
    assert.equal(initial.motors,true)
    if(tuners){
      assert.deepEqual(initial.tuners,['supra','viper'])
      guest.send({type:'tuner',slot:0,tuner:'evo'})
      assert.deepEqual((await both()).tuners,['supra','evo'])
    }
    if(pods){
      assert.deepEqual(initial.pods,['dart','hammer'])
      guest.send({type:'pod',slot:0,pod:'tempest'})
      assert.deepEqual((await both()).pods,['dart','tempest'])
    }
    host.send({type:'setup',track:track==='canyon'?'foundry':'canyon',laps:1,level:'medium',noAI:true})
    const edited=await both()
    assert.notEqual(edited.track,track)
    host.send({type:'setup',track,laps:1,level:'medium',noAI:false})
    const race=await both()
    assert.equal(race.track,track)
    if(tuners)assert.deepEqual(race.tuners,['supra','evo'])
    if(pods)assert.deepEqual(race.pods,['dart','tempest'])
    host.send({type:'start'})
    const first=await host.read('state')
    assert.deepEqual(await guest.read('state'),first)
    const cars=first.state.cars
    assert.equal(cars.length,race.gridSize)
    if(tuners){
      if(!pods){
        assert.equal(cars.at(-1).tunerModel,'supra')
        assert.equal(cars.at(-2).tunerModel,'evo')
      }
      guest.send({type:'tuner',tuner:'integra'})
    }
    if(pods){
      assert.equal(cars.at(-1).podModel,'dart')
      assert.equal(cars.at(-2).podModel,'tempest')
      guest.send({type:'pod',pod:'vector'})
    }
    const replacement=await connect()
    replacement.send({type:'resume',session:session(2),code})
    const resumed=await replacement.read('room')
    assert.equal(resumed.slot,1)
    assert.equal(resumed.track,track)
    assert.deepEqual(resumed.pods,race.pods)
    assert.deepEqual(resumed.tuners,race.tuners)
    assert.deepEqual((await replacement.read('state')).state.cars,cars)
  })
}

test('unknown models are rejected and leaving the lobby compacts model and driver slots together',async t=>{
  const {connect}=await setup(t,true)
  const opts={...flags,series:'pod',track:'canyon'}
  const host=await connect(),peer=await connect()
  host.send({...opts,type:'create',driver:1,session:session(1),pod:'dart'})
  const {code}=await host.read('room')
  peer.send({...opts,type:'join',code,driver:2,session:session(2),pod:'hammer'})
  await host.read('room')
  await peer.read('room')
  const last=await connect()
  last.send({...opts,type:'join',code,driver:3,session:session(3),pod:'tempest'})
  await host.read('room')
  await peer.read('room')
  await last.read('room')
  peer.send({type:'leave'})
  const lobby=await host.read('room')
  assert.equal((await last.read('room')).slot,1)
  assert.deepEqual(lobby.pods,['dart','tempest'])
  assert.deepEqual(lobby.drivers,[1,3])
  last.send({type:'pod',pod:'not-a-pod'})
  assert.match((await last.read('error')).message,/Unknown pod/)
})
