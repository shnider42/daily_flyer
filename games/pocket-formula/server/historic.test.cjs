'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setup,gameClient,chaosRoom}=require('./room-fixture.cjs')
const Roster=require('../public/roster.js')
const session=i=>String(i).repeat(64)

for(const series of ['stock','chaos']){
  test(series+' lobby shares historic liveries through the rolling grid or a players-only heat',{timeout:20000},async t=>{
    const {connect,advance}=await setup(t,true)
    const chaos=series==='chaos'
    const peers=[],all=type=>Promise.all(peers.map(p=>p.receive(type)))
    const models=Roster.legends.slice(0,4)
    for(const [i,model] of models.entries()){
      const options={series,track:'talladega',gridSize:chaos?12:33,laps:3,level:'medium',
        drivers:[chaos?1:i],compounds:['medium'],legends:[model.id],noAI:chaos}
      // Opening the invite from another series keeps the saved stock paint.
      if(i===1)Object.assign(options,{series:'formula',gridSize:22,drivers:[3],
        stockDriver:21,stockTire:'hard',chaosDriver:0,chaosTire:'hard'})
      const peer=gameClient(await connect(),options)
      peer.open(peers[0]?.$('invite').textContent)
      peers.push(peer)
      await all('room')
    }
    const [host,guest]=peers
    if(chaos){
      assert.equal(guest.$('roomLegendChoice').hidden,true)
      const ride=guest.$('chaosPick')
      ride.value='1';ride.onchange()
      await all('room')
    }
    for(const [i,p] of peers.entries()){
      assert.equal(p.$('roomLegendChoice').hidden,false)
      assert.equal(p.$('roomLegend').value,models[i].id)
      assert.ok(p.$('seats').textContent.includes(models[1].name))
      assert.ok(p.$('seats').textContent.includes(models[1].model))
    }
    // Two friends can bring the same paint. Their lobby numbers still
    // identify different seats and the first driver's number stays put.
    const duplicate=guest.$('roomLegend')
    duplicate.value=models[0].id;duplicate.onchange()
    await all('room')
    assert.equal(host.$('yourSeat').textContent,'You #'+models[0].number)
    assert.notEqual(host.$('yourSeat').textContent,guest.$('yourSeat').textContent)
    assert.equal(guest.$('seats').textContent,host.$('seats').textContent)
    duplicate.value=models[1].id;duplicate.onchange()
    await all('room')
    const pick=host.$('roomLegend')
    pick.value='';pick.onchange()
    models[0]=Roster.legend('stewart')
    pick.value=models[0].id;pick.onchange()
    await all('room')
    assert.equal(pick.value,models[0].id,'a pending choice survives an older reply')
    await all('room')
    host.$('launch').onclick()
    await all('state')
    for(let i=0;i<4;i++){
      await Promise.all(peers.map(p=>p.input()))
      advance(200)
      await all('state')
      for(const p of peers.slice(1))assert.deepEqual(p.snapshot,host.snapshot)
    }
    for(const [i,p] of peers.entries()){
      const field=p.app.cars
      assert.equal(field.length,chaos?4:33)
      assert.equal(new Set(field.map(c=>c.number)).size,field.length)
      assert.equal(p.app.me.compound,i===1?'hard':'medium')
      assert.equal(p.app.me.livery,models[i].livery)
      assert.deepEqual(field.slice(-4).reverse().map(c=>[c.number,c.livery,c.color]),
        models.map(m=>[m.number,m.livery,m.color]))
    }
  })
}

test('only known historic IDs are accepted and choices stay with seats after departures and reconnects',{timeout:10000},async t=>{
  const {connect,engine}=await setup(t)
  const caps={maxPlayers:4,series:'stock',stock:true,track:'talladega'}
  const host=await connect(),guest=await connect(),third=await connect()
  const [a,b]=Roster.legends
  host.send({...caps,type:'create',session:session(1),legend:'no-such-car'})
  assert.match((await host.read('error')).message,/livery/)
  host.send({...caps,type:'create',session:session(1),legend:a.id})
  const {code}=await host.read('room')
  const join={...caps,type:'join',code,session:session(2)}
  guest.send(join)
  assert.match((await guest.read('error')).message,/Reload/)
  for(const bad of [[b.id],b.livery,null]){
    guest.send({...join,legend:bad})
    assert.match((await guest.read('error')).message,/livery/)
  }
  guest.send({...join,legend:b.id})
  await Promise.all([host.read('room'),guest.read('room')])
  third.send({...join,session:session(3),legend:''})
  await Promise.all([host.read('room'),guest.read('room'),third.read('room')])
  guest.send({type:'leave'})
  assert.deepEqual((await host.read('room')).legends,[a.id,''])
  assert.equal((await third.read('room')).slot,1)
  third.send({type:'legend',legend:'fake'})
  assert.match((await third.read('error')).message,/livery/)
  third.send({type:'legend',legend:b.id,slot:0})
  for(const p of [host,third])assert.deepEqual((await p.read('room')).legends,[a.id,b.id])
  host.send({type:'start'})
  await Promise.all([host.read('state'),third.read('state')])
  third.send({type:'legend',legend:''})
  third.send({type:'ping'})
  await third.read('pong')
  assert.deepEqual(engine.options.legends,[a.id,b.id],'a late lobby pick cannot change the live grid')
  third.ws.close()
  await host.read('presence')
  const back=await connect()
  back.send({type:'resume',session:session(3),code})
  const resumed=await back.read('room')
  assert.equal(resumed.slot,1)
  assert.deepEqual(resumed.legends,[a.id,b.id])
})

test('a historic stock car keeps its paint and number after hot-wiring on compact clients',{timeout:20000},async t=>{
  const model=Roster.legend('petty')
  const {peers,tick}=await chaosRoom(t,[3,1],{legends:[model.id]})
  const [host,guest]=peers
  assert.equal(guest.app.me.livery,model.livery)
  for(const [walkX,walkY,n] of [[0,.9,3],[-.8,0,5],[0,-.9,3],[0,0,15]]){
    Object.assign(host.controls,{walkX,walkY})
    await tick(n)
  }
  host.controls.steal=true
  await tick(37)
  for(const p of peers){
    const car=p.app.cars[host.app.me.id]
    assert.equal(car.kind,'stock')
    assert.equal(car.livery,model.livery)
    assert.equal(car.number,model.number)
    assert.equal(car.color,model.color)
    assert.equal(p.app.cars[guest.app.me.id].kind,'pod')
  }
})
