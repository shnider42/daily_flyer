'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {WebSocket}=require('ws')
const {createRaceServer}=require('./server.cjs')
const Chariot=require('./chariot.cjs')
const Race=require('../public/chariot/race.js')

const create={type:'create',wire:1,team:6,laps:3,difficulty:'normal'}
const join=(code,team=6)=>({type:'join',wire:1,team,code})
const input=(seq,opts={})=>({type:'input',seq,steer:0,push:0,brake:0,...opts})
const limit={timeout:6000}

// Real sockets and real race physics, but only the test advances the clock.
async function setup(t){
  let ms=0
  const app=createRaceServer({manual:true,now:()=>ms})
  app.http.listen(0,'127.0.0.1')
  await once(app.http,'listening')
  t.after(()=>app.close())
  async function client(path='/chariot',origin='http://127.0.0.1:8080'){
    const ws=new WebSocket('ws://127.0.0.1:'+app.http.address().port+path,{origin})
    const closed=once(ws,'close').catch(()=>[])
    const queue=[],waiting=[]
    ws.on('message',wire=>{
      const packet=JSON.parse(wire)
      if(waiting.length)waiting.shift()(packet)
      else queue.push(packet)
    })
    await once(ws,'open')
    return {
      closed,ws,send:m=>ws.send(JSON.stringify(m)),
      async flush(){ws.ping();await once(ws,'pong')},
      async read(type){
        const m=queue.length?queue.shift():await new Promise(resolve=>waiting.push(resolve))
        assert.equal(m.type,type,JSON.stringify(m))
        return m
      }
    }
  }
  const tick=dt=>{ms+=dt;app.tick()}
  async function start(n=2,options={}){
    const peers=[await client()]
    const host=peers[0]
    host.send({...create,...options})
    let room=await host.read('room')
    for(let i=1;i<n;i++){
      const next=await client()
      peers.push(next)
      next.send(join(room.code))
      const update=await Promise.all(peers.map(p=>p.read('room')))
      room=update[0]
      assert.deepEqual(update.map(u=>u.slot),peers.map((_,j)=>j))
      assert.ok(update.every(u=>u.players===peers.length&&u.teams.length===u.players))
    }
    host.send({type:'start'})
    async function frame(dt=0){
      if(dt)tick(dt)
      const packets=await Promise.all(peers.map(p=>p.read('state')))
      for(const m of packets)assert.deepEqual(m,packets[0])
      return packets[0]
    }
    const first=await frame()
    function team(packet,i){
      const row=packet.state.rows[room.teams[i]]
      assert.equal(row.length,room.fields.length)
      return Object.fromEntries(room.fields.map((field,j)=>[field,row[j]]))
    }
    async function go(){
      let packet
      for(let i=0;i<12;i++)packet=await frame(250)
      if(packet.count>0)packet=await frame(50)
      assert.equal(packet.count,0)
      return packet
    }
    return {host,peers,room,first,frame,go,team}
  }
  return {client,tick,start,heartbeat:app.heartbeat}
}

test('room types are isolated, origins checked and host settings validated',limit,async t=>{
  const {client,tick,heartbeat}=await setup(t)
  await assert.rejects(client('/chariot','https://dfe-pocket-formula.onrender.com.example.org'),/403/)
  const host=await client('/chariot','https://dfe-pocket-formula.onrender.com')
  for(const bad of [{wire:2},{laps:10},{team:8},{difficulty:'expert'},{footStart:'true'}]){
    host.send({...create,...bad})
    await host.read('error')
  }
  host.send(create)
  const {code}=await host.read('room')
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
  host.send({type:'start'})
  assert.equal((await host.read('error')).retry,true)
  const car=await client('/ws')
  car.send({type:'join',code,wire:2})
  await car.read('error')
  car.send({type:'create',wire:2})
  const foreign=await car.read('room')
  const other=await client()
  other.send(join(foreign.code))
  await other.read('error')
  tick(600001);heartbeat()
  assert.match((await host.read('error')).message,/expired/)
  assert.equal((await host.closed)[0],1000)
})

test('lobby seats stay unique and compact when a guest departs, closing with the host',limit,async t=>{
  const {client}=await setup(t)
  const host=await client(),a=await client(),b=await client()
  host.send({...create,team:7,laps:7,footStart:true})
  const {code}=await host.read('room')
  a.send({...join(code.toLowerCase(),7),laps:1,footStart:false})
  const assigned=await a.read('room')
  assert.equal(assigned.footStart,true)
  assert.equal(assigned.laps,7)
  assert.deepEqual((await host.read('room')).teams,[7,0])
  b.send(join(code,7))
  assert.equal((await b.read('room')).slot,2)
  assert.deepEqual((await host.read('room')).teams,[7,0,1])
  b.send({type:'start'})
  await b.read('error')
  a.ws.close()
  assert.deepEqual((await host.read('room')).teams,[7,1])
  assert.equal((await b.read('room')).slot,1)
  host.ws.close()
  assert.match((await b.read('error')).message,/host left/)
})

test('eight drivers share the countdown and receive identical authoritative snapshots',limit,async t=>{
  const {client,start}=await setup(t)
  const {peers,room,first,frame,go,team}=await start(8)
  assert.deepEqual(room.teams,[6,7,0,1,2,3,4,5])
  assert.equal(first.count,3)
  assert.equal(first.frame,0)
  assert.equal(first.state.time,0)
  assert.ok(peers.every((_,i)=>team(first,i).human))
  assert.ok(!room.fields.includes('brain'))
  const extra=await client()
  extra.send(join(room.code))
  await extra.read('error')
  const a=await frame(46)
  assert.equal(a.frame,4)
  assert.equal(a.state.time,0)
  assert.ok(a.count<3)
  await go()
  const guest=peers[4]
  guest.send(input(3,{push:1,id:6,s:99999,hp:500,disconnected:true}))
  guest.send(input(2,{brake:1}))
  await guest.flush()
  const b=await frame(95)
  assert.deepEqual(b.ack,[-1,-1,-1,-1,3,-1,-1,-1])
  assert.equal(team(b,4).push,1)
  assert.equal(team(b,0).push,0)
  assert.equal(team(b,4).hp,100)
  assert.ok(team(b,4).s<9)
  assert.ok(!team(b,4).out)
  const c=await frame(470)
  assert.equal(team(c,4).push,0)
})

test('the server applies a brief dismount once, ignores retransmits and controls only the chosen runner',limit,async t=>{
  const {start}=await setup(t)
  const {host,frame,go,team}=await start()
  await go()
  host.send(input(1,{action:'toggle',actionSeq:1}))
  host.send(input(2))
  await host.flush()
  let m=await frame(100)
  assert.deepEqual(m.actions,[1,0])
  assert.ok(team(m,0).walk)
  assert.equal(team(m,1).walk,null)
  const before=team(m,0)
  host.send(input(3,{action:'toggle',actionSeq:1,walkY:1,push:1}))
  await host.flush()
  m=await frame(150)
  const after=team(m,0)
  assert.equal(after.s,before.s)
  assert.ok(after.walk.s>before.walk.s)
  host.send(input(4,{action:'roll',actionSeq:2,walkY:1}))
  await host.flush()
  m=await frame(55)
  assert.ok(team(m,0).walk.roll>0)
  assert.deepEqual(m.actions,[2,0])
})

test('foot starts leave the carts on the grid until each player runs up and boards',limit,async t=>{
  const {start}=await setup(t)
  const {host,room,first,frame,go,team}=await start(2,{footStart:true})
  assert.equal(room.footStart,true)
  assert.equal(first.state.footStart,true)
  const initial=team(first,0)
  assert.ok(initial.startRun&&initial.walk&&initial.walk.s<initial.s)
  await go()
  let m=first
  for(let seq=1;seq<=40;seq++){
    host.send(input(seq,{walkY:1,push:1}))
    await host.flush()
    m=await frame(100)
    assert.equal(team(m,0).s,initial.s)
    if(Race.canMount(team(m,0)))break
  }
  assert.ok(Race.canMount(team(m,0)))
  host.send(input(41,{action:'toggle',actionSeq:1}))
  await host.flush()
  m=await frame(100)
  assert.equal(team(m,0).walk,null)
  assert.equal(team(m,0).startRun,false)
  assert.ok(team(m,1).walk)
})

test('leaving a live room retires just that team; the last human can end the race',limit,async t=>{
  const {start,client,tick}=await setup(t)
  const {host,peers,go,team,room}=await start(2,{footStart:true})
  await go()
  const guest=peers[1]
  host.ws.close()
  assert.equal((await guest.read('left')).slot,0)
  tick(100)
  const m=await guest.read('state')
  assert.ok(team(m,0).out&&team(m,0).retired)
  assert.equal(m.ended,false)
  const late=await client()
  late.send(join(room.code))
  await late.read('error')
  guest.send(input(1,{action:'retire',actionSeq:1}))
  await guest.flush()
  tick(50)
  const last=await guest.read('state')
  assert.ok(last.ended&&last.state.done&&team(last,1).retired)
  assert.equal((await guest.closed)[0],1000)
})

test('invalid commands never reach physics; repeated bad input closes the sender',limit,async t=>{
  const {start}=await setup(t)
  const {host}=await start()
  for(const bad of [{seq:-1},{push:2},{walkY:null},{bash:1},{action:'move',actionSeq:1},{steer:'0'}]){
    host.send(input(1,bad))
    await host.read('error')
  }
  assert.equal((await host.closed)[0],1008)
})

test('a full car server refuses chariot launches without losing the waiting room',limit,async t=>{
  const {client}=await setup(t)
  for(let i=0;i<4;i++){
    const a=await client('/ws'),b=await client('/ws')
    a.send({type:'create',wire:2,gridSize:22})
    b.send({type:'join',wire:2,code:(await a.read('room')).code})
    await Promise.all([a.read('room'),b.read('room')])
    a.send({type:'start'})
    await Promise.all([a.read('state'),b.read('state')])
  }
  const host=await client(),guest=await client()
  host.send(create)
  guest.send(join((await host.read('room')).code))
  await Promise.all([host.read('room'),guest.read('room')])
  host.send({type:'start'})
  assert.equal((await host.read('error')).retry,true)
  guest.ws.close()
  assert.equal((await host.read('room')).players,1)
})

for(const footStart of [true,false])test(footStart?
  'exploring on foot cannot keep a shared room open indefinitely':
  'the first finisher keeps the win while remaining runners have another minute',()=>{
  const teams=Race.teams.map((_,i)=>i)
  const options={teams,laps:1,difficulty:'normal',footStart}
  let fields
  Chariot.lobby({peers:[{}],options},(_,m)=>{fields=m.fields})
  const game=Chariot.race(options)
  const first=game.packet()
  const leader=first.state.rows.findIndex(row=>row[fields.indexOf('place')]===2)
  const peers=teams.map(()=>({seq:-1,lastInput:0,pulses:[],queued:0,actionAck:0}))
  for(let i=0;i<205*90&&!game.ended();i++){
    const ms=1000*i/90
    if(!footStart&&i===first.count*90){
      // One team on the front row races on. Everyone else steps down.
      for(const id of teams)if(id!==leader)
        Chariot.input(peers[id],input(1,{action:'toggle',actionSeq:1}),ms,assert.fail)
    }
    game.step(1/90,peers,ms)
  }
  const {state}=game.packet()
  assert.ok(state.done&&state.expired)
  assert.equal(state.remaining,0)
  assert.equal(state.events.filter(e=>e.type==='retire').length,footStart?8:7)
  if(footStart)assert.ok(state.time>=200&&state.time<201)
  else{
    const winner=state.rows[leader]
    assert.equal(winner[fields.indexOf('place')],1)
    assert.equal(winner[fields.indexOf('finished')],true)
    const extra=state.time-winner[fields.indexOf('finishTime')]
    assert.ok(extra>=60&&extra<60.05)
  }
})

test('eight sockets see the same pickups, bank, recall drop and action acknowledgements',limit,async t=>{
  const {start}=await setup(t)
  const {peers,go,team,frame}=await start(8)
  const green=await go()
  assert.equal(Race.unpackLaurels(green.state.laurels).length,28)
  for(const peer of peers)peer.send(input(1,{action:'toggle',actionSeq:1}))
  const flush=()=>Promise.all(peers.map(p=>p.flush()))
  await flush()
  let m=await frame(100)
  const left=peers.findIndex((_,i)=>team(m,i).x< -8&&team(m,i).s>7)
  const right=peers.findIndex((_,i)=>team(m,i).x>8&&team(m,i).s>7)
  for(const i of [left,right]){
    assert.ok(team(m,i).walk)
    peers[i].send(input(2,{push:1,walkX:i===left?-1:1}))
  }
  await flush()
  m=await frame(95)
  for(const i of [left,right]){
    assert.ok(Race.canMount(team(m,i)))
    peers[i].send(input(3,{action:'use',actionSeq:2,laurels:200,guard:999}))
  }
  await flush()
  m=await frame(60)
  for(const i of [left,right]){
    const r=team(m,i)
    assert.ok(r.walk.laurel&&r.walk.guard<=.6)
    assert.equal(r.laurels,0)
    assert.equal(m.actions[i],2)
    peers[i].send(input(4,{action:'use',actionSeq:2}))
  }
  assert.equal(Race.unpackLaurels(m.state.laurels).length,26)
  assert.equal(m.state.events.filter(e=>e.type==='grab').length,2)
  await flush()
  m=await frame(60)
  assert.ok(team(m,left).walk.laurel&&team(m,right).walk.laurel)
  assert.ok(!m.state.events.length)
  peers[left].send(input(5,{action:'recall',actionSeq:3}))
  peers[right].send(input(5,{action:'use',actionSeq:3}))
  await flush()
  m=await frame(60)
  assert.equal(team(m,left).laurels,0)
  assert.equal(team(m,right).laurels,1)
  const list=Race.unpackLaurels(m.state.laurels)
  assert.equal(list.length,27)
  assert.equal(list.find(l=>l.dropped).x,team(m,left).walk.x)
  assert.equal(m.state.events.filter(e=>e.type==='bank').length,1)
  assert.equal(m.state.events.filter(e=>e.type==='drop').length,1)
})

test('both arena clients see a loose horse, a broken wheel and an independently moving riderless team',limit,async t=>{
  // Position the teams immediately before two impacts. The live server
  // still owns damage, movement, mask changes and all frame encoding.
  const original=Race.create
  let state
  t.mock.method(Race,'create',opts=>state=original(opts))
  const {start}=await setup(t)
  const {host,room,frame,go,team}=await start()
  await go()
  const [a,b]=room.teams.map(id=>state.racers[id])
  Object.assign(a,{s:60,x:11.98,vx:13,speed:17})
  Object.assign(b,{s:100,x:-4,speed:17})
  state.wrecks.push({id:3,s:105,x:-4.1,key:1,time:state.time})
  host.send(input(1,{horses:0,wheels:0,walk:null,runaway:false}))
  await host.flush()
  const packet=await frame(100),cart=team(packet,0)
  assert.equal(cart.wheels,1)
  assert.equal(cart.horses,15)
  assert.ok(cart.runaway&&cart.walk.ejected)
  assert.equal(team(packet,1).horses,14)
  assert.equal(packet.state.loose.length,2)
  assert.ok(packet.state.loose.some(f=>f.horse===0&&f.id===b.id))
  assert.ok(packet.state.loose.some(f=>f.side===1&&f.z>0&&f.id===a.id))
  const next=team(await frame(200),0)
  assert.ok(next.s>cart.s&&next.walk.x<cart.walk.x)
})
