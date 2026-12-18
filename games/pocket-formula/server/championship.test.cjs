'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup}=require('./room-fixture.cjs')

test('a championship follows each private seat across reconnects, with one code and no points for a DNF', {timeout:10000}, async t=>{
  const circuits=[]
  const {connect,advance}=await setup(t,options=>{
    circuits.push(options.track)
    let finished=false
    assert.equal(options.rules,'competitive')
    assert.equal(options.level,'medium')
    assert.equal(options.activities,false)
    assert.equal(options.footStart,false)
    return {snapshot:()=>({cars:[{place:2,finished,d:{out:null}},{place:1,finished,d:{out:circuits.length===2?'Engine':null}}]}),
      step(){finished=true},ended:()=>finished}
  })
  const host=await connect(),guest=await connect(),seat='7'.repeat(64)
  const base={maxPlayers:4,foot:true,karts:true,extras:true,stunts:true,worlds:true,meeting:true,series:'bike',singleClass:true}
  host.send({...base,type:'create',session:'8'.repeat(64),event:'championship',footStart:true,
    noAI:true,level:'hardcore',track:'mugello'})
  const {code,cup}=await host.read('room')
  assert.deepEqual(cup.calendar,['mugello','suzuka','spa'])
  guest.send({...base,type:'join',code,session:seat})
  await host.read('room');await guest.read('room')
  let rival=guest
  for(const [index,points] of [[25,18],[25,36],[50,54]].entries()){
    host.send({type:'start'})
    await host.read('state');await rival.read('state')
    advance(100)
    assert.equal((await host.read('state')).ended,true)
    assert.equal((await rival.read('state')).ended,true)
    const next=await host.read('room')
    assert.equal(next.code,code)
    assert.deepEqual(next.cup.points,points)
    assert.equal(next.cup.stage,index+1)
    assert.equal(next.track,cup.calendar[(index+1)%3])
    assert.deepEqual((await rival.read('room')).cup,next.cup)
    if(index===0){
      rival=await connect()
      rival.send({type:'resume',session:seat,code})
      assert.deepEqual((await host.read('room')).cup,next.cup)
      assert.deepEqual((await rival.read('room')).cup,next.cup)
    }
  }
  assert.deepEqual(circuits,cup.calendar)
  host.send({type:'setup',event:'endurance',track:'indy',level:'basic',gridSize:6,laps:1,noAI:true})
  const reset=await host.read('room')
  assert.equal(reset.code,code)
  assert.equal(reset.cup,undefined)
  assert.equal(reset.laps,3)
})
