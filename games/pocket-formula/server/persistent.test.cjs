'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {setup}=require('./room-fixture.cjs')
const {raceFactory}=require('./server.cjs')

const limit={timeout:6000}
const session=id=>id.toString(16).padStart(64,'0')
const resume=(code,id)=>({type:'resume',code,session:session(id)})
const road={
  name:'Racing',path:'/ws',wire:2,
  settings:{track:'laguna',laps:3,level:'basic',gridSize:12,noAI:false,footStart:true},
  choice:driver=>({driver,compound:'soft',series:'formula',track:'spa',maxPlayers:4,gridSize:6,
    foot:true,karts:true,extras:true,stunts:true}),
  input:{turn:0,throttle:1}
}
const chariot={
  name:'Chariots',path:'/chariot',wire:1,
  settings:{difficulty:'hard',laps:3,footStart:true},
  choice:team=>({team,laps:1,difficulty:'normal'}),
  input:{steer:0,push:1,brake:0,action:'toggle',actionSeq:1}
}

async function fixture(t,game,real=true){
  const {connect,...clock}=await setup(t,real)
  async function open(message,venue=game){
    const peer=await connect(undefined,venue.path)
    const send=m=>peer.send({wire:venue.wire,...m})
    send(message)
    return {...peer,send,
      async read(type){
        const packet=await peer.read(type)
        assert.doesNotMatch(JSON.stringify(packet),/[a-f0-9]{64}/i,'seat credentials must stay private')
        return packet
      },
      async flush(){
        const pong=once(peer.ws,'pong')
        peer.ws.ping()
        await pong
      }
    }
  }
  const create={type:'create',...game.choice(1),session:session(1),compact:!!real}
  const join=(code,id=2)=>({type:'join',code,...game.choice(id),session:session(id),compact:!!real})
  const host=await open(create)
  const initial=await host.read('room')
  const {code}=initial
  assert.equal(initial.persistent,true)
  assert.equal(initial.phase,'lobby')
  assert.equal(initial.host,0)
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/)
  const guest=await open(join(code))
  const room=await host.read('room')
  assert.deepEqual(await guest.read('room'),{...room,slot:1})
  assert.deepEqual(room.teams??room.drivers,[1,2])
  assert.deepEqual(room.away,[])
  assert.deepEqual(room.gone,[])
  return {...clock,code,room,host,guest,create,join,open}
}

async function start(host,guest){
  host.send({type:'start'})
  const initial=await host.read('state')
  assert.deepEqual(await guest.read('state'),initial)
  assert.equal(initial.frame,0)
  assert.deepEqual(initial.ack,[-1,-1])
  return initial
}

for(const game of [road,chariot]){
  test(game.name+' retries recover the same seat and revoke the previous socket',limit,async t=>{
    const {host,guest,open,code,create,join}=await fixture(t,game)
    const wrong=(code.startsWith('X')?'Y':'X')+code.slice(1)
    for(const attempt of [resume(code,9),{type:'resume',code,slot:0},resume(wrong,1),
      {...resume(code,1),session:session(1).slice(1)},{...join(code,3),session:undefined}]){
      const stranger=await open(attempt)
      await stranger.read('error')
    }
    const other=await open(resume(code,1),game===road?chariot:road)
    await other.read('error')

    // The first reply may be lost on either device. Repeating the original
    // handshake must neither mint a second code nor consume another place.
    const creator=await open(create)
    await host.read('replaced')
    assert.equal((await host.closed)[0],4001)
    const room=await creator.read('room')
    assert.equal(room.code,code)
    assert.equal(room.players,2)
    assert.equal(room.slot,0)
    await guest.read('room')
    const retry=await open(join(code))
    await guest.read('replaced')
    assert.equal((await guest.closed)[0],4001)
    assert.deepEqual(await retry.read('room'),{...room,slot:1})
    assert.deepEqual(await creator.read('room'),room)
    await start(creator,retry)
  })

  test(game.name+' transfers host control, retains reservations and frees explicit leaves',limit,async t=>{
    const {host,guest,open,code,join,advance,heartbeat}=await fixture(t,game)
    // Even an older occupied lobby keeps its invite.
    advance(600001)
    heartbeat()
    await guest.flush()
    host.ws.close()
    const away=await guest.read('room')
    assert.deepEqual(away.away,[0])
    assert.equal(away.host,1)
    guest.send({type:'start'})
    await guest.read('error')

    advance(119999)
    const back=await open(resume(code,1))
    const room=await back.read('room')
    assert.equal(room.code,code)
    assert.equal(room.host,1)
    assert.equal(room.slot,0)
    assert.deepEqual(room.away,[])
    await guest.read('room')
    const setup={type:'setup',...game.settings}
    back.send(setup)
    await back.read('error')
    guest.send({...setup,laps:99})
    await guest.read('error')
    guest.send(setup)
    const updated=await back.read('room')
    for(const [key,value] of Object.entries(game.settings))assert.equal(updated[key],value,key)
    assert.deepEqual(await guest.read('room'),{...updated,slot:1})

    back.send({type:'leave'})
    const alone=await guest.read('room')
    assert.equal(alone.code,code)
    assert.equal(alone.slot,0)
    assert.equal(alone.host,0)
    assert.deepEqual(alone.teams??alone.drivers,[2])
    const retired=await open(resume(code,1))
    await retired.read('error')
    const replacement=await open(join(code,3))
    assert.equal((await replacement.read('room')).slot,1)
    await guest.read('room')
    await start(guest,replacement)
  })

  test(game.name+' skips absent drivers at launch and keeps promoted host, choices and setup',limit,async t=>{
    const {host,guest,open,code,join}=await fixture(t,game)
    const players=[host,guest]
    const roster=()=>Promise.all(players.map(p=>p.read('room')))
    for(const id of [3,4]){
      players.push(await open({...join(code,id),compound:id===4?'hard':'medium'}))
      await roster()
    }
    const settings=game===road?{...game.settings,noAI:true}:game.settings
    host.send({type:'setup',...settings})
    await roster()
    host.ws.close()
    players.shift()
    await roster()
    players.splice(1,1)[0].ws.close()
    const [before]=await roster()
    assert.deepEqual(before.away,[0,2])
    assert.equal(before.host,1)
    assert.equal(before.players,4)
    if(game===road){
      const extra=await open(join(code,5))
      await extra.read('error')
      assert.equal(before.gridSize,4)
    }

    guest.send({type:'start'})
    const [lineup,other]=await roster()
    assert.equal(lineup.code,code)
    assert.equal(lineup.host,0)
    assert.equal(lineup.slot,0)
    assert.equal(lineup.players,2)
    assert.deepEqual(lineup.away,[])
    assert.deepEqual(lineup.teams??lineup.drivers,[2,4])
    assert.deepEqual(other,{...lineup,slot:1})
    const first=await guest.read('state')
    assert.deepEqual(await players[1].read('state'),first)
    assert.deepEqual(first.ack,[-1,-1])
    if(game===road){
      assert.deepEqual(lineup.compounds,['soft','hard'])
      assert.equal(lineup.gridSize,2)
      assert.equal(lineup.configuredGridSize,12)
      assert.deepEqual(first.state.cars.map(c=>c.compound),['hard','soft'])
    }else{
      const human=lineup.fields.indexOf('human')
      assert.deepEqual(first.state.rows.flatMap((row,i)=>row[human]?[i]:[]),[2,4])
    }
    guest.send({type:'end'})
    const [lobby]=await roster()
    assert.equal(lobby.phase,'lobby')
    assert.equal(lobby.code,code)
    for(const [key,value] of Object.entries(settings)){
      assert.equal(key==='gridSize'?lobby.configuredGridSize:lobby[key],value,key)
    }
    for(const id of [1,3]){
      const skipped=await open(resume(code,id))
      await skipped.read('error')
    }
    if(game===road){
      guest.send({type:'setup',...game.settings,gridSize:undefined})
      assert.equal((await roster())[0].gridSize,12)
      assert.equal((await start(...players)).state.cars.length,12)
    }
  })

  test(game.name+' pauses an empty race and resumes with a full state and fresh input sequence',limit,async t=>{
    const {host,guest,open,code,advance,join}=await fixture(t,game)
    const first=await start(host,guest)
    guest.send({type:'input',seq:72,...game.input})
    await guest.flush()
    advance(60)
    const current=await guest.read('state')
    assert.deepEqual(await host.read('state'),current)
    assert.equal(current.ack[1],72)
    if(game===road)assert.ok(current.state.rows)
    else assert.equal(current.actions[1],1)

    host.ws.close()
    const presence=await guest.read('presence')
    assert.equal(presence.host,1)
    assert.deepEqual(presence.away,[0])
    guest.ws.close()
    await guest.closed
    // A new connection crosses the server event loop after both closes.
    const stranger=await open(join(code,3))
    await stranger.read('error')
    advance(90000)
    const back=await open(resume(code,2))
    const restored=await back.read('room')
    assert.equal(restored.phase,'race')
    assert.equal(restored.round,first.round)
    assert.equal(restored.host,1)
    assert.equal(restored.slot,1)
    const full=await back.read('state')
    assert.equal(full.frame,current.frame)
    assert.equal(full.ack[1],-1)
    if(game===road)assert.ok(full.state.cars)
    else assert.equal(full.actions[1],1)

    back.send({type:'input',seq:0,...game.input})
    await back.flush()
    advance(60)
    const running=await back.read('state')
    assert.ok(running.frame>full.frame)
    assert.equal(running.ack[1],0)
    if(game===chariot)assert.equal(running.actions[1],1)
    const original=await open(resume(code,1))
    const active=await original.read('room')
    assert.equal(active.host,1)
    assert.equal(active.slot,0)
    assert.equal((await original.read('state')).frame,running.frame)
    assert.deepEqual((await back.read('presence')).away,[])

    // Mobile network changes can leave the old connection open. Replacing
    // it must not trigger another host change when its late close arrives.
    const live=await open(resume(code,2))
    await back.read('replaced')
    assert.equal((await back.closed)[0],4001)
    assert.equal((await live.read('room')).host,1)
    assert.equal((await live.read('state')).frame,running.frame)
    assert.equal((await original.read('presence')).host,1)
    advance(60)
    assert.equal((await original.read('state')).frame,(await live.read('state')).frame)
  })

  test(game.name+' waiting players keep their seats while the host finishes and relaunches',limit,async t=>{
    const {host,guest,code,advance,room}=await fixture(t,game)
    const first=await start(host,guest)
    guest.send({type:'end'})
    await guest.read('error')
    guest.send({type:'return'})
    const waiting=await guest.read('room')
    assert.equal(waiting.phase,'waiting')
    assert.equal(waiting.code,code)
    assert.equal(waiting.slot,1)
    await host.read('presence')
    advance(60)
    assert.ok((await host.read('state')).frame>0)
    host.send({type:'end'})
    const lobby=await host.read('room')
    assert.deepEqual(await guest.read('room'),{...lobby,slot:1})
    assert.equal(lobby.phase,'lobby')
    assert.equal(lobby.code,code)
    assert.deepEqual(lobby.teams??lobby.drivers,room.teams??room.drivers)
    const next=await start(host,guest)
    assert.equal(next.round,first.round+1)
  })

  test(game.name+' admits a queued friend after the race and skips cancelled requests',limit,async t=>{
    const {host,guest,open,code,advance,heartbeat,join}=await fixture(t,game)
    const first=await start(host,guest)
    async function queue(id){
      const entrant=await open({...join(code,id),wait:true})
      assert.equal((await entrant.read('queued')).code,code)
      return entrant
    }
    const wrongGame=await open({...join(code,5),wait:true},game===road?chariot:road)
    await wrongGame.read('error')
    const cancelled=await queue(3)
    const stale=await queue(4)
    const entrant=await queue(4)
    await stale.read('replaced')
    assert.equal((await stale.closed)[0],4001)
    cancelled.ws.close()
    await cancelled.closed
    // A queued browser is allowed to wait longer than the idle limit for
    // unassigned sockets, but cannot receive or control the current race.
    advance(21000)
    assert.equal((await host.read('state')).round,first.round)
    await guest.read('state')
    heartbeat()
    entrant.send({type:'ping'})
    await entrant.read('pong')
    host.send({type:'end'})
    assert.equal((await host.read('room')).players,2)
    assert.equal((await guest.read('room')).players,2)
    const lobby=await host.read('room')
    assert.equal(lobby.code,code)
    assert.equal(lobby.phase,'lobby')
    assert.equal(lobby.players,3)
    assert.deepEqual(lobby.teams??lobby.drivers,[1,2,4])
    assert.deepEqual(await guest.read('room'),{...lobby,slot:1})
    assert.deepEqual(await entrant.read('room'),{...lobby,slot:2})
    const skipped=await open(resume(code,3))
    await skipped.read('error')
    host.send({type:'start'})
    const next=await entrant.read('state')
    assert.deepEqual(next.ack,[-1,-1,-1])
    assert.equal(next.round,first.round+1)
    assert.deepEqual(await host.read('state'),next)
    assert.deepEqual(await guest.read('state'),next)
  })

  test(game.name+' passes the code to a queued friend when all racing seats expire',limit,async t=>{
    const {host,guest,open,code,advance,join}=await fixture(t,game)
    await start(host,guest)
    const entrant=await open({...join(code,3),wait:true})
    await entrant.read('queued')
    host.ws.close()
    await guest.read('presence')
    guest.ws.close()
    await guest.closed
    await entrant.flush()
    advance(120001)
    const lobby=await entrant.read('room')
    assert.equal(lobby.code,code)
    assert.equal(lobby.phase,'lobby')
    assert.equal(lobby.host,0)
    assert.equal(lobby.slot,0)
    assert.deepEqual(lobby.teams??lobby.drivers,[3])
    const friend=await open(join(code,4))
    await friend.read('room')
    await entrant.read('room')
    await start(entrant,friend)
  })

  test(game.name+' expires disconnected seats after two minutes without closing an occupied room',limit,async t=>{
    const {host,guest,open,code,advance,join}=await fixture(t,game)
    guest.ws.close()
    assert.deepEqual((await host.read('room')).away,[1])
    advance(120001)
    const free=await host.read('room')
    assert.equal(free.code,code)
    assert.equal(free.players,1)
    assert.deepEqual(free.away,[])
    const late=await open(resume(code,2))
    await late.read('error')
    const replacement=await open(join(code,3))
    assert.equal((await replacement.read('room')).slot,1)
    await host.read('room')
    replacement.ws.close()
    await host.read('room')
    host.ws.close()
    await host.closed
    await late.flush()
    advance(120001)
    const expired=await open(join(code,4))
    await expired.read('error')
  })
}

test('a dropped driver coasts until expiry and a natural finish returns survivors to the same code',limit,async t=>{
  const {host,guest,open,code,advance,engine,join}=await fixture(t,road,false)
  const first=await start(host,guest)
  guest.send({type:'input',seq:4,turn:1,throttle:1})
  await guest.flush()
  advance(50)
  assert.equal(engine.inputs[1].throttle,1)
  await host.read('state')
  guest.ws.close()
  await host.read('presence')
  advance(50)
  assert.equal(engine.inputs[1].turn,0)
  assert.equal(engine.inputs[1].throttle,0)
  assert.equal(engine.inputs[1].disconnected,false)
  await host.read('state')
  advance(120001)
  assert.deepEqual((await host.read('presence')).gone,[1])
  assert.equal(engine.inputs[1].disconnected,true)
  await host.read('state')
  const expired=await open(resume(code,2))
  await expired.read('error')
  engine.end=true
  advance(50)
  assert.equal((await host.read('state')).ended,true)
  const lobby=await host.read('room')
  assert.equal(lobby.code,code)
  assert.equal(lobby.phase,'lobby')
  assert.equal(lobby.players,1)
  const next=await open(join(code,3))
  await next.read('room')
  await host.read('room')
  engine.end=false
  assert.equal((await start(host,next)).round,first.round+1)
})

test('a simulation failure returns both drivers to the same room for a working rematch',limit,async t=>{
  const factory=raceFactory()
  const log=t.mock.method(console,'error',()=>{})
  let rounds=0
  const {host,guest,code,advance}=await fixture(t,road,options=>{
    const race=factory(options)
    if(++rounds===1)race.step=()=>{throw new Error('simulated fault')}
    return race
  })
  const first=await start(host,guest)
  advance(60)
  assert.equal(log.mock.callCount(),1)
  for(const [slot,peer] of [host,guest].entries()){
    const lobby=await peer.read('room')
    assert.equal(lobby.code,code)
    assert.equal(lobby.phase,'lobby')
    assert.equal(lobby.slot,slot)
    assert.deepEqual(lobby.drivers,[1,2])
    const error=await peer.read('error')
    assert.equal(error.retry,true)
    assert.doesNotMatch(error.message,/simulated fault/)
  }
  const next=await start(host,guest)
  assert.equal(next.round,first.round+1)
  advance(60)
  const running=await host.read('state')
  assert.ok(running.frame>0)
  assert.deepEqual(await guest.read('state'),running)
})

test('Chariots ignores replayed actions after reconnect and keeps both teams after the result',limit,async t=>{
  const {host,guest,code,room,open,advance}=await fixture(t,chariot)
  const first=await start(host,guest)
  // Get past the countdown before testing retirement in the actual simulation.
  for(let i=0;i<13;i++){
    advance(250)
    await host.read('state')
    await guest.read('state')
  }
  guest.send({type:'input',seq:4,...chariot.input})
  await guest.flush()
  advance(60)
  assert.equal((await guest.read('state')).actions[1],1)
  await host.read('state')
  guest.ws.close()
  await host.read('presence')
  advance(60)
  const retired=packet=>packet.state.rows[room.teams[1]][room.fields.indexOf('retired')]
  assert.equal(retired(await host.read('state')),false)
  const back=await open(resume(code,2))
  await back.read('room')
  assert.equal((await back.read('state')).actions[1],1)
  await host.read('presence')
  const retire=seq=>({type:'input',seq,...chariot.input,action:'retire',actionSeq:seq})
  back.send(retire(1))
  await back.flush()
  advance(60)
  assert.equal(retired(await back.read('state')),false)
  await host.read('state')
  host.send(retire(1))
  back.send(retire(2))
  await Promise.all([host.flush(),back.flush()])
  advance(60)
  const final=await host.read('state')
  assert.equal(final.ended,true)
  assert.deepEqual(await back.read('state'),final)
  const lobby=await host.read('room')
  assert.equal(lobby.code,code)
  assert.deepEqual(lobby.teams,room.teams)
  assert.deepEqual(await back.read('room'),{...lobby,slot:1})
  const next=await start(host,back)
  assert.equal(next.round,first.round+1)
  assert.deepEqual(next.actions,[0,0])
})
