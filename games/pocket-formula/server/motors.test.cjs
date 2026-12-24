'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient,chaosRoom}=require('./room-fixture.cjs')

for(const [series,track,noAI] of [['prototype','endurance',false],['rally','forest',true],['atv','mesa',false],['tuner','suzuka',false]]){
  test(series+' at '+track+' keeps four separate gearboxes and tire choices',{timeout:20000},async t=>{
    const {connect,advance}=await setup(t,true)
    const players=[],all=type=>Promise.all(players.map(p=>p.receive(type)))
    for(const [i,mode] of ['clutch','sequential','auto','clutch'].entries()){
      const options={series,track,noAI,gridSize:22,laps:1,level:'medium',drivers:[i],compounds:['soft']}
      if(i)Object.assign(options,{series:'stock',gridSize:33,drivers:[30],[series+'Driver']:i,[series+'Tire']:'hard'})
      const p=gameClient(await connect(),options)
      Object.assign(p.controls,{transmission:mode,throttle:.62,clutch:i===0})
      p.open(players[0]?.$('invite').textContent)
      players.push(p)
      await all('room')
    }
    const [host,seq,auto,miss]=players
    host.$('launch').onclick()
    await all('state')
    const tick=async ms=>{
      await Promise.all(players.map(p=>p.input()))
      advance(ms)
      await all('state')
      for(const p of players)assert.deepEqual(p.snapshot,host.snapshot)
    }
    await tick(100)
    assert.equal(host.app.track,track)
    assert.equal(host.app.cars.length,noAI?4:22)
    assert.ok(host.app.cars.every(c=>c.kind===series))
    assert.equal(host.app.me.compound,'soft')
    assert.equal(auto.app.me.compound,'hard')
    assert.equal(host.app.me.trans.mode,'clutch')
    assert.equal(host.app.me.trans.clutch,true)
    assert.equal(seq.app.me.trans.mode,'sequential')
    assert.equal(miss.app.me.trans.clutch,false)
    assert.ok(!auto.app.me.trans)
    await tick(100)
    const change=host.snapshot.rows.at(-1)[9].trans
    assert.ok(change.rev>0&&change.mode===undefined)
    assert.equal(host.app.me.trans.mode,'clutch')
    for(let i=0;i<40&&host.snapshot.count>.15;i++)await tick(200)
    for(const p of players)Object.assign(p.controls,{clutch:false,throttle:1})
    await tick(200)
    await tick(200)
    for(const p of [host,seq,miss])Object.assign(p.controls,{shiftSeq:1,shift:1,shiftClutch:p===host})
    await tick(80)
    assert.equal(host.app.me.trans.gear,2)
    assert.equal(seq.app.me.trans.gear,2)
    assert.equal(miss.app.me.trans.gear,1)
    assert.match(miss.app.me.trans.message,/missed/i)
    assert.deepEqual(auto.app.cars.at(-1).trans,host.app.me.trans)
    assert.ok(host.app.cars.filter(c=>!c.human).every(c=>!c.trans))
    // Repeating a serial across packets can't change gear twice. Neither
    // an open menu nor an in-race mode switch may hand shifting to auto.
    seq.controls.transmission='auto'
    host.app.sheet='pause'
    await tick(200)
    await tick(200)
    assert.equal(host.app.me.trans.gear,2)
    assert.equal(seq.app.me.trans.gear,2)
    assert.equal(seq.app.me.trans.mode,'sequential')
    for(const p of players)p.app.Online.stop()
  })
}

test('mixed grid clients can race all three additions with a floating pod',async t=>{
  const {peers,tick}=await chaosRoom(t,[5,6,7,3],{footStart:false,track:'forest'})
  for(const p of peers)Object.assign(p.controls,{transmission:'sequential',throttle:1})
  await tick(3)
  assert.deepEqual(peers.map(p=>p.app.me.kind),['prototype','atv','rally','pod'])
  assert.ok(!peers[3].app.me.trans)
  for(const p of peers.slice(0,3))assert.equal(p.app.me.trans.mode,'sequential')
})

test('rooms reject stale clients and forged shifts, then release an idle clutch',async t=>{
  const {connect,advance,engine}=await setup(t)
  const host=await connect(),guest=await connect()
  const caps={series:'formula',track:'mesa',maxPlayers:4,motors:true,worlds:true}
  host.send({...caps,type:'create'})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',code,motors:false})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({...caps,type:'join',code})
  await host.read('room');await guest.read('room')
  host.send({type:'start'})
  await host.read('state');await guest.read('state')
  const frame={type:'input',turn:0,throttle:1,transmission:'clutch',shift:1,shiftSeq:1,shiftClutch:true,clutch:true}
  for(const change of [{transmission:'boost'},{shift:2},{shiftSeq:0},{shiftSeq:1.5},{clutch:'on'}]){
    host.send({...frame,...change})
    assert.match((await host.read('error')).message,/Invalid driver input/)
  }
  for(const choice of [{handbrake:1},{box:'rally'},{service:'yes',box:'hard'},{service:true},{service:true,box:'fake'}]){
    guest.send({...frame,...choice})
    assert.match((await guest.read('error')).message,/Invalid driver input/)
  }
  host.send({...frame,gear:7,rev:1,power:100})
  host.send({type:'ping'})
  await host.read('pong')
  advance(100)
  assert.equal(engine.inputs[0].clutch,true)
  for(const key of ['gear','rev','power'])assert.equal(engine.inputs[0][key],undefined)
  advance(400)
  assert.equal(engine.inputs[0].clutch,false)
  assert.equal(engine.inputs[0].shift,0)
  assert.equal(engine.inputs[0].transmission,'clutch')
})

// Advance the real room, packet encoder, compact frame decoder and HUD.
// Move just the host to a straight section before the first snapshot.
async function straight(t,series,track,place){
  const source=require('./server.cjs').simulationSource()
  const fixture=new Function('module','CircusRace','options',source+
    '\n;const room=onlineRace(options);count=-1;'+place+';return room')
  const {connect,advance}=await setup(t,options=>fixture(undefined,require('../public/chariot/race.js'),options))
  const options={series,track,noAI:true,gridSize:6,laps:3,level:'medium',drivers:[0],compounds:['medium']}
  const host=gameClient(await connect(),options),guest=gameClient(await connect(),{...options,drivers:[2]})
  const all=async type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open();await host.receive('room')
  guest.open(host.$('invite').textContent);await all('room')
  host.$('launch').onclick();await all('state')
  const tick=async(ms=200,override)=>{
    await Promise.all([host.input(override),guest.input()])
    advance(ms)
    await all('state')
    assert.deepEqual(host.snapshot,guest.snapshot)
  }
  return {host,guest,tick,c:host.app.me,mirror:guest.app.cars.at(-1)}
}

test('a Mesa jump takes off and lands on both compact clients',async t=>{
  const {host,c,mirror,tick}=await straight(t,'atv','mesa','Object.assign(me,{s:161,t:0,v:32,yaw:0})')
  host.controls.throttle=1
  await tick(200)
  assert.ok(c.jumpZ>0)
  assert.equal(c.surface,'dirt')
  assert.equal(c.jumpZ,mirror.jumpZ)
  for(let i=0;i<10&&c.jumpZ>0;i++)await tick(100)
  assert.equal(c.jumpZ,0)
  assert.equal(mirror.jumpZ,0)
  assert.equal(mirror.jumpPitch,0)
})

for(const manual of [true,false]){
  test((manual?'drive-in':'planned')+' pit: only the parked driver can confirm service, once',async t=>{
    const {host,guest,c,mirror,tick}=await straight(t,'prototype','endurance',
      manual?'Object.assign(me,{s:L+Pit.open+25,t:Pit.side*9.2,v:15,yaw:.1*Pit.side})':
        'Object.assign(me,{s:L+Pit.entry+5,t:0,v:24,yaw:0})')
    if(!manual)host.app.Online.order={box:'soft',repair:false}
    await tick()
    assert.ok(c.pit)
    assert.equal(!!c.pit.manual,manual)
    assert.equal(c.pit.line,7610)
    assert.ok(Number.isFinite(c.pit.stop))
    const phase=manual?'parked':'service'
    for(let n=0;n<80&&c.pit?.phase!==phase;n++)await tick()
    assert.equal(c.pit?.phase,phase)
    assert.equal(c.v,0)
    assert.deepEqual(c.pit,mirror.pit)
    assert.ok(!c.pit.confirmed&&!c.stops)
    guest.app.Online.order={service:true,box:'soft',repair:true}
    await tick(80)
    assert.equal(c.pit.phase,phase)
    assert.ok(!c.pit.confirmed&&!guest.app.me.order&&!guest.app.Online.order)
    host.app.sheet='pitPlan'
    host.app.Online.order={service:true,box:'hard',repair:true}
    await tick(80)
    assert.equal(c.pit.phase,'service')
    assert.equal(c.pit.confirmed,true)
    assert.equal(c.pit.box,'hard')
    assert.equal(c.pit.repair,true)
    assert.deepEqual(c.pit,mirror.pit)
    assert.equal(host.app.Online.order,null)
    host.app.sheet=null
    await tick(100,{service:true,box:'soft',repair:false})
    assert.equal(c.pit.box,'hard')
    for(let n=0;n<45&&!c.stops;n++)await tick()
    assert.equal(c.stops,1)
    assert.equal(c.compound,'hard')
    assert.equal(mirror.compound,'hard')
  })
}

test('a resumed seat restores its manual mode and serial without replaying the held clutch',async t=>{
  const {connect,advance}=await setup(t,true)
  const host=await connect(),guest=await connect()
  const caps={series:'atv',track:'mesa',maxPlayers:4,motors:true,worlds:true,singleClass:true,
    foot:true,karts:true,extras:true,stunts:true,noAI:true}
  const session='1'.repeat(64)
  host.send({...caps,type:'create',session})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',code,session:'2'.repeat(64)})
  await host.read('room');await guest.read('room')
  host.send({type:'start'})
  await host.read('state');await guest.read('state')
  host.send({type:'input',turn:0,throttle:.65,transmission:'clutch',clutch:true,shift:1,shiftSeq:4})
  host.send({type:'ping'})
  await host.read('pong')
  advance(150)
  const car=packet=>packet.state.cars.at(-1)
  const first=car(await host.read('state'))
  assert.ok(first.trans.clutch)
  assert.equal(first.trans.seq,4)
  const resumed=await connect()
  resumed.send({type:'resume',code,session})
  await resumed.read('room')
  const packet=await resumed.read('state')
  assert.equal(packet.seatTransmission,'clutch')
  assert.deepEqual(car(packet).trans,first.trans)
  advance(150)
  const next=car(await resumed.read('state'))
  assert.equal(next.trans.mode,'clutch')
  assert.equal(next.trans.clutch,false)
  assert.equal(next.trans.seq,4)
})


test('the rally garage can change to rally tires in its own box',async t=>{
  const {host,c,mirror,tick}=await straight(t,'rally','forest',
    'Object.assign(me,{s:L+Pit.open+25,t:Pit.side*9.2,v:15,yaw:.1*Pit.side})')
  assert.equal(c.compound,'medium')
  for(let n=0;n<90&&c.pit?.phase!=='parked';n++)await tick()
  assert.equal(c.pit?.phase,'parked')
  host.app.Online.order={service:true,box:'rally',repair:false}
  await tick()
  assert.equal(c.pit?.box,'rally')
  for(let n=0;n<20&&!c.stops;n++)await tick()
  assert.equal(c.stops,1)
  assert.equal(c.compound,'rally')
  assert.equal(mirror.compound,'rally')
})

test('both compact clients see a rally handbrake slide and its release, isolated from the second seat',async t=>{
  const {host,guest,c,mirror,tick}=await straight(t,'rally','mesa',
    'Object.assign(me,{s:48,t:0,v:23,yaw:0})')
  Object.assign(host.controls,{turn:.64,handbrake:true})
  await tick(180)
  assert.ok(c.handbrake&&mirror.handbrake)
  assert.ok(Math.abs(c.slipAngle)>0)
  assert.equal(c.slipAngle,mirror.slipAngle)
  assert.ok(!guest.app.me.handbrake)
  assert.ok(c.v<23)
  host.app.sheet='pause'
  await tick(90)
  assert.equal(c.handbrake,false)
  assert.equal(mirror.handbrake,false)
  assert.equal(c.slipAngle,mirror.slipAngle)
})

test('Rally compounds follow the selected Chaos chassis, even across garages and a lobby change',async t=>{
  const {connect}=await setup(t,true)
  const config={series:'chaos',track:'forest',drivers:[7],compounds:['rally'],gridSize:12,level:'medium',laps:3}
  const host=gameClient(await connect(),config)
  const guest=gameClient(await connect(),{...config,series:'formula',drivers:[9],compounds:['hard'],chaosDriver:7,chaosTire:'rally'})
  const both=type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await both('room')
  const pick=host.$('chaosPick')
  pick.value='0'
  pick.onchange()
  await both('room')
  host.$('launch').onclick()
  await both('state')
  assert.equal(host.app.me.kind,'formula')
  assert.equal(host.app.me.compound,'medium')
  assert.equal(guest.app.me.kind,'rally')
  assert.equal(guest.app.me.compound,'rally')
})

test('ineligible vehicles cannot equip rally tires in the garage, a ride change, or pit lane',async t=>{
  const {connect}=await setup(t,true)
  const host=await connect(),guest=await connect()
  host.send({type:'create',series:'formula',compound:'rally'})
  assert.match((await host.read('error')).message,/tire/)
  const caps={maxPlayers:4,series:'chaos',stock:true,chaos:true,foot:true,karts:true,extras:true,
    stunts:true,theft:true,combat:true,police:true,helicopter:true,football:true,motors:true,drift:true,tuner:'supra'}
  host.send({...caps,type:'create',noAI:true,driver:7,compound:'rally'})
  const {code}=await host.read('room')
  guest.send({...caps,type:'join',code,driver:5,compound:'rally'})
  assert.match((await guest.read('error')).message,/tire/)
  guest.send({...caps,type:'join',code,driver:3})
  for(const p of [guest,host])await p.read('room')
  host.send({type:'ride',driver:5,compound:'rally'})
  assert.match((await host.read('error')).message,/tire/)
  host.send({type:'start'})
  for(const p of [guest,host])await p.read('state')
  guest.send({type:'input',turn:0,throttle:1,vehicleId:0,box:'rally'})
  assert.match((await guest.read('error')).message,/Invalid/)
})
