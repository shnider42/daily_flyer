'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { WebSocket } = require('ws')
const { createRaceServer, raceFactory } = require('./server.cjs')

const origin='http://localhost:8080'
async function setup(t,real=false) {
  let time=0
  const engine={frames:0,end:false}
  function factory(options) {
    engine.options=options
    return {
      step(dt,inputs){
        assert.equal(dt,1/90)
        engine.frames++
        engine.inputs=inputs
      },
      snapshot:()=>({frames:engine.frames,inputs:engine.inputs}),
      ended:()=>engine.end
    }
  }
  const simulation=typeof real==='function'?real:real?raceFactory():factory
  const app=createRaceServer({factory:simulation,now:()=>time,manual:true})
  app.http.listen(0,'127.0.0.1')
  await once(app.http,'listening')
  t.after(()=>app.close())
  const base='127.0.0.1:'+app.http.address().port
  async function connect(site=origin,path='/ws') {
    const ws=new WebSocket('ws://'+base+path,{origin:site})
    const queue=[],waiting=[]
    ws.on('message',raw=>{
      const message=JSON.parse(raw)
      if(waiting.length)waiting.shift()(message)
      else queue.push(message)
    })
    const closed=once(ws,'close').catch(()=>[])
    await once(ws,'open')
    return {
      ws,closed,
      send:msg=>ws.send(JSON.stringify({wire:2,...msg})),
      async read(type) {
        const msg=queue.length?queue.shift():await new Promise(resolve=>waiting.push(resolve))
        assert.equal(msg.type,type,JSON.stringify(msg))
        return msg
      }
    }
  }
  return {base,connect,engine,advance(ms){time+=ms;app.tick()},heartbeat:app.heartbeat}
}

test('health is readable during startup, websocket origin and path are checked',{timeout:4000},async t=>{
  const {base,connect}=await setup(t)
  const health=await fetch('http://'+base+'/health',{headers:{Origin:origin}})
  assert.equal(health.headers.get('access-control-allow-origin'),origin)
  assert.equal((await health.json()).ok,true)
  await assert.rejects(connect('https://dfe-pocket-formula.onrender.com.example.org'),/403/)
  await assert.rejects(connect(origin,'/unrelated'),/403/)
  await connect('https://dfe-pocket-formula.onrender.com','/')
})

test('an old six-slot client is prompted to reload before joining a larger grid',{timeout:4000},async t=>{
  const {connect}=await setup(t)
  const old=await connect()
  old.ws.send(JSON.stringify({type:'create',driver:1}))
  assert.match((await old.read('error')).message,/Reload/)
  const host=await connect()
  host.send({type:'create'})
  const room=await host.read('room')
  old.ws.send(JSON.stringify({type:'join',code:room.code}))
  assert.match((await old.read('error')).message,/Reload/)
})

test('host owns settings, guest can be replaced, empty seats and unknown codes cannot start',{timeout:4000},async t=>{
  const {connect}=await setup(t)
  const host=await connect(),guest=await connect(),extra=await connect()
  for(const bad of [{laps:9},{track:'oval'},{level:1},{driver:22},{compound:'wet'}]){
    host.send({type:'create',...bad})
    await host.read('error')
  }
  host.send({type:'create',laps:3,level:'basic',driver:0})
  const {code,track,slot,players,gridSize}=await host.read('room')
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
  assert.deepEqual([track,slot,players,gridSize],['spa',0,1,22])
  host.send({type:'start'})
  // The 6th invalid request closes an abusive sender.
  await host.read('error')
  assert.equal((await host.closed)[0],1008)
  guest.send({type:'join',code})
  await guest.read('error')
  guest.send({type:'create',gridSize:23})
  await guest.read('error')
  guest.send({type:'create',gridSize:6})
  const room=await guest.read('room')
  assert.equal(room.gridSize,6)
  extra.send({type:'join',code:room.code.toLowerCase(),compound:'hard',driver:3})
  assert.equal((await extra.read('room')).slot,1)
  assert.deepEqual((await guest.read('room')).drivers,[null,3])
  extra.send({type:'start'})
  await extra.read('error')
  const replacement=await connect()
  replacement.send({type:'join',code:room.code})
  await replacement.read('error')
  extra.ws.close()
  const waiting=await guest.read('room')
  assert.deepEqual(waiting.drivers,[null,null])
  assert.deepEqual(waiting.compounds,['medium',null])
  replacement.send({type:'join',code:room.code,driver:19})
  assert.equal((await replacement.read('room')).slot,1)
  assert.equal((await guest.read('room')).players,2)
  guest.ws.close()
  assert.match((await replacement.read('error')).message,/host left/)
})

test('four-seat lobby replaces guests, compacts their choices and launches three drivers',{timeout:5000},async t=>{
  const {connect}=await setup(t,true)
  const peers=await Promise.all(Array.from({length:5},()=>connect()))
  const tires=['soft','hard','medium','soft','hard']
  const choice=i=>({maxPlayers:4,driver:i,compound:tires[i]})
  async function lobby(...ids){
    return Promise.all(ids.map(async (i,slot)=>{
      const room=await peers[i].read('room')
      assert.deepEqual([room.maxPlayers,room.players,room.slot],[4,ids.length,slot])
      assert.deepEqual(room.drivers,ids)
      assert.deepEqual(room.compounds,ids.map(id=>tires[id]))
      return room
    }))
  }
  peers[0].send({type:'create',gridSize:6,...choice(0)})
  const [{code}]=await lobby(0)
  peers[0].send({type:'start'})
  assert.equal((await peers[0].read('error')).retry,true)
  peers[4].send({type:'join',code})
  assert.match((await peers[4].read('error')).message,/reload/i)
  for(let i=1;i<=3;i++){
    peers[i].send({type:'join',code,...choice(i)})
    await lobby(...[0,1,2,3].slice(0,i+1))
  }
  const join={type:'join',code,...choice(4)}
  peers[4].send(join)
  assert.match((await peers[4].read('error')).message,/full/i)
  peers[1].ws.close()
  await lobby(0,2,3)
  peers[4].send(join)
  await lobby(0,2,3,4)
  peers[3].ws.close()
  await lobby(0,2,4)
  peers[4].send({type:'start'})
  await peers[4].read('error')
  peers[0].send({type:'start'})
  for(const i of [0,2,4]){
    const {ack,state}=await peers[i].read('state')
    assert.equal(ack.length,3)
    assert.deepEqual(state.cars.filter(c=>c.actionSeq===0).map(c=>c.compound),[tires[4],tires[2],tires[0]])
  }
  const late=await connect()
  late.send(join)
  assert.match((await late.read('error')).message,/racing/)
})

test('only the host can disable AI, and the grid follows occupied seats',{timeout:5000},async t=>{
  const {connect,engine}=await setup(t)
  const host=await connect(),guest=await connect()
  const create={type:'create',maxPlayers:4,extras:true,noAI:true}
  host.send({...create,noAI:1})
  assert.match((await host.read('error')).message,/AI setting/)
  host.send({...create,extras:false})
  assert.match((await host.read('error')).message,/reload/i)
  host.send(create)
  const {code,gridSize}=await host.read('room')
  assert.equal(gridSize,1)
  const join={type:'join',code,maxPlayers:4,noAI:false}
  guest.send(join)
  assert.match((await guest.read('error')).message,/reload/i)
  guest.send({...join,extras:true})
  for(const p of [host,guest]){
    const room=await p.read('room')
    assert.deepEqual([room.noAI,room.gridSize],[true,2])
  }
  guest.ws.close()
  assert.equal((await host.read('room')).gridSize,1)
  const replacement=await connect()
  replacement.send({...join,extras:true})
  await replacement.read('room')
  await host.read('room')
  host.send({type:'start'})
  await host.read('state')
  assert.deepEqual([engine.options.noAI,engine.options.gridSize,engine.options.players],[true,2,2])
})

for(const [series,players] of [['formula',2],['stock',3],['formula',4]]){
  test(series+' players-only lobby, grid and live updates agree for '+players+' drivers',{timeout:8000},async t=>{
    const {connect,advance}=await setup(t,true)
    const opts={track:'indy',series,gridSize:series==='stock'?33:6,laps:1,level:'medium',drivers:[null],compounds:['soft']}
    const host=gameClient(await connect(),opts),clients=[host]
    const receive=type=>Promise.all(clients.map(c=>c.receive(type)))
    host.$('noAI').checked=true
    host.$('noAI').onchange()
    assert.match(host.$('roomSettings').textContent,/No AI/)
    host.open()
    await host.receive('room')
    for(let i=1;i<players;i++){
      const guest=gameClient(await connect(),opts)
      clients.push(guest)
      guest.open(host.$('invite').textContent)
      await receive('room')
    }
    for(const c of clients){
      assert.ok(c.$('roomSettings').textContent.includes(players+' drivers · No AI'))
      assert.equal(c.$('seats').textContent.split('\n').length,players)
    }
    host.$('launch').onclick()
    await receive('state')
    for(const [slot,c] of clients.entries()){
      assert.equal(c.snapshot.cars.length,players)
      assert.equal(c.app.cars.length,players)
      assert.ok(c.app.cars.every(car=>car.human))
      assert.equal(c.app.me.slot,slot)
      assert.equal(c.$('yourSeat').textContent,'You #'+c.app.me.number)
    }
    advance(100)
    await receive('state')
    for(const c of clients){
      assert.equal(c.snapshot.rows.length,players)
      assert.equal(c.ack.length,players)
      c.app.Online.stop()
    }
  })
}

test('same state, ordered inputs, neutral after timeout, guest retirement and finish',{timeout:4000},async t=>{
  const {connect,engine,advance}=await setup(t)
  const host=await connect(), guest=await connect()
  host.send({type:'create',track:'laguna',gridSize:12,driver:7,compound:'hard',laps:5,level:'hardcore'})
  const {code}=await host.read('room')
  guest.send({type:'join',code,gridSize:22,driver:7,compound:'soft',laps:10})
  await guest.read('room')
  await host.read('room')
  host.send({type:'start'})
  const start=await host.read('state')
  assert.deepEqual(start,await guest.read('state'))
  assert.equal(start.frame,0)
  assert.deepEqual(engine.options,{track:'laguna',series:'formula',gridSize:12,drivers:[7,7],compounds:['hard','soft'],laps:5,level:'hardcore'})
  const input={type:'input',turn:.2,throttle:1,box:'soft',repair:true}
  host.send({...input,seq:3})
  host.send({...input,seq:2,turn:-1})
  guest.send({...input,seq:1,throttle:-1,turn:-.5,box:null})
  // Rejected packets act as a barrier before advancing the test clock.
  host.send({...input,seq:4,turn:2})
  guest.send({...input,seq:2,throttle:'0'})
  await host.read('error')
  await guest.read('error')
  advance(48)
  const state=await host.read('state')
  assert.deepEqual(state,await guest.read('state'))
  assert.deepEqual(state.ack,[3,1])
  assert.equal(state.frame,4)
  assert.deepEqual(engine.inputs[0],{turn:.2,throttle:1,box:'soft',repair:true,engineOff:false,disconnected:false,
    walkX:0,walkY:0,action:null,actionSeq:0})
  assert.equal(engine.inputs[1].throttle,-1)
  advance(460)
  await host.read('state')
  await guest.read('state')
  assert.deepEqual(engine.inputs.map(c=>[c.turn,c.throttle]),[[0,0],[0,0]])
  guest.ws.close()
  assert.equal((await host.read('left')).slot,1)
  const stranger=await connect()
  stranger.send({type:'join',code})
  await stranger.read('error')
  advance(50)
  assert.equal((await host.read('state')).state.inputs[1].disconnected,true)
  engine.end=true
  advance(14)
  assert.equal((await host.read('state')).ended,true)
  assert.equal((await host.closed)[0],1000)
})

test('expired lobbies free their slots',{timeout:4000},async t=>{
  const {connect,advance,heartbeat}=await setup(t)
  const host=await connect()
  host.send({type:'create'})
  await host.read('room')
  advance(601000)
  heartbeat()
  assert.match((await host.read('error')).message,/expired/)
  assert.equal((await host.closed)[0],1000)
})

test('floods and malformed frames close the offending socket',{timeout:4000},async t=>{
  const {connect}=await setup(t)
  const client=await connect()
  client.send({type:'create'})
  await client.read('room')
  for(let i=0;i<105;i++)client.send({type:'input',turn:0,throttle:0})
  assert.equal((await client.closed)[0],1008)
  const binary=await connect()
  binary.ws.send(Buffer.alloc(1))
  assert.equal((await binary.closed)[0],1008)
  const oversized=await connect()
  oversized.ws.send('a'.repeat(1025))
  assert.equal((await oversized.closed)[0],1009)
})

test('real Spa and Laguna Seca simulations have independent cars, clocks and results',()=>{
  const factory=raceFactory()
  const options={laps:3,level:'basic',compounds:['soft','hard'],drivers:[0,1]}
  const spa=factory({...options,track:'spa',gridSize:6})
  const laguna=factory({...options,track:'laguna',gridSize:12})
  const idle={turn:0,throttle:0,box:null,repair:false,disconnected:false}
  const gas={...idle,throttle:1}
  const left={...idle,disconnected:true}
  const freshLaguna=JSON.stringify(laguna.snapshot())
  for(let i=0;i<8*90;i++)spa.step(1/90,[gas,idle])
  const running=spa.snapshot()
  assert.equal(running.cars.length,6)
  assert.equal(running.cars[5].compound,'soft')
  assert.equal(running.cars[4].compound,'hard')
  assert.ok(running.cars[5].v>0)
  assert.equal(running.cars[4].v,0)
  assert.equal(JSON.stringify(laguna.snapshot()),freshLaguna)
  spa.step(1/90,[gas,left])
  assert.equal(spa.snapshot().cars[4].d.out,'Disconnected')
  assert.equal(spa.ended(),false)
  spa.step(1/90,[left,left])
  assert.equal(spa.ended(),true)
  for(let i=0;i<8*90;i++)laguna.step(1/90,[idle,gas])
  assert.equal(laguna.snapshot().cars.length,12)
  assert.ok(laguna.snapshot().cars[10].v>0)
  assert.equal(laguna.snapshot().cars[11].v,0)
  assert.equal(laguna.ended(),false)
})

test('two clients drive the shared simulation and the guest races on after host leaves',{timeout:5000},async t=>{
  const {connect,advance}=await setup(t,true)
  const host=await connect(),guest=await connect()
  host.send({type:'create',track:'laguna',level:'basic'})
  const {code}=await host.read('room')
  guest.send({type:'join',code,compound:'hard'})
  await host.read('room')
  await guest.read('room')
  host.send({type:'start'})
  await host.read('state')
  await guest.read('state')
  for(let i=0;i<29;i++){
    advance(250)
    const a=await host.read('state'),b=await guest.read('state')
    assert.deepEqual(a,b)
  }
  guest.send({type:'input',turn:0,throttle:1,seq:1})
  guest.send({type:'start'})
  await guest.read('error')
  host.ws.close()
  assert.equal((await guest.read('left')).slot,0)
  advance(100)
  const {state,ended}=await guest.read('state')
  assert.equal(ended,false)
  assert.equal(state.cars.length,22)
  assert.equal(state.cars[21].d.out,'Disconnected')
  assert.equal(state.cars[20].compound,'hard')
  assert.ok(state.cars[20].v>0)
})

function roomSource(...extra){
  return ['track','roster','damage','skid','strategy','pit','flags','helmet','ragdoll','scatter-gear','foot','midway','freeride','kart','rescue','music','race',...extra]
    .map(f=>readFileSync(join(__dirname,'..','public',f+'.js'),'utf8')).join('\n;\n')
}

// Exercise the actual front-end room and frame handlers over loopback
// sockets. The DOM, buttons and clock are the only stand-ins for a browser.
function gameClient(peer,options){
  const source=roomSource('chaos-drive','wreckage','online')
  const fields={}
  const $=id=>fields[id]??={value:''}
  const controls={turn:0,throttle:0,walkX:0,walkY:0}
  let poll,copied,replay,onInvite
  const wire={readyState:1,bufferedAmount:0,close:()=>peer.ws.close(),
    send:s=>peer.ws.send(replay?JSON.stringify({...JSON.parse(s),...replay}):s)}
  const deps={
    $,textAt:(id,value)=>{$(id).textContent=value},location:{hash:'',origin,pathname:'/'},sfx:false,state:'run',
    window:{addEventListener(name,fn){if(name==='hashchange')onInvite=fn}},
    navigator:{clipboard:{writeText:async text=>{copied=text}}},
    CircusRace:require('../public/chariot/race.js'),
    Garage:{modal(){},options:()=>options,label:t=>t,
      driverFor:series=>options[series+'Driver']??null,
      compoundFor:series=>options[series+'Tire'],
      rememberRide:id=>{options.chaosDriver=id}},
    controls:()=>controls,beginRace(){},
    WebSocket:function(){return wire},setTimeout(){},setInterval(fn){poll=fn},
    performance:{now:()=>0}
  }
  const run=new Function(...Object.keys(deps),source+`
    return {Online,Wreckage,Damage,Roster,Foot,get track(){return circuit},get trackLength(){return L},get me(){return me},get caution(){return caution},
      get cars(){return cars},get particles(){return particles},
      set state(value){state=value},set sheet(value){Garage.sheet=value}}
  `)
  const app=run(...Object.values(deps))
  app.Online.init()
  $('onlineBtn').onclick()
  return {
    app,$,controls,get copied(){return copied},
    invite(code){deps.location.hash='#room='+code;onInvite()},
    open(code=''){
      $('code').value=code
      $(code?'joinRoom':'createRoom').onclick()
      wire.onopen()
    },
    async input(pulse){
      replay=pulse
      poll()
      replay=null
      const processed=once(peer.ws,'pong')
      peer.ws.ping()
      await processed
    },
    async receive(type){
      const message=await peer.read(type)
      if(type==='state'){this.snapshot=message.state;this.ack=message.ack}
      const data=JSON.stringify(message)
      wire.onmessage({data})
      if(type==='state'){
        app.Online.advance(0)
        app.Online.hud()
      }
      return data.length
    }
  }
}

test('a same-track invite fills in the code without interrupting an existing room',async t=>{
  const {connect}=await setup(t)
  const c=gameClient(await connect(),{track:'indy',gridSize:6,laps:1,level:'medium',drivers:[null],compounds:['soft']})
  c.app.state='grid'
  c.invite('ABCD34')
  assert.equal(c.$('code').value,'ABCD34')
  c.open()
  await c.receive('room')
  c.invite('FFAB88')
  assert.equal(c.$('waiting').hidden,false)
  assert.equal(c.$('code').value,'')
  c.app.Online.stop()
})

for(const [track,gridSize] of [['indy',6],['talladega',33]]){
  test(track+' transmits proportional steering and pedals for both seats and releases held axes',{timeout:6000},async t=>{
    // Isolate the two cars on a straight after the start. Inspect inputs at
    // the physics boundary, before rounding to the compact snapshot format.
    const fixture={}
    const factory=new Function('fixture','options',roomSource()+`
      const race=onlineRace(options)
      count=-1
      for(const c of cars){
        if(!c.human)c.finished=true
        else Object.assign(c,{s:c.stock?1300:300,t:c.slot?3:-3,v:38})
      }
      return {...race,step(dt,inputs){
        fixture.axes=inputs.map(i=>[i.turn,i.throttle,i.walkX,i.walkY])
        race.step(dt,inputs)
      }}
    `)
    const {connect,advance}=await setup(t,options=>factory(fixture,options))
    const options={track,gridSize,laps:3,level:'medium',drivers:[null],compounds:['medium']}
    const host=gameClient(await connect(),options),guest=gameClient(await connect(),options)
    const both=type=>Promise.all([host.receive(type),guest.receive(type)])
    host.open()
    await host.receive('room')
    guest.open(host.$('invite').textContent)
    await both('room')
    host.$('launch').onclick()
    await both('state')
    const accelerate=[.314159,.732653,0,0],brake=[-.42153,-.217295,0,0],idle=[0,0,0,0]
    function hold(driver,[turn,throttle]){
      // Walking axes must never leak through when driving.
      Object.assign(driver.controls,{turn,throttle,walkX:.37,walkY:-.84})
    }
    async function check(first,second,ms=50){
      await Promise.all([host.input(),guest.input()])
      advance(ms)
      await both('state')
      assert.deepEqual(fixture.axes,[first,second])
      for(const [driver,other,[turn,throttle]] of [[host,guest,first],[guest,host,second]]){
        const id=driver.app.me.id
        const [steer,pedal]=driver.snapshot.rows[id].slice(5,7)
        assert.equal(pedal,Math.round(throttle*1000)/1000)
        assert.equal(driver.app.me.pedal,pedal)
        assert.equal(other.app.cars[id].pedal,pedal)
        assert.equal(other.app.cars[id].steer,steer)
        if(!turn)assert.equal(steer,0)
        else assert.ok(steer*turn>0&&Math.abs(steer)<Math.abs(turn))
      }
    }
    hold(host,accelerate)
    hold(guest,brake)
    await check(accelerate,brake)
    assert.ok(host.app.me.v>38&&guest.app.me.v<38)
    const speeds=[host.app.me.v,guest.app.me.v]
    hold(host,brake)
    hold(guest,accelerate)
    await check(brake,accelerate)
    assert.ok(host.app.me.v<speeds[0]&&guest.app.me.v>speeds[1])
    host.app.state='paused'
    await check(idle,accelerate)
    guest.app.sheet='pit'
    await check(idle,idle)
    host.app.state='run'
    await check(brake,idle)
    guest.app.sheet=null
    hold(host,[-1,-1])
    hold(guest,[1,1])
    await check([-1,-1,0,0],[1,1,0,0])
    // A suspended tab can miss its final release packet altogether. Keep
    // the guest active to check that only the stale driver's axes expire.
    hold(host,brake)
    hold(guest,accelerate)
    await check(brake,accelerate,250)
    await guest.input()
    advance(250)
    await both('state')
    assert.deepEqual(fixture.axes,[idle,accelerate])
    assert.equal(host.app.me.pedal,0)
    assert.equal(guest.app.cars[host.app.me.id].steer,0)
    host.app.Online.stop()
    guest.app.Online.stop()
  })
}

test('a stock rollover travels once and both clients reconstruct it from the retirement clock',{timeout:8000},async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace(options)
    count=-1;clock=20
    Object.assign(me,{s:1200,t:0,v:58})
    me.d.random=()=>.18
    const step=race.step
    race.step=(dt,inputs)=>{
      if(!me.breaks)hit(me,'side',1,1,38,0,0,1)
      step(dt,inputs)
    }
    return race
  `)
  const {connect,advance}=await setup(t,factory)
  const options={track:'sonoma',series:'stock',gridSize:33,laps:3,level:'hardcore',drivers:[3],compounds:['medium']}
  const host=gameClient(await connect(),options),guest=gameClient(await connect(),options)
  const both=type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await both('room')
  host.$('launch').onclick()
  await both('state')
  const id=host.app.me.id
  assert.equal(host.app.Damage.roll(host.app.me),null)
  const pose=client=>client.app.Damage.roll(client.app.cars[id])
  for(let frame=0;frame<9;frame++){
    advance(200)
    await both('state')
    const breaks=host.snapshot.rows[id][9]?.breaks
    assert.deepEqual(breaks,guest.snapshot.rows[id][9]?.breaks)
    if(!frame)assert.equal(breaks[0].roll,-1)
    else assert.equal(breaks,undefined)
    assert.deepEqual(pose(guest),pose(host))
    if(frame===2)assert.ok(pose(host).lift>1.7&&pose(host).angle< -2)
  }
  assert.equal(pose(host),null)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('an Indy wall strike sends one breakup pose to both compact clients without replaying parts',{timeout:5000},async t=>{
  // Start both clients with an intact car. Only the server receives this
  // starting pose, one simulation update away from a 180 mph wall impact.
  const factory=new Function('options',roomSource()+`
    const race=onlineRace(options)
    count=-1;clock=20
    Object.assign(me,{s:300,t:2.5,v:80.4672,u:80.4672,yaw:Math.PI/2})
    me.d.random=()=>.75
    return race
  `)
  const {connect,advance}=await setup(t,factory)
  const options={track:'indy',gridSize:6,laps:3,level:'hardcore',drivers:[3],compounds:['medium']}
  const host=gameClient(await connect(),options),guest=gameClient(await connect(),options)
  const both=(type)=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await both('room')
  host.$('launch').onclick()
  await both('state')
  const id=host.app.me.id
  assert.equal(host.snapshot.cars[id].d.broken,0)
  assert.equal(guest.app.cars[id].d.broken,0)
  advance(50)
  await both('state')
  const delta=host.snapshot.rows[id][9]
  assert.deepEqual(guest.snapshot.rows[id][9],delta)
  assert.equal(delta.d.broken,31)
  assert.deepEqual(delta.d.tires,[1,1,1,1])
  assert.equal(delta.d.front,1)
  assert.equal(delta.d.rear,1)
  assert.equal(delta.breaks.length,1)
  const event=delta.breaks[0]
  assert.equal(event.mask,31)
  assert.equal(event.parts,63,'four wheels and both wings')
  assert.equal(event.wall,1)
  assert.equal(event.s,300)
  assert.ok(event.time>20&&event.time<=20.05&&event.speed>79)
  assert.ok(event.t>5.3&&event.t<5.5&&Math.abs(event.yaw-Math.PI/2)<.001)
  const sample=client=>{
    const car=client.app.cars[id]
    assert.equal(car.d.broken,31)
    assert.deepEqual(car.breaks,delta.breaks)
    assert.ok(!client.app.particles.some(p=>p.type==='wheel'||p.type==='wing'))
    return client.app.Wreckage.sample(car,car.breaks[0],client.snapshot.clock-event.time)
  }
  const debris=sample(host)
  assert.deepEqual(sample(guest),debris)
  assert.equal(debris.filter(p=>p.type==='wheel').length,4)
  assert.equal(debris.filter(p=>p.type==='wing').length,2)
  const initialHeight=debris[0].z
  for(let i=0;i<3;i++){
    advance(50)
    await both('state')
    for(const client of [host,guest]){
      assert.equal(client.snapshot.rows[id][9]?.breaks,undefined)
      client.app.Online.advance(10)
    }
    assert.equal(sample(host),debris,'keep advancing the original pieces')
    assert.deepEqual(sample(guest),debris)
  }
  assert.notEqual(debris[0].z,initialHeight)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('two game clients join a 22-car race, share compact state and drive different cars',{timeout:8000},async t=>{
  const {connect,advance}=await setup(t,true)
  const settings={laps:3,track:'spa',gridSize:22,level:'medium',drivers:[21],compounds:['soft']}
  const host=gameClient(await connect(),settings)
  const guest=gameClient(await connect(),{...settings,gridSize:6,compounds:['hard']})
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await Promise.all([host.receive('room'),guest.receive('room')])
  assert.match(guest.$('roomSettings').textContent,/20 AI/)
  assert.equal(guest.$('seats').textContent,host.$('seats').textContent)
  host.$('launch').onclick()
  const [initial]=await Promise.all([host.receive('state'),guest.receive('state')])
  assert.equal(host.app.me.number,'77')
  assert.equal(guest.app.me.number,'11')
  assert.equal(guest.app.me.compound,'hard')
  assert.equal(host.app.cars.filter(c=>!c.human).length,20)
  host.controls.throttle=1
  guest.controls.throttle=1
  guest.app.Online.order={box:'medium',repair:true}
  let bytes=0
  for(let i=0;i<56;i++){
    if(i===37)guest.controls.turn=-1
    await Promise.all([host.input(),guest.input()])
    advance(250)
    const [a,b]=await Promise.all([host.receive('state'),guest.receive('state')])
    assert.equal(a,b)
    bytes+=a
  }
  assert.ok(bytes/56<initial/3,'Expected compact frames')
  assert.equal(host.app.cars[20].order.box,'medium')
  assert.equal(host.app.cars[20].s,guest.app.me.s)
  assert.equal(guest.app.cars[21].s,host.app.me.s)
  assert.notEqual(guest.app.me.s,host.app.me.s)
  assert.ok(guest.app.me.d.crush.some(depth=>depth>0))
  assert.deepEqual(host.app.cars[20].d.crush,guest.app.me.d.crush)
  host.app.Online.stop()
  guest.app.Online.stop()
})

for(const [series,gridSize] of [['formula',6],['stock',33]]){
  test(series+' keeps four client inputs distinct and races on after the first two seats leave',{timeout:8000},async t=>{
    const {connect,advance}=await setup(t,true)
    const tires=['hard','soft','medium','soft'],turns=[-.8,.5,-.3,.9]
    const clients=[]
    const receive=type=>Promise.all(clients.map(c=>c.receive(type)))
    for(let i=0;i<4;i++){
      const client=gameClient(await connect(),{series,track:'indy',gridSize,laps:1,level:'medium',
        drivers:[i],compounds:[tires[i]]})
      client.open(clients[0]?.$('invite').textContent)
      clients.push(client)
      await receive('room')
    }
    const host=clients[0]
    assert.ok(host.$('roomSettings').textContent.includes('4 drivers + '+(gridSize-4)+' AI'))
    host.$('launch').onclick()
    await receive('state')
    for(let i=0;i<30&&host.snapshot.count>0;i++){advance(250);await receive('state')}
    assert.ok(host.snapshot.count<=0)
    await Promise.all(clients.map((c,i)=>{
      Object.assign(c.controls,{turn:turns[i],throttle:(i+1)/4})
      return c.input({seq:10+i})
    }))
    advance(50)
    await receive('state')
    const roster=series==='stock'?host.app.Roster.stockEntries:host.app.Roster.entries
    for(const [i,c] of clients.entries()){
      assert.equal(c.app.me.id,gridSize-1-i)
      assert.deepEqual(c.ack,[10,11,12,13])
      assert.deepEqual(c.snapshot,host.snapshot)
      assert.equal(c.app.cars.filter(car=>car.human).length,4)
      for(let j=0;j<4;j++){
        const car=c.app.cars.at(-1-j)
        assert.equal(car.number,roster[j].number)
        assert.equal(car.compound,tires[j])
        assert.equal(car.pedal,(j+1)/4)
        assert.ok(car.steer*turns[j]>0)
        assert.ok(c.$('netInfo').textContent.includes('#'+car.number))
      }
    }
    // Neither closing the host nor losing both original seats can renumber
    // the two remaining drivers or finish their race.
    for(let i=0;i<2;i++){
      clients.shift().app.Online.stop()
      await receive('left')
      advance(50)
      await receive('state')
      for(const c of clients){
        assert.equal(c.app.Online.ended,false)
        assert.equal(c.app.cars.at(-1-i).d.out,'Disconnected')
        assert.ok(c.$('netInfo').textContent.includes('#'+roster[i].number+' left'))
        assert.equal(c.ack[i],-1)
        assert.equal(c.ack[c.app.me.slot],10+c.app.me.slot)
      }
    }
    for(const c of clients)c.app.Online.stop()
  })
}

test('a guest can cut and restart on a live grid independently of the host',{timeout:8000},async t=>{
  const {connect,advance}=await setup(t,true)
  const settings={laps:1,track:'spa',gridSize:6,level:'medium',drivers:[21],compounds:['soft']}
  const host=gameClient(await connect(),settings),guest=gameClient(await connect(),settings)
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await Promise.all([host.receive('room'),guest.receive('room')])
  host.$('launch').onclick()
  await Promise.all([host.receive('state'),guest.receive('state')])
  guest.app.me.engineOff=true
  guest.controls.throttle=host.controls.throttle=1
  const start=guest.app.me.s
  async function tick(){
    await Promise.all([host.input(),guest.input()])
    advance(250)
    await Promise.all([host.receive('state'),guest.receive('state')])
  }
  for(let i=0;i<30;i++)await tick()
  assert.equal(host.app.cars[4].engineOff,true)
  assert.equal(guest.app.me.s,start)
  assert.ok(host.app.me.v>0)
  guest.app.me.engineOff=false
  guest.app.Online.advance(0) // an older snapshot must not switch it off again
  assert.equal(guest.app.me.engineOff,false)
  await tick()
  assert.equal(host.app.cars[4].engineOff,false)
  assert.ok(guest.app.me.v>0)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('Indy room negotiates track support and publishes a stalled guest to approaching drivers',{timeout:8000},async t=>{
  const {connect,advance}=await setup(t,true)
  const host=await connect(),guest=await connect()
  host.send({type:'create',track:'indy',gridSize:6,indy:true})
  const {code}=await host.read('room')
  guest.send({type:'join',code})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({type:'join',code,indy:true})
  assert.equal((await guest.read('room')).track,'indy')
  assert.equal((await host.read('room')).track,'indy')
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
  let msg
  for(let i=0;i<42;i++){
    advance(250)
    msg=await host.read('state')
    await guest.read('state')
  }
  assert.ok(msg.state.clock>2.5)
  assert.equal(msg.state.cars[4].hazard,2)
  assert.ok(msg.state.cars[0].v>20)
})

test('Nordschleife hosts reject older clients and set the full course for both drivers',{timeout:8000},async t=>{
  const {connect,advance}=await setup(t,true)
  const options={track:'nord',gridSize:6,laps:1,level:'medium',drivers:[3],compounds:['medium']}
  const host=gameClient(await connect(),options),legacy=await connect()
  const guest=gameClient(await connect(),{...options,track:'spa'})
  host.open()
  await host.receive('room')
  const code=host.$('invite').textContent
  legacy.send({type:'join',code,indy:true,foot:true})
  assert.match((await legacy.read('error')).message,/Reload/)
  guest.open(code)
  await Promise.all([host.receive('room'),guest.receive('room')])
  assert.match(guest.$('roomSettings').textContent,/nord/)
  host.$('launch').onclick()
  await Promise.all([host.receive('state'),guest.receive('state')])
  for(const client of [host,guest])assert.equal(client.app.trackLength,20832)
  advance(100)
  await Promise.all([host.receive('state'),guest.receive('state')])
  assert.equal(host.snapshot.rows.length,options.gridSize)
  assert.deepEqual(host.snapshot.rows,guest.snapshot.rows)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('on-foot rooms match client capabilities, validate commands and stop a stale runner',{timeout:5000},async t=>{
  const {connect,engine,advance}=await setup(t)
  const host=await connect(),guest=await connect(),legacy=await connect()
  legacy.send({type:'create'})
  guest.send({type:'join',code:(await legacy.read('room')).code,foot:true})
  assert.match((await guest.read('error')).message,/reload/)
  host.send({type:'create',foot:true})
  const {code,foot,crew}=await host.read('room')
  assert.equal(foot,true)
  assert.equal(crew,true)
  guest.send({type:'join',code})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({type:'join',code,foot:true})
  await Promise.all([host.read('room'),guest.read('room')])
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
  const command={type:'input',turn:0,throttle:0,engineOff:true,walkX:.6,walkY:-.8,action:'jump',actionSeq:2}
  host.send({...command,seq:3})
  // Only numbered actions are controls. A client cannot award itself
  // a kit, set the service target, or publish an invented result.
  guest.send({...command,seq:7,action:'use',kit:true,target:0,work:1,crew:{runs:99}})
  guest.send({...command,seq:8,action:'use',actionSeq:0})
  assert.match((await guest.read('error')).message,/Invalid driver input/)
  for(const invalid of [{walkX:-2},{walkY:'1'},{action:'teleport'},{actionSeq:1.5},{actionSeq:0}]){
    host.send({...command,...invalid,seq:4})
    assert.match((await host.read('error')).message,/Invalid driver input/)
  }
  advance(50)
  assert.deepEqual((await host.read('state')).ack,[3,7])
  assert.equal(engine.inputs[0].action,'jump')
  assert.equal(engine.inputs[0].walkX,.6)
  assert.equal(engine.inputs[1].action,'use')
  for(const key of ['kit','target','work','crew'])assert.ok(!(key in engine.inputs[1]))
  advance(460)
  await host.read('state')
  const stopped=engine.inputs[0]
  assert.deepEqual([stopped.walkX,stopped.walkY,stopped.action,stopped.actionSeq,stopped.engineOff],[0,0,null,0,true])
})

async function indyRoom(t,factory=true,series='formula'){
  const {connect,advance}=await setup(t,factory)
  const options={track:'indy',series,gridSize:series==='stock'?33:6,laps:3,level:'medium',drivers:[3],compounds:['medium']}
  const host=gameClient(await connect(),options),guest=gameClient(await connect(),options)
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await Promise.all([host.receive('room'),guest.receive('room')])
  host.$('launch').onclick()
  await Promise.all([host.receive('state'),guest.receive('state')])
  async function tick(ms=250,hostReplay){
    await Promise.all([host.input(hostReplay),guest.input()])
    advance(ms)
    await Promise.all([host.receive('state'),guest.receive('state')])
    for(const [driver,peer] of [[host,guest],[guest,host]]){
      const local=driver.app.me,remote=peer.app.cars[local.id]
      assert.deepEqual(remote.walk,local.walk)
      assert.deepEqual(remote.helmet,local.helmet)
      assert.deepEqual(remote.crew,local.crew)
    }
  }
  for(let i=0;i<30;i++)await tick()
  return {host,guest,tick,advance}
}

async function dismountBoth(host,guest,tick){
  for(const client of [host,guest]){
    client.app.me.engineOff=true
    client.app.Online.action('exit')
  }
  await tick(100)
}

for(const series of ['formula','stock']){
  test(series+' guest fetches supplies and helps a parked host over two sockets',{timeout:8000},async t=>{
    // Leave a clear straight. All movement, actions, work timers and
    // repairs after this initial setup come through the real race.
    const factory=new Function('options',roomSource()+`
      const race=onlineRace(options)
      count=-1
      for(const c of cars){
        if(!c.human)c.finished=true
        else Object.assign(c,{s:c.slot?120:160,t:3,v:0})
      }
      me.d.front=me.d.tires[0]=.65
      me.wear[0]=.8
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,factory,series)
    const owner=host.app.me,runner=guest.app.me
    await dismountBoth(host,guest,tick)
    assert.ok(runner.walk.post&&owner.walk.post)
    guest.app.Online.action('use')
    host.app.Online.action('flag')
    await tick(100)
    assert.ok(!runner.walk.kit,'cannot fetch remotely')
    assert.ok(owner.walk.flag>0)
    guest.controls.walkY=1
    guest.app.Online.action('dash')
    await tick(200)
    await tick(200)
    assert.ok(runner.walk.dash>0&&runner.walk.s>120)
    guest.controls.walkY=0
    guest.app.Online.action('throw')
    for(let i=0;i<4;i++)await tick()
    assert.ok(runner.walk.post.bell>0)
    assert.equal(runner.crew.hits,1)
    assert.equal(runner.crew.points,5,'one long shot, even when the action repeats over multiple ticks')
    async function runTo(s,t){
      for(let i=0;i<80;i++){
        const x=t-runner.walk.t,y=s-runner.walk.s,d=Math.hypot(x,y)
        if(d<.8)break
        Object.assign(guest.controls,{walkX:x/d,walkY:y/d})
        await tick(100)
      }
      guest.controls.walkX=guest.controls.walkY=0
      assert.ok(Math.hypot(t-runner.walk.t,s-runner.walk.s)<.8)
    }
    await runTo(runner.walk.post.s,runner.walk.post.t)
    guest.app.Online.action('use')
    await tick(100)
    assert.equal(runner.walk.kit,true)
    await runTo(owner.s,owner.t+2.2)
    guest.app.Online.action('use')
    await tick()
    assert.ok(runner.walk.work>0&&runner.walk.work<1)
    host.app.Online.action('enter')
    await tick(100)
    assert.equal(owner.walk,null)
    assert.ok(!runner.walk.work&&runner.walk.kit,'boarding interrupts a teammate without spending their kit')
    assert.equal(owner.d.front,.65)
    assert.equal(owner.d.tires[0],.65)
    host.app.Online.action('exit')
    await tick(100)
    guest.app.Online.action('use')
    for(let i=0;i<10;i++)await tick()
    assert.ok(!runner.walk.kit&&!runner.walk.work)
    assert.equal(runner.crew.runs,1)
    assert.equal(runner.crew.assists,1)
    assert.equal(runner.crew.points,8)
    assert.ok(series==='stock'?owner.d.tires[0]<.65:owner.d.front<.65)
    assert.deepEqual(guest.app.cars[owner.id].d.tires,owner.d.tires)
    assert.equal(guest.app.cars[owner.id].d.front,owner.d.front)
    guest.app.Online.action('return')
    await tick()
    assert.ok(runner.walk.returning>0)
    for(let i=0;i<9;i++)await tick()
    assert.equal(runner.walk,null)
    assert.equal(runner.crew.points,8)
    assert.deepEqual([owner.s,runner.s,owner.completed,runner.completed],[160,120,0,0])
    host.app.Online.stop()
    guest.app.Online.stop()
  })
}

test('a retired guest hails a ride, crosses the line as a passenger and photographs the host',{timeout:8000},async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace(options)
    count=-1
    for(const c of cars)if(!c.human)c.finished=true
    Object.assign(me,{s:L-10,t:5.3,v:0})
    const other=cars.at(-2)
    Object.assign(other,{s:L-8,t:.8,v:0})
    other.d.out='Engine failure'
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,factory)
  const driver=host.app.me,rider=guest.app.me,parked=rider.s
  guest.app.Online.action('exit')
  await tick(100)
  host.app.Online.action('ride')
  await tick(100)
  assert.equal(driver.actionSeq,1)
  assert.equal(rider.walk.ride,null,'driver cannot pick up a runner who has not hailed')
  guest.app.Online.action('ride')
  await tick(100)
  assert.ok(rider.walk.hail)
  // Resend the old acceptance in a fresh packet after the guest signals.
  await tick(100,{action:'ride',actionSeq:1})
  assert.equal(rider.walk.ride,null)
  host.controls.throttle=1
  for(let i=0;i<3;i++)await tick(200)
  assert.ok(driver.v>6)
  host.app.Online.action('ride')
  await tick(50)
  assert.ok(rider.walk.hail&&rider.walk.ride===null,'no pickup at speed')
  host.controls.throttle=-1
  await tick()
  await tick()
  host.controls.throttle=0
  assert.equal(driver.v,0)
  host.app.Online.action('ride')
  await tick(100)
  assert.equal(rider.walk.ride,driver.id)
  assert.ok(!rider.walk.hail)
  guest.controls.walkX=guest.controls.walkY=-1
  host.controls.throttle=1
  for(let i=0;i<5;i++){
    await tick()
    assert.deepEqual([rider.walk.s,rider.walk.t],[driver.s,driver.t])
    assert.equal(rider.s,parked)
  }
  assert.ok(driver.v>6&&driver.completed===1)
  assert.equal(rider.completed,0)
  // Between packets a fast car can move farther than the pedestrian
  // prediction limit. Both cameras still need the same passenger pose.
  for(const client of [host,guest]){
    client.app.Online.advance(33)
    const car=client.app.cars[driver.id],w=client.app.cars[rider.id].walk
    assert.deepEqual([w.s,w.t,w.yaw,w.speed],[car.s,car.t,car.yaw,car.v])
    client.app.Online.advance(0)
  }
  guest.controls.walkX=guest.controls.walkY=0
  guest.app.Online.action('ride')
  await tick(100)
  assert.ok(rider.walk.safe&&rider.walk.t>guest.app.Foot.wall(rider.walk.s,1))
  assert.equal(rider.walk.ride,null)
  const speed=driver.v
  guest.app.Online.action('photo')
  await tick(100)
  assert.ok(rider.walk.camera)
  assert.equal(rider.crew.photos,0)
  guest.app.Online.action('photo')
  await tick(100)
  assert.ok(rider.walk.flash>0&&driver.v>speed)
  assert.equal(rider.crew.photos,1)
  await tick()
  assert.equal(rider.walk.flash,0)
  assert.equal(rider.crew.photos,1)
  assert.deepEqual([rider.d.out,rider.s,rider.completed],['Engine failure',parked,0])
  host.app.Online.stop()
  guest.app.Online.stop()
})

for(const series of ['formula','stock']){
  test(series+' riders honk, collide and finish separate 60 m sprints',{timeout:8000},async t=>{
    const factory=new Function('options',roomSource()+`
      const race=onlineRace(options)
      count=-1
      for(const c of cars){
        if(!c.human)c.finished=true
        else Object.assign(c,{s:L-28,t:c.slot?-3:3,v:0})
      }
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,factory,series)
    const a=host.app.me,b=guest.app.me,parked=a.s
    await dismountBoth(host,guest,tick)
    for(const client of [host,guest])client.app.Online.action('scoot')
    await tick(100)
    assert.ok(a.walk.scoot&&b.walk.scoot)
    assert.equal(a.walk.toyTime,0)
    host.controls.walkY=guest.controls.walkY=1
    for(let i=0;i<6;i++)await tick()
    host.app.Online.action('use')
    await tick(100)
    assert.ok(a.walk.horn>0&&!b.walk.horn)
    assert.ok(a.walk.toyDistance>0&&a.walk.toyDistance<60)
    // Steer toward each other after clearing the parked cars.
    host.controls.walkY=guest.controls.walkY=0
    host.controls.walkX=-1
    guest.controls.walkX=1
    for(let i=0;i<12&&!a.walk.spin;i++)await tick(100)
    assert.ok(a.walk.spin>0&&b.walk.spin>0)
    host.controls.walkX=guest.controls.walkX=0
    host.controls.walkY=guest.controls.walkY=1
    await tick()
    await tick()
    host.app.Online.action('dash')
    for(let i=0;i<24;i++)await tick()
    assert.ok(a.crew.sprint>0&&a.crew.sprint<b.crew.sprint)
    for(const rider of [a,b]){
      assert.equal(rider.walk.toyDistance,60)
      assert.equal(rider.crew.sprint,Math.round(rider.walk.toyTime*1000))
      assert.deepEqual([rider.crew.points,rider.s,rider.completed],[3,parked,0])
    }
    host.app.Online.action('scoot')
    await tick(100)
    assert.ok(!a.walk.scoot&&b.walk.scoot&&a.crew.sprint>0)
    host.app.Online.stop()
    guest.app.Online.stop()
  })
}

test('on-foot actions cannot service a car or earn a score in solo timing sessions',()=>{
  const session=new Function('mode','series',roomSource()+`
    reset('medium',Math.random,{track:'indy',series,mode})
    count=-1
    me.v=0
    me.engineOff=true
    me.d.front=me.d.tires[0]=.65
    for(const [i,action] of ['exit','dash','flag','use','throw','ride','photo','scoot'].entries())
      simulate(1/90,0,0,null,{action,actionSeq:i+1})
    return {me,timed}
  `)
  for(const mode of ['hotlap','trial','sprint'])for(const series of ['formula','stock']){
    const {me,timed}=session(mode,series)
    assert.equal(me.walk,null)
    assert.equal(me.helmet,null)
    assert.ok(!me.crew?.runs)
    assert.equal(me.actionSeq,0)
    assert.deepEqual([me.d.front,me.d.tires[0]],[.65,.65])
    assert.equal(timed.result,null)
  }
})

test('both clients see a stopped host climb outside Indy, vault back, return and throw once',{timeout:8000},async t=>{
  const {host,guest,tick}=await indyRoom(t)
  const local=host.app.me,remote=guest.app.cars[local.id]
  const parked=local.s
  host.app.Online.action('exit')
  await tick()
  assert.equal(local.actionSeq,1)
  assert.equal(local.walk,null,'an idling engine prevents exit')
  local.engineOff=true
  host.app.Online.action('exit')
  await tick()
  assert.equal(local.actionSeq,2)
  assert.ok(local.walk&&!local.walk.safe)
  assert.match(guest.$('netInfo').textContent,/on foot/)
  host.app.Online.action('jump')
  await tick()
  assert.ok(local.walk.z>0)
  await tick();await tick()
  assert.ok(local.walk.safe)
  assert.equal(local.walk.jump,0)
  const near=local.walk.s
  host.controls.throttle=1
  host.controls.walkY=1
  await tick()
  assert.ok(local.walk.s>near+1)
  assert.equal(remote.s,parked)
  const actual=local.walk.s
  host.app.Online.advance(50)
  assert.ok(local.walk.s>actual&&local.walk.s<actual+.5)
  host.app.Online.advance(0)
  assert.equal(local.walk.s,actual,'smoothing does not change the baseline snapshot')
  host.controls.walkY=0
  host.app.Online.action('jump')
  await tick();await tick();await tick()
  assert.equal(local.walk.safe,false)
  host.app.Online.action('enter')
  await tick()
  assert.equal(local.walk,null)
  assert.equal(remote.engineOff,true)
  host.app.Online.action('exit')
  await tick()
  host.app.Online.action('throw')
  await tick(75)
  assert.ok(remote.walk.thrown&&remote.helmet)
  assert.equal(local.actionSeq,7)
  assert.equal(local.s,parked)
  host.app.Online.stop()
  guest.app.Online.stop()
  assert.doesNotThrow(()=>host.app.Online.action('jump'))
})

test('both drivers see a helmet clear the rail, get picked up after a vault and fly again',{timeout:8000},async t=>{
  const {host,guest,tick}=await indyRoom(t)
  const local=host.app.me,remote=guest.app.cars[local.id]
  local.engineOff=true
  host.app.Online.action('exit')
  await tick()
  host.app.Online.action('throw')
  await tick(75)
  assert.ok(remote.helmet.z>0&&!remote.helmet.ready)
  host.app.Online.action('pickup')
  await tick()
  assert.equal(local.actionSeq,3)
  assert.ok(remote.helmet&&remote.walk.thrown,'no mid-air recovery')
  for(let i=0;i<9;i++)await tick()
  assert.ok(remote.helmet.safe&&remote.helmet.ready&&!remote.walk.safe)
  host.app.Online.action('pickup')
  await tick()
  assert.equal(local.actionSeq,4)
  assert.ok(remote.helmet&&remote.walk.thrown,'cannot retrieve from the live side')
  host.app.Online.action('jump')
  await tick();await tick();await tick()
  assert.ok(remote.walk.safe&&!remote.walk.jump)
  host.app.Online.action('pickup')
  await tick()
  assert.equal(local.actionSeq,6)
  assert.equal(remote.helmet,null)
  assert.ok(!remote.walk.thrown&&!remote.helmetThrown&&!local.helmetThrown)
  host.app.Online.action('throw')
  await tick(75)
  assert.equal(local.actionSeq,7)
  assert.ok(remote.walk.thrown&&remote.helmetThrown&&remote.helmet.age<.1&&remote.helmet.z>0)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('a retired guest stays on track and both clients see a later car move the settled driver',{timeout:8000},async t=>{
  // Only set up the arrival of the next car on the server. The contacts,
  // retirement, animation and network updates all run through the real room.
  const fixture={}
  const factory=new Function('fixture','options',roomSource()+`
    const race=onlineRace(options)
    fixture.approach=()=>{
      const w=cars.at(-2).walk
      Object.assign(cars[0],{s:L+w.s-4.3,t:w.t,v:52,u:0,yaw:0})
    }
    return race
  `)
  const {host,guest,tick,advance}=await indyRoom(t,options=>factory(fixture,options))
  const local=guest.app.me
  local.engineOff=true
  guest.app.Online.action('exit')
  await tick()
  guest.controls.walkY=1
  await tick();await tick()
  guest.controls.walkY=0
  guest.controls.walkX=1
  for(let i=0;i<4;i++)await tick()
  guest.controls.walkX=0
  host.controls.throttle=1
  for(let i=0;i<45&&!local.walk.hit;i++)await tick(50)
  assert.ok(local.walk.hit&&local.d.out)
  const before=host.app.me.s,impact={...local.walk}
  const parked=local.s,finish=local.finishTime
  assert.ok(Math.abs(impact.roll)>0&&impact.fall<.1)
  assert.equal(impact.motion,undefined)
  guest.controls.walkY=1
  guest.app.Online.action('jump')
  await tick(50)
  for(const client of [host,guest])client.app.Online.advance(25)
  assert.equal(local.actionSeq,1)
  assert.ok(local.walk.fall>impact.fall&&local.walk.s>impact.s)
  assert.deepEqual(local.walk,host.app.cars[local.id].walk)
  for(let i=0;i<6;i++)await tick()
  const still={...local.walk}
  assert.equal(still.z,0)
  assert.equal(still.fall,1.4)
  assert.equal(still.tip,1)
  assert.equal(still.rehits,0)
  await tick()
  assert.deepEqual(local.walk,still)
  assert.ok(host.app.me.s>before&&!host.app.Online.ended)

  fixture.approach()
  await tick(50)
  const update=host.snapshot.rows[local.id][9]?.walk
  assert.ok(update,'the next pass must produce a compact update for the fallen driver')
  assert.deepEqual(update,guest.snapshot.rows[local.id][9].walk)
  assert.equal(update.rehits,1)
  assert.equal(update.motion,undefined)
  assert.equal(update.touching,undefined)
  assert.equal(update.tip,1,'the next impact starts prone')
  assert.ok(Number.isFinite(update.twist))
  assert.ok(update.hit&&update.fall<.1)
  assert.deepEqual(local.walk,update,'do not blend a fresh contact with the settled pose')
  const nose=host.snapshot.rows[0][0]
  for(let i=0;i<5;i++){
    await tick(50)
    assert.equal(local.walk.tip,1)
    if(i===0){
      // The body and the car pressing against it use the same confirmed
      // time. Neither should run a frame ahead of the other.
      const row=host.snapshot.rows[0],next=host.snapshot.rows[local.id][9].walk
      for(const client of [host,guest]){
        client.app.Online.advance(25)
        const field=client.app.cars,w=field[local.id].walk
        const fraction=(w.fall-update.fall)/(next.fall-update.fall)
        assert.ok(fraction>0&&fraction<1)
        assert.ok(Math.abs(field[0].s-nose-fraction*(row[0]-nose))<.001)
      }
    }
  }
  assert.ok(Math.hypot(local.walk.s-still.s,local.walk.t-still.t)>.1)
  assert.notEqual(local.walk.twist,still.twist)
  for(let i=0;i<6;i++)await tick()
  assert.equal(local.walk.rehits,1,'one passing car only causes one new tumble')
  assert.equal(local.walk.fall,1.4)
  for(const c of [local,host.app.cars[local.id]]){
    assert.equal(c.d.out,'Driver hit')
    assert.equal(c.s,parked)
    assert.equal(c.finishTime,finish)
    assert.ok(c.walk.hit&&!c.finished)
  }
  assert.ok(!host.app.Online.ended&&!guest.app.Online.ended)
  guest.app.Online.stop()
  await host.receive('left')
  advance(250)
  await host.receive('state')
  assert.deepEqual(host.app.cars[local.id].walk,local.walk,'leaving the room cannot clear the track')
  host.app.Online.stop()
})

test('both clients see both cars break up in an offset wrong-way collision on Medium',{timeout:8000},async t=>{
  const fixture={}
  const factory=new Function('fixture','options',roomSource()+`
    const race=onlineRace(options)
    fixture.arrive=()=>{
      // Exercise structural separation reproducibly. A second, random
      // ignition at this speed would replace the chassis retirement.
      for(const c of cars.slice(-2))c.d.random=()=>.9
      Object.assign(cars.at(-1),{s:306,t:.75,v:79,u:0,yaw:PI})
      Object.assign(cars.at(-2),{s:300,t:-.75,v:79,u:0,yaw:0})
    }
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,options=>factory(fixture,options))
  fixture.arrive()
  await tick(50)
  for(const id of [host.app.me.id,guest.app.me.id]){
    const delta=host.snapshot.rows[id][9]
    assert.deepEqual(guest.snapshot.rows[id][9],delta)
    assert.equal(delta.breaks.length,1)
    assert.equal(delta.breaks[0].parts,19)
    assert.equal(delta.breaks[0].zone,'front')
    for(const player of [host,guest]){
      const c=player.app.cars[id]
      assert.equal(c.d.out,'Chassis failure')
      assert.deepEqual(c.d.tires,[1,1,0,0])
      assert.deepEqual(c.breaks,delta.breaks)
      assert.ok(c.d.broken&1&&c.d.broken&16)
    }
  }
  await tick(250)
  assert.ok(!host.app.Online.ended&&!guest.app.Online.ended)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('a fishtail and the car beside it stay on one confirmed timeline for both clients',{timeout:8000},async t=>{
  // Stage a yaw wrap and a lateral reversal at known sample times. Only
  // the server sees the poses. Both clients receive the compact rows.
  const fixture={}
  const factory=new Function('fixture','options',roomSource()+`
    const race=onlineRace(options)
    return {...race,snapshot(){
      if(!fixture.pose)return race.snapshot()
      const {s,t,u,yaw,sliding}=fixture.pose
      Object.assign(me,{s,t,u,yaw,v:45,impact:sliding?.4:0,skating:sliding?{along:44,rate:3}:null})
      Object.assign(cars.at(-2),{s:s+8,t:-3,v:45})
      const state=race.snapshot()
      me.skating=null
      return state
    }}
  `)
  const {host,guest,tick}=await indyRoom(t,options=>factory(fixture,options))
  const id=host.app.me.id,peer=guest.app.me.id
  const pose=async(s,t,u,yaw,sliding,ms=50)=>{
    fixture.pose={s,t,u,yaw,sliding}
    await tick(ms)
    assert.deepEqual(host.snapshot.rows,guest.snapshot.rows)
    return host.snapshot.rows[id][9]?.sliding
  }
  assert.equal(await pose(300,2,8,3.06,true),true)
  const start=host.snapshot.clock
  assert.equal(await pose(302,2.4,-4,-3.06,true),undefined,'the slide flag persists without being resent')
  const half=(host.snapshot.clock-start)*500
  for(const client of [host,guest]){
    const field=client.app.cars,car=field[id]
    assert.ok(car.sliding&&!car.skating)
    client.app.Online.advance(half)
    assert.ok(Math.abs(car.s-301)<.001&&Math.abs(field[peer].s-309)<.001)
    assert.ok(Math.abs(car.t-2.2)<.001&&Math.abs(car.u-2)<.001)
    assert.ok(Math.abs(Math.abs(car.yaw)-Math.PI)<.001)
    client.app.Online.advance(100)
    assert.equal(car.s,302,'never predict the spinning car through a reversal')
    assert.equal(field[peer].s,310)
    client.app.Online.advance(0)
    assert.equal(car.s,300,'rendering did not mutate the received frames')
  }
  assert.equal(await pose(304,2,-2,-2.99,false),false)
  assert.equal(host.app.me.s,302,'recovery starts from the last confirmed pose')
  for(let i=1;i<=6;i++)await pose(304+2*i,2,0,-2.99,false)
  host.app.Online.advance(25)
  assert.ok(host.app.me.s>316,'ordinary prediction resumes after recovery')
  await pose(327,2,0,-2.96,true,250)
  assert.equal(host.app.me.s,327,'discard a stale frame after a stall')
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('legacy Talladega rooms require compatible clients, 33 stock cars and valid driver IDs',{timeout:5000},async t=>{
  const {connect}=await setup(t)
  const host=await connect(),guest=await connect()
  const race={type:'create',track:'talladega',stock:true,foot:true}
  host.send({...race,stock:false})
  assert.match((await host.read('error')).message,/Reload/)
  for(const settings of [{gridSize:22},{gridSize:33,track:'indy'},{driver:32},{driver:'3'}]){
    host.send({...race,...settings})
    await host.read('error')
  }
  host.send({...race,driver:31})
  const {code,gridSize}=await host.read('room')
  assert.equal(gridSize,33)
  guest.send({type:'join',code,foot:true,nord:true})
  assert.match((await guest.read('error')).message,/Talladega/)
  for(const selection of [{driver:32},{driver:-1},{track:'spa',otherDriver:999}]){
    guest.send({type:'join',code,stock:true,foot:true,...selection})
    assert.match((await guest.read('error')).message,/driver/)
  }
  guest.send({type:'join',code,driver:30,stock:true,foot:true})
  assert.deepEqual((await guest.read('room')).drivers,[31,30])
  assert.deepEqual((await host.read('room')).drivers,[31,30])
})

test('a room cannot mix old circuit-based cars with independently selected cars',{timeout:5000},async t=>{
  const {connect}=await setup(t)
  const legacy=await connect(),host=await connect()
  const capabilities={indy:true,nord:true,stock:true,foot:true}
  for(const invalid of [
    {series:'unknown'}, {series:null},
    {series:'stock',track:'spa',gridSize:12},
    {series:'formula',track:'talladega',gridSize:33},
    {series:'formula',track:'talladega',driver:23}
  ]){
    host.send({type:'create',...capabilities,...invalid})
    await host.read('error')
  }
  legacy.send({type:'create',track:'suzuka',...capabilities})
  assert.match((await legacy.read('error')).message,/Reload/)
  for(const [track,series] of [['talladega','formula'],['spa','stock'],['monaco','formula']]){
    const modern=await connect()
    modern.send({type:'create',...capabilities,track,series})
    const {code,gridSize}=await modern.read('room')
    assert.equal(gridSize,series==='stock'?33:22)
    legacy.send({type:'join',...capabilities,code})
    assert.match((await legacy.read('error')).message,/Reload/)
  }
})

test('a client with series support but no Sonoma layout must reload before joining',async t=>{
  const {connect}=await setup(t)
  const host=await connect(),guest=await connect()
  const caps={series:'stock',stock:true,foot:true}
  host.send({type:'create',...caps,track:'sonoma',sonoma:true})
  const {code}=await host.read('room')
  guest.send({type:'join',...caps,code,track:'talladega'})
  assert.match((await guest.read('error')).message,/Reload.*Sonoma/)
  guest.send({type:'join',...caps,code,track:'talladega',sonoma:true})
  assert.equal((await guest.read('room')).track,'sonoma')
})

test('a new client leaves a legacy server before it can assign a seat by track',async ()=>{
  let closed=false
  const old={ws:{send(){},close(){closed=true}},read:async()=>({
    type:'room',track:'talladega',gridSize:33,foot:true,slot:1,players:2,code:'ABCDEF'
  })}
  const guest=gameClient(old,{track:'talladega',series:'formula',gridSize:22,laps:3,
    level:'medium',drivers:[3],compounds:['soft']})
  guest.open('ABCDEF')
  await guest.receive('room')
  assert.equal(closed,true)
  assert.equal(guest.$('waiting').hidden,true)
  assert.match(guest.$('roomMessage').textContent,/updating/)
})

// Join from the other garage on the very same track. This catches driver
// and compound resolution that still compares circuit names or IDs.
for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco','sonoma']){
  for(const series of ['formula','stock']){
    test(series+' at '+track+' keeps the right grid, guest seat and start on both clients',{timeout:8000},async t=>{
      const {connect,advance}=await setup(t,true)
      const stock=series==='stock',gridSize=stock?33:22
      const options={track,series,gridSize,laps:3,level:'medium',drivers:[stock?30:20],compounds:['medium']}
      const host=gameClient(await connect(),options)
      const guest=gameClient(await connect(),{...options,series:stock?'formula':'stock',gridSize:stock?22:33,
        drivers:[1],compounds:['soft'],formulaDriver:21,stockDriver:31,
        stockTire:stock?'hard':'soft',formulaTire:stock?'soft':'hard'})
      const both=type=>Promise.all([host.receive(type),guest.receive(type)])
      host.open()
      await host.receive('room')
      const code=host.$('invite').textContent
      await host.$('copy').onclick()
      assert.equal(host.copied,origin+'/?series='+series+'&track='+track+'#room='+code)
      guest.open(code)
      await both('room')
      assert.equal(host.$('seats').textContent,guest.$('seats').textContent)
      assert.match(guest.$('roomSettings').textContent,stock?/Stock cars/:/Formula/)
      host.$('launch').onclick()
      await both('state')
      const roster=stock?host.app.Roster.stockEntries:host.app.Roster.entries
      for(const client of [host,guest]){
        assert.equal(client.app.track,track)
        assert.equal(client.app.cars.length,gridSize)
        assert.ok(client.app.cars.every(c=>!!c.stock===stock))
        assert.equal(client.app.cars.at(-1).name,roster.at(-2).name)
        assert.equal(client.app.cars.at(-2).name,roster.at(-1).name)
        assert.equal(client.app.cars.at(-2).compound,'hard')
        assert.ok(client.$('seats').textContent.includes(roster.at(-1).name))
      }
      const start=host.app.me.s
      advance(80)
      await both('state')
      assert.equal(host.snapshot.rows.length,gridSize)
      assert.deepEqual(host.snapshot,guest.snapshot)
      assert.equal(host.app.me.s>start,stock,'only stock cars move before the green')
      assert.equal(host.app.me.s,guest.app.cars.at(-1).s)
      host.app.Online.stop()
      guest.app.Online.stop()
    })
  }
}

test('a Formula guest uses their stock seat and both clients follow the full Talladega rolling grid',{timeout:10000},async t=>{
  const {connect,advance}=await setup(t,true)
  const options={laps:3,track:'talladega',gridSize:33,level:'hardcore',drivers:[31],compounds:['medium']}
  const host=gameClient(await connect(),options)
  const guest=gameClient(await connect(),{...options,track:'spa',gridSize:6,drivers:[2],stockDriver:30,stockTire:'hard'})
  const both=type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await both('room')
  assert.match(host.$('roomSettings').textContent,/Stock cars.*\n2 drivers \+ 31 AI/)
  assert.equal(host.$('seats').textContent,guest.$('seats').textContent)
  host.$('launch').onclick()
  const [initial]=await both('state')
  for(const client of [host,guest]){
    assert.equal(client.app.trackLength,4281)
    const field=client.app.cars
    assert.equal(field.filter(c=>c.stock&&!c.human).length,31)
    assert.equal(new Set(field.map(c=>c.number)).size,33)
    assert.equal(field[32].name,client.app.Roster.stockEntries[31].name)
    assert.equal(field[31].name,client.app.Roster.stockEntries[30].name)
    assert.equal(field[31].compound,'hard')
    assert.match(client.$('seats').textContent,new RegExp(field[31].name))
    assert.deepEqual(client.snapshot,host.snapshot)
  }
  const start=host.app.me.s
  advance(50)
  const [compact]=await both('state')
  assert.ok(compact<initial/2)
  assert.equal(host.snapshot.rows.length,33)
  assert.ok(host.snapshot.count>0&&host.app.me.s>start)
  const frame=host.app.me.s
  for(const client of [host,guest]){
    client.app.Online.advance(20)
    assert.ok(client.app.cars[32].s>frame,'moving grid must advance between snapshots while clock is zero')
  }
  host.controls.throttle=guest.controls.throttle=1
  for(let i=0;i<40&&host.snapshot.clock<.5;i++){
    await Promise.all([host.input(),guest.input()])
    advance(250)
    await both('state')
    assert.deepEqual(host.snapshot,guest.snapshot)
  }
  assert.ok(host.snapshot.clock>=.5&&host.app.me.v>0&&guest.app.me.v>0)
  assert.equal(host.app.cars[31].s,guest.app.me.s)
  assert.equal(guest.app.cars[32].s,host.app.me.s)
  assert.ok(!host.app.me.d.out&&!guest.app.me.d.out)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('a stock guest joins a Formula race with their saved Formula driver',{timeout:5000},async t=>{
  const {connect}=await setup(t,true)
  const options={laps:1,track:'spa',gridSize:12,level:'medium',drivers:[0],compounds:['soft']}
  const host=gameClient(await connect(),options)
  const guest=gameClient(await connect(),{...options,track:'talladega',gridSize:33,drivers:[31],formulaDriver:21,formulaTire:'medium'})
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await Promise.all([host.receive('room'),guest.receive('room')])
  host.$('launch').onclick()
  await Promise.all([host.receive('state'),guest.receive('state')])
  assert.equal(guest.app.cars.length,12)
  assert.ok(guest.app.cars.every(c=>!c.stock))
  assert.equal(guest.app.me.name,host.app.Roster.entries[21].name)
  assert.equal(guest.app.me.compound,'medium')
  assert.equal(host.app.cars[10].number,guest.app.me.number)
  assert.equal(guest.app.me.v,0)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('a stock incident reaches both clients through yellow, restart, green and clear',{timeout:10000},async t=>{
  // Set a pair up nose-to-tail on the straight, then introduce an incident
  // off the racing line. All phases are driven by the real 90 Hz server.
  const fixture={}
  const factory=new Function('fixture','options',roomSource()+`
    const race=onlineRace(options)
    count=-1
    Object.assign(cars.at(-1),{s:1300,t:0,v:50})
    Object.assign(cars.at(-2),{s:1306.7,t:0,v:50})
    fixture.incident=()=>{
      Object.assign(cars[0],{s:1000,t:-9.6,v:0})
      cars[0].d.out='Chassis failure'
    }
    return race
  `)
  const {connect,advance}=await setup(t,options=>factory(fixture,options))
  const settings={laps:1,track:'talladega',gridSize:33,level:'medium',drivers:[null],compounds:['medium']}
  const host=gameClient(await connect(),settings),guest=gameClient(await connect(),settings)
  const both=type=>Promise.all([host.receive(type),guest.receive(type)])
  host.open()
  await host.receive('room')
  guest.open(host.$('invite').textContent)
  await both('room')
  host.$('launch').onclick()
  await both('state')
  assert.notEqual(host.app.me.number,guest.app.me.number)
  host.controls.throttle=guest.controls.throttle=1
  async function tick(ms){
    await Promise.all([host.input(),guest.input()])
    advance(ms)
    await both('state')
    assert.equal(host.snapshot.rows.length,33)
    assert.deepEqual(host.snapshot.caution,guest.snapshot.caution)
    assert.deepEqual(host.app.caution,host.snapshot.caution)
    assert.deepEqual(guest.app.caution,host.snapshot.caution)
  }
  await tick(50)
  assert.ok(host.app.me.tow>0&&host.app.me.tow%5===0)
  assert.equal(guest.app.me.pushed,true)
  fixture.incident()
  await tick(50)
  assert.equal(host.app.me.tow,0)
  assert.equal(guest.app.me.pushed,false)
  const phases=[host.app.caution.phase]
  for(let i=0;i<60;i++){
    await tick(250)
    const phase=host.app.caution?.phase??null
    if(phase!==phases.at(-1))phases.push(phase)
  }
  assert.deepEqual(phases,['yellow','restart','green',null])
  assert.ok(host.app.me.v>45&&guest.app.me.v>45)
  host.app.Online.stop()
  guest.app.Online.stop()
})

test('two Talladega races and a full Formula field occupy the shared room budget',{timeout:6000},async t=>{
  const {connect}=await setup(t)
  async function start(gridSize){
    const host=await connect(),guest=await connect()
    host.send({type:'create',track:gridSize===33?'talladega':'spa',stock:true,gridSize})
    guest.send({type:'join',code:(await host.read('room')).code,stock:true})
    await Promise.all([host.read('room'),guest.read('room')])
    host.send({type:'start'})
    return {host,guest}
  }
  const rooms=[]
  for(const n of [33,33,22]){
    const pair=await start(n)
    await Promise.all([pair.host.read('state'),pair.guest.read('state')])
    rooms.push(pair)
  }
  const {host,guest}=await start(6)
  assert.equal((await host.read('error')).retry,true)
  const freed=rooms.pop()
  freed.host.ws.close()
  await freed.guest.read('left')
  freed.guest.ws.close()
  await freed.guest.closed
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
})

test('the host can start both drivers on foot and the guest cannot override the start',{timeout:5000},async t=>{
  const {connect}=await setup(t,true)
  const host=await connect(),guest=await connect()
  for(const options of [{foot:false,footStart:true},{foot:true,footStart:'true'}]){
    host.send({type:'create',...options})
    assert.match((await host.read('error')).message,/on-foot start/)
  }
  host.send({type:'create',foot:true,footStart:true,gridSize:6})
  const {code}=await host.read('room')
  guest.send({type:'join',code,foot:true,footStart:false})
  for(const peer of [host,guest])assert.equal((await peer.read('room')).footStart,true)
  host.send({type:'start'})
  const {state}=await host.read('state')
  assert.deepEqual((await guest.read('state')).state,state)
  assert.equal(state.cars.filter(c=>c.walk?.post&&c.engineOff&&c.v===0).length,2)
})

test('a room with karts rejects legacy peers and refuses unadvertised kart input',{timeout:5000},async t=>{
  const {connect}=await setup(t,true)
  const host=await connect(),guest=await connect()
  host.send({type:'create',foot:true,footStart:true})
  const {code}=await host.read('room')
  guest.send({type:'join',code,foot:true,karts:true})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({type:'join',code,foot:true})
  await Promise.all([host.read('room'),guest.read('room')])
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
  for(const action of ['kart','fun']){
    guest.send({type:'input',seq:1,action,actionSeq:1,turn:0,throttle:0})
    assert.match((await guest.read('error')).message,/Invalid driver input/)
  }
})

for(const series of ['formula','stock']){
  test(series+' kart dash shares two real drives, scoring, horn, braking and exit over compact sockets',{timeout:12000},async t=>{
    const factory=new Function('options',roomSource()+`
      const race=onlineRace({...options,footStart:true})
      for(const c of cars)if(!c.human)c.finished=true
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,factory,series)
    const peers=[host,guest],homes=peers.map(p=>p.app.me.s)
    const compare=()=>{
      for(const [i,p] of peers.entries()){
        const a=p.app.me,b=peers[1-i].app.cars[a.id]
        assert.equal(a.s,homes[i])
        assert.equal(a.completed,0)
        assert.deepEqual(a.kart,b.kart)
        assert.equal(a.kart.occupied,!!a.walk?.kart)
      }
    }
    for(const p of peers)p.app.Online.action('kart')
    await tick(50,{kart:{v:500},points:100,kartBest:1})
    compare()
    assert.equal(host.app.me.kart.v,0)
    assert.equal(host.app.me.crew.points,0)
    const chassis=host.app.me.kart
    host.controls.throttle=1
    guest.controls.throttle=.8
    for(const p of peers)p.controls.walkX=1
    host.app.Online.action('use')
    await tick(100)
    compare()
    assert.ok(guest.app.cars[host.app.me.id].kart.horn>0)
    assert.equal(chassis.steer,0)
    assert.equal(chassis.pedal,1)
    assert.equal(guest.app.me.kart.pedal,.8)
    for(let j=0;j<43;j++)await tick(250)
    compare()
    assert.equal(host.app.me.kart,chassis,'keep the camera and audio tracking the same chassis')
    assert.ok(chassis.result>8000&&chassis.result<guest.app.me.kart.result)
    for(const p of peers){
      assert.equal(p.app.me.crew.kartBest,p.app.me.kart.result)
      assert.equal(p.app.me.crew.points,5)
      p.controls.throttle=0
      p.app.Online.action('kart')
    }
    await tick(100)
    assert.equal(host.app.me.kart.stopping,true)
    for(let j=0;j<12;j++)await tick(250)
    compare()
    for(const p of peers){
      assert.ok(!p.app.me.walk.kart&&!p.app.me.kart.occupied)
      assert.equal(p.app.me.kart.v,0)
      p.app.Online.stop()
    }
  })
}

for(const series of ['formula','stock']){
  test(series+' shares a band, a fill, Comet flight and aerial points on compact sockets',{timeout:10000},async t=>{
    const factory=new Function('options',roomSource()+`
      const race=onlineRace({...options,footStart:true})
      for(const c of cars)if(!c.human)c.finished=true
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,factory,series)
    const self=host.app.me,friend=guest.app.me,mirror=guest.app.cars[self.id]
    host.app.Online.action('guitar')
    await tick(100)
    guest.app.Online.action('drums')
    host.app.Online.action('use')
    await tick(100)
    assert.equal(self.walk.beat,friend.walk.beat)
    assert.equal(friend.walk.instrument,'drums')
    assert.equal(mirror.walk.instrument,'guitar')
    assert.equal(mirror.walk.strike,1)
    assert.ok(mirror.walk.accent>0)
    host.app.Online.action('comet')
    await tick(50)
    assert.equal(mirror.walk.instrument,null)
    assert.ok(mirror.kart.comet)
    host.app.Online.action('fun')
    await tick(50)
    assert.deepEqual(self.midway.ball,mirror.midway.ball)
    host.controls.boost=true
    host.controls.throttle=1
    for(let i=0;i<5;i++)await tick(200)
    assert.ok(self.kart.z>2&&self.kart.boosting&&self.kart.boost<1)
    assert.equal(self.kart.aerials,1)
    assert.equal(mirror.crew.points,3)
    assert.deepEqual(self.kart,mirror.kart)
    host.controls.boost=false
    await tick(100)
    assert.ok(!mirror.kart.boosting)
    host.app.Online.stop()
  })
}

test('two clients agree on putting out a fire and evacuating a human driver',{timeout:10000},async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace({...options,footStart:true})
    for(const c of cars)if(!c.human)c.finished=true
    const wreck=cars.at(-2)
    Object.assign(me.walk,{s:600,t:2.5})
    Object.assign(wreck,{s:600,t:0,v:0,u:0,walk:null,retired:2})
    Object.assign(wreck.d,{out:'Engine fire',fire:true,engine:1})
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,factory)
  const helper=host.app.me,patient=guest.app.me
  host.app.Online.action('spray')
  await tick(150)
  assert.ok(guest.app.cars[helper.id].rescue.spray>0)
  for(let i=0;i<4;i++)await tick()
  assert.equal(patient.d.fire,false)
  assert.equal(helper.crew.points,3)
  host.app.Online.action('rescue')
  await tick(100)
  assert.equal(patient.rescue.by,helper.id)
  assert.equal(helper.rescue.drag,patient.id)
  host.controls.walkX=1
  for(let i=0;i<20&&!patient.rescue.safe;i++)await tick()
  assert.equal(patient.rescue.safe,true)
  assert.equal(patient.d.out,'Engine fire')
  assert.equal(helper.crew.points,9)
  assert.deepEqual(patient.rescue,host.app.cars[patient.id].rescue)
  host.app.Online.stop()
})

test('compact clients share a pad change before acknowledgement and chain on the band clock',async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace({...options,footStart:true})
    for(const c of cars)if(!c.human)c.finished=true
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,factory)
  const lead=host.app.me,drummer=guest.app.me
  host.app.Online.action('guitar')
  guest.app.Online.action('drums')
  await tick(100)
  host.controls.jamHold=guest.controls.jamHold=true
  host.app.Online.action('lead1')
  host.app.Online.action('lead2')
  host.app.Online.action('lead3')
  guest.app.Online.action('use')
  await tick(50)
  assert.equal(lead.walk.phrase,1)
  await tick(50)
  assert.deepEqual([lead.walk.phrase,drummer.walk.phrase],[3,1])
  assert.equal(lead.walk.strike,2)
  for(let i=0;i<9;i++)await tick(250)
  assert.deepEqual([lead.walk.phrase,drummer.walk.phrase],[3,2])
  assert.ok(lead.walk.chaining&&drummer.walk.chaining)
  assert.equal(drummer.walk.beat,lead.walk.beat)
  host.controls.jamHold=guest.controls.jamHold=false
  for(let i=0;i<8;i++)await tick(250)
  assert.deepEqual([lead.walk.phrase,drummer.walk.phrase],[0,0])
  assert.deepEqual([lead.walk.strike,drummer.walk.strike],[3,2])
  host.app.Online.stop()
})

test('gear rooms keep drills offline, reject malformed commands and release stale holds',async t=>{
  const {connect,engine,advance}=await setup(t)
  const [host,guest]=await Promise.all([connect(),connect()])
  const options={foot:true,karts:true,extras:true,maxPlayers:4}
  host.send({type:'create',...options})
  const {code}=await host.read('room')
  guest.send({type:'join',...options,code})
  await Promise.all([host.read('room'),guest.read('room')])
  host.send({type:'start'})
  await Promise.all([host.read('state'),guest.read('state')])
  const cmd={type:'input',turn:0,throttle:1,seq:1,actionSeq:1}
  for(const invalid of [{action:'drill'},{boost:1},{boost:'true'},{jamHold:1},{action:'lead5'}]){
    guest.send({...cmd,...invalid})
    assert.match((await guest.read('error')).message,/Invalid driver input/)
  }
  guest.send({...cmd,boost:true,jamHold:true,action:'jump'})
  const flushed=once(guest.ws,'pong')
  guest.ws.ping()
  await flushed
  advance(50)
  await host.read('state')
  assert.equal(engine.inputs[1].boost,true)
  assert.equal(engine.inputs[1].jamHold,true)
  advance(460)
  await host.read('state')
  assert.equal(engine.inputs[1].boost,false)
  assert.equal(engine.inputs[1].jamHold,false)
})

test('park separation, quick double jump and ejection survive compact acknowledgements',{timeout:10000},async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace({...options,footStart:true})
    for(const c of cars)if(!c.human)c.finished=true
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,factory)
  const pilot=host.app.me,remote=guest.app.cars[pilot.id]
  for(const p of [host,guest])p.app.Online.action('comet')
  await tick(100)
  host.app.Online.action('park')
  await tick(100)
  assert.ok(remote.kart.park&&!guest.app.me.kart.park)
  host.app.Online.action('jump')
  host.controls.turn=-1
  host.app.Online.action('jump')
  host.controls.turn=0
  await tick(60)
  await tick(60)
  assert.ok(remote.kart.flip>0&&remote.kart.flipX===-1&&remote.kart.flipY===0)
  assert.equal(remote.kart.flip,pilot.kart.flip)
  const serial=remote.kart.serial
  host.app.Online.action('eject')
  await tick(65)
  assert.ok(remote.kart.pilot&&!remote.kart.occupied&&remote.walk.kart)
  for(let i=0;i<25&&!remote.kart.burst;i++)await tick(100)
  assert.ok(remote.kart.burst>0&&remote.kart.reboot>0)
  for(let i=0;i<11;i++)await tick(200)
  assert.ok(remote.kart.park&&remote.kart.occupied&&remote.kart.serial>serial&&!remote.d.out)
  host.app.Online.action('park')
  await tick(90)
  assert.ok(!remote.kart.park&&!remote.walk.hit&&!guest.app.me.kart.park)
  host.app.Online.stop()
})

test('the same joint pose and loose gear reach both sides of a real socket hit',{timeout:10000},async t=>{
  const factory=new Function('options',roomSource()+`
    const race=onlineRace({...options,footStart:true})
    for(const c of cars)if(!c.human)c.finished=true
    me.walk.s=135;me.walk.t=.24
    const guest=cars.at(-2)
    guest.walk.s=100;guest.walk.t=0
    return race
  `)
  const {host,guest,tick}=await indyRoom(t,factory)
  const w=()=>host.app.me.walk,mirror=()=>guest.app.cars[host.app.me.id].walk
  host.app.Online.action('drums')
  guest.app.Online.action('comet')
  guest.controls.throttle=1
  await tick(90)
  assert.equal(w().instrument,'drums')
  for(let i=0;i<35&&!w().hit;i++)await tick(100)
  assert.ok(w().hit&&w().bones.length===45)
  assert.equal(mirror().gear.length,6)
  const pose=mirror().bones.slice()
  // Both viewers interpolate one confirmed sample behind the server.
  await tick(90)
  await tick(90)
  assert.notDeepEqual(mirror().bones,pose)
  assert.deepEqual(mirror().gear,w().gear)
  assert.ok(mirror().gear.some(g=>g.z>.1))
  host.app.Online.stop()
})

for(const series of ['stock','formula']){
  test(series+' two sockets agree on a star hit, AI dispatch, player revive and a second AI-only revive',{timeout:12000},async t=>{
    const fixture={}
    const factory=new Function('options','fixture',roomSource('recovery','temper','rockets')+`
      const race=onlineRace({...options,footStart:true})
      for(const car of cars)if(!car.human)car.finished=true
      const h=cars.at(-1),g=cars.at(-2)
      Object.assign(h.walk,{s:322,t:0,yaw:0})
      Object.assign(g.walk,{s:330,t:0,yaw:0})
      fixture.approach=()=>Object.assign(h.walk,{s:g.walk.s,t:1})
      fixture.again=()=>Foot.knock(g,cars,{s:g.walk.s-1,t:g.walk.t})
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,opts=>factory(opts,fixture),series)
    const h=host.app.me,g=guest.app.me
    host.app.Online.action('rocket')
    await tick(50)
    assert.ok(h.rockets.wait>3)
    assert.deepEqual(h.rockets,guest.app.cars[h.id].rockets)
    await tick(150)
    assert.ok(g.walk.hit)
    guest.app.Online.action('medic')
    await tick(120)
    assert.equal(g.recovery.truck.stage,'drive')
    assert.deepEqual(g.recovery,host.app.cars[g.id].recovery)
    for(let i=0;i<6;i++)await tick()
    fixture.approach()
    host.app.Online.action('rescue')
    await tick(100)
    assert.equal(g.recovery.by,h.id)
    assert.equal(h.rescue.reviving,g.id)
    assert.deepEqual(g.recovery,host.app.cars[g.id].recovery)
    for(let i=0;i<7;i++)await tick()
    assert.ok(g.walk.shield&&!g.walk.hit&&!g.d.out)
    assert.equal(h.crew.points,6)
    assert.equal(h.rescue.reviving,null)
    for(let i=0;i<28;i++)await tick()
    fixture.again()
    await tick()
    guest.app.Online.action('medic')
    const stages=new Set()
    for(let i=0;i<58;i++){
      await tick()
      assert.deepEqual(g.recovery,host.app.cars[g.id].recovery)
      if(g.recovery?.truck)stages.add(g.recovery.truck.stage)
    }
    assert.deepEqual([...stages],['drive','park','walk','aid','return','leave'])
    assert.ok(!g.walk.hit&&!g.d.out)
    assert.equal(h.crew.points,6)
    assert.ok(!host.app.Online.ended&&!guest.app.Online.ended)
    host.app.Online.stop();guest.app.Online.stop()
  })

  test(series+' outer-rail launch, bounce and return to control agree on both sockets',{timeout:10000},async t=>{
    const factory=new Function('options',roomSource('recovery','temper','rockets')+`
      const race=onlineRace({...options,footStart:true})
      for(const car of cars)if(!car.human)car.finished=true
      Object.assign(me.walk,{s:400,t:Foot.wall(400,1)-1})
      Object.assign(cars.at(-2).walk,{s:400,t:-1})
      return race
    `)
    const {host,guest,tick}=await indyRoom(t,factory,series)
    const h=host.app.me,g=guest.app.me
    const rail=host.app.Foot.wall(400,1)
    host.controls.walkX=1
    host.app.Online.action('jump')
    // indyRoom compares both clients' complete walking states each tick.
    for(let i=0;i<7;i++)await tick(100)
    assert.ok(h.walk.safe&&!h.walk.jump&&h.walk.t>rail)
    for(let i=0;i<13;i++)await tick(100)
    assert.ok(!h.walk.gust&&h.walk.t>rail+10,'keep running beyond the ordinary refuge')
    for(let i=0;i<4&&!h.walk.gust;i++)await tick(100)
    const start=h.walk.gust
    assert.ok(start&&start.side===1&&start.startS===400&&start.startT>rail)
    assert.ok(Number.isFinite(start.endS)&&Math.abs(start.endT)<rail)
    host.controls.walkX=0
    guest.controls.walkY=1
    const pose=h.walk.bones
    let peak=0,bounced=false
    for(let i=0;i<34&&h.walk.gust;i++){
      await tick(100)
      const packet=guest.snapshot.rows[h.id][9].walk
      assert.deepEqual(packet,host.snapshot.rows[h.id][9].walk)
      assert.ok(!packet.hit&&!h.d.out&&!h.recovery,'the stunt is not a retirement')
      if(!packet.gust)break
      const a=packet.gust
      assert.ok(packet.safe&&a.age>start.age&&a.air===start.air)
      assert.ok(packet.bones.length===45&&packet.bones.every(Number.isFinite))
      peak=Math.max(peak,packet.z)
      if(a.age>a.air&&packet.z>.2)bounced=true
      if(packet.z>10)assert.notDeepEqual(packet.bones,pose)
      assert.ok(!g.walk.gust&&!g.walk.z&&!g.walk.hit,'the other runner stays grounded')
    }
    assert.ok(peak>10&&bounced&&g.walk.s>410)
    assert.ok(!h.walk.gust&&!h.walk.bones&&!h.walk.safe&&h.walk.shield>0)
    assert.equal(h.walk.z,0)
    const landed=h.walk.s
    host.controls.walkY=1
    await tick(200)
    assert.ok(h.walk.s>landed+1&&!h.walk.hit)
    assert.ok(!host.app.Online.ended&&!guest.app.Online.ended)
    host.app.Online.stop();guest.app.Online.stop()
  })
}

test('Total Chaos rejects unsupported clients and changes only the sender’s ride before launch',{timeout:6000},async t=>{
  const {connect,advance}=await setup(t,true)
  const host=await connect(),guest=await connect()
  const caps={series:'chaos',chaos:true,foot:true,karts:true,stunts:true,extras:true,maxPlayers:4}
  for(const choice of [{chaos:false},{driver:4},{gridSize:33}]){
    host.send({type:'create',...caps,...choice})
    assert.match((await host.read('error')).message,/Reload|driver|settings/)
  }
  host.send({type:'create',...caps,driver:3})
  const {code,gridSize,chaos}=await host.read('room')
  assert.ok(chaos&&gridSize===12)
  guest.send({type:'join',...caps,code,series:'formula',chaos:false})
  assert.match((await guest.read('error')).message,/Reload/)
  guest.send({type:'join',...caps,code,driver:3})
  for(const peer of [host,guest])assert.deepEqual((await peer.read('room')).drivers,[3,3])
  for(const driver of [null,4,'1',-2]){
    guest.send({type:'ride',driver})
    assert.match((await guest.read('error')).message,/ride/)
  }
  guest.send({type:'ride',driver:2,slot:0})
  for(const peer of [host,guest])assert.deepEqual((await peer.read('room')).drivers,[3,2])
  host.send({type:'start'})
  async function check(){
    for(const peer of [host,guest]){
      const {cars}= (await peer.read('state')).state
      assert.deepEqual(cars.slice(-2).map(c=>c.kind),['chariot','pod'])
      assert.equal(new Set(cars.slice(0,-2).map(c=>c.kind)).size,4)
    }
  }
  await check()
  guest.send({type:'ride',driver:0})
  guest.ws.ping()
  await once(guest.ws,'pong')
  advance(100)
  await check()
})

test('four Total Chaos clients choose independently via invites and share surge and boost on compact sockets',{timeout:12000},async t=>{
  const {connect,advance}=await setup(t,true)
  const opts={track:'indy',series:'chaos',gridSize:12,laps:1,level:'medium',drivers:[3],compounds:['medium']}
  const peers=[]
  const all=type=>Promise.all(peers.map(p=>p.receive(type)))
  for(const choice of [opts,{series:'stock',drivers:[30],chaosDriver:3},{series:'formula',drivers:[20],chaosDriver:3},opts]){
    const p=gameClient(await connect(),{...opts,...choice})
    const code=peers[0]?.$('invite').textContent
    if(code){
      p.app.state='grid';p.invite(code)
      assert.equal(p.$('code').value,code)
      p.app.state='run'
    }
    p.open(code)
    peers.push(p)
    await all('room')
    assert.equal(p.$('chaosLobby').hidden,false)
    assert.equal(p.$('chaosPick').value,'3')
  }
  const [host]=peers
  await host.$('copy').onclick()
  assert.match(host.copied,/series=chaos&track=indy#room=/)
  assert.equal(host.$('seats').textContent.match(/Pod/g).length,4)
  for(const i of [0,1,2]){
    const pick=peers[i].$('chaosPick')
    pick.value=String(i)
    pick.onchange()
  }
  for(let i=0;i<3;i++)await all('room')
  for(const [i,p] of peers.entries()){
    assert.equal(p.$('chaosPick').value,String(i))
    assert.equal(p.$('launch').hidden,i!==0)
    assert.match(p.$('roomSettings').textContent,/Total Chaos/)
    for(const name of ['Formula','Stock','Chariot','Pod'])assert.ok(p.$('seats').textContent.includes(name))
  }
  host.$('launch').onclick()
  await all('state')
  for(const [i,p] of peers.entries()){
    const field=p.app.cars
    assert.equal(field.length,12)
    assert.equal(new Set(field.map(c=>c.number)).size,12)
    assert.equal(new Set(field.slice(0,8).map(c=>c.kind)).size,4)
    assert.equal(p.app.me.kind,['formula','stock','chariot','pod'][i])
    assert.ok(field.every(c=>!!c.stock===(c.kind==='stock')))
    assert.deepEqual(field.map(c=>c.number),host.app.cars.map(c=>c.number))
  }
  async function tick(){
    await Promise.all(peers.map(p=>p.input()))
    advance(200)
    await all('state')
    for(const p of peers)assert.deepEqual(p.snapshot,host.snapshot)
  }
  for(let i=0;i<36;i++)await tick()
  for(const p of peers)Object.assign(p.controls,{throttle:1,boost:true})
  await tick()
  await tick()
  for(const p of peers){
    assert.ok(p.app.me.v>0)
    for(const c of p.app.cars.slice(-4)){
      if(c.kind==='chariot'||c.kind==='pod')assert.ok(c.boosting&&c.energy<1)
      else assert.equal(c.boosting,undefined)
    }
  }
  peers[2].controls.boost=false
  await tick()
  assert.ok(!host.app.cars.at(-3).boosting&&host.app.cars.at(-4).boosting)
  for(const p of peers)p.app.Online.stop()
})

test('Total Chaos players only starts on foot with identical chariots and no placeholder cars',{timeout:6000},async t=>{
  const {connect}=await setup(t,true)
  const host=await connect(),guest=await connect()
  const caps={series:'chaos',chaos:true,foot:true,karts:true,stunts:true,extras:true,maxPlayers:4,driver:2}
  host.send({type:'create',...caps,noAI:true,footStart:true})
  const {code}=await host.read('room')
  guest.send({type:'join',...caps,code})
  for(const p of [host,guest]){
    const room=await p.read('room')
    assert.ok(room.footStart&&room.noAI&&room.gridSize===2)
  }
  host.send({type:'start'})
  for(const p of [host,guest]){
    const {cars}= (await p.read('state')).state
    assert.equal(cars.length,2)
    assert.ok(cars.every(c=>c.kind==='chariot'&&c.engineOff&&c.walk?.post&&!c.walk.hit))
  }
})
