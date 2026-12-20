'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient}=require('./room-fixture.cjs')
const {simulationSource}=require('./server.cjs')
const CircusRace=require('../public/chariot/race.js')

const caps={track:'spruce',series:'rally',motors:true,drift:true,worlds:true,stages:true,meeting:true,
  foot:true,karts:true,extras:true,stunts:true,maxPlayers:4,singleClass:true,gridSize:12}
const seat=n=>String(n).padStart(64,'0')
const circuit={type:'setup',track:'forest',laps:5,level:'basic',footStart:true,noAI:false,
  rules:'casual',event:'standard',activities:true}
const limit={timeout:10000}

test('a Rally room can switch between stages and circuits, but every seat needs stage support',limit,async t=>{
  const {connect}=await setup(t)
  const host=await connect(),guest=await connect()
  const request={type:'create',...caps,session:seat(1)}
  for(const extra of [{series:'formula'},{stages:false},{meeting:false}]){
    host.send({...request,...extra})
    assert.match((await host.read('error')).message,/Rally|Reload/)
  }
  host.send({...request,track:'forest',event:'championship'})
  const {code,cup}=await host.read('room')
  assert.ok(cup)
  guest.send({type:'join',...caps,code,stages:false,session:seat(2)})
  await guest.read('room')
  assert.ok(!(await host.read('room')).stages)
  host.send({...circuit,track:'spruce'})
  assert.match((await host.read('error')).message,/reload/)
  guest.send({type:'leave'})
  assert.ok((await host.read('room')).stages)
  for(const track of ['spruce','arroyo','fjord']){
    host.send({...circuit,track,event:'championship'})
    const room=await host.read('room')
    assert.equal(room.track,track)
    assert.equal(room.cup,undefined)
    assert.equal(room.event,'standard')
    assert.equal(room.rules,'competitive')
    assert.equal(room.activities,false)
    assert.equal(room.footStart,false)
    assert.equal(room.level,'medium')
    assert.equal(room.laps,1)
    assert.equal(room.noAI,true)
    assert.equal(room.gridSize,1)
    assert.equal(room.configuredGridSize,12)
  }
  host.send({type:'start'})
  assert.match((await host.read('error')).message,/one more driver/)
  const old=await connect()
  old.send({type:'join',...caps,code,stages:false,session:seat(3)})
  assert.match((await old.read('error')).message,/Reload/)
  host.send(circuit)
  const normal=await host.read('room')
  assert.equal(normal.gridSize,12)
  for(const [key,value] of Object.entries(circuit))if(key!=='type')assert.equal(normal[key],value)
})

test('four compact clients share a start, keep individual tires and gearboxes, and never order pit service',limit,async t=>{
  const {connect,advance}=await setup(t,true)
  const clients=[]
  const all=type=>Promise.all(clients.map(p=>p.receive(type)))
  for(const [i,transmission] of ['clutch','sequential','auto','auto'].entries()){
    const options={series:'rally',track:'arroyo',event:'endurance',level:'hardcore',footStart:true,
      drivers:[i],compounds:['rally'],gridSize:12,laps:5}
    if(i)Object.assign(options,{series:'formula',track:'spa',rallyDriver:i,rallyTire:'soft',compounds:['medium']})
    const client=gameClient(await connect(),options)
    Object.assign(client.controls,{transmission,throttle:1})
    client.open(clients[0]?.$('invite').textContent)
    clients.push(client)
    await all('room')
  }
  const [host,guest]=clients
  assert.match(host.$('roomSettings').textContent,/Timed rally stage/)
  const tire=guest.$('roomTire')
  assert.equal(tire.value,'soft')
  tire.value='hard'
  tire.onchange()
  await all('room')
  assert.equal(tire.value,'hard')
  host.$('launch').onclick()
  await all('state')
  assert.equal(host.app.cars.length,4)
  assert.ok(host.app.cars.every(c=>c.s===0&&!c.walk&&c.kind==='rally'))
  assert.equal(host.app.me.compound,'rally')
  assert.equal(guest.app.me.compound,'hard')
  guest.app.Online.order={box:'rally'}
  assert.equal(guest.app.Online.order,null)
  for(let i=0;i<45&&host.snapshot.clock<1;i++){
    await Promise.all(clients.map(c=>c.input()))
    advance(200)
    await all('state')
    for(const other of clients.slice(1))assert.deepEqual(other.snapshot,host.snapshot)
  }
  assert.equal(host.app.me.trans.mode,'clutch')
  assert.equal(guest.app.me.trans.mode,'sequential')
  for(const c of clients){
    assert.ok(c.app.me.s>0&&!c.app.me.d.out&&!c.app.me.pit)
    c.app.Online.stop()
  }
})

test('the server owns splits, reconnects the same crew and waits for the last finish',limit,async t=>{
  // Skip the distance between timing lines, but let the live physics cross
  // each one. This exercises compact deltas, a fresh baseline and the final.
  const fixture=new Function('module','CircusRace','options',simulationSource()+`
    const simulation=onlineRace(options)
    count=-1
    function approach(slot,index){
      Object.assign(cars.at(-1-slot),{s:index*L/3-1,t:0,v:22,u:0,yaw:0})
    }
    return {simulation,approach}
  `)
  let approach
  const {connect,advance}=await setup(t,options=>{
    const room=fixture(undefined,CircusRace,options)
    approach=room.approach
    return room.simulation
  })
  const host=await connect(),guest=await connect()
  host.send({...caps,type:'create',session:seat(1),compact:true})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',code,session:seat(2),compact:true})
  await host.read('room')
  await guest.read('room')
  host.send({type:'start'})
  await host.read('state')
  await guest.read('state')
  const input={type:'input',turn:0,throttle:1}
  for(const forged of [{box:'rally'},{action:'exit',actionSeq:1},{action:'commentator',actionSeq:1}]){
    guest.send({...input,...forged})
    assert.match((await guest.read('error')).message,/Invalid driver input/)
  }
  guest.send({...input,transmission:'sequential',stageSplits:[1,2,3],finished:true})
  guest.send({type:'ping'})
  await guest.read('pong')
  approach(1,1)
  advance(100)
  const first=await host.read('state')
  assert.deepEqual(await guest.read('state'),first)
  const splits=first.state.rows[0][9].stageSplits
  assert.ok(splits.length===1&&splits[0]>1)
  guest.ws.close()
  assert.deepEqual((await host.read('presence')).away,[1])
  const resumed=await connect()
  resumed.send({type:'resume',code,session:seat(2)})
  assert.deepEqual((await host.read('presence')).away,[])
  const room=await resumed.read('room')
  assert.ok(room.stages&&room.slot===1&&room.phase==='race')
  const snapshot=await resumed.read('state')
  assert.deepEqual(snapshot.state.cars[0].stageSplits,splits)
  assert.equal(snapshot.seatTransmission,'sequential')
  for(let i=1;i<=3;i++){
    approach(0,i)
    if(i===2)approach(1,i)
    advance(100)
    const packet=await host.read('state')
    await resumed.read('state')
    assert.equal(packet.ended,false)
    assert.equal(packet.state.rows[1][9].stageSplits.length,i)
  }
  approach(1,3)
  advance(100)
  const final=await host.read('state')
  assert.deepEqual(await resumed.read('state'),final)
  assert.ok(final.ended)
  assert.deepEqual(final.state.cars.map(c=>c.place),[2,1])
  for(const c of final.state.cars){
    assert.ok(c.finished&&!c.d.out)
    assert.equal(c.finishTime,c.stageSplits[2]/1000)
  }
  assert.equal((await host.read('room')).phase,'lobby')
  assert.equal((await resumed.read('room')).slot,1)
  const tire={type:'stageTire',track:'spruce',slot:0}
  resumed.send({...tire,compound:'invalid'})
  assert.match((await resumed.read('error')).message,/tire/)
  resumed.send({...tire,compound:'soft'})
  assert.deepEqual((await host.read('room')).compounds,['rally','soft'])
  await resumed.read('room')
  host.send({...circuit,track:'fjord'})
  await host.read('room')
  await resumed.read('room')
  host.send({type:'start'})
  const next=await resumed.read('state')
  assert.equal(next.round,2)
  assert.equal(next.state.cars[0].compound,'soft')
  for(const c of next.state.cars)assert.deepEqual(c.stageSplits,[])
})
