'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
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
  const app=createRaceServer({factory:real?raceFactory():factory,now:()=>time,manual:true})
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
      send:msg=>ws.send(JSON.stringify(msg)),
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

test('host owns settings, guest can be replaced, empty seats and unknown codes cannot start',{timeout:4000},async t=>{
  const {connect}=await setup(t)
  const host=await connect(),guest=await connect(),extra=await connect()
  for(const bad of [{laps:9},{track:'oval'},{level:1},{driver:20},{compound:'wet'}]){
    host.send({type:'create',...bad})
    await host.read('error')
  }
  host.send({type:'create',laps:3,level:'basic',driver:0})
  const {code,track,slot,players}=await host.read('room')
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
  assert.deepEqual([track,slot,players],['spa',0,1])
  host.send({type:'start'})
  // The 6th invalid request closes an abusive sender.
  await host.read('error')
  assert.equal((await host.closed)[0],1008)
  guest.send({type:'join',code})
  await guest.read('error')
  guest.send({type:'create'})
  const room=await guest.read('room')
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

test('same state, ordered inputs, neutral after timeout, guest retirement and finish',{timeout:4000},async t=>{
  const {connect,engine,advance}=await setup(t)
  const host=await connect(), guest=await connect()
  host.send({type:'create',track:'laguna',driver:7,compound:'hard',laps:5,level:'hardcore'})
  const {code}=await host.read('room')
  guest.send({type:'join',code,driver:7,compound:'soft',laps:10})
  await guest.read('room')
  await host.read('room')
  host.send({type:'start'})
  const start=await host.read('state')
  assert.deepEqual(start,await guest.read('state'))
  assert.equal(start.frame,0)
  assert.deepEqual(engine.options,{track:'laguna',drivers:[7,7],compounds:['hard','soft'],laps:5,level:'hardcore'})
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
  assert.deepEqual(engine.inputs[0],{turn:.2,throttle:1,box:'soft',repair:true,disconnected:false})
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
  const spa=factory({...options,track:'spa'})
  const laguna=factory({...options,track:'laguna'})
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
  assert.ok(laguna.snapshot().cars[4].v>0)
  assert.equal(laguna.snapshot().cars[5].v,0)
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
  assert.equal(state.cars[5].d.out,'Disconnected')
  assert.equal(state.cars[4].compound,'hard')
  assert.ok(state.cars[4].v>0)
})
